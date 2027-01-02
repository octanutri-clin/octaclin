import { FolhaImpressao } from '@/components/ui/folha-impressao';
import type { AvaliacaoAntropometricaApi, EvolucaoClinicaApi } from '@/lib/prontuario-api';
import { formatarMetricaAntropometrica } from './metricas-antropometricas';
import { formatarDataHora } from './linha-do-tempo-prontuario';

const TIPOS: Record<EvolucaoClinicaApi['tipo'], string> = { observacao: 'Observação', consulta: 'Consulta', retorno: 'Retorno', ajuste_plano: 'Ajuste de plano' };

interface ResumoAtendimentoImpressoProps {
  evolucao: EvolucaoClinicaApi;
  /** Medidas registradas na mesma consulta, quando houver. */
  avaliacao?: AvaliacaoAntropometricaApi;
  paciente: { nome: string; nascimento: string; idade?: string };
  autor?: string;
  proximaConsulta?: string;
  aoTerminar: () => void;
}

/** Uma evolução e as medidas da mesma consulta, em papel, para uso da clínica. */
export function ResumoAtendimentoImpresso({ evolucao, avaliacao, paciente, autor, proximaConsulta, aoTerminar }: ResumoAtendimentoImpressoProps) {
  const medidas = avaliacao ? [
    avaliacao.medidas.pesoKg === undefined ? '' : `Peso ${formatarMetricaAntropometrica(avaliacao.medidas.pesoKg, 1)} kg`,
    avaliacao.resultado.imc === undefined ? '' : `IMC ${formatarMetricaAntropometrica(avaliacao.resultado.imc, 2)}`
  ].filter(Boolean) : [];
  return (
    <FolhaImpressao rotulo="Resumo do atendimento para impressão" aoTerminar={aoTerminar}>
      <h1 className="text-xl font-semibold">Resumo do atendimento</h1>
      <p className="mt-1 text-sm">Uso interno da clínica. Contém registro privado da equipe.</p>
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="font-semibold">Paciente</dt><dd className="break-words">{paciente.nome}</dd>
        <dt className="font-semibold">Nascimento</dt><dd>{paciente.nascimento}{paciente.idade ? ` (${paciente.idade})` : ''}</dd>
        <dt className="font-semibold">Registro</dt><dd>{formatarDataHora(evolucao.criadoEm)} · {TIPOS[evolucao.tipo] ?? evolucao.tipo}</dd>
        {autor ? <><dt className="font-semibold">Registrado por</dt><dd className="break-words">{autor}</dd></> : null}
        {medidas.length ? <><dt className="font-semibold">Medidas</dt><dd>{medidas.join(' · ')}</dd></> : null}
        {proximaConsulta ? <><dt className="font-semibold">Próxima consulta</dt><dd>{proximaConsulta}</dd></> : null}
      </dl>
      <h2 className="mt-5 break-words text-base font-semibold">{evolucao.titulo}</h2>
      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">{evolucao.conteudo}</p>
    </FolhaImpressao>
  );
}
