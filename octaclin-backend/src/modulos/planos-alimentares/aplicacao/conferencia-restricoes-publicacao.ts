import { BadRequestException, ConflictException, ForbiddenException, HttpException, Injectable } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { createHash } from 'node:crypto';
import type { EntityManager } from 'typeorm';
import { ServicoFeatureFlags } from '../../../infraestrutura/feature-flags/servico-feature-flags';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { ServicoConcessoesPermissao } from '../../auth/aplicacao/servico-concessoes-permissao';
import type { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { registrarAuditoriaNaTransacao } from '../../../infraestrutura/auditoria/servico-auditoria';
import { lerRestricoesVerificadas, type RestricaoVerificada } from './servico-leitura-restricao';
import { autorizarPendenciaRestricao } from './autorizacao-pendencia-restricao';
import { exigirReadCommitted } from './integridade-avaliacao-restricoes';
import { falharRestricao } from './falha-restricao';

/**
 * FOOD06 P4-2a: conferência humana das restrições ao publicar o plano (decisão do proprietário de 2026-12-04, UX A da P4-2).
 * O sistema NÃO compara alimentos com restrições (sem mapeamento nem regra validada, ATV-1): só exige que o profissional
 * declare que conferiu a lista atual. A impressão cobre as restrições que decidem a conferência (clínicas confirmadas ativas ou
 * em reavaliação e escolhas confirmadas), inclusive as que o usuário não vê; nunca o texto livre. Quem não vê todas as clínicas
 * (sem a concessão, Q6) não publica: o aviso não revela conteúdo, só que existem (NUX-A1).
 */
export const VERSAO_CONFERENCIA_RESTRICOES = 'food06-conferencia-publicacao-v1' as const;

export interface ItemConferencia {
  id: string; estado: 'ativa' | 'em_reavaliacao'; alvoDeclarado?: string; subtipoClinico?: string; gravidade?: string; classificacaoPeloPaciente?: 'nao_sabe';
}
export interface ConferenciaRestricoes {
  escopo: 'completo' | 'autoria'; exigeConferencia: boolean; registrosNaoVisiveis: boolean;
  clinicas: ItemConferencia[]; escolhas: ItemConferencia[]; paraConferir: number; impressao: string;
}
export type ResultadoConferencia = 'conferida' | 'sem_restricoes_clinicas';
/** Quem confere, já normalizado e com a concessão resolvida na transação (antes de travar paciente e plano). */
export interface EscopoConferencia { tenantId: string; usuarioId: string; completo: boolean }

const PESO_GRAVIDADE: Readonly<Record<string, number>> = Object.freeze({ grave: 0, moderada: 1, leve: 2 });
const vigente = (i: RestricaoVerificada) => i.confirmacao === 'confirmada' && (i.estado === 'ativa' || i.estado === 'em_reavaliacao');
const natureza = (i: RestricaoVerificada) => (i.conteudo as { natureza?: string }).natureza;

function projetar(i: RestricaoVerificada): ItemConferencia {
  const c = i.conteudo as { alvoDeclarado?: string; subtipoClinico?: string; gravidade?: string; classificacaoPeloPaciente?: string; natureza?: string };
  const naoSabe = c.classificacaoPeloPaciente === 'nao_sabe';
  return {
    id: i.id, estado: i.estado as ItemConferencia['estado'],
    ...(c.alvoDeclarado !== undefined ? { alvoDeclarado: c.alvoDeclarado } : {}),
    ...(c.natureza === 'clinica' && !naoSabe && c.subtipoClinico ? { subtipoClinico: c.subtipoClinico } : {}),
    ...(c.natureza === 'clinica' && !naoSabe && c.gravidade ? { gravidade: c.gravidade } : {}),
    ...(naoSabe ? { classificacaoPeloPaciente: 'nao_sabe' as const } : {})
  };
}

/** Resumo puro: decide o que exige conferência, o que o usuário vê e a impressão das entradas que decidem. */
export function resumirConferencia(itens: RestricaoVerificada[], usuarioId: string, completo: boolean): ConferenciaRestricoes {
  const visivel = (i: RestricaoVerificada) => completo || i.autorUsuarioId === usuarioId;
  const clinicas = itens.filter(i => vigente(i) && natureza(i) === 'clinica');
  const escolhas = itens.filter(i => vigente(i) && natureza(i) === 'escolha');
  const peso = (i: RestricaoVerificada) => PESO_GRAVIDADE[(i.conteudo as { gravidade?: string }).gravidade ?? ''] ?? 3;
  const ordenadas = clinicas.filter(visivel).map((i, posicao) => ({ i, posicao }))
    .sort((a, b) => peso(a.i) - peso(b.i) || a.posicao - b.posicao).map(x => x.i);
  // R4 MÉDIA 1: a impressão cobre só o que o usuário vê. Clínica invisível já bloqueia por registrosNaoVisiveis; escolha de outro
  // autor (pode ser dado sensível, LGPD art. 5º, II) não pode ser inferida comparando a impressão com a própria listagem.
  const impressao = createHash('sha256').update(JSON.stringify({
    v: VERSAO_CONFERENCIA_RESTRICOES,
    r: [...clinicas, ...escolhas].filter(visivel).map(i => [i.id, i.revisao, i.estado, i.confirmacao, natureza(i)])
      .sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : String(a[0]) > String(b[0]) ? 1 : 0))
  })).digest('hex');
  return {
    escopo: completo ? 'completo' : 'autoria',
    exigeConferencia: clinicas.length > 0,
    registrosNaoVisiveis: clinicas.some(i => !visivel(i)),
    clinicas: ordenadas.map(projetar),
    escolhas: escolhas.filter(visivel).map(projetar),
    paraConferir: itens.filter(i => visivel(i) && i.confirmacao === 'pendente' && i.estado === 'ativa' && natureza(i) !== 'preferencia').length,
    impressao
  };
}

/** Regra da publicação. Mensagens fixas, sem conteúdo clínico. */
export function exigirConferenciaNaPublicacao(c: ConferenciaRestricoes, informada: string | undefined): ResultadoConferencia {
  if (c.registrosNaoVisiveis) {
    throw new ConflictException('Há restrições registradas que você não vê. Peça a quem tem a permissão clínica para conferir e publicar.');
  }
  if ((c.exigeConferencia || informada !== undefined) && informada !== c.impressao) {
    throw new ConflictException('As restrições do paciente mudaram ou não foram conferidas. Confira a lista atual antes de publicar.');
  }
  return c.exigeConferencia ? 'conferida' : 'sem_restricoes_clinicas';
}

@Injectable()
export class ConferenciaRestricoesPublicacao {
  constructor(private readonly flags: ServicoFeatureFlags, private readonly concessoes: ServicoConcessoesPermissao,
    private readonly cripto: CriptografiaDadosSensiveis, private readonly executor: ExecutorTenant) {}

  /**
   * Leitura para a tela de publicação (rota sob a flag). Prova a carteira do profissional sob lock na transação, lê e resume;
   * uma auditoria por consulta, sem conteúdo. Mesma regra que a publicação vai aplicar.
   */
  async consultar(usuario: UsuarioAutenticado, pacienteId: string): Promise<ConferenciaRestricoes> {
    if (!usuario || !isUUID(usuario.tenantId) || !isUUID(usuario.usuarioId) || !isUUID(pacienteId)) throw new BadRequestException('Solicitação inválida.');
    if (usuario.papel !== 'Professional') throw new ForbiddenException('Operação não autorizada.');
    usuario = { ...usuario, tenantId: usuario.tenantId.toLowerCase(), usuarioId: usuario.usuarioId.toLowerCase() };
    pacienteId = pacienteId.toLowerCase();
    try { return await this.executor.executar(usuario.tenantId, async g => {
      await exigirReadCommitted(g);
      if (await autorizarPendenciaRestricao(g, usuario, pacienteId, 'leitura') !== 'profissional') throw new ForbiddenException('Operação não autorizada.');
      const conferencia = await this.ler(g, usuario, pacienteId);
      await registrarAuditoriaNaTransacao(g, { tenantId: usuario.tenantId, usuarioId: usuario.usuarioId,
        acao: 'restricoes.conferencia_consultar', recursoTipo: 'paciente', recursoId: pacienteId, metadados: {} });
      return conferencia;
    }); } catch (erro) { return falharRestricao(erro); }
  }

  /** A conferência só vale com a flag `restricoes.clinicas` ligada para o tenant; desligada, a publicação segue como antes. */
  async ligada(tenantId: string): Promise<boolean> {
    return (await this.flags.habilitada(tenantId, 'restricoes.clinicas')) === true;
  }

  /**
   * Resolve quem confere na transação recebida: só Professional, tenant da transação igual ao do usuário (R4 BAIXA 3), read
   * committed e caixa normalizada (BAIXA 4). A concessão trava usuário e concessão; por isso a publicação chama isto ANTES de
   * travar paciente e plano, na ordem global de locks (BAIXA 2). Erro que não seja negação da concessão é relançado.
   */
  async resolverEscopo(g: EntityManager, tenantId: string, usuario: UsuarioAutenticado): Promise<EscopoConferencia> {
    if (usuario?.papel !== 'Professional' || typeof tenantId !== 'string' || typeof usuario.tenantId !== 'string'
      || typeof usuario.usuarioId !== 'string' || tenantId.toLowerCase() !== usuario.tenantId.toLowerCase()) {
      throw new ForbiddenException('Operação não autorizada.');
    }
    await exigirReadCommitted(g);
    const escopo = { tenantId: tenantId.toLowerCase(), usuarioId: usuario.usuarioId.toLowerCase() };
    let completo = false;
    try { await this.concessoes.exigir(escopo.tenantId, escopo.usuarioId, 'restricoes.confirmar', g); completo = true; }
    catch (erro) { if (!(erro instanceof ForbiddenException)) throw erro; }
    return { ...escopo, completo };
  }

  /** Lê e resume na transação recebida (quem chama já provou a carteira sob lock). */
  async lerResumo(g: EntityManager, escopo: EscopoConferencia, pacienteId: string): Promise<ConferenciaRestricoes> {
    const itens = await lerRestricoesVerificadas(g, this.cripto, escopo.tenantId, pacienteId.toLowerCase());
    return resumirConferencia(itens, escopo.usuarioId, escopo.completo);
  }

  async ler(g: EntityManager, usuario: UsuarioAutenticado, pacienteId: string): Promise<ConferenciaRestricoes> {
    return this.lerResumo(g, await this.resolverEscopo(g, usuario?.tenantId, usuario), pacienteId);
  }

  /**
   * Regra da publicação. Falha de integridade ou limite (que pode vir de linha que o usuário não vê) vira mensagem genérica
   * (R4 BAIXA 6); erro não HTTP é relançado (vira 500 sem detalhe).
   */
  async exigir(g: EntityManager, escopo: EscopoConferencia, pacienteId: string, informada: string | undefined): Promise<ResultadoConferencia> {
    let resumo: ConferenciaRestricoes;
    try { resumo = await this.lerResumo(g, escopo, pacienteId); }
    catch (erro) { if (erro instanceof HttpException) throw new ConflictException('Operação indisponível ou concorrente.'); throw erro; }
    return exigirConferenciaNaPublicacao(resumo, informada);
  }
}
