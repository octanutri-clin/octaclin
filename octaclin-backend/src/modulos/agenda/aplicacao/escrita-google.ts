import { EntityManager } from 'typeorm';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import { travarConsultaComFicha } from './ficha-da-consulta';
import type { ResultadoGoogleCalendar } from './servico-google-calendar';

/**
 * R4-691-43 / R4-709: escritas do OctaClin no Google Calendar (criação, remarcação, cancelamento e reprocessamento
 * da Agenda e da Central).
 *
 * O OctaClin é a fonte do horário do evento de uma consulta (decisão do proprietário de 2026-12-15). O estado do
 * Google fica em colunas próprias da consulta, gravadas só por este módulo, com SQL explícito e sob o lock da
 * consulta (R4-709-10): vínculo (`google_calendar_id`, `google_event_id`, `google_event_html_link`), resumo
 * (`google_resumo`) e sequências (`google_resumo_seq`, `google_escrita_seq`).
 * - Cada escrita aloca, sob o lock da operação que a origina, um número estritamente crescente por consulta
 *   (R4-709-13). O resultado só substitui o resumo quando a escrita ainda é vigente e é mais nova que a do resumo.
 * - O PATCH é condicional (`If-Match`), com decisão sob lock logo antes do envio (vigência e ficha).
 * - Evento que acabou vinculado com conteúdo que a consulta já não pede vira falha reprocessável (R4-709-11).
 */

export interface VinculoEventoGoogle {
  calendarId: string;
  eventId: string;
}

/** Decisão tomada, sob lock, imediatamente antes de um PATCH. */
export type DecisaoEscritaGoogle = 'vigente' | 'superada' | 'ficha_indisponivel';

/**
 * Uma escrita no Google: número alocado sob lock, tipo, vínculo conhecido no início (ausente quando a operação
 * partiu de consulta sem evento) e o conteúdo congelado (só para escrita de evento: criação e PATCH).
 */
export interface EscritaGoogle<P = unknown> {
  seq: string;
  tipo: 'evento' | 'cancelamento';
  vinculoInicial?: VinculoEventoGoogle;
  chave: string;
  projetar: (consulta: AgendaConsultaOrm) => P;
}

/** Erro fixo da falha reprocessável de evento desatualizado (sem dado do paciente nem texto do Google). */
export const ERRO_EVENTO_GOOGLE_DESATUALIZADO = 'Evento do Google desatualizado; reprocesse para atualizar.';

export const SQL_ALOCAR_SEQ_ESCRITA_GOOGLE = `WITH alocada AS (
    UPDATE agenda_consultas SET google_escrita_seq = google_escrita_seq + 1
    WHERE id = $1 AND tenant_id = $2
    RETURNING google_escrita_seq
  )
  SELECT google_escrita_seq::text AS seq FROM alocada`;

export const SQL_GRAVAR_VINCULO_GOOGLE = `UPDATE agenda_consultas
    SET google_calendar_id = $3, google_event_id = $4, google_event_html_link = $5, atualizado_em = now()
  WHERE id = $1 AND tenant_id = $2`;

export const SQL_GRAVAR_RESUMO_GOOGLE = `UPDATE agenda_consultas
    SET google_resumo = $3::jsonb, google_resumo_seq = $4::bigint, atualizado_em = now()
  WHERE id = $1 AND tenant_id = $2`;

function vinculoDaConsulta(consulta: AgendaConsultaOrm): VinculoEventoGoogle | undefined {
  return consulta.googleCalendarId && consulta.googleEventId
    ? { calendarId: consulta.googleCalendarId, eventId: consulta.googleEventId }
    : undefined;
}

function mesmoVinculo(a: VinculoEventoGoogle | undefined, b: VinculoEventoGoogle | undefined): boolean {
  return Boolean(a && b && a.calendarId === b.calendarId && a.eventId === b.eventId);
}

function seqValida(valor: unknown): bigint {
  const texto = typeof valor === 'number' ? String(valor) : valor;
  return typeof texto === 'string' && /^\d+$/.test(texto) ? BigInt(texto) : 0n;
}

/**
 * R4-709-13: aloca o número da escrita. Deve rodar na transação que trava a consulta para originar a escrita
 * (o UPDATE também trava a linha): números estritamente crescentes por consulta, sem relógio e sem empate. Uma
 * transação desfeita não grava resultado, então o número perdido não inverte nada.
 */
export async function alocarSeqEscritaGoogle(gerenciador: EntityManager, tenantId: string, consultaId: string): Promise<string> {
  const linhas = (await gerenciador.query(SQL_ALOCAR_SEQ_ESCRITA_GOOGLE, [consultaId, tenantId])) as Array<{ seq?: unknown }>;
  const seq = linhas?.[0]?.seq;
  if (typeof seq !== 'string' || !/^[1-9]\d*$/.test(seq)) throw new Error('Sequencia da escrita Google indisponivel.');
  return seq;
}

function chaveConteudo(consulta: AgendaConsultaOrm, projetar: (consulta: AgendaConsultaOrm) => unknown): string {
  return JSON.stringify(projetar(consulta) ?? null);
}

/** Congela a escrita de evento (criação ou PATCH) com o vínculo e o conteúdo que a consulta tem agora. */
export function iniciarEscritaGoogle<P>(
  consulta: AgendaConsultaOrm,
  projetar: (consulta: AgendaConsultaOrm) => P,
  seq: string
): EscritaGoogle<P> {
  return { seq, tipo: 'evento', vinculoInicial: vinculoDaConsulta(consulta), chave: chaveConteudo(consulta, projetar), projetar };
}

/** Escrita de cancelamento do evento (DELETE, ou constatação de que não há evento). */
export function iniciarCancelamentoGoogle(consulta: AgendaConsultaOrm, seq: string): EscritaGoogle {
  return { seq, tipo: 'cancelamento', vinculoInicial: vinculoDaConsulta(consulta), chave: '', projetar: () => undefined };
}

/**
 * O conteúdo desta escrita ainda é o que a consulta pede. Escrita de evento: consulta não cancelada e mesma
 * projeção (status encerrado estável, como `concluida`, não supera a escrita: R4-709-12). Cancelamento: consulta
 * cancelada.
 */
function conteudoVigente(consulta: AgendaConsultaOrm, escrita: EscritaGoogle): boolean {
  if (escrita.tipo === 'cancelamento') return consulta.status === 'cancelada';
  return consulta.status !== 'cancelada' && chaveConteudo(consulta, escrita.projetar) === escrita.chave;
}

/** Vigência antes do PATCH: o mesmo vínculo do início e o mesmo conteúdo. */
export function escritaGoogleVigente(consulta: AgendaConsultaOrm, escrita: EscritaGoogle): boolean {
  return mesmoVinculo(vinculoDaConsulta(consulta), escrita.vinculoInicial) && conteudoVigente(consulta, escrita);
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

/** Grava o vínculo do evento (SQL explícito; o chamador já trava a consulta) e o reflete na entidade em memória. */
export async function gravarVinculoGoogle(
  gerenciador: EntityManager,
  tenantId: string,
  consulta: AgendaConsultaOrm,
  google: { calendarId: string; eventId: string; htmlLink?: string }
): Promise<void> {
  const htmlLink = google.htmlLink ?? null;
  await gerenciador.query(SQL_GRAVAR_VINCULO_GOOGLE, [consulta.id, tenantId, google.calendarId, google.eventId, htmlLink]);
  consulta.googleCalendarId = google.calendarId;
  consulta.googleEventId = google.eventId;
  consulta.googleEventHtmlLink = htmlLink ?? undefined;
}

async function gravarResumo(
  gerenciador: EntityManager,
  tenantId: string,
  consulta: AgendaConsultaOrm,
  resumo: ResultadoGoogleCalendar,
  seq: bigint
): Promise<void> {
  const semMarca = semMetadadosInternos(resumo) as ResultadoGoogleCalendar;
  await gerenciador.query(SQL_GRAVAR_RESUMO_GOOGLE, [consulta.id, tenantId, JSON.stringify(semMarca), seq.toString()]);
  consulta.googleResumo = semMarca as unknown as Record<string, unknown>;
  consulta.googleResumoSeq = seq.toString();
}

/**
 * R4-709-02/07/10/11/13: grava, sob o lock da consulta já tomado pelo chamador, o resultado de uma escrita no Google.
 * 1. Resultado devolvido como superado pelo adaptador (decisão antes do PATCH): nada muda; quem superou escreve.
 * 2. Evento sincronizado e consulta sem vínculo: o vínculo é adotado (o evento existe e precisa ser alcançável).
 * 3. Escrita vigente (mesmo vínculo do início, ou nenhum, e mesmo conteúdo) e mais nova que a do resumo: o
 *    resultado vira o resumo.
 * 4. Escrita não vigente que partiu sem vínculo, com a consulta agora vinculada: o evento tem conteúdo que a
 *    consulta já não pede (ou nenhuma escrita o descreve). Vira falha reprocessável, salvo se um resultado
 *    sincronizado mais novo já descreve o evento.
 * 5. Qualquer outro caso: nada muda.
 * Devolve `true` quando gravou algo.
 */
export async function registrarResultadoGoogle(
  gerenciador: EntityManager,
  tenantId: string,
  consulta: AgendaConsultaOrm,
  google: ResultadoGoogleCalendar,
  escrita: EscritaGoogle
): Promise<boolean> {
  if (!google.sincronizado && google.motivo === 'remarcacao_superada') return false;
  const seq = BigInt(escrita.seq);
  const seqResumo = seqValida(consulta.googleResumoSeq);
  let gravou = false;
  if (google.sincronizado && !vinculoDaConsulta(consulta)) {
    await gravarVinculoGoogle(gerenciador, tenantId, consulta, google);
    gravou = true;
  }
  const vinculo = vinculoDaConsulta(consulta);
  const vinculoDoResultado = google.sincronizado ? { calendarId: google.calendarId, eventId: google.eventId } : undefined;
  const vinculoConfere = escrita.vinculoInicial
    ? mesmoVinculo(vinculo, escrita.vinculoInicial)
    : !vinculo || mesmoVinculo(vinculo, vinculoDoResultado);
  if (vinculoConfere && conteudoVigente(consulta, escrita)) {
    if (seq > seqResumo) {
      await gravarResumo(gerenciador, tenantId, consulta, google, seq);
      gravou = true;
    }
    return gravou;
  }
  if (escrita.vinculoInicial || !vinculo) return gravou;
  const resumoAtual = resumoGoogleDaConsulta(consulta);
  if (resumoAtual?.sincronizado && seqResumo > seq) return gravou;
  await gravarResumo(
    gerenciador,
    tenantId,
    consulta,
    { sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_DESATUALIZADO },
    seq > seqResumo ? seq : seqResumo
  );
  return true;
}

/** Remove o metadado de ordem do resumo legado (R4-709-09) e a marca interna `criadoAgora`. */
function semMetadadosInternos(resumo: unknown): ResultadoGoogleCalendar | undefined {
  if (!resumo || typeof resumo !== 'object') return undefined;
  const { ordemEscrita: _ordem, criadoAgora: _criado, ...resto } = resumo as Record<string, unknown>;
  return resto as unknown as ResultadoGoogleCalendar;
}

/**
 * Resumo do Google da consulta: a coluna própria quando já gravada por uma escrita (seq > 0); antes disso, o
 * resumo legado em `notificacoes.googleCalendar` / `payload.googleCalendar`.
 */
export function resumoGoogleDaConsulta(consulta: AgendaConsultaOrm): ResultadoGoogleCalendar | undefined {
  if (seqValida(consulta.googleResumoSeq) > 0n) return semMetadadosInternos(consulta.googleResumo);
  const notificacoes = consulta.notificacoes as { googleCalendar?: unknown } | undefined;
  const payload = consulta.payload as { googleCalendar?: unknown } | undefined;
  return semMetadadosInternos(notificacoes?.googleCalendar ?? payload?.googleCalendar);
}
