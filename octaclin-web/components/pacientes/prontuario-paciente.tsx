'use client';

import Link from 'next/link';
import type { Route } from 'next';
import { LinkRepresentantesProntuario, useAreaRestricoesDisponivel } from '@/components/equipe/link-representantes-prontuario';
import { RestricoesNoPlano } from '@/components/pacientes/restricoes-no-plano';
import { useRouter } from 'next/navigation';
import { FormEvent, type MouseEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeDollarSign,
  CalendarDays,
  CheckSquare,
  ClipboardList,
  Download,
  FileText,
  LinkIcon,
  MessageSquareText,
  Paperclip,
  RefreshCcw,
  Save,
  Send,
  ShieldCheck,
  Stethoscope,
  Trash2,
  UploadCloud,
  UserRound,
  Utensils
} from 'lucide-react';
import { Botao, classesBotao } from '@/components/ui/botao';
import { Abas } from '@/components/ui/abas';
import { RascunhosIa318 } from './rascunhos-ia318';
import { ResumoAntropometrico } from './resumo-antropometrico';
import { ResumoExamesForaFaixa } from './resumo-exames-fora-faixa';
import { LeituraLongitudinal } from './leitura-longitudinal';
import { formatarMetricaAntropometrica } from './metricas-antropometricas';
import { ModelosEvolucaoClinica } from './modelos-evolucao-clinica';
import { SeletorConsultaRecente } from './seletor-consulta-recente';
import type { ConsultaConcluidaOpcao } from './aba-documentos';
import { DialogoExportarFicha, podeExportarFicha } from './dialogo-exportar-ficha';
import { PerfilCadastroPaciente } from './perfil-cadastro-paciente';
import { SecaoPrioridadeAcompanhamento } from './prioridade-acompanhamento';
import type { CenariosGuardados } from './plano-alimentar-profissional';
import { parteSobDemanda } from '@/components/ui/parte-sob-demanda';
import type { SelecaoCalculoLocal } from '@/lib/plano-alimentar-api';
import { classeStatus, filtrarEventos, formatarDataHora, LinhaDoTempoProntuario as LinhaDoTempo } from './linha-do-tempo-prontuario';
import {
  abasProntuario,
  areaPorAba,
  areasProntuario,
  type AbaProntuario,
  type AreaProntuario
} from './estrutura-prontuario';
import { Aviso, AvisoRegiao, BarraCarregamento, EsqueletoPagina, EstadoFalha, EstadoPermissaoNegada, EstadoVazio } from '@/components/ui/feedback';
import { ModalConfirmacao } from '@/components/ui/modal';
import { FaixaAcoes } from '@/components/ui/faixa-acoes';
import { obterSessao } from '@/lib/auth-api';
import { classificarFalhaInterface, type FalhaInterface } from '@/lib/erros-interface';
import { useProtecaoAlteracoesNaoSalvas } from '@/lib/usar-protecao-alteracoes-nao-salvas';
import { listarProfissionais, obterProfissional, type ProfissionalResumo } from '@/lib/cadastros-api';
import {
  criarMaterial,
  enviarMaterialPaciente,
  listarMateriais,
  listarMateriaisPaciente,
  type EnvioMaterialPacienteApi,
  type MaterialEducativoApi,
  type TipoMaterialEducativoApi
} from '@/lib/materiais-api';
import {
  confirmarUploadMidia,
  excluirArquivoMidia,
  listarArquivosMidia,
  obterAcessoArquivoMidia,
  solicitarUploadMidia,
  type ArquivoMidiaApi,
  type CategoriaAnexoClinico,
  type TipoMidiaMobile
} from '@/lib/mobile-api';
import {
  criarEvolucaoClinica,
  criarTarefaAcompanhamento,
  atualizarTarefaAcompanhamento,
  listarAvaliacoesAntropometricas,
  listarEvolucoesClinicas,
  listarLinhaDoTempoPaginada,
  listarTarefasAcompanhamento,
  obterPrioridadeAcompanhamento,
  obterProntuarioPaciente,
  type AvaliacaoAntropometricaApi,
  type CategoriaTarefaAcompanhamentoApi,
  type EventoProntuarioPacienteApi,
  type EvolucaoClinicaApi,
  type FaixaPrioridadeAcompanhamentoApi,
  type PaginaLinhaDoTempoProntuarioApi,
  type PrioridadeAcompanhamentoApi,
  type PrioridadeTarefaAcompanhamentoApi,
  type ProntuarioPacienteApi,
  type TarefaAcompanhamentoApi,
  type TipoEventoProntuarioPaciente,
  type TipoEvolucaoClinicaApi
} from '@/lib/prontuario-api';
import { dataCivilDeHoje } from '@/lib/data-civil';
import { descreverIdade } from '@/lib/idade';

/** As abas pesadas são arquivos separados: o resumo abre sem esperar o editor do plano. */
const AbaRestricoes = parteSobDemanda('as restrições', () => import('./aba-restricoes').then((parte) => parte.AbaRestricoes));
const AbaAntropometria = parteSobDemanda('a antropometria', () => import('./aba-antropometria').then((parte) => parte.AbaAntropometria));
const AbaExamesLaboratoriais = parteSobDemanda('os exames', () => import('./aba-exames-laboratoriais').then((parte) => parte.AbaExamesLaboratoriais));
const AbaEvolucaoFotografica = parteSobDemanda('a evolução fotográfica', () => import('./aba-evolucao-fotografica').then((parte) => parte.AbaEvolucaoFotografica));
const AbaCondutasTerapeuticas = parteSobDemanda('as condutas', () => import('./aba-condutas-terapeuticas').then((parte) => parte.AbaCondutasTerapeuticas));
const AbaDocumentos = parteSobDemanda('os documentos', () => import('./aba-documentos').then((parte) => parte.AbaDocumentos));
const PlanoAlimentarProfissional = parteSobDemanda('o plano alimentar', () => import('./plano-alimentar-profissional').then((parte) => parte.PlanoAlimentarProfissional));
const ABAS_SOB_DEMANDA = [PlanoAlimentarProfissional, AbaDocumentos, AbaCondutasTerapeuticas, AbaEvolucaoFotografica, AbaExamesLaboratoriais, AbaAntropometria, AbaRestricoes];

/** Ida e volta entre o plano alimentar e a aba "Restrições"; `null` quando a pessoa chegou por outro caminho. */
type CaminhoRestricoes = 'titulo' | 'paraConferir' | 'volta' | null;

interface FormularioEvolucao {
  titulo: string;
  tipo: TipoEvolucaoClinicaApi;
  conteudo: string;
  /** PB-24 (Fase 275): consulta de origem, opcional. */
  consultaId: string;
}

interface FormularioTarefa {
  titulo: string;
  categoria: CategoriaTarefaAcompanhamentoApi;
  prioridade: PrioridadeTarefaAcompanhamentoApi;
  vencimentoEm: string;
  descricao: string;
  exibirNoProgresso: boolean;
}

interface FormularioMaterial {
  titulo: string;
  tipo: TipoMaterialEducativoApi;
  categoria: string;
  url: string;
  resumo: string;
  conteudo: string;
}

interface FormularioEnvioMaterial {
  materialId: string;
  observacao: string;
}

interface FiltrosHistorico {
  tipo?: TipoEventoProntuarioPaciente;
  inicio?: string;
  fim?: string;
  responsavelId?: string;
}

const formularioEvolucaoInicial: FormularioEvolucao = {
  titulo: '',
  tipo: 'observacao',
  conteudo: '',
  consultaId: ''
};

const formularioTarefaInicial: FormularioTarefa = {
  titulo: '',
  categoria: 'tarefa',
  prioridade: 'media',
  vencimentoEm: '',
  descricao: '',
  exibirNoProgresso: false
};

const formularioMaterialInicial: FormularioMaterial = {
  titulo: '',
  tipo: 'link',
  categoria: '',
  url: '',
  resumo: '',
  conteudo: ''
};

const formularioEnvioMaterialInicial: FormularioEnvioMaterial = {
  materialId: '',
  observacao: ''
};

function formatarData(valor?: string) {
  if (!valor) return '-';
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return valor;
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'UTC' }).format(data);
}

const ROTULO_DELTA_ANTROPOMETRICO: Record<string, { rotulo: string; unidade: string }> = {
  pesoKg: { rotulo: 'Peso', unidade: 'kg' },
  imc: { rotulo: 'IMC', unidade: '' },
  rcq: { rotulo: 'RCQ', unidade: '' },
  percentualGordura: { rotulo: 'Gordura corporal', unidade: '%' },
  massaGordaKg: { rotulo: 'Massa gorda', unidade: 'kg' },
  massaMagraKg: { rotulo: 'Massa magra', unidade: 'kg' }
};

const ROTULO_TIPO_CONDUTA: Record<string, string> = {
  meta: 'Meta',
  orientacao: 'Orientação',
  suplemento: 'Suplemento',
  produto: 'Produto',
  formula_manipulada: 'Fórmula manipulada'
};

function formatarDelta(valor: number, casas = 1) {
  return valor.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

function DeltaAntropometricoLista({ titulo, deltas }: { titulo: string; deltas: ProntuarioPacienteApi['resumo']['leituraClinica']['deltaUltimaAvaliacao'] }) {
  return (
    <div className="border-l-2 border-primaria pl-3">
      <dt className="text-xs font-semibold text-texto-suave">{titulo}</dt>
      {deltas.length ? (
        <dd className="mt-1 grid gap-1">
          {deltas.map((delta) => {
            const meta = ROTULO_DELTA_ANTROPOMETRICO[delta.campo] ?? { rotulo: delta.campo, unidade: '' };
            const sinal = delta.variacao > 0 ? '+' : '';
            return (
              <p key={delta.campo} className="text-sm font-medium text-tinta">
                {meta.rotulo}: {sinal}{formatarDelta(delta.variacao)} {meta.unidade}
              </p>
            );
          })}
        </dd>
      ) : (
        <dd className="mt-1 text-sm text-texto-suave">Sem avaliações suficientes para comparar.</dd>
      )}
    </div>
  );
}

/** Fase 265: "Risco" era o rotulo ambiguo; o valor efetivo pode vir de override humano. */
function rotuloFaixaPrioridadeAcompanhamento(faixa: FaixaPrioridadeAcompanhamentoApi) {
  return { baixa: 'Baixa', media: 'Média', alta: 'Alta' }[faixa];
}

function mapearEvolucaoParaEvento(evolucao: EvolucaoClinicaApi): EventoProntuarioPacienteApi {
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

function mapearTarefaParaEvento(tarefa: TarefaAcompanhamentoApi): EventoProntuarioPacienteApi {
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

function formatarTamanho(bytes: string) {
  const valor = Number(bytes);
  if (!Number.isFinite(valor)) return '-';
  if (valor < 1024 * 1024) return `${Math.max(1, Math.round(valor / 1024))} KB`;
  return `${(valor / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
}

function tipoMidiaDoArquivo(arquivo: File): TipoMidiaMobile {
  if (arquivo.type.startsWith('image/')) return 'imagem';
  if (arquivo.type === 'application/pdf') return 'documento';
  throw new Error('Selecione uma imagem JPEG, PNG, WebP ou um PDF.');
}

const contagemCenariosNaoAplicados = (quantidade: number) =>
  quantidade === 1 ? '1 cenário não aplicado' : `${quantidade} cenários não aplicados`;

export function ProntuarioPaciente({ pacienteId }: { pacienteId: string }) {
  return <ProntuarioPacienteConteudo key={pacienteId} pacienteId={pacienteId} />;
}

function ProntuarioPacienteConteudo({ pacienteId }: { pacienteId: string }) {
  const [selecoesCalculo, setSelecoesCalculo] = useState<SelecaoCalculoLocal[]>([]);
  const [caminhoRestricoes, setCaminhoRestricoes] = useState<CaminhoRestricoes>(null);
  const [dados, setDados] = useState<ProntuarioPacienteApi | null>(null);
  const [buscaHistorico, setBuscaHistorico] = useState('');
  const [paginaHistorico, setPaginaHistorico] = useState<PaginaLinhaDoTempoProntuarioApi | null>(null);
  const [materiais, setMateriais] = useState<MaterialEducativoApi[]>([]);
  const [materiaisPaciente, setMateriaisPaciente] = useState<EnvioMaterialPacienteApi[]>([]);
  const [anexos, setAnexos] = useState<ArquivoMidiaApi[]>([]);
  const [evolucoesClinicas, setEvolucoesClinicas] = useState<EvolucaoClinicaApi[]>([]);
  const [tarefasAcompanhamento, setTarefasAcompanhamento] = useState<TarefaAcompanhamentoApi[]>([]);
  const [profissionais, setProfissionais] = useState<ProfissionalResumo[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [carregandoMateriais, setCarregandoMateriais] = useState(false);
  const [materiaisSolicitados, setMateriaisSolicitados] = useState(false);
  const [materiaisCarregados, setMateriaisCarregados] = useState(false);
  const [carregandoAnexos, setCarregandoAnexos] = useState(false);
  const [anexosSolicitados, setAnexosSolicitados] = useState(false);
  const [anexosCarregados, setAnexosCarregados] = useState(false);
  const [carregandoEvolucoes, setCarregandoEvolucoes] = useState(false);
  const [evolucoesSolicitadas, setEvolucoesSolicitadas] = useState(false);
  const [evolucoesCarregadas, setEvolucoesCarregadas] = useState(false);
  const [avaliacoesAntropometricas, setAvaliacoesAntropometricas] = useState<AvaliacaoAntropometricaApi[]>([]);
  const [carregandoTarefas, setCarregandoTarefas] = useState(false);
  const [tarefasSolicitadas, setTarefasSolicitadas] = useState(false);
  const [tarefasCarregadas, setTarefasCarregadas] = useState(false);
  const [carregandoProfissionais, setCarregandoProfissionais] = useState(false);
  const [profissionaisCarregados, setProfissionaisCarregados] = useState(false);
  const [carregandoHistorico, setCarregandoHistorico] = useState(false);
  const [salvandoEvolucao, setSalvandoEvolucao] = useState(false);
  const [salvandoTarefa, setSalvandoTarefa] = useState(false);
  const [salvandoMaterial, setSalvandoMaterial] = useState(false);
  const [enviandoMaterial, setEnviandoMaterial] = useState(false);
  const [enviandoAnexo, setEnviandoAnexo] = useState(false);
  const [excluindoAnexo, setExcluindoAnexo] = useState(false);
  const [arquivoAnexo, setArquivoAnexo] = useState<File | null>(null);
  const [categoriaAnexo, setCategoriaAnexo] = useState<CategoriaAnexoClinico>('exame');
  const [consultaVinculadaId, setConsultaVinculadaId] = useState('');
  const [filtroCategoriaAnexo, setFiltroCategoriaAnexo] = useState<CategoriaAnexoClinico | 'todas'>('todas');
  const [anexoParaExcluir, setAnexoParaExcluir] = useState<ArquivoMidiaApi | null>(null);
  const [falhaCarregamento, setFalhaCarregamento] = useState<FalhaInterface | null>(null);
  const [falhaMateriais, setFalhaMateriais] = useState<FalhaInterface | null>(null);
  const [falhaAnexos, setFalhaAnexos] = useState<FalhaInterface | null>(null);
  const [falhaEvolucoes, setFalhaEvolucoes] = useState<FalhaInterface | null>(null);
  const [falhaTarefas, setFalhaTarefas] = useState<FalhaInterface | null>(null);
  const [falhaHistorico, setFalhaHistorico] = useState<FalhaInterface | null>(null);
  const [falhaAcao, setFalhaAcao] = useState<FalhaInterface | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);
  const [exportandoFicha, setExportandoFicha] = useState(false);
  const [formularioEvolucao, setFormularioEvolucao] = useState<FormularioEvolucao>(formularioEvolucaoInicial);
  const [formularioTarefa, setFormularioTarefa] = useState<FormularioTarefa>(formularioTarefaInicial);
  const [formularioMaterial, setFormularioMaterial] = useState<FormularioMaterial>(formularioMaterialInicial);
  const [materialBaseId, setMaterialBaseId] = useState('');
  const [formularioEnvioMaterial, setFormularioEnvioMaterial] = useState<FormularioEnvioMaterial>(formularioEnvioMaterialInicial);
  const [abaAtiva, setAbaAtiva] = useState<AbaProntuario>('resumo');
  const [historicoSolicitado, setHistoricoSolicitado] = useState(false);
  const [agora, setAgora] = useState<number | null>(null);
  const [tipoHistorico, setTipoHistorico] = useState<TipoEventoProntuarioPaciente | 'todos'>('todos');
  const [inicioHistorico, setInicioHistorico] = useState('');
  const [fimHistorico, setFimHistorico] = useState('');
  const [responsavelHistorico, setResponsavelHistorico] = useState('');
  const [areaAtiva, setAreaAtiva] = useState<AreaProntuario>('resumo');
  const [planoAlimentarNaoSalvo, setPlanoAlimentarNaoSalvo] = useState(false);
  const [formularioDaAbaNaoSalvo, setFormularioDaAbaNaoSalvo] = useState(false);
  // NUX-01: os cenários não aplicados sobrevivem à troca de aba do mesmo paciente; só em memória.
  const [cenariosGuardados, setCenariosGuardados] = useState<CenariosGuardados | null>(null);
  const salvarPlanoAlimentarRef = useRef<(() => Promise<boolean>) | null>(null);
  const [salvandoPlanoAntesDaSaida, setSalvandoPlanoAntesDaSaida] = useState(false);
  const [erroSalvarPlanoAntesDaSaida, setErroSalvarPlanoAntesDaSaida] = useState<string | null>(null);
  const registrarSalvamentoRascunho = useCallback((salvar: (() => Promise<boolean>) | null) => {
    salvarPlanoAlimentarRef.current = salvar;
  }, []);
  const [permissoes, setPermissoes] = useState<string[]>([]);
  const [papel, setPapel] = useState<string | null>(null);
  const [sessaoCarregada, setSessaoCarregada] = useState(false);
  const [deepLinkAplicado, setDeepLinkAplicado] = useState(false);
  const [saidaPendente, setSaidaPendente] = useState<
    | { tipo: 'voltar' }
    | { tipo: 'agenda'; consultaId?: string; financeiro?: boolean }
    | { tipo: 'aba'; id: AbaProntuario }
    | { tipo: 'representantes' }
    | null
  >(null);
  const requisicaoHistorico = useRef<AbortController | null>(null);
  const responsavelSolicitadoId = useRef<string | null>(null);
  const router = useRouter();
  const [prioridadeAcompanhamento, setPrioridadeAcompanhamento] = useState<PrioridadeAcompanhamentoApi | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setFalhaCarregamento(null);
    try {
      const prontuario = await obterProntuarioPaciente(pacienteId);
      setDados(prontuario);
    } catch (erroAtual) {
      setFalhaCarregamento(classificarFalhaInterface(erroAtual, 'Não foi possível carregar o prontuário.'));
    } finally {
      setCarregando(false);
    }
  }, [pacienteId]);

  const carregarPrioridadeAcompanhamento = useCallback(async () => {
    try {
      setPrioridadeAcompanhamento(await obterPrioridadeAcompanhamento(pacienteId));
    } catch {
      setPrioridadeAcompanhamento(null);
    }
  }, [pacienteId]);

  const carregarMateriais = useCallback(async () => {
    setCarregandoMateriais(true);
    setFalhaMateriais(null);
    try {
      const [biblioteca, enviados] = await Promise.all([
        listarMateriais(),
        listarMateriaisPaciente(pacienteId)
      ]);
      setMateriais(biblioteca);
      setMateriaisPaciente(enviados);
      setFormularioEnvioMaterial((atual) => ({
        ...atual,
        materialId: atual.materialId || biblioteca[0]?.id || ''
      }));
      setMateriaisCarregados(true);
    } catch (erroAtual) {
      setFalhaMateriais(classificarFalhaInterface(erroAtual, 'Não foi possível carregar os materiais.'));
    } finally {
      setCarregandoMateriais(false);
    }
  }, [pacienteId]);

  const carregarAnexos = useCallback(async () => {
    setCarregandoAnexos(true);
    setFalhaAnexos(null);
    try {
      setAnexos(await listarArquivosMidia(pacienteId));
      setAnexosCarregados(true);
    } catch (erroAtual) {
      setFalhaAnexos(classificarFalhaInterface(erroAtual, 'Não foi possível carregar os anexos.'));
    } finally {
      setCarregandoAnexos(false);
    }
  }, [pacienteId]);

  const carregarEvolucoes = useCallback(async () => {
    setCarregandoEvolucoes(true);
    setFalhaEvolucoes(null);
    try {
      setEvolucoesClinicas(await listarEvolucoesClinicas(pacienteId));
      setEvolucoesCarregadas(true);
    } catch (erroAtual) {
      setFalhaEvolucoes(classificarFalhaInterface(erroAtual, 'Não foi possível carregar as evoluções clínicas.'));
    } finally {
      setCarregandoEvolucoes(false);
    }
    // Recurso independente: exibe somente a medida vinculada a consulta selecionada.
    try {
      const serie = await listarAvaliacoesAntropometricas(pacienteId);
      setAvaliacoesAntropometricas(serie.avaliacoes);
    } catch {
      setAvaliacoesAntropometricas([]);
    }
  }, [pacienteId]);

  const avaliacaoDaConsulta = formularioEvolucao.consultaId
    ? avaliacoesAntropometricas.find((avaliacao) => avaliacao.consultaId === formularioEvolucao.consultaId)
    : undefined;

  const carregarTarefas = useCallback(async () => {
    setCarregandoTarefas(true);
    setFalhaTarefas(null);
    try {
      setTarefasAcompanhamento(await listarTarefasAcompanhamento(pacienteId));
      setTarefasCarregadas(true);
    } catch (erroAtual) {
      setFalhaTarefas(classificarFalhaInterface(erroAtual, 'Não foi possível carregar as tarefas de acompanhamento.'));
    } finally {
      setCarregandoTarefas(false);
    }
  }, [pacienteId]);

  const carregarProfissionais = useCallback(async () => {
    if (!permissoes.includes('profissionais.ler')) {
      setProfissionais([]);
      setProfissionaisCarregados(true);
      return;
    }
    setCarregandoProfissionais(true);
    try {
      const primeira = await listarProfissionais({ pagina: 1, limite: 100 });
      const todos: ProfissionalResumo[] = [...primeira.itens];
      if (primeira.itens.length > 0 && todos.length < primeira.total) {
        // As paginas 2+ nao dependem umas das outras -- so a primeira
        // informa quantas existem (`total`). Buscar em paralelo, e nao numa
        // cascata sequencial de ate 19 idas e vindas, e o unico motivo pelo
        // qual esta funcao muda de um `for` com `await` por iteracao.
        const totalPaginas = Math.min(20, Math.ceil(primeira.total / 100));
        const restantes = await Promise.all(
          Array.from({ length: totalPaginas - 1 }, (_, indice) => listarProfissionais({ pagina: indice + 2, limite: 100 }))
        );
        for (const resposta of restantes) todos.push(...resposta.itens);
      }
      setProfissionais(todos);
    } catch {
      setProfissionais([]);
    } finally {
      setProfissionaisCarregados(true);
      setCarregandoProfissionais(false);
    }
  }, [permissoes]);

  const filtrosHistorico = useMemo<FiltrosHistorico>(
    () => ({
      tipo: tipoHistorico === 'todos' ? undefined : tipoHistorico,
      inicio: inicioHistorico ? `${inicioHistorico}T00:00:00.000Z` : undefined,
      fim: fimHistorico ? `${fimHistorico}T23:59:59.999Z` : undefined,
      responsavelId: responsavelHistorico || undefined
    }),
    [fimHistorico, inicioHistorico, responsavelHistorico, tipoHistorico]
  );

  const carregarHistorico = useCallback(async (
    cursor?: string,
    filtros = filtrosHistorico
  ) => {
    requisicaoHistorico.current?.abort();
    const controlador = new AbortController();
    requisicaoHistorico.current = controlador;
    setCarregandoHistorico(true);
    setFalhaHistorico(null);
    try {
      const pagina = await listarLinhaDoTempoPaginada(pacienteId, {
        cursor,
        limite: 20,
        ...filtros,
        signal: controlador.signal
      });
      setPaginaHistorico((anterior) =>
        cursor && anterior
          ? { ...pagina, itens: [...anterior.itens, ...pagina.itens] }
          : pagina
      );
    } catch (erroAtual) {
      if (erroAtual instanceof DOMException && erroAtual.name === 'AbortError') return;
      setFalhaHistorico(classificarFalhaInterface(erroAtual, 'Não foi possível carregar a linha do tempo.'));
    } finally {
      if (requisicaoHistorico.current === controlador) {
        requisicaoHistorico.current = null;
        setCarregandoHistorico(false);
      }
    }
  }, [filtrosHistorico, pacienteId]);

  async function registrarEvolucao(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setSalvandoEvolucao(true);
    setFalhaAcao(null);
    setSucesso(null);
    try {
      await criarEvolucaoClinica(pacienteId, {
        titulo: formularioEvolucao.titulo.trim(),
        conteudo: formularioEvolucao.conteudo.trim(),
        tipo: formularioEvolucao.tipo,
        visibilidade: 'privada',
        consultaId: formularioEvolucao.consultaId || undefined
      });
      setFormularioEvolucao(formularioEvolucaoInicial);
      setSucesso('Evolução clínica registrada.');
      const [evolucoesAtualizadas] = await Promise.all([listarEvolucoesClinicas(pacienteId), carregar()]);
      setEvolucoesClinicas(evolucoesAtualizadas);
      setEvolucoesCarregadas(true);
    } catch (erroAtual) {
      setFalhaAcao(classificarFalhaInterface(erroAtual, 'Não foi possível registrar a evolução clínica.'));
    } finally {
      setSalvandoEvolucao(false);
    }
  }

  async function registrarTarefa(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setSalvandoTarefa(true);
    setFalhaAcao(null);
    setSucesso(null);
    try {
      await criarTarefaAcompanhamento(pacienteId, {
        titulo: formularioTarefa.titulo.trim(),
        descricao: formularioTarefa.descricao.trim() || undefined,
        categoria: formularioTarefa.categoria,
        prioridade: formularioTarefa.prioridade,
        exibirNoProgresso: formularioTarefa.categoria === 'meta' && formularioTarefa.exibirNoProgresso,
        vencimentoEm: formularioTarefa.vencimentoEm ? new Date(formularioTarefa.vencimentoEm).toISOString() : undefined
      });
      setFormularioTarefa(formularioTarefaInicial);
      setSucesso('Tarefa de acompanhamento prescrita.');
      const [tarefasAtualizadas] = await Promise.all([listarTarefasAcompanhamento(pacienteId), carregar()]);
      setTarefasAcompanhamento(tarefasAtualizadas);
      setTarefasCarregadas(true);
    } catch (erroAtual) {
      setFalhaAcao(classificarFalhaInterface(erroAtual, 'Não foi possível prescrever a tarefa de acompanhamento.'));
    } finally {
      setSalvandoTarefa(false);
    }
  }

  async function registrarMaterial(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setSalvandoMaterial(true);
    setFalhaAcao(null);
    setSucesso(null);
    try {
      const material = await criarMaterial({
        titulo: formularioMaterial.titulo.trim(),
        tipo: formularioMaterial.tipo,
        categoria: formularioMaterial.categoria.trim() || undefined,
        url: formularioMaterial.url.trim() || undefined,
        resumo: formularioMaterial.resumo.trim() || undefined,
        conteudo: formularioMaterial.conteudo.trim() || undefined
      });
      setFormularioMaterial(formularioMaterialInicial);
      setMaterialBaseId('');
      setFormularioEnvioMaterial((atual) => ({ ...atual, materialId: material.id }));
      setSucesso('Material salvo na biblioteca.');
      setMateriais(await listarMateriais());
    } catch (erroAtual) {
      setFalhaAcao(classificarFalhaInterface(erroAtual, 'Não foi possível salvar o material.'));
    } finally {
      setSalvandoMaterial(false);
    }
  }

  async function enviarMaterial(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!formularioEnvioMaterial.materialId) return;
    setEnviandoMaterial(true);
    setFalhaAcao(null);
    setSucesso(null);
    try {
      await enviarMaterialPaciente(pacienteId, {
        materialId: formularioEnvioMaterial.materialId,
        observacao: formularioEnvioMaterial.observacao.trim() || undefined
      });
      setFormularioEnvioMaterial((atual) => ({ ...formularioEnvioMaterialInicial, materialId: atual.materialId }));
      setSucesso('Material enviado ao paciente.');
      setMateriaisPaciente(await listarMateriaisPaciente(pacienteId));
    } catch (erroAtual) {
      setFalhaAcao(classificarFalhaInterface(erroAtual, 'Não foi possível enviar o material ao paciente.'));
    } finally {
      setEnviandoMaterial(false);
    }
  }

  async function enviarAnexo(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!arquivoAnexo) return;
    const formulario = evento.currentTarget;
    setEnviandoAnexo(true);
    setFalhaAcao(null);
    setSucesso(null);
    try {
      const solicitacao = await solicitarUploadMidia({
        pacienteId,
        tipo: tipoMidiaDoArquivo(arquivoAnexo),
        categoria: categoriaAnexo,
        nomeArquivo: arquivoAnexo.name,
        mimeType: arquivoAnexo.type,
        tamanhoBytes: arquivoAnexo.size,
        vinculoClinico: consultaVinculadaId ? { tipo: 'consulta', recursoId: consultaVinculadaId } : undefined
      });
      const upload = await fetch(solicitacao.uploadUrl, {
        method: 'PUT',
        headers: solicitacao.uploadHeaders,
        body: arquivoAnexo
      });
      if (!upload.ok) throw new Error('O armazenamento recusou o arquivo. Tente novamente.');
      await confirmarUploadMidia(solicitacao.arquivo.id);
      setAnexos(await listarArquivosMidia(pacienteId));
      setArquivoAnexo(null);
      setConsultaVinculadaId('');
      formulario.reset();
      setSucesso('Anexo confirmado e incluído no prontuário.');
    } catch (erroAtual) {
      setFalhaAcao(classificarFalhaInterface(erroAtual, 'Não foi possível enviar o anexo.'));
    } finally {
      setEnviandoAnexo(false);
    }
  }

  async function abrirAnexo(anexo: ArquivoMidiaApi) {
    const novaAba = window.open('', '_blank');
    setFalhaAcao(null);
    try {
      const acesso = await obterAcessoArquivoMidia(anexo.id);
      if (novaAba) {
        novaAba.opener = null;
        novaAba.location.href = acesso.url;
      } else {
        window.location.assign(acesso.url);
      }
    } catch (erroAtual) {
      novaAba?.close();
      setFalhaAcao(classificarFalhaInterface(erroAtual, 'Não foi possível abrir o anexo.'));
    }
  }

  async function confirmarExclusaoAnexo() {
    if (!anexoParaExcluir) return;
    setExcluindoAnexo(true);
    setFalhaAcao(null);
    try {
      await excluirArquivoMidia(anexoParaExcluir.id);
      setAnexoParaExcluir(null);
      setAnexos(await listarArquivosMidia(pacienteId));
      setSucesso('Anexo excluído do prontuário.');
    } catch (erroAtual) {
      setFalhaAcao(classificarFalhaInterface(erroAtual, 'Não foi possível excluir o anexo.'));
    } finally {
      setExcluindoAnexo(false);
    }
  }

  const prontuarioCarregado = Boolean(dados);
  useEffect(() => {
    // Quem pediu economia de dados no navegador baixa só a aba que abrir.
    const conexao = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (!prontuarioCarregado || conexao?.saveData) return;
    const espera = setTimeout(() => ABAS_SOB_DEMANDA.forEach((aba) => aba.adiantar()), 1500);
    return () => clearTimeout(espera);
  }, [prontuarioCarregado]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  useEffect(() => {
    void carregarPrioridadeAcompanhamento();
  }, [carregarPrioridadeAcompanhamento]);

  useEffect(() => {
    setAgora(Date.now());
  }, []);

  useEffect(() => {
    setPaginaHistorico(null);
    setFalhaHistorico(null);
    setHistoricoSolicitado(false);
    setMateriais([]);
    setMateriaisPaciente([]);
    setMateriaisSolicitados(false);
    setMateriaisCarregados(false);
    setFalhaMateriais(null);
    setAnexos([]);
    setAnexosSolicitados(false);
    setAnexosCarregados(false);
    setFalhaAnexos(null);
    setProfissionais([]);
    setProfissionaisCarregados(false);
    responsavelSolicitadoId.current = null;
    setDeepLinkAplicado(false);
  }, [pacienteId]);

  useEffect(() => {
    if (abaAtiva !== 'materiais' || materiaisSolicitados) return;
    const temporizador = window.setTimeout(() => {
      setMateriaisSolicitados(true);
      void carregarMateriais();
    }, 0);
    return () => window.clearTimeout(temporizador);
  }, [abaAtiva, carregarMateriais, materiaisSolicitados]);

  useEffect(() => {
    if (abaAtiva !== 'anexos' || anexosSolicitados) return;
    const temporizador = window.setTimeout(() => {
      setAnexosSolicitados(true);
      void carregarAnexos();
    }, 0);
    return () => window.clearTimeout(temporizador);
  }, [abaAtiva, anexosSolicitados, carregarAnexos]);

  useEffect(() => {
    if (abaAtiva !== 'evolucoes' || evolucoesSolicitadas) return;
    const temporizador = window.setTimeout(() => {
      setEvolucoesSolicitadas(true);
      void carregarEvolucoes();
    }, 0);
    return () => window.clearTimeout(temporizador);
  }, [abaAtiva, carregarEvolucoes, evolucoesSolicitadas]);

  useEffect(() => {
    if (abaAtiva !== 'acompanhamento' || tarefasSolicitadas) return;
    const temporizador = window.setTimeout(() => {
      setTarefasSolicitadas(true);
      void carregarTarefas();
    }, 0);
    return () => window.clearTimeout(temporizador);
  }, [abaAtiva, carregarTarefas, tarefasSolicitadas]);

  useEffect(() => {
    if (!sessaoCarregada || areaAtiva === 'resumo' || profissionaisCarregados || carregandoProfissionais) return;
    const temporizador = window.setTimeout(() => void carregarProfissionais(), 0);
    return () => window.clearTimeout(temporizador);
  }, [areaAtiva, carregarProfissionais, carregandoProfissionais, profissionaisCarregados, sessaoCarregada]);

  useEffect(() => {
    const responsavelId = dados?.paciente.profissionalResponsavelId;
    if (papel !== 'SuperAdmin' || !responsavelId || responsavelSolicitadoId.current === responsavelId) return;
    responsavelSolicitadoId.current = responsavelId;
    let ativo = true;
    void obterProfissional(responsavelId)
      .then((responsavel) => {
        if (!ativo || !responsavel) return;
        setProfissionais((atuais) => atuais.some((item) => item.id === responsavel.id)
          ? atuais
          : [responsavel, ...atuais]);
      })
      .catch(() => undefined);
    return () => {
      ativo = false;
    };
  }, [dados?.paciente.profissionalResponsavelId, papel]);

  useEffect(() => {
    if (abaAtiva !== 'historico' || historicoSolicitado) return;
    setHistoricoSolicitado(true);
    void carregarHistorico();
  }, [abaAtiva, carregarHistorico, historicoSolicitado]);

  useEffect(() => {
    let ativo = true;
    void obterSessao()
      .then(async (sessao) => {
        if (!ativo) return;
        const permissoesSessao = sessao?.permissoes ?? [];
        setPermissoes(permissoesSessao);
        setPapel(sessao?.papel ?? null);
      })
      .catch(() => {
        if (ativo) {
          setPermissoes([]);
          setPapel(null);
        }
      })
      .finally(() => {
        if (ativo) setSessaoCarregada(true);
      });
    return () => {
      ativo = false;
    };
  }, []);

  const evolucaoNaoSalva = Boolean(formularioEvolucao.titulo.trim() || formularioEvolucao.conteudo.trim());
  const tarefaNaoSalva = Boolean(
    formularioTarefa.titulo.trim()
    || formularioTarefa.descricao.trim()
    || formularioTarefa.vencimentoEm
  );
  const materialNaoSalvo = Boolean(
    formularioMaterial.titulo.trim()
    || formularioMaterial.categoria.trim()
    || formularioMaterial.url.trim()
    || formularioMaterial.resumo.trim()
    || formularioMaterial.conteudo.trim()
  );
  const envioMaterialNaoSalvo = Boolean(formularioEnvioMaterial.observacao.trim());
  const anexoNaoSalvo = Boolean(arquivoAnexo || consultaVinculadaId);
  const cenariosPlanoPendentes = cenariosGuardados?.pacienteId === pacienteId ? cenariosGuardados.lista.length : 0;
  const outrasAlteracoesNaoSalvas = evolucaoNaoSalva || tarefaNaoSalva || materialNaoSalvo || envioMaterialNaoSalvo || anexoNaoSalvo
    || formularioDaAbaNaoSalvo;
  const alteracoesNaoSalvas = outrasAlteracoesNaoSalvas
    || planoAlimentarNaoSalvo
    || cenariosPlanoPendentes > 0;
  // Trocar de aba do mesmo paciente não descarta cenários; sair do paciente ou fechar a página, sim.
  const alteracoesPerdidasNaTrocaDeAba = outrasAlteracoesNaoSalvas || planoAlimentarNaoSalvo;
  const saidaSoDescartaCenarios = cenariosPlanoPendentes > 0 && !planoAlimentarNaoSalvo && !outrasAlteracoesNaoSalvas;
  const cenariosDescartados = `${contagemCenariosNaoAplicados(cenariosPlanoPendentes)} ${cenariosPlanoPendentes === 1 ? 'será descartado' : 'serão descartados'}`;
  const mensagemSaida = saidaSoDescartaCenarios
    ? `Ao sair, ${cenariosDescartados}. O rascunho salvo não muda.`
    : cenariosPlanoPendentes > 0 && saidaPendente?.tipo === 'aba' && planoAlimentarNaoSalvo
      // NUX-01: salvar e trocar de aba mantém os cenários; só descartar o rascunho os descarta.
      ? `Sair sem salvar descarta as alterações desta tela e ${contagemCenariosNaoAplicados(cenariosPlanoPendentes)}.`
      // Sair do paciente descarta os cenários mesmo salvando; trocar de aba com outra alteração pendente os mantém.
      : cenariosPlanoPendentes > 0 && saidaPendente?.tipo !== 'aba'
      ? `Há alterações não salvas. Ao sair, ${cenariosDescartados}, mesmo que você salve.`
      : formularioDaAbaNaoSalvo
      ? 'Há dados preenchidos nesta tela que ainda não foram salvos. Se você sair agora, eles serão perdidos.'
      : 'Há alterações não salvas nesta tela. Sair sem salvar descarta essas alterações.';
  const rotuloSalvarESair = cenariosPlanoPendentes > 0 ? 'Salvar rascunho e sair' : 'Salvar e sair';
  // FOOD06 P3-3: a mesma pergunta de disponibilidade alimenta o atalho de representantes e a aba "Restrições".
  const areaRestricoesDisponivel = useAreaRestricoesDisponivel();
  const abasDisponiveis = useMemo(
    () => abasProntuario.filter((aba) => (!aba.permissao || permissoes.includes(aba.permissao)) && (!aba.areaRestricoes || areaRestricoesDisponivel)),
    [permissoes, areaRestricoesDisponivel]
  );
  const areasDisponiveis = useMemo(
    () => areasProntuario.filter((area) => !area.permissao || permissoes.includes(area.permissao)),
    [permissoes]
  );
  const abasDaAreaAtiva = useMemo(
    () => abasDisponiveis.filter((aba) => areaPorAba[aba.id] === areaAtiva),
    [abasDisponiveis, areaAtiva]
  );
  const abasComContagem = abasDaAreaAtiva.map((aba) => aba.id === 'plano_alimentar' && cenariosPlanoPendentes > 0
    ? { ...aba, rotulo: `${aba.rotulo} · ${cenariosPlanoPendentes === 1 ? '1 cenário' : `${cenariosPlanoPendentes} cenários`}` }
    : aba);

  useEffect(() => {
    if (!sessaoCarregada || deepLinkAplicado) return;
    const temporizador = window.setTimeout(() => {
      const url = new URL(window.location.href);
      const abaSolicitada = url.searchParams.get('aba');
      const abaPermitida = abasDisponiveis.find((aba) => aba.id === abaSolicitada);
      if (abaPermitida) {
        setAreaAtiva(areaPorAba[abaPermitida.id]);
        setAbaAtiva(abaPermitida.id);
        url.searchParams.set('area', areaPorAba[abaPermitida.id]);
        window.history.replaceState(window.history.state, '', url);
      } else if (url.searchParams.has('area') || url.searchParams.has('aba')) {
        url.searchParams.delete('area');
        url.searchParams.delete('aba');
        window.history.replaceState(window.history.state, '', url);
      }
      setDeepLinkAplicado(true);
    }, 0);
    return () => window.clearTimeout(temporizador);
  }, [abasDisponiveis, deepLinkAplicado, sessaoCarregada]);

  function aplicarAba(id: AbaProntuario) {
    setAreaAtiva(areaPorAba[id]);
    setAbaAtiva(id);
    const url = new URL(window.location.href);
    url.searchParams.set('area', areaPorAba[id]);
    url.searchParams.set('aba', id);
    window.history.replaceState(window.history.state, '', url);
  }

  function solicitarTrocaAba(id: AbaProntuario, caminho: CaminhoRestricoes = null) {
    setCaminhoRestricoes(caminho);
    if (!alteracoesPerdidasNaTrocaDeAba) {
      aplicarAba(id);
      return true;
    }
    setSaidaPendente({ tipo: 'aba', id });
    setErroSalvarPlanoAntesDaSaida(null);
    return false;
  }

  function concluirSaida(pendente: NonNullable<typeof saidaPendente>, rascunhoSalvo = false) {
    if (pendente.tipo === 'voltar') router.push('/pacientes');
    else if (pendente.tipo === 'agenda') router.push(destinoAgenda(pendente));
    else if (pendente.tipo === 'representantes') router.push(`/pacientes/${encodeURIComponent(pacienteId)}/representantes` as Route);
    else {
      // Os cenários partem do rascunho: descartar a alteração não salva também os descarta, como diz o diálogo.
      if (planoAlimentarNaoSalvo && !rascunhoSalvo) setCenariosGuardados(null);
      aplicarAba(pendente.id);
    }
  }

  async function salvarPlanoESair() {
    const pendente = saidaPendente;
    const salvarPlano = salvarPlanoAlimentarRef.current;
    if (!pendente || !salvarPlano || salvandoPlanoAntesDaSaida) return;
    setSalvandoPlanoAntesDaSaida(true);
    setErroSalvarPlanoAntesDaSaida(null);
    try {
      if (!await salvarPlano()) {
        setErroSalvarPlanoAntesDaSaida('O rascunho não foi confirmado. Continue nesta tela e reconcilie o estado antes de sair.');
        return;
      }
      setSaidaPendente(null);
      setPlanoAlimentarNaoSalvo(false);
      concluirSaida(pendente, true);
    } catch {
      setErroSalvarPlanoAntesDaSaida('Não foi possível confirmar o salvamento. O rascunho continua aberto para recuperação.');
    } finally {
      setSalvandoPlanoAntesDaSaida(false);
    }
  }

  function solicitarTrocaArea(id: AreaProntuario) {
    const area = areasDisponiveis.find((item) => item.id === id);
    if (!area) return false;
    return solicitarTrocaAba(area.abaInicial);
  }

  function aplicarFiltrosHistorico(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setPaginaHistorico(null);
    void carregarHistorico();
  }

  function limparFiltrosHistorico() {
    setTipoHistorico('todos');
    setInicioHistorico('');
    setFimHistorico('');
    setResponsavelHistorico('');
    setPaginaHistorico(null);
    void carregarHistorico(undefined, {});
  }

  function abrirDetalheEvento(evento: EventoProntuarioPacienteApi) {
    if (evento.tipo === 'consulta') {
      router.push(`/agenda?consultaId=${encodeURIComponent(evento.origemId ?? evento.id)}`);
      return;
    }
    if (evento.tipo === 'evento_financeiro') {
      router.push(`/agenda?financeiro=1&pacienteId=${encodeURIComponent(pacienteId)}`);
      return;
    }

    const abaPorTipo: Partial<Record<TipoEventoProntuarioPaciente, AbaProntuario>> = {
      evolucao_clinica: 'evolucoes',
      tarefa_acompanhamento: 'acompanhamento',
      mensagem: 'mensagens',
      formulario: 'formularios',
      resposta_formulario: 'formularios',
      checkin_rapido: 'formularios',
      plano_alimentar_publicado: 'plano_alimentar',
      avaliacao_antropometrica: 'antropometria',
      documento_emitido: 'documentos',
      anexo_confirmado: 'anexos',
      exame_laboratorial: 'exames_laboratoriais',
      evolucao_fotografica: 'evolucao_fotografica'
    };
    const destino = abaPorTipo[evento.tipo];
    if (destino) solicitarTrocaAba(destino);
  }

  useProtecaoAlteracoesNaoSalvas(alteracoesNaoSalvas);

  useEffect(() => () => requisicaoHistorico.current?.abort(), []);

  const eventos = useMemo(() => dados?.linhaDoTempo ?? [], [dados?.linhaDoTempo]);
  const evolucoes = useMemo(
    () => evolucoesClinicas.map(mapearEvolucaoParaEvento),
    [evolucoesClinicas]
  );
  const tarefas = useMemo(
    () => tarefasAcompanhamento.map(mapearTarefaParaEvento),
    [tarefasAcompanhamento]
  );
  const formularios = useMemo(
    () => eventos.filter((evento) => evento.tipo === 'formulario' || evento.tipo === 'resposta_formulario' || evento.tipo === 'checkin_rapido'),
    [eventos]
  );
  const mensagens = useMemo(() => eventos.filter((evento) => evento.tipo === 'mensagem'), [eventos]);
  const anexosFiltrados = useMemo(
    () => filtroCategoriaAnexo === 'todas' ? anexos : anexos.filter((anexo) => anexo.categoria === filtroCategoriaAnexo),
    [anexos, filtroCategoriaAnexo]
  );
  const proximaConsulta = useMemo(
    () => eventos
      .filter((evento) => evento.tipo === 'consulta'
        && (evento.status === 'agendada' || evento.status === 'reagendada')
        && agora !== null
        && new Date(evento.data).getTime() >= agora)
      .sort((a, b) => new Date(a.data).getTime() - new Date(b.data).getTime())[0],
    [agora, eventos]
  );
  const ehSuperAdmin = papel === 'SuperAdmin';
  const profissionalResponsavel = useMemo(
    () => profissionais.find((profissional) => profissional.id === dados?.paciente.profissionalResponsavelId),
    [dados?.paciente.profissionalResponsavelId, profissionais]
  );
  const nomeContextoProfissional = profissionalResponsavel?.nome ?? 'profissional responsável';
  const podeGerenciarPaciente = permissoes.includes('pacientes.gerenciar');
  const podeLerAgenda = permissoes.includes('agenda.consultas.ler');
  const podeCriarConsulta = permissoes.includes('agenda.consultas.criar');
  const podeLerQuestionarios = permissoes.includes('questionarios.ler');
  const podeLerMensagens = permissoes.includes('comunicacoes.mensagens.ler');
  const podeLerPlano = permissoes.includes('planos_alimentares.ler');
  const podeGerenciarPlano = permissoes.includes('planos_alimentares.gerenciar');
  const podeLerFinanceiro = permissoes.includes('agenda.financeiro.ler');
  const podeCriarMaterial = permissoes.includes('materiais.gerenciar');
  const podeEnviarMaterial = podeCriarMaterial && podeGerenciarPaciente;

  function destinoAgenda(opcoes: { consultaId?: string; financeiro?: boolean } = {}) {
    const parametros = new URLSearchParams({ pacienteId });
    if (opcoes.consultaId) parametros.set('consultaId', opcoes.consultaId);
    if (opcoes.financeiro) parametros.set('financeiro', '1');
    return `/agenda?${parametros.toString()}` as Route;
  }

  function protegerSaidaParaAgenda(
    evento: MouseEvent<HTMLAnchorElement>,
    opcoes: { consultaId?: string; financeiro?: boolean } = {}
  ) {
    if (!alteracoesNaoSalvas) return;
    evento.preventDefault();
    setSaidaPendente({ tipo: 'agenda', ...opcoes });
    setErroSalvarPlanoAntesDaSaida(null);
  }

  function abrirProximaConduta() {
    const conduta = dados?.resumo.proximaConduta;
    if (!conduta) return;
    if (conduta.destino === 'agenda') {
      const destino = conduta.referenciaId
        ? `/agenda?consultaId=${encodeURIComponent(conduta.referenciaId)}`
        : '/agenda';
      router.push(destino as Route);
      return;
    }
    solicitarTrocaAba(conduta.destino);
  }
  /** So consulta concluida gera declaracao; o backend recusa o resto de qualquer forma. */
  const consultasConcluidas = useMemo<ConsultaConcluidaOpcao[]>(
    () =>
      eventos
        .filter((evento) => evento.tipo === 'consulta' && evento.status === 'concluida')
        .map((evento) => ({
          id: evento.origemId ?? evento.id,
          rotulo: `${formatarDataHora(evento.data)} - ${evento.titulo}`
        })),
    [eventos]
  );

  if (dados && dados.paciente.id !== pacienteId) {
    if (falhaCarregamento?.tipo === 'permissao') return <EstadoPermissaoNegada />;
    if (falhaCarregamento) {
      return (
        <EstadoFalha
          titulo="Não foi possível carregar o prontuário"
          descricao={falhaCarregamento.mensagem}
          codigoReferencia={falhaCarregamento.requestId}
          aoTentarNovamente={falhaCarregamento.recuperavel ? () => void carregar() : undefined}
          tentando={carregando}
        />
      );
    }
    return <EsqueletoPagina rotulo="Carregando prontuário do paciente" />;
  }

  if (carregando && !dados) return <EsqueletoPagina rotulo="Carregando prontuário do paciente" />;

  if (!dados && falhaCarregamento?.tipo === 'permissao') return <EstadoPermissaoNegada />;

  if (!dados && falhaCarregamento) {
    return (
      <EstadoFalha
        titulo="Não foi possível carregar o prontuário"
        descricao={falhaCarregamento.mensagem}
        codigoReferencia={falhaCarregamento.requestId}
        aoTentarNovamente={falhaCarregamento.recuperavel ? () => void carregar() : undefined}
        tentando={carregando}
      />
    );
  }

  if (!dados) return <EstadoVazio titulo="Prontuário indisponível" descricao="Não foi possível carregar os dados do paciente." />;

  const eventosEncontrados = filtrarEventos(paginaHistorico?.itens ?? [], buscaHistorico, profissionais);

  const idadePaciente = descreverIdade(dados.paciente.dataNascimento, dataCivilDeHoje());

  return (
    <div className="grid grid-cols-1 gap-4">
      {falhaAcao || (falhaCarregamento && dados) ? (
        <AvisoRegiao>
          <Aviso
            variante="erro"
            mensagem={(falhaAcao ?? falhaCarregamento)?.mensagem ?? 'Não foi possível concluir a operação.'}
            aoFechar={() => {
              setFalhaAcao(null);
              setFalhaCarregamento(null);
            }}
          />
        </AvisoRegiao>
      ) : null}
      <div className="z-10 grid gap-4 rounded-md border border-linha bg-white p-4 shadow-sm lg:sticky lg:top-3">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-primaria-suave text-primaria">
              <UserRound size={22} />
            </div>
            <div className="min-w-0">
              <h2 className="break-words text-lg font-semibold text-tinta">{dados.paciente.nome}</h2>
              <p className="mt-1 text-sm text-texto-suave">
                Prioridade de acompanhamento:{' '}
                {prioridadeAcompanhamento && prioridadeAcompanhamento.apurado === false && prioridadeAcompanhamento.valorEfetivo.origem !== 'override'
                  ? 'Aguardando apuração'
                  : prioridadeAcompanhamento?.valorEfetivo
                  ? rotuloFaixaPrioridadeAcompanhamento(prioridadeAcompanhamento.valorEfetivo.faixa)
                  : '-'}
                {prioridadeAcompanhamento?.valorEfetivo?.origem === 'override' ? ' (ajustada manualmente)' : ''} -{' '}
                {dados.paciente.statusAdesao}
              </p>
              <p className="mt-1 text-sm text-texto-suave">
                Contato {dados.paciente.contato ?? '-'} - Nascimento {formatarData(dados.paciente.dataNascimento)}
                {idadePaciente ? ` (${idadePaciente})` : ''}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
            <Link
              href="/pacientes"
              data-aviso-proprio={alteracoesNaoSalvas ? '' : undefined}
              onClick={(evento) => {
                if (!alteracoesNaoSalvas) return;
                evento.preventDefault();
                setSaidaPendente({ tipo: 'voltar' });
                setErroSalvarPlanoAntesDaSaida(null);
              }}
              className={classesBotao({ variante: 'fantasma', tamanho: 'sm', className: 'w-full sm:w-auto' })}
            >
              <ArrowLeft size={16} />
              Voltar
            </Link>
            <Botao type="button" tamanho="sm" className="w-full sm:w-auto" onClick={() => void carregar()}>
              <RefreshCcw size={16} />
              Atualizar
            </Botao>
          </div>
        </div>
        {ehSuperAdmin ? (
          <div role="status" className="flex items-start gap-3 rounded-md border border-primaria/30 bg-primaria-suave px-3 py-2 text-sm text-tinta">
            <ShieldCheck size={18} className="mt-0.5 shrink-0 text-primaria" />
            <div>
              <p className="font-semibold">Contexto SuperAdmin</p>
              <p className="mt-0.5 text-texto-suave">
                Você está acompanhando o prontuário sob responsabilidade de {nomeContextoProfissional}. As ações ficam registradas no seu usuário.
              </p>
            </div>
          </div>
        ) : null}
        <FaixaAcoes
          role="navigation"
          rotulo="Ações rápidas do paciente"
          envolverEmTelasMaiores={false}
          className="lg:flex-wrap lg:overflow-visible"
        >
          {podeGerenciarPaciente ? (
            <Botao type="button" variante="primario" onClick={() => solicitarTrocaAba('evolucoes')}>
              <Stethoscope size={16} />
              Nova evolução
            </Botao>
          ) : null}
          {podeGerenciarPaciente ? (
            <Botao type="button" variante="secundario" onClick={() => solicitarTrocaAba('acompanhamento')}>
              <CheckSquare size={16} />
              Nova tarefa
            </Botao>
          ) : null}
          {podeCriarConsulta ? (
            <Link
              href={destinoAgenda()}
              onClick={(evento) => protegerSaidaParaAgenda(evento)}
              className={classesBotao({ variante: 'secundario' })}
            >
              <CalendarDays size={16} />
              Agendar
            </Link>
          ) : null}
          {podeLerAgenda && proximaConsulta ? (
            <Link
              href={destinoAgenda({ consultaId: proximaConsulta.origemId ?? proximaConsulta.id })}
              onClick={(evento) => protegerSaidaParaAgenda(evento, { consultaId: proximaConsulta.origemId ?? proximaConsulta.id })}
              className={classesBotao({ variante: 'secundario' })}
            >
              <CalendarDays size={16} />
              Abrir consulta
            </Link>
          ) : null}
          {podeLerPlano && dados.resumo.planoAtual ? (
            <Botao type="button" variante="secundario" onClick={() => solicitarTrocaAba('plano_alimentar')}>
              <Utensils size={16} />
              Plano atual
            </Botao>
          ) : null}
          {podeLerQuestionarios ? (
            <Botao type="button" variante="secundario" onClick={() => solicitarTrocaAba('formularios')}>
              <ClipboardList size={16} />
              Formulários
            </Botao>
          ) : null}
          {podeLerMensagens ? (
            <Botao type="button" variante="secundario" onClick={() => solicitarTrocaAba('mensagens')}>
              <MessageSquareText size={16} />
              {dados.resumo.falhaComunicacao ? 'Revisar mensagem' : 'Mensagens'}
            </Botao>
          ) : null}
          {podeGerenciarPaciente ? (
            <Botao type="button" variante="secundario" onClick={() => solicitarTrocaAba('anexos')}>
              <Paperclip size={16} />
              Anexar
            </Botao>
          ) : null}
          {podeExportarFicha(papel, permissoes) ? (
            <Botao type="button" variante="secundario" onClick={() => setExportandoFicha(true)}>
              <Download size={16} />
              Exportar ficha
            </Botao>
          ) : null}
          {podeLerFinanceiro ? (
            <Link
              href={destinoAgenda({ financeiro: true })}
              onClick={(evento) => protegerSaidaParaAgenda(evento, { financeiro: true })}
              className={classesBotao({ variante: 'secundario' })}
            >
              <BadgeDollarSign size={16} />
              Financeiro
            </Link>
          ) : null}
          {podeGerenciarPaciente ? (
            <div>
              <PerfilCadastroPaciente
                pacienteId={pacienteId}
                nomeCompleto={dados.paciente.nome}
                dataNascimento={dados.paciente.dataNascimento}
                aoAtualizarFicha={() => void carregar()}
              />
            </div>
          ) : null}
          {/* FOOD06 P3-6: só aparece com a área de restrições ligada na web e no tenant. */}
          <LinkRepresentantesProntuario
            pacienteId={pacienteId}
            disponivel={areaRestricoesDisponivel}
            avisoProprio={alteracoesNaoSalvas}
            aoClicar={(evento) => {
              if (!alteracoesNaoSalvas) return;
              evento.preventDefault();
              setSaidaPendente({ tipo: 'representantes' });
              setErroSalvarPlanoAntesDaSaida(null);
            }}
          />
        </FaixaAcoes>
      </div>

      <Abas
        identificador="prontuario-area"
        abas={areasDisponiveis}
        ativaId={areaAtiva}
        aoMudar={(id) => {
          solicitarTrocaArea(id as AreaProntuario);
        }}
        rotulo="Áreas principais do prontuário"
      />

      {sucesso ? (
        <div role="status" className="rounded-md border border-sucesso-borda bg-sucesso-suave px-4 py-3 text-sm text-sucesso-forte">{sucesso}</div>
      ) : null}

      <div id={`prontuario-area-${areaAtiva}-painel`} role="tabpanel" aria-labelledby={`prontuario-area-${areaAtiva}-aba`} className="grid gap-4">
      {abasDaAreaAtiva.length > 1 ? (
        <Abas
          identificador="prontuario-subarea"
          abas={abasComContagem}
          ativaId={abaAtiva}
          aoMudar={(id) => solicitarTrocaAba(id as AbaProntuario)}
          rotulo={`Subáreas de ${areasProntuario.find((area) => area.id === areaAtiva)?.rotulo ?? 'prontuário'}`}
          className="border-none pb-0"
        />
      ) : null}
      <div
        id={`prontuario-subarea-${abaAtiva}-painel`}
        role={abasDaAreaAtiva.length > 1 ? 'tabpanel' : undefined}
        aria-labelledby={abasDaAreaAtiva.length > 1 ? `prontuario-subarea-${abaAtiva}-aba` : undefined}
        className="grid gap-4"
      >
      {abaAtiva === 'resumo' ? (
        <>
          <section className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
            <article className="grid gap-3 rounded-md border border-primaria/30 bg-primaria-suave p-4">
              <div>
                <p className="text-xs font-semibold uppercase text-primaria-forte">Próxima ação</p>
                <h2 className="mt-2 text-base font-semibold text-tinta">
                  {dados.resumo.proximaConduta?.titulo ?? 'Sem pendência operacional'}
                </h2>
                <p className="mt-1 text-sm text-texto-suave">
                  {dados.resumo.proximaConduta?.descricao ?? 'Nenhuma ação prioritaria foi identificada nos registros atuais.'}
                </p>
                {dados.resumo.proximaConduta?.dataReferencia ? (
                  <p className="mt-2 text-xs text-texto-suave">Referência: {formatarDataHora(dados.resumo.proximaConduta.dataReferencia)}</p>
                ) : null}
              </div>
              {dados.resumo.proximaConduta ? (
                <div><Botao type="button" variante="primario" onClick={abrirProximaConduta}>Abrir ação</Botao></div>
              ) : null}
            </article>
            <article className="grid gap-2 rounded-md border border-linha bg-white p-4">
              <p className="text-xs font-semibold uppercase text-texto-suave">Próxima consulta</p>
              <h2 className="text-base font-semibold text-tinta">{proximaConsulta?.titulo ?? 'Nenhuma consulta agendada'}</h2>
              <p className="text-sm text-texto-suave">{proximaConsulta ? formatarDataHora(proximaConsulta.data) : 'Use a agenda para definir o próximo encontro.'}</p>
            </article>
          </section>
          <section aria-labelledby="contexto-operacional-titulo" className="grid gap-4 rounded-md border border-linha bg-white p-4">
            <div>
              <h2 id="contexto-operacional-titulo" className="text-base font-semibold text-tinta">Contexto operacional</h2>
              <p className="mt-1 text-sm text-texto-suave">Dados registrados no prontuário e nos módulos autorizados para este acesso.</p>
            </div>
            <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="border-l-2 border-primaria pl-3">
                <dt className="text-xs font-semibold text-texto-suave">Último atendimento</dt>
                <dd className="mt-1 text-sm font-medium text-tinta">{dados.resumo.ultimoAtendimento?.titulo ?? 'Não registrado'}</dd>
                {dados.resumo.ultimoAtendimento ? <dd className="text-xs text-texto-suave">{formatarDataHora(dados.resumo.ultimoAtendimento.concluidaEm)}</dd> : null}
              </div>
              <div className="border-l-2 border-primaria pl-3">
                <dt className="text-xs font-semibold text-texto-suave">Plano atual publicado</dt>
                <dd className="mt-1 text-sm font-medium text-tinta">
                  {permissoes.includes('planos_alimentares.ler')
                    ? dados.resumo.planoAtual ? `Versão ${dados.resumo.planoAtual.numeroVersao}` : 'Nenhum plano publicado'
                    : 'Acesso não disponível'}
                </dd>
                {dados.resumo.planoAtual ? <dd className="text-xs text-texto-suave">Publicado em {formatarDataHora(dados.resumo.planoAtual.publicadaEm)}</dd> : null}
              </div>
              <div className="border-l-2 border-primaria pl-3">
                <dt className="text-xs font-semibold text-texto-suave">Tarefa vencida</dt>
                <dd className="mt-1 text-sm font-medium text-tinta">{dados.resumo.tarefaVencida?.titulo ?? 'Nenhuma'}</dd>
                {dados.resumo.tarefaVencida ? <dd className="text-xs text-texto-suave">Venceu em {formatarDataHora(dados.resumo.tarefaVencida.vencimentoEm)}</dd> : null}
              </div>
              <div className="border-l-2 border-primaria pl-3">
                <dt className="text-xs font-semibold text-texto-suave">Comunicação</dt>
                <dd className="mt-1 text-sm font-medium text-tinta">
                  {permissoes.includes('comunicacoes.mensagens.ler')
                    ? dados.resumo.falhaComunicacao ? 'Falha de entrega pendente' : 'Sem falha identificada'
                    : 'Acesso não disponível'}
                </dd>
                {dados.resumo.falhaComunicacao ? <dd className="text-xs text-texto-suave">Registrada em {formatarDataHora(dados.resumo.falhaComunicacao.registradaEm)}</dd> : null}
              </div>
            </dl>
          </section>
          <section aria-labelledby="leitura-clinica-titulo" className="grid gap-4 rounded-md border border-linha bg-white p-4">
            <div>
              <h2 id="leitura-clinica-titulo" className="text-base font-semibold text-tinta">Leitura clínica</h2>
              <p className="mt-1 text-sm text-texto-suave">Os primeiros sinais para orientar a consulta, sem abrir outra aba.</p>
            </div>
            <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <DeltaAntropometricoLista titulo="Desde a última avaliação" deltas={dados.resumo.leituraClinica.deltaUltimaAvaliacao} />
              <DeltaAntropometricoLista titulo="Desde o início" deltas={dados.resumo.leituraClinica.deltaDesdeInicio} />
              <div className="border-l-2 border-primaria pl-3">
                <dt className="text-xs font-semibold text-texto-suave">Objetivo do plano vigente</dt>
                <dd className="mt-1 text-sm font-medium text-tinta">
                  {permissoes.includes('planos_alimentares.ler')
                    ? dados.resumo.leituraClinica.objetivoPlanoVigente ?? 'Nenhum plano publicado'
                    : 'Acesso não disponível'}
                </dd>
              </div>
              <div className="border-l-2 border-primaria pl-3">
                <dt className="text-xs font-semibold text-texto-suave">Condutas vencendo</dt>
                {dados.resumo.leituraClinica.condutasVencendo.length ? (
                  <dd className="mt-1 grid gap-1">
                    {dados.resumo.leituraClinica.condutasVencendo.map((conduta) => (
                      <p key={conduta.condutaId} className="text-sm font-medium text-tinta">
                        {ROTULO_TIPO_CONDUTA[conduta.tipo] ?? conduta.tipo} - venceu em {formatarData(conduta.validadeFim)}
                      </p>
                    ))}
                  </dd>
                ) : (
                  <dd className="mt-1 text-sm text-texto-suave">Nenhuma</dd>
                )}
              </div>
            </dl>
            <ResumoExamesForaFaixa
              dados={dados.resumo.leituraClinica.examesForaFaixa}
              carregando={carregando}
              podeLer={permissoes.includes('pacientes.ler')}
              aoTentarNovamente={() => void carregar()}
              aoAbrirExames={() => solicitarTrocaAba('exames_laboratoriais')}
            />
          </section>
          {proximaConsulta && dados.resumo.preparacaoConsulta ? (
            <section aria-labelledby="preparacao-consulta-titulo" className="grid gap-4 rounded-md border border-linha bg-white p-4">
              <div>
                <h2 id="preparacao-consulta-titulo" className="text-base font-semibold text-tinta">Preparação da próxima consulta</h2>
                <p className="mt-1 text-sm text-texto-suave">
                  O que mudou desde o atendimento de {formatarData(dados.resumo.preparacaoConsulta.desdeAtendimentoEm)}.
                </p>
              </div>
              <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="border-l-2 border-primaria pl-3">
                  <dt className="text-xs font-semibold text-texto-suave">Avaliação antropométrica</dt>
                  <dd className="mt-1 text-sm font-medium text-tinta">
                    {dados.resumo.preparacaoConsulta.novaAvaliacaoAntropometrica
                      ? 'Nova avaliação registrada — veja o delta em Leitura clínica'
                      : 'Sem avaliação nova'}
                  </dd>
                </div>
                <div className="border-l-2 border-primaria pl-3">
                  <dt className="text-xs font-semibold text-texto-suave">Check-ins</dt>
                  <dd className="mt-1 text-sm font-medium text-tinta">{dados.resumo.preparacaoConsulta.checkinsRegistrados}</dd>
                </div>
                <div className="border-l-2 border-primaria pl-3">
                  <dt className="text-xs font-semibold text-texto-suave">Formulários respondidos</dt>
                  <dd className="mt-1 text-sm font-medium text-tinta">{dados.resumo.preparacaoConsulta.formulariosRespondidos}</dd>
                </div>
                <div className="border-l-2 border-primaria pl-3">
                  <dt className="text-xs font-semibold text-texto-suave">Mensagens recebidas</dt>
                  <dd className="mt-1 text-sm font-medium text-tinta">{dados.resumo.preparacaoConsulta.mensagensRecebidas}</dd>
                </div>
                <div className="border-l-2 border-primaria pl-3">
                  <dt className="text-xs font-semibold text-texto-suave">Trocas no plano vigente</dt>
                  <dd className="mt-1 text-sm font-medium text-tinta">
                    {permissoes.includes('planos_alimentares.ler')
                      ? dados.resumo.preparacaoConsulta.escolhasSubstituicao ?? 'Nenhum plano publicado'
                      : 'Acesso não disponível'}
                  </dd>
                </div>
              </dl>
            </section>
          ) : null}
          <SecaoPrioridadeAcompanhamento
            pacienteId={pacienteId}
            prioridade={prioridadeAcompanhamento}
            podeGerenciar={podeGerenciarPaciente}
            aoAtualizar={setPrioridadeAcompanhamento}
          />
          <section aria-labelledby="atividade-prontuario-titulo" className="rounded-md border border-linha bg-white p-4">
            <h2 id="atividade-prontuario-titulo" className="text-base font-semibold text-tinta">Atividade do prontuário</h2>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 xl:grid-cols-6">
              {[
                ['Consultas', dados.resumo.consultas],
                ['Formulários pendentes', dados.resumo.formulariosPendentes],
                ['Respostas', dados.resumo.respostas],
                ['Registros de hábitos', dados.resumo.checkinsRapidos ?? 0],
                ['Evolucoes', dados.resumo.evolucoes ?? 0],
                ['Tarefas pendentes', dados.resumo.tarefasPendentes ?? 0]
              ].map(([rotulo, valor]) => (
                <div key={String(rotulo)}>
                  <dt className="text-xs text-texto-suave">{rotulo}</dt>
                  <dd className="mt-1 text-xl font-semibold text-tinta">{valor}</dd>
                </div>
              ))}
            </dl>
          </section>
          {(dados.resumo.indicadoresRecentes ?? []).length ? (
            <section aria-labelledby="relatos-recentes-titulo" className="grid gap-3 rounded-md border border-linha bg-white p-4">
              <div>
                <h2 id="relatos-recentes-titulo" className="text-base font-semibold text-tinta">Relatos recentes</h2>
                <p className="mt-1 text-sm text-texto-suave">Informações declaradas pelo paciente, com origem e data do registro.</p>
              </div>
              <ul className="grid gap-3 md:grid-cols-2">
                {(dados.resumo.indicadoresRecentes ?? []).map((indicador) => (
                  <li key={`${indicador.tipo}-${indicador.registradoEm}`} className="rounded-md border border-linha bg-superficie p-3">
                    <p className="text-xs font-semibold uppercase text-texto-suave">{indicador.tipo === 'adesao' ? 'Adesão relatada' : 'Sintomas relatados'}</p>
                    <p className="mt-1 text-sm font-medium text-tinta">{indicador.valor}</p>
                    <p className="mt-2 text-xs text-texto-suave">{/* O servidor manda um valor fixo, sem acento. */}Fonte: {indicador.fonte === 'Registro de habitos' ? 'Registro de hábitos' : indicador.fonte} em {formatarDataHora(indicador.registradoEm)}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <ResumoAntropometrico pacienteId={pacienteId} aoAbrirDetalhes={() => solicitarTrocaAba('antropometria')} />
          <LeituraLongitudinal
            pacienteId={pacienteId}
            consultas={eventos.filter((evento) => evento.tipo === 'consulta')}
            habilitada={permissoes.includes('pacientes.ler') && podeLerQuestionarios}
          />
          <section className="grid gap-3">
            <div className="rounded-md border border-linha bg-white p-4"><h2 className="text-base font-semibold text-tinta">Linha de cuidado</h2><p className="mt-1 text-sm text-texto-suave">Últimos eventos que orientam a próxima conduta.</p></div>
            <LinhaDoTempo eventos={eventos.slice(0, 4)} profissionais={profissionais} />
          </section>
        </>
      ) : null}

      {abaAtiva === 'evolucoes' && papel === 'Professional' && permissoes.includes('ia.executar') && podeGerenciarPaciente ? <RascunhosIa318 key={pacienteId} pacienteId={pacienteId} aoConfirmar={() => void carregarEvolucoes()} /> : null}
      {abaAtiva === 'evolucoes' ? !evolucoesCarregadas ? (
        falhaEvolucoes ? (
          <EstadoFalha
            titulo="Não foi possível carregar as evoluções clínicas"
            descricao={falhaEvolucoes.mensagem}
            codigoReferencia={falhaEvolucoes.requestId}
            aoTentarNovamente={falhaEvolucoes.recuperavel ? () => void carregarEvolucoes() : undefined}
            tentando={carregandoEvolucoes}
          />
        ) : <EsqueletoPagina rotulo="Carregando evoluções clínicas" />
      ) : <>
      {podeGerenciarPaciente ? <ModelosEvolucaoClinica
        tipoAtual={() => formularioEvolucao.tipo}
        conteudoAtual={() => formularioEvolucao.conteudo}
        aoAplicar={(modelo) => setFormularioEvolucao((atual) => ({ ...atual, tipo: modelo.tipo, conteudo: modelo.conteudo }))}
        desabilitado={salvandoEvolucao}
      /> : null}

      {podeGerenciarPaciente ? <form onSubmit={registrarEvolucao} className="grid gap-3 rounded-md border border-linha bg-white p-4">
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
      </form> : null}

      <section className="grid gap-3"><div className="rounded-md border border-linha bg-white p-4"><h2 className="text-base font-semibold text-tinta">Evoluções recentes</h2></div><LinhaDoTempo eventos={evolucoes} profissionais={profissionais} /></section>
      </> : null}

      {abaAtiva === 'acompanhamento' ? !tarefasCarregadas ? (
        falhaTarefas ? (
          <EstadoFalha
            titulo="Não foi possível carregar as tarefas de acompanhamento"
            descricao={falhaTarefas.mensagem}
            codigoReferencia={falhaTarefas.requestId}
            aoTentarNovamente={falhaTarefas.recuperavel ? () => void carregarTarefas() : undefined}
            tentando={carregandoTarefas}
          />
        ) : <EsqueletoPagina rotulo="Carregando tarefas de acompanhamento" />
      ) : <>
      {podeGerenciarPaciente ? <form onSubmit={registrarTarefa} className="grid gap-3 rounded-md border border-linha bg-white p-4">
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
      </form> : null}

      <section className="grid gap-3">
        <div className="rounded-md border border-linha bg-white p-4"><h2 className="text-base font-semibold text-tinta">Plano em acompanhamento</h2></div>
        {podeGerenciarPaciente && tarefasAcompanhamento.some((tarefa) => tarefa.categoria === 'meta' && tarefa.status !== 'cancelada') ? (
          <div className="grid gap-2 rounded-md border border-linha bg-white p-4">
            <h3 className="text-sm font-semibold text-tinta">Metas no progresso do paciente</h3>
            {tarefasAcompanhamento.filter((tarefa) => tarefa.categoria === 'meta' && tarefa.status !== 'cancelada').map((tarefa) => (
              <label key={tarefa.id} className="flex items-start gap-2 text-sm text-texto-suave">
                <input type="checkbox" checked={Boolean(tarefa.exibirNoProgresso)}
                  onChange={async (evento) => {
                    try {
                      await atualizarTarefaAcompanhamento(pacienteId, tarefa.id, { exibirNoProgresso: evento.target.checked });
                      await Promise.all([carregarTarefas(), carregar()]);
                    } catch (erroAtual) {
                      setFalhaAcao(classificarFalhaInterface(erroAtual, 'Não foi possível atualizar o destaque da meta.'));
                    }
                  }} />
                Destacar “{tarefa.titulo}” no progresso do paciente
              </label>
            ))}
          </div>
        ) : null}
        <LinhaDoTempo eventos={tarefas} profissionais={profissionais} />
      </section>
      </> : null}

      {/* FOOD06 P4-1 (NUX-C6): restrições só de leitura acima do editor, com a área de restrições ligada. */}
      {abaAtiva === 'plano_alimentar' && areaRestricoesDisponivel && permissoes.includes('pacientes.ler') ? (
        <RestricoesNoPlano key={`restricoes-no-plano-${pacienteId}`} pacienteId={pacienteId} focarAoAbrir={caminhoRestricoes === 'volta'} aoAbrirRestricoes={(paraConferir) => solicitarTrocaAba('restricoes', paraConferir ? 'paraConferir' : 'titulo')} />
      ) : null}
      {abaAtiva === 'plano_alimentar' ? (
        <PlanoAlimentarProfissional
          key={pacienteId}
          pacienteId={pacienteId}
          podeGerenciar={podeGerenciarPlano}
          selecoesCalculo={selecoesCalculo}
          aoMudarSelecoesCalculo={setSelecoesCalculo}
          aoAlterarRascunho={setPlanoAlimentarNaoSalvo} aoAlterarBiblioteca={setFormularioDaAbaNaoSalvo}
          cenariosGuardados={cenariosGuardados}
          aoGuardarCenarios={setCenariosGuardados}
          aoRegistrarSalvamentoRascunho={registrarSalvamentoRascunho}
          conferirRestricoes={areaRestricoesDisponivel}
        />
      ) : null}

      {abaAtiva === 'restricoes' && areaRestricoesDisponivel ? (
        <AbaRestricoes key={pacienteId} pacienteId={pacienteId} papel={papel ?? undefined} podeGerenciar={permissoes.includes('pacientes.gerenciar')}
          focoInicial={caminhoRestricoes && caminhoRestricoes !== 'volta' ? caminhoRestricoes : undefined}
          aoVoltarAoPlano={caminhoRestricoes && caminhoRestricoes !== 'volta' ? () => solicitarTrocaAba('plano_alimentar', 'volta') : undefined} />
      ) : null}
      {abaAtiva === 'condutas_terapeuticas' ? <AbaCondutasTerapeuticas aoAlterarRascunho={setFormularioDaAbaNaoSalvo} pacienteId={pacienteId} podeGerenciar={permissoes.includes('pacientes.gerenciar')} /> : null}

      {abaAtiva === 'materiais' ? !materiaisCarregados ? (
        falhaMateriais ? (
          <EstadoFalha
            titulo="Não foi possível carregar os materiais"
            descricao={falhaMateriais.mensagem}
            codigoReferencia={falhaMateriais.requestId}
            aoTentarNovamente={falhaMateriais.recuperavel ? () => void carregarMateriais() : undefined}
            tentando={carregandoMateriais}
          />
        ) : <EsqueletoPagina rotulo="Carregando materiais do paciente" />
      ) : <section className="grid gap-3 rounded-md border border-linha bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-tinta">Biblioteca de materiais</h2>
            <p className="mt-1 text-sm text-texto-suave">Salve links, PDFs por URL e orientações reutilizáveis para enviar ao paciente.</p>
          </div>
          <div className="flex items-center gap-2 text-sm text-texto-suave">
            <FileText size={16} className="text-primaria" />
            {materiais.length} materiais
          </div>
        </div>

        {podeCriarMaterial ? <form onSubmit={registrarMaterial} className="grid gap-3">
          <label className="grid gap-1 text-xs font-semibold text-texto-suave">
            Copiar material da biblioteca
            <select
              className="h-10 rounded-md border border-linha bg-white px-3 text-sm font-normal text-tinta"
              value={materialBaseId}
              onChange={(evento) => {
                const material = materiais.find((item) => item.id === evento.target.value);
                setMaterialBaseId(evento.target.value);
                if (!material) {
                  setFormularioMaterial(formularioMaterialInicial);
                } else setFormularioMaterial({
                  titulo: material.titulo,
                  tipo: material.tipo,
                  categoria: material.categoria ?? '',
                  url: material.url ?? '',
                  resumo: material.resumo ?? '',
                  conteudo: material.conteudo ?? ''
                });
              }}
              disabled={!materiais.length || salvandoMaterial}
            >
              <option value="">Começar um material novo</option>
              {materiais.map((material) => <option key={material.id} value={material.id}>{material.titulo}</option>)}
            </select>
            <span className="font-normal normal-case">Ao salvar, será criado outro material. O original e os envios anteriores não mudam.</span>
          </label>
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_160px_180px]">
            <label className="grid gap-1 text-xs font-semibold text-texto-suave">
              Título do material
              <input
                className="h-10 rounded-md border border-linha px-3 text-sm font-normal text-tinta"
                value={formularioMaterial.titulo}
                onChange={(evento) => setFormularioMaterial((atual) => ({ ...atual, titulo: evento.target.value }))}
                required
                maxLength={180}
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-texto-suave">
              Tipo do material
              <select
                className="h-10 rounded-md border border-linha bg-white px-3 text-sm font-normal text-tinta"
                value={formularioMaterial.tipo}
                onChange={(evento) => setFormularioMaterial((atual) => ({
                  ...atual,
                  tipo: evento.target.value as TipoMaterialEducativoApi,
                  url: evento.target.value === 'orientacao' ? '' : atual.url,
                  conteudo: evento.target.value === 'orientacao' ? atual.conteudo : ''
                }))}
              >
                <option value="link">Link</option>
                <option value="pdf_url">PDF por URL</option>
                <option value="orientacao">Orientação</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs font-semibold text-texto-suave">
              Categoria do material
              <input
                className="h-10 rounded-md border border-linha px-3 text-sm font-normal text-tinta"
                value={formularioMaterial.categoria}
                onChange={(evento) => setFormularioMaterial((atual) => ({ ...atual, categoria: evento.target.value }))}
                maxLength={80}
              />
            </label>
          </div>
          {formularioMaterial.tipo !== 'orientacao' ? <label className="grid gap-1 text-xs font-semibold text-texto-suave">
            URL do material
            <input
              className="h-10 rounded-md border border-linha px-3 text-sm font-normal text-tinta"
              value={formularioMaterial.url}
              onChange={(evento) => setFormularioMaterial((atual) => ({ ...atual, url: evento.target.value }))}
              maxLength={1000}
            />
          </label> : <label className="grid gap-1 text-xs font-semibold text-texto-suave">
            Conteúdo da orientação
            <textarea
              className="min-h-[120px] rounded-md border border-linha px-3 py-2 text-sm font-normal text-tinta"
              value={formularioMaterial.conteudo}
              onChange={(evento) => setFormularioMaterial((atual) => ({ ...atual, conteudo: evento.target.value }))}
              maxLength={6000}
              required
            />
          </label>}
          <label className="grid gap-1 text-xs font-semibold text-texto-suave">
            Resumo do material
            <textarea
              className="min-h-[78px] rounded-md border border-linha px-3 py-2 text-sm font-normal text-tinta"
              value={formularioMaterial.resumo}
              onChange={(evento) => setFormularioMaterial((atual) => ({ ...atual, resumo: evento.target.value }))}
              maxLength={500}
            />
          </label>
          <div className="flex justify-end">
            <Botao type="submit" variante="primario" disabled={salvandoMaterial}>
              <Save size={16} />
              {salvandoMaterial ? 'Salvando' : 'Salvar material'}
            </Botao>
          </div>
        </form> : null}

        {podeEnviarMaterial ? <form onSubmit={enviarMaterial} className="grid gap-3 border-t border-linha pt-3">
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <label className="grid gap-1 text-xs font-semibold text-texto-suave">
              Material para enviar
              <select
                className="h-10 rounded-md border border-linha bg-white px-3 text-sm font-normal text-tinta"
                value={formularioEnvioMaterial.materialId}
                onChange={(evento) => setFormularioEnvioMaterial((atual) => ({ ...atual, materialId: evento.target.value }))}
                disabled={!materiais.length}
                required
              >
                {materiais.length ? null : <option value="">Nenhum material salvo</option>}
                {materiais.map((material) => (
                  <option key={material.id} value={material.id}>
                    {material.titulo}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-xs font-semibold text-texto-suave">
              Observação do envio
              <input
                className="h-10 rounded-md border border-linha px-3 text-sm font-normal text-tinta"
                value={formularioEnvioMaterial.observacao}
                onChange={(evento) => setFormularioEnvioMaterial((atual) => ({ ...atual, observacao: evento.target.value }))}
                maxLength={1000}
              />
            </label>
          </div>
          <div className="flex justify-end">
            <Botao type="submit" variante="primario" disabled={enviandoMaterial || !materiais.length}>
              <Send size={16} />
              {enviandoMaterial ? 'Enviando' : 'Enviar material'}
            </Botao>
          </div>
        </form> : null}

        <div className="grid gap-2 border-t border-linha pt-3">
          <h3 className="text-sm font-semibold text-tinta">Materiais enviados</h3>
          {materiaisPaciente.length ? (
            materiaisPaciente.map((material) => (
              <article key={material.id} className="grid gap-1 rounded-md border border-linha p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="break-words text-sm font-semibold text-tinta">{material.titulo}</p>
                  <span className={`rounded-md px-2 py-1 text-xs font-semibold ${classeStatus(material.status)}`}>{material.status}</span>
                </div>
                {material.resumo ? <p className="break-words text-sm text-texto-suave">{material.resumo}</p> : null}
                {material.observacao ? <p className="break-words text-sm text-texto-suave">{material.observacao}</p> : null}
                {material.url ? (
                  <a className="inline-flex items-center gap-1 break-all text-sm font-medium text-primaria hover:underline" href={material.url}>
                    <LinkIcon size={14} />
                    {material.url}
                  </a>
                ) : null}
              </article>
            ))
          ) : (
            <p className="text-sm text-texto-suave">Nenhum material enviado ao paciente.</p>
          )}
        </div>
      </section> : null}

      {abaAtiva === 'antropometria' ? <AbaAntropometria aoAlterarRascunho={setFormularioDaAbaNaoSalvo} podeGerenciarPediatria={papel === 'Professional' && permissoes.includes('pacientes.gerenciar')} pacienteId={pacienteId} dataNascimento={dados.paciente.dataNascimento} podeGerenciar={permissoes.includes('pacientes.gerenciar')} /> : null}

      {abaAtiva === 'exames_laboratoriais' ? <AbaExamesLaboratoriais aoAlterarRascunho={setFormularioDaAbaNaoSalvo} pacienteId={pacienteId} podeGerenciar={permissoes.includes('pacientes.gerenciar')} podeGerenciarCatalogo={permissoes.includes('pacientes.gerenciar') && (papel === 'SuperAdmin' || papel === 'Professional')} /> : null}

      {abaAtiva === 'evolucao_fotografica' ? <AbaEvolucaoFotografica aoAlterarRascunho={setFormularioDaAbaNaoSalvo} pacienteId={pacienteId} podeVisualizar={(papel === 'Professional' || papel === 'SuperAdmin') && permissoes.includes('pacientes.ler')} podeGerenciar={(papel === 'Professional' || papel === 'SuperAdmin') && permissoes.includes('pacientes.gerenciar')} /> : null}

      {abaAtiva === 'documentos' ? (
        <AbaDocumentos
          aoAlterarRascunho={setFormularioDaAbaNaoSalvo}
          key={pacienteId}
          pacienteId={pacienteId}
          podeGerenciar={podeGerenciarPaciente}
          podeEmitirEncaminhamento={papel === 'Professional' && podeGerenciarPaciente}
          consultasConcluidas={consultasConcluidas}
        />
      ) : null}

      {abaAtiva === 'anexos' ? !anexosCarregados ? (
        falhaAnexos ? (
          <EstadoFalha
            titulo="Não foi possível carregar os anexos"
            descricao={falhaAnexos.mensagem}
            codigoReferencia={falhaAnexos.requestId}
            aoTentarNovamente={falhaAnexos.recuperavel ? () => void carregarAnexos() : undefined}
            tentando={carregandoAnexos}
          />
        ) : <EsqueletoPagina rotulo="Carregando anexos do paciente" />
      ) : (
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
          <form onSubmit={enviarAnexo} className="grid h-fit grid-cols-1 gap-4 rounded-md border border-linha bg-white p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primaria-suave text-primaria">
                <UploadCloud size={18} />
              </div>
              <div>
                <h2 className="text-base font-semibold text-tinta">Adicionar anexo clínico</h2>
                <p className="mt-1 text-sm text-texto-suave">PDF ou imagem de até 25 MB.</p>
              </div>
            </div>
            <label className="grid grid-cols-1 gap-1 text-xs font-semibold text-texto-suave">
              Categoria do novo anexo
              <select
                className="h-11 rounded-md border border-linha bg-white px-3 text-sm font-normal text-tinta"
                value={categoriaAnexo}
                onChange={(evento) => setCategoriaAnexo(evento.target.value as CategoriaAnexoClinico)}
              >
                <option value="exame">Exame</option>
                <option value="documento">Documento</option>
                <option value="foto">Foto</option>
              </select>
            </label>
            <label className="grid grid-cols-1 gap-1 text-xs font-semibold text-texto-suave">
              Vincular a consulta
              <select
                className="h-11 rounded-md border border-linha bg-white px-3 text-sm font-normal text-tinta"
                value={consultaVinculadaId}
                onChange={(evento) => setConsultaVinculadaId(evento.target.value)}
              >
                <option value="">Sem vínculo clínico</option>
                {dados.linhaDoTempo.filter((evento) => evento.tipo === 'consulta').map((consulta) => (
                  <option key={consulta.id} value={consulta.id}>
                    {consulta.titulo} - {formatarDataHora(consulta.data)}
                  </option>
                ))}
              </select>
              <span className="font-normal text-texto-suave">Opcional. O anexo continua privado e será associado somente a esta consulta.</span>
            </label>
            <label className="grid grid-cols-1 gap-1 text-xs font-semibold text-texto-suave">
              Arquivo
              <input
                className="min-h-11 w-full min-w-0 rounded-md border border-linha bg-white px-3 py-2 text-sm font-normal text-tinta file:mr-3 file:rounded-md file:border-0 file:bg-primaria-suave file:px-3 file:py-2 file:font-medium file:text-primaria"
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                onChange={(evento) => setArquivoAnexo(evento.target.files?.[0] ?? null)}
                required
              />
            </label>
            <Botao type="submit" variante="primario" disabled={enviandoAnexo || !arquivoAnexo}>
              <UploadCloud size={16} />
              {enviandoAnexo ? 'Enviando' : 'Enviar anexo'}
            </Botao>
          </form>

          <div className="grid content-start gap-3">
            <div className="rounded-md border border-linha bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-tinta">Anexos do paciente</h2>
                  <p className="mt-1 text-sm text-texto-suave">Arquivos confirmados e armazenados de forma privada.</p>
                </div>
                <label className="grid gap-1 text-xs font-semibold text-texto-suave">
                  Filtrar anexos por categoria
                  <select className="h-10 rounded-md border border-linha bg-white px-3 text-sm font-normal text-tinta" value={filtroCategoriaAnexo} onChange={(evento) => setFiltroCategoriaAnexo(evento.target.value as CategoriaAnexoClinico | 'todas')}>
                    <option value="todas">Todas ({anexos.length})</option>
                    <option value="exame">Exames ({anexos.filter((anexo) => anexo.categoria === 'exame').length})</option>
                    <option value="documento">Documentos ({anexos.filter((anexo) => anexo.categoria === 'documento').length})</option>
                    <option value="foto">Fotos ({anexos.filter((anexo) => anexo.categoria === 'foto').length})</option>
                    <option value="diario">Diários ({anexos.filter((anexo) => anexo.categoria === 'diario').length})</option>
                  </select>
                </label>
              </div>
            </div>
            {anexosFiltrados.length ? anexosFiltrados.map((anexo) => (
              <article key={anexo.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-linha bg-white p-4">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-superficie-hover text-primaria">
                    <Paperclip size={18} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="break-words text-sm font-semibold text-tinta">{anexo.nomeArquivo ?? `Anexo ${anexo.id.slice(0, 8)}`}</h3>
                    <p className="mt-1 text-xs text-texto-suave">
                      {anexo.categoria} - {formatarTamanho(anexo.tamanhoBytes)} - {formatarDataHora(anexo.confirmadoEm ?? anexo.criadoEm)}
                    </p>
                    {anexo.vinculoClinico?.tipo === 'consulta' ? (
                      <p className="mt-1 text-xs font-medium text-primaria">Vinculado a uma consulta</p>
                    ) : null}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Botao type="button" variante="secundario" onClick={() => void abrirAnexo(anexo)}>
                    <Download size={16} />
                    Abrir
                  </Botao>
                  <Botao type="button" variante="fantasma" onClick={() => setAnexoParaExcluir(anexo)} aria-label={`Excluir ${anexo.nomeArquivo ?? 'anexo'}`}>
                    <Trash2 size={16} />
                  </Botao>
                </div>
              </article>
            )) : (
              <EstadoVazio
                titulo={anexos.length ? 'Nenhum anexo nesta categoria' : 'Nenhum anexo clínico'}
                descricao={anexos.length ? 'Altere o filtro para consultar os demais arquivos confirmados.' : 'Exames, documentos e fotos confirmados aparecerão aqui.'}
              />
            )}
          </div>
        </section>
      ) : null}

      {abaAtiva === 'financeiro' ? (
        <section className="grid gap-3 rounded-md border border-linha bg-white p-4 sm:max-w-2xl">
          <h2 className="text-base font-semibold text-tinta">Financeiro do paciente</h2>
          <p className="text-sm text-texto-suave">
            Consultas, pacotes, pagamentos e recibos permanecem registrados na agenda para preservar a fonte de verdade financeira.
          </p>
          <div>
            <Link
              href={`/agenda?pacienteId=${encodeURIComponent(pacienteId)}`}
              className="inline-flex min-h-11 items-center rounded-md bg-primaria px-3 text-sm font-semibold text-white hover:bg-primaria-forte focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaria"
            >
              Abrir financeiro na agenda
            </Link>
          </div>
        </section>
      ) : null}

      {abaAtiva === 'formularios' ? <section className="grid gap-3"><div className="rounded-md border border-linha bg-white p-4"><h2 className="text-base font-semibold text-tinta">Formulários e registros de hábitos</h2><p className="mt-1 text-sm text-texto-suave">Envios, respostas e registros de hábitos vinculados ao paciente.</p></div><LinhaDoTempo eventos={formularios} profissionais={profissionais} /></section> : null}

      {abaAtiva === 'mensagens' ? <section className="grid gap-3"><div className="rounded-md border border-linha bg-white p-4"><h2 className="text-base font-semibold text-tinta">Mensagens do paciente</h2><p className="mt-1 text-sm text-texto-suave">Histórico de comunicações registradas.</p></div><LinhaDoTempo eventos={mensagens} profissionais={profissionais} /></section> : null}

      {abaAtiva === 'historico' ? <section className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_280px]">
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
      </section> : null}
      </div>
      <DialogoExportarFicha
        paciente={exportandoFicha ? { id: pacienteId, nome: dados.paciente.nome } : null}
        aoFechar={() => setExportandoFicha(false)}
        aoConcluir={setSucesso}
      />
      <ModalConfirmacao
        aberto={Boolean(anexoParaExcluir)}
        titulo="Excluir anexo clínico"
        mensagem="O arquivo será removido do armazenamento e não poderá mais ser aberto."
        rotuloConfirmar="Excluir anexo"
        confirmando={excluindoAnexo}
        aoConfirmar={() => void confirmarExclusaoAnexo()}
        aoCancelar={() => setAnexoParaExcluir(null)}
      />
      <ModalConfirmacao
        aberto={Boolean(saidaPendente)}
        titulo={saidaSoDescartaCenarios ? 'Descartar cenários' : 'Sair sem salvar'}
        mensagem={erroSalvarPlanoAntesDaSaida ?? mensagemSaida}
        rotuloConfirmar={saidaSoDescartaCenarios ? 'Descartar cenários e sair' : 'Sair sem salvar'}
        rotuloCancelar={saidaSoDescartaCenarios ? 'Continuar comparando' : 'Continuar editando'}
        rotuloSecundario={planoAlimentarNaoSalvo && !outrasAlteracoesNaoSalvas ? rotuloSalvarESair : undefined}
        confirmando={salvandoPlanoAntesDaSaida}
        aoAcaoSecundaria={planoAlimentarNaoSalvo && !outrasAlteracoesNaoSalvas ? () => void salvarPlanoESair() : undefined}
        aoCancelar={() => {
          setSaidaPendente(null);
          setErroSalvarPlanoAntesDaSaida(null);
        }}
        aoConfirmar={() => {
          if (!saidaPendente) return;
          const pendente = saidaPendente;
          setSaidaPendente(null);
          concluirSaida(pendente);
        }}
      />
      </div>
    </div>
  );
}
