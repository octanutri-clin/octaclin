export interface MesDoGrafico { inicio: Date; fim: Date; rotulo: string; extenso: string; emAndamento: boolean }

/** Os `quantidade` meses que terminam no mês de `agora`, do mais antigo para o atual. */
export function ultimosMeses(agora: Date, quantidade = 6): MesDoGrafico[] {
  return Array.from({ length: quantidade }, (_, indice) => {
    const inicio = new Date(agora.getFullYear(), agora.getMonth() - (quantidade - 1 - indice), 1);
    const fim = new Date(inicio.getFullYear(), inicio.getMonth() + 1, 0, 23, 59, 59, 999);
    return {
      inicio,
      fim,
      rotulo: new Intl.DateTimeFormat('pt-BR', { month: 'short' }).format(inicio).replace('.', ''),
      extenso: new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(inicio),
      emAndamento: indice === quantidade - 1
    };
  });
}
