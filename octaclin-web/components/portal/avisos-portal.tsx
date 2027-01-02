'use client';

import type { Dispatch, SetStateAction } from 'react';
import Link from 'next/link';
import { BellRing } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { Cartao, CartaoCabecalho, CartaoConteudo } from '@/components/ui/cartao';
import { Etiqueta } from '@/components/ui/etiqueta';
import { NOTIFICACOES_INICIAIS, formatarDataHora, rotuloStatus, rotuloCanalNotificacao, type SecaoPortal } from './apoio-portal-paciente';
import type { PortalPacienteApi } from '@/lib/portal-api';

interface AvisosPortalProps {
  secao: SecaoPortal;
  portal: PortalPacienteApi;
  notificacoesPaciente: { id: string; canal: string; titulo: string; texto: string; status: string; evento?: string; erro?: string; criadoEm: string; enviadoEm?: string; agendadoPara?: string; }[];
  notificacoesPendentes: { id: string; canal: string; titulo: string; texto: string; status: string; evento?: string; erro?: string; criadoEm: string; enviadoEm?: string; agendadoPara?: string; }[];
  verTodasNotificacoes: boolean;
  setVerTodasNotificacoes: Dispatch<SetStateAction<boolean>>;
}

/** Avisos recebidos e o que ainda vai chegar. */
export function AvisosPortal({
  secao,
  portal,
  notificacoesPaciente,
  notificacoesPendentes,
  verTodasNotificacoes,
  setVerTodasNotificacoes
}: AvisosPortalProps) {
  return (
    <Cartao id="notificacoes" className={secao === 'mensagens' ? 'scroll-mt-4' : 'hidden'}>
      <CartaoCabecalho>
        <div className="flex items-center gap-2">
          <BellRing className="h-4 w-4 text-texto-suave" />
          <h2 className="text-sm font-semibold">Notificações do paciente</h2>
        </div>
        <span className="rounded-full border border-linha bg-superficie px-2 py-1 text-xs font-semibold text-texto-suave">
          {portal.resumo.notificacoesHistorico ?? notificacoesPaciente.length} no histórico
        </span>
      </CartaoCabecalho>
      <CartaoConteudo className="grid gap-4 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        <div className="grid gap-3">
          <div>
            <p className="text-sm font-semibold">Pendentes</p>
            <p className="mt-1 text-xs text-texto-suave">Mensagens ainda aguardando envio ou processamento.</p>
          </div>
          {notificacoesPendentes.length ? (
            notificacoesPendentes.map((notificacao) => (
              <article key={notificacao.id} className="rounded-md border border-linha bg-alerta-suave p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-semibold">{notificacao.titulo}</p>
                    <p className="mt-1 text-xs text-texto-suave">{rotuloCanalNotificacao(notificacao.canal)}</p>
                  </div>
                  <Etiqueta>{rotuloStatus(notificacao.status)}</Etiqueta>
                </div>
                <p className="mt-3 line-clamp-3 break-words text-sm text-texto-suave">
                  {notificacao.texto || 'Notificação registrada no acompanhamento.'}
                </p>
                <p className="mt-3 text-xs text-texto-suave">
                  {notificacao.agendadoPara ? `Agendada para ${formatarDataHora(notificacao.agendadoPara)}` : `Criada em ${formatarDataHora(notificacao.criadoEm)}`}
                </p>
              </article>
            ))
          ) : (
            <p className="rounded-md border border-linha bg-superficie p-3 text-sm text-texto-suave">Nenhuma notificação pendente.</p>
          )}
        </div>

        <div className="grid gap-3">
          <div>
            <p className="text-sm font-semibold">Histórico</p>
            <p className="mt-1 text-xs text-texto-suave">Últimas notificações registradas para este paciente.</p>
          </div>
          {notificacoesPaciente.length ? (
            notificacoesPaciente.slice(0, verTodasNotificacoes ? undefined : NOTIFICACOES_INICIAIS).map((notificacao) => (
              <article key={notificacao.id} className="rounded-md border border-linha bg-superficie p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-semibold">{notificacao.titulo}</p>
                    <p className="mt-1 text-xs text-texto-suave">{rotuloCanalNotificacao(notificacao.canal)}</p>
                  </div>
                  <Etiqueta>{rotuloStatus(notificacao.status)}</Etiqueta>
                </div>
                <p className="mt-2 line-clamp-2 break-words text-sm text-texto-suave">
                  {notificacao.texto || 'Notificação registrada no acompanhamento.'}
                </p>
                {(notificacao.evento === 'plano_publicado_portal' || notificacao.evento === 'lembrete_plano_portal') && portal.planoAlimentar ? (
                  <Link href="/portal/plano" className="mt-3 inline-flex text-sm font-medium text-primario underline">
                    Consultar plano alimentar
                  </Link>
                ) : null}
                {notificacao.evento === 'material_nao_visualizado_portal' ? (
                  <Link href="/portal" className="mt-3 inline-flex text-sm font-medium text-primario underline">
                    Acessar materiais no portal
                  </Link>
                ) : null}
                {notificacao.evento === 'lembrete_tarefa_portal' ? (
                  <Link href="/portal/plano" className="mt-3 inline-flex text-sm font-medium text-primario underline">
                    Consultar tarefas
                  </Link>
                ) : null}
                <dl className="mt-3 grid gap-2 text-xs text-texto-suave sm:grid-cols-2">
                  <div>
                    <dt className="font-medium text-texto-forte">Criada em</dt>
                    <dd>{formatarDataHora(notificacao.criadoEm)}</dd>
                  </div>
                  <div>
                    <dt className="font-medium text-texto-forte">Enviada em</dt>
                    <dd>{formatarDataHora(notificacao.enviadoEm ?? notificacao.agendadoPara)}</dd>
                  </div>
                </dl>
                {notificacao.erro ? <p className="mt-3 break-words text-xs text-perigo">{notificacao.erro}</p> : null}
              </article>
            ))
          ) : (
            <p className="rounded-md border border-linha bg-superficie p-3 text-sm text-texto-suave">Nenhuma notificação registrada.</p>
          )}
          {notificacoesPaciente.length > NOTIFICACOES_INICIAIS ? (
            <Botao type="button" aria-expanded={verTodasNotificacoes} onClick={() => setVerTodasNotificacoes((atual) => !atual)}>
              {verTodasNotificacoes ? 'Mostrar menos notificações' : `Ver todas as ${notificacoesPaciente.length} notificações`}
            </Botao>
          ) : null}
        </div>
      </CartaoConteudo>
    </Cartao>
  );
}
