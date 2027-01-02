'use client';

import { useState } from 'react';
import { ChartColumn } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { Cartao, CartaoCabecalho, CartaoConteudo, CartaoTitulo } from '@/components/ui/cartao';
import { Aviso } from '@/components/ui/feedback';
import { GraficoColunas } from '@/components/ui/grafico-colunas';
import { formatarValorBRL, obterRecebimentosAgenda } from '@/lib/agenda-api';
import { mensagemErro } from '@/lib/erros-interface';
import { ultimosMeses, type MesDoGrafico } from '@/lib/ultimos-meses';

interface LinhaMes { mes: MesDoGrafico; atendimentos: number; faltas: number; recebidoCentavos: number }

const compacto = (centavos: number) => new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 }).format(centavos / 100);

/** Seis meses de atendimentos, faltas e recebimentos. Usa a mesma leitura do resumo, um mês por vez, e só quando a pessoa pede. */
export function GraficosMensais({ pacienteId }: { pacienteId?: string }) {
  const [linhas, setLinhas] = useState<LinhaMes[] | null>(null);
  const [lidos, setLidos] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function carregar() {
    const meses = ultimosMeses(new Date());
    setErro(null);
    setLidos(0);
    try {
      const novas: LinhaMes[] = [];
      for (const mes of meses) {
        const resumo = await obterRecebimentosAgenda({ inicioEm: mes.inicio.toISOString(), fimEm: mes.fim.toISOString(), pacienteId });
        novas.push({
          mes,
          atendimentos: resumo.performance.concluidas,
          faltas: resumo.performance.faltas,
          recebidoCentavos: resumo.recebidoCentavos + resumo.pacotesRecebidoCentavos
        });
        setLidos(novas.length);
      }
      setLinhas(novas);
    } catch (erroAtual) {
      setErro(mensagemErro(erroAtual, 'Não foi possível montar os gráficos.'));
    } finally {
      setLidos(null);
    }
  }

  const coluna = (linha: LinhaMes, valor: number, texto: string, curto: string) =>
    ({ rotulo: linha.mes.rotulo, extenso: linha.mes.extenso, valor, texto, curto });

  return (
    <Cartao className="min-w-0">
      <CartaoCabecalho className="flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
        <CartaoTitulo icone={<ChartColumn className="h-4 w-4" />}>Mês a mês</CartaoTitulo>
        <Botao type="button" onClick={() => void carregar()} disabled={lidos !== null}>
          {lidos !== null ? `Lendo mês ${Math.min(lidos + 1, 6)} de 6` : linhas ? 'Atualizar gráficos' : 'Ver os últimos 6 meses'}
        </Botao>
      </CartaoCabecalho>
      <CartaoConteudo className="grid grid-cols-[minmax(0,1fr)] gap-4">
        {erro ? <Aviso variante="erro" mensagem={erro} /> : null}
        {linhas ? (
          <>
            <div className="grid gap-3 lg:grid-cols-3">
              <GraficoColunas titulo="Atendimentos concluídos" colunas={linhas.map((linha) => coluna(linha, linha.atendimentos, String(linha.atendimentos), String(linha.atendimentos)))} />
              <GraficoColunas titulo="Faltas" colunas={linhas.map((linha) => coluna(linha, linha.faltas, String(linha.faltas), String(linha.faltas)))} />
              <GraficoColunas titulo="Recebido (R$)" colunas={linhas.map((linha) => coluna(linha, linha.recebidoCentavos, formatarValorBRL(linha.recebidoCentavos), compacto(linha.recebidoCentavos)))} />
            </div>
            <p className="text-xs text-texto-suave">O mês atual ainda não terminou. Recebido soma consultas e pacotes pagos.</p>
            <details className="text-sm">
              <summary className="min-h-11 cursor-pointer py-3 text-primaria">Ver em tabela</summary>
              <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabela mês a mês">
                <table className="w-full min-w-[420px]">
                  <thead>
                    <tr className="text-left text-xs text-texto-suave">
                      <th scope="col" className="py-2">Mês</th>
                      <th scope="col" className="py-2 text-right">Atendimentos</th>
                      <th scope="col" className="py-2 text-right">Faltas</th>
                      <th scope="col" className="py-2 text-right">Recebido</th>
                    </tr>
                  </thead>
                  <tbody>
                    {linhas.map((linha) => (
                      <tr key={linha.mes.extenso} className="border-t border-linha">
                        <th scope="row" className="py-2 text-left font-normal">{linha.mes.extenso}{linha.mes.emAndamento ? ' (em andamento)' : ''}</th>
                        <td className="py-2 text-right">{linha.atendimentos}</td>
                        <td className="py-2 text-right">{linha.faltas}</td>
                        <td className="py-2 text-right">{formatarValorBRL(linha.recebidoCentavos)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        ) : erro ? null : <p className="text-sm text-texto-suave">Atendimentos, faltas e recebimentos dos últimos seis meses. O período escolhido acima não muda estes gráficos.</p>}
      </CartaoConteudo>
    </Cartao>
  );
}
