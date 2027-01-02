'use client';

import { FormEvent, type Dispatch, type SetStateAction, type RefObject } from 'react';
import { CheckCircle2, Copy, MessageCircle, BadgeDollarSign, RefreshCcw, UserX, Video, XCircle } from 'lucide-react';
import { ErroCampo } from '@/components/ui/erro-campo';
import { Botao } from '@/components/ui/botao';
import { Campo, Rotulo, Selecao } from '@/components/ui/campo';
import { Modal } from '@/components/ui/modal';
import { CalendarioFollowups } from '@/components/agenda/calendario-followups';
import {
  ConexaoGoogleAgendaStatus,
  ConsultaAgendaApi,
  DesfechoConsultaAgenda,
  formatarValorBRL,
  ROTULOS_FORMA_PAGAMENTO,
  ROTULOS_STATUS_PAGAMENTO
} from '@/lib/agenda-api';
import { montarMensagemConfirmacao } from '@/lib/mensagem-consulta';
import {
  FORMAS_PAGAMENTO,
  valorDatetimeLocal,
  formatarDataHora,
  duracaoConsultaMinutos,
  statusNotificacao,
  statusGoogle,
  integracoesPrecisamAtencao,
  consultaAtiva
} from './apoio-agenda';

interface DetalhesConsultaProps {
  consultaSelecionada: ConsultaAgendaApi | null;
  setConsultaSelecionadaId: Dispatch<SetStateAction<string | null>>;
  statusGoogleAgenda: ConexaoGoogleAgendaStatus | null;
  mensagemCopiada: { consultaId: string; copiado: boolean; } | null;
  copiarMensagemConfirmacao: (consulta: ConsultaAgendaApi) => Promise<void>;
  setConsultaParaDuplicarId: Dispatch<SetStateAction<string | null>>;
  setNovoInicioDuplicar: Dispatch<SetStateAction<string>>;
  processandoConsultaId: string | null;
  reprocessarIntegracoes: (consulta: ConsultaAgendaApi) => Promise<void>;
  copiarLinkTeleconsulta: (link: string) => Promise<void>;
  registrarPagamento: (evento: FormEvent<HTMLFormElement>, consulta: ConsultaAgendaApi) => Promise<void>;
  remarcar: (evento: FormEvent<HTMLFormElement>, consulta: ConsultaAgendaApi) => Promise<void>;
  erroCampo: { apontar: (campo: string, mensagem: string) => void; limpar: () => void; mensagem: (campo: string) => string | undefined; props: (campo: string) => { id: string; 'aria-invalid': true | undefined; 'aria-describedby': string | undefined; }; idMensagem: (campo: string) => string; };
  solicitarDesfecho: (consulta: ConsultaAgendaApi, status: DesfechoConsultaAgenda) => void;
  botaoRemarcarRef: RefObject<HTMLButtonElement | null>;
}

/** Uma consulta: situação dos avisos, mensagem pronta, pagamento e ações. */
export function DetalhesConsulta({
  consultaSelecionada,
  setConsultaSelecionadaId,
  statusGoogleAgenda,
  mensagemCopiada,
  copiarMensagemConfirmacao,
  setConsultaParaDuplicarId,
  setNovoInicioDuplicar,
  processandoConsultaId,
  reprocessarIntegracoes,
  copiarLinkTeleconsulta,
  registrarPagamento,
  remarcar,
  erroCampo,
  solicitarDesfecho,
  botaoRemarcarRef
}: DetalhesConsultaProps) {
  return (
    <Modal
      aberto={Boolean(consultaSelecionada)}
      aoFechar={() => setConsultaSelecionadaId(null)}
      titulo="Detalhes da consulta"
      descricao={consultaSelecionada ? `${consultaSelecionada.pacienteNome ?? consultaSelecionada.titulo} · ${formatarDataHora(consultaSelecionada.inicioEm)}` : undefined}
      className="max-w-3xl"
    >
      {consultaSelecionada ? (
        <div className="grid gap-4">
          <div className="grid gap-2 rounded-md border border-linha bg-superficie p-3 text-sm text-texto-suave sm:grid-cols-2">
            <p>Modalidade: {consultaSelecionada.modalidade === 'online' ? 'Online (teleconsulta)' : 'Presencial'}</p>
            {consultaSelecionada.modalidade === 'online' ? (
              <p>Sala: {consultaSelecionada.linkTeleconsulta ? 'link cadastrado' : 'link não cadastrado'}</p>
            ) : (
              <p>Local: {consultaSelecionada.local || 'Não informado'}</p>
            )}
            <p>Google Agenda: {statusGoogle(consultaSelecionada, statusGoogleAgenda?.conectado)}</p>
            <p>E-mail: {statusNotificacao(consultaSelecionada.notificacoes, 'email')}</p>
            <p>WhatsApp: {statusNotificacao(consultaSelecionada.notificacoes, 'whatsapp')}</p>
            {consultaSelecionada.status === 'cancelada' ? (
              <>
                <p>
                  Cancelamento por e-mail:{' '}
                  {statusNotificacao({ email: consultaSelecionada.notificacoes.cancelamentoEmail }, 'email')}
                </p>
                <p>
                  Cancelamento por WhatsApp:{' '}
                  {statusNotificacao({ whatsapp: consultaSelecionada.notificacoes.cancelamentoWhatsapp }, 'whatsapp')}
                </p>
              </>
            ) : null}
          </div>
          <CalendarioFollowups consultaId={consultaSelecionada.id} inicioEm={consultaSelecionada.inicioEm} timezone={consultaSelecionada.timezone} />
          {consultaAtiva(consultaSelecionada) && new Date(consultaSelecionada.inicioEm) > new Date() ? (
            <div className="grid gap-2 rounded-md border border-linha bg-superficie p-3">
              <p className="text-sm font-semibold text-tinta">Mensagem de confirmação</p>
              <p className="select-all whitespace-pre-wrap break-words text-sm text-texto-suave">{montarMensagemConfirmacao(consultaSelecionada)}</p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p role="status" className="text-sm text-tinta">
                  {mensagemCopiada?.consultaId !== consultaSelecionada.id
                    ? ''
                    : mensagemCopiada.copiado
                      ? 'Mensagem copiada. Cole na conversa com o paciente.'
                      : 'Não foi possível copiar. Selecione o texto acima e copie.'}
                </p>
                <Botao type="button" onClick={() => void copiarMensagemConfirmacao(consultaSelecionada)}>
                  <MessageCircle size={16} />
                  Copiar mensagem
                </Botao>
              </div>
            </div>
          ) : null}
          <div className="flex justify-end">
            <Botao
              type="button"
              onClick={() => {
                setConsultaParaDuplicarId(consultaSelecionada.id);
                setNovoInicioDuplicar('');
              }}
            >
              <Copy size={16} />
              Duplicar
            </Botao>
          </div>
          {integracoesPrecisamAtencao(consultaSelecionada, statusGoogleAgenda?.conectado) ? (
            <div className="flex justify-end border-t border-linha pt-4">
              <Botao
                type="button"
                disabled={processandoConsultaId === consultaSelecionada.id}
                onClick={() => void reprocessarIntegracoes(consultaSelecionada)}
              >
                <RefreshCcw size={16} />
                Tentar integrações novamente
              </Botao>
            </div>
          ) : null}
          {consultaSelecionada.modalidade === 'online' && consultaSelecionada.linkTeleconsulta ? (
            <div className="flex flex-wrap items-center gap-2 rounded-md border border-linha bg-superficie p-3">
              <a
                className="min-w-0 flex-1 truncate text-sm font-medium text-primaria hover:underline"
                href={consultaSelecionada.linkTeleconsulta}
                target="_blank"
                rel="noreferrer noopener"
              >
                {consultaSelecionada.linkTeleconsulta}
              </a>
              <Botao
                type="button"
                onClick={() => void copiarLinkTeleconsulta(consultaSelecionada.linkTeleconsulta as string)}
              >
                <Video size={16} />
                Copiar link
              </Botao>
            </div>
          ) : null}
          {consultaSelecionada.status !== 'cancelada' ? (
            <form
              onSubmit={(evento) => void registrarPagamento(evento, consultaSelecionada)}
              className="grid gap-3 border-t border-linha pt-4"
            >
              <p className="text-sm font-semibold">
                Financeiro:{' '}
                <span className="font-normal text-texto-suave">
                  {formatarValorBRL(consultaSelecionada.valorCentavos)} -{' '}
                  {ROTULOS_STATUS_PAGAMENTO[consultaSelecionada.statusPagamento]}
                  {consultaSelecionada.formaPagamento
                    ? ` (${ROTULOS_FORMA_PAGAMENTO[consultaSelecionada.formaPagamento]})`
                    : ''}
                </span>
              </p>
              {consultaSelecionada.pacoteId ? (
                <p className="text-xs text-texto-suave">
                  Consulta de pacote de sessões. O valor foi cobrado no pacote, não nesta sessão.
                </p>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="grid gap-1">
                      <Rotulo>Valor</Rotulo>
                      <Campo
                        aria-label="Valor da consulta"
                        name="valor"
                        inputMode="decimal"
                        defaultValue={
                          consultaSelecionada.valorCentavos
                            ? (consultaSelecionada.valorCentavos / 100).toFixed(2).replace('.', ',')
                            : ''
                        }
                        placeholder="180,00"
                      />
                    </label>
                    <label className="grid gap-1">
                      <Rotulo>Forma</Rotulo>
                      <Selecao aria-label="Forma de pagamento" name="formaPagamento" defaultValue={consultaSelecionada.formaPagamento ?? ''}>
                        <option value="">Selecione</option>
                        {FORMAS_PAGAMENTO.map((forma) => (
                          <option key={forma} value={forma}>
                            {ROTULOS_FORMA_PAGAMENTO[forma]}
                          </option>
                        ))}
                      </Selecao>
                    </label>
                    <label className="grid gap-1">
                      <Rotulo>Situação</Rotulo>
                      <Selecao aria-label="Situação do pagamento" name="statusPagamento" defaultValue={consultaSelecionada.statusPagamento}>
                        <option value="pendente">Pendente</option>
                        <option value="pago">Pago</option>
                        <option value="isento">Isento</option>
                      </Selecao>
                    </label>
                  </div>
                  <div className="flex justify-end">
                    <Botao type="submit" disabled={processandoConsultaId === consultaSelecionada.id}>
                      <BadgeDollarSign size={16} />
                      Registrar pagamento
                    </Botao>
                  </div>
                </>
              )}
            </form>
          ) : null}

          {consultaAtiva(consultaSelecionada) ? (
            <form onSubmit={(evento) => remarcar(evento, consultaSelecionada)} onChange={erroCampo.limpar} className="grid gap-3 border-t border-linha pt-4">
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_120px_minmax(140px,1fr)]">
                <div className="grid content-start gap-1"><label className="grid gap-1"><Rotulo>Nova data e hora</Rotulo><Campo {...erroCampo.props('remarcar')} aria-label="Nova data e hora" name="inicioEm" type="datetime-local" defaultValue={valorDatetimeLocal(new Date(consultaSelecionada.inicioEm))} /></label><ErroCampo de={erroCampo} campo="remarcar" /></div>
                <label className="grid gap-1"><Rotulo>Nova duração</Rotulo><Campo aria-label="Nova duração" name="duracaoMinutos" type="number" min={15} max={480} step={5} defaultValue={duracaoConsultaMinutos(consultaSelecionada)} /></label>
                <label className="grid gap-1"><Rotulo>Novo local</Rotulo><Campo aria-label="Novo local" name="local" defaultValue={consultaSelecionada.local ?? ''} /></label>
              </div>
              <div className="grid gap-3 sm:grid-cols-[180px_minmax(0,1fr)]">
                <label className="grid gap-1">
                  <Rotulo>Modalidade</Rotulo>
                  <Selecao aria-label="Modalidade" name="modalidade" defaultValue={consultaSelecionada.modalidade}>
                    <option value="presencial">Presencial</option>
                    <option value="online">Online (teleconsulta)</option>
                  </Selecao>
                </label>
                <label className="grid gap-1">
                  <Rotulo>Link da sala</Rotulo>
                  <Campo
                    aria-label="Link da sala"
                    name="linkTeleconsulta"
                    type="url"
                    defaultValue={consultaSelecionada.linkTeleconsulta ?? ''}
                    placeholder="https://meet.google.com/abc-defg-hij"
                  />
                </label>
              </div>
              {new Date(consultaSelecionada.inicioEm) <= new Date() ? (
                <p id="aviso-remarcar-passada" className="rounded-md border border-alerta-borda bg-alerta-suave px-3 py-2 text-sm text-alerta-forte">
                  Esta consulta já começou. Se remarcar, o OctaClin não avisa o paciente do horário novo: avise-o você.
                </p>
              ) : null}
              <div className="flex flex-wrap justify-between gap-2">
                <div className="flex flex-wrap gap-2" role="group" aria-label="Registrar desfecho da consulta">
                  <Botao type="button" disabled={processandoConsultaId === consultaSelecionada.id} onClick={() => solicitarDesfecho(consultaSelecionada, 'concluida')}><CheckCircle2 size={16} />Concluída</Botao>
                  <Botao type="button" disabled={processandoConsultaId === consultaSelecionada.id} onClick={() => solicitarDesfecho(consultaSelecionada, 'falta')}><UserX size={16} />Falta</Botao>
                  <Botao type="button" variante="perigo" disabled={processandoConsultaId === consultaSelecionada.id} onClick={() => solicitarDesfecho(consultaSelecionada, 'cancelada')}><XCircle size={16} />Cancelar</Botao>
                </div>
                <Botao ref={botaoRemarcarRef} type="submit" variante="primario" aria-describedby={new Date(consultaSelecionada.inicioEm) <= new Date() ? 'aviso-remarcar-passada' : undefined} disabled={processandoConsultaId === consultaSelecionada.id}><RefreshCcw size={16} />Remarcar</Botao>
              </div>
            </form>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}
