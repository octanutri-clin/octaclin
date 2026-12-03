/**
 * Textos da seção "Solicitações do paciente" na aba "Restrições" (FOOD06 P3-5). Fonte única; nenhum estado interno
 * aparece na tela. A prévia do que o paciente verá reusa o título do portal (`textoPedidoPortal`), para não divergir.
 */
import { textoPedidoPortal } from "./textos-restricoes";
import type { EstadoFinalSolicitacao, EstadoSolicitacao, TipoSolicitacao } from "./restricoes-solicitacoes";

export const TEXTOS_SOLICITACOES = Object.freeze({
  titulo: "Solicitações do paciente",
  apresentacao:
    "Pedidos de correção ou remoção feitos pelo portal. O pedido não muda a restrição: altere-a na lista acima e depois registre a resposta aqui.",
  carregando: "Carregando solicitações…",
  vazio: "Nenhuma solicitação do paciente até agora.",
  tituloAbertas: "Esperando resposta",
  tituloEncerradas: "Respondidas ou canceladas",
  semAbertas: "Nenhuma solicitação esperando resposta.",
  limite: "Mostrando as 100 mais recentes.",
  recebidoEm: (data: string) => `Recebido em ${data}`,
  respondidoEm: (data: string) => `Respondido em ${data}`,
  sobreRestricao: (descricao: string) => `Sobre: ${descricao}`,
  restricaoNaoEncontrada: "Sobre: restrição que não aparece mais na lista",
  inclusaoSemRestricao: "Pedido de inclusão de uma nova restrição",
  textoDoPaciente: "O que o paciente escreveu",
  // Iniciar análise
  botaoIniciarAnalise: "Iniciar análise",
  ajudaIniciarAnalise: "O paciente passa a ver que o pedido está sendo analisado.",
  analiseIniciada: "Análise iniciada. O paciente já vê que o pedido está sendo analisado.",
  // Resposta
  orientacaoEmAnalise:
    "Para atender, altere primeiro a restrição na lista (corrigir, inativar ou reavaliar). Depois registre a resposta ao paciente.",
  botaoIrParaRestricao: "Ir para a restrição",
  botaoResponder: "Registrar resposta",
  tituloResponder: "Responder ao pedido do paciente",
  rotuloItem: (n: number, total: number) => (total === 1 ? "O que foi feito com este pedido" : `O que foi feito com o pedido ${n} de ${total}`),
  opcaoAlterei: "Alterei a restrição",
  opcaoNaoAlterei: "Não alterei",
  erroItem: "Escolha o que foi feito com o pedido.",
  alterarAntes: "Indisponível: altere a restrição na lista antes de registrar que ela foi alterada.",
  restricaoAusente: "Indisponível: a restrição deste pedido não aparece mais na lista.",
  inclusaoIndisponivel: "Indisponível para pedidos de inclusão nesta versão.",
  rotuloExplicacao: "Resposta ao paciente",
  ajudaExplicacao: "O paciente verá este texto no portal.",
  erroExplicacao: "Escreva a resposta ao paciente.",
  rotuloInterna: "Anotação para a equipe (opcional)",
  somenteEquipeAjuda: "Fica só no prontuário: não aparece para o paciente.",
  tituloPrevia: "Prévia do que o paciente verá no portal",
  previaRespostaEquipe: "Resposta de quem faz seu acompanhamento",
  previaSemResultado: "Escolha o que foi feito para ver a prévia.",
  previaSemTexto: "A resposta aparece aqui.",
  // UX B (NUX-01, PUX-01): uma nova revisão não prova que a mudança é a que o paciente pediu; a tela mostra como ficou.
  situacaoAtual: (descricao: string, estado: string) => `Situação atual na lista: ${descricao} (${estado}).`,
  confiraSituacao: "Confira se a situação atual corresponde ao que o paciente pediu antes de marcar \"Alterei a restrição\".",
  // UX B (PUX-02): título e texto livre não podem se contradizer.
  coerenciaResposta: "Confira se a resposta combina com o que foi feito: o paciente verá o título e o texto juntos.",
  botaoRegistrar: "Registrar resposta",
  voltar: "Voltar",
  respostaRegistrada: "Resposta registrada. O paciente já pode vê-la no portal.",
  // Decididas
  respostaEnviada: "Resposta ao paciente",
  anotacaoEquipe: "Anotação para a equipe",
  // Estados de erro
  carregarFalhou: "Não foi possível carregar as solicitações agora. Tente de novo em instantes.",
  semPermissao: "Somente profissional com permissão clínica responde às solicitações do paciente.",
  // UX B (NUX-07): quem só lê entende por que não há botões.
  somenteLeitura: "Somente profissional com permissão clínica pode responder a estas solicitações.",
  mudouDecisao:
    "Não foi possível registrar a resposta. O pedido mudou, ou a restrição não foi alterada depois do pedido. A lista foi recarregada; o texto digitado foi mantido.",
  mudouAnalise: "Este pedido mudou ou foi cancelado pelo paciente. A lista foi recarregada.",
  // Decidir é protegido pela revisão: depois de recarregar, repetir nunca registra duas respostas.
  incertoAberto: "Não conseguimos confirmar o registro. A lista foi recarregada e o pedido ainda espera resposta: confira e registre de novo.",
  incertoDecidido: "Não conseguimos confirmar o registro, mas o pedido já aparece como respondido. Confira a resposta na lista.",
  incertoAnalise: "Não conseguimos confirmar o início da análise. A lista foi recarregada; confira a situação do pedido.",
  recarregar: "Recarregar solicitações",
  invalida: "Revise os campos destacados.",
});

const ESTADOS: Readonly<Record<EstadoSolicitacao, string>> = Object.freeze({
  criada: "Novo",
  em_analise: "Em análise",
  // UX B (NUX-03): mesma família de nomes; "atendido" sugeria que o pedido estava certo.
  atendida: "Respondido com alteração",
  parcial: "Respondido com alteração parcial",
  recusada: "Respondido sem alteração",
  cancelada_pelo_paciente: "Cancelado pelo paciente",
});
export const rotuloEstadoSolicitacao = (e: string) => ESTADOS[e as EstadoSolicitacao] ?? "Situação não reconhecida";

const TIPOS: Readonly<Record<TipoSolicitacao, string>> = Object.freeze({
  correcao: "Pedido de correção",
  remocao: "Pedido de remoção",
  inclusao: "Pedido de inclusão",
});
export const rotuloTipoSolicitacao = (t: string) => TIPOS[t as TipoSolicitacao] ?? "Pedido";

/** Título que o portal mostra ao paciente para cada resultado (mesma função do portal). */
export const textoResultadoParaPaciente = (estado: EstadoFinalSolicitacao) =>
  textoPedidoPortal({ chaveTexto: `restricoes.solicitacao.${estado}`, tipo: "correcao", podeCancelar: false }, { nome: "", representante: false }).titulo;
