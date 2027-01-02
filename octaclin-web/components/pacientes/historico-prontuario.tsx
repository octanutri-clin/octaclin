'use client';

import Link from 'next/link';
import { FormEvent, type Dispatch, type SetStateAction } from 'react';
import { Stethoscope } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { LinhaDoTempoProntuario as LinhaDoTempo } from './linha-do-tempo-prontuario';
import { BarraCarregamento, EstadoFalha, EstadoVazio } from '@/components/ui/feedback';
import type { FalhaInterface } from '@/lib/erros-interface';
import type { ProfissionalResumo } from '@/lib/cadastros-api';
import type { EventoProntuarioPacienteApi, PaginaLinhaDoTempoProntuarioApi, TipoEventoProntuarioPaciente } from '@/lib/prontuario-api';
import type { FiltrosHistorico } from './apoio-prontuario';

interface HistoricoProntuarioProps {
  aplicarFiltrosHistorico: (evento: FormEvent<HTMLFormElement>) => void;
  tipoHistorico: TipoEventoProntuarioPaciente | 'todos';
  setTipoHistorico: Dispatch<SetStateAction<TipoEventoProntuarioPaciente | 'todos'>>;
  permissoes: string[];
  inicioHistorico: string;
  setInicioHistorico: Dispatch<SetStateAction<string>>;
  fimHistorico: string;
  setFimHistorico: Dispatch<SetStateAction<string>>;
  profissionais: ProfissionalResumo[];
  responsavelHistorico: string;
  setResponsavelHistorico: Dispatch<SetStateAction<string>>;
  carregandoHistorico: boolean;
  limparFiltrosHistorico: () => void;
  falhaHistorico: FalhaInterface | null;
  carregarHistorico: (cursor?: string, filtros?: FiltrosHistorico) => Promise<void>;
  paginaHistorico: PaginaLinhaDoTempoProntuarioApi | null;
  buscaHistorico: string;
  setBuscaHistorico: Dispatch<SetStateAction<string>>;
  eventosEncontrados: EventoProntuarioPacienteApi[];
  abrirDetalheEvento: (evento: EventoProntuarioPacienteApi) => void;
}

/** Linha do tempo: filtros, busca e eventos carregados. */
export function HistoricoProntuario({
  aplicarFiltrosHistorico,
  tipoHistorico,
  setTipoHistorico,
  permissoes,
  inicioHistorico,
  setInicioHistorico,
  fimHistorico,
  setFimHistorico,
  profissionais,
  responsavelHistorico,
  setResponsavelHistorico,
  carregandoHistorico,
  limparFiltrosHistorico,
  falhaHistorico,
  carregarHistorico,
  paginaHistorico,
  buscaHistorico,
  setBuscaHistorico,
  eventosEncontrados,
  abrirDetalheEvento
}: HistoricoProntuarioProps) {
  return (
    <section className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_280px]">
      <article className="grid gap-3">
        <div className="rounded-md border border-linha bg-white p-4">
          <h2 className="text-base font-semibold text-tinta">Linha do tempo clínica</h2>
          <p className="mt-1 text-sm text-texto-suave">Consultas, formulários, registros de hábitos, respostas e mensagens em ordem cronológica.</p>
        </div>
        <form onSubmit={aplicarFiltrosHistorico} className="grid gap-3 rounded-md border border-linha bg-white p-4 sm:grid-cols-2 xl:grid-cols-5">
          <label className="grid gap-1 text-xs font-semibold text-texto-suave">
            Tipo de evento
            <select className="h-10 rounded-md border border-linha bg-white px-3 text-sm font-normal text-tinta" value={tipoHistorico} onChange={(evento) => setTipoHistorico(evento.target.value as TipoEventoProntuarioPaciente | 'todos')}>
              <option value="todos">Todos os eventos</option>
              <option value="consulta">Consultas</option>
              <option value="formulario">Formulários enviados</option>
              <option value="resposta_formulario">Respostas de formulários</option>
              <option value="checkin_rapido">Registros de hábitos</option>
              <option value="mensagem">Mensagens</option>
              <option value="evolucao_clinica">Evoluções clínicas</option>
              <option value="tarefa_acompanhamento">Tarefas de acompanhamento</option>
              {permissoes.includes('planos_alimentares.ler') ? <option value="plano_alimentar_publicado">Planos alimentares publicados</option> : null}
              <option value="avaliacao_antropometrica">Avaliações antropométricas</option>
              <option value="documento_emitido">Documentos emitidos</option>
              <option value="anexo_confirmado">Anexos confirmados</option>
              <option value="exame_laboratorial">Exames laboratoriais</option>
              <option value="evolucao_fotografica">Evoluções fotográficas</option>
              {permissoes.includes('agenda.financeiro.ler') ? <option value="evento_financeiro">Eventos financeiros</option> : null}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-semibold text-texto-suave">
            A partir de
            <input className="h-10 rounded-md border border-linha px-3 text-sm font-normal text-tinta" type="date" value={inicioHistorico} onChange={(evento) => setInicioHistorico(evento.target.value)} />
          </label>
          <label className="grid gap-1 text-xs font-semibold text-texto-suave">
            Até
            <input className="h-10 rounded-md border border-linha px-3 text-sm font-normal text-tinta" type="date" value={fimHistorico} onChange={(evento) => setFimHistorico(evento.target.value)} />
          </label>
          {profissionais.length ? (
            <label className="grid gap-1 text-xs font-semibold text-texto-suave">
              Responsável
              <select className="h-10 rounded-md border border-linha bg-white px-3 text-sm font-normal text-tinta" value={responsavelHistorico} onChange={(evento) => setResponsavelHistorico(evento.target.value)}>
                <option value="">Todos os responsáveis</option>
                {profissionais.map((profissional) => <option key={profissional.id} value={profissional.id}>{profissional.nome}</option>)}
              </select>
            </label>
          ) : null}
          <div className="flex items-end gap-2">
            <Botao type="submit" variante="primario" disabled={carregandoHistorico}>Filtrar</Botao>
            <Botao type="button" variante="secundario" disabled={carregandoHistorico || (tipoHistorico === 'todos' && !inicioHistorico && !fimHistorico && !responsavelHistorico)} onClick={limparFiltrosHistorico}>Limpar</Botao>
          </div>
        </form>
        {falhaHistorico ? (
          <EstadoFalha
            titulo="Não foi possível carregar a linha do tempo"
            descricao={falhaHistorico.mensagem}
            codigoReferencia={falhaHistorico.requestId}
            aoTentarNovamente={falhaHistorico.recuperavel ? () => void carregarHistorico() : undefined}
            tentando={carregandoHistorico}
          />
        ) : (
          <>
            <BarraCarregamento visivel={carregandoHistorico && !paginaHistorico} rotulo="Carregando linha do tempo" />
            {paginaHistorico?.itens.length ? (
              <div className="grid gap-1">
                <label className="grid gap-1 text-xs font-semibold text-texto-suave sm:max-w-md">
                  Buscar nos eventos carregados
                  <input type="search" className="h-10 rounded-md border border-linha bg-white px-3 text-sm font-normal text-tinta" value={buscaHistorico} onChange={(evento) => setBuscaHistorico(evento.target.value)} placeholder="Título, descrição, tipo ou pessoa" />
                </label>
                <p role="status" className="text-xs text-texto-suave">
                  {buscaHistorico.trim() ? `${eventosEncontrados.length} de ${paginaHistorico.itens.length} eventos carregados.${paginaHistorico.proximoCursor ? ' Há eventos mais antigos ainda não carregados.' : ''}` : ''}
                </p>
              </div>
            ) : null}
            {buscaHistorico.trim() && paginaHistorico?.itens.length && !eventosEncontrados.length
              ? <EstadoVazio titulo="Nenhum evento encontrado" descricao="Tente outra palavra ou carregue eventos anteriores." />
              : <LinhaDoTempo eventos={eventosEncontrados} aoAbrirEvento={abrirDetalheEvento} profissionais={profissionais} />}
            {paginaHistorico?.proximoCursor ? (
              <div><Botao type="button" variante="secundario" disabled={carregandoHistorico} onClick={() => void carregarHistorico(paginaHistorico.proximoCursor)}>
                {carregandoHistorico ? 'Carregando eventos' : 'Carregar eventos anteriores'}
              </Botao></div>
            ) : null}
          </>
        )}
      </article>

      <aside className="grid h-fit gap-3 rounded-md border border-linha bg-white p-4">
        <div className="flex items-start gap-2">
          <Stethoscope size={18} className="mt-0.5 shrink-0 text-primaria" />
          <div>
            <h2 className="text-base font-semibold text-tinta">Atalhos do prontuário</h2>
            <p className="mt-1 text-sm text-texto-suave">Abra os módulos conectados para agir sobre o acompanhamento.</p>
          </div>
        </div>
        <Link className="text-sm font-medium text-primaria hover:underline" href="/agenda">
          Abrir agenda
        </Link>
        <Link className="text-sm font-medium text-primaria hover:underline" href="/questionarios">
          Abrir formulários
        </Link>
        <Link className="text-sm font-medium text-primaria hover:underline" href="/comunicacoes">
          Abrir comunicações
        </Link>
      </aside>
    </section>
  );
}
