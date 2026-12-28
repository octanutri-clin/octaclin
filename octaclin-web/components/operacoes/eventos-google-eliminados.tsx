'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarX2, RefreshCcw } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { AlertaOperacional, AlertaSucesso, EstadoVazio } from '@/components/ui/feedback';
import { ModalConfirmacao } from '@/components/ui/modal';
import { mensagemFalhaInterface } from '@/lib/erros-interface';
import { useRequisicaoCancelavel } from '@/lib/hooks';
import {
  EventoGoogleBloqueado,
  EventosGoogleBloqueados,
  carregarEventosGoogleBloqueados,
  encerrarEventoGoogleBloqueado
} from '@/lib/operacoes-api';
import { formatarDataNoFuso, orientacaoEventoGoogle } from './formatadores-operacoes';

const nomeProfissional = (evento: EventoGoogleBloqueado) => evento.profissional ?? 'Profissional não identificado';

/** Sem hora: ao lado da hora da consulta, que está em outro fuso, ela confundiria. */
const soData = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' });
const dataDaConsulta = (evento: EventoGoogleBloqueado) => formatarDataNoFuso(evento.consultaInicioEm, evento.fuso);

const condicaoParaConfirmar = (evento: EventoGoogleBloqueado) => evento.motivo === 'sem_conexao'
  ? 'Confirme só se a clínica nunca usou o Google Agenda, ou se alguém procurou em todas as agendas usadas na época e viu que o evento não existe mais.'
  : 'Confirme só se alguém procurou em todas as agendas do Google já usadas com o OctaClin e viu que o evento não existe mais.';

/** CV-04 fatia 3c: eventos de fichas eliminadas que ainda podem estar no Google Agenda. */
export function EventosGoogleEliminados() {
  const iniciarRequisicao = useRequisicaoCancelavel();
  const tituloRef = useRef<HTMLHeadingElement>(null);
  const [dados, setDados] = useState<EventosGoogleBloqueados | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);
  const [conferido, setConferido] = useState<EventoGoogleBloqueado | null>(null);
  const [encerrando, setEncerrando] = useState(false);

  const carregar = useCallback(async (pagina = 1) => {
    const { signal, ehAtual } = iniciarRequisicao();
    setCarregando(true);
    try {
      const resultado = await carregarEventosGoogleBloqueados(pagina, { signal });
      if (ehAtual()) setDados(resultado);
      return true;
    } catch (erroAtual) {
      if (ehAtual() && !signal.aborted) setErro(mensagemFalhaInterface(erroAtual, 'Não foi possível carregar os eventos do Google.'));
      return false;
    } finally {
      if (ehAtual()) setCarregando(false);
    }
  }, [iniciarRequisicao]);

  useEffect(() => {
    queueMicrotask(() => void carregar());
  }, [carregar]);

  function abrirPagina(pagina: number) {
    setErro(null);
    setSucesso(null);
    void carregar(pagina);
  }

  async function encerrar(evento: EventoGoogleBloqueado) {
    setEncerrando(true);
    setErro(null);
    setSucesso(null);
    try {
      await encerrarEventoGoogleBloqueado(evento);
      setSucesso(`Evento de ${dataDaConsulta(evento)} retirado da lista.`);
    } catch (erroAtual) {
      setErro(mensagemFalhaInterface(erroAtual, 'Não foi possível retirar o evento da lista.'));
    }
    await carregar(dados?.pagina);
    setEncerrando(false);
    setConferido(null);
    // O botão que abriu o diálogo pode ter saído da tela junto com a linha.
    requestAnimationFrame(() => tituloRef.current?.focus());
  }

  return (
    <section aria-labelledby="eventos-google-titulo" className="border-b border-linha bg-superficie px-4 py-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h3 id="eventos-google-titulo" ref={tituloRef} tabIndex={-1} className="flex items-center gap-2 text-base font-semibold">
            <CalendarX2 size={18} className="shrink-0 text-primaria" aria-hidden="true" />
            Eventos do Google de fichas eliminadas
          </h3>
          <p className="mt-1 text-sm text-texto-suave">
            O evento pode mostrar o nome do paciente. O OctaClin apaga sozinho. Aqui ficam só os que ele não conseguiu apagar.
          </p>
          {dados?.aguardando ? (
            <p className="mt-1 text-xs text-texto-suave">
              {dados.aguardando === 1 ? '1 evento está na fila' : `${dados.aguardando} eventos estão na fila`} para o OctaClin apagar. Não precisa fazer nada.
            </p>
          ) : null}
        </div>
        <Botao type="button" onClick={() => abrirPagina(dados?.pagina ?? 1)} carregando={carregando} aria-label="Atualizar eventos do Google">
          <RefreshCcw size={16} aria-hidden="true" />
          Atualizar
        </Botao>
      </div>
      {erro ? <AlertaOperacional mensagem={erro} className="mt-3" /> : null}
      {sucesso ? <AlertaSucesso mensagem={sucesso} className="mt-3" /> : null}
      {dados?.itens.length ? (
        <>
          <ul className="mt-4 grid gap-3">
            {dados.itens.map((evento) => (
              <li key={evento.id} className="grid gap-3 rounded-md border border-linha bg-white p-3 lg:grid-cols-[1fr_auto] lg:items-center">
                <div>
                  <p className="text-sm font-semibold text-tinta">Consulta de {dataDaConsulta(evento)}</p>
                  <p className="mt-1 break-words text-sm text-tinta">Agenda de {nomeProfissional(evento)}</p>
                  <p className="mt-2 text-sm text-tinta">{orientacaoEventoGoogle(evento.motivo)}</p>
                  <p className="mt-1 text-xs text-texto-suave">Sem apagar desde {soData.format(new Date(evento.bloqueadoEm))}</p>
                </div>
                {evento.motivo !== 'ficha_nao_eliminada' ? (
                  <Botao
                    type="button"
                    onClick={() => setConferido(evento)}
                    aria-label={`Já conferi no Google: consulta de ${dataDaConsulta(evento)}, ${nomeProfissional(evento)}`}
                  >
                    Já conferi no Google
                  </Botao>
                ) : null}
              </li>
            ))}
          </ul>
          {dados.totalPaginas > 1 ? (
            <nav aria-label="Páginas dos eventos do Google" className="mt-3 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <span className="text-sm text-texto-suave">Página {dados.pagina} de {dados.totalPaginas} | {dados.total} eventos</span>
              <div className="flex gap-2">
                <Botao type="button" onClick={() => abrirPagina(dados.pagina - 1)} disabled={dados.pagina <= 1 || carregando}>Anterior</Botao>
                <Botao type="button" onClick={() => abrirPagina(dados.pagina + 1)} disabled={dados.pagina >= dados.totalPaginas || carregando}>Próxima</Botao>
              </div>
            </nav>
          ) : null}
        </>
      ) : dados ? (
        <EstadoVazio titulo="Nenhum evento do Google precisa de você." className="py-4" />
      ) : null}
      <ModalConfirmacao
        aberto={Boolean(conferido)}
        titulo="O evento não está mais no Google?"
        mensagem={conferido
          ? `Consulta de ${dataDaConsulta(conferido)}, agenda de ${nomeProfissional(conferido)}. ${condicaoParaConfirmar(conferido)} Na dúvida, cancele: o nome do paciente pode continuar visível no Google. O OctaClin não vai procurar de novo, e não dá para desfazer.`
          : ''}
        rotuloConfirmar="Confirmo, não existe mais"
        confirmando={encerrando}
        aoConfirmar={() => { if (conferido) void encerrar(conferido); }}
        aoCancelar={() => setConferido(null)}
      />
    </section>
  );
}
