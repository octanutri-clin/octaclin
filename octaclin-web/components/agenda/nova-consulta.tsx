'use client';

import { FormEvent, type Dispatch, type SetStateAction, type RefObject } from 'react';
import { RefreshCcw, Save } from 'lucide-react';
import { ErroCampo } from '@/components/ui/erro-campo';
import { Botao } from '@/components/ui/botao';
import { AreaTexto, Campo, Rotulo, Selecao } from '@/components/ui/campo';
import { Modal } from '@/components/ui/modal';
import { PacienteResumo, ProfissionalResumo } from '@/lib/cadastros-api';
import {
  ModalidadeConsulta,
  FrequenciaConsultaRecorrente,
  PacoteSessaoApi,
  FormaPagamentoConsulta,
  ROTULOS_FORMA_PAGAMENTO
} from '@/lib/agenda-api';
import { FORMAS_PAGAMENTO, type FormularioAgenda } from './apoio-agenda';

interface NovaConsultaProps {
  modalCriarAberto: boolean;
  setModalCriarAberto: Dispatch<SetStateAction<boolean>>;
  salvar: (evento: FormEvent<HTMLFormElement>) => Promise<void>;
  erroCampo: { apontar: (campo: string, mensagem: string) => void; limpar: () => void; mensagem: (campo: string) => string | undefined; props: (campo: string) => { id: string; 'aria-invalid': true | undefined; 'aria-describedby': string | undefined; }; idMensagem: (campo: string) => string; };
  formulario: FormularioAgenda;
  selecionarPaciente: (pacienteId: string) => void;
  pacientesLista: PacienteResumo[];
  setFormulario: Dispatch<SetStateAction<FormularioAgenda>>;
  profissionaisLista: ProfissionalResumo[];
  repetirConsulta: boolean;
  setRepetirConsulta: Dispatch<SetStateAction<boolean>>;
  frequenciaRecorrencia: FrequenciaConsultaRecorrente;
  setFrequenciaRecorrencia: Dispatch<SetStateAction<FrequenciaConsultaRecorrente>>;
  criterioTerminoRecorrencia: 'contagem' | 'data';
  setCriterioTerminoRecorrencia: Dispatch<SetStateAction<'contagem' | 'data'>>;
  totalOcorrenciasRecorrencia: number;
  setTotalOcorrenciasRecorrencia: Dispatch<SetStateAction<number>>;
  terminaEmRecorrencia: string;
  setTerminaEmRecorrencia: Dispatch<SetStateAction<string>>;
  pacotesDisponiveis: PacoteSessaoApi[];
  carregar: (silencioso?: boolean) => Promise<void>;
  carregando: boolean;
  salvando: boolean;
  botaoAgendarRef: RefObject<HTMLButtonElement | null>;
}

/** Formulário de nova consulta. */
export function NovaConsulta({
  modalCriarAberto,
  setModalCriarAberto,
  salvar,
  erroCampo,
  formulario,
  selecionarPaciente,
  pacientesLista,
  setFormulario,
  profissionaisLista,
  repetirConsulta,
  setRepetirConsulta,
  frequenciaRecorrencia,
  setFrequenciaRecorrencia,
  criterioTerminoRecorrencia,
  setCriterioTerminoRecorrencia,
  totalOcorrenciasRecorrencia,
  setTotalOcorrenciasRecorrencia,
  terminaEmRecorrencia,
  setTerminaEmRecorrencia,
  pacotesDisponiveis,
  carregar,
  carregando,
  salvando,
  botaoAgendarRef
}: NovaConsultaProps) {
  return (
    <Modal
      aberto={modalCriarAberto}
      aoFechar={() => setModalCriarAberto(false)}
      titulo="Nova consulta"
      descricao="Cria a consulta e bloqueia o horário na agenda interna. Google e avisos são opcionais."
    >
      <form onSubmit={salvar} onChange={erroCampo.limpar}>
          <div className="grid gap-3">
            <label className="grid gap-1">
              <Rotulo>Paciente</Rotulo>
              <Selecao {...erroCampo.props('paciente')} value={formulario.pacienteId} onChange={(evento) => selecionarPaciente(evento.target.value)}>
                {pacientesLista.map((paciente) => (
                  <option key={paciente.id} value={paciente.id}>
                    {paciente.nome}
                  </option>
                ))}
              </Selecao>
            </label>
            <ErroCampo de={erroCampo} campo="paciente" />

            <label className="grid gap-1">
              <Rotulo>Profissional</Rotulo>
              <Selecao
                value={formulario.profissionalId}
                onChange={(evento) => setFormulario((atual) => ({ ...atual, profissionalId: evento.target.value }))}
              >
                {profissionaisLista.map((profissional) => (
                  <option key={profissional.id} value={profissional.id}>
                    {profissional.nome}
                  </option>
                ))}
              </Selecao>
            </label>

            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_120px]">
              <div className="grid content-start gap-1">
              <label className="grid gap-1">
                <Rotulo>Data e hora</Rotulo>
                <Campo
                  {...erroCampo.props('inicio')}
                  type="datetime-local"
                  value={formulario.inicioEm}
                  onChange={(evento) => setFormulario((atual) => ({ ...atual, inicioEm: evento.target.value }))}
                />
              </label>
              <ErroCampo de={erroCampo} campo="inicio" />
              </div>
              <label className="grid gap-1">
                <Rotulo>Duração</Rotulo>
                <Campo
                  type="number"
                  min={15}
                  max={480}
                  step={5}
                  value={formulario.duracaoMinutos}
                  onChange={(evento) =>
                    setFormulario((atual) => ({ ...atual, duracaoMinutos: Number(evento.target.value) || 50 }))
                  }
                />
              </label>
            </div>

            <div className="grid gap-3 rounded-md border border-linha bg-superficie px-3 py-2">
              <label className="flex items-center gap-2 text-sm text-texto-suave">
                <input
                  type="checkbox"
                  checked={repetirConsulta}
                  onChange={(evento) => setRepetirConsulta(evento.target.checked)}
                  className="h-4 w-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaria"
                />
                Repetir esta consulta
              </label>
              {repetirConsulta ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1">
                    <Rotulo>Frequência</Rotulo>
                    <Selecao
                      value={frequenciaRecorrencia}
                      onChange={(evento) => setFrequenciaRecorrencia(evento.target.value as FrequenciaConsultaRecorrente)}
                    >
                      <option value="semanal">Semanal</option>
                      <option value="diaria">Diária</option>
                    </Selecao>
                  </label>
                  <label className="grid gap-1">
                    <Rotulo>Repetir até</Rotulo>
                    <Selecao
                      value={criterioTerminoRecorrencia}
                      onChange={(evento) => setCriterioTerminoRecorrencia(evento.target.value as 'contagem' | 'data')}
                    >
                      <option value="contagem">Número de ocorrências</option>
                      <option value="data">Uma data final</option>
                    </Selecao>
                  </label>
                  {criterioTerminoRecorrencia === 'contagem' ? (
                    <label className="grid gap-1">
                      <Rotulo>Número de ocorrências</Rotulo>
                      <Campo
                        type="number"
                        min={2}
                        max={52}
                        value={totalOcorrenciasRecorrencia}
                        onChange={(evento) => setTotalOcorrenciasRecorrencia(Number(evento.target.value) || 2)}
                      />
                    </label>
                  ) : (
                    <div className="grid content-start gap-1">
                    <label className="grid gap-1">
                      <Rotulo>Até uma data</Rotulo>
                      <Campo
                        {...erroCampo.props('termino')}
                        type="date"
                        value={terminaEmRecorrencia}
                        onChange={(evento) => setTerminaEmRecorrencia(evento.target.value)}
                      />
                    </label>
                    <ErroCampo de={erroCampo} campo="termino" />
                    </div>
                  )}
                </div>
              ) : null}
              <p className="text-xs text-texto-suave">
                Cada ocorrência é criada de forma independente. Horários com conflito são pulados e reportados após
                o agendamento; no máximo 52 ocorrências por série.
              </p>
            </div>

            <label className="grid gap-1">
              <Rotulo>Modalidade</Rotulo>
              <Selecao
                value={formulario.modalidade}
                onChange={(evento) =>
                  setFormulario((atual) => ({ ...atual, modalidade: evento.target.value as ModalidadeConsulta }))
                }
              >
                <option value="presencial">Presencial</option>
                <option value="online">Online (teleconsulta)</option>
              </Selecao>
            </label>

            {formulario.modalidade === 'online' ? (
              <div className="grid gap-1">
                <label className="grid gap-1">
                  <Rotulo>Link da sala</Rotulo>
                  <Campo
                    type="url"
                    aria-describedby="ajuda-link-teleconsulta"
                    value={formulario.linkTeleconsulta}
                    onChange={(evento) =>
                      setFormulario((atual) => ({ ...atual, linkTeleconsulta: evento.target.value }))
                    }
                    placeholder="https://meet.google.com/abc-defg-hij"
                  />
                </label>
                <p id="ajuda-link-teleconsulta" className="text-xs text-texto-suave">
                  Cole o link do Meet, Zoom ou Whereby. O link fica visível para quem será atendido a partir de 1
                  hora antes e até 30 minutos depois do fim.
                </p>
              </div>
            ) : (
              <label className="grid gap-1">
                <Rotulo>Local</Rotulo>
                <Campo
                  value={formulario.local}
                  onChange={(evento) => setFormulario((atual) => ({ ...atual, local: evento.target.value }))}
                  placeholder="Consultorio ou endereço"
                />
              </label>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1">
                <Rotulo>Email</Rotulo>
                <Campo
                  type="email"
                  value={formulario.emailContato}
                  onChange={(evento) => setFormulario((atual) => ({ ...atual, emailContato: evento.target.value }))}
                  placeholder="paciente@email.com"
                />
              </label>
              <label className="grid gap-1">
                <Rotulo>WhatsApp</Rotulo>
                <Campo
                  value={formulario.whatsappContato}
                  onChange={(evento) => setFormulario((atual) => ({ ...atual, whatsappContato: evento.target.value }))}
                  placeholder="5511999999999"
                />
              </label>
            </div>

            {pacotesDisponiveis.length ? (
              <label className="grid gap-1">
                <Rotulo>Pacote de sessões</Rotulo>
                <Selecao
                  value={formulario.pacoteId}
                  onChange={(evento) => setFormulario((atual) => ({ ...atual, pacoteId: evento.target.value }))}
                >
                  <option value="">Consulta avulsa</option>
                  {pacotesDisponiveis.map((pacote) => (
                    <option key={pacote.id} value={pacote.id}>
                      {pacote.titulo} - {pacote.sessoesDisponiveis} de {pacote.sessoesContratadas} disponíveis
                    </option>
                  ))}
                </Selecao>
              </label>
            ) : null}

            <div className={`grid gap-3 sm:grid-cols-2 ${formulario.pacoteId ? 'hidden' : ''}`}>
              <label className="grid gap-1">
                <Rotulo>Valor da consulta</Rotulo>
                <Campo
                  inputMode="decimal"
                  value={formulario.valor}
                  onChange={(evento) => setFormulario((atual) => ({ ...atual, valor: evento.target.value }))}
                  placeholder="180,00"
                />
              </label>
              <label className="grid gap-1">
                <Rotulo>Forma de pagamento</Rotulo>
                <Selecao
                  value={formulario.formaPagamento}
                  onChange={(evento) =>
                    setFormulario((atual) => ({
                      ...atual,
                      formaPagamento: evento.target.value as FormaPagamentoConsulta | ''
                    }))
                  }
                >
                  <option value="">Definir depois</option>
                  {FORMAS_PAGAMENTO.map((forma) => (
                    <option key={forma} value={forma}>
                      {ROTULOS_FORMA_PAGAMENTO[forma]}
                    </option>
                  ))}
                </Selecao>
              </label>
            </div>

            <label className="grid gap-1">
              <Rotulo>Observações</Rotulo>
              <AreaTexto
                value={formulario.observacoes}
                onChange={(evento) => setFormulario((atual) => ({ ...atual, observacoes: evento.target.value }))}
                placeholder="Informações internas para o evento."
              />
            </label>

            <label className="flex min-h-10 items-center gap-2 rounded-md border border-linha bg-superficie px-3 py-2 text-sm text-texto-suave">
              <input
                type="checkbox"
                checked={formulario.enviarNotificacoes}
                onChange={(evento) => setFormulario((atual) => ({ ...atual, enviarNotificacoes: evento.target.checked }))}
                className="h-4 w-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaria"
              />
              Enviar e-mail e mensagem ao salvar
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Botao type="button" onClick={() => void carregar()} disabled={carregando || salvando}>
                <RefreshCcw size={16} />
                Atualizar
              </Botao>
              <Botao ref={botaoAgendarRef} type="submit" variante="primario" disabled={salvando || !pacientesLista.length}>
                <Save size={16} />
                {repetirConsulta ? 'Agendar série' : 'Agendar'}
              </Botao>
            </div>
          </div>
      </form>
    </Modal>
  );
}
