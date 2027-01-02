'use client';

import type { Dispatch, SetStateAction } from 'react';
import { CalendarDays, CalendarPlus } from 'lucide-react';
import { Botao, classesBotao } from '@/components/ui/botao';
import { Cartao, CartaoCabecalho, CartaoConteudo, CartaoTitulo } from '@/components/ui/cartao';
import { Etiqueta } from '@/components/ui/etiqueta';
import { formatarDataHora, rotuloStatus, baixarEventoCalendario, type SecaoPortal } from './apoio-portal-paciente';
import type { PortalPacienteApi } from '@/lib/portal-api';

interface ConsultasPortalProps {
  secao: SecaoPortal;
  portal: PortalPacienteApi;
  desmarcandoConsultaId: string | null;
  setConsultaParaDesmarcar: Dispatch<SetStateAction<string | null>>;
}

/** Consultas marcadas e passadas. */
export function ConsultasPortal({ secao, portal, desmarcandoConsultaId, setConsultaParaDesmarcar }: ConsultasPortalProps) {
  return (
    <Cartao className={secao === 'agenda' ? undefined : 'hidden'}>
      <CartaoCabecalho>
        <CartaoTitulo icone={<CalendarDays className="h-4 w-4" />}>Próximas consultas</CartaoTitulo>
      </CartaoCabecalho>
      <CartaoConteudo>
        {portal.consultasProximas.length ? (
          portal.consultasProximas.map((consulta) => (
            <article key={consulta.id} className="rounded-md border border-linha bg-superficie p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">{consulta.titulo}</p>
                  <p className="text-xs text-texto-suave">{formatarDataHora(consulta.inicioEm)}</p>
                </div>
                <Etiqueta>{rotuloStatus(consulta.status)}</Etiqueta>
              </div>
              {consulta.modalidade === 'online' ? (
                <p className="mt-2 text-sm text-texto-suave">
                  Consulta online.{' '}
                  {consulta.linkTeleconsulta
                    ? 'A sala já está aberta.'
                    : 'O link para entrar aparece aqui 1 hora antes do horário.'}
                </p>
              ) : consulta.local ? (
                <p className="mt-2 text-sm text-texto-suave">{consulta.local}</p>
              ) : null}
              <div className="mt-3 flex flex-wrap items-center gap-3">
                {consulta.linkTeleconsulta ? (
                  <a
                    className={classesBotao({ variante: 'primario' })}
                    href={consulta.linkTeleconsulta}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    Entrar na consulta
                  </a>
                ) : null}
                {consulta.googleEventHtmlLink ? (
                  <a className="inline-flex text-sm font-semibold text-primaria" href={consulta.googleEventHtmlLink}>
                    Abrir no Google Agenda
                  </a>
                ) : null}
                {consulta.status === 'agendada' || consulta.status === 'reagendada' ? (
                  <Botao type="button" onClick={() => baixarEventoCalendario(consulta.inicioEm, consulta.fimEm)}>
                    <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                    Adicionar ao calendário
                  </Botao>
                ) : null}
                {consulta.status === 'agendada' ? (
                  <Botao
                    type="button"
                    variante="perigo"
                    disabled={desmarcandoConsultaId === consulta.id}
                    onClick={() => setConsultaParaDesmarcar(consulta.id)}
                  >
                    {desmarcandoConsultaId === consulta.id ? 'Desmarcando' : 'Desmarcar'}
                  </Botao>
                ) : null}
              </div>
            </article>
          ))
        ) : (
          <p className="text-sm text-texto-suave">Nenhuma consulta futura agendada.</p>
        )}
      </CartaoConteudo>
    </Cartao>
  );
}
