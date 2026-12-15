import { randomUUID } from 'node:crypto';
import { EntityManager } from 'typeorm';
import { STATUS_CONSULTA_TERMINAIS } from '../dominio/aviso-consulta';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import { travarConsultaComFicha } from './ficha-da-consulta';
import type { ResultadoGoogleCalendar } from './servico-google-calendar';

/**
 * R4-691-43 / R4-709-01..04: coordenação das escritas do OctaClin num evento do Google já vinculado à consulta.
 * Usada por todo escritor (remarcação e reprocessamento da Agenda, reprocessamento da Central).
 *
 * Estado em `payload.escritaGoogle` (metadados de coordenação, sem dado clínico):
 * - `emVoo`: escritas iniciadas e ainda sem resultado gravado (id → início). Enquanto houver uma dentro da validade,
 *   a importação de horário espera (falha a rodada e preserva o sync token).
 * - `versoes`: etags que o OctaClin escreveu ou substituiu com sucesso. Um evento importado com uma dessas versões é
 *   eco de escrita nossa ou retrato anterior a ela, nunca uma edição feita no Google depois.
 */
export const VALIDADE_ESCRITA_GOOGLE_EM_VOO_MS = 2 * 60 * 1000;
const LIMITE_VERSOES_GOOGLE = 20;

export interface VinculoEventoGoogle {
  calendarId: string;
  eventId: string;
}

/** Decisão tomada, sob lock, imediatamente antes de um PATCH. */
export type DecisaoEscritaGoogle = 'vigente' | 'superada' | 'ficha_indisponivel';

/** Uma escrita de um escritor: o id dela e o conteúdo congelado (vínculo + projeção que ele transmite). */
export interface EscritaGoogle<P = unknown> {
  escritaId: string;
  chave: string;
  projetar: (consulta: AgendaConsultaOrm) => P;
}

interface EstadoEscritaGoogle {
  emVoo?: Record<string, string>;
  versoes?: string[];
}

export function chaveEscritaGoogle(vinculo: VinculoEventoGoogle, conteudo: unknown): string {
  return JSON.stringify({ calendarId: vinculo.calendarId, eventId: vinculo.eventId, conteudo });
}

/** Congela o conteúdo que o escritor vai transmitir agora para o evento vinculado. */
export function iniciarEscritaGoogle<P>(
  consulta: AgendaConsultaOrm,
  vinculo: VinculoEventoGoogle,
  projetar: (consulta: AgendaConsultaOrm) => P,
  escritaId: string = randomUUID()
): EscritaGoogle<P> {
  return { escritaId, chave: chaveEscritaGoogle(vinculo, projetar(consulta)), projetar };
}

/** A consulta (relida) ainda está aberta, no mesmo vínculo e produz exatamente o conteúdo congelado. */
export function escritaGoogleVigente(consulta: AgendaConsultaOrm, escrita: EscritaGoogle): boolean {
  if ((STATUS_CONSULTA_TERMINAIS as readonly string[]).includes(consulta.status)) return false;
  if (!consulta.googleCalendarId || !consulta.googleEventId) return false;
  const vinculo = { calendarId: consulta.googleCalendarId, eventId: consulta.googleEventId };
  return chaveEscritaGoogle(vinculo, escrita.projetar(consulta)) === escrita.chave;
}

function lerEstado(consulta: AgendaConsultaOrm): EstadoEscritaGoogle {
  const bruto = (consulta.payload as Record<string, unknown> | undefined)?.escritaGoogle;
  return bruto && typeof bruto === 'object' ? (bruto as EstadoEscritaGoogle) : {};
}

function gravarEstado(consulta: AgendaConsultaOrm, estado: EstadoEscritaGoogle): void {
  consulta.payload = { ...(consulta.payload ?? {}), escritaGoogle: estado };
}

function emVooValidas(estado: EstadoEscritaGoogle, agora: Date): Record<string, string> {
  return Object.fromEntries(
    Object.entries(estado.emVoo ?? {}).filter(
      ([, desde]) => agora.getTime() - new Date(desde).getTime() < VALIDADE_ESCRITA_GOOGLE_EM_VOO_MS
    )
  );
}

/** Marca (ou renova) a escrita como em voo. Muta a consulta; o chamador grava. */
export function marcarEscritaGoogleEmVoo(consulta: AgendaConsultaOrm, escritaId: string, agora = new Date()): void {
  const estado = lerEstado(consulta);
  gravarEstado(consulta, { ...estado, emVoo: { ...emVooValidas(estado, agora), [escritaId]: agora.toISOString() } });
}

/** Encerra a escrita e registra as versões que ela escreveu ou substituiu. Muta a consulta; o chamador grava. */
export function concluirEscritaGoogle(
  consulta: AgendaConsultaOrm,
  escritaId: string,
  versoes: ReadonlyArray<string | undefined> = [],
  agora = new Date()
): void {
  const estado = lerEstado(consulta);
  const emVoo = emVooValidas(estado, agora);
  delete emVoo[escritaId];
  const novas = versoes.filter((versao): versao is string => typeof versao === 'string' && versao.length > 0);
  const todas = [...(estado.versoes ?? []).filter((versao) => !novas.includes(versao)), ...novas];
  gravarEstado(consulta, { emVoo, versoes: todas.slice(-LIMITE_VERSOES_GOOGLE) });
}

export function escritaGoogleEmVoo(consulta: AgendaConsultaOrm, agora = new Date()): boolean {
  return Object.keys(emVooValidas(lerEstado(consulta), agora)).length > 0;
}

export function versaoGoogleConhecida(consulta: AgendaConsultaOrm, etag?: string): boolean {
  return Boolean(etag) && (lerEstado(consulta).versoes ?? []).includes(etag as string);
}

/**
 * Decisão única, sob o lock ficha → consulta, logo antes do PATCH (R4-709-03): ficha que não aceita escrita não
 * envia; conteúdo superado não envia; vigente renova a marca de escrita em voo.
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
  if (!escritaGoogleVigente(consulta, escrita)) return 'superada';
  marcarEscritaGoogleEmVoo(consulta, escrita.escritaId);
  await gerenciador.getRepository(AgendaConsultaOrm).save(consulta);
  return 'vigente';
}

/** As versões são só metadado de coordenação: nunca vão para `notificacoes` nem para `payload.googleCalendar`. */
export function semVersoesGoogle(google: ResultadoGoogleCalendar): ResultadoGoogleCalendar {
  if (!google.sincronizado || !google.versoesGoogle) return google;
  const { versoesGoogle: _versoes, ...resto } = google;
  return resto;
}

/** O resultado de uma escrita só vale se a consulta relida sob lock ainda pede exatamente aquele conteúdo. */
export function resultadoEscritaGoogleVigente(
  consulta: AgendaConsultaOrm,
  google: ResultadoGoogleCalendar,
  escrita: EscritaGoogle
): boolean {
  if (!google.sincronizado && google.motivo === 'remarcacao_superada') return false;
  return escritaGoogleVigente(consulta, escrita);
}
