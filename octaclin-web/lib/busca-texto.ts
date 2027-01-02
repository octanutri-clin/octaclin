const simplificar = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR').trim();

/** Busca sem diferenciar maiúsculas nem acentos. Todas as palavras precisam aparecer, em qualquer ordem. */
export function contemBusca(texto: string, busca: string): boolean {
  const alvo = simplificar(texto);
  return simplificar(busca).split(/\s+/).every((palavra) => alvo.includes(palavra));
}
