/**
 * Ordem da lista de pacientes de onde a pessoa saiu, para ir à próxima ficha sem voltar.
 * Fica só na memória da aba e vale para quem montou a lista: outro usuário na mesma aba não a vê.
 */
export interface FichaDaFila { id: string; nome: string }

let fila: { dono: string; fichas: FichaDaFila[] } | null = null;

export function guardarFilaDeFichas(dono: string | undefined, fichas: FichaDaFila[]) {
  fila = dono ? { dono, fichas: fichas.map(({ id, nome }) => ({ id, nome })) } : null;
}

export function posicaoNaFila(dono: string | undefined, pacienteId: string) {
  if (!dono || fila?.dono !== dono) return null;
  const indice = fila.fichas.findIndex((ficha) => ficha.id === pacienteId);
  if (indice < 0 || fila.fichas.length < 2) return null;
  return { posicao: indice + 1, total: fila.fichas.length, anterior: fila.fichas[indice - 1], proxima: fila.fichas[indice + 1] };
}
