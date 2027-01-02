export interface ColunaGrafico { rotulo: string; extenso: string; valor: number; texto: string; curto: string }

/**
 * Colunas de uma série só. O valor fica escrito sobre cada coluna, então a cor não carrega informação.
 * Começa sempre em zero: cortar o eixo exageraria a diferença entre os meses.
 */
export function GraficoColunas({ titulo, colunas }: { titulo: string; colunas: ColunaGrafico[] }) {
  const maximo = Math.max(...colunas.map((coluna) => coluna.valor), 0);
  return (
    <figure className="min-w-0 rounded-md border border-linha bg-superficie p-3">
      <figcaption className="text-sm font-semibold text-tinta">{titulo}</figcaption>
      <ol className="mt-3 flex items-end gap-1">
        {colunas.map((coluna) => (
          <li key={coluna.extenso} title={`${coluna.extenso}: ${coluna.texto}`} className="min-w-0 flex-1 text-center">
            <span className="sr-only">{coluna.extenso}: {coluna.texto}</span>
            <span aria-hidden="true" className="block">
              <span className="block truncate text-xs font-medium text-tinta">{coluna.curto}</span>
              <span className="mt-1 flex h-28 items-end justify-center border-b border-neutro-400">
                <span
                  className="block w-full max-w-7 rounded-t bg-primaria"
                  style={{ height: maximo > 0 && coluna.valor > 0 ? `${Math.max(2, (coluna.valor / maximo) * 100)}%` : 0 }}
                />
              </span>
              <span className="mt-1 block truncate text-xs text-texto-suave">{coluna.rotulo}</span>
            </span>
          </li>
        ))}
      </ol>
    </figure>
  );
}
