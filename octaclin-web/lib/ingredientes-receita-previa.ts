import type { PreviaPorcionamentoReceitaApi } from "./plano-alimentar-api";

/**
 * FOOD06 P4-2c (NUX-A4): ingredientes e alternativas da receita como texto na conferência da inserção. Não compara com as
 * restrições do paciente (ATV-1); só nomeia o que a receita vai acrescentar ao plano.
 */
type Calculavel = Extract<PreviaPorcionamentoReceitaApi, { estado: "calculavel" }>;
type Fonte = Calculavel["fontes"][number];
type Nomeavel = { alimentoComposicaoId?: string; descricao?: string };
const numero = (v: number) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 }).format(v);

export const TEXTOS_INGREDIENTES_RECEITA = Object.freeze({
  naoComparou: "O sistema não comparou estes ingredientes com as restrições do paciente. Confira antes de inserir.",
  alternativas: (nomes: string[]) => `Alternativas: ${nomes.join("; ")}.`,
  liberada: (nome: string) => `${nome} (liberada ao paciente)`,
  semNome: (n: number) => `Ingrediente ${n}`,
});

/** Nome legível: descrição do item, senão o alimento resolvido do catálogo (com preparo), senão a posição. */
export function nomeIngredienteReceita(i: Nomeavel, fontes: readonly Fonte[], posicao: number): string {
  const f = i.alimentoComposicaoId ? fontes.find((x) => x.alimentoComposicaoId === i.alimentoComposicaoId) : undefined;
  const nome = i.descricao?.trim() || f?.descricao?.trim() || TEXTOS_INGREDIENTES_RECEITA.semNome(posicao);
  return f?.preparacao ? `${nome} · ${f.preparacao}` : nome;
}

/** Linha de alternativas de um ingrediente, ou `null` sem alternativas. Marca as liberadas ao paciente. */
export function linhaAlternativasIngrediente(i: Calculavel["itens"][number], fontes: readonly Fonte[]): string | null {
  const alts = i.substituicoes ?? [];
  if (!alts.length) return null;
  return TEXTOS_INGREDIENTES_RECEITA.alternativas(alts.map((a, k) => {
    // NUX-B3 (P4-2c): quantidade da alternativa para conferir a equivalência sem abrir a receita.
    const nome = `${nomeIngredienteReceita(a, fontes, k + 1).replace(/^Ingrediente /, "Alternativa ")}, ${numero(a.quantidade)} ${a.unidade} · ${numero(a.porcaoGramas)} g`;
    return a.liberadaParaPaciente ? TEXTOS_INGREDIENTES_RECEITA.liberada(nome) : nome;
  }));
}
