import { EntityManager } from 'typeorm';
import { STATUS_CONSULTA_TERMINAIS } from '../dominio/aviso-consulta';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import { travarConsultaComFicha } from './ficha-da-consulta';
import type { ResultadoGoogleCalendar } from './servico-google-calendar';

/**
 * R4-691-43 / R4-709: escritas do OctaClin num evento do Google já vinculado à consulta (remarcação,
 * reprocessamento da Agenda e da Central).
 *
 * Desde a decisão do proprietário de 2026-12-15, o OctaClin é a fonte do horário do evento de uma consulta: a
 * importação não aplica horário vindo do Google. Por isso não há estado de coordenação gravado na consulta; o que
 * resta é:
 * - PATCH condicional (`If-Match`) com decisão sob lock logo antes do envio (vigência e ficha);
 * - precedência do resumo `googleCalendar`: só o resultado de uma escrita ainda vigente, e não mais antiga que a
 *   do resumo gravado, substitui o resumo.
 */

export interface VinculoEventoGoogle {
  calendarId: string;
  eventId: string;
}

/** Decisão tomada, sob lock, imediatamente antes de um PATCH. */
export type DecisaoEscritaGoogle = 'vigente' | 'superada' | 'ficha_indisponivel';

/** Uma escrita: a ordem dela (relógio do banco no início) e o conteúdo congelado (vínculo + projeção enviada). */
export interface EscritaGoogle<P = unknown> {
  ordem: string;
  chave: string;
  projetar: (consulta: AgendaConsultaOrm) => P;
}

export function chaveEscritaGoogle(vinculo: VinculoEventoGoogle, conteudo: unknown): string {
  return JSON.stringify({ calendarId: vinculo.calendarId, eventId: vinculo.eventId, conteudo });
}

/**
 * Ordem de uma escrita: microssegundos do relógio do banco (`clock_timestamp()`), uma fonte única para todas as
 * instâncias. Lida no início da escrita, antes de qualquer chamada ao Google.
 */
export async function lerOrdemEscritaGoogle(gerenciador: EntityManager): Promise<string> {
  const linhas = (await gerenciador.query(
    'SELECT (extract(epoch from clock_timestamp()) * 1000000)::bigint::text AS ordem'
  )) as Array<{ ordem?: unknown }>;
  const ordem = linhas?.[0]?.ordem;
  if (typeof ordem !== 'string' || !/^\d+$/.test(ordem)) throw new Error('Ordem da escrita Google indisponivel.');
  return ordem;
}

/** Congela o conteúdo que o escritor vai transmitir agora para o evento vinculado. */
export function iniciarEscritaGoogle<P>(
  consulta: AgendaConsultaOrm,
  vinculo: VinculoEventoGoogle,
  projetar: (consulta: AgendaConsultaOrm) => P,
  ordem: string
): EscritaGoogle<P> {
  return { ordem, chave: chaveEscritaGoogle(vinculo, projetar(consulta)), projetar };
}

/** A consulta (relida) ainda está aberta, no mesmo vínculo e produz exatamente o conteúdo congelado. */
export function escritaGoogleVigente(consulta: AgendaConsultaOrm, escrita: EscritaGoogle): boolean {
  if ((STATUS_CONSULTA_TERMINAIS as readonly string[]).includes(consulta.status)) return false;
  if (!consulta.googleCalendarId || !consulta.googleEventId) return false;
  const vinculo = { calendarId: consulta.googleCalendarId, eventId: consulta.googleEventId };
  return chaveEscritaGoogle(vinculo, escrita.projetar(consulta)) === escrita.chave;
}

/**
 * Decisão única, sob o lock ficha → consulta, logo antes do PATCH (R4-709-03): ficha que não aceita escrita não
 * envia; conteúdo superado não envia. Não grava nada.
 */
export async function decidirEscritaGoogle(
  gerenciador: EntityManager,
  tenantId: string,
  consultaId: string,
  escrita: EscritaGoogle
): Promise<DecisaoEscritaGoogle> {
  const consulta = await travarConsultaComFicha(gerenciador, tenantId, consultaId, {
    finalidade: 'escrita',
    ignorarFichaBloqueada: true
  });
  if (!consulta) return 'ficha_indisponivel';
  return escritaGoogleVigente(consulta, escrita) ? 'vigente' : 'superada';
}

/** Resumo gravado com a ordem da escrita que o produziu (metadado interno; não sai nas respostas). */
export type ResumoGoogleOrdenado = ResultadoGoogleCalendar & { ordemEscrita?: string };

function ordemDoResumo(resumo: unknown): bigint | undefined {
  const ordem = (resumo as { ordemEscrita?: unknown } | undefined)?.ordemEscrita;
  return typeof ordem === 'string' && /^\d+$/.test(ordem) ? BigInt(ordem) : undefined;
}

/**
 * R4-709-02/07: o resultado de uma escrita só substitui o resumo `googleCalendar` (gravado sob lock) quando
 * - não foi devolvido como superado pelo adaptador,
 * - a consulta relida ainda pede exatamente o conteúdo daquela escrita, e
 * - a escrita não é mais antiga que a que produziu o resumo atual.
 * Caso contrário o resumo (inclusive ausente) fica intacto.
 */
export function resultadoEscritaGoogleAplicavel(
  consulta: AgendaConsultaOrm,
  google: ResultadoGoogleCalendar,
  escrita: EscritaGoogle,
  resumoAtual: unknown
): boolean {
  if (!google.sincronizado && google.motivo === 'remarcacao_superada') return false;
  if (!escritaGoogleVigente(consulta, escrita)) return false;
  const ordemAtual = ordemDoResumo(resumoAtual);
  return ordemAtual === undefined || BigInt(escrita.ordem) >= ordemAtual;
}

export function resumoGoogleOrdenado(google: ResultadoGoogleCalendar, escrita: EscritaGoogle): ResumoGoogleOrdenado {
  return { ...google, ordemEscrita: escrita.ordem };
}

/** Remove o metadado interno de ordem de um resumo `googleCalendar` antes de devolvê-lo (R4-709-09). */
export function semOrdemEscritaGoogle<T>(resumo: T): T {
  if (!resumo || typeof resumo !== 'object' || !('ordemEscrita' in (resumo as object))) return resumo;
  const { ordemEscrita: _ordem, ...resto } = resumo as Record<string, unknown>;
  return resto as T;
}
