'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Botao } from '@/components/ui/botao';
import { Esqueleto } from '@/components/ui/feedback';
import { resumirRestricoesPlano, type ListaProntuario, type RestricaoProntuario } from '@/lib/restricoes-prontuario';
import { listarRestricoesProntuario } from '@/lib/restricoes-prontuario-api';
import {
  TEXTOS_RESTRICOES_PLANO as TP,
  TEXTOS_RESTRICOES_PRONTUARIO as T,
  rotuloEstadoRestricao,
  rotuloGravidade,
  rotuloTipoRestricao
} from '@/lib/textos-restricoes-prontuario';

type Estado = { fase: 'carregando' } | { fase: 'falha' } | { fase: 'pronto'; lista: ListaProntuario };

const naoSabe = (i: RestricaoProntuario) => i.conteudo.classificacaoPeloPaciente === 'nao_sabe';

/** Mesma linha da aba "Restrições", sem observação e sem ações; a situação vai em texto (NUX-A5). */
function linha(i: RestricaoProntuario): string {
  const tipo = naoSabe(i) ? T.tipoNaoInformado : rotuloTipoRestricao(i.conteudo.natureza, i.conteudo.subtipoClinico);
  const gravidade = i.conteudo.natureza === 'clinica' && !naoSabe(i) ? ` · Gravidade: ${rotuloGravidade(i.conteudo.gravidade)}` : '';
  return `${tipo}${gravidade} · ${rotuloEstadoRestricao(i.estado, i.confirmacao)}`;
}

/**
 * FOOD06 P4-1 (NUX-C6): restrições só de leitura no topo da aba "Plano alimentar". Usa a mesma leitura da aba "Restrições"
 * (BFF `no-store`; quem decide escopo, carteira e concessão é o backend) e relê a cada montagem (NUX-A7). Não marca alimentos,
 * não alerta, não bloqueia e não diz que o plano é compatível. O aviso fixo aparece em todos os estados (NUX-A1, NUX-A8).
 * Fora da folha de impressão e com `nao-imprimir` (NUX-A9). Nada é guardado no navegador.
 */
export function RestricoesNoPlano({ pacienteId, aoAbrirRestricoes, focarAoAbrir = false }: {
  pacienteId: string;
  /** `paraConferir`: abre a aba já no grupo do que espera conferência. */
  aoAbrirRestricoes: (paraConferir: boolean) => void;
  /** Na volta da aba "Restrições", o foco continua de onde a pessoa saiu. */
  focarAoAbrir?: boolean;
}) {
  const [estado, setEstado] = useState<Estado>({ fase: 'carregando' });
  const [todas, setTodas] = useState(false);
  const idTitulo = useId();
  const idLista = useId();
  const titulo = useRef<HTMLHeadingElement>(null);
  const sequencia = useRef(0);

  const carregar = useCallback(async (signal?: AbortSignal) => {
    const minha = ++sequencia.current;
    setEstado({ fase: 'carregando' });
    try {
      const lista = await listarRestricoesProntuario(pacienteId, false, signal);
      if (!signal?.aborted && minha === sequencia.current) setEstado({ fase: 'pronto', lista });
    } catch {
      if (!signal?.aborted && minha === sequencia.current) setEstado({ fase: 'falha' });
    }
  }, [pacienteId]);

  useEffect(() => {
    const controle = new AbortController();
    const timer = window.setTimeout(() => void carregar(controle.signal), 0);
    return () => { window.clearTimeout(timer); controle.abort(); };
  }, [carregar]);

  useEffect(() => { if (focarAoAbrir) titulo.current?.focus(); }, [focarAoAbrir]);

  const abrir = (
    // Troca de aba do prontuário (como as abas, que são botões): passa pelo diálogo de saída quando o plano não foi salvo.
    <button type="button" className="min-h-6 font-medium text-primaria-forte underline underline-offset-2" onClick={() => aoAbrirRestricoes(false)}>
      {TP.abrir}
    </button>
  );

  const corpo = () => {
    // NUX-B4: carregando nunca mostra texto de ausência nem de "nenhuma".
    if (estado.fase === 'carregando') return <div aria-busy="true" className="grid gap-2"><span className="sr-only">{TP.carregando}</span><Esqueleto className="h-10" /></div>;
    if (estado.fase === 'falha') {
      return (
        <div className="grid justify-items-start gap-2">
          <p className="text-sm text-tinta">{TP.falha}</p>
          <Botao type="button" tamanho="sm" variante="secundario" onClick={() => void carregar()}>{T.tentarNovamente}</Botao>
        </div>
      );
    }
    const r = resumirRestricoesPlano(estado.lista, todas ? Infinity : undefined);
    const autoria = r.escopo === 'autoria';
    return (
      <div className="grid gap-2">
        {autoria ? <p className="text-sm text-texto-suave">{T.avisoAutoria}</p> : null}
        {r.vazio ? (
          <p className="text-sm text-tinta">{autoria ? TP.vazioAutoria : T.vazioCompleto}</p>
        ) : (
          <>
            {/* NUX-B3: a contagem do que espera conferência vem antes da lista. */}
            {r.paraConferir ? (
              <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm font-semibold text-tinta">
                {TP.paraConferir(r.paraConferir)}
                <button type="button" className="min-h-6 font-medium text-primaria-forte underline underline-offset-2" onClick={() => aoAbrirRestricoes(true)}>
                  {TP.irParaConferir}
                </button>
              </p>
            ) : null}
            {r.linhas.length ? (
              <ul id={idLista} className="grid gap-1">
                {r.linhas.map((i) => (
                  <li key={i.id} className="break-words text-sm text-tinta">
                    <span className="font-semibold">{i.conteudo.alvoDeclarado ?? T.semNomeCatalogo}</span>
                    {' — '}{linha(i)}
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-tinta">{TP.semAtivas}</p>}
            {r.restantes ? <p className="text-sm text-tinta">{TP.mais(r.restantes)}</p> : null}
            {r.restantes || todas ? (
              <div>
                <Botao type="button" tamanho="sm" variante="secundario" aria-expanded={todas} aria-controls={idLista} onClick={() => setTodas((atual) => !atual)}>
                  {todas ? TP.mostrarMenos : TP.mostrarTodas}
                </Botao>
              </div>
            ) : null}
          </>
        )}
      </div>
    );
  };

  return (
    <section aria-labelledby={idTitulo} className="nao-imprimir grid gap-3 rounded-md border border-linha bg-white p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={idTitulo} ref={titulo} tabIndex={-1} className="text-base font-semibold text-tinta">{TP.titulo}</h2>
        <p className="text-sm">{abrir}</p>
      </div>
      <p role="note" className="rounded-md border border-linha bg-superficie-hover px-3 py-2 text-sm text-tinta">{T.avisoSemAlerta}</p>
      {corpo()}
    </section>
  );
}
