'use client';

import { AreaTexto, Campo, Selecao } from '@/components/ui/campo';
import type { FormulaEnergeticaApi, MetodoMacrosManualApi } from '@/lib/plano-alimentar-api';
import type { AvaliacaoAntropometricaApi } from '@/lib/prontuario-api';
import { campoNumeroEdicao as valorNumericoEdicao, percentualParaBasisPointsEdicao, interpretarNumeroEdicao } from '@/lib/edicao-plano';
import { type FormularioPlano, formatarData } from './formulario-plano-alimentar';
import type { EstadoCoordenacaoAbasPlano } from '@/lib/coordenacao-abas-plano';

interface CalculoEnergeticoPlanoProps {
  edicaoEntreAbas: { estado: EstadoCoordenacaoAbasPlano; podeEditar: boolean; permiteEscrever: () => boolean; assumir: () => Promise<void>; pausarParaReconferencia: () => void | undefined; reiniciarEmConsulta: () => Promise<void>; revalidar: () => Promise<void>; };
  metaManual: boolean;
  formulario: FormularioPlano;
  atualizar: (mutacao: (atual: FormularioPlano) => FormularioPlano) => void;
  avaliacoes: AvaliacaoAntropometricaApi[];
  macrosPorPeso: boolean;
  somaMacros: number | undefined;
}

/** Fórmula, ajuste e distribuição dos macronutrientes. */
export function CalculoEnergeticoPlano({
  edicaoEntreAbas,
  metaManual,
  formulario,
  atualizar,
  avaliacoes,
  macrosPorPeso,
  somaMacros
}: CalculoEnergeticoPlanoProps) {
  return (
    <fieldset disabled={!edicaoEntreAbas.podeEditar} className="grid gap-4 rounded-md border border-linha bg-white p-4">
      <legend className="px-1 text-sm font-semibold text-tinta">Cálculo energético</legend>
      <p className="text-sm text-texto-suave">{metaManual ? 'Condição especial: a fórmula populacional não se aplica. Informe a meta manualmente e registre a justificativa clínica.' : 'Estimativa baseada em equação populacional. Revise os dados e a aplicabilidade antes de definir ou publicar uma meta.'}</p>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <label className="grid gap-1 text-xs font-semibold uppercase text-texto-suave">
          Avaliação antropométrica
          <Selecao value={formulario.avaliacaoAntropometricaId} onChange={(evento) => atualizar((atual) => ({ ...atual, avaliacaoAntropometricaId: evento.target.value }))} required>
            <option value="">Selecione</option>
            {avaliacoes.map((avaliacao) => <option key={avaliacao.id} value={avaliacao.id}>{formatarData(avaliacao.avaliadaEm)} - {avaliacao.medidas.pesoKg ?? '-'} kg / {avaliacao.medidas.alturaCm ?? '-'} cm</option>)}
          </Selecao>
        </label>
        {metaManual ? null : (
          <>
            <label className="grid gap-1 text-xs font-semibold uppercase text-texto-suave">
              Fórmula
              <Selecao value={formulario.formula} onChange={(evento) => atualizar((atual) => ({ ...atual, formula: evento.target.value as FormulaEnergeticaApi }))}>
                <option value="">Selecione</option>
                <option value="mifflin_st_jeor_1990">Mifflin-St Jeor (1990)</option>
                <option value="harris_benedict_revisada_1984">Harris-Benedict revisada (1984)</option>
                <option value="fao_oms_unu_1985">FAO/OMS/UNU (1985)</option>
              </Selecao>
            </label>
            <label className="grid gap-1 text-xs font-semibold uppercase text-texto-suave">
              Fator de atividade
              <Campo type="text" inputMode="decimal" maxLength={32} min="1.4" max="2.4" step="0.01" value={formulario.fatorAtividade} onChange={(evento) => atualizar((atual) => ({ ...atual, fatorAtividade: evento.target.value }))} required />
            </label>
            <label className="grid gap-1 text-xs font-semibold uppercase text-texto-suave">
              Ajuste energético (kcal)
              <Campo type="text" inputMode="decimal" maxLength={32} min="-10000" max="10000" step="1" value={formulario.ajusteEnergeticoKcal} onChange={(evento) => atualizar((atual) => ({ ...atual, ajusteEnergeticoKcal: evento.target.value }))} />
            </label>
          </>
        )}
        {metaManual ? (
          <label className="grid gap-1 text-xs font-semibold uppercase text-texto-suave">
            Método dos macronutrientes
            <Selecao value={formulario.metodoMacrosManual} onChange={(evento) => atualizar((atual) => ({ ...atual, metodoMacrosManual: evento.target.value as MetodoMacrosManualApi }))}>
              <option value="">Selecione</option>
              <option value="percentual">Percentual da meta energética</option>
              <option value="gramas_por_kg">Gramas por quilo (g/kg)</option>
            </Selecao>
          </label>
        ) : null}
        {metaManual && !macrosPorPeso ? (
          <label className="grid gap-1 text-xs font-semibold uppercase text-texto-suave">
            Meta energética (kcal)
            <Campo type="text" inputMode="decimal" maxLength={32} min="1" max="20000" step="1" value={formulario.metaEnergeticaManualKcal} onChange={(evento) => atualizar((atual) => ({ ...atual, metaEnergeticaManualKcal: evento.target.value }))} required />
          </label>
        ) : null}
      </div>
      {macrosPorPeso ? (
        <div className="grid gap-3 rounded-md bg-superficie p-3 sm:grid-cols-3">
          {([
            ['carboidratosGPorKg', 'Carboidratos (g/kg)'],
            ['proteinasGPorKg', 'Proteínas (g/kg)'],
            ['gordurasGPorKg', 'Gorduras (g/kg)']
          ] as const).map(([campo, rotulo]) => (
            <label key={campo} className="grid gap-1 text-xs font-semibold uppercase text-texto-suave">
              {rotulo}
              <Campo type="text" inputMode="decimal" maxLength={32} min="0" max="50" step="0.01" value={formulario[campo]} onChange={(evento) => atualizar((atual) => ({ ...atual, [campo]: evento.target.value }))} required />
            </label>
          ))}
          <p className="sm:col-span-3 text-sm text-texto-suave">A meta energética é calculada a partir dos gramas prescritos e do peso da avaliação selecionada.</p>
        </div>
      ) : (
        <div className="grid gap-3 rounded-md bg-superficie p-3 sm:grid-cols-3">
          {([
            ['carboidratosBasisPoints', 'Carboidratos (%)'],
            ['proteinasBasisPoints', 'Proteínas (%)'],
            ['gordurasBasisPoints', 'Gorduras (%)']
          ] as const).map(([campo, rotulo]) => (
            <label key={campo} className="grid gap-1 text-xs font-semibold uppercase text-texto-suave">
              {rotulo}
              <Campo type="text" inputMode="decimal" maxLength={32} min="0" max="100" step="0.01" value={formulario.percentuaisMacrosEdicao && Object.prototype.hasOwnProperty.call(formulario.percentuaisMacrosEdicao, campo) ? valorNumericoEdicao(formulario.percentuaisMacrosEdicao[campo]) : interpretarNumeroEdicao(formulario[campo]) === undefined ? formulario[campo] : Number(interpretarNumeroEdicao(formulario[campo])) / 100} onChange={(evento) => { const texto = evento.target.value; atualizar((atual) => ({ ...atual, [campo]: percentualParaBasisPointsEdicao(texto) ?? texto, percentuaisMacrosEdicao: { ...atual.percentuaisMacrosEdicao, [campo]: texto } })); }} required />
            </label>
          ))}
          <p className={`sm:col-span-3 text-sm font-medium ${somaMacros === 10000 ? 'text-sucesso-forte' : 'text-perigo'}`}>Total: {somaMacros === undefined ? 'Dados incompletos' : `${(somaMacros / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`}</p>
        </div>
      )}
      {metaManual ? null : (
        <label className="flex min-h-11 items-start gap-3 rounded-md border border-linha p-3 text-sm text-tinta">
          <input type="checkbox" className="mt-1 h-4 w-4 accent-primaria" checked={formulario.aplicabilidadeFormulaConfirmada} onChange={(evento) => atualizar((atual) => ({ ...atual, aplicabilidadeFormulaConfirmada: evento.target.checked }))} />
          <span>Revisei os dados da avaliação e confirmo a aplicabilidade da fórmula para este paciente.</span>
        </label>
      )}
      <label className="flex min-h-11 items-start gap-3 rounded-md border border-linha p-3 text-sm text-tinta">
        <input type="checkbox" className="mt-1 h-4 w-4 accent-primaria" checked={formulario.possuiCondicaoEspecial} onChange={(evento) => atualizar((atual) => ({ ...atual, possuiCondicaoEspecial: evento.target.checked }))} />
        <span>O paciente possui condição especial que exige justificativa clínica.</span>
      </label>
      {metaManual ? <label className="grid gap-1 text-xs font-semibold uppercase text-texto-suave">Justificativa da condição especial<AreaTexto value={formulario.justificativaCondicaoEspecial} onChange={(evento) => atualizar((atual) => ({ ...atual, justificativaCondicaoEspecial: evento.target.value }))} maxLength={2000} required /></label> : null}
    </fieldset>
  );
}
