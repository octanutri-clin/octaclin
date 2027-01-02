'use client';

import { FormEvent, type Dispatch, type SetStateAction } from 'react';
import { CheckSquare } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import type { CategoriaTarefaAcompanhamentoApi, PrioridadeTarefaAcompanhamentoApi } from '@/lib/prontuario-api';
import type { FormularioTarefa } from './apoio-prontuario';

interface FormularioNovaTarefaProps {
  registrarTarefa: (evento: FormEvent<HTMLFormElement>) => Promise<void>;
  formularioTarefa: FormularioTarefa;
  setFormularioTarefa: Dispatch<SetStateAction<FormularioTarefa>>;
  salvandoTarefa: boolean;
}

/** Tarefa ou orientação para acompanhar o paciente. */
export function FormularioNovaTarefa({ registrarTarefa, formularioTarefa, setFormularioTarefa, salvandoTarefa }: FormularioNovaTarefaProps) {
  return (
    <form onSubmit={registrarTarefa} className="grid gap-3 rounded-md border border-linha bg-white p-4">
      <div>
        <h2 className="text-base font-semibold text-tinta">Plano de acompanhamento</h2>
        <p className="mt-1 text-sm text-texto-suave">Prescreva metas, tarefas e check-ins para o paciente cumprir entre consultas.</p>
      </div>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_180px_180px_210px]">
        <label className="grid gap-1 text-xs font-semibold text-texto-suave">
          Título da tarefa
          <input
            className="h-10 rounded-md border border-linha px-3 text-sm font-normal text-tinta"
            value={formularioTarefa.titulo}
            onChange={(evento) => setFormularioTarefa((atual) => ({ ...atual, titulo: evento.target.value }))}
            required
            maxLength={180}
          />
        </label>
        <label className="grid gap-1 text-xs font-semibold text-texto-suave">
          Categoria da tarefa
          <select
            className="h-10 rounded-md border border-linha bg-white px-3 text-sm font-normal text-tinta"
            value={formularioTarefa.categoria}
            onChange={(evento) =>
              setFormularioTarefa((atual) => ({ ...atual, categoria: evento.target.value as CategoriaTarefaAcompanhamentoApi }))
            }
          >
            <option value="tarefa">Tarefa</option>
            <option value="meta">Meta</option>
            <option value="checkin">Check-in</option>
            <option value="orientacao">Orientação</option>
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-texto-suave">
          Prioridade da tarefa
          <select
            className="h-10 rounded-md border border-linha bg-white px-3 text-sm font-normal text-tinta"
            value={formularioTarefa.prioridade}
            onChange={(evento) =>
              setFormularioTarefa((atual) => ({ ...atual, prioridade: evento.target.value as PrioridadeTarefaAcompanhamentoApi }))
            }
          >
            <option value="baixa">Baixa</option>
            <option value="media">Média</option>
            <option value="alta">Alta</option>
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-texto-suave">
          Vencimento da tarefa
          <input
            className="h-10 rounded-md border border-linha px-3 text-sm font-normal text-tinta"
            type="datetime-local"
            value={formularioTarefa.vencimentoEm}
            onChange={(evento) => setFormularioTarefa((atual) => ({ ...atual, vencimentoEm: evento.target.value }))}
          />
        </label>
      </div>
      <label className="grid gap-1 text-xs font-semibold text-texto-suave">
        Descrição da tarefa
        <textarea
          className="min-h-[96px] rounded-md border border-linha px-3 py-2 text-sm font-normal text-tinta"
          value={formularioTarefa.descricao}
          onChange={(evento) => setFormularioTarefa((atual) => ({ ...atual, descricao: evento.target.value }))}
          maxLength={2000}
        />
      </label>
      {formularioTarefa.categoria === 'meta' ? (
        <label className="flex items-start gap-2 text-sm text-texto-suave">
          <input type="checkbox" checked={formularioTarefa.exibirNoProgresso}
            onChange={(evento) => setFormularioTarefa((atual) => ({ ...atual, exibirNoProgresso: evento.target.checked }))} />
          Destacar esta meta no progresso do paciente
        </label>
      ) : null}
      <div className="flex justify-end">
        <Botao type="submit" variante="primario" disabled={salvandoTarefa}>
          <CheckSquare size={16} />
          {salvandoTarefa ? 'Prescrevendo' : 'Prescrever tarefa'}
        </Botao>
      </div>
    </form>
  );
}
