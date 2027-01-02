'use client';

import { FormEvent, type Dispatch, type SetStateAction } from 'react';
import { Save } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { formatarMetricaAntropometrica } from './metricas-antropometricas';
import { SeletorConsultaRecente } from './seletor-consulta-recente';
import type { AvaliacaoAntropometricaApi, TipoEvolucaoClinicaApi } from '@/lib/prontuario-api';
import type { FormularioEvolucao } from './apoio-prontuario';

interface FormularioNovaEvolucaoProps {
  registrarEvolucao: (evento: FormEvent<HTMLFormElement>) => Promise<void>;
  formularioEvolucao: FormularioEvolucao;
  setFormularioEvolucao: Dispatch<SetStateAction<FormularioEvolucao>>;
  avaliacaoDaConsulta: AvaliacaoAntropometricaApi | undefined;
  pacienteId: string;
  salvandoEvolucao: boolean;
}

/** Registro de uma nova evolução clínica. */
export function FormularioNovaEvolucao({
  registrarEvolucao,
  formularioEvolucao,
  setFormularioEvolucao,
  avaliacaoDaConsulta,
  pacienteId,
  salvandoEvolucao
}: FormularioNovaEvolucaoProps) {
  return (
    <form onSubmit={registrarEvolucao} className="grid gap-3 rounded-md border border-linha bg-white p-4">
      <div>
        <h2 className="text-base font-semibold text-tinta">Nova evolução clínica</h2>
        <p className="mt-1 text-sm text-texto-suave">Registro privado do profissional, salvo no histórico do paciente.</p>
      </div>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px]">
        <label className="grid gap-1 text-xs font-semibold text-texto-suave">
          Título da evolução
          <input
            className="h-10 rounded-md border border-linha px-3 text-sm font-normal text-tinta"
            value={formularioEvolucao.titulo}
            onChange={(evento) => setFormularioEvolucao((atual) => ({ ...atual, titulo: evento.target.value }))}
            required
            maxLength={180}
          />
        </label>
        <label className="grid gap-1 text-xs font-semibold text-texto-suave">
          Tipo da evolução
          <select
            className="h-10 rounded-md border border-linha bg-white px-3 text-sm font-normal text-tinta"
            value={formularioEvolucao.tipo}
            onChange={(evento) => setFormularioEvolucao((atual) => ({ ...atual, tipo: evento.target.value as TipoEvolucaoClinicaApi }))}
          >
            <option value="observacao">Observação</option>
            <option value="consulta">Consulta</option>
            <option value="retorno">Retorno</option>
            <option value="ajuste_plano">Ajuste de plano</option>
          </select>
        </label>
      </div>
      <label className="grid gap-1 text-xs font-semibold text-texto-suave">
        Conteúdo da evolução
        <textarea
          className="min-h-[112px] rounded-md border border-linha px-3 py-2 text-sm font-normal text-tinta"
          value={formularioEvolucao.conteudo}
          onChange={(evento) => setFormularioEvolucao((atual) => ({ ...atual, conteudo: evento.target.value }))}
          required
          minLength={3}
          maxLength={6000}
        />
      </label>
      {avaliacaoDaConsulta ? <div className="rounded-md border border-linha bg-superficie p-3 text-sm text-tinta">
        <p className="font-semibold">Medidas registradas nesta consulta</p>
        <p>Peso: {avaliacaoDaConsulta.medidas.pesoKg === undefined ? '-' : `${formatarMetricaAntropometrica(avaliacaoDaConsulta.medidas.pesoKg, 1)} kg`}
          {' · '}IMC: {avaliacaoDaConsulta.resultado.imc === undefined ? '-' : formatarMetricaAntropometrica(avaliacaoDaConsulta.resultado.imc, 2)}</p>
        <p className="text-xs text-texto-suave">Dados calculados na avaliação, somente leitura.</p>
      </div> : null}
      <SeletorConsultaRecente
        pacienteId={pacienteId}
        value={formularioEvolucao.consultaId}
        onChange={(consultaId) => setFormularioEvolucao((atual) => ({ ...atual, consultaId }))}
        disabled={salvandoEvolucao}
      />
      <div className="flex justify-end">
        <Botao type="submit" variante="primario" disabled={salvandoEvolucao}>
          <Save size={16} />
          {salvandoEvolucao ? 'Registrando' : 'Registrar evolução'}
        </Botao>
      </div>
    </form>
  );
}
