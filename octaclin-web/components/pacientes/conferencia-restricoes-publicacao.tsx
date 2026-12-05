'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Botao } from '@/components/ui/botao';
import { Esqueleto } from '@/components/ui/feedback';
import { Etiqueta } from '@/components/ui/etiqueta';
import { Modal } from '@/components/ui/modal';
import { compararConferencias, type ComparacaoConferencias, type ConferenciaPublicacao, type ItemConferencia } from '@/lib/restricoes-conferencia';
import { consultarConferenciaPublicacao } from '@/lib/restricoes-prontuario-api';
import { TEXTOS_CONFERENCIA_RESTRICOES as T, linhaItemConferencia, nomeItemConferencia } from '@/lib/textos-conferencia-restricoes';

type Estado = { fase: 'carregando' } | { fase: 'falha' } | { fase: 'pronto'; atual: ConferenciaPublicacao };

export interface ReaberturaConferencia {
  /** Lista que o profissional tinha conferido quando a publicação foi recusada (para destacar o que mudou, NUX-A3). */
  anterior: ConferenciaPublicacao;
  /** Lista relida depois da recusa. */
  atual: ConferenciaPublicacao;
}

interface Props {
  aberto: boolean;
  pacienteId: string;
  reabertura: ReaberturaConferencia | null;
  publicando: boolean;
  aoCancelar: () => void;
  aoPublicar: (conferida: ConferenciaPublicacao) => void;
}

/**
 * FOOD06 P4-2b: diálogo de conferência das restrições antes de publicar o plano (decisões do proprietário de 2026-12-04).
 * Mostra a lista atual (graves primeiro, ordem do backend), escolhas como informação e a contagem do que espera conferência.
 * O sistema não compara alimentos (ATV-1); a marcação é uma declaração do profissional e a publicação leva a impressão da lista
 * mostrada. Quem não vê todas as clínicas não publica (NUX-A1). Falha de leitura não publica e permite tentar de novo só a lista.
 * Nada é guardado no navegador.
 */
export function ConferenciaRestricoesPublicacao({ aberto, pacienteId, reabertura, publicando, aoCancelar, aoPublicar }: Props) {
  const [estado, setEstado] = useState<Estado>({ fase: 'carregando' });
  const [marcado, setMarcado] = useState(false);
  const idMarcacao = useId();
  const idMotivo = useId();
  const sequencia = useRef(0);
  const avisoMudou = useRef<HTMLParagraphElement>(null);

  const carregar = useCallback(async (signal?: AbortSignal) => {
    const minha = ++sequencia.current;
    setEstado({ fase: 'carregando' });
    setMarcado(false);
    try {
      const atual = await consultarConferenciaPublicacao(pacienteId, signal);
      if (!signal?.aborted && minha === sequencia.current) setEstado({ fase: 'pronto', atual });
    } catch {
      if (!signal?.aborted && minha === sequencia.current) setEstado({ fase: 'falha' });
    }
  }, [pacienteId]);

  // R4 (BAIXA 4): ao fechar, nada da abertura anterior (lista ou marcação) sobrevive para a próxima.
  const [abertoAntes, setAbertoAntes] = useState(aberto);
  if (abertoAntes !== aberto) {
    setAbertoAntes(aberto);
    if (!aberto) { setEstado({ fase: 'carregando' }); setMarcado(false); }
  }

  useEffect(() => {
    if (!aberto) return;
    const controle = new AbortController();
    const timer = window.setTimeout(() => {
      if (reabertura) {
        sequencia.current += 1;
        setMarcado(false);
        setEstado({ fase: 'pronto', atual: reabertura.atual });
      } else void carregar(controle.signal);
    }, 0);
    return () => { window.clearTimeout(timer); controle.abort(); };
  }, [aberto, reabertura, carregar]);

  const reaberta = estado.fase === 'pronto' && reabertura !== null && reabertura.atual === estado.atual;
  const comparacao: ComparacaoConferencias = reaberta && reabertura
    ? compararConferencias(reabertura.anterior, reabertura.atual)
    : { novidades: new Map(), anteriores: new Map(), removidas: [] };

  // NUX-B4: depois da recusa, o foco vai para a mensagem (o botão que tinha o foco fica desabilitado).
  useEffect(() => {
    if (reaberta) avisoMudou.current?.focus();
  }, [reaberta]);

  const item = (i: ItemConferencia, escolha: boolean) => {
    const n = comparacao.novidades.get(i.id);
    const antes = comparacao.anteriores.get(i.id);
    return (
      <li key={i.id} className={`break-words text-sm text-tinta ${n ? 'rounded-md border border-alerta-borda bg-alerta-suave px-2 py-1' : ''}`}>
        <span className="font-semibold">{nomeItemConferencia(i)}</span>
        {' — '}{linhaItemConferencia(i, escolha)}
        {n ? <> <Etiqueta variante="alerta">{n === 'nova' ? T.nova : T.alterada}</Etiqueta></> : null}
        {antes ? <span className="block text-texto-suave">{T.antes(linhaItemConferencia(antes, escolha))}</span> : null}
      </li>
    );
  };

  const corpo = () => {
    if (estado.fase === 'carregando') {
      return <div aria-busy="true" className="grid gap-2"><span className="sr-only">{T.carregando}</span><Esqueleto className="h-16" /></div>;
    }
    if (estado.fase === 'falha') {
      return (
        <div className="grid justify-items-start gap-2" role="alert">
          <p className="text-sm text-tinta">{T.falha}</p>
          <Botao type="button" tamanho="sm" variante="secundario" onClick={() => void carregar()}>{T.tentarDeNovo}</Botao>
        </div>
      );
    }
    const c = estado.atual;
    if (c.registrosNaoVisiveis) return <p role="alert" className="text-sm font-semibold text-tinta">{T.bloqueado}</p>;
    return (
      <div className="grid gap-3">
        {reaberta ? <p ref={avisoMudou} tabIndex={-1} role="alert" className="text-sm font-semibold text-tinta">{T.mudou}</p> : null}
        {reaberta && comparacao.removidas.length ? (
          <p className="text-sm text-tinta">{T.removidas(comparacao.removidas.map(nomeItemConferencia))}</p>
        ) : null}
        <section className="grid gap-1" aria-label={T.tituloClinicas}>
          <h3 className="text-sm font-semibold text-tinta">{T.tituloClinicas}</h3>
          {c.clinicas.length ? <ul className="grid gap-1">{c.clinicas.map((i) => item(i, false))}</ul> : <p className="text-sm text-tinta">{T.semClinicas(c.paraConferir > 0)}</p>}
        </section>
        {c.escolhas.length ? (
          <section className="grid gap-1" aria-label={T.tituloEscolhas}>
            <h3 className="text-sm font-semibold text-tinta">{T.tituloEscolhas}</h3>
            <ul className="grid gap-1">{c.escolhas.map((i) => item(i, true))}</ul>
          </section>
        ) : null}
        {c.paraConferir ? <p className="text-sm text-texto-suave">{T.paraConferir(c.paraConferir)}</p> : null}
        {c.exigeConferencia ? (
          <label htmlFor={idMarcacao} className="flex min-h-6 items-start gap-2 text-sm font-medium text-tinta">
            <input id={idMarcacao} type="checkbox" className="mt-0.5 h-5 w-5" checked={marcado} disabled={publicando}
              onChange={(e) => setMarcado(e.target.checked)} />
            {T.marcacao(c.clinicas.length)}
          </label>
        ) : null}
      </div>
    );
  };

  const pronto = estado.fase === 'pronto' ? estado.atual : null;
  const podePublicar = Boolean(pronto && !pronto.registrosNaoVisiveis && (!pronto.exigeConferencia || marcado));
  const mostrarPublicar = Boolean(pronto && !pronto.registrosNaoVisiveis);

  return (
    <Modal aberto={aberto} aoFechar={() => { if (!publicando) aoCancelar(); }} titulo={T.titulo} descricao={T.naoComparou}>
      <div className="grid gap-4">
        {corpo()}
        <div className="grid gap-2">
          {mostrarPublicar && !podePublicar ? <p id={idMotivo} className="text-sm text-texto-suave">{T.motivoBotao}</p> : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Botao type="button" variante="secundario" onClick={aoCancelar} disabled={publicando}>
              {T.cancelar}
            </Botao>
            {mostrarPublicar && pronto ? (
              <Botao type="button" variante="primario" carregando={publicando} disabled={!podePublicar || publicando}
                aria-describedby={!podePublicar ? idMotivo : undefined} onClick={() => aoPublicar(pronto)}>
                {T.publicar}
              </Botao>
            ) : null}
          </div>
        </div>
      </div>
    </Modal>
  );
}
