'use client';

import type { Dispatch, SetStateAction } from 'react';
import { Plus, Utensils } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { Cartao, CartaoCabecalho, CartaoConteudo, CartaoSubtitulo, CartaoTitulo } from '@/components/ui/cartao';
import { Campo, Rotulo } from '@/components/ui/campo';
import { EstadoVazio } from '@/components/ui/feedback';
import type { PlanoAlimentarResumoApi } from '@/lib/plano-alimentar-api';
import { LIMITE_PLANOS_LISTA } from './formulario-plano-alimentar';
import { ResumoMacrosVersao } from './versao-plano-alimentar';

interface ListaPlanosPacienteProps {
  totalPlanos: number;
  planos: PlanoAlimentarResumoApi[];
  planoId: string;
  alterado: boolean;
  operacao: string | null;
  copiaEmAndamento: boolean;
  selecionarPlano: (destino: PlanoAlimentarResumoApi, confirmado?: boolean) => void;
  paginaPlanos: number;
  carregando: false;
  mudarPaginaPlanos: (proximaPagina: number) => void;
  podeGerenciar: boolean;
  tituloNovo: string;
  setTituloNovo: Dispatch<SetStateAction<string>>;
  solicitarCriacao: () => void;
}

/** Planos do paciente e a criação de um novo. */
export function ListaPlanosPaciente({
  totalPlanos,
  planos,
  planoId,
  alterado,
  operacao,
  copiaEmAndamento,
  selecionarPlano,
  paginaPlanos,
  carregando,
  mudarPaginaPlanos,
  podeGerenciar,
  tituloNovo,
  setTituloNovo,
  solicitarCriacao
}: ListaPlanosPacienteProps) {
  return (
    <aside className="grid content-start gap-3">
      <Cartao className="border border-linha shadow-none">
        <CartaoCabecalho>
          <div>
            <CartaoTitulo icone={<Utensils size={17} />}>Planos alimentares</CartaoTitulo>
            <CartaoSubtitulo>{totalPlanos} plano(s) ativo(s)</CartaoSubtitulo>
          </div>
        </CartaoCabecalho>
        <CartaoConteudo className="grid gap-2">
          <ul id="lista-planos-alimentares" className="grid gap-3" aria-label="Planos alimentares">
            {planos.map((item) => (
              <li key={item.id} className={`rounded-md border p-2 ${item.id === planoId ? 'border-primaria bg-primaria-suave' : 'border-linha bg-white'}`}>
                <button
                  type="button"
                  disabled={(alterado && item.id !== planoId) || Boolean(operacao) || copiaEmAndamento}
                  onClick={() => selecionarPlano(item)}
                  aria-current={item.id === planoId ? 'true' : undefined}
                  className="min-h-11 w-full rounded-md px-1 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaria disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="block break-words text-sm font-semibold text-tinta">{item.titulo}</span>
                  {!item.current && !item.draft ? <span className="mt-1 block text-xs text-texto-suave">Sem versão atual</span> : null}
                </button>
                {item.draft ? <ResumoMacrosVersao rotulo="Rascunho" numero={item.draft.numero} resumo={item.draft.resumoNutricional} /> : null}
                {item.current ? <ResumoMacrosVersao rotulo="Publicado" numero={item.current.numero} resumo={item.current.resumoNutricional} /> : null}
              </li>
            ))}
          </ul>
          {alterado && planos.some((item) => item.id !== planoId) ? <p className="text-xs text-texto-suave">Para abrir outro plano, salve ou descarte antes as alterações deste rascunho.</p> : null}
          {totalPlanos > LIMITE_PLANOS_LISTA ? (
            <nav className="flex items-center justify-between gap-2 border-t border-linha pt-3" aria-label="Paginação de planos alimentares">
              <button type="button" className="min-h-11 rounded-md border border-linha px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaria disabled:opacity-50" disabled={paginaPlanos <= 1 || carregando || Boolean(operacao) || alterado || copiaEmAndamento} onClick={() => mudarPaginaPlanos(paginaPlanos - 1)} aria-label="Página anterior de planos">
                Anterior
              </button>
              <span role="status" aria-live="polite" className="text-center text-xs text-texto-suave">Página {paginaPlanos} de {Math.max(1, Math.ceil(totalPlanos / LIMITE_PLANOS_LISTA))}</span>
              <button type="button" className="min-h-11 rounded-md border border-linha px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaria disabled:opacity-50" disabled={paginaPlanos >= Math.ceil(totalPlanos / LIMITE_PLANOS_LISTA) || carregando || Boolean(operacao) || alterado || copiaEmAndamento} onClick={() => mudarPaginaPlanos(paginaPlanos + 1)} aria-label="Próxima página de planos" aria-controls="lista-planos-alimentares">
                Próxima
              </button>
            </nav>
          ) : null}
          {!planos.length ? <EstadoVazio titulo="Nenhum plano alimentar" descricao={podeGerenciar ? 'Crie o primeiro plano para iniciar o cuidado nutricional.' : 'Ainda não existe plano disponível para consulta.'} /> : null}
        </CartaoConteudo>
      </Cartao>

      {podeGerenciar ? <Cartao className="border border-linha shadow-none">
        <CartaoConteudo className="grid gap-2">
          <Rotulo htmlFor="titulo-novo-plano">Novo plano</Rotulo>
          <Campo id="titulo-novo-plano" value={tituloNovo} onChange={(evento) => setTituloNovo(evento.target.value)} maxLength={180} />
          <Botao type="button" variante="primario" onClick={solicitarCriacao} carregando={operacao === 'criando'} disabled={Boolean(operacao)}>
            <Plus size={16} />
            Criar plano
          </Botao>
        </CartaoConteudo>
      </Cartao> : null}
    </aside>
  );
}
