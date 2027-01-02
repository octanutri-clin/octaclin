'use client';

import type { Dispatch, SetStateAction } from 'react';
import { Clipboard, Link2, RefreshCcw } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { Cartao, CartaoCabecalho, CartaoConteudo } from '@/components/ui/cartao';
import { Rotulo, Selecao } from '@/components/ui/campo';
import { LinkAgendamentoPublicoApi, type TipoAtendimentoApi } from '@/lib/agendamento-publico-api';
import { formatarDataHora, descricaoLinkPublico } from './apoio-agenda';

interface LinkPublicoAgendaProps {
  linkPublico: LinkAgendamentoPublicoApi | null;
  tiposAtendimento: TipoAtendimentoApi[];
  tipoAtendimentoParaRotacao: string;
  setTipoAtendimentoParaRotacao: Dispatch<SetStateAction<string>>;
  rotacionarLink: () => void;
  processandoSolicitacaoId: string | null;
  copiarLinkPublico: () => Promise<void>;
}

/** Endereço público para o paciente pedir horário. */
export function LinkPublicoAgenda({
  linkPublico,
  tiposAtendimento,
  tipoAtendimentoParaRotacao,
  setTipoAtendimentoParaRotacao,
  rotacionarLink,
  processandoSolicitacaoId,
  copiarLinkPublico
}: LinkPublicoAgendaProps) {
  return (
    <Cartao className="min-w-0">
      <CartaoCabecalho className="items-start">
        <div>
          <h2 className="text-base font-semibold">Link público de agendamento</h2>
          <p className="mt-1 text-sm text-texto-suave">
            Compartilhe um único endereço público para receber solicitações antes da aprovação manual.
          </p>
        </div>
        <Link2 size={20} className="text-primaria" />
      </CartaoCabecalho>
      <CartaoConteudo className="grid gap-4">
        <div className="grid gap-2 rounded-lg border border-linha bg-superficie px-4 py-3">
          <span className="text-xs font-semibold uppercase text-texto-suave">Endereço atual</span>
          <span className="break-all text-sm font-medium text-tinta">{descricaoLinkPublico(linkPublico)}</span>
        </div>

        {linkPublico ? (
          <div className="grid gap-1 text-sm text-texto-suave">
            <p>{linkPublico.duracaoMinutos} minutos por solicitação pública.</p>
            <p>Atualizado em {formatarDataHora(linkPublico.atualizadoEm)}.</p>
            {linkPublico.requerRotacaoConfirmada ? (
              <p>A URL atual só volta a ficar copiável após nova rotação confirmada.</p>
            ) : null}
          </div>
        ) : null}

        {tiposAtendimento.length ? (
          <div className="grid max-w-xs gap-1">
            <Rotulo htmlFor="tipo-atendimento-rotacao">Duração ao rotacionar (opcional)</Rotulo>
            <Selecao
              id="tipo-atendimento-rotacao"
              value={tipoAtendimentoParaRotacao}
              onChange={(evento) => setTipoAtendimentoParaRotacao(evento.target.value)}
            >
              <option value="">Manter duração atual</option>
              {tiposAtendimento.map((tipo) => (
                <option key={tipo.id} value={tipo.id}>
                  {tipo.nome} · {tipo.duracaoMinutos} min
                </option>
              ))}
            </Selecao>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <Botao
            type="button"
            variante="primario"
            onClick={() => void rotacionarLink()}
            disabled={processandoSolicitacaoId === 'rotacionar-link'}
          >
            <RefreshCcw size={16} />
            Rotacionar link
          </Botao>
          <Botao type="button" onClick={() => void copiarLinkPublico()} disabled={!linkPublico?.urlPublicaDisponivel}>
            <Clipboard size={16} />
            Copiar link
          </Botao>
        </div>
      </CartaoConteudo>
    </Cartao>
  );
}
