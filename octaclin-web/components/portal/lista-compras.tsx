'use client';

import { useMemo, useState } from 'react';
import { ListChecks, Printer } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { FolhaImpressao } from '@/components/ui/folha-impressao';
import { Modal } from '@/components/ui/modal';
import { montarListaCompras, type ItemDeCompra } from '@/lib/lista-compras';
import type { PlanoAlimentarPacienteApi } from '@/lib/portal-api';

const DIAS = [1, 3, 7, 14];

const numero = (valor: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(valor);

function descreverQuantidade({ gramas, medidas }: ItemDeCompra, mostrarMedidasCaseiras: boolean) {
  const peso = gramas >= 1000 ? `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(gramas / 1000)} kg` : gramas > 0 ? `${numero(gramas)} g` : '';
  const caseiras = medidas.map(({ quantidade, unidade }) => `${numero(quantidade)} ${unidade}`).join(' + ');
  if (!mostrarMedidasCaseiras && peso) return peso;
  return peso && caseiras ? `${caseiras} (${peso})` : peso || caseiras;
}

/** Lista de compras do plano aberto. As marcas ficam só nesta tela: nada do plano é guardado no aparelho. */
export function ListaCompras({ plano }: { plano: PlanoAlimentarPacienteApi }) {
  const [aberta, setAberta] = useState(false);
  const [dias, setDias] = useState(7);
  const [marcados, setMarcados] = useState<string[]>([]);
  const [imprimindo, setImprimindo] = useState(false);
  const itens = useMemo(() => montarListaCompras(plano.refeicoes, dias), [plano.refeicoes, dias]);
  const mostrarMedidasCaseiras = plano.preferenciasApresentacao?.medidasCaseiras !== false;
  const comprados = itens.filter((item) => marcados.includes(item.descricao)).length;
  const periodo = dias === 1 ? '1 dia' : `${dias} dias`;

  return (
    <>
      <Botao type="button" variante="secundario" className="print:hidden" onClick={() => setAberta(true)}>
        <ListChecks className="h-4 w-4" aria-hidden="true" />
        Lista de compras
      </Botao>
      <Modal aberto={aberta} aoFechar={() => setAberta(false)} titulo="Lista de compras" descricao="Soma os alimentos do plano aberto, já com as trocas que você escolheu.">
        <div className="grid gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <label className="grid gap-1 text-sm font-medium text-tinta">
              Comprar para
              <select className="h-11 rounded-md border border-linha bg-white px-3 text-sm" value={dias} onChange={(evento) => setDias(Number(evento.target.value))}>
                {DIAS.map((opcao) => <option key={opcao} value={opcao}>{opcao === 1 ? '1 dia' : `${opcao} dias`}</option>)}
              </select>
            </label>
            <Botao type="button" onClick={() => { setAberta(false); setImprimindo(true); }}>
              <Printer className="h-4 w-4" aria-hidden="true" />
              Imprimir lista
            </Botao>
          </div>
          <p className="text-sm text-texto-suave">As quantidades são as do plano, prontas para comer. Alguns alimentos mudam de peso ao cozinhar ou descascar. Confira o que você já tem em casa.</p>
          <p role="status" className="text-sm font-medium text-tinta">{comprados} de {itens.length} marcados</p>
          <ul className="grid gap-1">
            {itens.map((item) => {
              const marcado = marcados.includes(item.descricao);
              return (
                <li key={item.descricao}>
                  <label className="flex min-h-11 items-start gap-3 rounded-md px-1 py-2 text-sm hover:bg-superficie-hover">
                    <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={marcado}
                      onChange={() => setMarcados((atuais) => marcado ? atuais.filter((nome) => nome !== item.descricao) : [...atuais, item.descricao])} />
                    <span className="min-w-0 break-words">
                      <span className={marcado ? 'text-texto-suave line-through' : 'font-medium text-tinta'}>{item.descricao}</span>
                      <span className="block text-xs text-texto-suave">{descreverQuantidade(item, mostrarMedidasCaseiras)}</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-texto-suave">Para proteger seus dados, as marcas não ficam guardadas. Elas somem ao recarregar ou sair do plano. Se for usar sem internet, imprima a lista.</p>
        </div>
      </Modal>
      {imprimindo ? (
        <FolhaImpressao rotulo="Lista de compras para impressão" aoTerminar={() => setImprimindo(false)}>
          <h1 className="text-lg font-semibold">Lista de compras para {periodo}</h1>
          <p className="mt-1 text-sm">Quantidades prontas para comer. Alguns alimentos mudam de peso ao cozinhar ou descascar.</p>
          <ul className="mt-4 grid grid-cols-2 gap-x-6 text-sm">
            {itens.map((item) => (
              <li key={item.descricao} className="flex break-inside-avoid gap-2 border-b border-linha py-2">
                <span aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 border border-tinta" />
                <span className="min-w-0 break-words">{item.descricao}<span className="block text-xs">{descreverQuantidade(item, mostrarMedidasCaseiras)}</span></span>
              </li>
            ))}
          </ul>
        </FolhaImpressao>
      ) : null}
    </>
  );
}
