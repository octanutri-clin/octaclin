import { obterApiUrlBff } from './configuracao-acesso-bff';
import { CABECALHO_MANUTENCAO, chaveManutencao } from './manutencao';

/**
 * Saida unica do BFF para o backend. Fora da manutencao e o `fetch` de sempre. Em manutencao leva a chave, mas so para a
 * origem do backend configurado, e recusa redirecionamento: o `fetch` repete cabecalho proprio em outra origem.
 */
export function chamarBackendBff(url: string, init: RequestInit): Promise<Response> {
  const chave = chaveManutencao();
  if (!chave || new URL(url).origin !== new URL(obterApiUrlBff()).origin) return fetch(url, init);

  const headers = new Headers(init.headers);
  headers.set(CABECALHO_MANUTENCAO, chave);
  return fetch(url, { ...init, headers, redirect: 'error' });
}
