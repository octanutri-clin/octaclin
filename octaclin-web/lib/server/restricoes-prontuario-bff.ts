import {
  montarConfirmacaoRestricao,
  montarInativacaoRestricao,
  montarReavaliacaoRestricao,
  montarReconfirmacao,
  montarRegistroProntuario,
  montarRejeicaoRestricao,
  projetarAcaoRestricao,
  projetarAvaliacaoInicial,
  projetarAvaliacaoProntuario,
  projetarEstadoRestricao,
  projetarReconfirmacao,
  type CorpoReconfirmacao,
  projetarListaProntuario,
  projetarRegistroProntuario,
} from "../restricoes-prontuario";
import {
  montarDecisaoSolicitacao,
  montarInicioAnaliseSolicitacao,
  projetarAcaoSolicitacao,
  projetarSolicitacoesProntuario,
  type EstadoFinalSolicitacao,
} from "../restricoes-solicitacoes";
import { projetarConferenciaPublicacao } from "../restricoes-conferencia";
import { restricoesClinicasHabilitadasNaWeb } from "./funcionalidades-web-bff";
import { UUID_RESTRICOES, erroRestricoes, exigirCorpoVazio, repassarRestricoes } from "./restricoes-bff-comum";

/**
 * BFF da aba "Restrições" do prontuário (FOOD06 P3-3). Permissão grossa igual à guarda do backend: ler para ler;
 * ler + gerenciar para as escritas do profissional; o colaborador registra com ler. Papel, carteira, delegação e a
 * concessão `restricoes.confirmar` são do backend, sob lock; a tela escolhe a rota de colaborador só como indicação.
 * A observação da equipe passa (é a equipe que lê); nada de autor, tenant ou campo interno.
 */
const LER = "pacientes.ler";
const ESCREVER = ["pacientes.ler", "pacientes.gerenciar"] as const;

async function paciente(request: Request, pacienteId: string, base: "" | "/colaborador", sufixo: string, permissao: string | readonly string[],
  montarCorpo: (v: unknown) => unknown | null, projetar: (v: unknown) => unknown, limiteResposta?: number): Promise<Response> {
  if (!restricoesClinicasHabilitadasNaWeb()) return erroRestricoes(404);
  if (!UUID_RESTRICOES.test(pacienteId)) return erroRestricoes(400);
  const caminho = `${base}/pacientes/${encodeURIComponent(pacienteId.toLowerCase())}/restricoes/${sufixo}`;
  return repassarRestricoes(request, { caminho, permissao, montarCorpo, projetar, limiteResposta });
}

export const tratarListarRestricoesProntuario = (request: Request, pacienteId: string) =>
  paciente(request, pacienteId, "", "listar", LER, exigirCorpoVazio, projetarListaProntuario);

export const tratarAvaliacaoProntuario = (request: Request, pacienteId: string) =>
  paciente(request, pacienteId, "", "avaliacao/consultar", LER, exigirCorpoVazio, projetarAvaliacaoProntuario);

export const tratarIniciarAvaliacao = (request: Request, pacienteId: string) =>
  paciente(request, pacienteId, "", "avaliacao/inicial", ESCREVER, exigirCorpoVazio, projetarAvaliacaoInicial);

export const tratarRegistrarRestricaoProntuario = (request: Request, pacienteId: string) =>
  paciente(request, pacienteId, "", "registrar", ESCREVER, montarRegistroProntuario, projetarRegistroProntuario);

export const tratarListarRestricoesColaborador = (request: Request, pacienteId: string) =>
  paciente(request, pacienteId, "/colaborador", "listar", LER, exigirCorpoVazio, projetarListaProntuario);

export const tratarRegistrarRestricaoColaborador = (request: Request, pacienteId: string) =>
  paciente(request, pacienteId, "/colaborador", "registrar", LER, montarRegistroProntuario, projetarRegistroProntuario);

async function decidir(request: Request, pacienteId: string, restricaoId: string, acao: "confirmar" | "rejeitar"): Promise<Response> {
  if (!restricoesClinicasHabilitadasNaWeb()) return erroRestricoes(404);
  if (!UUID_RESTRICOES.test(restricaoId)) return erroRestricoes(400);
  const id = restricaoId.toLowerCase();
  // A revisão enviada é guardada para conferir a resposta (mesma restrição, revisão seguinte).
  let enviada = 0;
  const montar = (v: unknown) => {
    const corpo = acao === "confirmar" ? montarConfirmacaoRestricao(v) : montarRejeicaoRestricao(v);
    if (corpo) enviada = corpo.revisao;
    return corpo;
  };
  return paciente(request, pacienteId, "", `${encodeURIComponent(id)}/${acao}`, ESCREVER, montar,
    (v) => projetarAcaoRestricao(v, id, enviada, acao === "confirmar" ? "confirmada" : "rejeitada"));
}

export const tratarConfirmarRestricao = (request: Request, pacienteId: string, restricaoId: string) => decidir(request, pacienteId, restricaoId, "confirmar");
export const tratarRejeitarRestricao = (request: Request, pacienteId: string, restricaoId: string) => decidir(request, pacienteId, restricaoId, "rejeitar");

/**
 * P3-4a: inativar (dois passos) e reavaliar uma restrição confirmada. Mesma permissão grossa das escritas; a proteção da
 * alergia confirmada, a concessão `restricoes.confirmar` e a carteira são do backend, sob lock. A resposta é conferida
 * (mesma restrição, revisão seguinte, estado pedido) e só id, revisão e estado voltam.
 */
async function mudarEstado(request: Request, pacienteId: string, restricaoId: string, acao: "inativar" | "reavaliar"): Promise<Response> {
  if (!restricoesClinicasHabilitadasNaWeb()) return erroRestricoes(404);
  if (!UUID_RESTRICOES.test(restricaoId)) return erroRestricoes(400);
  const id = restricaoId.toLowerCase();
  let enviada = 0;
  let esperado: "inativa" | "ativa" | "em_reavaliacao" = "inativa";
  const montar = (v: unknown) => {
    if (acao === "inativar") {
      const corpo = montarInativacaoRestricao(v);
      if (corpo) enviada = corpo.revisao;
      return corpo;
    }
    const corpo = montarReavaliacaoRestricao(v);
    if (corpo) { enviada = corpo.revisao; esperado = corpo.destino; }
    return corpo;
  };
  return paciente(request, pacienteId, "", `${encodeURIComponent(id)}/${acao}`, ESCREVER, montar, (v) => projetarEstadoRestricao(v, id, enviada, esperado));
}

export const tratarInativarRestricao = (request: Request, pacienteId: string, restricaoId: string) => mudarEstado(request, pacienteId, restricaoId, "inativar");
export const tratarReavaliarRestricao = (request: Request, pacienteId: string, restricaoId: string) => mudarEstado(request, pacienteId, restricaoId, "reavaliar");

/**
 * P3-4b: reconfirmação de 180 dias (Q10), global ou de uma restrição. Mesma permissão grossa das escritas; se o estado
 * permite o resultado, a carteira e a concessão `restricoes.confirmar` são decididos pelo backend, sob lock. A resposta
 * é conferida contra o pedido (resultado, escopo e revisões).
 */
export async function tratarReconfirmarRestricoes(request: Request, pacienteId: string): Promise<Response> {
  let enviado: CorpoReconfirmacao | null = null;
  const montar = (v: unknown) => (enviado = montarReconfirmacao(v));
  return paciente(request, pacienteId, "", "reconfirmar", ESCREVER, montar, (v) => (enviado ? projetarReconfirmacao(v, enviado) : null));
}

/**
 * P3-5: solicitações do paciente (lado do profissional). Ler para listar; ler + gerenciar para iniciar a análise e decidir.
 * Papel, concessão `restricoes.confirmar`, carteira e a operação clínica citada no desfecho são do backend, sob lock.
 * O estado final é derivado dos itens pelo montador; a resposta é conferida (mesma solicitação, revisão seguinte, estado).
 */
// 100 pedidos com pedido, resposta e anotação em texto acentuado passam de 512 KiB. Os 4 MiB dependem de toda escrita passar
// por um BFF que corta a entrada em 16 KiB (`restricoes-bff-comum.ts`): ~100 × (16 KiB do pedido + 16 KiB da decisão). Acima disso
// a lista falha fechado (503) inteira; R4 (BAIXA) da P3-5.
const LIMITE_LISTA_SOLICITACOES = 4 * 1024 * 1024;

export const tratarListarSolicitacoes = (request: Request, pacienteId: string) =>
  paciente(request, pacienteId, "", "solicitacoes/listar", LER, exigirCorpoVazio, projetarSolicitacoesProntuario, LIMITE_LISTA_SOLICITACOES);

export async function tratarIniciarAnaliseSolicitacao(request: Request, pacienteId: string, solicitacaoId: string): Promise<Response> {
  if (!restricoesClinicasHabilitadasNaWeb()) return erroRestricoes(404);
  if (!UUID_RESTRICOES.test(solicitacaoId)) return erroRestricoes(400);
  const id = solicitacaoId.toLowerCase();
  let enviada = 0;
  const montar = (v: unknown) => {
    const corpo = montarInicioAnaliseSolicitacao(v);
    if (corpo) enviada = corpo.revisao;
    return corpo;
  };
  return paciente(request, pacienteId, "", `solicitacoes/${encodeURIComponent(id)}/iniciar-analise`, ESCREVER, montar,
    (v) => projetarAcaoSolicitacao(v, id, enviada, "em_analise"));
}

export async function tratarDecidirSolicitacao(request: Request, pacienteId: string, solicitacaoId: string): Promise<Response> {
  if (!restricoesClinicasHabilitadasNaWeb()) return erroRestricoes(404);
  if (!UUID_RESTRICOES.test(solicitacaoId)) return erroRestricoes(400);
  const id = solicitacaoId.toLowerCase();
  let enviada = 0;
  let esperado: EstadoFinalSolicitacao = "atendida";
  const montar = (v: unknown) => {
    const corpo = montarDecisaoSolicitacao(v);
    if (corpo) { enviada = corpo.revisao; esperado = corpo.estadoFinal; }
    return corpo;
  };
  return paciente(request, pacienteId, "", `solicitacoes/${encodeURIComponent(id)}/decidir`, ESCREVER, montar,
    (v) => projetarAcaoSolicitacao(v, id, enviada, esperado));
}

/**
 * P4-2b: conferência das restrições na publicação do plano. Permissão grossa igual à guarda do backend (ler + gerenciar planos).
 * Papel Professional, carteira, concessão e escopo são do backend, sob lock; a resposta é projetada por allowlist.
 */
export const tratarConferenciaPublicacao = (request: Request, pacienteId: string) =>
  paciente(request, pacienteId, "", "conferencia-publicacao", ["pacientes.ler", "planos_alimentares.gerenciar"], exigirCorpoVazio, projetarConferenciaPublicacao);
