'use client';

import Link from 'next/link';
import { classesBotao } from '@/components/ui/botao';
import { Cartao } from '@/components/ui/cartao';
import { formatarDataHora, rotuloStatus, type SecaoPortal, type ProximaAcao } from './apoio-portal-paciente';
import type { PortalPacienteApi, TarefaAcompanhamentoPortalApi } from '@/lib/portal-api';

interface ResumoPortalProps {
  secao: SecaoPortal;
  portal: PortalPacienteApi;
  proximaAcao: ProximaAcao | null;
  tarefasAcompanhamento: TarefaAcompanhamentoPortalApi[];
  materiaisDisponiveis: { id: string; materialId: string; titulo: string; tipo: string; categoria?: string; resumo?: string; url?: string; conteudo?: string; observacao?: string; status: string; enviadoEm?: string; visualizadoEm?: string; criadoEm: string; atualizadoEm: string; }[];
}

/** Início: o que falta fazer, próxima consulta e contagens. */
export function ResumoPortal({
  secao,
  portal,
  proximaAcao,
  tarefasAcompanhamento,
  materiaisDisponiveis
}: ResumoPortalProps) {
  return (
    <section id="resumo" className={secao === 'inicio' ? 'scroll-mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_repeat(3,minmax(0,1fr))]' : 'hidden'}>
      <div className="self-center">
        <p className="text-sm text-texto-suave">Olá, {portal.paciente.nome}</p>
        <h2 className="mt-1 text-2xl font-semibold text-tinta">Seu acompanhamento hoje</h2>
        <p className="mt-2 text-sm text-texto-suave">Situação {rotuloStatus(portal.paciente.statusAdesao)}</p>
      </div>

      <Cartao className="grid gap-3 p-4">
        <div>
          <h3 className="text-sm font-semibold text-tinta">Próxima ação</h3>
          {proximaAcao?.tipo === 'formulario' ? (
            <>
              <p className="mt-2 text-sm font-medium text-tinta">{proximaAcao.formulario.titulo}</p>
              <p className="mt-1 text-xs text-texto-suave">Responda até {formatarDataHora(proximaAcao.formulario.expiraEm)}</p>
            </>
          ) : proximaAcao?.tipo === 'tarefa' ? (
            <>
              <p className="mt-2 text-sm font-medium text-tinta">{proximaAcao.tarefa.titulo}</p>
              <p className="mt-1 text-xs text-texto-suave">Vencimento {formatarDataHora(proximaAcao.tarefa.vencimentoEm)}</p>
            </>
          ) : (
            <p className="mt-2 text-sm text-texto-suave">Nenhuma ação pendente agora.</p>
          )}
        </div>
        {proximaAcao?.tipo === 'formulario' ? (
          <a
            href={proximaAcao.formulario.linkFormulario}
            className={classesBotao({ variante: 'primario' })}
          >
            Responder agora
          </a>
        ) : proximaAcao?.tipo === 'tarefa' ? (
          <Link href="/portal/plano" className={classesBotao({ variante: 'primario' })}>
            Ver no plano
          </Link>
        ) : null}
      </Cartao>

      <Cartao className="grid gap-3 p-4">
        <div>
          <h3 className="text-sm font-semibold text-tinta">Próxima consulta</h3>
          {portal.consultasProximas[0] ? (
            <>
              <p className="mt-2 text-sm font-medium text-tinta">{portal.consultasProximas[0].titulo}</p>
              <p className="mt-1 text-xs text-texto-suave">{formatarDataHora(portal.consultasProximas[0].inicioEm)}</p>
            </>
          ) : (
            <p className="mt-2 text-sm text-texto-suave">Nenhuma consulta futura agendada.</p>
          )}
        </div>
        {portal.consultasProximas[0]?.googleEventHtmlLink ? (
          <a
            href={portal.consultasProximas[0].googleEventHtmlLink}
            className={classesBotao()}
          >
            Abrir agenda
          </a>
        ) : null}
      </Cartao>

      <Cartao className="grid gap-3 p-4">
        <div>
          <h3 className="text-sm font-semibold text-tinta">Plano em andamento</h3>
          <p className="mt-2 text-sm font-medium text-tinta">
            {portal.resumo.tarefasPendentes ?? tarefasAcompanhamento.length} tarefas e {portal.resumo.materiaisDisponiveis ?? materiaisDisponiveis.length} materiais
          </p>
          <p className="mt-1 text-xs text-texto-suave">Revise seu plano para manter o acompanhamento em dia.</p>
        </div>
        <Link
          href="/portal/plano"
          className={classesBotao()}
        >
          Ver plano
        </Link>
      </Cartao>
    </section>
  );
}
