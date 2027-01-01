import { EntityManager } from 'typeorm';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import { marcaDoConteudoGoogle } from './conteudo-evento-google';
import { travarConsultaComFicha } from './ficha-da-consulta';
import { MOTIVO_EVENTO_GOOGLE_CANCELADO, type ResultadoGoogleCalendar } from './servico-google-calendar';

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
  /** R4-798-26: marca do conteúdo da consulta no início. Confirmada a escrita, é guardada com o resumo. */
  conteudo?: string;
  /** R4-779-11: última observação do evento ativo antes desta escrita. */
  vistoAtivo: string;
}

/** Erro fixo da falha reprocessável de evento desatualizado (sem dado do paciente nem texto do Google). */
export const ERRO_EVENTO_GOOGLE_DESATUALIZADO = 'Evento do Google desatualizado; reprocesse para atualizar.';

/**
 * R4-709-44: erro fixo da criação que ficou pendente porque a consulta mudou antes do POST (sem evento no Google).
 * Reprocessável: o próximo reprocessamento cria o evento com o conteúdo vigente.
 */
export const ERRO_EVENTO_GOOGLE_PENDENTE = 'Evento do Google pendente; reprocesse para criar.';

/**
 * R4-709-49: erro fixo da escrita sem vínculo cujo POST saiu e cuja resposta se perdeu (o evento pode existir no
 * Google). Reprocessável: consulta aberta repete o POST idempotente (409 → recuperação); consulta cancelada confere o
 * id determinístico e apaga o evento ativo.
 */
export const ERRO_EVENTO_GOOGLE_INCERTO = 'Evento do Google pode ter sido criado; reprocesse para conferir.';

/**
 * R4-709-29: orientação fixa do evento da consulta que já está cancelado no Google (não reprocessável; o OctaClin não
 * recria nem restaura o evento por conta própria).
 */
export const ERRO_EVENTO_GOOGLE_CANCELADO =
  'O evento desta consulta foi excluído no Google Agenda e não é recriado automaticamente. Se precisar dele, crie o evento direto no Google Agenda.';

/** R4-779-01/07: em `google_destinos`, falta um pedaço da história: agenda não identificada, ou escrita que não a registrou. */
export const DESTINO_GOOGLE_DESCONHECIDO = 'desconhecida';

/** Agendas em que o evento ainda pode estar. `undefined`: a lista não conta a história inteira e não prova nada. */
export function destinosGoogleConhecidos(consulta: AgendaConsultaOrm): string[] | undefined {
  const { googleDestinos: destinos, googleDestinosSeq: seq, googleEscritaSeq: escrita } = consulta;
  const vinculoRegistrado = !consulta.googleEventId || consulta.googleVinculoRegistrado;
  return destinos && seq === (escrita ?? '0') && vinculoRegistrado && !destinos.includes(DESTINO_GOOGLE_DESCONHECIDO) ? destinos : undefined;
}

/**
 * R4-779-04: agenda que vai receber a criação do evento. R4-798-14: também ganha um número de observação, mesmo com a agenda já na lista.
 * Com ele, quem desiste antes do POST só tira a agenda se ninguém mais a preparou nem viu o evento nela.
 */
export const SQL_GRAVAR_DESTINO_GOOGLE = `UPDATE agenda_consultas SET google_destinos = CASE
      WHEN COALESCE($3::text, 'desconhecida') = ANY(google_destinos) THEN google_destinos
      ELSE array_append(COALESCE(google_destinos, '{desconhecida}'), COALESCE($3::text, 'desconhecida')) END,
    google_visto_ativo = nextval('google_observacoes_seq')
  WHERE id = $1 AND tenant_id = $2 RETURNING google_visto_ativo::text AS visto`;

/**
 * R4-779-11: o Google mostrou, nesta agenda, o evento da consulta ativo. Lista nula já não prova nada. A observação ganha um
 * número mesmo com a agenda já na lista: ele vence qualquer exclusão cuja conferência começou antes.
 */
export const SQL_OBSERVAR_EVENTO_GOOGLE = `UPDATE agenda_consultas SET google_visto_ativo = nextval('google_observacoes_seq'),
    google_destinos = CASE WHEN COALESCE($3::text, 'desconhecida') = ANY(google_destinos) THEN google_destinos
      WHEN google_destinos IS NOT NULL THEN array_append(google_destinos, COALESCE($3::text, 'desconhecida')) END
  WHERE id = $1 AND tenant_id = $2 RETURNING google_visto_ativo::text AS visto`;

/** R4-798-08: uma criação terminou sem resposta e pode ter chegado agora. Nenhuma agenda a mais, mas a ausência conferida antes não vale. */
const SQL_OBSERVAR_CRIACAO_INCERTA = `UPDATE agenda_consultas SET google_visto_ativo = nextval('google_observacoes_seq') WHERE id = $1 AND tenant_id = $2`;

/** R4-779-11: `$n` é o número de observação que a conferência conhecia ao começar. Depois dela, ninguém viu o evento ativo. */
const sqlProvaVigente = (n: number) => `COALESCE(google_visto_ativo, 0) <= $${n}::bigint`;

/** R4-779-01: o Google confirmou, nesta agenda, que o evento da consulta não existe mais. */
export const SQL_TIRAR_DESTINO_GOOGLE = `UPDATE agenda_consultas SET google_destinos = array_remove(google_destinos, $3::text)
  WHERE id = $1 AND tenant_id = $2 AND $3::text = ANY(google_destinos) AND ${sqlProvaVigente(4)}`;

/** Trava a consulta e diz se a prova de uma conferência ainda vale. */
export const SQL_TRAVAR_E_CONFERIR_PROVA_GOOGLE = `SELECT ${sqlProvaVigente(3)} AS vigente FROM agenda_consultas
  WHERE id = $1 AND tenant_id = $2 FOR NO KEY UPDATE`;

/**
 * Nada desta consulta pode estar no Google (`c` é a consulta): a lista conta a história inteira e está vazia, porque nada foi
 * enviado ou porque cada agenda saiu com prova. Com vínculo, só vale se ele foi gravado por uma versão que registra, que põe a
 * agenda dele na lista: uma versão anterior pode ter adotado, sem registrar, um evento restaurado no Google (R4-779-11).
 */
export const SQL_SEM_EVENTO_NO_GOOGLE = `coalesce(c.google_destinos = '{}' and c.google_destinos_seq = c.google_escrita_seq
    and (c.google_event_id is null or c.google_vinculo_registrado), false)`;

/** R4-756-01: escrita alocada com a anterior sem resposta gravada (servidor caiu, resultado superado) apaga a marca.
 * R4-779-07: a lista de destinos só continua valendo se a escrita anterior e o vínculo atual também são de uma versão que
 * registra. */
export const SQL_ALOCAR_SEQ_ESCRITA_GOOGLE = `WITH alocada AS (
    UPDATE agenda_consultas SET google_escrita_seq = google_escrita_seq + 1,
      google_escritas_respondidas = google_escritas_respondidas AND google_escrita_seq = google_resumo_seq,
      google_destinos_seq = google_escrita_seq + 1,
      google_destinos = CASE
        WHEN google_destinos_seq = google_escrita_seq AND (google_event_id IS NULL OR google_vinculo_registrado) THEN google_destinos
        WHEN 'desconhecida' = ANY(google_destinos) THEN google_destinos
        ELSE array_append(google_destinos, 'desconhecida') END
    WHERE id = $1 AND tenant_id = $2
    RETURNING google_escrita_seq
  )
  SELECT google_escrita_seq::text AS seq FROM alocada`;

/** R4-779-11: vínculo novo fica registrado (a agenda dele entra na lista logo depois, sob o mesmo lock). O que já existia, não muda. */
export const SQL_GRAVAR_VINCULO_GOOGLE = `UPDATE agenda_consultas
    SET google_calendar_id = $3, google_event_id = $4, google_event_html_link = $5, atualizado_em = now(),
      google_vinculo_registrado = CASE WHEN google_event_id IS NULL THEN true ELSE google_vinculo_registrado END
  WHERE id = $1 AND tenant_id = $2`;

/**
 * R4-709-19/21/25: o resumo também é copiado no JSON legado (`notificacoes` e `payload`, chave `googleCalendar`,
 * sem número), só para que a versão anterior do código continue vendo o estado durante um rollback. Esta versão não
 * lê essa cópia depois que há número; a volta depois de um rollback passa pela reconciliação fora de banda
 * (`scripts/sql/reconciliar-resumo-google-pos-rollback.sql`). R4-709-30: a mesma gravação remove o número que a v5
 * deixava no JSON (`googleCalendarSeq`).
 * R4-798-26: `conteudo` (a marca do conteúdo confirmado) fica só na coluna, e sai na leitura. Uma versão que não a conhece grava o resumo
 * inteiro e a remove.
 */
export const SQL_GRAVAR_RESUMO_GOOGLE = `UPDATE agenda_consultas
    SET google_resumo = $3::jsonb || jsonb_strip_nulls(jsonb_build_object('conteudo', $5::text)), google_resumo_seq = $4::bigint,
      notificacoes = (COALESCE(notificacoes, '{}'::jsonb) - 'googleCalendarSeq') || jsonb_build_object('googleCalendar', $3::jsonb),
      payload = (COALESCE(payload, '{}'::jsonb) - 'googleCalendarSeq') || jsonb_build_object('googleCalendar', $3::jsonb),
      atualizado_em = now()
  WHERE id = $1 AND tenant_id = $2`;

/**
 * CV-04 fatia 3b: o evento da consulta de uma ficha eliminada não existe mais. Tira o vínculo, o link e as cópias legadas, e
 * deixa o resumo que já significa "excluído no Google": é ele que libera a consulta para a limpeza da agenda.
 */
export const SQL_LIMPAR_GOOGLE_DA_FICHA_ELIMINADA = `UPDATE agenda_consultas
    SET google_calendar_id = NULL, google_event_id = NULL, google_event_html_link = NULL, google_vinculo_registrado = NULL,
      google_destinos = '{}', google_destinos_seq = google_escrita_seq + 1, google_escrita_seq = google_escrita_seq + 1, google_resumo_seq = google_escrita_seq + 1, google_resumo = $3::jsonb,
      notificacoes = COALESCE(notificacoes, '{}'::jsonb) - '{googleCalendar,googleCalendarSeq}'::text[],
      payload = COALESCE(payload, '{}'::jsonb) - '{googleCalendar,googleCalendarSeq}'::text[],
      atualizado_em = now()
  WHERE id = $1 AND tenant_id = $2`;

export async function limparGoogleDaFichaEliminada(gerenciador: EntityManager, tenantId: string, consultaId: string): Promise<void> {
  await gerenciador.query(SQL_LIMPAR_GOOGLE_DA_FICHA_ELIMINADA,
    [consultaId, tenantId, JSON.stringify({ sincronizado: false, motivo: MOTIVO_EVENTO_GOOGLE_CANCELADO })]);
}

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
  return { seq, tipo: 'evento', vinculoInicial: vinculoDaConsulta(consulta), chave: chaveConteudo(consulta, projetar), projetar, conteudo: marcaDoConteudoGoogle(consulta), vistoAtivo: consulta.googleVistoAtivo ?? '0' };
}

/** Escrita de cancelamento do evento (DELETE, ou constatação de que não há evento). */
export function iniciarCancelamentoGoogle(consulta: AgendaConsultaOrm, seq: string): EscritaGoogle {
  return { seq, tipo: 'cancelamento', vinculoInicial: vinculoDaConsulta(consulta), chave: '', projetar: () => undefined, vistoAtivo: consulta.googleVistoAtivo ?? '0' };
}

/**
 * R4-798-04: a escrita tinha número, mas ficou provado que nada dela está em trânsito (o Google recusou a versão, e ela foi abandonada).
 * Só o último número alocado: um mais antigo já ficou para trás na alocação seguinte.
 * R4-798-07: um sucesso no resumo é de outra escrita, com o conteúdo de antes. No número desta, ele vira a falha reprocessável; outra falha
 * continua como está. `consulta`: travada por quem chama; sem ela (ficha eliminada), só o número muda.
 */
export async function responderEscritaAbandonada(
  gerenciador: EntityManager, tenantId: string, consultaId: string, seq: string, consulta?: AgendaConsultaOrm
): Promise<void> {
  if (consulta && vinculoDaConsulta(consulta) && consulta.googleEscritaSeq === seq && seqValida(consulta.googleResumoSeq) < BigInt(seq)) {
    const resumo = resumoGoogleDaConsulta(consulta);
    return gravarResumo(gerenciador, tenantId, consulta, resumo && !resumo.sincronizado ? resumo : FALHA_DESATUALIZADO, BigInt(seq));
  }
  await gerenciador.query(`UPDATE agenda_consultas SET google_resumo_seq = google_escrita_seq
    WHERE id = $1 AND tenant_id = $2 AND google_escrita_seq = $3::bigint AND google_resumo_seq < google_escrita_seq`, [consultaId, tenantId, seq]);
}

/** R4-798-26: a marca do conteúdo que o Google confirmou, gravada com o sucesso que o resumo mostra. */
const conteudoConfirmado = (consulta: AgendaConsultaOrm) => (consulta.googleResumo as { conteudo?: string } | null | undefined)?.conteudo;

/**
 * R4-798-26: o sucesso que o resumo mostra veio de uma versão que não guardava o conteúdo. Ele confirmou o que a consulta tinha antes da
 * mudança de agora (`conteudo`), e isso fica guardado para saber depois se ela mudou. Quem chama travou a consulta.
 */
export async function guardarConteudoConfirmado(gerenciador: EntityManager, tenantId: string, consulta: AgendaConsultaOrm, conteudo: string): Promise<void> {
  if (!resumoGoogleDaConsulta(consulta)?.sincronizado || conteudoConfirmado(consulta)) return;
  await gerenciador.query(`UPDATE agenda_consultas SET google_resumo = COALESCE(google_resumo, '{}') || jsonb_build_object('conteudo', $3::text)
    WHERE id = $1 AND tenant_id = $2 AND (google_resumo ->> 'conteudo') IS NULL`, [consulta.id, tenantId, conteudo]);
}

/**
 * R4-798-22: a consulta começou, e o que mudou nela não sai mais para o Google. Se o resumo diz "sincronizado" e o conteúdo de agora não é o
 * confirmado, ele passa a dizer "desatualizado", mesmo que a mudança tenha sido feita depois do início. Se é o mesmo, foi só um reenvio, e o
 * sucesso fica (R4-798-26). Sem a marca, quem confirmou foi uma versão anterior, depois do último pedido: todo pedido a preenche.
 * Se o resumo diz "ausente", ou nada, só faltou alguma coisa se houve um pedido antes do início (`pedidoAntesDoInicio`).
 * É a correção do mesmo estado, no número dele: uma escrita em curso ainda a substitui. Vínculo e agendas não mudam, e o cancelamento
 * continua alcançando o evento. R4-798-27: o primeiro resultado de uma escrita em curso também vale mais, então com o resumo em zero a
 * correção fica em zero, lida pela cópia legada. Um número novo só é alocado se nenhuma escrita existe.
 */
export async function registrarEnvioDispensado(
  gerenciador: EntityManager, tenantId: string, consulta: AgendaConsultaOrm, pedidoAntesDoInicio: boolean
): Promise<void> {
  const resumo = resumoGoogleDaConsulta(consulta);
  if (resumo?.sincronizado) {
    const confirmado = conteudoConfirmado(consulta);
    if (!confirmado || confirmado === marcaDoConteudoGoogle(consulta)) return;
  } else if (!pedidoAntesDoInicio || (resumo && resumo.motivo !== 'evento_google_ausente')) return;
  const nenhumaEscrita = seqValida(consulta.googleEscritaSeq) === 0n;
  await gravarResumo(gerenciador, tenantId, consulta, vinculoDaConsulta(consulta) ? FALHA_DESATUALIZADO : FALHA_PENDENTE,
    nenhumaEscrita ? BigInt(await alocarSeqEscritaGoogle(gerenciador, tenantId, consulta.id)) : seqValida(consulta.googleResumoSeq));
}

/**
 * R4-798-18/23: troca o resumo que esta escrita acabou de gravar, no número dela. Se ele já é de outra mais nova, fica como está: o que
 * esta escrita mostrou continua na lista de agendas.
 */
export async function trocarResumoDaEscrita(
  gerenciador: EntityManager, tenantId: string, consulta: AgendaConsultaOrm, escrita: EscritaGoogle, resumo: ResultadoGoogleCalendar
): Promise<void> {
  if (consulta.googleResumoSeq === escrita.seq) await gravarResumo(gerenciador, tenantId, consulta, resumo, BigInt(escrita.seq));
}

/**
 * O conteúdo desta escrita ainda é o que a consulta pede. Escrita de evento: consulta não cancelada e mesma
 * projeção (status encerrado estável, como `concluida`, não supera a escrita: R4-709-12). Cancelamento: consulta
 * cancelada.
 */
export function conteudoVigente(consulta: AgendaConsultaOrm, escrita: EscritaGoogle): boolean {
  if (escrita.tipo === 'cancelamento') return consulta.status === 'cancelada';
  return consulta.status !== 'cancelada' && chaveConteudo(consulta, escrita.projetar) === escrita.chave;
}

/**
 * Vigência antes do envio: o mesmo vínculo do início e o mesmo conteúdo. R4-709-38: a escrita que partiu sem vínculo
 * (POST) exige que a consulta continue sem vínculo e que nenhuma outra tentativa tenha confirmado, depois do início
 * desta, que o evento foi excluído no Google.
 */
export function escritaGoogleVigente(consulta: AgendaConsultaOrm, escrita: EscritaGoogle): boolean {
  const vinculoConfere = escrita.vinculoInicial
    ? mesmoVinculo(vinculoDaConsulta(consulta), escrita.vinculoInicial)
    : !vinculoDaConsulta(consulta) && !(escrita.tipo === 'evento' && eventoGoogleExcluido(consulta));
  return vinculoConfere && conteudoVigente(consulta, escrita);
}

/**
 * Decisão única, sob o lock ficha → consulta, logo antes do PATCH (R4-709-03): ficha que não aceita escrita não
 * envia; conteúdo superado não envia. R4-779-04: quando o envio é um POST (`destino` informado), grava antes dele a agenda
 * que vai recebê-lo. Não grava mais nada. `conferir` (CV-04 fatia 4b): o que mais quem chama precisa provar sob as mesmas travas.
 */
export async function decidirEscritaGoogle(
  gerenciador: EntityManager,
  tenantId: string,
  consultaId: string,
  escrita: EscritaGoogle,
  destino?: string | null,
  conferir?: (consulta: AgendaConsultaOrm) => Promise<boolean>
): Promise<DecisaoEscritaGoogle> {
  const consulta = await travarConsultaComFicha(gerenciador, tenantId, consultaId, {
    finalidade: escrita.tipo === 'cancelamento' ? 'cancelamento' : 'escrita',
    ignorarFichaBloqueada: true
  });
  if (!consulta) return 'ficha_indisponivel';
  if (!escritaGoogleVigente(consulta, escrita) || (conferir && !(await conferir(consulta)))) return 'superada';
  if (destino !== undefined) {
    const [[{ visto }]] = await gerenciador.query<[Array<{ visto: string }>, number]>(SQL_GRAVAR_DESTINO_GOOGLE, [consultaId, tenantId, destino]);
    // O que o Google responder a este envio é mais novo que tudo o que foi observado até aqui.
    escrita.vistoAtivo = visto;
  }
  return 'vigente';
}

/**
 * R4-709-42: prepara, sob o lock ficha → consulta (finalidade de cancelamento), o cancelamento no Google do evento que
 * um POST já enviado vinculou a uma consulta cancelada no meio. Só devolve a escrita (com número alocado sob este
 * lock) quando a consulta está cancelada e vinculada ao evento do resultado; a ficha eliminada não tem efeito.
 */
export async function prepararCancelamentoDoEventoVinculado(
  gerenciador: EntityManager,
  tenantId: string,
  consultaId: string,
  google: ResultadoGoogleCalendar,
  escritaDoPost: EscritaGoogle
): Promise<EscritaGoogle | undefined> {
  // Só o POST (escrita de evento que partiu sem vínculo): o cancelamento de consulta já vinculada propaga o DELETE.
  if (!google.sincronizado || escritaDoPost.tipo !== 'evento' || escritaDoPost.vinculoInicial) return undefined;
  const consulta = await travarConsultaComFicha(gerenciador, tenantId, consultaId, {
    finalidade: 'cancelamento',
    ignorarFichaBloqueada: true
  });
  if (!consulta || consulta.status !== 'cancelada') return undefined;
  if (!mesmoVinculo(vinculoDaConsulta(consulta), { calendarId: google.calendarId, eventId: google.eventId })) return undefined;
  return iniciarCancelamentoGoogle(consulta, await alocarSeqEscritaGoogle(gerenciador, tenantId, consulta.id));
}

/**
 * Grava o vínculo do evento (SQL explícito; o chamador já trava a consulta) e o reflete na entidade em memória.
 * R4-779-11: `destino` é a agenda em que o evento foi visto ativo; nulo, ela não foi identificada. Vínculo novo sem `destino` só
 * para o evento já visto como excluído (`excluido`).
 */
export async function gravarVinculoGoogle(
  gerenciador: EntityManager,
  tenantId: string,
  consulta: AgendaConsultaOrm,
  google: { calendarId: string; eventId: string; htmlLink?: string },
  visto: { destino?: string | null; excluido?: boolean } = {}
): Promise<void> {
  const htmlLink = google.htmlLink ?? null;
  await gerenciador.query(SQL_GRAVAR_VINCULO_GOOGLE, [consulta.id, tenantId, google.calendarId, google.eventId, htmlLink]);
  if (!consulta.googleEventId && !visto.excluido) await observarEventoGoogle(gerenciador, tenantId, consulta.id, visto.destino ?? null);
  consulta.googleCalendarId = google.calendarId;
  consulta.googleEventId = google.eventId;
  consulta.googleEventHtmlLink = htmlLink ?? undefined;
}

async function gravarResumo(
  gerenciador: EntityManager,
  tenantId: string,
  consulta: AgendaConsultaOrm,
  resumo: ResultadoGoogleCalendar,
  seq: bigint,
  conteudo?: string
): Promise<void> {
  const semMarca = semMetadadosInternos(resumo) as ResultadoGoogleCalendar;
  await gerenciador.query(SQL_GRAVAR_RESUMO_GOOGLE, [consulta.id, tenantId, JSON.stringify(semMarca), seq.toString(), conteudo ?? null]);
  consulta.googleResumo = semMarca as unknown as Record<string, unknown>;
  consulta.googleResumoSeq = seq.toString();
  // R4-709-19/21/25: cópia sem número, só para o código anterior em rollback; a v6 nunca a lê depois do número.
  const espelho = { googleCalendar: semMarca };
  consulta.notificacoes = { ...semNumeroV5(consulta.notificacoes), ...espelho };
  consulta.payload = { ...semNumeroV5(consulta.payload), ...espelho };
}

/** R4-709-30: tira o número que a v5 gravava no JSON legado. */
function semNumeroV5<T extends object>(json: T | undefined): T {
  const { googleCalendarSeq: _v5, ...resto } = (json ?? {}) as T & { googleCalendarSeq?: unknown };
  return resto as T;
}

const FALHA_DESATUALIZADO: ResultadoGoogleCalendar = {
  sincronizado: false,
  motivo: 'falha_google_calendar',
  erro: ERRO_EVENTO_GOOGLE_DESATUALIZADO
};

/**
 * R4-709-54: depois do último POST incerto, um 404 da conferência só encerra a pendência passada esta janela (o POST
 * pode ainda estar terminando no Google; o envio local desiste em 15 s).
 */
export const JANELA_CONFERENCIA_ENVIO_INCERTO_MS = 10 * 60_000;

function instanteValido(valor: unknown): string | undefined {
  return typeof valor === 'string' && Number.isFinite(Date.parse(valor)) ? valor : undefined;
}

function inicioValido(pendencia: ResultadoGoogleCalendar): string | undefined {
  return instanteValido((pendencia as { envioIncertoDesde?: unknown }).envioIncertoDesde);
}

/**
 * R4-709-54/62/64: `envioIncertoEm` é o último POST incerto (só a espera de 10 min); `envioIncertoDesde` é o início
 * da cobertura da conferência, o primeiro POST incerto ainda pendente. Um novo POST incerto sobre uma pendência mantém
 * o início válido dela; pendência sem início válido (gravada antes da v16) o omite, e a conferência então não prova a
 * ausência. Sem pendência, o início é agora: todo POST incerto anterior já foi conferido (inclusive na corrida em que
 * uma conferência falha depois que outra encerrou a pendência, R4-709-64), e a margem de 1 h cobre um POST em voo.
 * R4-709-65: quando o resultado traz o instante em que o próprio POST saiu, o início é o menor entre esse instante e o
 * anterior (resultado atrasado de um POST mais antigo que o da pendência gravada).
 */
function falhaIncerta(origem: 'novo' | ResultadoGoogleCalendar, envioIniciadoEm?: unknown): ResultadoGoogleCalendar {
  const agora = new Date().toISOString();
  // R4-709-65: os resultados podem chegar fora de ordem. O início é o menor entre o da pendência e o instante em que
  // o POST deste resultado saiu; pendência sem início válido continua sem início.
  const envio = instanteValido(envioIniciadoEm);
  const base = origem === 'novo' ? agora : inicioValido(origem);
  const inicio = base && envio && Date.parse(envio) < Date.parse(base) ? envio : base;
  return {
    sincronizado: false,
    motivo: 'falha_google_calendar',
    erro: ERRO_EVENTO_GOOGLE_INCERTO,
    envioIncertoEm: agora,
    ...(inicio ? { envioIncertoDesde: inicio } : {})
  };
}

/**
 * R4-709-53/54: a pendência de envio incerto só termina com um resultado que prove algo sobre o evento de id
 * determinístico: sucesso (vínculo), exclusão confirmada, ou conferência no Google (404 só depois da janela). Falhas
 * da tentativa atual (OAuth, configuração, leitura inconclusiva), POST superado e "ausente" local a preservam.
 */
function encerraPendenciaIncerta(pendencia: ResultadoGoogleCalendar, resultado: ResultadoGoogleCalendar): boolean {
  if (resultado.sincronizado || resultado.motivo === MOTIVO_EVENTO_GOOGLE_CANCELADO) return true;
  if (!resultado.conferidoNoGoogle) return false;
  if (!resultado.eventoNaoEncontrado) return true;
  // R4-709-57: compara o instante em que o 404 foi recebido (não o da gravação) com o envio incerto gravado sob lock;
  // sem esse instante, o 404 não encerra.
  const observado = Date.parse(String(resultado.naoEncontradoEm ?? ''));
  if (!Number.isFinite(observado)) return false;
  const desde = Date.parse(String((pendencia as { envioIncertoEm?: unknown }).envioIncertoEm ?? ''));
  return !Number.isFinite(desde) || observado - desde >= JANELA_CONFERENCIA_ENVIO_INCERTO_MS;
}

const FALHA_PENDENTE: ResultadoGoogleCalendar = {
  sincronizado: false,
  motivo: 'falha_google_calendar',
  erro: ERRO_EVENTO_GOOGLE_PENDENTE
};

/**
 * "Evento ausente" deixa de ser verdade quando a consulta tem vínculo: o evento existe com conteúdo não confirmado.
 * R4-709-47: a exclusão também é desmentida quando o vínculo veio da adoção de um evento ativo (restaurado no Google).
 */
function ausenteDesmentido(consulta: AgendaConsultaOrm, eventoAtivo: boolean): boolean {
  const atual = resumoGoogleDaConsulta(consulta);
  if (!vinculoDaConsulta(consulta) || !atual || atual.sincronizado) return false;
  return atual.motivo === 'evento_google_ausente' || (eventoAtivo && atual.motivo === MOTIVO_EVENTO_GOOGLE_CANCELADO);
}

/**
 * R4-709-16: depois de adotar um vínculo por fora (importação), sob o mesmo lock. Um resumo "evento ausente" vira
 * falha reprocessável, no mesmo número (correção do mesmo estado, não resultado de outra escrita). Sucesso, falha
 * já reprocessável e resumo vazio (escrita ainda em voo) ficam como estão.
 * R4-709-31: consulta legada (anterior à 1090, sem número) ganha um número novo, alocado sob este lock, para que a
 * correção vá para a coluna com número e um save com retrato velho do JSON não a desfaça. Uma escrita já em voo
 * fica mais antiga que a correção: o resultado dela não a substitui, e a falha continua reprocessável.
 */
export async function reconhecerVinculoAdotadoGoogle(
  gerenciador: EntityManager,
  tenantId: string,
  consulta: AgendaConsultaOrm,
  opcoes: { eventoAtivo?: boolean } = {}
): Promise<boolean> {
  if (!ausenteDesmentido(consulta, opcoes.eventoAtivo === true)) return false;
  let seq = seqValida(consulta.googleResumoSeq);
  if (seq === 0n) {
    const alocada = await alocarSeqEscritaGoogle(gerenciador, tenantId, consulta.id);
    consulta.googleEscritaSeq = alocada;
    seq = BigInt(alocada);
  }
  await gravarResumo(gerenciador, tenantId, consulta, FALHA_DESATUALIZADO, seq);
  return true;
}

/**
 * R4-709-02/07/10/11/13/15/17/18: grava, sob o lock da consulta já tomado pelo chamador, o resultado de uma escrita
 * no Google.
 * 1. Resultado devolvido como superado pelo adaptador (decisão antes do envio): nada muda; quem superou escreve.
 *    R4-709-44: POST superado por mudança local sem escrita no Google vira pendência reprocessável.
 * 2. Evento sincronizado e consulta sem vínculo: o vínculo é adotado (o evento existe e precisa ser alcançável).
 * 3. Escrita vigente (mesmo vínculo do início, ou nenhum, e mesmo conteúdo), com conteúdo efetivamente escrito
 *    (não a recuperação 409 de outro horário, R4-709-15): link novo do mesmo evento é gravado (R4-709-17) e, se
 *    a escrita é mais nova que a do resumo, o resultado vira o resumo.
 * 4. Escrita sem vínculo inicial, consulta agora vinculada, sem o caso 3: o evento tem conteúdo que esta escrita
 *    não confirma. Mais nova que o resumo: falha reprocessável com o número dela. Mais antiga: só corrige um
 *    "evento ausente" desmentido (no número dele); sucesso ou falha mais novos ficam (R4-709-18).
 * 5. Qualquer outro caso: nada muda.
 * Devolve `true` quando gravou algo.
 * R4-779-01: a exclusão confirmada pelo Google numa agenda tira essa agenda da lista de destinos, seja qual for a precedência da
 * escrita: o id do evento é fixo por consulta e não volta a ser criado depois de excluído. Menos se ele foi visto ativo depois de a
 * escrita começar: não dá para saber qual resposta é a mais nova, e a agenda fica (R4-779-11). Visto ativo, a agenda volta à lista.
 */
export async function registrarResultadoGoogle(
  gerenciador: EntityManager,
  tenantId: string,
  consulta: AgendaConsultaOrm,
  resultado: ResultadoGoogleCalendar,
  escrita: EscritaGoogle
): Promise<boolean> {
  const gravou = await registrarResultado(gerenciador, tenantId, consulta, resultado, escrita);
  await observarEventoDoResultado(gerenciador, tenantId, consulta.id, resultado);
  if (resultado.destinoSemEvento) await tirarDestinoGoogle(gerenciador, tenantId, consulta.id, resultado.destinoSemEvento, escrita.vistoAtivo);
  return gravou;
}

/**
 * R4-779-11: o que o Google mostrou vale em qualquer situação da ficha. Quem descarta o resultado porque ela deixou de aceitar
 * escrita ainda registra que o evento foi visto ativo, ou que uma criação pode ter chegado (R4-798-08). Só a lista de destinos e o número
 * de observação mudam.
 */
export async function observarEventoDoResultado(gerenciador: EntityManager, tenantId: string, consultaId: string, resultado: ResultadoGoogleCalendar): Promise<void> {
  if (resultado.destinoComEvento !== undefined) await observarEventoGoogle(gerenciador, tenantId, consultaId, resultado.destinoComEvento);
  else if (!resultado.sincronizado && resultado.envioIniciadoEm) await gerenciador.query(SQL_OBSERVAR_CRIACAO_INCERTA, [consultaId, tenantId]);
}

/** `destino` nulo: evento ativo numa agenda que o Google não identificou. Devolve o número da observação. */
export async function observarEventoGoogle(gerenciador: EntityManager, tenantId: string, consultaId: string, destino: string | null): Promise<string | undefined> {
  const [[linha]] = await gerenciador.query<[Array<{ visto: string } | undefined>, number]>(SQL_OBSERVAR_EVENTO_GOOGLE, [consultaId, tenantId, destino]);
  return linha?.visto;
}

/** `vistoAtivo`: o número de observação que quem conferiu conhecia **antes** de perguntar ao Google. */
export async function tirarDestinoGoogle(
  gerenciador: EntityManager, tenantId: string, consultaId: string, destino: string, vistoAtivo: string
): Promise<void> {
  await gerenciador.query(SQL_TIRAR_DESTINO_GOOGLE, [consultaId, tenantId, destino, vistoAtivo]);
}

/** Para quem confere várias consultas de uma vez: um número maior que o de toda observação já gravada. */
export async function marcarInicioDaConferencia(gerenciador: EntityManager): Promise<string> {
  const [{ numero }] = await gerenciador.query<Array<{ numero: string }>>(`SELECT nextval('google_observacoes_seq')::text AS numero`);
  return numero;
}

async function registrarResultado(
  gerenciador: EntityManager,
  tenantId: string,
  consulta: AgendaConsultaOrm,
  resultado: ResultadoGoogleCalendar,
  escrita: EscritaGoogle
): Promise<boolean> {
  const seq = BigInt(escrita.seq);
  const seqResumo = seqValida(consulta.googleResumoSeq);
  const semVinculoNoInicio = escrita.tipo === 'evento' && !escrita.vinculoInicial && !vinculoDaConsulta(consulta);
  const pendencia = envioGoogleIncerto(consulta) ? resumoGoogleDaConsulta(consulta) : undefined;
  const novoEnvioIncerto = semVinculoNoInicio && !resultado.sincronizado && Boolean(resultado.envioIncerto);
  // R4-709-53/54: a pendência (com o momento do envio) fica até uma conferência válida.
  if (pendencia && !novoEnvioIncerto && !encerraPendenciaIncerta(pendencia, resultado)) return false;
  // R4-709-49/64: conferência (cancelamento) que falhou depois de sair, sem pendência gravada (outra a encerrou com
  // prova): vira pendência, com o início da cobertura no registro.
  const google =
    !resultado.sincronizado && resultado.envioIncerto && !semVinculoNoInicio && !vinculoDaConsulta(consulta)
      ? falhaIncerta('novo')
      : resultado;
  if (!google.sincronizado && google.motivo === 'remarcacao_superada') {
    return semVinculoNoInicio ? registrarCriacaoPendente(gerenciador, tenantId, consulta, seq, seqResumo) : false;
  }
  // R4-709-38/39/43: com a exclusão confirmada e sem vínculo, nenhum resultado de escrita que partiu sem vínculo a
  // substitui, qualquer que seja o número: sucesso atrasado, recuperação 409 anterior à exclusão, "ausente" de
  // escrita local, falha antes do envio ou nova constatação da exclusão. A saída é a adoção de um evento ativo pela
  // importação (R4-709-47), que relê o Google.
  if (semVinculoNoInicio && eventoGoogleExcluido(consulta)) return false;
  if (semVinculoNoInicio && !google.sincronizado && google.envioIncerto) {
    // R4-709-49: o POST saiu e a resposta se perdeu; o evento de id determinístico pode existir, qualquer que seja o
    // horário ou a situação atual (inclusive cancelada). A pendência reprocessável vai para o maior número conhecido.
    // R4-709-62: renovação mantém o início da cobertura da pendência existente.
    // R4-709-65: inclui o instante em que o POST deste resultado saiu, que pode ser anterior ao início gravado.
    const renovada = falhaIncerta(pendencia ?? 'novo', (google as { envioIniciadoEm?: unknown }).envioIniciadoEm);
    await gravarResumo(gerenciador, tenantId, consulta, renovada, seq > seqResumo ? seq : seqResumo);
    return true;
  }
  if (
    semVinculoNoInicio &&
    !google.sincronizado &&
    google.motivo === MOTIVO_EVENTO_GOOGLE_CANCELADO &&
    consulta.status !== 'cancelada'
  ) {
    // R4-709-39: a exclusão é evidência sobre o evento de id determinístico da consulta, não sobre o horário. Uma
    // remarcação local concorrente (sem escrita no Google) não a descarta: grava no maior número conhecido. Sem
    // vínculo nenhum resumo vale mais que ela (sucesso adota o vínculo; "ausente" e falha não mostram que o evento existe no Google).
    await gravarResumo(gerenciador, tenantId, consulta, google, seq > seqResumo ? seq : seqResumo);
    return true;
  }
  let gravou = false;
  const vinculoDoResultado = google.sincronizado ? { calendarId: google.calendarId, eventId: google.eventId } : undefined;
  if (google.sincronizado && !vinculoDaConsulta(consulta)) {
    await gravarVinculoGoogle(gerenciador, tenantId, consulta, google,
      // R4-798-01: o que um cancelamento acha, ele apaga. Não é um evento ativo numa agenda que falta identificar.
      { destino: google.destinoComEvento, excluido: escrita.tipo === 'cancelamento' });
    gravou = true;
  }
  const vinculo = vinculoDaConsulta(consulta);
  const vinculoConfere = escrita.vinculoInicial
    ? mesmoVinculo(vinculo, escrita.vinculoInicial)
    : !vinculo || mesmoVinculo(vinculo, vinculoDoResultado);
  const escrito = !(google.sincronizado && google.conteudoDivergente);
  if (vinculoConfere && escrito && conteudoVigente(consulta, escrita)) {
    // R4-709-17/23: link novo do mesmo evento vale com a mesma precedência do resumo (número maior); link vazio é
    // preenchido por qualquer resultado aceito do mesmo evento. Sem link no resultado, o conhecido fica.
    const linkNovo = google.sincronizado && google.htmlLink && google.htmlLink !== consulta.googleEventHtmlLink;
    if (linkNovo && mesmoVinculo(vinculo, vinculoDoResultado) && (seq > seqResumo || !consulta.googleEventHtmlLink)) {
      await gravarVinculoGoogle(gerenciador, tenantId, consulta, google);
      gravou = true;
    }
    if (seq > seqResumo) {
      await gravarResumo(gerenciador, tenantId, consulta, google, seq, google.sincronizado ? escrita.conteudo : undefined);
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

/**
 * R4-709-44: o POST (escrita sem vínculo) foi superado por uma mudança local antes do envio. Se a consulta continua
 * aberta, sem vínculo e sem exclusão confirmada, e o resumo não mostra uma falha reprocessável, ninguém mais criaria
 * o evento: a criação vira pendência reprocessável, no maior número conhecido (corrige o "ausente" da remarcação sem
 * Google; uma escrita posterior, de número maior, continua substituindo).
 */
async function registrarCriacaoPendente(
  gerenciador: EntityManager,
  tenantId: string,
  consulta: AgendaConsultaOrm,
  seq: bigint,
  seqResumo: bigint
): Promise<boolean> {
  if (consulta.status === 'cancelada') return false;
  // Só substitui "ausente" ou resumo vazio: exclusão confirmada, falha reprocessável e sucesso ficam.
  const atual = resumoGoogleDaConsulta(consulta);
  if (atual && (atual.sincronizado || atual.motivo !== 'evento_google_ausente')) return false;
  await gravarResumo(gerenciador, tenantId, consulta, FALHA_PENDENTE, seq > seqResumo ? seq : seqResumo);
  return true;
}

/** Remove o metadado de ordem do resumo legado (R4-709-09) e a marca interna `criadoAgora`. */
function semMetadadosInternos(resumo: unknown): ResultadoGoogleCalendar | undefined {
  if (!resumo || typeof resumo !== 'object') return undefined;
  const {
    ordemEscrita: _ordem,
    criadoAgora: _criado,
    conteudoDivergente: _divergente,
    envioIncerto: _incerto,
    envioIniciadoEm: _envioIniciadoEm,
    conferidoNoGoogle: _conferido,
    eventoNaoEncontrado: _naoEncontrado,
    naoEncontradoEm: _naoEncontradoEm,
    destinoSemEvento: _destinoSemEvento,
    destinoComEvento: _destinoComEvento,
    conexaoRevogada: _conexaoRevogada,
    outraAgenda: _outraAgenda,
    agendaConferida: _agendaConferida,
    agendaResolvida: _agendaResolvida,
    conteudo: _conteudo,
    ...resto
  } = resumo as Record<string, unknown>;
  return resto as unknown as ResultadoGoogleCalendar;
}

/**
 * R4-709-33/34: consulta sem vínculo cujo resumo vigente diz que o evento foi excluído no Google. Nenhuma escrita
 * automática recria o evento nem troca esse diagnóstico por "evento ausente" sem nova evidência do Google.
 */
export function eventoGoogleExcluido(consulta: AgendaConsultaOrm): boolean {
  if (vinculoDaConsulta(consulta)) return false;
  const atual = resumoGoogleDaConsulta(consulta);
  return Boolean(atual && !atual.sincronizado && atual.motivo === MOTIVO_EVENTO_GOOGLE_CANCELADO);
}

/** R4-709-49: consulta sem vínculo com a pendência de um POST cuja resposta se perdeu. */
/**
 * R4-709-60/62: início do primeiro POST incerto ainda pendente, para a conferência limitar a listagem do calendário.
 * Não é o último envio: um POST incerto posterior não pode tirar o primeiro da cobertura.
 */
export function envioIncertoDesdeDaConsulta(consulta: AgendaConsultaOrm): string | undefined {
  if (!envioGoogleIncerto(consulta)) return undefined;
  const inicio = (resumoGoogleDaConsulta(consulta) as { envioIncertoDesde?: unknown } | undefined)?.envioIncertoDesde;
  return typeof inicio === 'string' ? inicio : undefined;
}

export function envioGoogleIncerto(consulta: AgendaConsultaOrm): boolean {
  if (vinculoDaConsulta(consulta)) return false;
  const atual = resumoGoogleDaConsulta(consulta);
  return Boolean(atual && !atual.sincronizado && atual.erro === ERRO_EVENTO_GOOGLE_INCERTO);
}

/** R4-709-33/34: resultado de uma escrita que não chamou o Google porque a consulta não tem vínculo. */
export function resultadoGoogleSemVinculo(consulta: AgendaConsultaOrm): ResultadoGoogleCalendar {
  return eventoGoogleExcluido(consulta)
    ? { sincronizado: false, motivo: MOTIVO_EVENTO_GOOGLE_CANCELADO }
    : { sincronizado: false, motivo: 'evento_google_ausente' };
}

/**
 * Resumo do Google da consulta: a coluna própria quando já gravada por uma escrita (seq > 0); antes disso, o
 * resumo legado em `notificacoes.googleCalendar` / `payload.googleCalendar`.
 */
export function resumoGoogleDaConsulta(consulta: AgendaConsultaOrm): ResultadoGoogleCalendar | undefined {
  const seqResumo = seqValida(consulta.googleResumoSeq);
  if (seqResumo > 0n) {
    // R4-709-21/22: com número gravado, só a coluna vale. O JSON legado é cópia para o código anterior e pode ser
    // regravado por saves com retrato velho; a volta depois de rollback passa pela reconciliação fora de banda.
    return semMetadadosInternos(consulta.googleResumo);
  }
  const notificacoes = consulta.notificacoes as { googleCalendar?: unknown } | undefined;
  const payload = consulta.payload as { googleCalendar?: unknown } | undefined;
  return semMetadadosInternos(notificacoes?.googleCalendar ?? payload?.googleCalendar);
}
