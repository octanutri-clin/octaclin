/**
 * FOOD06 P4-2b: conferência humana das restrições ao publicar o plano (decisões do proprietário de 2026-12-04).
 *
 * O sistema NÃO compara alimentos com restrições (ATV-1). A tela mostra a lista atual e o profissional declara que conferiu;
 * a publicação leva a `impressao` devolvida pelo backend, que recusa (409) se a lista mudou. Projeção por allowlist: qualquer
 * forma inesperada falha fechado (`null`), e o BFF responde 503. Nada é guardado no navegador.
 */
export type EstadoItemConferencia = "ativa" | "em_reavaliacao";

export interface ItemConferencia {
  id: string;
  estado: EstadoItemConferencia;
  alvoDeclarado?: string;
  subtipoClinico?: string;
  gravidade?: string;
  classificacaoPeloPaciente?: "nao_sabe";
}

export interface ConferenciaPublicacao {
  escopo: "completo" | "autoria";
  exigeConferencia: boolean;
  registrosNaoVisiveis: boolean;
  clinicas: ItemConferencia[];
  escolhas: ItemConferencia[];
  paraConferir: number;
  impressao: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const IMPRESSAO = /^[0-9a-f]{64}$/;
const SUBTIPOS = new Set(["alergia_alimentar", "intolerancia_alimentar", "doenca_ou_condicao_com_restricao", "outra_restricao_clinica"]);
const GRAVIDADES = new Set(["leve", "moderada", "grave", "nao_informada"]);
const LIMITE_ITENS = 200;
const LIMITE_ALVO = 200;

const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function item(v: unknown, clinica: boolean): ItemConferencia | null {
  if (!objeto(v) || typeof v.id !== "string" || !UUID.test(v.id)) return null;
  if (v.estado !== "ativa" && v.estado !== "em_reavaliacao") return null;
  const saida: ItemConferencia = { id: v.id, estado: v.estado };
  if (v.alvoDeclarado !== undefined) {
    if (typeof v.alvoDeclarado !== "string" || !v.alvoDeclarado.trim() || v.alvoDeclarado.length > LIMITE_ALVO) return null;
    saida.alvoDeclarado = v.alvoDeclarado;
  }
  if (v.classificacaoPeloPaciente !== undefined) {
    if (v.classificacaoPeloPaciente !== "nao_sabe") return null;
    saida.classificacaoPeloPaciente = "nao_sabe";
  }
  if (v.subtipoClinico !== undefined) {
    if (!clinica || saida.classificacaoPeloPaciente || typeof v.subtipoClinico !== "string" || !SUBTIPOS.has(v.subtipoClinico)) return null;
    saida.subtipoClinico = v.subtipoClinico;
  }
  if (v.gravidade !== undefined) {
    if (!clinica || saida.classificacaoPeloPaciente || typeof v.gravidade !== "string" || !GRAVIDADES.has(v.gravidade)) return null;
    saida.gravidade = v.gravidade;
  }
  return saida;
}

function lista(v: unknown, clinica: boolean): ItemConferencia[] | null {
  if (!Array.isArray(v) || v.length > LIMITE_ITENS) return null;
  const ids = new Set<string>();
  const saida: ItemConferencia[] = [];
  for (const bruto of v) {
    const i = item(bruto, clinica);
    if (!i || ids.has(i.id)) return null;
    ids.add(i.id);
    saida.push(i);
  }
  return saida;
}

export function projetarConferenciaPublicacao(v: unknown): ConferenciaPublicacao | null {
  if (!objeto(v)) return null;
  if (v.escopo !== "completo" && v.escopo !== "autoria") return null;
  if (typeof v.exigeConferencia !== "boolean" || typeof v.registrosNaoVisiveis !== "boolean") return null;
  if (typeof v.impressao !== "string" || !IMPRESSAO.test(v.impressao)) return null;
  if (typeof v.paraConferir !== "number" || !Number.isInteger(v.paraConferir) || v.paraConferir < 0 || v.paraConferir > LIMITE_ITENS) return null;
  const clinicas = lista(v.clinicas, true);
  const escolhas = lista(v.escolhas, false);
  if (!clinicas || !escolhas) return null;
  // Coerência: exige conferência sse há clínica (visível ou não).
  if (v.exigeConferencia !== (clinicas.length > 0 || v.registrosNaoVisiveis)) return null;
  if (v.registrosNaoVisiveis && v.escopo !== "autoria") return null;
  return { escopo: v.escopo, exigeConferencia: v.exigeConferencia, registrosNaoVisiveis: v.registrosNaoVisiveis, clinicas, escolhas,
    paraConferir: v.paraConferir, impressao: v.impressao };
}

export type Novidade = "nova" | "alterada";

const assinatura = (i: ItemConferencia) =>
  JSON.stringify([i.estado, i.alvoDeclarado ?? null, i.subtipoClinico ?? null, i.gravidade ?? null, i.classificacaoPeloPaciente ?? null]);

/**
 * NUX-A3: depois de uma recusa (a lista mudou), destaca o que é novo ou mudou desde a lista que o profissional conferiu.
 * Sem lista anterior, nada é destacado. Só compara o que a tela mostra; uma mudança invisível aqui ainda muda a impressão.
 */
export function compararConferencias(anterior: ConferenciaPublicacao | null, atual: ConferenciaPublicacao): Map<string, Novidade> {
  const saida = new Map<string, Novidade>();
  if (!anterior) return saida;
  const antes = new Map([...anterior.clinicas, ...anterior.escolhas].map((i) => [i.id, assinatura(i)]));
  for (const i of [...atual.clinicas, ...atual.escolhas]) {
    const a = antes.get(i.id);
    if (a === undefined) saida.set(i.id, "nova");
    else if (a !== assinatura(i)) saida.set(i.id, "alterada");
  }
  return saida;
}
