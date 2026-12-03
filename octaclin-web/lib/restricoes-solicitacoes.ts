/**
 * Solicitações do paciente vistas pelo profissional (FOOD06 P3-5). Puras: o BFF projeta a resposta do backend e monta o
 * corpo exato. Não decidem autorização: papel, concessão `restricoes.confirmar`, carteira e a existência da operação
 * clínica citada no desfecho são provados pelo backend, sob lock. O pedido nunca altera a restrição; a decisão só
 * registra o que a operação clínica feita antes mudou (alterados) e o que não mudou (inalterados).
 * Qualquer solicitação fora do formato derruba a lista (falha fechado), para nunca esconder um pedido.
 */
import type { RestricaoProntuario } from "./restricoes-prontuario";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/;
// Mesmas regras do domínio do backend (`validarDesfechoSolicitacao`, `validarPedidoSolicitacao`, `validarTextoProtegido`).
const ID_ITEM = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/;
const TEXTO_PROTEGIDO = /^(?:[^\p{C}]|[\n\t])+$/u;
const LIMITE_TEXTO_PEDIDO = 1000;
const LIMITE_TEXTO_DECISAO = 4000;
const LIMITE_ITENS = 200;

const TIPOS = ["correcao", "remocao", "inclusao"] as const;
const ESTADOS = ["criada", "em_analise", "atendida", "parcial", "recusada", "cancelada_pelo_paciente"] as const;
const FINAIS = ["atendida", "parcial", "recusada"] as const;

export type TipoSolicitacao = (typeof TIPOS)[number];
export type EstadoSolicitacao = (typeof ESTADOS)[number];
export type EstadoFinalSolicitacao = (typeof FINAIS)[number];
export interface ItemPedido { item: string; texto: string }
export interface DecisaoSolicitacao {
  decididoEm: string;
  explicacaoPaciente: string;
  justificativaInterna: string | null;
  alterados: string[];
  inalterados: string[];
}
export interface SolicitacaoProntuario {
  id: string;
  tipo: TipoSolicitacao;
  estado: EstadoSolicitacao;
  revisao: number;
  restricaoId: string | null;
  criadoEm: string;
  itens: ItemPedido[];
  decisao: DecisaoSolicitacao | null;
}
export interface ListaSolicitacoes { itens: SolicitacaoProntuario[] }
/** A lista do backend corta em 100 sem cursor (F11); a tela avisa quando chega nesse número. */
export const LIMITE_LISTA_SOLICITACOES = 100;

const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const em = <T extends readonly string[]>(lista: T, v: unknown): v is T[number] => typeof v === "string" && (lista as readonly string[]).includes(v);
const revisao = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 1 && (v as number) <= 2147483646;
const chavesExatas = (v: Record<string, unknown>, chaves: string[]) =>
  Object.keys(v).length === chaves.length && chaves.every((c) => Object.prototype.hasOwnProperty.call(v, c));
const textoProtegido = (v: unknown, limite: number): v is string =>
  typeof v === "string" && v.trim() !== "" && v.length <= limite && TEXTO_PROTEGIDO.test(v);

function projetarPedido(v: unknown): ItemPedido[] | null {
  if (!objeto(v) || !chavesExatas(v, ["itens"]) || !Array.isArray(v.itens) || v.itens.length < 1 || v.itens.length > LIMITE_ITENS) return null;
  const itens: ItemPedido[] = [];
  for (const i of v.itens) {
    if (!objeto(i) || !chavesExatas(i, ["item", "texto"]) || typeof i.item !== "string" || !ID_ITEM.test(i.item) ||
      !textoProtegido(i.texto, LIMITE_TEXTO_PEDIDO)) return null;
    itens.push({ item: i.item, texto: i.texto });
  }
  return new Set(itens.map((i) => i.item)).size === itens.length ? itens : null;
}

/** Desfecho: responde a todos os itens do pedido e a nenhum outro; o estado final bate com o estado da solicitação. */
function projetarDesfecho(v: unknown, estado: EstadoFinalSolicitacao, itens: ItemPedido[]): { alterados: string[]; inalterados: string[] } | null {
  if (!objeto(v) || v.estadoFinal !== estado || !Array.isArray(v.alterados) || !Array.isArray(v.inalterados)) return null;
  const alterados: string[] = [];
  for (const a of v.alterados) {
    // R4 (BAIXA): mesma forma estrita do resto do arquivo; só o item é copiado.
    if (!objeto(a) || !chavesExatas(a, ["item", "restricaoId", "revisaoResultante"]) || typeof a.item !== "string" || !ID_ITEM.test(a.item)) return null;
    alterados.push(a.item);
  }
  const inalterados: string[] = [];
  for (const i of v.inalterados) {
    if (typeof i !== "string" || !ID_ITEM.test(i)) return null;
    inalterados.push(i);
  }
  const respondidos = [...alterados, ...inalterados].sort();
  const doPedido = itens.map((i) => i.item).sort();
  if (respondidos.length !== doPedido.length || respondidos.some((x, n) => x !== doPedido[n])) return null;
  return estadoFinalDasRespostas(Object.fromEntries([...alterados.map((x) => [x, "alterado"]), ...inalterados.map((x) => [x, "inalterado"])])) === estado
    ? { alterados, inalterados } : null;
}

function projetarSolicitacao(v: unknown): SolicitacaoProntuario | null {
  if (!objeto(v) || typeof v.id !== "string" || !UUID.test(v.id) || !em(TIPOS, v.tipo) || !em(ESTADOS, v.estado) || !revisao(v.revisao) ||
    typeof v.criadoEm !== "string" || !ISO.test(v.criadoEm)) return null;
  let restricaoId: string | null = null;
  if (v.restricaoId !== undefined) {
    if (typeof v.restricaoId !== "string" || !UUID.test(v.restricaoId)) return null;
    restricaoId = v.restricaoId.toLowerCase();
  }
  // Correção e remoção sempre citam a restrição; inclusão pode não citar.
  if (v.tipo !== "inclusao" && restricaoId === null) return null;
  const itens = projetarPedido(v.pedido);
  if (!itens) return null;
  const base = { id: v.id.toLowerCase(), tipo: v.tipo, estado: v.estado, revisao: v.revisao, restricaoId, criadoEm: v.criadoEm, itens };
  if (!em(FINAIS, v.estado)) {
    const camposDecisao = ["decididoEm", "explicacaoPaciente", "justificativaInterna", "desfecho"];
    return camposDecisao.some((c) => v[c] !== undefined) ? null : { ...base, decisao: null };
  }
  if (typeof v.decididoEm !== "string" || !ISO.test(v.decididoEm) || !textoProtegido(v.explicacaoPaciente, LIMITE_TEXTO_DECISAO)) return null;
  if (v.justificativaInterna !== undefined && !textoProtegido(v.justificativaInterna, LIMITE_TEXTO_DECISAO)) return null;
  const desfecho = projetarDesfecho(v.desfecho, v.estado, itens);
  if (!desfecho) return null;
  return {
    ...base,
    decisao: {
      decididoEm: v.decididoEm, explicacaoPaciente: v.explicacaoPaciente,
      justificativaInterna: (v.justificativaInterna as string | undefined) ?? null, ...desfecho,
    },
  };
}

export function projetarSolicitacoesProntuario(v: unknown): ListaSolicitacoes | null {
  if (!objeto(v) || !Array.isArray(v.itens) || v.itens.length > LIMITE_LISTA_SOLICITACOES) return null;
  const itens = v.itens.map(projetarSolicitacao);
  return itens.every((i): i is SolicitacaoProntuario => i !== null) ? { itens } : null;
}

const instante = (iso: string) => Date.parse(iso);
/** NUX-09: as não decididas vêm primeiro, da que espera há mais tempo; as encerradas depois, da mais recente. */
export function ordenarSolicitacoes(lista: SolicitacaoProntuario[]) {
  const aberta = (s: SolicitacaoProntuario) => s.estado === "criada" || s.estado === "em_analise";
  return {
    abertas: lista.filter(aberta).sort((a, b) => instante(a.criadoEm) - instante(b.criadoEm)),
    encerradas: lista.filter((s) => !aberta(s)).sort((a, b) => instante(b.criadoEm) - instante(a.criadoEm)),
  };
}

export type RespostaItem = "alterado" | "inalterado";
/** O estado final nunca é escolhido à parte: decorre do que foi feito com cada item do pedido. */
export function estadoFinalDasRespostas(respostas: Record<string, RespostaItem | undefined>): EstadoFinalSolicitacao | null {
  const valores = Object.values(respostas);
  if (valores.length === 0 || valores.some((r) => r !== "alterado" && r !== "inalterado")) return null;
  const alterados = valores.filter((r) => r === "alterado").length;
  if (alterados === valores.length) return "atendida";
  return alterados === 0 ? "recusada" : "parcial";
}

export type SituacaoAlteracao =
  | { tipo: "possivel"; restricao: RestricaoProntuario }
  | { tipo: "restricao_ausente" }
  | { tipo: "sem_alteracao_depois" }
  | { tipo: "inclusao" };
/**
 * "Alterei" cita a restrição do próprio pedido na revisão atual: é a revisão gerada pela última operação clínica.
 * O backend confere que ela foi criada depois do pedido; a tela só antecipa o caso certo (revisão 1, criada antes).
 * Inclusão não cita restrição: a tela não oferece "Alterei" (limite registrado na P3-5).
 */
export function situacaoAlteracaoSolicitacao(s: SolicitacaoProntuario, restricoes: RestricaoProntuario[]): SituacaoAlteracao {
  if (s.tipo === "inclusao" || s.restricaoId === null) return { tipo: "inclusao" };
  const restricao = restricoes.find((r) => r.id.toLowerCase() === s.restricaoId);
  if (!restricao) return { tipo: "restricao_ausente" };
  if (restricao.revisao === 1 && instante(restricao.criadoEm) <= instante(s.criadoEm)) return { tipo: "sem_alteracao_depois" };
  return { tipo: "possivel", restricao };
}

/** Texto da decisão: aparado, `\r\n` vira `\n` (o contrato aceita quebra de linha e tabulação, nenhum outro controle). */
function textoDecisao(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.replace(/\r\n?/g, "\n").trim();
  return t !== "" && t.length <= LIMITE_TEXTO_DECISAO && TEXTO_PROTEGIDO.test(t) ? t : null;
}

export interface CorpoDecisao {
  revisao: number;
  estadoFinal: EstadoFinalSolicitacao;
  explicacaoPaciente: string;
  justificativaInterna?: string;
  alterados: Array<{ item: string; restricaoId: string; revisaoResultante: number }>;
  inalterados: string[];
}

/**
 * Entrada fechada do navegador: revisão, os dois textos (o interno vazio é omitido) e os itens. O estado final é derivado
 * aqui (NUX-04), nunca enviado pela tela. Tenant, paciente e solicitação vêm só da sessão e da rota.
 */
export function montarDecisaoSolicitacao(v: unknown): CorpoDecisao | null {
  if (!objeto(v) || !chavesExatas(v, ["revisao", "explicacaoPaciente", "justificativaInterna", "alterados", "inalterados"]) || !revisao(v.revisao) ||
    !Array.isArray(v.alterados) || !Array.isArray(v.inalterados) || v.alterados.length + v.inalterados.length > LIMITE_ITENS) return null;
  const explicacaoPaciente = textoDecisao(v.explicacaoPaciente);
  if (!explicacaoPaciente || typeof v.justificativaInterna !== "string") return null;
  const interna = v.justificativaInterna.trim() === "" ? undefined : textoDecisao(v.justificativaInterna);
  if (interna === null) return null;
  const alterados: CorpoDecisao["alterados"] = [];
  for (const a of v.alterados) {
    if (!objeto(a) || !chavesExatas(a, ["item", "restricaoId", "revisaoResultante"]) || typeof a.item !== "string" || !ID_ITEM.test(a.item) ||
      typeof a.restricaoId !== "string" || !UUID.test(a.restricaoId) || !revisao(a.revisaoResultante)) return null;
    alterados.push({ item: a.item, restricaoId: a.restricaoId.toLowerCase(), revisaoResultante: a.revisaoResultante });
  }
  const inalterados: string[] = [];
  for (const i of v.inalterados) {
    if (typeof i !== "string" || !ID_ITEM.test(i)) return null;
    inalterados.push(i);
  }
  const itens = [...alterados.map((a) => a.item), ...inalterados];
  if (new Set(itens).size !== itens.length) return null;
  const estadoFinal = estadoFinalDasRespostas(Object.fromEntries([...alterados.map((a) => [a.item, "alterado"]), ...inalterados.map((i) => [i, "inalterado"])]));
  if (!estadoFinal) return null;
  return { revisao: v.revisao, estadoFinal, explicacaoPaciente, ...(interna ? { justificativaInterna: interna } : {}), alterados, inalterados };
}

export function montarInicioAnaliseSolicitacao(v: unknown): { revisao: number } | null {
  return objeto(v) && chavesExatas(v, ["revisao"]) && revisao(v.revisao) ? { revisao: v.revisao } : null;
}

/** Confere que a resposta é da MESMA solicitação, na revisão seguinte, com o estado esperado. */
export function projetarAcaoSolicitacao(v: unknown, id: string, revisaoEnviada: number, esperado: "em_analise" | EstadoFinalSolicitacao) {
  if (!objeto(v) || v.id !== id.toLowerCase() || v.revisao !== revisaoEnviada + 1 || v.estado !== esperado) return null;
  return { id: v.id as string, revisao: v.revisao as number, estado: esperado };
}
