import { NotFoundException } from '@nestjs/common';
import { EntityManager, IsNull, Not } from 'typeorm';
import { exigirFichaAceitaEscrita, fichaAceitaEscrita } from '../../pacientes/aplicacao/ciclo-vida-escrita-clinica';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';

/**
 * CV-02b lote 2 (agenda). Finalidade da escrita sobre uma consulta já existente:
 * - `escrita`: remarcar, desfecho, pagamento, follow-up, reprocessar integrações. DELETION_PENDING responde 409.
 * - `cancelamento`: cancelar continua em DELETION_PENDING (decisão do proprietário de 2026-12-11: cancelar reduz o
 *   tratamento, como revogar o consentimento fotográfico). Em DELETED, as duas respondem 404.
 */
export type FinalidadeEscritaConsulta = 'escrita' | 'cancelamento';

export interface OpcoesTravarConsultaComFicha {
  finalidade: FinalidadeEscritaConsulta;
  /** Filtros de escopo já usados pelo chamador (carteira do profissional, paciente do portal, evento do Google). */
  escopo?: { profissionalId?: string; pacienteId?: string; googleEventId?: string };
  /** Carteira do Professional sobre a ficha: responsável e não arquivada (semântica existente do cancelamento). */
  pacienteResponsavelId?: string;
  mensagemNaoEncontrada?: string;
  /**
   * Caminhos de sistema (sincronização do Google): ficha bloqueada não é erro, é "nada a aplicar". Devolve
   * `undefined` em vez de 404/409, para a sincronização não falhar em laço nem segurar o sync token.
   */
  ignorarFichaBloqueada?: boolean;
}

/**
 * Trava a ficha e depois a consulta, nesta ordem (a mesma de criar consulta e do lote 1: ficha → recurso).
 *
 * 1. Lê a consulta no escopo, sem lock, só para saber o paciente.
 * 2. Trava a ficha em FOR SHARE, filtrando DELETED (404 uniforme de consulta). Serializa com a eliminação
 *    (FOR UPDATE na ficha) até o commit da transação do chamador.
 * 3. Na finalidade `escrita`, DELETION_PENDING responde 409.
 * 4. Trava a consulta em FOR UPDATE, com o mesmo escopo e o mesmo paciente.
 *
 * Deve rodar dentro da transação que grava a consulta.
 */
export async function travarConsultaComFicha(
  gerenciador: EntityManager,
  tenantId: string,
  consultaId: string,
  opcoes: OpcoesTravarConsultaComFicha
): Promise<AgendaConsultaOrm | undefined> {
  const mensagem = opcoes.mensagemNaoEncontrada ?? 'Consulta nao encontrada.';
  const filtro = { id: consultaId, tenantId, ...definidos(opcoes.escopo ?? {}) };
  const repositorio = gerenciador.getRepository(AgendaConsultaOrm);

  const previa = await repositorio.findOne({ where: filtro });
  if (!previa) throw new NotFoundException(mensagem);

  const ficha = await gerenciador.getRepository(PacienteOrm).findOne({
    select: { id: true, statusCicloVida: true },
    where: {
      id: previa.pacienteId,
      tenantId,
      statusCicloVida: Not('DELETED'),
      ...(opcoes.pacienteResponsavelId
        ? { profissionalResponsavelId: opcoes.pacienteResponsavelId, arquivadoEm: IsNull() }
        : {})
    },
    lock: { mode: 'pessimistic_read' }
  });
  if (!ficha) {
    if (opcoes.ignorarFichaBloqueada) return undefined;
    throw new NotFoundException(mensagem);
  }
  if (opcoes.finalidade === 'escrita') {
    if (opcoes.ignorarFichaBloqueada && !fichaAceitaEscrita(ficha.statusCicloVida)) return undefined;
    exigirFichaAceitaEscrita(ficha.statusCicloVida);
  }

  const consulta = await repositorio.findOne({
    where: { ...filtro, pacienteId: previa.pacienteId },
    lock: { mode: 'pessimistic_write' }
  });
  if (!consulta) throw new NotFoundException(mensagem);
  return consulta;
}

function definidos<T extends Record<string, string | undefined>>(valores: T): Partial<T> {
  return Object.fromEntries(Object.entries(valores).filter(([, valor]) => valor !== undefined)) as Partial<T>;
}

/**
 * CV-02b lote 2 (R4-691-09): estado da ficha na fronteira de um efeito externo.
 * - `aceita`: estados que aceitam escrita (allowlist da CV-02);
 * - `em_eliminacao`: DELETION_PENDING (só efeitos protetivos, como remover o evento sem aviso);
 * - `indisponivel`: DELETED, ausente ou desconhecido. Nenhum efeito externo.
 */
export type EstadoFichaParaEfeitos = 'aceita' | 'em_eliminacao' | 'indisponivel';

export async function lerEstadoFichaParaEfeitos(
  gerenciador: EntityManager,
  tenantId: string,
  pacienteId: string
): Promise<EstadoFichaParaEfeitos> {
  const ficha = await gerenciador.getRepository(PacienteOrm).findOne({
    select: { id: true, statusCicloVida: true },
    where: { id: pacienteId, tenantId }
  });
  if (fichaAceitaEscrita(ficha?.statusCicloVida)) return 'aceita';
  return ficha?.statusCicloVida === 'DELETION_PENDING' ? 'em_eliminacao' : 'indisponivel';
}

/**
 * CV-02b lote 2 (opção C, R4-691-02/04): releitura da ficha antes de cada efeito externo, fora de transação
 * de escrita. `true` só para ficha que aceita escrita; DELETION_PENDING, DELETED e ausente são `false`.
 */
export async function fichaAceitaEfeitosExternos(
  gerenciador: EntityManager,
  tenantId: string,
  pacienteId: string
): Promise<boolean> {
  return (await lerEstadoFichaParaEfeitos(gerenciador, tenantId, pacienteId)) === 'aceita';
}

/**
 * CV-02b lote 2 (R4-691-07/10): a remoção síncrona do evento recém-criado só acontece quando a propriedade
 * exclusiva dele está provada sem lock durante o HTTP:
 * - a ficha está DELETED ou ausente. É terminal, e toda escrita da agenda trava a ficha filtrando DELETED, então
 *   nenhuma tentativa concorrente consegue vincular o evento depois desta leitura;
 * - e a consulta ainda não tem esse evento vinculado. A ficha é lida antes da consulta: uma vinculação feita antes
 *   da eliminação já terminou de gravar quando a eliminação confirma (FOR UPDATE espera o FOR SHARE).
 * Em DELETION_PENDING a ficha pode voltar a aceitar escrita e outra tentativa pode adotar o mesmo id determinístico
 * (409 + GET). Por isso não há remoção síncrona: o evento fica para a reconciliação (adoção pela próxima
 * sincronização ou limpeza pela eliminação, CV-04), registrada como janela residual na tarefa.
 */
export async function podeCompensarEventoCriado(
  gerenciador: EntityManager,
  tenantId: string,
  pacienteId: string,
  consultaId: string,
  eventId: string
): Promise<boolean> {
  if ((await lerEstadoFichaParaEfeitos(gerenciador, tenantId, pacienteId)) !== 'indisponivel') return false;
  const consulta = await gerenciador.getRepository(AgendaConsultaOrm).findOne({
    select: { id: true, googleEventId: true },
    where: { id: consultaId, tenantId },
    lock: { mode: 'pessimistic_read' }
  });
  return consulta?.googleEventId !== eventId;
}

/**
 * CV-02b lote 2 (R4-691-11): quando a gravação do resultado externo não trava a ficha, a consulta só volta para
 * a resposta se a ficha ainda existe (DELETION_PENDING é leitura sem efeitos). Ficha DELETED ou ausente devolve
 * `undefined`, para o chamador responder o 404 uniforme sem o payload anterior.
 */
export async function lerConsultaSemGravar(
  gerenciador: EntityManager,
  tenantId: string,
  consultaId: string,
  mensagemNaoEncontrada = 'Consulta nao encontrada.'
): Promise<AgendaConsultaOrm | undefined> {
  const atual = await gerenciador.getRepository(AgendaConsultaOrm).findOne({ where: { id: consultaId, tenantId } });
  if (!atual) throw new NotFoundException(mensagemNaoEncontrada);
  const estado = await lerEstadoFichaParaEfeitos(gerenciador, tenantId, atual.pacienteId);
  return estado === 'indisponivel' ? undefined : atual;
}
