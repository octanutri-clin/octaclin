import { createHash } from 'node:crypto';
import { ForbiddenException, HttpException, Injectable, Logger, NotFoundException, PayloadTooLargeException, ServiceUnavailableException } from '@nestjs/common';
import { Not } from 'typeorm';
import { ServicoArmazenamentoObjetos } from '../../../../infraestrutura/armazenamento/servico-armazenamento-objetos';
import { registrarAuditoriaNaTransacao, ServicoAuditoria } from '../../../../infraestrutura/auditoria/servico-auditoria';
import { ExecutorTenant } from '../../../../infraestrutura/banco-dados/executor-tenant';
import { CriptografiaDadosSensiveis } from '../../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { resolverProfissionalIdDoUsuario } from '../../../../infraestrutura/seguranca/escopo-profissional';
import { obterTimezoneClinicoDoTenant } from '../../../../infraestrutura/tempo/timezone-clinico';
import { ServicoConcessoesPermissao } from '../../../auth/aplicacao/servico-concessoes-permissao';
import type { UsuarioAutenticado } from '../../../auth/dominio/usuario-autenticado';
import { autorizarRestricaoClinica } from '../../../planos-alimentares/aplicacao/autorizacao-restricao-clinica';
import { PacienteOrm } from '../../infraestrutura/paciente.orm';
import { Anexo, coletarFicha, FichaColetada, ILEGIVEL } from './coletar-ficha';
import { montarPdf } from './montar-pdf';
import { EntradaZip, MAXIMO_ENTRADAS_ZIP, montarZip } from './montar-zip';

/** `fflate` não grava ZIP64 (4 GB); abaixo disso, 2 GB já cobre 80 anexos do tamanho máximo. */
export const LIMITE_ANEXOS_BYTES = 2 * 1024 ** 3;
/** `ficha.pdf`, `dados.json` e `LEIA-ME.txt`. */
const ARQUIVOS_FIXOS = 3;
/**
 * Uma por vez: ficha muito longa (1.500 registros) ocupa uns 200 MB enquanto o PDF é montado.
 * ponytail: vale por instância; com mais de uma, trocar por trava no banco.
 */
const SIMULTANEAS = 1;
/** Consulta parada numa trava do banco seguraria a vaga; a mais longa de uma ficha leva bem menos de um segundo. */
const PRAZO_CONSULTA_MS = 20_000;
/** O prazo acima é do servidor. Este é nosso: derruba a conexão se a resposta do banco não chega (R4-759-08). */
const PRAZO_LEITURA_MS = 2 * 60_000;
/** Um anexo tem no máximo 25 MB. */
const PRAZO_ANEXO_MS = 2 * 60_000;
const EXTENSOES: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'application/pdf': 'pdf',
  'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/wav': 'wav', 'audio/ogg': 'ogg', 'audio/webm': 'webm', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov'
};

export interface OrigemPedido { ip?: string; userAgent?: string }

@Injectable()
export class ServicoExportacaoFicha {
  private readonly logger = new Logger(ServicoExportacaoFicha.name);
  private emAndamento = 0;

  constructor(
    private readonly executor: ExecutorTenant,
    private readonly criptografia: CriptografiaDadosSensiveis,
    private readonly armazenamento: ServicoArmazenamentoObjetos,
    private readonly auditoria: ServicoAuditoria,
    private readonly concessoes: ServicoConcessoesPermissao
  ) {}

  /** Autoriza, lê a ficha numa foto só do banco e devolve o ZIP em fluxo. `sinal` avisa que quem pediu saiu ou que o prazo acabou. */
  async exportar(usuario: UsuarioAutenticado, pacienteId: string, origem: OrigemPedido, sinal?: AbortSignal): Promise<AsyncGenerator<Uint8Array>> {
    // As fotos clínicas são restritas a estes papéis; a exportação leva todas.
    if (usuario.papel !== 'Professional' && usuario.papel !== 'SuperAdmin') throw new ForbiddenException('Exportacao restrita a equipe clinica.');
    if (this.emAndamento >= SIMULTANEAS) throw new ServiceUnavailableException('Ja ha uma exportacao em andamento. Tente em alguns minutos.');
    this.emAndamento += 1;
    try {
      const geradoEm = new Date();
      const prazo = AbortSignal.timeout(PRAZO_LEITURA_MS);
      const { ficha, timezone } = await this.executor.executar(usuario.tenantId, async (gerenciador) => {
        sinal?.throwIfAborted();
        await gerenciador.query("select set_config('statement_timeout', $1, true)", [String(PRAZO_CONSULTA_MS)]);
        const profissionalResponsavelId = await resolverProfissionalIdDoUsuario(gerenciador, usuario.tenantId, usuario);
        // Ficha arquivada ou em eliminação também sai: é quando a cópia mais importa. Só DELETED some.
        const existe = await gerenciador.getRepository(PacienteOrm).findOne({
          where: { id: pacienteId, tenantId: usuario.tenantId, statusCicloVida: Not('DELETED'), ...(profissionalResponsavelId ? { profissionalResponsavelId } : {}) },
          select: { id: true }
        });
        if (!existe) throw new NotFoundException('Paciente nao encontrado.');
        // Decisão do proprietário (2026-12-24): o administrador leva as restrições na exportação, inclusive de ficha arquivada.
        // O profissional segue a regra da tela.
        const comRestricoes = usuario.papel === 'SuperAdmin' || await autorizarRestricaoClinica(gerenciador, this.concessoes, usuario, pacienteId, 'leitura')
          .then(() => true, (erro: unknown) => { if (erro instanceof ForbiddenException) return false; throw erro; });
        // Na mesma transação: sem trilha, não há exportação.
        await registrarAuditoriaNaTransacao(gerenciador, {
          tenantId: usuario.tenantId, usuarioId: usuario.usuarioId, acao: 'pacientes.exportacao_ficha.iniciar', recursoTipo: 'paciente', recursoId: pacienteId, ...origem,
          metadados: { comRestricoes }
        });
        const lida = {
          ficha: await coletarFicha(gerenciador, this.criptografia, usuario.tenantId, pacienteId, comRestricoes, sinal),
          timezone: await obterTimezoneClinicoDoTenant(gerenciador, usuario.tenantId)
        };
        // Saiu durante a leitura: nada foi entregue, e a transação volta inteira.
        sinal?.throwIfAborted();
        return lida;
      }, 'REPEATABLE READ', sinal ? AbortSignal.any([sinal, prazo]) : prazo);
      if (ficha.anexos.length + ARQUIVOS_FIXOS > MAXIMO_ENTRADAS_ZIP || ficha.anexos.reduce((soma, a) => soma + a.tamanho, 0) > LIMITE_ANEXOS_BYTES) {
        throw new PayloadTooLargeException('Os anexos desta ficha passam do limite de uma exportacao.');
      }
      const zip = this.gerar(usuario, pacienteId, origem, ficha, timezone, geradoEm, sinal);
      // Gerador que nunca começou não executa o `finally`: sem este passo, quem desiste antes do primeiro byte prende a vaga.
      await zip.next();
      return zip;
    } catch (erro) {
      this.emAndamento -= 1;
      if (erro instanceof HttpException) throw erro;
      if (sinal?.aborted) throw new ServiceUnavailableException('A exportacao foi interrompida.');
      // A mensagem de um erro do banco pode levar parâmetro: no log, só a classe e o código.
      const { name, code } = erro as { name?: string; code?: string };
      this.logger.error(`Exportacao da ficha falhou: ${name ?? 'Error'} ${code ?? ''}`.trim());
      throw new ServiceUnavailableException('Nao foi possivel gerar a exportacao.');
    }
  }

  private async *gerar(
    usuario: UsuarioAutenticado, pacienteId: string, origem: OrigemPedido, ficha: FichaColetada, timezone: string, geradoEm: Date, sinal?: AbortSignal
  ): AsyncGenerator<Uint8Array> {
    let bytes = 0;
    let completo = false;
    const resultado = { anexos: 0, anexosFaltantes: 0 };
    try {
      yield new Uint8Array(0);
      for await (const parte of montarZip(this.entradas(ficha, timezone, geradoEm, resultado, sinal))) { bytes += parte.length; yield parte; }
      completo = true;
    } finally {
      this.emAndamento -= 1;
      // Quem fecha a aba no meio também deixa trilha, como incompleta.
      await this.auditoria.registrar({
        tenantId: usuario.tenantId, usuarioId: usuario.usuarioId, acao: 'pacientes.exportacao_ficha.concluir', recursoTipo: 'paciente', recursoId: pacienteId, ...origem,
        garantirRetentativa: true, metadados: {
          completo, tamanhoBytes: bytes, totalAnexos: resultado.anexos, totalAnexosFaltantes: resultado.anexosFaltantes, totalPendencias: ficha.pendencias.length
        }
      });
    }
  }

  private async *entradas(
    ficha: FichaColetada, timezone: string, geradoEm: Date, resultado: { anexos: number; anexosFaltantes: number }, sinal?: AbortSignal
  ): AsyncGenerator<EntradaZip> {
    const indice: Array<Record<string, unknown>> = [];
    const dia = new Intl.DateTimeFormat('en-CA', { timeZone: timezone });
    for (const [i, anexo] of ficha.anexos.entries()) {
      const nome = `anexos/${String(i + 1).padStart(3, '0')}-${dia.format(anexo.criadoEm)}-${anexo.categoria.replace(/[^a-z]/g, '')}.${EXTENSOES[anexo.mimeType] ?? 'bin'}`;
      const conteudo = await this.baixar(anexo, sinal);
      indice.push({ arquivo: conteudo ? nome : null, id: anexo.id, nomeOriginal: anexo.nomeOriginal, tipo: anexo.mimeType, sha256: anexo.hash });
      if (conteudo) { resultado.anexos += 1; yield { nome, conteudo }; continue; }
      resultado.anexosFaltantes += 1;
      ficha.pendencias.push(`O anexo ${i + 1} (${anexo.categoria}, ${dia.format(anexo.criadoEm)}) não pôde ser lido e não foi incluído.`);
    }
    const nomePaciente = String(ficha.secoes.cadastro[0]?.nome ?? ILEGIVEL);
    yield { nome: 'ficha.pdf', conteudo: await montarPdf(ficha, { geradoEm, timezone, nomePaciente, sinal }) };
    const texto = (valor: string) => Buffer.from(valor, 'utf8');
    yield {
      nome: 'dados.json', comprimir: true, conteudo: texto(JSON.stringify({
        formato: 'octaclin-ficha', versao: 1, geradoEm, timezone, clinica: ficha.clinica, secoes: ficha.secoes, anexos: indice, pendencias: ficha.pendencias
      }, null, 2))
    };
    yield {
      nome: 'LEIA-ME.txt', conteudo: texto([
        'Cópia da ficha do paciente', '',
        'ficha.pdf   para ler e imprimir', 'dados.json  os mesmos dados, mais detalhes de cálculo, para outro sistema ler', `anexos/     ${resultado.anexos} arquivo(s) enviados à ficha`, '',
        ...(ficha.pendencias.length ? ['O que não pôde ser incluído:', ...new Set(ficha.pendencias.map((p) => `- ${p}`))] : ['Nada ficou de fora por erro de leitura.']), '',
        'Contém dados de saúde. Guarde em lugar seguro e entregue só ao paciente ou a quem ele autorizar.', ''
      ].join('\r\n'))
    };
  }

  /** `null` quando falta, falha, demora demais ou não confere com o que foi enviado. Se quem pediu saiu, encerra tudo. */
  private async baixar(anexo: Anexo, sinal?: AbortSignal): Promise<Buffer | null> {
    try {
      const prazo = AbortSignal.timeout(PRAZO_ANEXO_MS);
      const conteudo = await this.armazenamento.lerObjeto(anexo.bucket, anexo.chave, sinal ? AbortSignal.any([sinal, prazo]) : prazo);
      return anexo.hash && createHash('sha256').update(conteudo).digest('hex') !== anexo.hash ? null : conteudo;
    } catch {
      sinal?.throwIfAborted();
      return null;
    }
  }
}
