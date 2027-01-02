/**
 * Desfazer e refazer do editor, só na memória da tela. Digitação seguida conta como um passo: desfazer letra por letra não ajuda
 * ninguém. Mudança de estrutura (incluir, remover, mover) é sempre um passo próprio.
 */
export interface Passos<T> { passado: T[]; futuro: T[]; ultimaEm: number }

export const LIMITE_PASSOS_EDICAO = 50;
const JUNTAR_ATE_MS = 1_000;

export const historicoVazio = <T>(): Passos<T> => ({ passado: [], futuro: [], ultimaEm: 0 });

/** `mesmaEstrutura`: a mudança só alterou valores. `agora` em milissegundos. */
export function registrarPasso<T>(passos: Passos<T>, anterior: T, mesmaEstrutura: boolean, agora: number): Passos<T> {
  const junta = mesmaEstrutura && passos.passado.length > 0 && !passos.futuro.length && agora - passos.ultimaEm <= JUNTAR_ATE_MS;
  return { passado: junta ? passos.passado : [...passos.passado, anterior].slice(-LIMITE_PASSOS_EDICAO), futuro: [], ultimaEm: mesmaEstrutura ? agora : 0 };
}

export function desfazerPasso<T>(passos: Passos<T>, atual: T): { passos: Passos<T>; valor: T } | null {
  if (!passos.passado.length) return null;
  const valor = passos.passado[passos.passado.length - 1];
  return { valor, passos: { passado: passos.passado.slice(0, -1), futuro: [...passos.futuro, atual], ultimaEm: 0 } };
}

export function refazerPasso<T>(passos: Passos<T>, atual: T): { passos: Passos<T>; valor: T } | null {
  if (!passos.futuro.length) return null;
  const valor = passos.futuro[passos.futuro.length - 1];
  return { valor, passos: { passado: [...passos.passado, atual], futuro: passos.futuro.slice(0, -1), ultimaEm: 0 } };
}
