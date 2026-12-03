'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Botao } from '@/components/ui/botao';
import { AreaTexto, Rotulo } from '@/components/ui/campo';
import { Esqueleto } from '@/components/ui/feedback';
import { Modal } from '@/components/ui/modal';
import type { RestricaoProntuario } from '@/lib/restricoes-prontuario';
import {
  ErroRestricoesProntuario,
  decidirSolicitacaoProntuario,
  iniciarAnaliseSolicitacaoProntuario,
  listarSolicitacoesProntuario,
  type FalhaProntuario
} from '@/lib/restricoes-prontuario-api';
import {
  LIMITE_LISTA_SOLICITACOES,
  estadoFinalDasRespostas,
  ordenarSolicitacoes,
  situacaoAlteracaoSolicitacao,
  type RespostaItem,
  type SolicitacaoProntuario
} from '@/lib/restricoes-solicitacoes';
import { formatarDataProntuario, rotuloEstadoRestricao } from '@/lib/textos-restricoes-prontuario';
import {
  TEXTOS_SOLICITACOES as T,
  rotuloEstadoSolicitacao,
  rotuloTipoSolicitacao,
  textoResultadoParaPaciente
} from '@/lib/textos-solicitacoes-restricoes';
import { mensagemFalhaProntuario } from './formulario-registro-restricao';

type Estado = { fase: 'carregando' } | { fase: 'falha'; tipo: FalhaProntuario } | { fase: 'pronto'; itens: SolicitacaoProntuario[] };
/** Rascunho da resposta: só em memória, por solicitação; some ao sair da aba ou quando o pedido é respondido. */
interface Rascunho { respostas: Record<string, RespostaItem | undefined>; explicacao: string; interna: string }
const rascunhoVazio = (s: SolicitacaoProntuario): Rascunho => ({
  respostas: Object.fromEntries(s.itens.map((i) => [i.item, undefined])), explicacao: '', interna: ''
});

/**
 * Seção "Solicitações do paciente" da aba "Restrições" (FOOD06 P3-5). Só para o profissional que confere (escopo
 * completo); o backend decide papel, concessão e carteira. O pedido nunca altera a restrição: a tela orienta a alterar
 * na lista e depois registrar a resposta. O estado final decorre do que foi feito com cada item; a resposta ao paciente
 * e a anotação da equipe ficam em campos separados, com prévia do que aparece no portal (NUX-03, NUX-04).
 */
export function SolicitacoesRestricoes({ pacienteId, restricoes, descricao, podeResponder, irParaRestricao }: {
  pacienteId: string;
  restricoes: RestricaoProntuario[];
  descricao: (r: RestricaoProntuario) => string;
  podeResponder: boolean;
  irParaRestricao: (restricaoId: string) => void;
}) {
  const [estado, setEstado] = useState<Estado>({ fase: 'carregando' });
  const [aviso, setAviso] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [respondendo, setRespondendo] = useState<string | null>(null);
  const [erroDialogo, setErroDialogo] = useState('');
  const [rascunhos, setRascunhos] = useState<Record<string, Rascunho>>({});
  const titulo = useRef<HTMLHeadingElement>(null);
  const sequencia = useRef(0);

  const carregar = useCallback(async (signal?: AbortSignal, inicial = false): Promise<SolicitacaoProntuario[] | null> => {
    const minha = ++sequencia.current;
    if (!inicial) setEstado({ fase: 'carregando' });
    try {
      const lista = await listarSolicitacoesProntuario(pacienteId, signal);
      if (signal?.aborted) return null;
      if (minha === sequencia.current) setEstado({ fase: 'pronto', itens: lista.itens });
      return lista.itens;
    } catch (falha) {
      if (signal?.aborted) return null;
      if (minha === sequencia.current) setEstado({ fase: 'falha', tipo: falha instanceof ErroRestricoesProntuario ? falha.tipo : 'leitura' });
      return null;
    }
  }, [pacienteId]);

  useEffect(() => {
    const controle = new AbortController();
    const timer = window.setTimeout(() => void carregar(controle.signal, true), 0);
    return () => { window.clearTimeout(timer); controle.abort(); };
  }, [carregar]);

  const tipoFalha = (falha: unknown): FalhaProntuario => (falha instanceof ErroRestricoesProntuario ? falha.tipo : 'incerto');

  async function iniciarAnalise(s: SolicitacaoProntuario) {
    setEnviando(true);
    try {
      await iniciarAnaliseSolicitacaoProntuario(pacienteId, s.id, s.revisao);
      await carregar();
      setAviso(T.analiseIniciada);
    } catch (falha) {
      const tipo = tipoFalha(falha);
      await carregar();
      setAviso(tipo === 'mudou' ? T.mudouAnalise : tipo === 'incerto' ? T.incertoAnalise : mensagemFalhaProntuario(tipo));
    } finally {
      setEnviando(false);
      titulo.current?.focus();
    }
  }

  const solicitacaoAtual = estado.fase === 'pronto' && respondendo ? estado.itens.find((s) => s.id === respondendo) ?? null : null;
  const rascunho = solicitacaoAtual ? rascunhos[solicitacaoAtual.id] ?? rascunhoVazio(solicitacaoAtual) : null;
  const atualizarRascunho = (id: string, r: Rascunho) => setRascunhos((x) => ({ ...x, [id]: r }));
  const descartarRascunho = (id: string) => setRascunhos((x) => Object.fromEntries(Object.entries(x).filter(([chave]) => chave !== id)));

  function fecharDialogo() {
    setRespondendo(null);
    setErroDialogo('');
    titulo.current?.focus();
  }

  async function decidir(s: SolicitacaoProntuario, r: Rascunho): Promise<void> {
    const alterados: Array<{ item: string; restricaoId: string; revisaoResultante: number }> = [];
    const inalterados: string[] = [];
    const situacao = situacaoAlteracaoSolicitacao(s, restricoes);
    for (const i of s.itens) {
      if (r.respostas[i.item] === 'alterado') {
        if (situacao.tipo !== 'possivel') return;
        alterados.push({ item: i.item, restricaoId: situacao.restricao.id, revisaoResultante: situacao.restricao.revisao });
      } else inalterados.push(i.item);
    }
    setEnviando(true);
    setErroDialogo('');
    try {
      await decidirSolicitacaoProntuario(pacienteId, s.id, {
        revisao: s.revisao, explicacaoPaciente: r.explicacao, justificativaInterna: r.interna, alterados, inalterados
      });
      descartarRascunho(s.id);
      setRespondendo(null);
      await carregar();
      setAviso(T.respostaRegistrada);
      titulo.current?.focus();
    } catch (falha) {
      // 409 ou incerto: recarrega. A revisão protege contra resposta dupla; se o pedido ainda espera resposta, o diálogo
      // continua aberto com o texto digitado (NUX-05). Se já foi respondido ou cancelado, fecha e anuncia.
      const tipo = tipoFalha(falha);
      const itens = await carregar();
      const atual = itens?.find((x) => x.id === s.id);
      if (atual?.estado === 'em_analise') {
        setErroDialogo(tipo === 'mudou' ? T.mudouDecisao : tipo === 'incerto' ? T.incertoAberto : mensagemFalhaProntuario(tipo));
        return;
      }
      setRespondendo(null);
      if (atual && atual.decisao) descartarRascunho(s.id);
      setAviso(atual?.decisao ? T.incertoDecidido : tipo === 'mudou' ? T.mudouAnalise : mensagemFalhaProntuario(tipo));
      titulo.current?.focus();
    } finally {
      setEnviando(false);
    }
  }

  const sobre = (s: SolicitacaoProntuario) => {
    if (s.restricaoId === null) return T.inclusaoSemRestricao;
    const r = restricoes.find((x) => x.id.toLowerCase() === s.restricaoId);
    return r ? T.sobreRestricao(descricao(r)) : T.restricaoNaoEncontrada;
  };
  const nomeDoPedido = (s: SolicitacaoProntuario) => `${rotuloTipoSolicitacao(s.tipo)} de ${formatarDataProntuario(s.criadoEm)}`;

  const cartao = (s: SolicitacaoProntuario) => {
    const restricaoNaLista = s.restricaoId !== null && restricoes.some((x) => x.id.toLowerCase() === s.restricaoId);
    return (
      <li key={s.id} className="grid gap-2 rounded-md border border-linha bg-white p-3" data-solicitacao={s.estado}>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-tinta">{rotuloTipoSolicitacao(s.tipo)} · {rotuloEstadoSolicitacao(s.estado)}</p>
          <p className="break-words text-sm text-tinta">{sobre(s)}</p>
          <p className="text-xs text-texto-suave">
            {T.recebidoEm(formatarDataProntuario(s.criadoEm))}
            {s.decisao ? ` · ${T.respondidoEm(formatarDataProntuario(s.decisao.decididoEm))}` : ''}
          </p>
        </div>
        <div className="grid gap-1">
          <p className="text-xs font-medium text-texto-suave">{T.textoDoPaciente}</p>
          {s.itens.map((i) => (
            <p key={i.item} className="whitespace-pre-wrap break-words rounded-md bg-superficie-hover px-3 py-2 text-sm text-tinta">{i.texto}</p>
          ))}
        </div>
        {s.decisao ? (
          <div className="grid gap-1 text-sm text-tinta">
            <p><span className="font-medium">{T.respostaEnviada}:</span> <span className="whitespace-pre-wrap break-words">{s.decisao.explicacaoPaciente}</span></p>
            {s.decisao.justificativaInterna ? (
              <p><span className="font-medium">{T.anotacaoEquipe}:</span> <span className="whitespace-pre-wrap break-words">{s.decisao.justificativaInterna}</span></p>
            ) : null}
          </div>
        ) : null}
        {podeResponder && s.estado === 'criada' ? (
          <div className="grid gap-1">
            <p className="text-xs text-texto-suave">{T.ajudaIniciarAnalise}</p>
            <div>
              <Botao type="button" tamanho="sm" variante="secundario" disabled={enviando} aria-label={`${T.botaoIniciarAnalise}: ${nomeDoPedido(s)}`}
                onClick={() => void iniciarAnalise(s)}>
                {T.botaoIniciarAnalise}
              </Botao>
            </div>
          </div>
        ) : null}
        {podeResponder && s.estado === 'em_analise' ? (
          <div className="grid gap-2">
            <p className="text-sm text-tinta">{T.orientacaoEmAnalise}</p>
            <div className="flex flex-wrap gap-2">
              {restricaoNaLista ? (
                <Botao type="button" tamanho="sm" variante="secundario" aria-label={`${T.botaoIrParaRestricao}: ${nomeDoPedido(s)}`}
                  onClick={() => irParaRestricao(s.restricaoId as string)}>
                  {T.botaoIrParaRestricao}
                </Botao>
              ) : null}
              <Botao type="button" tamanho="sm" variante="primario" disabled={enviando} aria-label={`${T.botaoResponder}: ${nomeDoPedido(s)}`}
                onClick={() => { setErroDialogo(''); setRespondendo(s.id); }}>
                {T.botaoResponder}
              </Botao>
            </div>
          </div>
        ) : null}
      </li>
    );
  };

  const corpo = () => {
    if (estado.fase === 'carregando') return <div aria-busy="true" className="grid gap-2"><Esqueleto className="h-16" /></div>;
    if (estado.fase === 'falha') {
      return (
        <div className="grid gap-2">
          <p className="text-sm text-tinta">{estado.tipo === 'semAcesso' ? T.semPermissao : estado.tipo === 'leitura' ? T.carregarFalhou : mensagemFalhaProntuario(estado.tipo)}</p>
          {estado.tipo === 'leitura' ? <div><Botao type="button" variante="secundario" onClick={() => void carregar()}>{T.recarregar}</Botao></div> : null}
        </div>
      );
    }
    if (estado.itens.length === 0) return <p className="text-sm text-tinta">{T.vazio}</p>;
    const { abertas, encerradas } = ordenarSolicitacoes(estado.itens);
    return (
      <div className="grid gap-3">
        {estado.itens.length >= LIMITE_LISTA_SOLICITACOES ? <p className="text-sm text-texto-suave">{T.limite}</p> : null}
        <section aria-labelledby="solicitacoes-abertas" className="grid gap-2">
          <h4 id="solicitacoes-abertas" className="text-sm font-semibold text-tinta">{T.tituloAbertas} ({abertas.length})</h4>
          {abertas.length ? <ul className="grid gap-2">{abertas.map(cartao)}</ul> : <p className="text-sm text-texto-suave">{T.semAbertas}</p>}
        </section>
        {encerradas.length ? (
          <details className="rounded-md border border-linha bg-white p-3">
            <summary className="cursor-pointer text-sm font-semibold text-tinta">{T.tituloEncerradas} ({encerradas.length})</summary>
            <ul className="mt-2 grid gap-2">{encerradas.map(cartao)}</ul>
          </details>
        ) : null}
      </div>
    );
  };

  return (
    <section aria-labelledby="solicitacoes-paciente" className="grid gap-3 rounded-md border border-linha p-3">
      <div>
        <h3 id="solicitacoes-paciente" ref={titulo} tabIndex={-1} className="text-sm font-semibold text-tinta">{T.titulo}</h3>
        <p className="mt-1 text-sm text-texto-suave">{T.apresentacao}</p>
        {!podeResponder ? <p className="mt-1 text-sm text-tinta">{T.somenteLeitura}</p> : null}
      </div>
      <div role="status" aria-live="polite" className={aviso ? 'rounded-md border border-linha px-3 py-2 text-sm text-tinta' : 'sr-only'}>{aviso}</div>
      {corpo()}
      {solicitacaoAtual && rascunho ? (
        <DialogoResposta key={solicitacaoAtual.id} solicitacao={solicitacaoAtual} rascunho={rascunho} sobre={sobre(solicitacaoAtual)}
          descricaoAtual={(r) => T.situacaoAtual(descricao(r), rotuloEstadoRestricao(r.estado, r.confirmacao))}
          aoIrParaRestricao={solicitacaoAtual.restricaoId && restricoes.some((x) => x.id.toLowerCase() === solicitacaoAtual.restricaoId)
            ? () => { const id = solicitacaoAtual.restricaoId as string; setRespondendo(null); setErroDialogo('');
              // O modal devolve o foco ao gatilho quando fecha; o foco no item vem depois disso.
              window.setTimeout(() => irParaRestricao(id), 0); } : undefined}
          situacao={situacaoAlteracaoSolicitacao(solicitacaoAtual, restricoes)} erro={erroDialogo} enviando={enviando}
          aoMudar={(r) => atualizarRascunho(solicitacaoAtual.id, r)} aoRegistrar={(r) => void decidir(solicitacaoAtual, r)}
          aoFechar={fecharDialogo} />
      ) : null}
    </section>
  );
}

function DialogoResposta({ solicitacao, rascunho, sobre, descricaoAtual, aoIrParaRestricao, situacao, erro, enviando, aoMudar, aoRegistrar, aoFechar }: {
  solicitacao: SolicitacaoProntuario;
  descricaoAtual: (r: RestricaoProntuario) => string;
  /** UX B (NUX-02): sai do diálogo para alterar a restrição; o rascunho fica guardado em memória. */
  aoIrParaRestricao?: () => void;
  rascunho: Rascunho;
  sobre: string;
  situacao: ReturnType<typeof situacaoAlteracaoSolicitacao>;
  erro: string;
  enviando: boolean;
  aoMudar: (r: Rascunho) => void;
  aoRegistrar: (r: Rascunho) => void;
  aoFechar: () => void;
}) {
  const base = useId();
  const ids = { explicacao: `${base}-explicacao`, ajudaExplicacao: `${base}-ajuda-explicacao`, interna: `${base}-interna`, ajudaInterna: `${base}-ajuda-interna`,
    previa: `${base}-previa`, motivo: `${base}-motivo` };
  const [erros, setErros] = useState<{ itens: boolean; explicacao: boolean }>({ itens: false, explicacao: false });
  const primeiroItem = useRef<HTMLFieldSetElement>(null);
  const campoExplicacao = useRef<HTMLTextAreaElement>(null);
  const motivoIndisponivel = situacao.tipo === 'possivel' ? null
    : situacao.tipo === 'sem_alteracao_depois' ? T.alterarAntes
      : situacao.tipo === 'restricao_ausente' ? T.restricaoAusente : T.inclusaoIndisponivel;
  const estadoFinal = estadoFinalDasRespostas(rascunho.respostas);
  const total = solicitacao.itens.length;

  function registrar() {
    const faltaItem = estadoFinal === null;
    const faltaTexto = rascunho.explicacao.trim() === '';
    setErros({ itens: faltaItem, explicacao: faltaTexto });
    if (faltaItem) { primeiroItem.current?.querySelector<HTMLInputElement>('input:not(:disabled)')?.focus(); return; }
    if (faltaTexto) { campoExplicacao.current?.focus(); return; }
    aoRegistrar(rascunho);
  }

  return (
    <Modal aberto aoFechar={() => { if (!enviando) aoFechar(); }} titulo={T.tituloResponder}>
      <form className="grid gap-3" noValidate onSubmit={(e) => { e.preventDefault(); registrar(); }}>
        <p className="text-sm text-tinta">{rotuloTipoSolicitacao(solicitacao.tipo)} · {sobre}</p>
        {situacao.tipo === 'possivel' ? (
          <div className="grid gap-1 rounded-md border border-linha px-3 py-2" data-situacao-atual>
            <p className="text-sm font-medium text-tinta">{descricaoAtual(situacao.restricao)}</p>
            <p className="text-xs text-texto-suave">{T.confiraSituacao}</p>
          </div>
        ) : null}
        {aoIrParaRestricao ? (
          <div><Botao type="button" tamanho="sm" variante="secundario" disabled={enviando} onClick={aoIrParaRestricao}>{T.botaoIrParaRestricao}</Botao></div>
        ) : null}
        {erro ? <p role="alert" className="rounded-md border border-linha px-3 py-2 text-sm text-tinta">{erro}</p> : null}
        {solicitacao.itens.map((i, n) => {
          const nome = `${base}-item-${n}`;
          const idErro = `${nome}-erro`;
          return (
            <fieldset key={i.item} ref={n === 0 ? primeiroItem : undefined} className="grid gap-2"
              aria-describedby={erros.itens && !rascunho.respostas[i.item] ? idErro : undefined}>
              <legend className="text-sm font-medium text-tinta">{T.rotuloItem(n + 1, total)}</legend>
              <p className="whitespace-pre-wrap break-words rounded-md bg-superficie-hover px-3 py-2 text-sm text-tinta">{i.texto}</p>
              <div className="grid gap-0.5">
                <label className={`flex min-h-6 items-start gap-2 text-sm ${motivoIndisponivel ? 'text-texto-suave' : 'text-tinta'}`}>
                  <input type="radio" name={nome} value="alterado" checked={rascunho.respostas[i.item] === 'alterado'} disabled={Boolean(motivoIndisponivel)}
                    aria-describedby={motivoIndisponivel ? `${ids.motivo}-${n}` : undefined} className="mt-0.5 h-4 w-4"
                    onChange={() => { aoMudar({ ...rascunho, respostas: { ...rascunho.respostas, [i.item]: 'alterado' } }); setErros((x) => ({ ...x, itens: false })); }} />
                  <span>{T.opcaoAlterei}</span>
                </label>
                {motivoIndisponivel ? <p id={`${ids.motivo}-${n}`} className="ml-6 text-xs text-texto-suave">{motivoIndisponivel}</p> : null}
              </div>
              <label className="flex min-h-6 items-start gap-2 text-sm text-tinta">
                <input type="radio" name={nome} value="inalterado" checked={rascunho.respostas[i.item] === 'inalterado'} className="mt-0.5 h-4 w-4"
                  onChange={() => { aoMudar({ ...rascunho, respostas: { ...rascunho.respostas, [i.item]: 'inalterado' } }); setErros((x) => ({ ...x, itens: false })); }} />
                <span>{T.opcaoNaoAlterei}</span>
              </label>
              {erros.itens && !rascunho.respostas[i.item] ? <p id={idErro} className="text-xs text-tinta">{T.erroItem}</p> : null}
            </fieldset>
          );
        })}
        <div className="grid gap-1">
          <Rotulo htmlFor={ids.explicacao}>{T.rotuloExplicacao}</Rotulo>
          <AreaTexto ref={campoExplicacao} id={ids.explicacao} value={rascunho.explicacao} maxLength={4000} rows={4}
            aria-describedby={ids.ajudaExplicacao} aria-invalid={erros.explicacao || undefined}
            onChange={(e) => { aoMudar({ ...rascunho, explicacao: e.target.value }); if (e.target.value.trim()) setErros((x) => ({ ...x, explicacao: false })); }} />
          <p id={ids.ajudaExplicacao} className="text-xs text-texto-suave">{erros.explicacao ? `${T.erroExplicacao} ` : ''}{T.ajudaExplicacao}</p>
        </div>
        <div className="grid gap-1">
          <Rotulo htmlFor={ids.interna}>{T.rotuloInterna}</Rotulo>
          <AreaTexto id={ids.interna} value={rascunho.interna} maxLength={4000} rows={3} aria-describedby={ids.ajudaInterna}
            onChange={(e) => aoMudar({ ...rascunho, interna: e.target.value })} />
          <p id={ids.ajudaInterna} className="text-xs text-texto-suave">{T.somenteEquipeAjuda}</p>
        </div>
        <section id={ids.previa} aria-label={T.tituloPrevia} className="grid gap-1 rounded-md border border-dashed border-linha p-3" data-previa-portal>
          <p className="text-xs font-medium text-texto-suave">{T.tituloPrevia}</p>
          <p className="text-sm font-semibold text-tinta">{estadoFinal ? textoResultadoParaPaciente(estadoFinal) : T.previaSemResultado}</p>
          <p className="text-sm text-tinta">
            <span className="font-medium">{T.previaRespostaEquipe}:</span>{' '}
            <span className="whitespace-pre-wrap break-words">{rascunho.explicacao.trim() ? rascunho.explicacao : T.previaSemTexto}</span>
          </p>
        </section>
        <p className="text-xs text-texto-suave">{T.coerenciaResposta}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Botao type="button" variante="secundario" disabled={enviando} onClick={aoFechar}>{T.voltar}</Botao>
          <Botao type="submit" variante="primario" disabled={enviando}>{enviando ? 'Registrando' : T.botaoRegistrar}</Botao>
        </div>
      </form>
    </Modal>
  );
}
