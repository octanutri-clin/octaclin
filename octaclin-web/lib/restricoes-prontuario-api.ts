/**
 * Cliente do navegador para o BFF da aba "Restrições" (FOOD06 P3-3). Sem cache e sem armazenamento no navegador.
 * A rota de colaborador é escolhida pelo papel da sessão só como indicação; o backend decide.
 */
import type { AvaliacaoProntuario, ListaProntuario } from "./restricoes-prontuario";
import type { ListaSolicitacoes } from "./restricoes-solicitacoes";
import type { ConferenciaPublicacao } from "./restricoes-conferencia";

export type FalhaProntuario = "indisponivel" | "sessao" | "semAcesso" | "mudou" | "invalida" | "leitura" | "incerto";

export class ErroRestricoesProntuario extends Error {
  constructor(readonly tipo: FalhaProntuario) {
    super(tipo);
  }
}

function tipoDoStatus(status: number): FalhaProntuario {
  if (status === 404) return "indisponivel";
  if (status === 401) return "sessao";
  if (status === 403) return "semAcesso";
  if (status === 409) return "mudou";
  if (status === 400) return "invalida";
  return "leitura";
}

async function pedir<T>(url: string, corpo: unknown, escrita: boolean, signal?: AbortSignal): Promise<T> {
  let resposta: Response;
  try {
    resposta = await fetch(url, { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo), signal });
  } catch (falha) {
    if (signal?.aborted) throw falha;
    throw new ErroRestricoesProntuario(escrita ? "incerto" : "leitura");
  }
  if (!resposta.ok) {
    const tipo = tipoDoStatus(resposta.status);
    throw new ErroRestricoesProntuario(escrita && tipo === "leitura" ? "incerto" : tipo);
  }
  try {
    return (await resposta.json()) as T;
  } catch {
    throw new ErroRestricoesProntuario(escrita ? "incerto" : "leitura");
  }
}

const base = (pacienteId: string, colaborador: boolean) =>
  `/api/${colaborador ? "colaborador/" : ""}pacientes/${encodeURIComponent(pacienteId)}/restricoes`;

export const listarRestricoesProntuario = (pacienteId: string, colaborador: boolean, signal?: AbortSignal) =>
  pedir<ListaProntuario>(`${base(pacienteId, colaborador)}/listar`, {}, false, signal);
export const consultarAvaliacaoProntuario = (pacienteId: string, signal?: AbortSignal) =>
  pedir<{ avaliacao: AvaliacaoProntuario | null }>(`${base(pacienteId, false)}/avaliacao`, {}, false, signal);
export const iniciarAvaliacaoProntuario = (pacienteId: string) => pedir<{ id: string }>(`${base(pacienteId, false)}/avaliacao/iniciar`, {}, true);
export const registrarRestricaoProntuario = (pacienteId: string, colaborador: boolean,
  entrada: { chaveCriacao: string; tipo: string; alimento: string; gravidade: string; observacao: string }) =>
  pedir<{ id: string; revisao: number }>(`${base(pacienteId, colaborador)}/registrar`, entrada, true);
export const confirmarRestricaoProntuario = (pacienteId: string, restricaoId: string, revisao: number) =>
  pedir<{ id: string }>(`${base(pacienteId, false)}/${encodeURIComponent(restricaoId)}/confirmar`, { revisao }, true);
export const rejeitarRestricaoProntuario = (pacienteId: string, restricaoId: string, revisao: number, justificativa: string) =>
  pedir<{ id: string }>(`${base(pacienteId, false)}/${encodeURIComponent(restricaoId)}/rejeitar`, { revisao, justificativa }, true);
// P3-4a: ações protegidas. `confirmacaoEmDoisPassos` só é enviado depois do segundo passo da tela.
export const inativarRestricaoProntuario = (pacienteId: string, restricaoId: string, revisao: number, motivo: string, justificativa: string) =>
  pedir<{ id: string; revisao: number }>(`${base(pacienteId, false)}/${encodeURIComponent(restricaoId)}/inativar`,
    { revisao, motivo, justificativa, confirmacaoEmDoisPassos: true }, true);
export const reavaliarRestricaoProntuario = (pacienteId: string, restricaoId: string, revisao: number, destino: "ativa" | "em_reavaliacao") =>
  pedir<{ id: string; revisao: number }>(`${base(pacienteId, false)}/${encodeURIComponent(restricaoId)}/reavaliar`, { revisao, destino }, true);
// P3-4b: reconfirmação (Q10). A chave de idempotência acompanha o diálogo: repetir depois de um resultado incerto não duplica.
export const reconfirmarRestricoesProntuario = (pacienteId: string, corpo: Record<string, unknown>) =>
  pedir<{ id: string; resultado: string }>(`${base(pacienteId, false)}/reconfirmar`, corpo, true);
// P3-5: solicitações do paciente (lado do profissional). O estado final não é enviado: o BFF o deriva dos itens.
const baseSolicitacoes = (pacienteId: string) => `${base(pacienteId, false)}/solicitacoes`;
export const listarSolicitacoesProntuario = (pacienteId: string, signal?: AbortSignal) =>
  pedir<ListaSolicitacoes>(`${baseSolicitacoes(pacienteId)}/listar`, {}, false, signal);
export const iniciarAnaliseSolicitacaoProntuario = (pacienteId: string, solicitacaoId: string, revisao: number) =>
  pedir<{ id: string; revisao: number; estado: string }>(`${baseSolicitacoes(pacienteId)}/${encodeURIComponent(solicitacaoId)}/iniciar-analise`, { revisao }, true);
export const decidirSolicitacaoProntuario = (pacienteId: string, solicitacaoId: string, corpo: {
  revisao: number; explicacaoPaciente: string; justificativaInterna: string;
  alterados: Array<{ item: string; restricaoId: string; revisaoResultante: number }>; inalterados: string[];
}) => pedir<{ id: string; revisao: number; estado: string }>(`${baseSolicitacoes(pacienteId)}/${encodeURIComponent(solicitacaoId)}/decidir`, corpo, true);
// P4-2b: lista atual para a conferência na publicação do plano (leitura; o backend decide escopo, carteira e concessão).
export const consultarConferenciaPublicacao = (pacienteId: string, signal?: AbortSignal) =>
  pedir<ConferenciaPublicacao>(`${base(pacienteId, false)}/conferencia-publicacao`, {}, false, signal);
