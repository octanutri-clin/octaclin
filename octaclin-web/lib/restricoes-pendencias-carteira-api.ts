/**
 * Cliente do navegador para a lista de pendências da carteira (FOOD06 P3-9). Sem cache e sem armazenamento no navegador.
 * "oculto": área desligada (404) ou sem a concessão (403): o bloco não aparece. Demais falhas: "falha".
 */
import type { PendenciasCarteiraTela } from "./restricoes-pendencias-carteira";

export type ResultadoPendencias = { tipo: "ok"; dados: PendenciasCarteiraTela } | { tipo: "oculto" } | { tipo: "falha" };

export async function listarPendenciasCarteira(signal?: AbortSignal): Promise<ResultadoPendencias> {
  let resposta: Response;
  try {
    resposta = await fetch("/api/profissional/restricoes/pendencias", {
      method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" }, body: "{}", signal,
    });
  } catch (falha) {
    if (signal?.aborted) throw falha;
    return { tipo: "falha" };
  }
  if (resposta.status === 404 || resposta.status === 403) return { tipo: "oculto" };
  if (!resposta.ok) return { tipo: "falha" };
  try {
    return { tipo: "ok", dados: (await resposta.json()) as PendenciasCarteiraTela };
  } catch {
    return { tipo: "falha" };
  }
}
