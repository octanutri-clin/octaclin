'use client';

import { useId, useRef, useState } from 'react';
import { Botao } from '@/components/ui/botao';
import { Rotulo, Selecao } from '@/components/ui/campo';
import { Modal } from '@/components/ui/modal';
import { opcoesReconfirmacaoGlobal, type AvaliacaoProntuario, type OpcaoReconfirmacao, type RestricaoProntuario } from '@/lib/restricoes-prontuario';
import { reconfirmarRestricoesProntuario } from '@/lib/restricoes-prontuario-api';
import {
  OPCOES_MEIO_RECONFIRMACAO,
  TEXTOS_RESTRICOES_PRONTUARIO as T,
  rotuloResultadoReconfirmacao
} from '@/lib/textos-restricoes-prontuario';
import { falhaDe, mensagemFalhaProntuario } from './formulario-registro-restricao';

const novaChave = () => crypto.randomUUID();

/** Opções da reconfirmação individual: nunca ausência; nunca renova a conferência geral (contrato v3, item 8). */
function opcoesIndividuais(avaliacao: AvaliacaoProntuario): OpcaoReconfirmacao[] {
  const invalida = avaliacao.situacao !== 'nao_informado';
  return [
    { resultado: 'sem_alteracao', disponivel: true, invalidaConferencia: false },
    { resultado: 'alteracao_informada', disponivel: true, invalidaConferencia: invalida },
    { resultado: 'pendencia_mantida', disponivel: true, invalidaConferencia: invalida },
  ];
}

/**
 * Reconfirmação de 180 dias (Q10). É uma atestação: o profissional declara que perguntou, por qual meio, e o que ouviu.
 * Global: os quatro resultados, com o motivo de cada um indisponível. Individual (`alvo`): de uma restrição confirmada,
 * que não renova a conferência geral. A chave de idempotência nasce com o diálogo e só muda depois de um envio confirmado.
 * Nada é guardado no navegador.
 */
export function DialogoReconfirmacao({ pacienteId, avaliacao, contagem, alvo, alvoIndisponivel = false, descricaoAlvo, alteracaoPendente = false, recarregar, aoConcluir, aoFechar }: {
  pacienteId: string; avaliacao: AvaliacaoProntuario; contagem: { confirmadas: number; pendentes: number };
  /** P3-4d: há alteração informada sem registro; a conferência geral orienta a escolha depois de tratar. */
  alteracaoPendente?: boolean;
  alvo?: RestricaoProntuario; alvoIndisponivel?: boolean; descricaoAlvo?: string; recarregar: () => Promise<unknown>;
  aoConcluir: (texto: string, resultado: string) => void; aoFechar: () => void;
}) {
  const [chave, setChave] = useState(novaChave);
  // R4 (MÉDIA): depois de um resultado incerto, as respostas ficam travadas; repetir com a mesma chave e as mesmas
  // respostas reaproveita o registro, se ele existir. Mudar a resposta com a mesma chave seria recusado para sempre.
  const [travado, setTravado] = useState(false);
  const [meio, setMeio] = useState('');
  const [escolha, setEscolha] = useState('');
  const [atestado, setAtestado] = useState(false);
  const [ausenciaConfirmada, setAusenciaConfirmada] = useState(false);
  const [erros, setErros] = useState<{ meio?: boolean; resultado?: boolean; atestado?: boolean; ausencia?: boolean }>({});
  const [falha, setFalha] = useState('');
  const [enviando, setEnviando] = useState(false);
  const ids = { meio: useId(), legenda: useId(), atestado: useId(), ausencia: useId(), orientacao: useId() };
  const orientar = alteracaoPendente && !alvo;
  const campoMeio = useRef<HTMLSelectElement>(null);
  const grupo = useRef<HTMLFieldSetElement>(null);
  const opcoes = alvo ? opcoesIndividuais(avaliacao) : opcoesReconfirmacaoGlobal(avaliacao, contagem);
  // Se a lista mudou (recarga) e a opção escolhida ficou indisponível, ela deixa de contar como escolhida.
  const escolhida = opcoes.find((o) => o.resultado === escolha && o.disponivel);
  const resultado = escolhida?.resultado ?? '';
  const ausencia = resultado === 'sem_restricoes_declaradas';

  async function registrar() {
    const novos = { meio: !meio, resultado: !escolhida?.disponivel, atestado: !atestado, ausencia: ausencia && !ausenciaConfirmada };
    setErros(novos);
    if (novos.meio) return campoMeio.current?.focus();
    if (novos.resultado) return grupo.current?.querySelector<HTMLInputElement>('input:not([disabled])')?.focus();
    if (novos.atestado) return document.getElementById(ids.atestado)?.focus();
    if (novos.ausencia) return document.getElementById(ids.ausencia)?.focus();
    if (alvoIndisponivel) return;
    setEnviando(true);
    setFalha('');
    try {
      await reconfirmarRestricoesProntuario(pacienteId, {
        avaliacaoId: avaliacao.id, revisaoAvaliacao: avaliacao.revisao, chaveIdempotencia: chave, meio, atestacao: true, resultado,
        ...(alvo ? { restricaoId: alvo.id, revisaoRestricao: alvo.revisao } : {}),
        ...(ausencia ? { confirmacaoExplicitaAusencia: true } : {})
      });
      aoConcluir(resultado === 'alteracao_informada' ? T.reconfirmadoAlteracao : T.reconfirmado(rotuloResultadoReconfirmacao(resultado)), resultado);
    } catch (erro) {
      // 409: a avaliação ou a restrição mudou; recarrega para o profissional rever com a versão atual (o diálogo fica).
      // Incerto: mantém a chave, então repetir não duplica.
      const tipo = falhaDe(erro);
      if (tipo === 'mudou') {
        // Um 409 nunca grava nada: chave nova e respostas liberadas para revisar com a versão atual.
        setChave(novaChave());
        setTravado(false);
        await recarregar();
        setFalha(mensagemFalhaProntuario(tipo));
      } else if (tipo === 'incerto') {
        setTravado(true);
        setFalha(T.reconfirmacaoIncerta);
      } else setFalha(mensagemFalhaProntuario(tipo));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal aberto aoFechar={() => { if (!enviando) aoFechar(); }} titulo={alvo && descricaoAlvo ? T.tituloReconfirmarIndividual(descricaoAlvo) : T.tituloReconfirmar}>
      <form className="grid gap-3" noValidate onSubmit={(e) => { e.preventDefault(); void registrar(); }}>
        <p className="text-sm text-texto-suave">{alvo ? `${T.propositoIndividual} ${T.individualNaoRenova}` : T.ajudaReconfirmar}</p>
        {!alvo && !opcoes.some((o) => o.disponivel && (o.resultado === 'sem_alteracao' || o.resultado === 'sem_restricoes_declaradas')) ? (
          <p className="text-sm font-medium text-tinta">{T.semRenovacaoDisponivel}</p>
        ) : null}
        {alvoIndisponivel ? <p role="alert" className="rounded-md border border-linha px-3 py-2 text-sm text-tinta">{T.alvoIndisponivel}</p> : null}
        {falha ? <p role="alert" className="rounded-md border border-linha px-3 py-2 text-sm text-tinta">{falha}</p> : null}
        {travado ? <p className="text-xs text-texto-suave">{T.respostasTravadas}</p> : null}
        <div className="grid gap-1">
          <Rotulo htmlFor={ids.meio}>{T.rotuloMeio}</Rotulo>
          <Selecao ref={campoMeio} id={ids.meio} value={meio} aria-invalid={erros.meio || undefined} disabled={travado}
            onChange={(e) => { setMeio(e.target.value); setErros((x) => ({ ...x, meio: false })); }}>
            <option value="">{T.escolhaMeio}</option>
            {OPCOES_MEIO_RECONFIRMACAO.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
          </Selecao>
          {erros.meio ? <p className="text-xs text-tinta">{T.erroMeio}</p> : null}
        </div>
        {orientar ? <p id={ids.orientacao} className="text-sm text-tinta">{T.orientacaoAposTratarAlteracao}</p> : null}
        <fieldset ref={grupo} disabled={travado} className="grid gap-2"
          aria-describedby={[orientar ? ids.orientacao : '', erros.resultado ? `${ids.legenda}-erro` : ''].filter(Boolean).join(' ') || undefined}>
          <legend id={ids.legenda} className="text-sm font-medium text-tinta">{T.rotuloResultado}</legend>
          {opcoes.map((o) => {
            const idMotivo = `${ids.legenda}-${o.resultado}`;
            return (
              <div key={o.resultado} className="grid gap-0.5">
                <label className={`flex min-h-6 items-start gap-2 text-sm ${o.disponivel ? 'text-tinta' : 'text-texto-suave'}`}>
                  <input type="radio" name={ids.legenda} value={o.resultado} checked={resultado === o.resultado} disabled={!o.disponivel}
                    aria-describedby={o.motivo ? idMotivo : undefined} className="mt-0.5 h-4 w-4"
                    onChange={() => { setEscolha(o.resultado); setAusenciaConfirmada(false); setErros((x) => ({ ...x, resultado: false })); }} />
                  <span>{rotuloResultadoReconfirmacao(o.resultado)}</span>
                </label>
                {o.motivo ? <p id={idMotivo} className="ml-6 text-xs text-texto-suave">{o.motivo}</p> : null}
              </div>
            );
          })}
          {erros.resultado ? <p id={`${ids.legenda}-erro`} className="text-xs text-tinta">{T.erroResultado}</p> : null}
        </fieldset>
        {escolhida?.invalidaConferencia ? <p className="text-sm font-medium text-tinta">{T.avisoInvalidaConferencia}</p> : null}
        {resultado === 'alteracao_informada' ? <p className="text-sm text-tinta">{T.avisoAlteracaoInformada}</p> : null}
        <div className="grid gap-1">
          <label className="flex items-start gap-2 text-sm text-tinta">
            <input id={ids.atestado} type="checkbox" checked={atestado} disabled={travado} aria-invalid={erros.atestado || undefined} className="mt-0.5 h-4 w-4"
              onChange={(e) => { setAtestado(e.target.checked); setErros((x) => ({ ...x, atestado: false })); }} />
            <span>{alvo && descricaoAlvo ? T.atestacaoIndividual(descricaoAlvo) : T.atestacao}</span>
          </label>
          {erros.atestado ? <p className="ml-6 text-xs text-tinta">{T.erroAtestacao}</p> : null}
        </div>
        {ausencia ? (
          <div className="grid gap-1">
            <label className="flex items-start gap-2 text-sm text-tinta">
              <input id={ids.ausencia} type="checkbox" checked={ausenciaConfirmada} disabled={travado} aria-invalid={erros.ausencia || undefined} className="mt-0.5 h-4 w-4"
                onChange={(e) => { setAusenciaConfirmada(e.target.checked); setErros((x) => ({ ...x, ausencia: false })); }} />
              <span>{T.confirmacaoAusencia}</span>
            </label>
            {erros.ausencia ? <p className="ml-6 text-xs text-tinta">{T.erroConfirmacaoAusencia}</p> : null}
          </div>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Botao type="button" variante="secundario" disabled={enviando} onClick={aoFechar}>{T.manter}</Botao>
          <Botao type="submit" variante="primario" disabled={enviando || alvoIndisponivel}>{enviando ? 'Registrando' : T.botaoRegistrarReconfirmacao}</Botao>
        </div>
      </form>
    </Modal>
  );
}
