'use client';

import type { Dispatch, SetStateAction } from 'react';
import { CheckCircle2, Clock, Mail, MessageCircle, XCircle } from 'lucide-react';
import { ErroCampo } from '@/components/ui/erro-campo';
import { Botao } from '@/components/ui/botao';
import { Cartao, CartaoCabecalho, CartaoConteudo } from '@/components/ui/cartao';
import { Campo, Rotulo, Selecao } from '@/components/ui/campo';
import { BarraCarregamento, EstadoVazio } from '@/components/ui/feedback';
import { SolicitacaoAgendaPublicaApi } from '@/lib/agendamento-publico-api';
import { PacienteResumo } from '@/lib/cadastros-api';
import { formatarDataHora } from './apoio-agenda';

interface SolicitacoesPendentesProps {
  solicitacoesPendentes: SolicitacaoAgendaPublicaApi[];
  carregando: boolean;
  erroCampo: { apontar: (campo: string, mensagem: string) => void; limpar: () => void; mensagem: (campo: string) => string | undefined; props: (campo: string) => { id: string; 'aria-invalid': true | undefined; 'aria-describedby': string | undefined; }; idMensagem: (campo: string) => string; };
  pacientesPorSolicitacao: Record<string, string>;
  setPacientesPorSolicitacao: Dispatch<SetStateAction<Record<string, string>>>;
  pacientesLista: PacienteResumo[];
  motivosRecusa: Record<string, string>;
  setMotivosRecusa: Dispatch<SetStateAction<Record<string, string>>>;
  processandoSolicitacaoId: string | null;
  aprovarSolicitacao: (solicitacao: SolicitacaoAgendaPublicaApi) => Promise<void>;
  recusarSolicitacao: (solicitacao: SolicitacaoAgendaPublicaApi) => Promise<void>;
}

/** Pedidos de horário que esperam a resposta da clínica. */
export function SolicitacoesPendentes({
  solicitacoesPendentes,
  carregando,
  erroCampo,
  pacientesPorSolicitacao,
  setPacientesPorSolicitacao,
  pacientesLista,
  motivosRecusa,
  setMotivosRecusa,
  processandoSolicitacaoId,
  aprovarSolicitacao,
  recusarSolicitacao
}: SolicitacoesPendentesProps) {
  return (
    <Cartao className="min-w-0">
      <CartaoCabecalho className="flex-col items-start sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold">Solicitações pendentes</h2>
          <p className="mt-1 text-sm text-texto-suave">{solicitacoesPendentes.length} aguardando decisão manual</p>
        </div>
        <BarraCarregamento visivel={carregando} rotulo="Atualizando solicitações" />
      </CartaoCabecalho>
      <CartaoConteudo>
        {solicitacoesPendentes.length ? (
          <div className="grid gap-3">
            {solicitacoesPendentes.map((solicitacao) => (
              <article key={solicitacao.id} className="rounded-lg border border-linha bg-superficie p-3">
                <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-sm font-semibold text-tinta">{solicitacao.nome}</h3>
                      <span className="rounded-md border border-primaria-suave bg-white px-2 py-1 text-xs font-medium text-primaria-forte">
                        {solicitacao.status}
                      </span>
                    </div>

                    <div className="mt-2 grid gap-1 text-sm text-texto-suave">
                      <p className="flex min-w-0 items-center gap-2">
                        <Clock size={15} className="shrink-0" />
                        <span>{formatarDataHora(solicitacao.inicioEm)}</span>
                      </p>
                      {solicitacao.email ? (
                        <p className="flex min-w-0 items-center gap-2">
                          <Mail size={15} className="shrink-0" />
                          <span className="truncate">{solicitacao.email}</span>
                        </p>
                      ) : null}
                      {solicitacao.whatsapp ? (
                        <p className="flex min-w-0 items-center gap-2">
                          <MessageCircle size={15} className="shrink-0" />
                          <span>{solicitacao.whatsapp}</span>
                        </p>
                      ) : null}
                      <p>Expira em {formatarDataHora(solicitacao.expiraEm)}</p>
                    </div>

                    {solicitacao.observacao ? <p className="mt-3 text-sm text-texto-suave">{solicitacao.observacao}</p> : null}
                  </div>

                  <div className="grid gap-3 xl:w-[320px]">
                    <label className="grid gap-1">
                      <Rotulo>Paciente para aprovar</Rotulo>
                      <Selecao
                        {...erroCampo.props(`aprovar-${solicitacao.id}`)}
                        aria-label="Paciente para aprovar"
                        value={pacientesPorSolicitacao[solicitacao.id] ?? ''}
                        onChange={(evento) => {
                          erroCampo.limpar();
                          setPacientesPorSolicitacao((atual) => ({
                            ...atual,
                            [solicitacao.id]: evento.target.value
                          }));
                        }}
                      >
                        <option value="">Selecione um paciente</option>
                        {pacientesLista.map((paciente) => (
                          <option key={paciente.id} value={paciente.id}>
                            {paciente.nome}
                          </option>
                        ))}
                      </Selecao>
                    </label>
                    <ErroCampo de={erroCampo} campo={`aprovar-${solicitacao.id}`} />

                    <label className="grid gap-1">
                      <Rotulo>Motivo da recusa</Rotulo>
                      <Campo
                        value={motivosRecusa[solicitacao.id] ?? ''}
                        onChange={(evento) =>
                          setMotivosRecusa((atual) => ({
                            ...atual,
                            [solicitacao.id]: evento.target.value
                          }))
                        }
                        placeholder="Opcional"
                      />
                    </label>

                    <div className="flex flex-wrap justify-end gap-2">
                      <Botao
                        type="button"
                        variante="primario"
                        disabled={!pacientesLista.length || !pacientesPorSolicitacao[solicitacao.id] || processandoSolicitacaoId === solicitacao.id}
                        onClick={() => void aprovarSolicitacao(solicitacao)}
                      >
                        <CheckCircle2 size={15} />
                        Aprovar solicitação
                      </Botao>
                      <Botao
                        type="button"
                        disabled={processandoSolicitacaoId === solicitacao.id}
                        onClick={() => void recusarSolicitacao(solicitacao)}
                      >
                        <XCircle size={15} />
                        Recusar solicitação
                      </Botao>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EstadoVazio
            titulo="Nenhuma solicitação pendente"
            descricao="Quando alguém usar o link público, a solicitação aparecerá aqui para aprovação manual."
          />
        )}
      </CartaoConteudo>
    </Cartao>
  );
}
