/**
 * Único lugar dos textos de restrições alimentares mostrados ao paciente e ao representante (FOOD06 P3).
 *
 * Regras (contrato v3: D7-a, Q11, critérios 24 e 28; decisões do proprietário de 2026-11-17):
 * - nenhum texto expõe estado interno, chave técnica, código de erro ou motivação religiosa;
 * - nada sugere que um alimento é "seguro" ou "liberado", nem que um pedido removeu uma restrição;
 * - o selo de declaração é neutro ("enviada pelo portal"), porque o sistema não sabe qual pessoa enviou;
 * - "quem faz seu acompanhamento" substitui "equipe de atendimento" (serve ao autônomo e à clínica);
 * - para quem acompanha como responsável, o nome da pessoa substitui "você/seu";
 * - chave desconhecida falha fechado em texto neutro, sem ecoar a chave.
 */

export interface ContextoPessoaPortal {
  /** A conta acessa a ficha como representante, e não como a própria pessoa. */
  representante: boolean;
  /** Nome da pessoa selecionada, como o backend devolveu no seletor. */
  nome: string;
}

export type GrupoRestricaoPortal = "alergias" | "intolerancias" | "outras" | "escolhas";
export type TipoPedidoPortal = "correcao" | "remocao";

export const QUEM_ACOMPANHA = "quem faz seu acompanhamento";

const deQuem = (ctx: ContextoPessoaPortal) => (ctx.representante ? `no acompanhamento de ${ctx.nome}` : "no seu acompanhamento");

const SELOS: Readonly<Record<string, (ctx: ContextoPessoaPortal) => string>> = Object.freeze({
  "restricoes.portal.registrada": (ctx) => `Restrição registrada ${deQuem(ctx)}`,
  "restricoes.portal.informada_por_voce": () => "Informação enviada pelo portal; ainda será conferida",
  "restricoes.portal.anotada_pela_equipe": () => `Anotado por ${QUEM_ACOMPANHA}; ainda será conferido`,
  // PUX-01/05 (decisão do proprietário de 2026-11-20): informação rejeitada fica visível por 30 dias, sem motivo interno.
  // Texto clínico: no registro de validação (`docs/clinico/validacao-textos-restricoes.json`).
  "restricoes.portal.revisada": (ctx) =>
    ctx.representante
      ? `Revisada por quem faz o acompanhamento de ${ctx.nome}. Se tiver dúvida, converse na próxima consulta.`
      : `Revisada por ${QUEM_ACOMPANHA}. Se tiver dúvida, converse na próxima consulta.`,
});

const SELO_NEUTRO = "Informação em conferência";

export function textoSeloPortal(chave: string, ctx: ContextoPessoaPortal): string {
  const texto = Object.prototype.hasOwnProperty.call(SELOS, chave) ? SELOS[chave] : undefined;
  return texto ? texto(ctx) : SELO_NEUTRO;
}

const NOME_PEDIDO: Readonly<Record<string, string>> = Object.freeze({
  correcao: "correção",
  remocao: "remoção",
  inclusao: "inclusão",
});

const VALE_ATE_CONFERIR = `A informação atual continua valendo até ${QUEM_ACOMPANHA} conferir.`;

export interface TextoPedidoPortal {
  titulo: string;
  apoio?: string;
}

/**
 * Texto de um pedido do paciente. `podeCancelar` só é verdadeiro para o autor enquanto o pedido está aberto;
 * é o único caso em que a tela pode dizer "Você pediu" (depois da decisão a API não informa o autor).
 */
export function textoPedidoPortal(
  pedido: { chaveTexto: string; tipo: TipoPedidoPortal | "inclusao"; podeCancelar: boolean },
  ctx: ContextoPessoaPortal,
): TextoPedidoPortal {
  const nome = NOME_PEDIDO[pedido.tipo] ?? "alteração";
  const pedidoDeOutraPessoa = `Pedido de ${nome} feito por outra pessoa que acompanha ${ctx.nome}`;
  switch (pedido.chaveTexto) {
    case "restricoes.solicitacao.enviada":
      return {
        titulo: pedido.podeCancelar ? `Você pediu uma ${nome}` : ctx.representante ? pedidoDeOutraPessoa : `Pedido de ${nome} enviado`,
        apoio: VALE_ATE_CONFERIR,
      };
    case "restricoes.solicitacao.analisando":
      return { titulo: "Sua solicitação está sendo analisada", apoio: VALE_ATE_CONFERIR };
    case "restricoes.solicitacao.atendida":
      // P3-5b (PUX-01, aprovado em 2026-12-03): uma revisão não prova a mudança pedida; a lista fica acima dos pedidos.
      // UX B P3-5c (PUX-02): "veja na lista acima" vira apoio; some quando o cartão já mostra a situação de hoje.
      return { titulo: "Sua informação foi revisada e atualizada", apoio: "Veja na lista acima como ela ficou." };
    case "restricoes.solicitacao.parcial":
      return { titulo: "Sua informação foi atualizada parcialmente" };
    case "restricoes.solicitacao.recusada":
      // P3-5b (PUX-04, aprovado em 2026-12-03): neutro, sem soar como pedido ignorado.
      return { titulo: "Sua solicitação foi analisada. Sua informação continua como estava." };
    case "restricoes.solicitacao.cancelada":
      return { titulo: `Pedido de ${nome} cancelado` };
    default:
      return { titulo: `Pedido de ${nome}` };
  }
}

export function tituloGrupoPortal(grupo: GrupoRestricaoPortal, ctx: ContextoPessoaPortal): string {
  switch (grupo) {
    case "alergias":
      return "Alergias";
    case "intolerancias":
      return "Intolerâncias";
    case "outras":
      return "Outras condições";
    case "escolhas":
      return ctx.representante ? `Alimentos que ${ctx.nome} evita por escolha` : "Alimentos que você evita por escolha";
  }
}

export const TEXTOS_PORTAL_RESTRICOES = Object.freeze({
  titulo: "Restrições alimentares",
  abertura: (ctx: ContextoPessoaPortal) =>
    // P3-2: o pedido de correção existe na tela, então volta o texto aprovado (Q11).
    `Estas são as restrições alimentares registradas ${deQuem(ctx)}. Solicite uma correção se alguma informação estiver desatualizada.`,
  vazio: (ctx: ContextoPessoaPortal) =>
    ctx.representante
      ? `Nenhuma restrição registrada até agora para ${ctx.nome}. Isso não quer dizer que não existam restrições. Se houver alguma alergia ou restrição, fale com ${QUEM_ACOMPANHA}.`
      : `Nenhuma restrição registrada até agora. Isso não quer dizer que você não tenha restrições. Se tiver alguma alergia ou restrição, fale com ${QUEM_ACOMPANHA}.`,
  // PUX-03 (decisão do proprietário de 2026-11-20): nenhum texto do portal pode sugerir que o plano já foi ajustado.
  // Texto clínico: entra em `docs/clinico/validacao-textos-restricoes.json` e só vale para ativação depois de aprovado.
  planoNaoMuda: (ctx: ContextoPessoaPortal) =>
    ctx.representante
      ? `Registrar uma restrição aqui não muda o plano alimentar de ${ctx.nome} automaticamente. Se algo mudou, fale com quem faz o acompanhamento.`
      : `Registrar uma restrição aqui não muda seu plano alimentar automaticamente. Se algo mudou, fale com ${QUEM_ACOMPANHA}.`,
  conviteQuestionario: `Respondeu um questionário há algum tempo? Se algo mudou, conte para ${QUEM_ACOMPANHA}. As respostas antigas não viram restrição automaticamente.`,
  // NUX-15: a data é da conferência geral; não pode sugerir que itens pendentes já foram confirmados.
  ultimaConfirmacao: (_ctx: ContextoPessoaPortal, data: string) =>
    `Última conferência geral por ${QUEM_ACOMPANHA}: ${data}. Itens marcados como "ainda será conferido" ainda não foram confirmados.`,
  seletorPergunta: "De quem você quer ver as informações?",
  seletorVoce: "Você",
  seletorResponsavel: "Você acompanha como responsável",
  seletorNoLimite: "Mostrando as primeiras pessoas da lista. Se faltar alguém, fale com quem faz o acompanhamento.",
  pedidosTitulo: (ctx: ContextoPessoaPortal) => (ctx.representante ? `Pedidos sobre ${ctx.nome}` : "Seus pedidos"),
  pedidosVazio: "Nenhum pedido de correção ou remoção.",
  pedidosMaisAntigos: "Mostrando os 100 pedidos mais recentes.",
  respostaEquipe: "Resposta de quem faz seu acompanhamento",
  // P3-5c (PUX-01): como a restrição pedida está agora, pelo próprio resumo.
  // UX B P3-5c: tempo explícito (PUX-03), selo em linha própria (PUX-06), sem termo interno (PUX-05), motivo na resposta (PUX-04).
  hojeNaLista: (ctx: ContextoPessoaPortal, alimento: string) =>
    ctx.representante ? `Hoje na lista de ${ctx.nome}: ${alimento}` : `Hoje na sua lista: ${alimento}`,
  naoApareceMais: (ctx: ContextoPessoaPortal) =>
    `${ctx.representante ? `Esta informação não aparece mais na lista de ${ctx.nome}.` : "Esta informação não aparece mais na sua lista."} A resposta acima explica o que foi feito.`,
  itemSemNome: "um item da lista",
  alimentoSemTexto: `Item que ainda não aparece com nome aqui. Pergunte a ${QUEM_ACOMPANHA}.`,
  excesso: `Há muitas informações para mostrar aqui. Fale com ${QUEM_ACOMPANHA}.`,
  indisponivel: "Esta área ainda não está disponível.",
  // P3-2: escrita. NUX-20 (a): caminho real para falar com quem acompanha.
  linkMensagens: `Escrever para ${QUEM_ACOMPANHA}`,
  informarAbrir: (ctx: ContextoPessoaPortal) => (ctx.representante ? `Informar uma restrição de ${ctx.nome}` : "Informar uma restrição"),
  informarTipoPergunta: "Que tipo de restrição é?",
  informarAlimento: "Qual alimento?",
  informarAlimentoAjuda: "Um alimento por vez. Exemplo: amendoim, leite, camarão.",
  // NUX-27 (decisão do proprietário de 2026-11-18): aviso de urgência. RASCUNHO pendente de validação clínica (ATV-1, ATV-7);
  // a redação final é do responsável clínico.
  urgencia: (ctx: ContextoPessoaPortal) =>
    `Se ${ctx.representante ? `${ctx.nome} tiver` : "você tiver"} uma reação forte agora, como falta de ar ou inchaço na boca ou na garganta, procure atendimento de urgência ou ligue 192 (SAMU).`,
  informarEnviar: "Enviar informação",
  // PUX-01: texto de espera ainda depende de validação clínica (ATV-1, ATV-7) antes da ativação.
  informarSucesso: (ctx: ContextoPessoaPortal) =>
    `Enviamos a informação${ctx.representante ? ` sobre ${ctx.nome}` : ""}. Quem faz seu acompanhamento vai conferir. Em caso de dúvida ou sintomas, fale com ${QUEM_ACOMPANHA}.`,
  pedirAbrir: "Pedir correção ou remoção",
  pedirAbrirDe: (_ctx: ContextoPessoaPortal, alimento: string) => `Pedir correção ou remoção de ${alimento}`,
  pedirTipoPergunta: "O que você quer pedir?",
  pedirCorrecao: "Corrigir esta informação",
  pedirRemocao: "Remover esta informação",
  pedirTexto: "O que está errado e como deveria ficar?",
  pedirTextoRemocao: "Por que remover esta informação?",
  pedirEnviar: "Enviar pedido",
  // Quem acompanha mais de uma pessoa confere pelo nome de quem é o pedido, também na confirmação e no cancelamento.
  pedirSucesso: (ctx: ContextoPessoaPortal) =>
    ctx.representante
      ? `Pedido sobre ${ctx.nome} enviado. A informação atual continua valendo até quem faz o acompanhamento conferir.`
      : `Pedido enviado. A informação atual continua valendo até ${QUEM_ACOMPANHA} conferir.`,
  fecharFormulario: "Fechar",
  cancelarAbrir: "Cancelar pedido",
  cancelarTitulo: (ctx: ContextoPessoaPortal) => (ctx.representante ? `Cancelar este pedido sobre ${ctx.nome}?` : "Cancelar este pedido?"),
  cancelarMensagem: "O pedido deixa de ser analisado. A informação atual não muda.",
  cancelarSim: "Sim, cancelar pedido",
  cancelarNao: "Não, manter pedido",
  cancelarSucesso: (ctx: ContextoPessoaPortal) => (ctx.representante ? `Pedido sobre ${ctx.nome} cancelado.` : "Pedido cancelado."),
  limiteDeclaracoes: `Já há muitas informações aguardando conferência. Aguarde ${QUEM_ACOMPANHA} conferir as atuais.`,
  limitePedidos: "Já há muitos pedidos aguardando análise. Aguarde a análise ou cancele um pedido seu.",
  // PUX-20: repetir é seguro porque a tela reenvia com a mesma chave de criação (o backend não registra duas vezes).
  incertoEnvio: "Não conseguimos confirmar se o envio foi concluído. Você pode tentar de novo: não vamos registrar duas vezes.",
  tentarDeNovo: "Tentar de novo",
  // Achado A da revisão R4 da #558: depois de um resultado incerto, o conteúdo fica travado (repetir é seguro só com o mesmo
  // conteúdo e a mesma chave); para mudar, descarta-se e confere-se a lista.
  descartarIncerto: "Descartar e conferir a lista",
  conferirLista: "Confira a lista: se a informação aparecer, ela já foi registrada.",
  cancelarMudou: "Este pedido mudou enquanto você tentava cancelar. Confira a lista atualizada.",
  faltaTipo: "Escolha o tipo de restrição.",
  faltaAlimento: "Escreva o alimento.",
  faltaTexto: "Escreva o que está errado.",
  trocaPessoa: (ctx: ContextoPessoaPortal) => `Mostrando as informações de ${ctx.nome}.`,
  semAcessoCaminho: `Se achar que isso está errado, fale com ${QUEM_ACOMPANHA}.`,
  // P3-11 (NUX-B2): sem ninguém para conferir o que chega pelo portal, o envio some e este aviso fica no lugar. Texto
  // aprovado pelo proprietário (2026-12-03); "o quanto antes" segue sujeito à validação clínica (ATV-1, ATV-7). Nunca cita o motivo.
  // "Por esta área" (UX B, PUX-B1): as mensagens do portal são lidas (fila da conversa, sem depender da concessão).
  envioIndisponivel: (ctx: ContextoPessoaPortal) =>
    ctx.representante
      ? `No momento, não é possível enviar informações sobre ${ctx.nome} por esta área. Para informar uma restrição ou pedir uma correção, escreva para quem faz o acompanhamento de ${ctx.nome} ou fale na próxima conversa. Se for uma alergia ou reação nova, escreva o quanto antes, sem esperar a próxima conversa.`
      : `No momento, não é possível enviar informações por esta área. Para informar uma restrição ou pedir uma correção, escreva para ${QUEM_ACOMPANHA} ou fale na próxima conversa. Se for uma alergia ou reação nova, escreva o quanto antes, sem esperar a próxima conversa.`,
  // PUX-A1/NUX-A1 (P1): o que já foi enviado e ainda espera conferência. UX B (PUX-B3/NUX-B4): factual, sem "pode". Aprovado (2026-12-03).
  podeNaoSerConferido: (ctx: ContextoPessoaPortal) =>
    `Ainda não foi conferido. Para ter certeza, confirme com ${ctx.representante ? `quem faz o acompanhamento de ${ctx.nome}` : QUEM_ACOMPANHA}.`,
  // PUX-A2/NUX-A2 e PUX-B5/NUX-B5: 409 ao enviar (inclusive quando o envio deixou de estar disponível). O texto digitado fica
  // só na tela e some ao atualizar; a mensagem diz isso e para onde levar. Aprovado (2026-12-03).
  envioMudou: `Não foi possível enviar. O que você escreveu continua abaixo. Se quiser guardar, copie antes de atualizar a página, porque ao atualizar o texto some, e envie para ${QUEM_ACOMPANHA}. Depois, atualize a página para ver a situação atual.`,
});

export const TIPOS_DECLARACAO_PORTAL = Object.freeze([
  { valor: "alergia", rotulo: "Alergia", ajuda: "O corpo reage ao alimento, mesmo em pouca quantidade." },
  { valor: "intolerancia", rotulo: "Intolerância", ajuda: "O alimento faz mal na digestão, como acontece com a lactose." },
  { valor: "outra", rotulo: "Outra condição de saúde", ajuda: "Uma doença ou condição que pede evitar o alimento." },
  { valor: "nao_sei", rotulo: "Não sei dizer", ajuda: "Quem faz o acompanhamento vai entender e classificar." },
  { valor: "escolha", rotulo: "Evito por escolha", ajuda: "O alimento é evitado por decisão própria." },
] as const);

export const ERROS_RESTRICOES: Readonly<Record<string, string>> = Object.freeze({
  invalida: "Revise os campos destacados.",
  sessao: "Sua sessão terminou. Entre novamente.",
  semAcesso: "Não foi possível abrir esta informação com esta conta.",
  mudou: "Esta informação mudou ou um limite foi atingido. Recarregue para ver a versão atual.",
  grandeDemais: "O texto ficou grande demais.",
  leitura: "Não foi possível carregar agora. Tente de novo em instantes.",
  incerto: "Não conseguimos confirmar se a ação foi concluída. Recarregue antes de tentar de novo.",
});
