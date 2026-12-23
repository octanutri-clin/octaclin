import { createHash, randomUUID } from 'crypto';
import { BadRequestException, ConflictException, ForbiddenException, HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { EntityManager, FindOperator, In, IsNull, Not, Raw } from 'typeorm';
import { ServicoArmazenamentoObjetos, validarUploadSolicitado } from '../../../infraestrutura/armazenamento/servico-armazenamento-objetos';
import { ServicoAntimalware } from '../../../infraestrutura/armazenamento/servico-antimalware';
import { removerMetadadosImagem, validarDimensoesImagem } from '../../../infraestrutura/armazenamento/sanitizacao-imagem';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { resolverProfissionalIdDoUsuario } from '../../../infraestrutura/seguranca/escopo-profissional';
import { ServicoSenhas } from '../../../infraestrutura/seguranca/servico-senhas';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { ServicoPortalCliente } from '../../clientes/aplicacao/servico-portal-cliente';
import { AgendaConsultaOrm } from '../../agenda/infraestrutura/agenda-consulta.orm';
import { AvaliacaoAntropometricaOrm } from '../../pacientes/infraestrutura/avaliacao-antropometrica.orm';
import { DocumentoEmitidoOrm } from '../../pacientes/infraestrutura/documento-emitido.orm';
import { ConsentimentoEvolucaoFotograficaOrm } from '../../pacientes/infraestrutura/consentimento-evolucao-fotografica.orm';
import { EvolucaoFotograficaArquivoOrm } from '../../pacientes/infraestrutura/evolucao-fotografica-arquivo.orm';
import { EvolucaoFotograficaOrm } from '../../pacientes/infraestrutura/evolucao-fotografica.orm';
import { exigirFichaAceitaEscrita, fichaAceitaEscrita, MENSAGEM_ESCRITA_FICHA_BLOQUEADA } from '../../pacientes/aplicacao/ciclo-vida-escrita-clinica';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { validarDuracaoMidia } from '../dominio/validacao-midia';
import { AcompanhanteOrm } from '../infraestrutura/acompanhante.orm';
import { ArquivoMidiaOrm, VinculoClinicoArquivo } from '../infraestrutura/arquivo-midia.orm';
import { LogDiarioRapidoOrm } from '../infraestrutura/log-diario-rapido.orm';
import { SincronizacaoMobileOrm } from '../infraestrutura/sincronizacao-mobile.orm';
import { OutboxEventoOrm } from '../../../infraestrutura/outbox/outbox-evento.orm';
import { EVENTO_CONFERIR_COPIA } from './processador-copias-anexo';
import {
  CriarAcompanhanteDto,
  ItemSincronizacaoMobileDto,
  LogDiarioRapidoRespostaDto,
  RegistrarDiarioRapidoDto,
  SincronizarLoteMobileDto,
  SolicitarUploadMidiaDto,
  VinculoClinicoAnexoDto
} from './dtos';

const MENSAGEM_FICHA_AUSENTE = 'Paciente nao encontrado.';

export interface ResultadoItemSincronizacao {
  idLocal: string;
  status: 'sincronizado' | 'erro';
  recursoId?: string;
  erro?: string;
}

export interface AcompanhanteResumo {
  id: string;
  tenantId: string;
  pacienteId: string;
  ativo: boolean;
  criadoEm: Date;
}

export interface ArquivoMidiaResumo {
  id: string;
  pacienteId: string;
  tipo: ArquivoMidiaOrm['tipo'];
  categoria: ArquivoMidiaOrm['categoria'];
  nomeArquivo?: string;
  mimeType: string;
  tamanhoBytes: string;
  hashConteudo?: string;
  status: ArquivoMidiaOrm['status'];
  vinculoClinico?: VinculoClinicoArquivo;
  criadoEm: Date;
  confirmadoEm?: Date;
}

@Injectable()
export class ServicoMobile {
  constructor(
    private readonly executorTenant: ExecutorTenant,
    private readonly criptografia: CriptografiaDadosSensiveis,
    private readonly senhas: ServicoSenhas,
    private readonly armazenamento: ServicoArmazenamentoObjetos,
    private readonly portalCliente: ServicoPortalCliente,
    private readonly antimalware: ServicoAntimalware
  ) {}

  async listarDiarioRapido(tenantId: string, usuario: UsuarioAutenticado): Promise<LogDiarioRapidoRespostaDto[]> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const pacienteId = await this.filtroPacientesPermitidos(gerenciador, tenantId, usuario);
      const diarios = await gerenciador.getRepository(LogDiarioRapidoOrm).find({
        where: { tenantId, pacienteId },
        order: { registradoEm: 'DESC' },
        take: 50
      });
      return diarios.map((diario) => this.mapearDiario(diario));
    });
  }

  async registrarDiarioRapido(
    tenantId: string,
    dados: RegistrarDiarioRapidoDto,
    usuario: UsuarioAutenticado
  ): Promise<LogDiarioRapidoRespostaDto> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      await this.garantirFichaAceitaEscrita(gerenciador, tenantId, dados.pacienteId, usuario);
      const diario = await this.criarLogDiario(gerenciador, tenantId, dados);
      return this.mapearDiario(diario);
    });
  }

  /**
   * Registro novo so tem `valorCriptografado`; registro anterior a Fase B da
   * criptografia residual (Fase 261) so tem `valor` em claro. Ilegivel nao
   * derruba a lista, so esvazia o registro.
   */
  private mapearDiario(diario: LogDiarioRapidoOrm): LogDiarioRapidoRespostaDto {
    let valor: Record<string, unknown> = diario.valor ?? {};
    if (diario.valorCriptografado) {
      try {
        valor = JSON.parse(this.criptografia.descriptografar(diario.valorCriptografado)) as Record<string, unknown>;
      } catch {
        valor = {};
      }
    }
    return {
      id: diario.id,
      tenantId: diario.tenantId,
      pacienteId: diario.pacienteId,
      tipo: diario.tipo,
      valor,
      registradoEm: diario.registradoEm
    };
  }

  async listarArquivosMidia(
    tenantId: string,
    usuario: UsuarioAutenticado,
    pacienteId?: string
  ): Promise<ArquivoMidiaResumo[]> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      if (pacienteId) await this.garantirPacientePermitido(gerenciador, tenantId, pacienteId, usuario);
      const fichaPermitida = await this.filtroPacientesPermitidos(gerenciador, tenantId, usuario, pacienteId);
      const arquivos = await gerenciador.getRepository(ArquivoMidiaOrm).find({
        where: {
          tenantId,
          status: 'confirmado',
          pacienteId: fichaPermitida
        },
        order: { criadoEm: 'DESC' },
        take: 50
      });
      const ids = arquivos.map((arquivo) => arquivo.id);
      const vinculos = ids.length ? await gerenciador.getRepository(EvolucaoFotograficaArquivoOrm).find({
        where: { tenantId, arquivoMidiaId: In(ids) }
      }) : [];
      const fotosClinicas = new Set(vinculos.map((vinculo) => vinculo.arquivoMidiaId));
      // R4-688-14: qualquer vínculo clínico (declarado ou persistido) passa pela guarda de visibilidade da
      // ficha (DELETED some); a restrição de papel continua só para fotos. Uma leitura de ficha por paciente.
      const fichasVisiveis = new Map<string, boolean>();
      const permitidos: ArquivoMidiaOrm[] = [];
      for (const arquivo of arquivos) {
        const declarado = this.extrairVinculoClinico(arquivo.metadados?.vinculoClinico);
        const foto = fotosClinicas.has(arquivo.id) || declarado?.tipo === 'evolucao_fotografica';
        if (!foto && !declarado) {
          permitidos.push(arquivo);
          continue;
        }
        if (foto && usuario.papel === 'Patient') continue;
        try {
          if (foto) await this.garantirAcessoEvolucaoFotografica(gerenciador, tenantId, arquivo, usuario);
          if (!fichasVisiveis.has(arquivo.pacienteId)) {
            fichasVisiveis.set(arquivo.pacienteId, await this.fichaVisivel(gerenciador, tenantId, arquivo.pacienteId, usuario));
          }
          if (!fichasVisiveis.get(arquivo.pacienteId)) continue;
          permitidos.push(arquivo);
        } catch (erro) {
          if (erro instanceof NotFoundException) continue;
          throw erro;
        }
      }
      return permitidos.map((arquivo) => this.resumirArquivo(arquivo));
    });
  }

  async solicitarUploadMidia(
    tenantId: string,
    dados: SolicitarUploadMidiaDto,
    usuario: UsuarioAutenticado,
    vinculo: Record<string, string> = {}
  ) {
    if (dados.vinculoClinico && usuario.papel === 'Patient') {
      throw new ForbiddenException('Paciente nao pode vincular anexo a registro clinico.');
    }
    return this.solicitarUploadMidiaInterno(tenantId, dados, vinculo, usuario);
  }

  async solicitarUploadMidiaFormularioPublico(
    tenantId: string,
    dados: SolicitarUploadMidiaDto,
    vinculo: Record<string, string>
  ) {
    return this.solicitarUploadMidiaInterno(tenantId, dados, vinculo);
  }

  private async solicitarUploadMidiaInterno(
    tenantId: string,
    dados: SolicitarUploadMidiaDto,
    vinculo: Record<string, string>,
    usuario?: UsuarioAutenticado
  ) {
    validarDuracaoMidia(dados.tipo, dados.duracaoSegundos);
    validarUploadSolicitado(dados.tipo, dados.mimeType, dados.tamanhoBytes);
    const id = randomUUID();
    const bucket = this.armazenamento.bucket;
    const chaveObjeto = `pendentes/${tenantId}/${dados.pacienteId}/${dados.tipo}/${id}`;

    const { arquivo, expirados } = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      await gerenciador.query('SELECT pg_advisory_xact_lock(hashtext($1))', [tenantId]);
      // CV-02b (R4-688-01/10; todo anexo desde o lote 4): anexo é escrita na ficha; a reserva grava sob FOR SHARE
      // da ficha, com a prova de papel, carteira e arquivamento na própria consulta travada.
      await this.garantirFichaAceitaEscrita(gerenciador, tenantId, dados.pacienteId, usuario);
      const vinculoClinico = dados.vinculoClinico
        ? await this.validarVinculoClinico(gerenciador, tenantId, dados.pacienteId, dados.vinculoClinico)
        : undefined;
      const repositorio = gerenciador.getRepository(ArquivoMidiaOrm);
      const agora = Date.now();
      const pendentes = await repositorio.find({ where: { tenantId, status: 'pendente' } });
      const vencidos = pendentes.filter((item) => item.criadoEm && agora - item.criadoEm.getTime() >= 24 * 60 * 60 * 1000);
      // R4-742-01: a busca acima não trava. A transição vale só para a linha ainda pendente e com a chave lida; uma
      // confirmação que chegou antes fica intacta, e o storage só perde a chave das transições efetivas.
      const expirados: ArquivoMidiaOrm[] = [];
      for (const item of vencidos) {
        const { affected } = await repositorio.update(
          { id: item.id, tenantId, status: 'pendente', chaveObjeto: item.chaveObjeto },
          { status: 'excluido', excluidoEm: new Date(agora) }
        );
        if (affected) expirados.push(item);
      }

      const limite = await this.portalCliente.checarLimite(tenantId, 'armazenamentoMb');
      const reservadoBytes = pendentes
        .filter((item) => !vencidos.includes(item))
        .reduce((total, item) => total + Number(item.metadados?.tamanhoSolicitadoBytes ?? 0), 0);
      if (!limite.permitido || (limite.restante !== null && reservadoBytes + dados.tamanhoBytes > limite.restante * 1024 * 1024)) {
        throw new ForbiddenException(limite.mensagem ?? 'Limite de armazenamento do plano atingido.');
      }

      const arquivo = await repositorio.save(
        repositorio.create({
          id,
          tenantId,
          pacienteId: dados.pacienteId,
          tipo: dados.tipo,
          categoria: dados.categoria ?? (dados.tipo === 'imagem' ? 'foto' : dados.tipo === 'documento' ? 'documento' : 'diario'),
          bucket,
          chaveObjeto,
          mimeType: dados.mimeType,
          tamanhoBytes: '0',
          hashConteudo: undefined,
          status: 'pendente',
          nomeOriginalCriptografado: dados.nomeArquivo ? this.criptografia.criptografar(dados.nomeArquivo) : undefined,
          metadados: { duracaoSegundos: dados.duracaoSegundos, tamanhoSolicitadoBytes: dados.tamanhoBytes, vinculo, vinculoClinico }
        })
      );
      return { arquivo, expirados };
    });

    await Promise.allSettled(expirados.map((item) => this.armazenamento.excluirObjeto(item.bucket, item.chaveObjeto)));

    // CV-02b (R4-688-01/08): antes de assinar a URL, a ficha é relida sob FOR SHARE. DELETED (ou fora do
    // escopo) dá o 404 uniforme sem tocar a mídia; DELETION_PENDING descarta a reserva na mesma transação
    // (protetivo) e dá 409. A confirmação revalida antes de cada efeito, então um upload tardio nunca vira anexo.
    if (await this.descartarReservaSeFichaBloqueada(tenantId, arquivo.id, dados.pacienteId, usuario)) {
      throw new ConflictException(MENSAGEM_ESCRITA_FICHA_BLOQUEADA);
    }

    const metadadosUpload = {
      tenantid: tenantId,
      pacienteid: dados.pacienteId,
      arquivoid: arquivo.id,
      ...vinculo,
      ...this.metadadosVinculoClinico(dados.vinculoClinico)
    };
    const uploadUrl = await this.armazenamento.criarUploadAssinado({
      chaveObjeto,
      mimeType: dados.mimeType,
      tamanhoMaximoBytes: dados.tamanhoBytes,
      metadados: metadadosUpload
    });
    return {
      arquivo: this.resumirArquivo(arquivo),
      uploadUrl,
      uploadHeaders: {
        'Content-Type': dados.mimeType,
        ...(this.armazenamento.usarIfNoneMatch ? { 'If-None-Match': '*' } : {}),
        ...Object.fromEntries(Object.entries(metadadosUpload).map(([chave, valor]) => [`x-amz-meta-${chave}`, valor]))
      },
      expiraEmSegundos: 300
    };
  }

  async confirmarUploadMidia(
    tenantId: string,
    arquivoId: string,
    usuario: UsuarioAutenticado,
    vinculoEsperado: Record<string, string> = {}
  ): Promise<ArquivoMidiaResumo> {
    return this.comoAnexo(() => this.confirmarUploadMidiaInterno(
      tenantId,
      arquivoId,
      vinculoEsperado,
      (gerenciador) => this.obterArquivoPermitido(gerenciador, tenantId, arquivoId, usuario),
      usuario
    ));
  }

  async confirmarUploadMidiaFormularioPublico(
    tenantId: string,
    arquivoId: string,
    pacienteId: string,
    vinculoEsperado: Record<string, string>
  ): Promise<ArquivoMidiaResumo> {
    return this.comoAnexo(() => this.confirmarUploadMidiaInterno(
      tenantId,
      arquivoId,
      vinculoEsperado,
      (gerenciador) => this.obterArquivoDoFormulario(gerenciador, tenantId, arquivoId, pacienteId)
    ));
  }

  /**
   * Ordem deliberada: promove (copia pendente -> confirmado) **antes** de
   * inspecionar, e a inspecao le a copia, nao o original. O cliente so
   * recebeu URL assinada para escrever em `pendentes/...`; a chave
   * `confirmados/...` so passa a existir depois da copia, e ele nunca tem
   * como escrever nela. Por isso a copia e imutavel assim que criada, e
   * validar sobre ela fecha a janela de TOCTOU que existiria se
   * validassemos o objeto pendente e so depois promovessemos: um segundo PUT
   * do cliente para a chave pendente, entre a inspecao e a promocao,
   * trocaria o conteudo que acaba sendo servido sem que a inspecao o tivesse
   * visto. Isso importa mesmo com escrita condicional (`If-None-Match`) na
   * URL de upload, porque o provedor real (Backblaze B2) roda com
   * `ARMAZENAMENTO_S3_IF_NONE_MATCH=false` — a escrita condicional fica
   * desligada exatamente onde a troca seria possivel.
   *
   * Sem trava de concorrencia deliberada: `ExecutorTenant.executar` abre uma
   * transacao por chamada (`DataSource.transaction`), entao um advisory lock
   * pego no primeiro fetch seria liberado antes do pipeline de storage
   * comecar — nao protegeria a parte que importa, so daria a falsa
   * impressao de que protege. Duas confirmacoes concorrentes continuam
   * seguras porque cada tentativa promove para uma chave propria
   * (`confirmados/.../{arquivoId}/{tentativa}`, R4-688-11): a gravacao final
   * relê a linha da midia FOR UPDATE e so ela elege a vencedora (R4-688-12);
   * a perdedora apaga so a propria copia, e a compensacao de falha so apaga o
   * pendente compartilhado quando ela mesma transicionou a reserva (R4-688-15)
   * — nunca duas versoes "ativas" do mesmo anexo. O custo e trabalho redundante de
   * S3 num duplo clique, nao um risco de seguranca.
   *
   * CV-02b: todo anexo confere a ficha (escopo + ciclo de vida) antes de
   * promover, antes de regravar a imagem sanitizada e, sob FOR SHARE, na
   * gravacao final; o replay de anexo ja confirmado e leitura (DELETED some).
   */
  private async confirmarUploadMidiaInterno(
    tenantId: string,
    arquivoId: string,
    vinculoEsperado: Record<string, string>,
    obterArquivo: (gerenciador: EntityManager) => Promise<ArquivoMidiaOrm>,
    usuario?: UsuarioAutenticado
  ): Promise<ArquivoMidiaResumo> {
    let confirmadoPorOutraChamada = false;
    let tentativa: { id: string; chave: string } | undefined;
    const arquivo = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const encontrado = await obterArquivo(gerenciador);
      const vinculoArquivo = (encontrado.metadados?.vinculo ?? {}) as Record<string, string>;
      if (Object.entries(vinculoEsperado).some(([chave, valor]) => vinculoArquivo[chave] !== valor)) {
        throw new NotFoundException('Anexo nao encontrado.');
      }
      if (!usuario || usuario.papel === 'Patient') {
        const declarado = this.extrairVinculoClinico(encontrado.metadados?.vinculoClinico);
        const vinculoClinico = await gerenciador.getRepository(EvolucaoFotograficaArquivoOrm).findOne({
          where: { tenantId, arquivoMidiaId: encontrado.id }
        });
        if (vinculoClinico || declarado?.tipo === 'evolucao_fotografica') {
          if (!usuario) throw new NotFoundException('Anexo nao encontrado.');
          throw new ForbiddenException('Paciente nao pode confirmar imagem de evolucao fotografica.');
        }
      }
      // CV-02b (R4-688-06/09/17): replay é leitura (`obterArquivo` já negou DELETED, antes das guardas de série e
      // retenção); confirmar um pendente é escrita e é recusado aqui, antes de qualquer promoção no storage.
      if (encontrado.status === 'confirmado') {
        if (usuario) await this.garantirAcessoEvolucaoFotografica(gerenciador, tenantId, encontrado, usuario);
      } else if (encontrado.status === 'pendente') {
        await this.garantirFichaAceitaEscrita(gerenciador, tenantId, encontrado.pacienteId, usuario);
        // R4-688-11: destino próprio desta tentativa. Confirmações concorrentes nunca escrevem nem apagam a cópia uma
        // da outra; a gravação final escolhe a vencedora e a perdedora apaga só a própria cópia.
        // R4-742-02: a chave é registrada antes da cópia. Se a remoção falhar ou o processo cair, a conferência
        // (`ProcessadorCopiasAnexo`) ainda a encontra.
        tentativa = {
          id: randomUUID(),
          chave: `confirmados/${tenantId}/${encontrado.pacienteId}/${encontrado.tipo}/${encontrado.id}/${randomUUID()}`
        };
        const repositorioOutbox = gerenciador.getRepository(OutboxEventoOrm);
        await repositorioOutbox.save(repositorioOutbox.create({
          id: tentativa.id,
          tenantId,
          tipo: EVENTO_CONFERIR_COPIA,
          status: 'pendente',
          payload: { arquivoId: encontrado.id, bucket: encontrado.bucket, chaveObjeto: tentativa.chave }
        }));
      }
      return encontrado;
    });
    if (arquivo.status === 'confirmado') return this.resumirArquivo(arquivo);
    if (arquivo.status !== 'pendente' || !tentativa) throw new BadRequestException('Anexo nao pode ser confirmado.');
    const vinculo = (arquivo.metadados?.vinculo ?? {}) as Record<string, string>;

    // Capturados antes de qualquer escrita: `atual`, adiante, pode ser a
    // mesma instancia de entidade que `arquivo` dependendo do ORM/mock, e o
    // bloco final reatribui `chaveObjeto`. Ler direto de `arquivo` depois
    // disso arriscaria pegar o valor ja sobrescrito.
    const bucket = arquivo.bucket;
    const chavePendente = arquivo.chaveObjeto;
    const { id: tentativaId, chave: chaveConfirmada } = tentativa;
    // Verdadeiro enquanto uma escrita remota pode chegar ao storage depois de a chamada falhar (tempo esgotado).
    let escritaIncerta = true;
    const descartarCopia = () => this.descartarCopia(tenantId, tentativaId, bucket, chaveConfirmada, !escritaIncerta);
    const metadadosEsperados = {
      tenantid: tenantId,
      pacienteid: arquivo.pacienteId,
      arquivoid: arquivo.id,
      ...vinculo,
      ...this.metadadosVinculoClinico(this.extrairVinculoClinico(arquivo.metadados?.vinculoClinico))
    };

    let inspecao: { tamanhoBytes: number; mimeType: string; hashConteudo: string; conteudo: Buffer };
    let motivoRejeicao = 'validacao_conteudo';
    try {
      await this.armazenamento.promoverObjeto(bucket, chavePendente, chaveConfirmada);
      escritaIncerta = false;
      inspecao = await this.armazenamento.inspecionarObjeto(bucket, chaveConfirmada, arquivo.tipo, metadadosEsperados);

      if (arquivo.tipo === 'imagem') {
        motivoRejeicao = 'imagem_invalida';
        validarDimensoesImagem(inspecao.conteudo, inspecao.mimeType);
        const sanitizado = removerMetadadosImagem(inspecao.conteudo, inspecao.mimeType);
        if (!sanitizado.equals(inspecao.conteudo)) {
          // R4-688-06: reler a ficha antes de regravar o objeto (sem lock durante o storage).
          await this.exigirFichaAceitaEscritaAgora(tenantId, arquivo.pacienteId, usuario);
          escritaIncerta = true;
          await this.armazenamento.substituirObjeto(bucket, chaveConfirmada, sanitizado, inspecao.mimeType, metadadosEsperados);
          escritaIncerta = false;
          inspecao = {
            conteudo: sanitizado,
            mimeType: inspecao.mimeType,
            tamanhoBytes: sanitizado.length,
            hashConteudo: createHash('sha256').update(sanitizado).digest('hex')
          };
        }
      }

      motivoRejeicao = 'antimalware';
      await this.antimalware.garantirConteudoLimpo(inspecao.conteudo);
    } catch (erro) {
      if (this.ehRecusaCicloVida(erro)) {
        // A ficha deixou de aceitar escrita: só a cópia desta tentativa sai; reserva e objeto pendente
        // ficam para a expiração de 24 h (nada é gravado numa ficha bloqueada ou eliminada).
        await descartarCopia();
        throw erro;
      }
      // R4-688-15: primeiro só a cópia exclusiva desta tentativa. O descarte da reserva relê a ficha sob
      // trava (DELETED: preserva a reserva para a expiração) e transiciona a mídia ainda pendente sob
      // FOR UPDATE; o objeto pendente compartilhado só sai se esta tentativa fez a transição.
      await descartarCopia();
      const reservaDescartada = await this.executorTenant.executar(tenantId, async (gerenciador) => {
        const escopo = await obterArquivo(gerenciador);
        if (!(await this.travarFichaVisivel(gerenciador, tenantId, escopo.pacienteId, usuario))) {
          return false;
        }
        const atual = await this.travarArquivoMidia(gerenciador, tenantId, escopo.id);
        if (atual.status !== 'pendente') return false;
        atual.status = 'excluido';
        atual.excluidoEm = new Date();
        atual.metadados = { ...atual.metadados, motivoRejeicao };
        await gerenciador.getRepository(ArquivoMidiaOrm).save(atual);
        return true;
      }).catch(() => false);
      if (reservaDescartada) await Promise.allSettled([this.armazenamento.excluirObjeto(bucket, chavePendente)]);
      throw erro;
    }

    try {
      const confirmado = await this.executorTenant.executar(tenantId, async (gerenciador) => {
        const escopo = await obterArquivo(gerenciador);
        // CV-02b (R4-688-01): confirmar um anexo é escrita na ficha, revalidada sob FOR SHARE na
        // transação que grava `confirmado`. Em falha, o catch abaixo remove só a cópia desta tentativa.
        if (escopo.status === 'pendente') {
          await this.garantirFichaAceitaEscrita(gerenciador, tenantId, escopo.pacienteId, usuario);
        }
        // R4-688-12: a vencedora é eleita na própria linha. Depois do lock da ficha (mesma ordem do descarte e
        // da exclusão), a mídia é relida FOR UPDATE: uma confirmação concorrente já commitada aparece aqui como
        // `confirmado` e esta tentativa vira replay, sem sobrescrever a chave publicada.
        const atual = await this.travarArquivoMidia(gerenciador, tenantId, escopo.id);
        if (atual.status === 'confirmado') {
          confirmadoPorOutraChamada = true;
          if (usuario) {
            await this.garantirAcessoEvolucaoFotografica(gerenciador, tenantId, atual, usuario);
          } else {
            const declarado = this.extrairVinculoClinico(atual.metadados?.vinculoClinico);
            const vinculoClinico = await gerenciador.getRepository(EvolucaoFotograficaArquivoOrm).findOne({
              where: { tenantId, arquivoMidiaId: atual.id }
            });
            if (vinculoClinico || declarado?.tipo === 'evolucao_fotografica') {
              throw new NotFoundException('Anexo nao encontrado.');
            }
          }
          return this.resumirArquivo(atual);
        }
        if (atual.status !== 'pendente') throw new BadRequestException('Anexo nao pode ser confirmado.');
        // R4-742-02: publicar encerra o registro da tentativa na mesma transação. Se a conferência já o recolheu, a
        // cópia pode ter sido apagada, e esta tentativa não vale mais.
        const { affected } = await gerenciador.getRepository(OutboxEventoOrm).update(
          { id: tentativaId, tenantId, status: 'pendente' },
          { status: 'processado', processadoEm: new Date() }
        );
        if (!affected) throw new ConflictException('A confirmacao do anexo demorou demais. Tente novamente.');
        Object.assign(atual, {
          tamanhoBytes: String(inspecao.tamanhoBytes),
          mimeType: inspecao.mimeType,
          hashConteudo: inspecao.hashConteudo,
          chaveObjeto: chaveConfirmada,
          status: 'confirmado',
          confirmadoEm: new Date()
        });
        const salvo = await gerenciador.getRepository(ArquivoMidiaOrm).save(atual);
        await this.confirmarVinculoEvolucaoFotografica(gerenciador, tenantId, salvo, usuario);
        return this.resumirArquivo(salvo);
      });
      await Promise.allSettled([
        this.armazenamento.excluirObjeto(bucket, chavePendente),
        // A vencedora foi outra tentativa: esta cópia nunca foi publicada.
        ...(confirmadoPorOutraChamada ? [descartarCopia()] : [])
      ]);
      return confirmado;
    } catch (erro) {
      // Recusa nossa: a transação foi desfeita e a chave é exclusiva desta tentativa. Em falha de banco, o commit pode
      // ter valido sem a resposta chegar; apagar destruiria o anexo publicado. A conferência decide pelo registro.
      if (erro instanceof HttpException) await descartarCopia();
      throw erro;
    }
  }

  /**
   * R4-742-02: apaga a cópia não publicada com exclusão comprovada e só então encerra o registro da tentativa. Falha
   * aqui não muda a resposta ao usuário: o registro continua aberto e a conferência repete.
   */
  private async descartarCopia(tenantId: string, tentativaId: string, bucket: string, chave: string, encerrar: boolean): Promise<void> {
    try {
      await this.armazenamento.excluirObjetoVerificado(bucket, chave);
      if (!encerrar) return;
      await this.executorTenant.executar(tenantId, (gerenciador) =>
        gerenciador.getRepository(OutboxEventoOrm).update(
          { id: tentativaId, tenantId, status: 'pendente' },
          { status: 'processado', processadoEm: new Date() }
        )
      );
    } catch {
      // A conferência cuida.
    }
  }

  async gerarAcessoArquivoMidia(tenantId: string, arquivoId: string, usuario: UsuarioAutenticado) {
    const arquivo = await this.comoAnexo(() => this.executorTenant.executar(tenantId, async (gerenciador) => {
      const permitido = await this.obterArquivoPermitido(gerenciador, tenantId, arquivoId, usuario);
      // CV-02b (R4-688-09/17): download é leitura: `obterArquivoPermitido` já deu o 404 uniforme em DELETED, antes
      // das guardas de série e retenção; DELETION_PENDING continua.
      await this.garantirAcessoEvolucaoFotografica(gerenciador, tenantId, permitido, usuario);
      return permitido;
    }));
    if (arquivo.status !== 'confirmado') throw new NotFoundException('Anexo nao encontrado.');
    return { url: await this.armazenamento.criarDownloadAssinado(arquivo.bucket, arquivo.chaveObjeto), expiraEmSegundos: 300 };
  }

  private async garantirAcessoEvolucaoFotografica(
    gerenciador: EntityManager,
    tenantId: string,
    arquivo: ArquivoMidiaOrm,
    usuario: UsuarioAutenticado
  ): Promise<void> {
    const vinculoDeclarado = this.extrairVinculoClinico(arquivo.metadados?.vinculoClinico);
    const vinculo = await gerenciador.getRepository(EvolucaoFotograficaArquivoOrm).findOne({
      where: { tenantId, arquivoMidiaId: arquivo.id }
    });
    if (!vinculo && vinculoDeclarado?.tipo !== 'evolucao_fotografica') return;
    if (usuario.papel !== 'Professional' && usuario.papel !== 'SuperAdmin') {
      throw new ForbiddenException('Imagem clinica restrita a equipe clinica.');
    }
    if (!vinculo) throw new NotFoundException('Imagem clinica nao encontrada.');
    const evolucao = await gerenciador.getRepository(EvolucaoFotograficaOrm).findOne({
      where: { id: vinculo.evolucaoFotograficaId, tenantId, pacienteId: arquivo.pacienteId, excluidaEm: IsNull() }
    });
    if (!evolucao) throw new NotFoundException('Serie fotografica nao encontrada.');
    const consentimento = await gerenciador.getRepository(ConsentimentoEvolucaoFotograficaOrm).findOne({
      where: { id: evolucao.consentimentoId, tenantId, pacienteId: arquivo.pacienteId }
    });
    if (!consentimento || consentimento.retencaoAte < new Date().toISOString().slice(0, 10)) {
      throw new NotFoundException('Imagem clinica fora do prazo de acesso.');
    }
  }

  async excluirArquivoMidia(tenantId: string, arquivoId: string, usuario: UsuarioAutenticado): Promise<void> {
    if (usuario.papel === 'Patient') throw new ForbiddenException('Paciente nao pode excluir anexo do prontuario.');
    await this.comoAnexo(() => this.excluirArquivoMidiaInterno(tenantId, arquivoId, usuario));
  }

  private async excluirArquivoMidiaInterno(tenantId: string, arquivoId: string, usuario: UsuarioAutenticado): Promise<void> {
    // R4-688-13/16/17: todo anexo, com ou sem vínculo clínico (lote 4), segue a regra do lote 1 também nesta rota.
    // 1ª transação (ficha → mídia): visibilidade da ficha primeiro (DELETED: 404 uniforme, inclusive para mídia já
    // excluída e antes das guardas de série/retenção); exclusão nova exige a restrição de foto e ficha que aceita
    // escrita (DELETION_PENDING 409); a decisão fica presa ao estado e à chave lidos sob FOR UPDATE. Os locks
    // terminam antes do storage. Finalização: ficha relida sob trava (DELETED: 404 sem gravar) e mídia FOR UPDATE;
    // só reconcilia a mesma chave. Se uma confirmação trocou a chave no meio, 409 sem gravar: o objeto publicado
    // exige nova decisão.
    const arquivo = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const encontrado = await this.obterArquivoPermitido(gerenciador, tenantId, arquivoId, usuario);
      const ficha = await this.obterFichaNoEscopo(gerenciador, tenantId, encontrado.pacienteId, usuario, true);
      const travado = await this.travarArquivoMidia(gerenciador, tenantId, encontrado.id);
      if (travado.status === 'excluido') return travado;
      await this.garantirAcessoEvolucaoFotografica(gerenciador, tenantId, travado, usuario);
      exigirFichaAceitaEscrita(ficha.statusCicloVida);
      return travado;
    });
    if (arquivo.status === 'excluido') return;
    const chaveDecidida = arquivo.chaveObjeto;
    await this.armazenamento.excluirObjetoVerificado(arquivo.bucket, chaveDecidida);
    await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const escopo = await this.obterArquivoPermitido(gerenciador, tenantId, arquivoId, usuario);
      await this.obterFichaNoEscopo(gerenciador, tenantId, escopo.pacienteId, usuario, true);
      const atual = await this.travarArquivoMidia(gerenciador, tenantId, escopo.id);
      if (atual.chaveObjeto !== chaveDecidida) {
        throw new ConflictException('O anexo mudou durante a exclusao. Recarregue e tente novamente.');
      }
      if (atual.status === 'excluido') return;
      atual.status = 'excluido';
      atual.excluidoEm = new Date();
      await gerenciador.getRepository(ArquivoMidiaOrm).save(atual);
    });
  }

  async listarAcompanhantes(tenantId: string, usuario: UsuarioAutenticado): Promise<AcompanhanteResumo[]> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const pacienteId = await this.filtroPacientesPermitidos(gerenciador, tenantId, usuario);
      const acompanhantes = await gerenciador.getRepository(AcompanhanteOrm).find({
        where: { tenantId, pacienteId },
        order: { criadoEm: 'DESC' },
        take: 50
      });

      return acompanhantes.map((item) => this.resumirAcompanhante(item));
    });
  }

  async criarAcompanhante(
    tenantId: string,
    dados: CriarAcompanhanteDto,
    usuario: UsuarioAutenticado
  ): Promise<AcompanhanteResumo> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      await this.garantirFichaAceitaEscrita(gerenciador, tenantId, dados.pacienteId, usuario);
      const acompanhante = await this.criarAcompanhanteInterno(gerenciador, tenantId, dados);
      return this.resumirAcompanhante(acompanhante);
    });
  }

  async sincronizarLote(
    tenantId: string,
    dados: SincronizarLoteMobileDto,
    usuario: UsuarioAutenticado
  ): Promise<{ resultados: ResultadoItemSincronizacao[] }> {
    this.garantirPapelPermitido(usuario);
    const resultados: ResultadoItemSincronizacao[] = [];

    for (const item of dados.itens) {
      try {
        const recursoId = await this.sincronizarItemIdempotente(tenantId, item, usuario);
        resultados.push({ idLocal: item.idLocal, status: 'sincronizado', recursoId });
      } catch (erro) {
        resultados.push({
          idLocal: item.idLocal,
          status: 'erro',
          erro: erro instanceof Error ? erro.message : 'Falha desconhecida ao sincronizar item.'
        });
      }
    }

    return { resultados };
  }

  private async sincronizarItemIdempotente(
    tenantId: string,
    item: ItemSincronizacaoMobileDto,
    usuario: UsuarioAutenticado
  ): Promise<string> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const pacienteId = String(item.payload.pacienteId ?? '');
      const ficha = await this.obterFichaNoEscopo(gerenciador, tenantId, pacienteId, usuario, true);
      const repositorioSync = gerenciador.getRepository(SincronizacaoMobileOrm);
      const existente = await repositorioSync.findOne({ where: { tenantId, pacienteId, idLocal: item.idLocal } });
      if (existente?.recursoId) return existente.recursoId;
      exigirFichaAceitaEscrita(ficha.statusCicloVida);

      const recursoId = await this.sincronizarItem(gerenciador, tenantId, item);
      await repositorioSync.save(
        repositorioSync.create({
          tenantId,
          pacienteId,
          idLocal: item.idLocal,
          tipo: item.tipo,
          status: 'sincronizado',
          recursoTipo: item.tipo,
          recursoId
        })
      );

      return recursoId;
    });
  }

  private async sincronizarItem(gerenciador: EntityManager, tenantId: string, item: ItemSincronizacaoMobileDto): Promise<string> {
    if (item.tipo === 'diario_rapido') {
      const registro = await this.criarLogDiario(gerenciador, tenantId, item.payload as unknown as RegistrarDiarioRapidoDto);
      return registro.id;
    }

    if (item.tipo === 'acompanhante') {
      const acompanhante = await this.criarAcompanhanteInterno(
        gerenciador,
        tenantId,
        item.payload as unknown as CriarAcompanhanteDto
      );
      return acompanhante.id;
    }

    throw new BadRequestException('Midias devem ser enviadas pelo fluxo de upload assinado.');
  }

  private async criarLogDiario(
    gerenciador: EntityManager,
    tenantId: string,
    dados: RegistrarDiarioRapidoDto
  ): Promise<LogDiarioRapidoOrm> {
    return gerenciador.getRepository(LogDiarioRapidoOrm).save(
      gerenciador.getRepository(LogDiarioRapidoOrm).create({
        tenantId,
        pacienteId: dados.pacienteId,
        tipo: dados.tipo,
        valorCriptografado: this.criptografia.criptografar(JSON.stringify(dados.valor)),
        registradoEm: new Date()
      })
    );
  }

  private async criarAcompanhanteInterno(
    gerenciador: EntityManager,
    tenantId: string,
    dados: CriarAcompanhanteDto
  ): Promise<AcompanhanteOrm> {
    return gerenciador.getRepository(AcompanhanteOrm).save(
      gerenciador.getRepository(AcompanhanteOrm).create({
        tenantId,
        pacienteId: dados.pacienteId,
        nomeCriptografado: this.criptografia.criptografar(dados.nome),
        contatoCriptografado: dados.contato ? this.criptografia.criptografar(dados.contato) : undefined,
        pinHash: this.senhas.gerarHash(dados.pin),
        ativo: true
      })
    );
  }

  private garantirPapelPermitido(usuario: UsuarioAutenticado): void {
    if (!['Patient', 'Professional', 'SuperAdmin'].includes(usuario.papel)) {
      throw new ForbiddenException('Usuario sem permissao para operar mobile.');
    }
  }

  /**
   * Filtro das listagens: carteira do papel, sempre sem ficha DELETED (CV-02b lote 4).
   * R4-742-03: a prova da ficha vai dentro da consulta dos dependentes, antes do limite. Uma lista de ids lida antes
   * envelheceria: a ficha eliminada ou transferida entre as duas consultas ainda apareceria.
   */
  private async filtroPacientesPermitidos(
    gerenciador: EntityManager,
    tenantId: string,
    usuario: UsuarioAutenticado,
    pacienteId?: string
  ): Promise<FindOperator<string>> {
    this.garantirPapelPermitido(usuario);
    const condicoes = ["ficha.tenant_id = :tenantFicha", "ficha.status_ciclo_vida <> 'DELETED'"];
    const parametros: Record<string, unknown> = { tenantFicha: tenantId };
    if (pacienteId) {
      condicoes.push('ficha.id = :idFicha');
      parametros.idFicha = pacienteId;
    }
    if (usuario.papel === 'Patient') {
      const paciente = await gerenciador.getRepository(PacienteOrm).findOne({
        where: { tenantId, usuarioId: usuario.usuarioId, arquivadoEm: IsNull(), statusCicloVida: Not('DELETED') },
        select: { id: true }
      });
      if (!paciente) throw new ForbiddenException('Usuario nao possui paciente vinculado.');
      condicoes.push('ficha.arquivado_em is null', 'ficha.usuario_id = :usuarioFicha');
      parametros.usuarioFicha = usuario.usuarioId;
    }
    if (usuario.papel === 'Professional') {
      condicoes.push('ficha.arquivado_em is null', 'ficha.profissional_responsavel_id = :profissionalFicha');
      parametros.profissionalFicha = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
    }
    return Raw((coluna) => `exists (select 1 from pacientes ficha where ficha.id = ${coluna} and ${condicoes.join(' and ')})`, parametros);
  }

  /** Leitura: escopo do papel e ficha não eliminada, sem trava. */
  private async garantirPacientePermitido(
    gerenciador: EntityManager,
    tenantId: string,
    pacienteId: string,
    usuario: UsuarioAutenticado
  ): Promise<void> {
    await this.obterFichaNoEscopo(gerenciador, tenantId, pacienteId, usuario, false);
  }

  /**
   * CV-02b: ficha com a prova de escopo (papel, carteira, arquivamento) e sem DELETED, na própria consulta
   * (travada FOR SHARE quando é escrita).
   * Sem usuário (formulário público), o escopo é o paciente já provado pelo fluxo. Ausente: 404 uniforme.
   */
  private async obterFichaNoEscopo(
    gerenciador: EntityManager,
    tenantId: string,
    pacienteId: string,
    usuario: UsuarioAutenticado | undefined,
    travar: boolean
  ): Promise<PacienteOrm> {
    const where: Record<string, unknown> = { id: pacienteId, tenantId, arquivadoEm: IsNull(), statusCicloVida: Not('DELETED') };
    if (usuario) {
      this.garantirPapelPermitido(usuario);
      if (usuario.papel === 'Patient') where.usuarioId = usuario.usuarioId;
      if (usuario.papel === 'Professional') {
        where.profissionalResponsavelId = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
      }
    }
    const ficha = await gerenciador.getRepository(PacienteOrm).findOne({
      where,
      select: { id: true, statusCicloVida: true },
      ...(travar ? { lock: { mode: 'pessimistic_read' as const } } : {})
    });
    if (!ficha) throw new NotFoundException(MENSAGEM_FICHA_AUSENTE);
    return ficha;
  }

  /** Escrita na ficha (anexo, diário, acompanhante): FOR SHARE, escopo completo, 404 em DELETED e 409 em DELETION_PENDING. */
  private async garantirFichaAceitaEscrita(
    gerenciador: EntityManager,
    tenantId: string,
    pacienteId: string,
    usuario?: UsuarioAutenticado
  ): Promise<void> {
    const ficha = await this.obterFichaNoEscopo(gerenciador, tenantId, pacienteId, usuario, true);
    exigirFichaAceitaEscrita(ficha.statusCicloVida);
  }

  /** Releitura curta antes de um efeito no storage; o lock termina com a transação, antes do efeito. */
  private async exigirFichaAceitaEscritaAgora(tenantId: string, pacienteId: string, usuario?: UsuarioAutenticado): Promise<void> {
    await this.executorTenant.executar(tenantId, (gerenciador) =>
      this.garantirFichaAceitaEscrita(gerenciador, tenantId, pacienteId, usuario)
    );
  }

  /**
   * R4-688-08: relê a ficha sob FOR SHARE e, se ela não aceita mais escrita, descarta a reserva na mesma
   * transação. Ficha DELETED ou fora do escopo: 404 sem gravar. Devolve true quando descartou.
   */
  private async descartarReservaSeFichaBloqueada(
    tenantId: string,
    arquivoId: string,
    pacienteId: string,
    usuario?: UsuarioAutenticado
  ): Promise<boolean> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const ficha = await this.obterFichaNoEscopo(gerenciador, tenantId, pacienteId, usuario, true);
      if (fichaAceitaEscrita(ficha.statusCicloVida)) return false;
      await gerenciador.getRepository(ArquivoMidiaOrm).update(
        { id: arquivoId, tenantId, status: 'pendente' },
        { status: 'excluido', excluidoEm: new Date() }
      );
      return true;
    });
  }

  /** Leitura de anexo clínico já sabido clínico: false quando a ficha sumiu (DELETED ou fora do escopo). */
  private async fichaVisivel(
    gerenciador: EntityManager,
    tenantId: string,
    pacienteId: string,
    usuario: UsuarioAutenticado | undefined
  ): Promise<boolean> {
    try {
      await this.obterFichaNoEscopo(gerenciador, tenantId, pacienteId, usuario, false);
      return true;
    } catch (erro) {
      if (erro instanceof NotFoundException) return false;
      throw erro;
    }
  }

  /** Como `fichaVisivel`, sob FOR SHARE: base de um descarte protetivo (DELETION_PENDING permite). */
  private async travarFichaVisivel(
    gerenciador: EntityManager,
    tenantId: string,
    pacienteId: string,
    usuario: UsuarioAutenticado | undefined
  ): Promise<boolean> {
    try {
      await this.obterFichaNoEscopo(gerenciador, tenantId, pacienteId, usuario, true);
      return true;
    } catch (erro) {
      if (erro instanceof NotFoundException) return false;
      throw erro;
    }
  }

  /** R4-688-12/13/15: relê a mídia FOR UPDATE; o estado lido aqui é o que vale para a transição. */
  private async travarArquivoMidia(gerenciador: EntityManager, tenantId: string, arquivoId: string): Promise<ArquivoMidiaOrm> {
    const arquivo = await gerenciador.getRepository(ArquivoMidiaOrm).findOne({
      where: { id: arquivoId, tenantId },
      lock: { mode: 'pessimistic_write' }
    });
    if (!arquivo) throw new NotFoundException('Anexo nao encontrado.');
    return arquivo;
  }

  private ehRecusaCicloVida(erro: unknown): boolean {
    return (erro instanceof ConflictException && erro.message === MENSAGEM_ESCRITA_FICHA_BLOQUEADA) || this.ehFichaAusente(erro);
  }

  private ehFichaAusente(erro: unknown): boolean {
    return erro instanceof NotFoundException && erro.message === MENSAGEM_FICHA_AUSENTE;
  }

  /** R4-742-05: nas rotas por id de anexo, ficha eliminada ou fora do escopo responde igual a anexo inexistente. */
  private async comoAnexo<T>(operacao: () => Promise<T>): Promise<T> {
    try {
      return await operacao();
    } catch (erro) {
      if (this.ehFichaAusente(erro)) throw new NotFoundException('Anexo nao encontrado.');
      throw erro;
    }
  }

  private resumirAcompanhante(item: AcompanhanteOrm): AcompanhanteResumo {
    return {
      id: item.id,
      tenantId: item.tenantId,
      pacienteId: item.pacienteId,
      ativo: item.ativo,
      criadoEm: item.criadoEm
    };
  }

  private async obterArquivoPermitido(
    gerenciador: EntityManager,
    tenantId: string,
    arquivoId: string,
    usuario: UsuarioAutenticado
  ): Promise<ArquivoMidiaOrm> {
    const arquivo = await gerenciador.getRepository(ArquivoMidiaOrm).findOne({ where: { id: arquivoId, tenantId } });
    if (!arquivo) throw new NotFoundException('Anexo nao encontrado.');
    await this.garantirPacientePermitido(gerenciador, tenantId, arquivo.pacienteId, usuario);
    return arquivo;
  }

  private async obterArquivoDoFormulario(
    gerenciador: EntityManager,
    tenantId: string,
    arquivoId: string,
    pacienteId: string
  ): Promise<ArquivoMidiaOrm> {
    const arquivo = await gerenciador.getRepository(ArquivoMidiaOrm).findOne({
      where: { id: arquivoId, tenantId, pacienteId }
    });
    if (!arquivo) throw new NotFoundException('Anexo nao encontrado.');
    await this.obterFichaNoEscopo(gerenciador, tenantId, pacienteId, undefined, false);
    return arquivo;
  }

  private resumirArquivo(arquivo: ArquivoMidiaOrm): ArquivoMidiaResumo {
    return {
      id: arquivo.id,
      pacienteId: arquivo.pacienteId,
      tipo: arquivo.tipo,
      categoria: arquivo.categoria,
      nomeArquivo: arquivo.nomeOriginalCriptografado && Buffer.isBuffer(arquivo.nomeOriginalCriptografado)
        ? this.criptografia.descriptografar(arquivo.nomeOriginalCriptografado)
        : undefined,
      mimeType: arquivo.mimeType,
      tamanhoBytes: arquivo.tamanhoBytes,
      hashConteudo: arquivo.hashConteudo,
      status: arquivo.status,
      vinculoClinico: this.extrairVinculoClinico(arquivo.metadados?.vinculoClinico),
      criadoEm: arquivo.criadoEm,
      confirmadoEm: arquivo.confirmadoEm
    };
  }

  private async validarVinculoClinico(
    gerenciador: EntityManager,
    tenantId: string,
    pacienteId: string,
    vinculo: VinculoClinicoAnexoDto
  ): Promise<VinculoClinicoArquivo> {
    const onde = { id: vinculo.recursoId, tenantId, pacienteId };
    const encontrado =
      vinculo.tipo === 'consulta'
        ? await gerenciador.getRepository(AgendaConsultaOrm).findOne({ where: onde })
        : vinculo.tipo === 'avaliacao_antropometrica'
          ? await gerenciador.getRepository(AvaliacaoAntropometricaOrm).findOne({ where: { ...onde, excluidaEm: IsNull() } })
          : vinculo.tipo === 'documento_emitido'
            ? await gerenciador.getRepository(DocumentoEmitidoOrm).findOne({ where: onde })
            : await gerenciador.getRepository(EvolucaoFotograficaOrm).findOne({ where: { ...onde, excluidaEm: IsNull() } });
    if (!encontrado) throw new NotFoundException('Vinculo clinico nao encontrado.');
    return { tipo: vinculo.tipo, recursoId: vinculo.recursoId };
  }

  private metadadosVinculoClinico(vinculo?: VinculoClinicoArquivo | VinculoClinicoAnexoDto): Record<string, string> {
    return vinculo ? { vinculoclinicotipo: vinculo.tipo, vinculoclinicoid: vinculo.recursoId } : {};
  }

  private extrairVinculoClinico(valor: unknown): VinculoClinicoArquivo | undefined {
    if (!valor || typeof valor !== 'object') return undefined;
    const candidato = valor as Partial<VinculoClinicoArquivo>;
    if (
      (candidato.tipo !== 'consulta' && candidato.tipo !== 'avaliacao_antropometrica' && candidato.tipo !== 'documento_emitido' && candidato.tipo !== 'evolucao_fotografica') ||
      typeof candidato.recursoId !== 'string'
    ) return undefined;
    return { tipo: candidato.tipo, recursoId: candidato.recursoId };
  }

  /** A confirmacao do objeto e o vinculo clinico ocorrem na mesma transacao tenant-scoped. */
  private async confirmarVinculoEvolucaoFotografica(gerenciador: EntityManager, tenantId: string, arquivo: ArquivoMidiaOrm, usuario?: UsuarioAutenticado): Promise<void> {
    const vinculo = this.extrairVinculoClinico(arquivo.metadados?.vinculoClinico);
    if (vinculo?.tipo !== 'evolucao_fotografica') return;
    if (usuario?.papel === 'Patient') throw new ForbiddenException('Paciente nao pode confirmar imagem de evolucao fotografica.');
    if (arquivo.tipo !== 'imagem' || arquivo.categoria !== 'foto') {
      throw new BadRequestException('Arquivo de evolucao fotografica deve ser uma imagem clinica.');
    }
    const evolucao = await gerenciador.getRepository(EvolucaoFotograficaOrm).findOne({
      where: { id: vinculo.recursoId, tenantId, pacienteId: arquivo.pacienteId, excluidaEm: IsNull() }
    });
    if (!evolucao) throw new NotFoundException('Serie fotografica nao encontrada.');
    const consentimento = await gerenciador.getRepository(ConsentimentoEvolucaoFotograficaOrm).findOne({
      where: { id: evolucao.consentimentoId, tenantId, pacienteId: arquivo.pacienteId, revogadoEm: IsNull() }
    });
    if (!consentimento || consentimento.retencaoAte < new Date().toISOString().slice(0, 10)) {
      throw new BadRequestException('O consentimento fotografico nao esta mais ativo.');
    }
    const repositorio = gerenciador.getRepository(EvolucaoFotograficaArquivoOrm);
    await repositorio.save(repositorio.create({ tenantId, evolucaoFotograficaId: evolucao.id, arquivoMidiaId: arquivo.id }));
  }
}
