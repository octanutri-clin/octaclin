import type { ItemConferencia } from "./restricoes-conferencia";
import { TEXTOS_RESTRICOES_PRONTUARIO, rotuloEstadoRestricao, rotuloGravidade, rotuloTipoRestricao } from "./textos-restricoes-prontuario";

/**
 * FOOD06 P4-2b: textos do diálogo de conferência na publicação (UX A da P4-2, 2026-12-04). Provisórios até a etapa UX B e a
 * validação com pessoas (ATV-7). Nunca dizem que o plano é seguro, compatível ou liberado: o sistema não compara (ATV-1).
 */
export const TEXTOS_CONFERENCIA_RESTRICOES = Object.freeze({
  titulo: "Conferir restrições antes de publicar",
  naoComparou: "O sistema não comparou este plano com as restrições abaixo. A conferência é sua.",
  carregando: "Carregando restrições…",
  falha: "Não foi possível carregar as restrições agora. O plano não foi publicado.",
  tentarDeNovo: "Tentar de novo",
  tituloClinicas: "Restrições clínicas confirmadas",
  semClinicas: "Não há restrições clínicas confirmadas para conferir. Confira também a aba Restrições se tiver dúvida.",
  marcacao: "Conferi este plano em relação às restrições acima",
  motivoBotao: "Marque a conferência para publicar.",
  tituloEscolhas: "Escolhas alimentares registradas (informativo)",
  paraConferir: (n: number) =>
    n === 1
      ? "1 informação aguarda conferência na aba Restrições. Ela não aparece nesta lista e não entra nesta marcação."
      : `${n} informações aguardam conferência na aba Restrições. Elas não aparecem nesta lista e não entram nesta marcação.`,
  bloqueado: "Há restrições registradas que você não vê. Peça a quem tem a permissão clínica para conferir e publicar.",
  mudou: "As restrições do paciente mudaram desde a sua conferência. Confira a lista atual; os itens novos ou alterados estão destacados.",
  nova: "Nova desde a última conferência",
  alterada: "Alterada desde a última conferência",
  publicar: "Publicar plano",
  cancelar: "Voltar ao plano",
});

const naoSabe = (i: ItemConferencia) => i.classificacaoPeloPaciente === "nao_sabe";

/** Linha legível de um item (sem enum, sem observação). Escolha não mostra gravidade. */
export function linhaItemConferencia(i: ItemConferencia, escolha = false): string {
  const tipo = escolha ? "Escolha alimentar" : naoSabe(i) ? TEXTOS_RESTRICOES_PRONTUARIO.tipoNaoInformado : rotuloTipoRestricao("clinica", i.subtipoClinico);
  const gravidade = !escolha && !naoSabe(i) ? ` · Gravidade: ${rotuloGravidade(i.gravidade)}` : "";
  return `${tipo}${gravidade} · ${rotuloEstadoRestricao(i.estado, "confirmada")}`;
}

export const nomeItemConferencia = (i: ItemConferencia) => i.alvoDeclarado ?? TEXTOS_RESTRICOES_PRONTUARIO.semNomeCatalogo;
