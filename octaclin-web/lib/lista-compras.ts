interface ItemDoPlano {
  descricao: string;
  quantidade: number;
  unidade: string;
  porcaoGramas: number;
}

interface RefeicaoDoPlano {
  itens: (ItemDoPlano & { escolhaAtualSubstituicaoId?: string; substituicoes?: (ItemDoPlano & { id: string })[] })[];
}

export interface ItemDeCompra {
  descricao: string;
  /** Soma em gramas. Zero quando o plano não informa o peso. */
  gramas: number;
  medidas: { unidade: string; quantidade: number }[];
}

const normalizar = (texto: string) => texto.trim().toLocaleLowerCase('pt-BR');

/** Junta o mesmo alimento de refeições diferentes e multiplica pelos dias. Vale a troca escolhida, quando há uma. */
export function montarListaCompras(refeicoes: readonly RefeicaoDoPlano[], dias: number): ItemDeCompra[] {
  const porAlimento = new Map<string, ItemDeCompra>();
  for (const original of refeicoes.flatMap((refeicao) => refeicao.itens)) {
    const item = original.substituicoes?.find((troca) => troca.id === original.escolhaAtualSubstituicaoId) ?? original;
    const chave = normalizar(item.descricao);
    if (!chave) continue;
    const compra = porAlimento.get(chave) ?? { descricao: item.descricao.trim(), gramas: 0, medidas: [] };
    compra.gramas += item.porcaoGramas * dias;
    const medida = compra.medidas.find((atual) => normalizar(atual.unidade) === normalizar(item.unidade));
    if (medida) medida.quantidade += item.quantidade * dias;
    else compra.medidas.push({ unidade: item.unidade.trim(), quantidade: item.quantidade * dias });
    porAlimento.set(chave, compra);
  }
  return [...porAlimento.values()].sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR'));
}
