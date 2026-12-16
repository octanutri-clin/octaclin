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

/**
 * R4-709-19: o resumo também é espelhado no JSON legado (`notificacoes` e `payload`), com o número que o gravou
 * (`googleCalendarSeq`). A versão anterior do código lê e regrava só `googleCalendar` e preserva as demais chaves;
 * assim, depois de um rollback e da volta a esta versão, um JSON com o mesmo número e outro conteúdo só pode ter
 * sido regravado pela versão anterior (ver `resumoGoogleDaConsulta`).
 */
export const SQL_GRAVAR_RESUMO_GOOGLE = `UPDATE agenda_consultas
    SET google_resumo = $3::jsonb, google_resumo_seq = $4::bigint,
      notificacoes = COALESCE(notificacoes, '{}'::jsonb) || jsonb_build_object('googleCalendar', $3::jsonb, 'googleCalendarSeq', $4::text),
      payload = COALESCE(payload, '{}'::jsonb) || jsonb_build_object('googleCalendar', $3::jsonb, 'googleCalendarSeq', $4::text),
      atualizado_em = now()
  WHERE id = $1 AND tenant_id = $2`;

/** Chave do número no espelho legado; nunca sai nas respostas da API. */
export const CHAVE_SEQ_ESPELHO_GOOGLE = 'googleCalendarSeq';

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
  const espelho = { googleCalendar: semMarca, [CHAVE_SEQ_ESPELHO_GOOGLE]: seq.toString() };
  consulta.notificacoes = { ...(consulta.notificacoes ?? {}), ...espelho };
  consulta.payload = { ...(consulta.payload ?? {}), ...espelho };
}

const FALHA_DESATUALIZADO: ResultadoGoogleCalendar = {
  sincronizado: false,
  motivo: 'falha_google_calendar',
  erro: ERRO_EVENTO_GOOGLE_DESATUALIZADO
};

/** "Evento ausente" deixa de ser verdade quando a consulta tem vínculo: o evento existe com conteúdo não confirmado. */
function ausenteDesmentido(consulta: AgendaConsultaOrm): boolean {
  const atual = resumoGoogleDaConsulta(consulta);
  return Boolean(vinculoDaConsulta(consulta) && atual && !atual.sincronizado && atual.motivo === 'evento_google_ausente');
}

/**
 * R4-709-16: depois de adotar um vínculo por fora (importação), sob o mesmo lock. Um resumo "evento ausente" vira
 * falha reprocessável, no mesmo número (correção do mesmo estado, não resultado de outra escrita). Sucesso, falha
 * já reprocessável e resumo vazio (escrita ainda em voo) ficam como estão.
 */
export async function reconhecerVinculoAdotadoGoogle(
  gerenciador: EntityManager,
  tenantId: string,
  consulta: AgendaConsultaOrm
): Promise<boolean> {
  if (!ausenteDesmentido(consulta)) return false;
  await gravarResumo(gerenciador, tenantId, consulta, FALHA_DESATUALIZADO, seqValida(consulta.googleResumoSeq));
  return true;
}

/**
 * R4-709-02/07/10/11/13/15/17/18: grava, sob o lock da consulta já tomado pelo chamador, o resultado de uma escrita
 * no Google.
 * 1. Resultado devolvido como superado pelo adaptador (decisão antes do PATCH): nada muda; quem superou escreve.
 * 2. Evento sincronizado e consulta sem vínculo: o vínculo é adotado (o evento existe e precisa ser alcançável).
 * 3. Escrita vigente (mesmo vínculo do início, ou nenhum, e mesmo conteúdo), com conteúdo efetivamente escrito
 *    (não a recuperação 409 de outro horário, R4-709-15): link novo do mesmo evento é gravado (R4-709-17) e, se
 *    a escrita é mais nova que a do resumo, o resultado vira o resumo.
 * 4. Escrita sem vínculo inicial, consulta agora vinculada, sem o caso 3: o evento tem conteúdo que esta escrita
 *    não confirma. Mais nova que o resumo: falha reprocessável com o número dela. Mais antiga: só corrige um
 *    "evento ausente" desmentido (no número dele); sucesso ou falha mais novos ficam (R4-709-18).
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
  const vinculoDoResultado = google.sincronizado ? { calendarId: google.calendarId, eventId: google.eventId } : undefined;
  if (google.sincronizado && !vinculoDaConsulta(consulta)) {
    await gravarVinculoGoogle(gerenciador, tenantId, consulta, google);
    gravou = true;
  }
  const vinculo = vinculoDaConsulta(consulta);
  const vinculoConfere = escrita.vinculoInicial
    ? mesmoVinculo(vinculo, escrita.vinculoInicial)
    : !vinculo || mesmoVinculo(vinculo, vinculoDoResultado);
  const escrito = !(google.sincronizado && google.conteudoDivergente);
  if (vinculoConfere && escrito && conteudoVigente(consulta, escrita)) {
    // R4-709-17: resultado aceito do mesmo evento com link novo atualiza o link; sem link, o conhecido fica.
    if (google.sincronizado && google.htmlLink && google.htmlLink !== consulta.googleEventHtmlLink && mesmoVinculo(vinculo, vinculoDoResultado)) {
      await gravarVinculoGoogle(gerenciador, tenantId, consulta, google);
      gravou = true;
    }
    if (seq > seqResumo) {
      await gravarResumo(gerenciador, tenantId, consulta, google, seq);
      gravou = true;
    }
    return gravou;
  }
  if (escrita.vinculoInicial || !vinculo) return gravou;
  if (seq > seqResumo) {
    await gravarResumo(gerenciador, tenantId, consulta, FALHA_DESATUALIZADO, seq);
    return true;
  }
  return (await reconhecerVinculoAdotadoGoogle(gerenciador, tenantId, consulta)) || gravou;
}

/** Remove o metadado de ordem do resumo legado (R4-709-09) e a marca interna `criadoAgora`. */
function semMetadadosInternos(resumo: unknown): ResultadoGoogleCalendar | undefined {
  if (!resumo || typeof resumo !== 'object') return undefined;
  const { ordemEscrita: _ordem, criadoAgora: _criado, conteudoDivergente: _divergente, ...resto } = resumo as Record<string, unknown>;
  return resto as unknown as ResultadoGoogleCalendar;
}

/**
 * Resumo do Google da consulta: a coluna própria quando já gravada por uma escrita (seq > 0); antes disso, o
 * resumo legado em `notificacoes.googleCalendar` / `payload.googleCalendar`.
 */
export function resumoGoogleDaConsulta(consulta: AgendaConsultaOrm): ResultadoGoogleCalendar | undefined {
  const seqResumo = seqValida(consulta.googleResumoSeq);
  if (seqResumo > 0n) {
    const coluna = semMetadadosInternos(consulta.googleResumo);
    // R4-709-19: JSON com o mesmo número do resumo e outro conteúdo foi regravado pela versão anterior do código
    // (rollback) depois desta escrita; ele é o estado mais novo. Número diferente ou ausente: save com retrato
    // velho ou legado anterior; a coluna vale.
    for (const fonte of [consulta.notificacoes, consulta.payload] as Array<Record<string, unknown> | undefined>) {
      if (fonte?.[CHAVE_SEQ_ESPELHO_GOOGLE] !== seqResumo.toString()) continue;
      const espelho = semMetadadosInternos(fonte.googleCalendar);
      if (espelho && jsonCanonico(espelho) !== jsonCanonico(coluna)) return espelho;
    }
    return coluna;
  }
  const notificacoes = consulta.notificacoes as { googleCalendar?: unknown } | undefined;
  const payload = consulta.payload as { googleCalendar?: unknown } | undefined;
  return semMetadadosInternos(notificacoes?.googleCalendar ?? payload?.googleCalendar);
}

function jsonCanonico(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(jsonCanonico).join(',')}]`;
  if (valor && typeof valor === 'object') {
    const chaves = Object.keys(valor as Record<string, unknown>).sort();
    return `{${chaves.map((chave) => `${JSON.stringify(chave)}:${jsonCanonico((valor as Record<string, unknown>)[chave])}`).join(',')}}`;
  }
  return JSON.stringify(valor) ?? 'null';
}
