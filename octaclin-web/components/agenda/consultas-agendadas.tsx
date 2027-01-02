'use client';

import type { Dispatch, SetStateAction } from 'react';
import { CalendarCheck, CheckCircle2, Clock, Download, Mail, MessageCircle, RefreshCcw, Video } from 'lucide-react';
import { Botao, classesBotao } from '@/components/ui/botao';
import { Cartao, CartaoCabecalho, CartaoConteudo } from '@/components/ui/cartao';
import { BarraCarregamento, EstadoVazio } from '@/components/ui/feedback';
import { FaixaAcoes } from '@/components/ui/faixa-acoes';
import { PacienteResumo, ProfissionalResumo } from '@/lib/cadastros-api';
import { ConexaoGoogleAgendaStatus, ConsultaAgendaApi } from '@/lib/agenda-api';
import {
  formatarDataHora,
  pacientePorId,
  profissionalPorId,
  statusNotificacao,
  statusGoogle,
  integracoesPrecisamAtencao,
  statusLembrete,
  statusConfirmacao,
  rotuloStatusConsultaCompleto,
  consultaAtiva
} from './apoio-agenda';

interface ConsultasAgendadasProps {
  consultasExibidas: ConsultaAgendaApi[];
  carregando: boolean;
  apenasNaoConfirmadas: boolean;
  setApenasNaoConfirmadas: Dispatch<SetStateAction<boolean>>;
  consultasNaoConfirmadas: ConsultaAgendaApi[];
  urlExportacaoAgenda: string | null;
  setModalCriarAberto: Dispatch<SetStateAction<boolean>>;
  pacientesLista: PacienteResumo[];
  profissionaisLista: ProfissionalResumo[];
  statusGoogleAgenda: ConexaoGoogleAgendaStatus | null;
  copiarLinkTeleconsulta: (link: string) => Promise<void>;
  processandoConsultaId: string | null;
  reprocessarIntegracoes: (consulta: ConsultaAgendaApi) => Promise<void>;
  setConsultaSelecionadaId: Dispatch<SetStateAction<string | null>>;
}

/** Lista das consultas do período, com os desfechos. */
export function ConsultasAgendadas({
  consultasExibidas,
  carregando,
  apenasNaoConfirmadas,
  setApenasNaoConfirmadas,
  consultasNaoConfirmadas,
  urlExportacaoAgenda,
  setModalCriarAberto,
  pacientesLista,
  profissionaisLista,
  statusGoogleAgenda,
  copiarLinkTeleconsulta,
  processandoConsultaId,
  reprocessarIntegracoes,
  setConsultaSelecionadaId
}: ConsultasAgendadasProps) {
  return (
    <Cartao className="min-w-0">
      <CartaoCabecalho className="flex-col items-start sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold">Consultas agendadas</h2>
          <p className="mt-1 text-sm text-texto-suave">{consultasExibidas.length} consultas no período carregado</p>
        </div>
        <FaixaAcoes rotulo="Ações das consultas agendadas">
          <BarraCarregamento visivel={carregando} rotulo="Carregando agenda" />
          <Botao
            type="button"
            variante={apenasNaoConfirmadas ? 'primario' : 'secundario'}
            aria-pressed={apenasNaoConfirmadas}
            onClick={() => setApenasNaoConfirmadas((atual) => !atual)}
          >
            Não confirmadas ({consultasNaoConfirmadas.length})
          </Botao>
          <a
            href={urlExportacaoAgenda ?? '#'}
            aria-disabled={!urlExportacaoAgenda}
            onClick={(evento) => {
              if (!urlExportacaoAgenda) evento.preventDefault();
            }}
            className={classesBotao({ className: 'aria-disabled:pointer-events-none aria-disabled:opacity-60' })}
          >
            <Download size={16} />
            Exportar CSV (90 dias)
          </a>
          <Botao type="button" variante="primario" onClick={() => setModalCriarAberto(true)}>
            <CalendarCheck size={16} />
            Nova consulta
          </Botao>
        </FaixaAcoes>
      </CartaoCabecalho>
      <CartaoConteudo>
        {consultasExibidas.length ? (
          <div className="grid gap-3">
            {consultasExibidas.map((consulta) => {
              const paciente = pacientePorId(pacientesLista, consulta.pacienteId);
              const profissional = profissionalPorId(profissionaisLista, consulta.profissionalId);
              return (
                <article
                  id={`consulta-${consulta.id}`}
                  key={consulta.id}
                  className="min-w-0 scroll-mt-4 rounded-lg border border-linha bg-superficie p-3"
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-sm font-semibold text-tinta">
                          {consulta.pacienteNome ?? paciente?.nome ?? consulta.titulo}
                        </h3>
                        <span className="rounded-md border border-primaria-suave bg-superficie-hover px-2 py-1 text-xs font-medium text-primaria-forte">
                          {rotuloStatusConsultaCompleto(consulta)}
                        </span>
                      </div>
                      <div className="mt-2 grid gap-1 text-sm text-texto-suave sm:grid-cols-2">
                        <p className="flex min-w-0 items-center gap-2">
                          <Clock size={15} className="shrink-0" />
                          <span>{formatarDataHora(consulta.inicioEm)}</span>
                        </p>
                        <p className="flex min-w-0 items-center gap-2">
                          <Video size={15} className="shrink-0" />
                          <span className="truncate">
                            {consulta.modalidade === 'online'
                              ? consulta.linkTeleconsulta
                                ? 'Online - sala cadastrada'
                                : 'Online - sala não cadastrada'
                              : consulta.local || 'Local não informado'}
                          </span>
                        </p>
                        <p className="truncate">Profissional: {consulta.profissionalNome ?? profissional?.nome ?? 'Não informado'}</p>
                        <p className="truncate">
                          Google Calendar: {statusGoogle(consulta, statusGoogleAgenda?.conectado)}
                        </p>
                      </div>
                    </div>

                    <div className="grid shrink-0 gap-2 text-xs text-texto-suave sm:grid-cols-2 lg:w-[360px]">
                      <span className="inline-flex min-h-10 items-center gap-2 rounded-md border border-linha bg-white px-2 py-2">
                        <Mail size={14} />
                        {statusNotificacao(consulta.notificacoes, 'email')}
                      </span>
                      <span className="inline-flex min-h-10 items-center gap-2 rounded-md border border-linha bg-white px-2 py-2">
                        <MessageCircle size={14} />
                        {statusNotificacao(consulta.notificacoes, 'whatsapp')}
                      </span>
                      <span className="inline-flex min-h-10 items-center gap-2 rounded-md border border-linha bg-white px-2 py-2">
                        <Clock size={14} />
                        {statusLembrete(consulta.notificacoes)}
                      </span>
                      <span className="inline-flex min-h-10 items-center gap-2 rounded-md border border-linha bg-white px-2 py-2">
                        <CheckCircle2 size={14} />
                        {statusConfirmacao(consulta.notificacoes)}
                      </span>
                    </div>
                  </div>

                  {consulta.modalidade === 'online' && consulta.linkTeleconsulta ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <a
                        href={consulta.linkTeleconsulta}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="min-w-0 flex-1 truncate text-sm font-medium text-primaria hover:underline"
                      >
                        {consulta.linkTeleconsulta}
                      </a>
                      <Botao
                        type="button"
                        onClick={() => void copiarLinkTeleconsulta(consulta.linkTeleconsulta as string)}
                      >
                        <Video size={15} />
                        Copiar link
                      </Botao>
                    </div>
                  ) : null}

                  {consulta.observacoes ? <p className="mt-3 text-sm text-texto-suave">{consulta.observacoes}</p> : null}
                  {consulta.googleEventHtmlLink ? (
                    <a
                      href={consulta.googleEventHtmlLink}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 inline-flex text-sm font-medium text-primaria hover:underline"
                    >
                      Abrir no Google Calendar
                    </a>
                  ) : null}

                  {consultaAtiva(consulta) || integracoesPrecisamAtencao(consulta, statusGoogleAgenda?.conectado) ? (
                    <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-linha pt-3">
                      {integracoesPrecisamAtencao(consulta, statusGoogleAgenda?.conectado) ? (
                        <Botao
                          type="button"
                          disabled={processandoConsultaId === consulta.id}
                          onClick={() => void reprocessarIntegracoes(consulta)}
                        >
                          <RefreshCcw size={15} />
                          Tentar integrações novamente
                        </Botao>
                      ) : null}
                      {consultaAtiva(consulta) ? (
                        <Botao type="button" onClick={() => setConsultaSelecionadaId(consulta.id)}>
                          <RefreshCcw size={15} />
                          Gerenciar consulta
                        </Botao>
                      ) : null}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        ) : apenasNaoConfirmadas ? (
          <EstadoVazio titulo="Nenhuma consulta não confirmada" descricao="Todas as consultas das próximas 48 horas já foram confirmadas pelo paciente." />
        ) : (
          <EstadoVazio titulo="Nenhuma consulta agendada" descricao="Use o formulário ao lado para criar o primeiro agendamento." />
        )}
      </CartaoConteudo>
    </Cartao>
  );
}
