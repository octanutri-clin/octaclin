interface PontoExame {
  coletadaEm: string;
  valor: string;
  unidade?: string;
}

export interface SerieDesenhavel {
  pontos: { data: string; valor: number }[];
  unidade: string;
  casas: number;
  /** Resultados que ficaram de fora do desenho. */
  foraDoGrafico: number;
}

/**
 * A mesma leitura do servidor (vírgula ou ponto decimal). "<0,5" e "não reagente" não viram ponto.
 * "150.000" também não: pode ser cento e cinquenta ou cento e cinquenta mil, e o gráfico não adivinha.
 */
function lerNumero(texto: string): number | undefined {
  const limpo = texto.trim();
  if (!/^-?\d+(?:[.,]\d+)?$/.test(limpo) || /^-?\d{1,3}\.\d{3}$/.test(limpo)) return undefined;
  return Number(limpo.replace(',', '.'));
}

/** Monta a série só com números da mesma unidade (a mais recente). Menos de dois pontos não é evolução: devolve `undefined`. */
export function montarSerieExame(resultados: readonly PontoExame[]): SerieDesenhavel | undefined {
  const ordenados = [...resultados].sort((a, b) => a.coletadaEm.localeCompare(b.coletadaEm));
  const numericos = ordenados.flatMap((ponto) => {
    const valor = lerNumero(ponto.valor);
    return valor === undefined ? [] : [{ ...ponto, numero: valor, unidade: ponto.unidade?.trim() ?? '' }];
  });
  const unidade = numericos.at(-1)?.unidade ?? '';
  const daUnidade = numericos.filter((ponto) => ponto.unidade === unidade);
  if (daUnidade.length < 2) return undefined;
  return {
    pontos: daUnidade.map((ponto) => ({ data: ponto.coletadaEm.slice(0, 10), valor: ponto.numero })),
    unidade,
    casas: Math.min(3, Math.max(...daUnidade.map((ponto) => String(ponto.numero).split('.')[1]?.length ?? 0))),
    foraDoGrafico: resultados.length - daUnidade.length
  };
}
