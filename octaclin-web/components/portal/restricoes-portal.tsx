'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Botao, classesBotao } from '@/components/ui/botao';
import { Cartao, CartaoCabecalho, CartaoConteudo, CartaoTitulo } from '@/components/ui/cartao';
import { Esqueleto, EstadoFalha, EstadoVazio } from '@/components/ui/feedback';
import {
  ErroRestricoesPortal,
  listarPedidosRestricoesPortal,
  listarPessoasRestricoesPortal,
  obterResumoRestricoesPortal,
  restricoesDisponiveisNoPortal,
  type FalhaRestricoesPortal
} from '@/lib/restricoes-portal-api';
import type { ItemResumoPortal, PedidosPortalTela, PessoaSeletorPortal, ResumoPortalTela } from '@/lib/restricoes-portal';
import { EntrarNovamente } from '@/components/portal/entrar-novamente';
import { BotaoCancelarPedido, FormularioInformarRestricao, FormularioPedido } from '@/components/portal/restricoes-portal-escrita';
import {
  ERROS_RESTRICOES,
  TEXTOS_PORTAL_RESTRICOES as T,
  textoPedidoPortal,
  textoSeloPortal,
  tituloGrupoPortal,
  type ContextoPessoaPortal,
  type GrupoRestricaoPortal
} from '@/lib/textos-restricoes';

const GRUPOS: GrupoRestricaoPortal[] = ['alergias', 'intolerancias', 'outras', 'escolhas'];
const ORDEM_SELO: Record<string, number> = {
  'restricoes.portal.registrada': 0,
  'restricoes.portal.anotada_pela_equipe': 1,
  'restricoes.portal.informada_por_voce': 2
};

function dataCurta(iso: string) {
  const data = new Date(iso);
  return Number.isNaN(data.getTime()) ? '' : new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' }).format(data);
}

function mensagemFalha(tipo: FalhaRestricoesPortal, contexto: 'resumo' | 'geral') {
  if (tipo === 'sessao') return ERROS_RESTRICOES.sessao;
  if (tipo === 'semAcesso') return `${ERROS_RESTRICOES.semAcesso} ${T.semAcessoCaminho}`;
  // No resumo, o 409 do backend é o teto de 200 registros.
  if (tipo === 'mudou') return contexto === 'resumo' ? T.excesso : ERROS_RESTRICOES.mudou;
  return ERROS_RESTRICOES.leitura;
}

// Tetos do backend (P2d-3b): 50 declarações e 50 pedidos abertos por paciente. A tela avisa antes de enviar.
const LIMITE_ABERTOS = 50;
const declaracoesAbertas = (resumo: ResumoPortalTela) => resumo.itens.filter((i) => i.chaveSelo === 'restricoes.portal.informada_por_voce').length;
const pedidosAbertos = (pedidos: PedidosPortalTela | null) =>
  (pedidos?.itens ?? []).filter((p) => p.chaveTexto === 'restricoes.solicitacao.enviada' || p.chaveTexto === 'restricoes.solicitacao.analisando').length;

const tipoDe = (falha: unknown): FalhaRestricoesPortal => (falha instanceof ErroRestricoesPortal ? falha.tipo : 'leitura');

type EstadoInicial =
  | { fase: 'carregando' }
  | { fase: 'indisponivel' }
  | { fase: 'falha'; tipo: FalhaRestricoesPortal }
  | { fase: 'pronto'; pessoas: PessoaSeletorPortal[]; noLimite: boolean };

/** Área "Restrições alimentares" do portal: própria conta ou representante de várias pessoas (leitura P3-1, escrita P3-2). */
export function RestricoesPortal() {
  const [inicial, setInicial] = useState<EstadoInicial>({ fase: 'carregando' });
  const [selecionado, setSelecionado] = useState<string | null>(null);

  const carregar = useCallback(async (signal: AbortSignal) => {
    setInicial({ fase: 'carregando' });
    try {
      if (!(await restricoesDisponiveisNoPortal(signal))) return setInicial({ fase: 'indisponivel' });
      const seletor = await listarPessoasRestricoesPortal(signal);
      if (signal.aborted) return;
      setInicial({ fase: 'pronto', pessoas: seletor.itens, noLimite: seletor.noLimite });
      setSelecionado(seletor.itens.length === 1 ? seletor.itens[0].pacienteId : null);
    } catch (falha) {
      if (signal.aborted) return;
      const tipo = tipoDe(falha);
      setInicial(tipo === 'indisponivel' ? { fase: 'indisponivel' } : { fase: 'falha', tipo });
    }
  }, []);

  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    const controle = new AbortController();
    const timer = window.setTimeout(() => void carregar(controle.signal), 0);
    return () => { window.clearTimeout(timer); controle.abort(); };
  }, [carregar, tentativa]);

  if (inicial.fase === 'carregando') {
    return <div role="status" aria-live="polite" className="grid gap-3 p-4"><span className="sr-only">Carregando restrições alimentares</span><Esqueleto className="h-6 w-1/2" /><Esqueleto className="h-24" /></div>;
  }
  if (inicial.fase === 'indisponivel') return <EstadoVazio titulo={T.titulo} descricao={T.indisponivel} />;
  if (inicial.fase === 'falha') {
    return (
      <div className="grid gap-3">
        <EstadoFalha titulo={T.titulo} descricao={mensagemFalha(inicial.tipo, 'geral')} aoTentarNovamente={inicial.tipo === 'leitura' ? () => setTentativa((n) => n + 1) : undefined} />
        {inicial.tipo === 'sessao' ? <EntrarNovamente className="justify-items-center" /> : null}
      </div>
    );
  }
  if (inicial.pessoas.length === 0) return <EstadoFalha titulo={T.titulo} descricao={mensagemFalha('semAcesso', 'geral')} />;

  const pessoa = inicial.pessoas.find((p) => p.pacienteId === selecionado) ?? null;
  return (
    <div className="grid gap-4">
      {inicial.pessoas.length > 1 ? (
        <SeletorPessoa pessoas={inicial.pessoas} noLimite={inicial.noLimite} selecionado={selecionado} aoSelecionar={setSelecionado} />
      ) : null}
      {/* PUX-11: trocar a pessoa não move o foco (as setas continuam no grupo); a troca é anunciada. */}
      {inicial.pessoas.length > 1 ? (
        <p role="status" aria-live="polite" className="sr-only">{pessoa ? T.trocaPessoa({ representante: pessoa.via === 'representante', nome: pessoa.nome }) : ''}</p>
      ) : null}
      {pessoa ? <ResumoPessoa key={pessoa.pacienteId} pessoa={pessoa} /> : null}
    </div>
  );
}

function SeletorPessoa({ pessoas, noLimite, selecionado, aoSelecionar }: { pessoas: PessoaSeletorPortal[]; noLimite: boolean; selecionado: string | null; aoSelecionar: (id: string) => void }) {
  return (
    <Cartao>
      <CartaoConteudo className="pt-4">
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-base font-semibold text-tinta">{T.seletorPergunta}</legend>
          {pessoas.map((p) => (
            <label key={p.pacienteId} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-linha px-3 py-2 focus-within:ring-2 focus-within:ring-primaria">
              <input type="radio" name="pessoa-restricoes" value={p.pacienteId} checked={selecionado === p.pacienteId} onChange={() => aoSelecionar(p.pacienteId)} className="h-5 w-5" />
              <span className="grid">
                <span className="font-medium text-tinta">{p.nome}</span>
                <span className="text-sm text-texto-suave">{p.via === 'propria' ? T.seletorVoce : T.seletorResponsavel}</span>
              </span>
            </label>
          ))}
          {noLimite ? <p className="text-sm text-texto-suave">{T.seletorNoLimite}</p> : null}
        </fieldset>
      </CartaoConteudo>
    </Cartao>
  );
}

type EstadoResumo =
  | { fase: 'carregando' }
  | { fase: 'falha'; tipo: FalhaRestricoesPortal }
  | { fase: 'pronto'; resumo: ResumoPortalTela; pedidos: PedidosPortalTela | null; falhaPedidos: FalhaRestricoesPortal | null };

function ResumoPessoa({ pessoa }: { pessoa: PessoaSeletorPortal }) {
  const ctx: ContextoPessoaPortal = useMemo(() => ({ representante: pessoa.via === 'representante', nome: pessoa.nome }), [pessoa]);
  const [estado, setEstado] = useState<EstadoResumo>({ fase: 'carregando' });
  const [tentativa, setTentativa] = useState(0);
  const [aviso, setAviso] = useState<string | null>(null);
  const caixaAviso = useRef<HTMLParagraphElement>(null);

  // Depois de enviar ou cancelar: recarrega a lista e leva o foco à confirmação (o formulário deixa de existir).
  const aoAlterar = useCallback((mensagem: string) => {
    setAviso(mensagem);
    setTentativa((n) => n + 1);
  }, []);
  useEffect(() => { if (aviso) caixaAviso.current?.focus(); }, [aviso]);

  useEffect(() => {
    const controle = new AbortController();
    const timer = window.setTimeout(async () => {
      setEstado({ fase: 'carregando' });
      try {
        const resumo = await obterResumoRestricoesPortal(pessoa.pacienteId, controle.signal);
        let pedidos: PedidosPortalTela | null = null;
        let falhaPedidos: FalhaRestricoesPortal | null = null;
        try {
          pedidos = await listarPedidosRestricoesPortal(pessoa.pacienteId, controle.signal);
        } catch (falha) {
          if (controle.signal.aborted) return;
          falhaPedidos = tipoDe(falha);
        }
        if (controle.signal.aborted) return;
        setEstado({ fase: 'pronto', resumo, pedidos, falhaPedidos });
      } catch (falha) {
        if (!controle.signal.aborted) setEstado({ fase: 'falha', tipo: tipoDe(falha) });
      }
    }, 0);
    return () => { window.clearTimeout(timer); controle.abort(); };
  }, [pessoa.pacienteId, tentativa]);


  const cabecalho = ctx.representante ? `Restrições alimentares de ${pessoa.nome}` : 'Suas restrições alimentares';

  return (
    <Cartao aria-labelledby="titulo-restricoes-pessoa">
      <CartaoCabecalho>
        <CartaoTitulo id="titulo-restricoes-pessoa">{cabecalho}</CartaoTitulo>
      </CartaoCabecalho>
      <CartaoConteudo className="grid gap-5">
        <p ref={caixaAviso} tabIndex={-1} role="status" aria-live="polite" className={aviso ? 'rounded-md border border-sucesso-borda bg-sucesso-suave p-3 text-sm text-tinta focus:outline-none focus-visible:ring-2 focus-visible:ring-primaria' : 'sr-only'}>{aviso ?? ''}</p>
        {estado.fase === 'carregando' ? (
          <div role="status" aria-live="polite" className="grid gap-2"><span className="sr-only">Carregando</span><Esqueleto className="h-20" /></div>
        ) : estado.fase === 'falha' ? (
          <>
            <EstadoFalha titulo="Não foi possível mostrar" descricao={mensagemFalha(estado.tipo, 'resumo')} aoTentarNovamente={estado.tipo === 'leitura' ? () => setTentativa((n) => n + 1) : undefined} />
            {estado.tipo === 'sessao' ? <EntrarNovamente className="justify-items-center" /> : null}
          </>
        ) : (
          <>
            <p className="text-tinta">{T.abertura(ctx)}</p>
            <p role="note" className="rounded-md border border-linha bg-superficie-hover p-3 text-sm text-tinta">{T.planoNaoMuda(ctx)}</p>
            <Link href="/portal/mensagens" className="w-fit text-sm font-medium text-primaria-forte underline underline-offset-2">{T.linkMensagens}</Link>
            {estado.resumo.envioDisponivel && pedidosAbertos(estado.pedidos) >= LIMITE_ABERTOS ? (
              <p className="rounded-md border border-linha p-3 text-sm text-tinta">
                {T.limitePedidos}{' '}
                <Link href="/portal/mensagens" className="font-medium text-primaria-forte underline underline-offset-2">{T.linkMensagens}</Link>
              </p>
            ) : null}
            <ListaRestricoes itens={estado.resumo.itens} ctx={ctx} pacienteId={pessoa.pacienteId} envioDisponivel={estado.resumo.envioDisponivel} pedidosNoLimite={pedidosAbertos(estado.pedidos) >= LIMITE_ABERTOS} aoAlterar={aoAlterar} />
            {estado.resumo.envioDisponivel ? (
              <FormularioInformarRestricao pacienteId={pessoa.pacienteId} ctx={ctx} noLimite={declaracoesAbertas(estado.resumo) >= LIMITE_ABERTOS} aoEnviar={aoAlterar} />
            ) : (
              <AvisoEnvioIndisponivel ctx={ctx} />
            )}
            {estado.resumo.ultimaConfirmacaoEm && dataCurta(estado.resumo.ultimaConfirmacaoEm) ? (
              <p className="text-sm text-texto-suave">{T.ultimaConfirmacao(ctx, dataCurta(estado.resumo.ultimaConfirmacaoEm))}</p>
            ) : null}
            <p className="rounded-md border border-linha bg-superficie-hover p-3 text-sm text-tinta">{T.conviteQuestionario}</p>
            <PedidosPessoa itensResumo={estado.resumo.itens} envioDisponivel={estado.resumo.envioDisponivel} pedidos={estado.pedidos} falha={estado.falhaPedidos} ctx={ctx} pacienteId={pessoa.pacienteId} aoAlterar={aoAlterar} aoTentarNovamente={() => setTentativa((n) => n + 1)} />
          </>
        )}
      </CartaoConteudo>
    </Cartao>
  );
}

/**
 * P3-11 (NUX-B2): sem ninguém para conferir o que chega pelo portal, o aviso fica no lugar de "Informar uma restrição", com o
 * caminho para escrever a quem acompanha e o aviso de urgência. O motivo nunca aparece.
 */
function AvisoEnvioIndisponivel({ ctx }: { ctx: ContextoPessoaPortal }) {
  return (
    <div role="note" aria-label="Envio pelo portal" className="grid gap-2 rounded-md border border-alerta-borda bg-alerta-suave p-3 text-sm text-tinta">
      <p>{T.envioIndisponivel(ctx)}</p>
      <p>{T.urgencia(ctx)}</p>
      <Link href="/portal/mensagens" className="w-fit font-medium text-primaria-forte underline underline-offset-2">{T.linkMensagens}</Link>
    </div>
  );
}

const aguardaConferencia = (chaveTexto: string) => chaveTexto === 'restricoes.solicitacao.enviada' || chaveTexto === 'restricoes.solicitacao.analisando';

function ListaRestricoes({ itens, ctx, pacienteId, envioDisponivel, pedidosNoLimite, aoAlterar }: { itens: ItemResumoPortal[]; ctx: ContextoPessoaPortal; pacienteId: string; envioDisponivel: boolean; pedidosNoLimite: boolean; aoAlterar: (mensagem: string) => void }) {
  if (itens.length === 0) return <EstadoVazio titulo="Nenhuma restrição registrada" descricao={T.vazio(ctx)} />;
  return (
    <div className="grid gap-4">
      {GRUPOS.map((grupo) => {
        const doGrupo = itens.filter((i) => i.grupo === grupo).sort((a, b) => (ORDEM_SELO[a.chaveSelo] ?? 9) - (ORDEM_SELO[b.chaveSelo] ?? 9));
        if (doGrupo.length === 0) return null;
        const idTitulo = `grupo-restricoes-${grupo}`;
        return (
          <section key={grupo} aria-labelledby={idTitulo}>
            <h3 id={idTitulo} className="mb-2 text-base font-semibold text-tinta">{tituloGrupoPortal(grupo, ctx)}</h3>
            <ul className="grid gap-2">
              {doGrupo.map((item) => (
                <li key={item.id} className="rounded-md border border-linha p-3">
                  <p className="font-medium text-tinta">{item.alimento || T.alimentoSemTexto}</p>
                  {/* PUX-B3: sem quem confira, o selo "ainda será conferida" daria uma promessa falsa; a nota fica no lugar. */}
                  {envioDisponivel || item.chaveSelo !== 'restricoes.portal.informada_por_voce' ? (
                    <p className="text-sm text-texto-suave">{textoSeloPortal(item.chaveSelo, ctx)}</p>
                  ) : null}
                  {/* Item revisado (rejeitado há até 30 dias): o backend não aceita pedido sobre ele; a conversa é com quem acompanha. */}
                  {/* PUX-A1/NUX-A1: o que foi enviado pelo portal e ainda espera conferência pode não ser conferido por aqui. */}
                  {!envioDisponivel && item.chaveSelo === 'restricoes.portal.informada_por_voce' ? (
                    <p className="mt-1 text-sm text-tinta">{T.podeNaoSerConferido(ctx)}</p>
                  ) : null}
                  {envioDisponivel && item.chaveSelo !== 'restricoes.portal.revisada' ? (
                    <FormularioPedido pacienteId={pacienteId} restricaoId={item.id} alimento={item.alimento || T.alimentoSemTexto} ctx={ctx} noLimite={pedidosNoLimite} aoEnviar={aoAlterar} />
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function PedidosPessoa({ itensResumo, envioDisponivel, pedidos, falha, ctx, pacienteId, aoAlterar, aoTentarNovamente }: { itensResumo: ItemResumoPortal[]; envioDisponivel: boolean; pedidos: PedidosPortalTela | null; falha: FalhaRestricoesPortal | null; ctx: ContextoPessoaPortal; pacienteId: string; aoAlterar: (mensagem: string) => void; aoTentarNovamente: () => void }) {
  return (
    <section aria-labelledby="titulo-pedidos-restricoes" className="grid gap-2">
      <h3 id="titulo-pedidos-restricoes" className="text-base font-semibold text-tinta">{T.pedidosTitulo(ctx)}</h3>
      {falha ? (
        <div className="grid gap-2">
          <p role="alert" className="text-sm text-tinta">{mensagemFalha(falha, 'geral')}</p>
          {falha === 'leitura' ? <Botao variante="secundario" onClick={aoTentarNovamente}>Tentar novamente</Botao> : null}
          {falha === 'sessao' ? <EntrarNovamente /> : null}
        </div>
      ) : !pedidos || pedidos.itens.length === 0 ? (
        <p className="text-sm text-texto-suave">{T.pedidosVazio}</p>
      ) : (
        <>
          <ul className="grid gap-2">
            {pedidos.itens.map((pedido) => {
              const texto = textoPedidoPortal(pedido, ctx);
              return (
                <li key={pedido.id} className="rounded-md border border-linha p-3">
                  <p className="font-medium text-tinta">{texto.titulo}</p>
                  <p className="text-sm text-texto-suave">Enviado em {dataCurta(pedido.criadoEm)}{pedido.decididoEm ? ` · analisado em ${dataCurta(pedido.decididoEm)}` : ''}</p>
                  {/* PUX-B3: "continua valendo até conferir" não aparece quando ninguém vai conferir. */}
                  {texto.apoio && !pedido.restricaoId && (envioDisponivel || !aguardaConferencia(pedido.chaveTexto)) ? <p className="text-sm text-texto-suave">{texto.apoio}</p> : null}
                  {pedido.explicacao ? (
                    <p className="mt-2 text-sm text-tinta"><span className="font-medium">{T.respostaEquipe}:</span> {pedido.explicacao}</p>
                  ) : null}
                  {pedido.restricaoId ? <SituacaoAtualPedido restricaoId={pedido.restricaoId} itens={itensResumo} ctx={ctx} /> : null}
                  {!envioDisponivel && aguardaConferencia(pedido.chaveTexto) ? <p className="mt-1 text-sm text-tinta">{T.podeNaoSerConferido(ctx)}</p> : null}
                  {pedido.podeCancelar ? <BotaoCancelarPedido pacienteId={pacienteId} ctx={ctx} solicitacaoId={pedido.id} aoCancelar={aoAlterar} /> : null}
                </li>
              );
            })}
          </ul>
          {pedidos.maisAntigos ? <p className="text-sm text-texto-suave">{T.pedidosMaisAntigos}</p> : null}
        </>
      )}
    </section>
  );
}

/** Entrada em "Mais": só aparece quando a área está habilitada nesta instalação da web. */
export function LinkRestricoesPortal() {
  const [habilitada, setHabilitada] = useState(false);
  useEffect(() => {
    const controle = new AbortController();
    restricoesDisponiveisNoPortal(controle.signal).then(setHabilitada, () => setHabilitada(false));
    return () => controle.abort();
  }, []);
  if (!habilitada) return null;
  return <Link href="/portal/restricoes" className={classesBotao({ className: 'justify-between' })}>{T.titulo}</Link>;
}

/** P3-5c (PUX-01): como a restrição pedida está hoje no resumo já carregado; ausente, diz que saiu da lista. */
function SituacaoAtualPedido({ restricaoId, itens, ctx }: { restricaoId: string; itens: ItemResumoPortal[]; ctx: ContextoPessoaPortal }) {
  const item = itens.find((i) => i.id === restricaoId);
  if (!item) return <p className="mt-2 text-sm text-tinta">{T.naoApareceMais(ctx)}</p>;
  return (
    <div className="mt-2 text-sm">
      <p className="text-tinta">{T.hojeNaLista(ctx, item.alimento || T.itemSemNome)}</p>
      <p className="text-texto-suave">{textoSeloPortal(item.chaveSelo, ctx)}</p>
    </div>
  );
}
