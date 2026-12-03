'use client';

import Link from 'next/link';
import type { Route } from 'next';
import { useCallback, useEffect, useRef, useState } from 'react';
import { classesBotao } from '@/components/ui/botao';
import { Esqueleto, EstadoFalha, EstadoVazio } from '@/components/ui/feedback';
import { equipeRestricoesDisponivel } from '@/lib/restricoes-equipe-api';
import { listarPendenciasCarteira } from '@/lib/restricoes-pendencias-carteira-api';
import { descreverPendencia, type PendenciasCarteiraTela } from '@/lib/restricoes-pendencias-carteira';
import { TEXTOS_PENDENCIAS_CARTEIRA as T } from '@/lib/textos-pendencias-carteira';

type Estado = { tipo: 'carregando' } | { tipo: 'oculto' } | { tipo: 'falha' } | { tipo: 'ok'; dados: PendenciasCarteiraTela };

/**
 * FOOD06 P3-9 (NUX-26 / NUX-C1): pacientes da carteira com informação do portal esperando conferência ou pedido aberto.
 * Só nome, quantas informações e quantos pedidos e a data da mais antiga. Some quando a área está desligada ou quem vê não tem a concessão (o backend
 * decide). Relê ao voltar a ser exibido (NUX-A2): troca de aba do navegador e volta pelo histórico. Nada em armazenamento.
 */
export function PendenciasRestricoesCarteira() {
  const [estado, setEstado] = useState<Estado>({ tipo: 'carregando' });
  const controle = useRef<AbortController | null>(null);

  const carregar = useCallback(async (mostrarCarregando: boolean) => {
    controle.current?.abort();
    const atual = new AbortController();
    controle.current = atual;
    if (mostrarCarregando) setEstado((e) => (e.tipo === 'oculto' ? e : { tipo: 'carregando' }));
    try {
      if (!(await equipeRestricoesDisponivel(atual.signal))) {
        if (!atual.signal.aborted) setEstado({ tipo: 'oculto' });
        return;
      }
      const r = await listarPendenciasCarteira(atual.signal);
      if (!atual.signal.aborted) setEstado(r);
    } catch {
      if (!atual.signal.aborted) setEstado({ tipo: 'falha' });
    }
  }, []);

  useEffect(() => {
    // Mesmo padrão do portal: a primeira leitura sai do corpo do efeito (o estado inicial já é "carregando").
    const timer = window.setTimeout(() => void carregar(false), 0);
    const aoMostrar = (e: PageTransitionEvent) => { if (e.persisted) void carregar(false); };
    const aoMudarVisibilidade = () => { if (document.visibilityState === 'visible') void carregar(false); };
    window.addEventListener('pageshow', aoMostrar);
    document.addEventListener('visibilitychange', aoMudarVisibilidade);
    return () => {
      window.clearTimeout(timer);
      controle.current?.abort();
      window.removeEventListener('pageshow', aoMostrar);
      document.removeEventListener('visibilitychange', aoMudarVisibilidade);
    };
  }, [carregar]);

  if (estado.tipo === 'oculto') return null;
  return (
    <section aria-labelledby="restricoes-para-conferir" aria-busy={estado.tipo === 'carregando' || undefined} className="min-w-0 border-y border-linha py-4">
      <div className="mb-3">
        <h3 id="restricoes-para-conferir" className="text-base font-semibold text-tinta">{T.titulo}</h3>
        <p className="text-sm text-texto-suave">{T.detalhe}</p>
      </div>
      {estado.tipo === 'carregando' ? (
        <div className="grid gap-2"><span className="sr-only">{T.carregando}</span><Esqueleto className="h-10" /><Esqueleto className="h-10" /></div>
      ) : estado.tipo === 'falha' ? (
        <EstadoFalha titulo={T.falha} descricao={T.falhaDescricao} aoTentarNovamente={() => void carregar(true)} />
      ) : estado.dados.pacientes.length === 0 ? (
        <EstadoVazio titulo={T.vazioTitulo} descricao={T.vazioDescricao} />
      ) : (
        <>
          <ul className="divide-y divide-linha">
            {estado.dados.pacientes.map((p) => (
              <li key={p.pacienteId} className="flex min-w-0 flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-tinta">{p.nome}</p>
                  <p className="text-xs text-texto-suave">{descreverPendencia(p.informacoes, p.pedidos, p.maisAntigaEm)}</p>
                </div>
                <Link href={`/pacientes/${encodeURIComponent(p.pacienteId)}?aba=restricoes` as Route} className={classesBotao()}
                  aria-label={`${T.acao} de ${p.nome}`}>{T.acao}</Link>
              </li>
            ))}
          </ul>
          {estado.dados.maisPacientes ? <p className="mt-2 text-xs text-texto-suave">{T.maisPacientes}</p> : null}
        </>
      )}
    </section>
  );
}
