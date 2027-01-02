/** Textos, formulários vazios e conversões do prontuário, sem tela. */
import type { TipoMaterialEducativoApi } from '@/lib/materiais-api';
import type { TipoMidiaMobile } from '@/lib/mobile-api';
import type {
  CategoriaTarefaAcompanhamentoApi,
  EventoProntuarioPacienteApi,
  EvolucaoClinicaApi,
  FaixaPrioridadeAcompanhamentoApi,
  PrioridadeTarefaAcompanhamentoApi,
  TarefaAcompanhamentoApi,
  TipoEventoProntuarioPaciente,
  TipoEvolucaoClinicaApi
} from '@/lib/prontuario-api';

export interface FormularioEvolucao {
  titulo: string;
  tipo: TipoEvolucaoClinicaApi;
  conteudo: string;
  /** PB-24 (Fase 275): consulta de origem, opcional. */
  consultaId: string;
}

export interface FormularioTarefa {
  titulo: string;
  categoria: CategoriaTarefaAcompanhamentoApi;
  prioridade: PrioridadeTarefaAcompanhamentoApi;
  vencimentoEm: string;
  descricao: string;
  exibirNoProgresso: boolean;
}

export interface FormularioMaterial {
  titulo: string;
  tipo: TipoMaterialEducativoApi;
  categoria: string;
  url: string;
  resumo: string;
  conteudo: string;
}

export interface FormularioEnvioMaterial {
  materialId: string;
  observacao: string;
}

export interface FiltrosHistorico {
  tipo?: TipoEventoProntuarioPaciente;
  inicio?: string;
  fim?: string;
  responsavelId?: string;
}

export const formularioEvolucaoInicial: FormularioEvolucao = {
  titulo: '',
  tipo: 'observacao',
  conteudo: '',
  consultaId: ''
};

export const formularioTarefaInicial: FormularioTarefa = {
  titulo: '',
  categoria: 'tarefa',
  prioridade: 'media',
  vencimentoEm: '',
  descricao: '',
  exibirNoProgresso: false
};

export const formularioMaterialInicial: FormularioMaterial = {
  titulo: '',
  tipo: 'link',
  categoria: '',
  url: '',
  resumo: '',
  conteudo: ''
};

export const formularioEnvioMaterialInicial: FormularioEnvioMaterial = {
  materialId: '',
  observacao: ''
};

export function formatarData(valor?: string) {
  if (!valor) return '-';
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return valor;
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'UTC' }).format(data);
}

export const ROTULO_DELTA_ANTROPOMETRICO: Record<string, { rotulo: string; unidade: string }> = {
  pesoKg: { rotulo: 'Peso', unidade: 'kg' },
  imc: { rotulo: 'IMC', unidade: '' },
  rcq: { rotulo: 'RCQ', unidade: '' },
  percentualGordura: { rotulo: 'Gordura corporal', unidade: '%' },
  massaGordaKg: { rotulo: 'Massa gorda', unidade: 'kg' },
  massaMagraKg: { rotulo: 'Massa magra', unidade: 'kg' }
};

export const ROTULO_TIPO_CONDUTA: Record<string, string> = {
  meta: 'Meta',
  orientacao: 'Orientação',
  suplemento: 'Suplemento',
  produto: 'Produto',
  formula_manipulada: 'Fórmula manipulada'
};

export function formatarDelta(valor: number, casas = 1) {
  return valor.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

/** Fase 265: "Risco" era o rotulo ambiguo; o valor efetivo pode vir de override humano. */
export function rotuloFaixaPrioridadeAcompanhamento(faixa: FaixaPrioridadeAcompanhamentoApi) {
  return { baixa: 'Baixa', media: 'Média', alta: 'Alta' }[faixa];
}

export function mapearEvolucaoParaEvento(evolucao: EvolucaoClinicaApi): EventoProntuarioPacienteApi {
  return {
    id: evolucao.id,
    tipo: 'evolucao_clinica',
    titulo: evolucao.titulo,
    descricao: evolucao.conteudo,
    data: evolucao.criadoEm,
    status: evolucao.tipo,
    origemId: evolucao.id,
    autorUsuarioId: evolucao.autorUsuarioId,
    metadados: { visibilidade: evolucao.visibilidade }
  };
}

export function mapearTarefaParaEvento(tarefa: TarefaAcompanhamentoApi): EventoProntuarioPacienteApi {
  return {
    id: tarefa.id,
    tipo: 'tarefa_acompanhamento',
    titulo: tarefa.titulo,
    descricao: tarefa.descricao,
    data: tarefa.vencimentoEm ?? tarefa.criadoEm,
    status: tarefa.status,
    origemId: tarefa.id,
    responsavelId: tarefa.profissionalId,
    metadados: { categoria: tarefa.categoria, prioridade: tarefa.prioridade, concluidoEm: tarefa.concluidoEm }
  };
}

export function formatarTamanho(bytes: string) {
  const valor = Number(bytes);
  if (!Number.isFinite(valor)) return '-';
  if (valor < 1024 * 1024) return `${Math.max(1, Math.round(valor / 1024))} KB`;
  return `${(valor / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
}

export function tipoMidiaDoArquivo(arquivo: File): TipoMidiaMobile {
  if (arquivo.type.startsWith('image/')) return 'imagem';
  if (arquivo.type === 'application/pdf') return 'documento';
  throw new Error('Selecione uma imagem JPEG, PNG, WebP ou um PDF.');
}

export const contagemCenariosNaoAplicados = (quantidade: number) =>
  quantidade === 1 ? '1 cenário não aplicado' : `${quantidade} cenários não aplicados`;
