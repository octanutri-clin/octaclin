/**
 * Textos da lista de pendências da carteira (FOOD06 P3-9, NUX-26 / NUX-C1), com os ajustes da etapa UX A
 * (`docs/agents/ux/reports/FOOD06-P3-9-A-2026-12-03/`): o vazio diz que se refere ao portal (NUX-A1) e o detalhe cita
 * "responder" para os pedidos (NUX-A5). Título neutro, que cobre informações e pedidos (NUX-B1, decisão do proprietário
 * de 2026-12-03, P3-10).
 */
export const TEXTOS_PENDENCIAS_CARTEIRA = Object.freeze({
  titulo: "Restrições do portal",
  detalhe: "Informações para conferir e pedidos para responder, enviados pelo portal.",
  vazioTitulo: "Nada do portal para conferir",
  vazioDescricao: "Informações e pedidos enviados pelo portal aparecerão aqui.",
  falha: "Não foi possível carregar as restrições do portal.",
  falhaDescricao: "Tente de novo em instantes.",
  acao: "Abrir restrições",
  maisPacientes: "Mostrando os 50 pacientes com pendências mais antigas.",
  carregando: "Carregando restrições do portal",
});
