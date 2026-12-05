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
// Mesma régua do backend (`TEXTO_CURTO`): code points, sem caractere de controle (R4, BAIXA 3).
const TEXTO_CURTO = /^[^\p{C}]{1,200}$/u;

const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function item(v: unknown, clinica: boolean): ItemConferencia | null {
  if (!objeto(v) || typeof v.id !== "string" || !UUID.test(v.id)) return null;
  if (v.estado !== "ativa" && v.estado !== "em_reavaliacao") return null;
  const saida: ItemConferencia = { id: v.id, estado: v.estado };
  if (v.alvoDeclarado !== undefined) {
    if (typeof v.alvoDeclarado !== "string" || !TEXTO_CURTO.test(v.alvoDeclarado)) return null;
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

export interface ComparacaoConferencias {
  novidades: Map<string, Novidade>;
  /** Item como estava na lista conferida, para mostrar "antes" nas alteradas (NUX-B3). */
  anteriores: Map<string, ItemConferencia>;
  /** Itens conferidos que deixaram a lista (inativados, rejeitados ou fora do escopo). */
  removidas: ItemConferencia[];
}

/**
 * NUX-A3/NUX-B3: depois de uma recusa (a lista mudou), destaca o que é novo, o que mudou (com o valor anterior) e o que saiu desde
 * a lista que o profissional conferiu. Sem lista anterior, nada. Só compara o que a tela mostra; uma mudança invisível aqui ainda
 * muda a impressão.
 */
export function compararConferencias(anterior: ConferenciaPublicacao | null, atual: ConferenciaPublicacao): ComparacaoConferencias {
  const saida: ComparacaoConferencias = { novidades: new Map(), anteriores: new Map(), removidas: [] };
  if (!anterior) return saida;
  const antes = new Map([...anterior.clinicas, ...anterior.escolhas].map((i) => [i.id, i]));
  const agora = new Set<string>();
  for (const i of [...atual.clinicas, ...atual.escolhas]) {
    agora.add(i.id);
    const a = antes.get(i.id);
    if (a === undefined) saida.novidades.set(i.id, "nova");
    else if (assinatura(a) !== assinatura(i)) {
      saida.novidades.set(i.id, "alterada");
      saida.anteriores.set(i.id, a);
    }
  }
  saida.removidas = [...antes.values()].filter((i) => !agora.has(i.id));
  return saida;
}
