'use client';
import { RegistroAnaliseFactual } from './registro-analise-factual';
import { fonteRegistroRascunho } from '@/lib/registro-analise-factual';
import { PreviaAlteracaoAlimentar, type ResultadoAdicionarCenario } from './previa-alteracao-alimentar';
import { ComparacaoCenariosRascunho, ID_PAINEL_CENARIOS, referenciasCenariosIniciais, type CenarioDefinido, type EstadoReferenciasCenarios } from './comparacao-cenarios-rascunho';
import { LIMITE_CENARIOS_RASCUNHO, LIMITE_OPERACOES_CENARIO, aplicarCenarioRascunhoPlano, cenariosParaGuardar, motivoRecusaOperacaoCenario, nomeCenario, novoCenario, type OperacaoCenario } from '@/lib/cenarios-rascunho';
import { confirmarPreviaMicronutrientesPlano, type PedidoPreviaMicronutrientes, type PedidoOperacaoPrevia } from '@/lib/previa-micronutrientes-plano';
import { type Dispatch, type SetStateAction, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, type DragEndEvent, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates, SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Archive, ArrowDown, ArrowUp, CheckCircle2, ClipboardCheck, History, ListOrdered, Plus, Printer, Redo2, RefreshCcw, Save, Search, Trash2, Undo2 } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { ItemMenu, Menu } from '@/components/ui/menu';
import { parteSobDemanda } from '@/components/ui/parte-sob-demanda';
import { Cartao, CartaoCabecalho, CartaoSubtitulo, CartaoTitulo } from '@/components/ui/cartao';
import { AreaTexto, Campo } from '@/components/ui/campo';
import { AlertaOperacional, BarraCarregamento, EstadoVazio } from '@/components/ui/feedback';
import { ModalConfirmacao } from '@/components/ui/modal';
import { ConferenciaRestricoesPublicacao, type ReaberturaConferencia } from '@/components/pacientes/conferencia-restricoes-publicacao';
import type { ConferenciaPublicacao } from '@/lib/restricoes-conferencia';
import { consultarConferenciaPublicacao } from '@/lib/restricoes-prontuario-api';
import { RefeicaoOrdenavel } from '@/components/pacientes/refeicao-ordenavel';
import { AvisoEdicaoAbasPlano } from '@/components/pacientes/aviso-edicao-abas-plano';
import { mensagemFalhaInterface } from '@/lib/erros-interface';
import { useInformarRascunho, useProtecaoAlteracoesNaoSalvas } from '@/lib/usar-protecao-alteracoes-nao-salvas';
import {
  arquivarPlanoAlimentar,
  alterarAtivacaoPlanoAlimentar,
  alterarAtivacaoRefeicaoPlanoAlimentar,
  criarNovaVersaoPlanoAlimentar,
  criarPlanoAlimentar,
  ErroApiPlanoAlimentar,
  listarPlanosAlimentares,
  obterAcompanhamentoVersaoPlanoAlimentar,
  obterApresentacaoPacientePlano,
  obterPlanoAlimentar,
  obterVersaoPlanoAlimentar,
  publicarPlanoAlimentar,
  revisarPlanoAlimentar,
  salvarEdicaoPlanoAlimentar,
  type AcompanhamentoVersaoPlanoApi,
  type ApresentacaoPacientePlanoApi,
  type PlanoAlimentarApi,
  type PlanoAlimentarResumoApi,
  type SelecaoCalculoLocal,
  type RefeicaoPlanoAlimentarEntrada,
  type VersaoPlanoAlimentarApi
} from '@/lib/plano-alimentar-api';
import {
  listarAvaliacoesAntropometricas,
  type AvaliacaoAntropometricaApi
} from '@/lib/prontuario-api';
import { PainelNutricional } from '@/components/pacientes/painel-nutricional';
import { calcularSubtotalRefeicao } from '@/lib/nutricao-plano';
import { desfazerPasso, historicoVazio, refazerPasso, registrarPasso, type Passos } from '@/lib/historico-edicao';
import { useCoordenacaoAbasPlano } from '@/lib/usar-coordenacao-abas-plano';
import { CoordenadorEdicaoPlano, type EstadoSalvamentoPlano, type PrecondicaoEdicaoPlano } from '@/lib/coordenador-edicao-plano';
import {
  LIMITE_BYTES_DOCUMENTO_EDICAO,
  interpretarNumeroEdicao,
  nutrientesNumericosEdicao,
  type DocumentoEdicaoPlano,
  type MicronutrientesEdicao,
  type NutrientesEdicao
} from '@/lib/edicao-plano';
import { aplicarAckAtivacao, localizarAtivacaoRefeicao, mesclarProjecaoAtivacao } from '@/lib/ativacao-plano';
import { PreferenciasApresentacaoPlano } from '@/components/pacientes/preferencias-apresentacao-plano';
import { CalculoCombinadoPlanos } from '@/components/pacientes/calculo-combinado-planos';
import type { AlternativaAplicadaGrupo } from '@/lib/aplicacao-grupo-substituicoes';
import type { PreferenciasExibicaoRefeicoesApi } from '@/lib/preferencias-apresentacao-plano';
import { PlanoAlimentarPaciente } from '@/components/portal/plano-alimentar-paciente';
import {
  LIMITE_REFEICOES_PLANO,
  acrescentarItensDeRefeicao,
  duplicarRefeicaoNoRascunho,
  type RefeicaoFormularioCopia
} from '@/lib/copia-refeicoes-plano';
import {
  estruturaFormulario,
  LIMITE_PLANOS_LISTA,
  type AlternativaFormulario,
  type ItemFormulario,
  type RefeicaoFormulario,
  type FormularioPlano,
  novaChaveCliente,
  novoItem,
  novaRefeicao,
  formularioInicial,
  formularioDaVersao,
  validarMicronutrientesFormulario,
  refeicoesParaModelo,
  refeicoesDoModelo,
  itensDaBiblioteca,
  itensParaBiblioteca,
  documentoDoFormulario,
  formularioDoDocumento,
  mover,
  podeVoltarAoFormulario,
  mensagemEstadoAutosave,
  formatarData,
  formatarNumero,
  formatarNutrienteSubtotal,
  estruturasDeRefeicoesCoincidem
} from './formulario-plano-alimentar';
import { EditorItem } from './editor-item-plano';
import { AlimentosRecentesDoEditor } from './alimentos-recentes';
import {
  ControleAtivacao,
  ResumoVersao,
  type GrupoPaginacaoAcompanhamento,
  type PaginasAcompanhamento,
  paginasIniciaisAcompanhamento,
  PainelAcompanhamentoVersao
} from './versao-plano-alimentar';
import { ListaPlanosPaciente } from './lista-planos-paciente';
import { CalculoEnergeticoPlano } from './calculo-energetico-plano';

// Ferramentas que ficam abaixo do editor: o plano abre sem esperar por elas.
const ModelosPlanoAlimentar = parteSobDemanda('os modelos', () => import('./modelos-plano-alimentar').then((parte) => parte.ModelosPlanoAlimentar), { compacta: true });
const BibliotecaReceitasNutricionais = parteSobDemanda('as receitas', () => import('./biblioteca-receitas-nutricionais').then((parte) => parte.BibliotecaReceitasNutricionais), { compacta: true });
const CopiarRefeicaoDePlano = parteSobDemanda('a cópia de refeições', () => import('./copiar-refeicao-de-plano').then((parte) => parte.CopiarRefeicaoDePlano), { compacta: true });
const DuplicarPlanoDeOutroPaciente = parteSobDemanda('a cópia de outro paciente', () => import('./duplicar-plano-de-outro-paciente').then((parte) => parte.DuplicarPlanoDeOutroPaciente), { compacta: true });
const BibliotecaGruposSubstituicoes = parteSobDemanda('os grupos de substituições', () => import('./biblioteca-grupos-substituicoes').then((parte) => parte.BibliotecaGruposSubstituicoes), { compacta: true });
const PreviaReceitaPlano = parteSobDemanda('a simulação da receita', () => import('./previa-receita-plano').then((parte) => parte.PreviaReceitaPlano), { compacta: true });

/** Cenários não aplicados de um rascunho, guardados fora do editor só em memória (NUX-01). */
export interface CenariosGuardados {
  pacienteId: string;
  planoId: string;
  dono: string;
  lista: CenarioDefinido[];
}

interface EstadoCenarios {
  dono: string;
  planoId: string;
  lista: CenarioDefinido[];
}

const CENARIOS_VAZIOS: EstadoCenarios = { dono: '', planoId: '', lista: [] };

/** Ao voltar à aba, o resultado antigo não reaparece: só as alterações propostas, que precisam ser comparadas de novo. */
function restaurarCenarios(guardados: CenariosGuardados | null | undefined, pacienteId: string): EstadoCenarios {
  if (!guardados || guardados.pacienteId !== pacienteId || !guardados.lista.length) return CENARIOS_VAZIOS;
  return {
    dono: guardados.dono,
    planoId: guardados.planoId,
    lista: guardados.lista.map(({ chave, rotulo, nome, alteracoes }) => ({ chave, rotulo, nome, alteracoes }))
  };
}

interface PlanoAlimentarProfissionalProps {
  pacienteId: string;
  podeGerenciar: boolean;
  aoAlterarRascunho?: (alterado: boolean) => void;
  /** Modelo ou receita da biblioteca em edição: salvar o rascunho do plano não guarda esses dados. */
  aoAlterarBiblioteca?: (pendente: boolean) => void;
  /**
   * NUX-01: cenários não aplicados guardados pelo prontuário enquanto a nutricionista navega entre abas do mesmo paciente.
   * Só em memória; ao remontar, voltam sem resultado calculado.
   */
  cenariosGuardados?: CenariosGuardados | null;
  aoGuardarCenarios?: (guardados: CenariosGuardados | null) => void;
  aoRegistrarSalvamentoRascunho?: (salvar: (() => Promise<boolean>) | null) => void;
  selecoesCalculo: SelecaoCalculoLocal[];
  aoMudarSelecoesCalculo: Dispatch<SetStateAction<SelecaoCalculoLocal[]>>;
  /** FOOD06 P4-2b: com a área de restrições ligada (web e tenant), publicar passa pela conferência das restrições. */
  conferirRestricoes?: boolean;
}

/** A publicação foi recusada porque a lista de restrições mudou depois da conferência (NUX-A3). */
class ConferenciaRestricoesMudou extends Error {
  constructor(readonly reabertura: ReaberturaConferencia) {
    super('conferencia-mudou');
  }
}

type ModoProjecaoPaciente = 'rascunho' | 'impressao';
interface ProjecaoPacienteLocal {
  chave: string;
  ativacaoRevisao: number;
  modo: ModoProjecaoPaciente;
  dados: ApresentacaoPacientePlanoApi;
}

export function PlanoAlimentarProfissional({ pacienteId, podeGerenciar, aoAlterarRascunho, aoAlterarBiblioteca, cenariosGuardados, aoGuardarCenarios, aoRegistrarSalvamentoRascunho, selecoesCalculo, aoMudarSelecoesCalculo, conferirRestricoes = false }: PlanoAlimentarProfissionalProps) {
  const [planos, setPlanos] = useState<PlanoAlimentarResumoApi[]>([]);
  const [paginaPlanos, setPaginaPlanos] = useState(1);
  const [totalPlanos, setTotalPlanos] = useState(0);
  const paginaPlanosRef = useRef(1);
  const pacienteCarregadoRef = useRef(pacienteId);
  const controladorListaRef = useRef<AbortController | null>(null);
  const [plano, setPlano] = useState<PlanoAlimentarApi | null>(null);
  const planoAtualRef = useRef<PlanoAlimentarApi | null>(null);
  const pacienteAtualRef = useRef(pacienteId);
  const [projecaoPaciente, setProjecaoPaciente] = useState<ProjecaoPacienteLocal | null>(null);
  const [carregandoProjecao, setCarregandoProjecao] = useState(false);
  const sequenciaProjecao = useRef(0);
  const controladorProjecao = useRef<AbortController | null>(null);
  const [avaliacoes, setAvaliacoes] = useState<AvaliacaoAntropometricaApi[]>([]);
  const [numeroVersaoConsultada, setNumeroVersaoConsultada] = useState<number | null>(null);
  const [paginasAcompanhamento, setPaginasAcompanhamento] = useState<PaginasAcompanhamento>(paginasIniciaisAcompanhamento);
  const [versaoConsultada, setVersaoConsultada] = useState<VersaoPlanoAlimentarApi | null>(null);
  const [acompanhamento, setAcompanhamento] = useState<AcompanhamentoVersaoPlanoApi | null>(null);
  const [carregandoAcompanhamento, setCarregandoAcompanhamento] = useState(false);
  const [erroAcompanhamento, setErroAcompanhamento] = useState<string | null>(null);
  const [planoId, setPlanoId] = useState('');
  const [formulario, setFormulario] = useState<FormularioPlano>(() => formularioInicial());
  const [reconferiuApresentacao, setReconferiuApresentacao] = useState(true);
  const [tituloNovo, setTituloNovo] = useState('Plano alimentar');
  const [carregando, setCarregando] = useState(true);
  const [operacao, setOperacao] = useState<string | null>(null);
  // FOOD06 P4-2b: diálogo de conferência (null = fechado). Só em memória; nada vai para o navegador.
  const [conferencia, setConferencia] = useState<{ reabertura: ReaberturaConferencia | null } | null>(null);
  // FOOD06 M12-2: cenários só em memória, presos ao paciente, plano e rascunho; nada vai para o navegador.
  const [cenariosEstado, setCenariosEstado] = useState<EstadoCenarios>(() => restaurarCenarios(cenariosGuardados, pacienteId));
  const [cenarioRemovido, setCenarioRemovido] = useState<{ dono: string; cenario: CenarioDefinido; indice: number } | null>(null);
  const [referenciasCenarios, setReferenciasCenarios] = useState<EstadoReferenciasCenarios & { plano: string }>(() => ({ plano: '', ...referenciasCenariosIniciais() }));
  // Ao remontar, abre o plano em que os cenários foram montados; sem cenários guardados, o primeiro da lista.
  const planoInicialRef = useRef<string | undefined>(cenariosEstado.planoId || undefined);
  const [trocaPlanoPendente, setTrocaPlanoPendente] = useState<PlanoAlimentarResumoApi | null>(null);
  const [ativacaoNaoConfirmada, setAtivacaoNaoConfirmada] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);
  const [estadoAutosave, setEstadoAutosave] = useState<EstadoSalvamentoPlano>('salvo');
  const [ultimoSalvamentoConfirmado, setUltimoSalvamentoConfirmado] = useState<{ chave: string; data: Date } | null>(null);
  const [edicaoIndisponivel, setEdicaoIndisponivel] = useState(false);
  const [contextoEdicao, setContextoEdicao] = useState(0);
  const contextoEdicaoAtualRef = useRef(contextoEdicao);
  const [refeicoesAbertas, setRefeicoesAbertas] = useState<Set<string>>(() => new Set());
  const refeicoesRef = useRef<HTMLDivElement>(null);
  const receitasRef = useRef<HTMLDivElement>(null);
  const [alterado, setAlterado] = useState(false);
  const [copiaEmAndamento, setCopiaEmAndamento] = useState(false);
  const [podeDesfazerGrupo, setPodeDesfazerGrupo] = useState(false);
  /** Última aplicação de cenário. `depois` é o próprio formulário carregado: qualquer edição ou nova leitura o troca e encerra o desfazer. */
  const [aplicacaoCenario, setAplicacaoCenario] = useState<{ cenario: CenarioDefinido; antes: FormularioPlano; depois: FormularioPlano } | null>(null);
  const coordenadorEdicaoRef = useRef<CoordenadorEdicaoPlano<DocumentoEdicaoPlano> | null>(null);
  const posseEdicaoRef = useRef(false);
  const operacaoRascunhoRef = useRef<Promise<void> | null>(null);
  const documentoInicialEdicaoRef = useRef<DocumentoEdicaoPlano | null>(null);
  const compondoRef = useRef(false);
  const salvarRascunhoRef = useRef<() => Promise<boolean>>(async () => false);
  const copiaEmAndamentoRef = useRef<symbol | null>(null);
  const desfazerGrupoRef = useRef<{ contexto: string; itemChave: string; alternativas: AlternativaFormulario[] } | null>(null);
  const iniciarCopia = useCallback(() => {
    const token = Symbol('copia-refeicao');
    copiaEmAndamentoRef.current = token;
    coordenadorEdicaoRef.current?.configurar({ suspenso: true });
    setCopiaEmAndamento(true);
    return () => {
      if (copiaEmAndamentoRef.current !== token) return;
      copiaEmAndamentoRef.current = null;
      coordenadorEdicaoRef.current?.configurar({ suspenso: compondoRef.current });
      setCopiaEmAndamento(false);
    };
  }, []);
  const formularioAtualRef = useRef(formulario);
  // Desfazer e refazer: só na memória, e recomeçam a cada leitura do plano.
  const historicoRef = useRef<Passos<FormularioPlano>>(historicoVazio());
  const [passosHistorico, setPassosHistorico] = useState({ desfazer: 0, refazer: 0 });
  const guardarHistorico = useCallback((historico: Passos<FormularioPlano>) => {
    historicoRef.current = historico;
    setPassosHistorico({ desfazer: historico.passado.length, refazer: historico.futuro.length });
  }, []);
  useLayoutEffect(() => {
    formularioAtualRef.current = formulario;
  }, [formulario]);
  useLayoutEffect(() => {
    planoAtualRef.current = plano;
    pacienteAtualRef.current = pacienteId;
    contextoEdicaoAtualRef.current = contextoEdicao;
  }, [plano, pacienteId, contextoEdicao]);
  const [confirmarArquivo, setConfirmarArquivo] = useState(false);
  const [confirmarCriacao, setConfirmarCriacao] = useState(false);
  const [confirmarReconciliacao, setConfirmarReconciliacao] = useState(false);
  const sequenciaCarregamento = useRef(0);
  const sequenciaAcompanhamento = useRef(0);
  const sensoresArraste = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const componentesMacros = [formulario.carboidratosBasisPoints, formulario.proteinasBasisPoints, formulario.gordurasBasisPoints].map(interpretarNumeroEdicao);
  const somaMacros = componentesMacros.every((valor) => valor !== undefined) ? componentesMacros.reduce<number>((total, valor) => total + (valor ?? 0), 0) : undefined;
  // Condicao especial implica meta manual: e a saida que substitui a recusa.
  const metaManual = formulario.possuiCondicaoEspecial;
  const macrosPorPeso = metaManual && formulario.metodoMacrosManual === 'gramas_por_kg';
  const refeicoesMaterializadas = plano?.draft
    ? formularioDaVersao(plano.draft, avaliacoes[0]?.id ?? '').refeicoes
    : [];
  const materializacaoCompativel = estruturasDeRefeicoesCoincidem(formulario.refeicoes, refeicoesMaterializadas);
  const estadosAtivacaoEdicao = formulario.refeicoes.map((refeicao) => localizarAtivacaoRefeicao(plano?.draft, refeicao.chaveCliente));
  const ativacaoEdicaoCompleta = Boolean(plano?.draft) && estadosAtivacaoEdicao.every(Boolean);
  const resultadosVigentes = Boolean(
    plano?.draft && materializacaoCompativel && !alterado
      && plano.draft.edicaoEstado !== 'pendente' && plano.draft.edicaoEstado !== 'indisponivel'
      && ativacaoEdicaoCompleta
  );
  // Totais exibidos após ACK usam a materialização canônica retornada pelo
  // backend. O formulário local continua intacto para preservar caret/IME.
  const refeicoesParaResultado = resultadosVigentes && plano?.draft
    ? refeicoesMaterializadas.map((refeicao, indice) => ({
        ...refeicao,
        chaveCliente: formulario.refeicoes[indice]?.chaveCliente ?? refeicao.chaveCliente
      }))
    : formulario.refeicoes;

  const refeicoesPrevistas = refeicoesParaResultado.filter((refeicao) => {
    const estado = localizarAtivacaoRefeicao(plano?.draft, refeicao.chaveCliente);
    return estado?.ativa === true;
  }).map((refeicao) => ({
    itens: refeicao.itens.map((item) => ({
      porcaoGramas: Number(item.porcaoGramas),
      nutrientesPor100g: nutrientesNumericosEdicao(item.nutrientesPor100g)
    }))
  }));
  const subtotaisRefeicoes = refeicoesParaResultado.map((refeicao) => calcularSubtotalRefeicao(
    refeicao.itens.map((item) => ({
      identificacao: item.alimentoComposicaoId || item.descricao,
      porcaoGramas: Number(item.porcaoGramas),
      nutrientesPor100g: nutrientesNumericosEdicao(item.nutrientesPor100g)
    }))
  ));
  const todasRefeicoesAbertas = formulario.refeicoes.every((refeicao) => refeicoesAbertas.has(refeicao.chaveCliente));
  const pesoTotalGramas = refeicoesPrevistas.reduce(
    (soma, refeicao) => soma + refeicao.itens.reduce((parcial, item) => parcial + Number(item.porcaoGramas || 0), 0),
    0
  );
  // As metas vem do ultimo rascunho salvo. Enquanto houver alteracao pendente,
  // formula/fator/ajuste podem ja ter mudado, entao a comparacao e sinalizada
  // como defasada em vez de aparentar precisao que nao tem.
  const metasSalvas = plano?.draft?.calculo
    ? {
        metaEnergeticaKcal: plano.draft.calculo.metaEnergeticaKcal,
        metasMacronutrientes: plano.draft.calculo.metasMacronutrientes
      }
    : undefined;
  const aplicarPlano = useCallback((detalhe: PlanoAlimentarApi | null, avaliacoesAtuais: AvaliacaoAntropometricaApi[] = []) => {
    coordenadorEdicaoRef.current?.encerrar();
    coordenadorEdicaoRef.current = null;
    controladorProjecao.current?.abort();
    sequenciaProjecao.current += 1;
    setProjecaoPaciente(null);
    setCarregandoProjecao(false);
    setPlano(detalhe);
    setAtivacaoNaoConfirmada(false);
    setContextoEdicao((valor) => valor + 1);
    setPlanoId(detalhe?.id ?? '');
    const avaliacaoPadrao = avaliacoesAtuais[0]?.id ?? '';
    const draft = detalhe?.draft;
    desfazerGrupoRef.current = null;
    setPodeDesfazerGrupo(false);
    const indisponivel = draft?.edicaoEstado === 'indisponivel';
    setEdicaoIndisponivel(indisponivel);
    const formularioAplicado = draft?.documentoEdicao && !indisponivel
      ? formularioDoDocumento(draft.documentoEdicao, draft, avaliacaoPadrao)
      : draft ? formularioDaVersao(draft, avaliacaoPadrao) : formularioInicial(avaliacaoPadrao);
    formularioAtualRef.current = formularioAplicado;
    guardarHistorico(historicoVazio());
    documentoInicialEdicaoRef.current = draft ? documentoDoFormulario(formularioAplicado) : null;
    setFormulario(formularioAplicado);
    setReconferiuApresentacao(detalhe?.draft?.apresentacaoEstado !== 'indisponivel');
    setRefeicoesAbertas(new Set());
    setNumeroVersaoConsultada(detalhe?.current?.numero ?? null);
    setPaginasAcompanhamento(paginasIniciaisAcompanhamento);
    setVersaoConsultada(detalhe?.current ?? null);
    setAcompanhamento(null);
    setErroAcompanhamento(null);
    setAlterado(false);
    setEstadoAutosave(indisponivel ? 'incerto' : 'salvo');
  }, []);

  const edicaoEntreAbas = useCoordenacaoAbasPlano({
    pacienteId, planoId: plano?.id, habilitado: podeGerenciar,
    definirPosse: permitida => {
      posseEdicaoRef.current = permitida;
      coordenadorEdicaoRef.current?.configurar({ posseEdicao: permitida });
    },
    drenar: async () => {
      await coordenadorEdicaoRef.current?.aguardarEnvio();
      await operacaoRascunhoRef.current;
    },
    conferir: async signal => {
      const anterior = planoAtualRef.current;
      if (!anterior || pacienteAtualRef.current !== pacienteId) return false;
      const remoto = await obterPlanoAlimentar(pacienteId, anterior.id, signal);
      if (signal.aborted || pacienteAtualRef.current !== pacienteId || planoAtualRef.current?.id !== anterior.id) return false;
      const estado = coordenadorEdicaoRef.current?.estado;
      const mesmaBase = remoto.draft?.id === (estado?.precondicao.rascunhoIdEsperado ?? anterior.draft?.id)
        && (remoto.draft?.rascunhoRevisao ?? 0) === (estado?.precondicao.rascunhoRevisaoEsperada ?? anterior.draft?.rascunhoRevisao ?? 0);
      const bloqueado = estado && ['conflito', 'incerto', 'acesso-negado'].includes(estado.status);
      if (bloqueado || (estado?.alterado && (!mesmaBase || remoto.arquivadoEm))) {
        setErro('O rascunho precisa ser reconferido. Suas alterações locais foram preservadas. Use Recarregar rascunho para descartar e conferir a versão salva.');
        return false;
      }
      if (!mesmaBase || remoto.current?.id !== anterior.current?.id || remoto.arquivadoEm !== anterior.arquivadoEm) {
        if (estado?.alterado) return false;
        aplicarPlano(remoto, avaliacoes);
      } else {
        // Uma leitura de foco com a mesma base não reinicia o ciclo de60s,
        // reidrata campos ou perde o foco/IME. Só reconcilia estado operacional.
        reconciliarDetalheAtivacao(remoto);
      }
      return !remoto.arquivadoEm && remoto.draft?.edicaoEstado !== 'indisponivel';
    }
  });
  const permiteEscreverRascunho = edicaoEntreAbas.permiteEscrever;

  const carregar = useCallback(async (preferido?: string, paginaSolicitada?: number) => {
    const sequencia = ++sequenciaCarregamento.current;
    controladorProjecao.current?.abort();
    sequenciaProjecao.current += 1;
    setProjecaoPaciente(null);
    setCarregandoProjecao(false);
    controladorListaRef.current?.abort();
    const controlador = new AbortController();
    controladorListaRef.current = controlador;
    setCarregando(true);
    setErro(null);
    if (pacienteCarregadoRef.current !== pacienteId) {
      pacienteCarregadoRef.current = pacienteId;
      paginaPlanosRef.current = 1;
      setPaginaPlanos(1);
      setTotalPlanos(0);
      setPlanos([]);
      setAvaliacoes([]);
      aplicarPlano(null, []);
    }
    try {
      let paginaConsultada = paginaSolicitada ?? paginaPlanosRef.current;
      let resposta = await listarPlanosAlimentares(
        pacienteId,
        { pagina: paginaConsultada, limite: LIMITE_PLANOS_LISTA },
        controlador.signal
      );
      const ultimaPagina = Math.max(1, Math.ceil(resposta.total / LIMITE_PLANOS_LISTA));
      if (!resposta.itens.length && paginaConsultada > ultimaPagina) {
        paginaConsultada = ultimaPagina;
        resposta = await listarPlanosAlimentares(
          pacienteId,
          { pagina: paginaConsultada, limite: LIMITE_PLANOS_LISTA },
          controlador.signal
        );
      }
      if (sequencia !== sequenciaCarregamento.current) return;
      const lista = resposta.itens;
      const selecionado = lista.find((item) => item.id === preferido) ?? lista[0];
      const [detalhe, serie] = await Promise.all([
        selecionado ? obterPlanoAlimentar(pacienteId, selecionado.id) : Promise.resolve(null),
        podeGerenciar ? listarAvaliacoesAntropometricas(pacienteId) : Promise.resolve({ avaliacoes: [] })
      ]);
      if (sequencia !== sequenciaCarregamento.current) return;
      paginaPlanosRef.current = paginaConsultada;
      setPaginaPlanos(paginaConsultada);
      setTotalPlanos(resposta.total);
      setPlanos(lista);
      setAvaliacoes(serie.avaliacoes);
      aplicarPlano(detalhe, serie.avaliacoes);
      return true;
    } catch (erroAtual) {
      if (sequencia !== sequenciaCarregamento.current) return;
      setErro(mensagemFalhaInterface(erroAtual, 'Não foi possível carregar os planos alimentares.'));
    } finally {
      if (sequencia === sequenciaCarregamento.current) setCarregando(false);
    }
  }, [aplicarPlano, pacienteId, podeGerenciar]);

  useEffect(() => {
    paginaPlanosRef.current = 1;
    void carregar(planoInicialRef.current, 1);
    return () => {
      sequenciaCarregamento.current += 1;
      controladorListaRef.current?.abort();
    };
  }, [carregar]);

  useEffect(() => {
    const versao = plano?.draft;
    if (!podeGerenciar || !plano || !versao || versao.edicaoEstado === 'indisponivel') {
      coordenadorEdicaoRef.current = null;
      return;
    }
    const inicial = documentoInicialEdicaoRef.current
      ?? documentoDoFormulario(formularioDaVersao(versao, avaliacoes[0]?.id ?? ''));
    let ultimaRevisaoConfirmadaNotificada = versao.rascunhoRevisao ?? 0;
    const coordenador = new CoordenadorEdicaoPlano<DocumentoEdicaoPlano>({
      documentoInicial: inicial,
      precondicao: { rascunhoIdEsperado: versao.id, rascunhoRevisaoEsperada: versao.rascunhoRevisao ?? 0 },
      enviar: async (documento, precondicao, signal) => {
        const bytes = new TextEncoder().encode(JSON.stringify(documento)).byteLength;
        if (bytes > LIMITE_BYTES_DOCUMENTO_EDICAO) throw Object.assign(new Error('O rascunho ultrapassa o limite de segurança.'), { status: 413 });
        const chavesDocumento = new Set(documento.refeicoes.flatMap((refeicao) => refeicao.itens.flatMap((item) => [
          ...item.substituicoes ?? []
        ].map((alternativa) => alternativa.chaveCliente))));
        const itensDocumento = new Map(documento.refeicoes.flatMap((refeicao) => refeicao.itens.map((item) => [item.chaveCliente, new Set((item.substituicoes ?? []).map((alternativa) => alternativa.chaveCliente))] as const)));
        const copiasEquivalencia = formularioAtualRef.current.refeicoes.flatMap((refeicao) => refeicao.itens.flatMap((item) => item.substituicoes.flatMap((alternativa) => {
          const origem = alternativa.origemCopiaEquivalencia;
          if (!origem || !chavesDocumento.has(alternativa.chaveCliente) || !itensDocumento.get(item.chaveCliente)?.has(alternativa.chaveCliente)) return [];
          return [{
            pacienteOrigemId: origem.pacienteOrigemId,
            planoOrigemId: origem.planoOrigemId,
            versaoIdOrigem: origem.versaoIdOrigem,
            numeroVersaoOrigem: origem.numeroVersaoOrigem,
            ...(origem.rascunhoRevisaoOrigemEsperada !== undefined ? { rascunhoRevisaoOrigemEsperada: origem.rascunhoRevisaoOrigemEsperada } : {}),
            itemChaveOrigem: origem.itemChaveOrigem,
            alternativaChaveOrigem: origem.alternativaChaveOrigem,
            itemChaveDestino: item.chaveCliente,
            alternativaChaveDestino: alternativa.chaveCliente
          }];
        })));
        const salvo = await salvarEdicaoPlanoAlimentar(pacienteId, plano.id, {
          ...precondicao,
          documento,
          ...(copiasEquivalencia.length ? { copiasEquivalencia } : {})
        }, signal);
        if (salvo.id !== precondicao.rascunhoIdEsperado || !Number.isSafeInteger(salvo.rascunhoRevisao) || salvo.rascunhoRevisao !== precondicao.rascunhoRevisaoEsperada + 1) {
          throw Object.assign(new Error('A confirmação da revisão não pôde ser reconciliada.'), { status: 502 });
        }
        if (!signal.aborted && pacienteAtualRef.current === pacienteId && planoAtualRef.current?.id === plano.id) {
          if (copiasEquivalencia.length) {
            const chavesConfirmadas = new Set(copiasEquivalencia.map((copia) => `${copia.itemChaveDestino}:${copia.alternativaChaveDestino}`));
            const atual = formularioAtualRef.current;
            const reconciliado = {
              ...atual,
              refeicoes: atual.refeicoes.map((refeicao) => ({
                ...refeicao,
                itens: refeicao.itens.map((item) => ({
                  ...item,
                  substituicoes: item.substituicoes.map((alternativa) => {
                    if (!chavesConfirmadas.has(`${item.chaveCliente}:${alternativa.chaveCliente}`)) return alternativa;
                    const persistida = { ...alternativa };
                    delete persistida.origemCopiaEquivalencia;
                    return persistida;
                  })
                }))
              }))
            };
            formularioAtualRef.current = reconciliado;
            // Voltar a antes da conferência reenviaria a cópia da equivalência.
            guardarHistorico(historicoVazio());
            setFormulario(reconciliado);
          }
          setPlano((atual) => {
            if (!atual || atual.id !== plano.id || atual.draft?.id !== salvo.id) return atual;
            const ativacaoObsoleta = (salvo.ativacaoRevisao ?? 0) < Math.max(
              atual.ativacaoRevisao ?? 0,
              atual.draft.ativacaoRevisao ?? 0
            );
            const draft = {
              ...atual.draft,
              ...salvo,
              ...(ativacaoObsoleta ? {
                ativoParaPaciente: atual.draft.ativoParaPaciente ?? atual.ativoParaPaciente,
                ativacaoRevisao: Math.max(atual.ativacaoRevisao ?? 0, atual.draft.ativacaoRevisao ?? 0),
                ativacaoEdicao: atual.draft.ativacaoEdicao,
                ativacaoRefeicoes: atual.draft.ativacaoRefeicoes,
                resumoRefeicoesAtivas: atual.draft.resumoRefeicoesAtivas
              } : {})
            };
            if (salvo.edicaoEstado === 'pendente' || salvo.edicaoEstado === 'indisponivel') {
              draft.calculo = undefined;
              draft.totais = undefined;
              draft.refeicoes = [];
              draft.revisadaEm = undefined;
            }
            return {
              ...atual,
              ...(ativacaoObsoleta ? {} : {
                ativoParaPaciente: salvo.ativoParaPaciente ?? atual.ativoParaPaciente,
                ativacaoRevisao: salvo.ativacaoRevisao ?? atual.ativacaoRevisao
              }),
              draft
            };
          });
        }
        return { id: salvo.id, rascunhoRevisao: salvo.rascunhoRevisao! };
      },
      notificar: () => {
        const estado = coordenador.estado;
        if (estado.status === 'salvando') { desfazerGrupoRef.current = null; setPodeDesfazerGrupo(false); }
        if (estado.precondicao.rascunhoRevisaoEsperada > ultimaRevisaoConfirmadaNotificada) {
          setUltimoSalvamentoConfirmado({ chave: `${pacienteId}:${plano.id}:${versao.id}`, data: new Date() });
        }
        ultimaRevisaoConfirmadaNotificada = estado.precondicao.rascunhoRevisaoEsperada;
        setEstadoAutosave(estado.status);
        setAlterado(estado.alterado);
      }
    });
    coordenador.configurar({ posseEdicao: posseEdicaoRef.current });
    coordenadorEdicaoRef.current = coordenador;
    coordenador.iniciar();
    const documentoAtual = documentoDoFormulario(formularioAtualRef.current);
    if (JSON.stringify(documentoAtual) !== JSON.stringify(inicial)) coordenador.alterar(documentoAtual);
    return () => {
      if (coordenadorEdicaoRef.current === coordenador) coordenadorEdicaoRef.current = null;
      coordenador.encerrar();
    };
  }, [pacienteId, plano?.id, plano?.draft?.id, avaliacoes[0]?.id, podeGerenciar, contextoEdicao]);

  useEffect(() => {
    coordenadorEdicaoRef.current?.configurar({ suspenso: copiaEmAndamento || compondoRef.current });
  }, [copiaEmAndamento]);

  useEffect(() => {
    if (!plano || numeroVersaoConsultada === null) return;
    const resumo = plano.historico.find((versao) => versao.numero === numeroVersaoConsultada);
    const versaoPublicada = resumo?.status === 'publicada' || plano.current?.numero === numeroVersaoConsultada;
    const sequencia = ++sequenciaAcompanhamento.current;
    const controlador = new AbortController();
    setCarregandoAcompanhamento(true);
    setErroAcompanhamento(null);
    setAcompanhamento(null);
    setVersaoConsultada(plano.current?.numero === numeroVersaoConsultada ? plano.current : null);
    const detalhe = plano.current?.numero === numeroVersaoConsultada
      ? Promise.resolve(plano.current)
      : obterVersaoPlanoAlimentar(pacienteId, plano.id, numeroVersaoConsultada, controlador.signal);
    void Promise.all([
      detalhe,
      versaoPublicada
        ? obterAcompanhamentoVersaoPlanoAlimentar(
            pacienteId,
            plano.id,
            numeroVersaoConsultada,
            {
              paginaCheckins: paginasAcompanhamento.checkins,
              paginaQuestionarios: paginasAcompanhamento.questionarios,
              paginaEscolhas: paginasAcompanhamento.escolhas,
              limite: 25
            },
            controlador.signal
          )
        : Promise.resolve(null)
    ]).then(([versao, fatos]) => {
      if (controlador.signal.aborted || sequencia !== sequenciaAcompanhamento.current) return;
      setVersaoConsultada(versao);
      setAcompanhamento(fatos);
    }).catch((erroAtual: unknown) => {
      if (controlador.signal.aborted || sequencia !== sequenciaAcompanhamento.current) return;
      setAcompanhamento(null);
      setErroAcompanhamento(mensagemFalhaInterface(erroAtual, 'Não foi possível consultar o acompanhamento desta versão.'));
    }).finally(() => {
      if (!controlador.signal.aborted && sequencia === sequenciaAcompanhamento.current) {
        setCarregandoAcompanhamento(false);
      }
    });
    return () => controlador.abort();
  }, [numeroVersaoConsultada, pacienteId, paginasAcompanhamento, plano]);

  function consultarVersao(numero: number | null) {
    setPaginasAcompanhamento(paginasIniciaisAcompanhamento);
    setNumeroVersaoConsultada(numero);
  }

  function mudarPaginaAcompanhamento(grupo: GrupoPaginacaoAcompanhamento, pagina: number) {
    setPaginasAcompanhamento((atual) => ({ ...atual, [grupo]: pagina }));
  }

  const [modeloNaoSalvo, setModeloNaoSalvo] = useState(false);
  const [receitaNaoSalva, setReceitaNaoSalva] = useState(false);
  useInformarRascunho(alterado, aoAlterarRascunho);
  useInformarRascunho(modeloNaoSalvo || receitaNaoSalva, aoAlterarBiblioteca);

  useProtecaoAlteracoesNaoSalvas(alterado);

  function atualizar(mutacao: (atual: FormularioPlano) => FormularioPlano, doHistorico?: Passos<FormularioPlano>) {
    if (!podeGerenciar || !permiteEscreverRascunho() || operacao === 'revisando' || operacao === 'publicando' || operacao === 'confirmando-previa') return;
    controladorProjecao.current?.abort();
    sequenciaProjecao.current += 1;
    setCarregandoProjecao(false);
    const anterior = formularioAtualRef.current;
    const proximo = mutacao(anterior);
    if (doHistorico || proximo !== anterior) {
      guardarHistorico(doHistorico ?? registrarPasso(historicoRef.current, anterior, estruturaFormulario(anterior) === estruturaFormulario(proximo), Date.now()));
    }
    formularioAtualRef.current = proximo;
    setFormulario(proximo);
    const coordenador = coordenadorEdicaoRef.current;
    if (coordenador) coordenador.alterar(documentoDoFormulario(proximo));
    else setAlterado(true);
    if (desfazerGrupoRef.current) {
      const alvoUndo = proximo.refeicoes.flatMap((refeicao) => refeicao.itens).find((item) => item.chaveCliente === desfazerGrupoRef.current?.itemChave);
      const alternativasAtuais = new Map(alvoUndo?.substituicoes.map((alternativa) => [alternativa.chaveCliente, alternativa]) ?? []);
      if (desfazerGrupoRef.current.alternativas.some((alternativa) => JSON.stringify(alternativasAtuais.get(alternativa.chaveCliente)) !== JSON.stringify(alternativa))) {
        desfazerGrupoRef.current = null;
        setPodeDesfazerGrupo(false);
      }
    }
    setSucesso(null);
    setProjecaoPaciente(null);
  }

  function andarNoHistorico(sentido: 'desfazer' | 'refazer') {
    const atual = formularioAtualRef.current;
    const passo = (sentido === 'desfazer' ? desfazerPasso : refazerPasso)(historicoRef.current, atual);
    if (!passo) return;
    // O servidor não aceita de volta uma troca com equivalência que já saiu do rascunho (mesma regra do desfazer do cenário).
    if (!podeVoltarAoFormulario(passo.valor, atual)) {
      guardarHistorico(historicoVazio());
      setErro('Este passo mexe em uma troca com equivalência conferida e não pode ser recuperado por aqui. Aplique a troca de novo no alimento.');
      return;
    }
    setErro(null);
    atualizar(() => passo.valor, passo.passos);
    setSucesso(sentido === 'desfazer' ? 'Última alteração desfeita.' : 'Alteração refeita.');
  }

  /** Abre a refeição escolhida no índice e leva a tela e o foco até ela. */
  function irParaRefeicao(chave: string) {
    setRefeicoesAbertas((atuais) => new Set(atuais).add(chave));
    window.setTimeout(() => {
      const alvo = refeicoesRef.current?.querySelector<HTMLElement>(`[data-refeicao-id="${CSS.escape(chave)}"]`);
      alvo?.scrollIntoView({ block: 'start' });
      alvo?.focus({ preventScroll: true });
    }, 0);
  }

  const donoCenarios = plano?.draft ? `${pacienteId}:${plano.id}:${plano.draft.id}` : '';
  // Trocar de plano ou de rascunho descarta os cenários; o recarregamento (dono vazio por instantes) os preserva.
  if (donoCenarios && cenariosEstado.dono && cenariosEstado.dono !== donoCenarios) setCenariosEstado(CENARIOS_VAZIOS);
  const cenarios = donoCenarios && cenariosEstado.dono === donoCenarios ? cenariosEstado.lista : [];
  // FOOD06 L5 (NUX-02): respostas das referências DRI dos cenários só no estado do editor, por plano; trocar de plano as descarta.
  const planoReferencias = plano ? `${pacienteId}:${plano.id}` : '';
  if (planoReferencias && referenciasCenarios.plano !== planoReferencias) setReferenciasCenarios({ plano: planoReferencias, ...referenciasCenariosIniciais() });
  useEffect(() => {
    aoGuardarCenarios?.(cenariosEstado.dono && cenariosEstado.lista.length ? { pacienteId, ...cenariosEstado, lista: cenariosParaGuardar(cenariosEstado.lista) } : null);
  }, [cenariosEstado, pacienteId, aoGuardarCenarios]);
  const cenariosCheios = cenarios.length >= LIMITE_CENARIOS_RASCUNHO;
  // M12-3 (decisão do proprietário, 2026-12-06): o cenário composto é montado pelos diálogos, com "Adicionar ao
  // Cenário N"; ocupa uma vaga e volta a "Ainda não calculado" a cada alteração adicionada.
  const cenariosReceptores = cenarios.filter((c) => c.alteracoes.length < LIMITE_OPERACOES_CENARIO).map((c) => ({ chave: c.chave, rotulo: c.rotulo, titulo: nomeCenario(c), resumo: c.alteracoes.map((x) => x.literal).join('; ') }));
  function adicionarCenario(operacao: OperacaoCenario, literal: string, destino?: string): ResultadoAdicionarCenario {
    if (!donoCenarios) return { ok: false, motivo: 'Abra um rascunho calculável antes de montar cenários.' };
    if (destino) {
      const alvo = cenarios.find((c) => c.chave === destino);
      if (!alvo) return { ok: false, motivo: 'O cenário não está mais na lista. Escolha outro ou adicione como novo cenário.' };
      const motivo = motivoRecusaOperacaoCenario(alvo.alteracoes.map((a) => a.operacao), operacao);
      if (motivo) return { ok: false, motivo };
      setCenariosEstado((atual) => ({ ...atual, lista: atual.lista.map((c) => c.chave === destino ? { chave: c.chave, rotulo: c.rotulo, nome: c.nome, alteracoes: [...c.alteracoes, { literal, operacao }] } : c) }));
      return { ok: true, rotulo: alvo.rotulo };
    }
    const novo = novoCenario(cenarios, [{ literal, operacao }]);
    if (!novo) return { ok: false, motivo: 'Limite de três cenários atingido. Remova um cenário ou junte esta alteração a um cenário existente.' };
    if (cenarios.some((c) => c.alteracoes.length === 1 && JSON.stringify(c.alteracoes[0].operacao) === JSON.stringify(operacao))) return { ok: false, motivo: 'Este cenário já foi adicionado.' };
    setCenariosEstado({ dono: donoCenarios, planoId: plano?.id ?? '', lista: [...cenarios, novo] });
    return { ok: true, rotulo: novo.rotulo };
  }
  function removerCenario(chave: string) {
    const indice = cenarios.findIndex((c) => c.chave === chave);
    if (indice >= 0) setCenarioRemovido({ dono: donoCenarios, cenario: cenarios[indice], indice });
    setCenariosEstado((atual) => ({ ...atual, lista: atual.lista.filter((c) => c.chave !== chave) }));
  }
  const removidoVisivel = cenarioRemovido && cenarioRemovido.dono === donoCenarios && !cenarios.some((c) => c.chave === cenarioRemovido.cenario.chave || c.rotulo === cenarioRemovido.cenario.rotulo) ? cenarioRemovido : null;
  function desfazerRemocaoCenario() {
    if (!removidoVisivel || cenarios.length >= LIMITE_CENARIOS_RASCUNHO) return;
    const { cenario, indice } = removidoVisivel;
    setCenariosEstado((atual) => ({ dono: donoCenarios, planoId: plano?.id ?? '', lista: atual.dono === donoCenarios ? [...atual.lista.slice(0, indice), cenario, ...atual.lista.slice(indice)] : [cenario] }));
    setCenarioRemovido(null);
    verCenarios();
  }
  /** Atalho dos diálogos. Espera o diálogo fechar, porque ele devolve o foco a quem o abriu. */
  function verCenarios() {
    window.setTimeout(() => {
      const painel = document.getElementById(ID_PAINEL_CENARIOS);
      painel?.scrollIntoView({ block: 'start' });
      painel?.focus({ preventScroll: true });
    }, 0);
  }
  /** NUX-B-5: devolve o rascunho ao que era antes do cenário, pelo salvamento comum, e o cenário volta para a lista. */
  function desfazerAplicacaoCenario() {
    if (!aplicacaoCenario || formularioAtualRef.current !== aplicacaoCenario.depois || !permiteEscreverRascunho()) return;
    const { cenario, antes } = aplicacaoCenario;
    setAplicacaoCenario(null);
    atualizar(() => antes);
    setCenariosEstado((atual) => atual.dono !== donoCenarios || atual.lista.length >= LIMITE_CENARIOS_RASCUNHO || atual.lista.some((c) => c.chave === cenario.chave || c.rotulo === cenario.rotulo)
      ? atual : { ...atual, lista: [...atual.lista, { chave: cenario.chave, rotulo: cenario.rotulo, nome: cenario.nome, alteracoes: cenario.alteracoes }] });
    setSucesso(`Aplicação do ${nomeCenario(cenario)} desfeita na tela. Salve o rascunho para confirmar.`);
  }
  // NUX-B-04: a lista nova faz o resultado em voo ser descartado (mesma conferência do "adicionar"); sem resultado, exige recalcular.
  function removerAlteracaoCenario(chave: string, indice: number) {
    setCenariosEstado((atual) => ({ ...atual, lista: atual.lista.map((c) => c.chave === chave && c.alteracoes.length > 1
      ? { chave: c.chave, rotulo: c.rotulo, nome: c.nome, alteracoes: c.alteracoes.filter((_, i) => i !== indice) } : c) }));
  }
  function conferirBasePrevia(p:Pick<PedidoPreviaMicronutrientes,'rascunhoIdEsperado'|'rascunhoRevisaoEsperada'>, operacaoPermitida?:Promise<void>) {
    const c=coordenadorEdicaoRef.current,operacaoAtual=operacaoRascunhoRef.current;
    return Boolean(contextoEdicaoAtualRef.current===contextoEdicao&&(!operacaoAtual||operacaoAtual===operacaoPermitida)&&permiteEscreverRascunho()&&posseEdicaoRef.current&&c&&!c.estado.alterado&&c.estado.status==='salvo'&&c.estado.precondicao.rascunhoIdEsperado===p.rascunhoIdEsperado&&c.estado.precondicao.rascunhoRevisaoEsperada===p.rascunhoRevisaoEsperada&&pacienteAtualRef.current===pacienteId&&planoAtualRef.current?.id===plano?.id);
  }
  function invalidarBasePrevia(status:number,p:Pick<PedidoPreviaMicronutrientes,'rascunhoIdEsperado'|'rascunhoRevisaoEsperada'>){
    if(!conferirBasePrevia(p))return;
    coordenadorEdicaoRef.current?.invalidar(status===409?'conflito':'acesso-negado');
  }
  /** `enviar` substitui a confirmação M04 pela aplicação da alternativa composta (M12-3); o resto do fluxo é o mesmo. */
  async function confirmarPreviaEditor(p:PedidoOperacaoPrevia,fingerprint:string,signal:AbortSignal,enviar?:(planoId:string,signal:AbortSignal)=>Promise<unknown>):Promise<boolean>{
    if(!plano?.draft||copiaEmAndamentoRef.current||!conferirBasePrevia(p))return false;
    const planoConfirmado=plano.id,coordenadorOriginal=coordenadorEdicaoRef.current;
    const contextoOriginal=contextoEdicao;
    let sequenciaEsperada=sequenciaCarregamento.current;
    const pertence=()=>pacienteAtualRef.current===pacienteId&&planoAtualRef.current?.id===planoConfirmado&&contextoEdicaoAtualRef.current===contextoOriginal&&coordenadorEdicaoRef.current===coordenadorOriginal&&sequenciaCarregamento.current===sequenciaEsperada;
    const abertasConfirmadas=new Set(refeicoesAbertas);
    let concluir!:()=>void;const fim=new Promise<void>(resolve=>{concluir=resolve;});
    operacaoRascunhoRef.current=fim;
    const liberar=iniciarCopia();setOperacao('confirmando-previa');setErro(null);
    try{
      await coordenadorOriginal?.aguardarEnvio();
      if(signal.aborted||!conferirBasePrevia(p,fim))return false;
      if(enviar)await enviar(planoConfirmado,signal);else await confirmarPreviaMicronutrientesPlano(pacienteId,planoConfirmado,p,fingerprint,signal);
      if(signal.aborted||!pertence()||!conferirBasePrevia(p,fim))return false;
      sequenciaEsperada=sequenciaCarregamento.current+1;
      const recarregado=await carregar(planoConfirmado);
      if(signal.aborted||sequenciaCarregamento.current!==sequenciaEsperada||pacienteAtualRef.current!==pacienteId||planoAtualRef.current?.id!==planoConfirmado)return false;
      if(!recarregado)throw new Error('Leitura posterior à confirmação indisponível.');
      setRefeicoesAbertas(new Set(formularioAtualRef.current.refeicoes.filter(r=>abertasConfirmadas.has(r.chaveCliente)).map(r=>r.chaveCliente)));
      setSucesso('Alteração confirmada no rascunho. A publicação permanece separada.');return true;
    }catch(e){
      if(signal.aborted||!pertence())return false;
      const status=e instanceof ErroApiPlanoAlimentar?e.status:0;
      coordenadorOriginal?.invalidar(status===409?'conflito':[401,403,404].includes(status)?'acesso-negado':'incerto');
      setErro('Não foi possível confirmar a alteração. Suas informações locais foram preservadas; confira o rascunho antes de continuar.');return false;
    }finally{
      if(operacaoRascunhoRef.current===fim)operacaoRascunhoRef.current=null;
      concluir();liberar();setOperacao(atual=>atual==='confirmando-previa'?null:atual);
    }
  }

  async function aplicarGrupoAoItem(itemAlvo: ItemFormulario, alternativas: AlternativaAplicadaGrupo[], contexto: string, signal: AbortSignal): Promise<boolean> {
    if (signal.aborted || !plano?.draft || alternativas.length === 0) return false;
    if (copiaEmAndamentoRef.current) return false;
    const liberar = iniciarCopia();
    try {
      await coordenadorEdicaoRef.current?.aguardarEnvio();
      if (signal.aborted) return false;
      const contextoAtual = `${pacienteId}:${plano.id}:${plano.draft.id}:${contextoEdicao}`;
      if (contexto !== contextoAtual || pacienteAtualRef.current !== pacienteId || planoAtualRef.current?.id !== plano.id
        || planoAtualRef.current?.draft?.id !== plano.draft.id || !posseEdicaoRef.current || !permiteEscreverRascunho()) return false;
      const formularioAtual = formularioAtualRef.current;
      const refeicaoAlvo = formularioAtual.refeicoes.find((refeicao) => refeicao.itens.some((item) => item.chaveCliente === itemAlvo.chaveCliente));
      const itemAtual = refeicaoAlvo?.itens.find((item) => item.chaveCliente === itemAlvo.chaveCliente);
      if (!itemAtual || itemAtual.substituicoes.length + alternativas.length > 20) {
        setErro('O item não está mais disponível ou atingiria o limite de 20 alternativas.'); return false;
      }
      const novas: AlternativaFormulario[] = alternativas.map((alternativa) => ({
        chaveCliente: alternativa.chaveCliente,
        alimentoComposicaoId: alternativa.origem === 'catalogo' ? alternativa.alimentoId : undefined,
        alimentoPersonalizado: alternativa.origem === 'custom' && alternativa.revisao ? { id: alternativa.alimentoId, revisao: alternativa.revisao, aplicacaoId: alternativa.origemGrupo.aplicacaoId } : undefined,
        descricao: alternativa.descricao,
        quantidade: alternativa.quantidade,
        unidade: alternativa.unidade,
        porcaoGramas: alternativa.porcaoGramas,
        nutrientesPor100g: alternativa.nutrientesPor100g as NutrientesEdicao,
        micronutrientesPor100g: alternativa.micronutrientesPor100g as MicronutrientesEdicao | undefined,
        fonteRotulo: alternativa.origem === 'custom' ? 'Alimento personalizado' : 'Catálogo',
        medidaCaseira: alternativa.medidaCaseira,
        referenciaMedidaCaseira: alternativa.referenciaMedidaCaseira,
        equivalencia: alternativa.equivalencia,
        preferida: false,
        liberadaParaPaciente: false,
        origemGrupo: alternativa.origemGrupo
      }));
      const proximo = {
        ...formularioAtual,
        refeicoes: formularioAtual.refeicoes.map((refeicao) => ({
          ...refeicao,
          itens: refeicao.itens.map((item) => item.chaveCliente === itemAlvo.chaveCliente
            ? { ...item, substituicoes: [...item.substituicoes, ...novas] } : item)
        }))
      };
      if (new TextEncoder().encode(JSON.stringify(documentoDoFormulario(proximo))).byteLength > LIMITE_BYTES_DOCUMENTO_EDICAO) {
        setErro('A aplicação excederia o limite do rascunho. Remova itens ou informações antes de tentar novamente.'); return false;
      }
      atualizar(() => proximo);
      desfazerGrupoRef.current = { contexto, itemChave: itemAlvo.chaveCliente, alternativas: novas };
      setPodeDesfazerGrupo(true);
      return true;
    } finally { liberar(); }
  }

  async function desfazerGrupo(contexto: string): Promise<boolean> {
    const registro = desfazerGrupoRef.current;
    if (!registro || registro.contexto !== contexto || !plano?.draft || copiaEmAndamentoRef.current
      || !posseEdicaoRef.current || !permiteEscreverRascunho()
      || coordenadorEdicaoRef.current?.estado.status === 'salvando') return false;
    const contextoAtual = `${pacienteId}:${plano.id}:${plano.draft.id}:${contextoEdicao}`;
    if (contextoAtual !== contexto || planoAtualRef.current?.id !== plano.id || pacienteAtualRef.current !== pacienteId) return false;
    const alvo = formularioAtualRef.current.refeicoes.flatMap((refeicao) => refeicao.itens).find((item) => item.chaveCliente === registro.itemChave);
    if (!alvo) return false;
    const porChave = new Map(alvo.substituicoes.map((alternativa) => [alternativa.chaveCliente, alternativa]));
    if (registro.alternativas.some((alternativa) => JSON.stringify(porChave.get(alternativa.chaveCliente)) !== JSON.stringify(alternativa))) return false;
    const chaves = new Set(registro.alternativas.map((alternativa) => alternativa.chaveCliente));
    atualizar((atual) => ({
      ...atual,
      refeicoes: atual.refeicoes.map((refeicao) => ({
        ...refeicao,
        itens: refeicao.itens.map((item) => item.chaveCliente === registro.itemChave
          ? { ...item, substituicoes: item.substituicoes.filter((alternativa) => !chaves.has(alternativa.chaveCliente)) }
          : item)
      }))
    }));
    desfazerGrupoRef.current = null;
    setPodeDesfazerGrupo(false);
    return true;
  }

  async function carregarProjecaoPaciente(modo: ModoProjecaoPaciente) {
    const versao = modo === 'impressao' ? plano?.current : plano?.draft;
    if (!plano || !versao || operacao || ativacaoNaoConfirmada || (modo === 'rascunho' && alterado) || (modo === 'impressao' && versao.status !== 'publicada')) return;

    controladorProjecao.current?.abort();
    const controlador = new AbortController();
    controladorProjecao.current = controlador;
    const sequencia = ++sequenciaProjecao.current;
    const ativacaoRevisao = plano.ativacaoRevisao ?? 0;
    const chave = `${pacienteId}:${plano.id}:${versao.numero}:${versao.id}`;
    setProjecaoPaciente(null);
    setCarregandoProjecao(true);
    setErro(null);
    try {
      const dados = await obterApresentacaoPacientePlano(pacienteId, plano.id, versao.numero, controlador.signal);
      const planoAtual = planoAtualRef.current;
      if (
        controlador.signal.aborted || sequencia !== sequenciaProjecao.current ||
        pacienteAtualRef.current !== pacienteId || planoAtual?.id !== plano.id ||
        (planoAtual.ativacaoRevisao ?? 0) !== ativacaoRevisao ||
        (modo === 'impressao' ? planoAtual.current?.id : planoAtual.draft?.id) !== versao.id
      ) return;
      if (dados.apresentacaoEstado === 'indisponivel') {
        throw new Error('A apresentação do paciente está indisponível. Revise a configuração antes de continuar.');
      }

      flushSync(() => setProjecaoPaciente({ chave, modo, dados, ativacaoRevisao }));
      if (modo === 'impressao') {
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        const atual = planoAtualRef.current;
        const alvo = document.querySelector<HTMLElement>('[data-impressao-paciente-chave]');
        if (
          controlador.signal.aborted || sequencia !== sequenciaProjecao.current ||
          pacienteAtualRef.current !== pacienteId || atual?.id !== plano.id || atual.current?.id !== versao.id ||
          (atual.ativacaoRevisao ?? 0) !== ativacaoRevisao ||
          alvo?.dataset.impressaoPacienteChave !== chave
        ) return;
        window.print();
      }
    } catch (falha: unknown) {
      if (!controlador.signal.aborted && sequencia === sequenciaProjecao.current) {
        setProjecaoPaciente(null);
        setErro(mensagemFalhaInterface(falha, 'Não foi possível preparar a apresentação do paciente. Nenhum conteúdo foi enviado à impressão.'));
      }
    } finally {
      if (sequencia === sequenciaProjecao.current) setCarregandoProjecao(false);
    }
  }

  useEffect(() => () => {
    sequenciaProjecao.current += 1;
    controladorProjecao.current?.abort();
  }, []);

  function atualizarPreferenciaApresentacao(
    conjunto: 'profissional' | 'paciente',
    campo: keyof PreferenciasExibicaoRefeicoesApi,
    valor: boolean
  ) {
    if (!permiteEscreverRascunho()) return;
    setReconferiuApresentacao(true);
    atualizar((atual) => ({
      ...atual,
      preferenciasApresentacao: {
        ...atual.preferenciasApresentacao,
        [conjunto]: { ...atual.preferenciasApresentacao[conjunto], [campo]: valor }
      }
    }));
  }

  function reconciliarDetalheAtivacao(remoto: PlanoAlimentarApi) {
    setPlano((atual) => atual && atual.id === remoto.id ? mesclarProjecaoAtivacao(atual, remoto) : atual);
    setPlanos((atuais) => atuais.map((item) => item.id === remoto.id
      && (remoto.ativacaoRevisao ?? 0) >= (item.ativacaoRevisao ?? 0)
      ? { ...item, ativoParaPaciente: remoto.ativoParaPaciente, ativacaoRevisao: remoto.ativacaoRevisao }
      : item));
  }

  async function reconciliarAtivacao() {
    if (!plano || !podeGerenciar || operacao) return;
    setOperacao('consultando-ativacao');
    try {
      const remoto = await obterPlanoAlimentar(pacienteId, plano.id);
      reconciliarDetalheAtivacao(remoto);
      setAtivacaoNaoConfirmada(false);
      setErro(null);
      setSucesso('Estado de visibilidade atualizado a partir do servidor.');
    } catch {
      setErro('Não foi possível consultar o estado de visibilidade. Tente novamente quando a conexão estiver disponível.');
    } finally {
      setOperacao(null);
    }
  }

  async function alterarVisibilidade(ativo: boolean, identidadeRefeicaoId?: string) {
    if (!plano || !podeGerenciar || operacao || copiaEmAndamentoRef.current) return;
    controladorProjecao.current?.abort();
    sequenciaProjecao.current += 1;
    setProjecaoPaciente(null);
    setCarregandoProjecao(false);
    const planoAlvo = plano;
    const revisaoEsperada = planoAlvo.ativacaoRevisao ?? 0;
    setOperacao(identidadeRefeicaoId ? 'ativando-refeicao' : 'ativando-plano');
    setErro(null);
    setSucesso(null);
    try {
      const resultado = identidadeRefeicaoId
        ? await alterarAtivacaoRefeicaoPlanoAlimentar(pacienteId, planoAlvo.id, identidadeRefeicaoId, ativo, revisaoEsperada)
        : await alterarAtivacaoPlanoAlimentar(pacienteId, planoAlvo.id, ativo, revisaoEsperada);
      setPlano((atual) => atual && atual.id === planoAlvo.id ? aplicarAckAtivacao(atual, resultado) : atual);
      setPlanos((atuais) => atuais.map((item) => item.id === planoAlvo.id
        && resultado.ativacaoRevisao >= (item.ativacaoRevisao ?? 0)
        ? { ...item, ativoParaPaciente: resultado.ativoParaPaciente, ativacaoRevisao: resultado.ativacaoRevisao }
        : item));
      aoMudarSelecoesCalculo(atuais => atuais.map(selecao => selecao.planoId !== planoAlvo.id || selecao.ativacaoRevisao > resultado.ativacaoRevisao ? selecao : {
        ...selecao,
        ativoParaPaciente: resultado.ativoParaPaciente,
        ativacaoRevisao: resultado.ativacaoRevisao,
        refeicoes: resultado.identidadeRefeicaoId
          ? selecao.refeicoes.map(refeicao => refeicao.identidadeId === resultado.identidadeRefeicaoId ? { ...refeicao, ativa: resultado.ativa ?? ativo } : refeicao)
          : selecao.refeicoes
      }));
      setAtivacaoNaoConfirmada(false);
      setSucesso(identidadeRefeicaoId
        ? `Refeição ${ativo ? 'liberada ao' : 'ocultada do'} paciente.`
        : `Plano ${ativo ? 'liberado ao' : 'ocultado do'} paciente.`);
      // Atualiza os totais operacionais sem substituir campos editoriais locais.
      try {
        const remoto = await obterPlanoAlimentar(pacienteId, planoAlvo.id);
        reconciliarDetalheAtivacao(remoto);
      } catch {
        // O ACK já confirma a alteração; somente a projeção agregada pode ficar
        // indisponível até a próxima consulta explícita.
      }
    } catch (erroAtual) {
      const status = erroAtual instanceof ErroApiPlanoAlimentar ? erroAtual.status : undefined;
      if (status === 409) {
        try {
          const remoto = await obterPlanoAlimentar(pacienteId, planoAlvo.id);
          reconciliarDetalheAtivacao(remoto);
          setAtivacaoNaoConfirmada(false);
          setErro('A visibilidade foi alterada em outra operação. O estado atual foi atualizado; confira antes de tentar novamente.');
        } catch {
          setAtivacaoNaoConfirmada(true);
          setErro('A visibilidade mudou durante a operação e não foi possível reconciliar o estado.');
        }
      } else if (status === undefined || status >= 500) {
        setAtivacaoNaoConfirmada(true);
        setErro('A resposta da alteração de visibilidade não foi confirmada. Consulte o estado no servidor antes de tentar novamente.');
      } else {
        setErro(mensagemFalhaInterface(erroAtual, 'Não foi possível alterar a visibilidade.'));
      }
    } finally {
      setOperacao(null);
    }
  }

  function alterarVisibilidadePlano(ativo: boolean) {
    return alterarVisibilidade(ativo);
  }

  function alterarVisibilidadeRefeicao(identidadeId: string, ativa: boolean) {
    return alterarVisibilidade(ativa, identidadeId);
  }

  async function executar(rotulo: string, tarefa: () => Promise<unknown>, mensagem: string, preferido = planoId) {
    if (!podeGerenciar || !permiteEscreverRascunho() || copiaEmAndamentoRef.current) return;
    let concluir!: () => void;
    const fim = new Promise<void>(resolve => { concluir = resolve; });
    operacaoRascunhoRef.current = fim;
    setOperacao(rotulo);
    setErro(null);
    setSucesso(null);
    try {
      await tarefa();
      setSucesso(mensagem);
      await carregar(preferido);
    } catch (erroAtual) {
      if (erroAtual instanceof ConferenciaRestricoesMudou) {
        // O rascunho não mudou: só a lista de restrições. Reabre a conferência com o que mudou destacado.
        setEstadoAutosave('salvo');
        coordenadorEdicaoRef.current?.configurar({ suspenso: false });
        setConferencia({ reabertura: erroAtual.reabertura });
        return;
      }
      setErro(mensagemFalhaInterface(erroAtual, 'Não foi possível concluir a operação.'));
      if (rotulo === 'revisando' || rotulo === 'publicando') {
        const status = typeof erroAtual === 'object' && erroAtual !== null && 'status' in erroAtual
          ? erroAtual.status
          : undefined;
        if (status === 409) coordenadorEdicaoRef.current?.invalidar('conflito');
        else if ([401, 403, 404].includes(status as number)) coordenadorEdicaoRef.current?.invalidar('acesso-negado');
        else if (![400, 413, 422, 429].includes(status as number)) coordenadorEdicaoRef.current?.invalidar('incerto');
        else setEstadoAutosave('salvo');
        coordenadorEdicaoRef.current?.configurar({ suspenso: ![400, 413, 422, 429].includes(status as number) });
      }
    } finally {
      if (operacaoRascunhoRef.current === fim) operacaoRascunhoRef.current = null;
      concluir();
      setOperacao(null);
    }
  }

  async function criar() {
    if (!podeGerenciar || copiaEmAndamentoRef.current) return;
    const titulo = tituloNovo.trim();
    if (!titulo) return;
    setOperacao('criando');
    setErro(null);
    try {
      const criado = await criarPlanoAlimentar(pacienteId, titulo);
      setSucesso('Plano criado. Complete o rascunho antes da revisão.');
      await carregar(criado.id, 1);
    } catch (erroAtual) {
      setErro(mensagemFalhaInterface(erroAtual, 'Não foi possível criar o plano alimentar.'));
    } finally {
      setOperacao(null);
    }
  }

  function solicitarCriacao() {
    if (alterado) {
      setConfirmarCriacao(true);
      return;
    }
    void criar();
  }

  const salvar = useCallback(async () => {
    if (!podeGerenciar || !permiteEscreverRascunho() || !plano?.draft || copiaEmAndamentoRef.current) return;
    const coordenador = coordenadorEdicaoRef.current;
    if (!coordenador) {
      setErro('O estado seguro deste rascunho está indisponível. Atualize o plano antes de editar.');
      return;
    }
    if (plano.draft.apresentacaoEstado === 'indisponivel' && !reconferiuApresentacao) {
      setErro('A apresentação salva está indisponível. Revise e altere uma preferência antes de salvar novamente.');
      return;
    }
    setOperacao('salvando-edicao');
    setErro(null);
    setSucesso(null);
    try {
      const salvo = await coordenador.salvarManual();
      if (salvo) setSucesso('Rascunho salvo. Os resultados clínicos continuam pendentes de revisão.');
      else setErro(mensagemEstadoAutosave(coordenador.estado.status));
    } finally {
      setOperacao(null);
    }
  }, [copiaEmAndamento, podeGerenciar, plano, reconferiuApresentacao, permiteEscreverRascunho]);

  useEffect(() => {
    salvarRascunhoRef.current = async () => {
      await salvar();
      return !coordenadorEdicaoRef.current?.estado.alterado
        && coordenadorEdicaoRef.current?.estado.status === 'salvo';
    };
  }, [salvar]);

  useEffect(() => {
    aoRegistrarSalvamentoRascunho?.(() => salvarRascunhoRef.current());
    return () => aoRegistrarSalvamentoRascunho?.(null);
  }, [aoRegistrarSalvamentoRascunho]);

  function selecionarPlano(destino: PlanoAlimentarResumoApi, confirmado = false) {
    if (alterado || operacao || copiaEmAndamentoRef.current) return;
    // L3: cenários não aplicados pertencem a este rascunho; trocar de plano os descarta, então pergunta antes.
    if (!confirmado && cenarios.length > 0 && destino.id !== plano?.id) {
      setTrocaPlanoPendente(destino);
      return;
    }
    void carregar(destino.id);
  }

  function transicionarVersao(tipo: 'revisando' | 'publicando') {
    if (!plano || !permiteEscreverRascunho()) return;
    const coordenador = coordenadorEdicaoRef.current;
    if (!coordenador || alterado || coordenador.estado.status !== 'salvo') return;
    if (tipo === 'publicando' && conferirRestricoes) {
      setConferencia({ reabertura: null });
      return;
    }
    const precondicao: PrecondicaoEdicaoPlano = { ...coordenador.estado.precondicao };
    coordenador.configurar({ suspenso: true });
    const revisar = tipo === 'revisando';
    void executar(
      tipo,
      () => revisar
        ? revisarPlanoAlimentar(pacienteId, plano.id, precondicao)
        : publicarPlanoAlimentar(pacienteId, plano.id, precondicao),
      revisar ? 'Plano revisado. Confira a versão antes de publicar.' : 'Plano publicado para o paciente.'
    );
  }

  /** FOOD06 P4-2b: publica levando a impressão da lista conferida; 409 com lista diferente reabre a conferência. */
  async function publicarComConferencia(conferida: ConferenciaPublicacao) {
    if (!plano || !permiteEscreverRascunho()) return;
    const coordenador = coordenadorEdicaoRef.current;
    if (!coordenador || alterado || coordenador.estado.status !== 'salvo') return;
    const precondicao: PrecondicaoEdicaoPlano = { ...coordenador.estado.precondicao };
    coordenador.configurar({ suspenso: true });
    let reaberta = false;
    await executar('publicando', async () => {
      try {
        return await publicarPlanoAlimentar(pacienteId, plano.id, precondicao, conferida.impressao);
      } catch (falha) {
        const status = typeof falha === 'object' && falha !== null && 'status' in falha ? falha.status : undefined;
        if (status !== 409) throw falha;
        let atual: ConferenciaPublicacao;
        try { atual = await consultarConferenciaPublicacao(pacienteId); } catch { throw falha; }
        if (atual.impressao === conferida.impressao && !atual.registrosNaoVisiveis) throw falha;
        reaberta = true;
        throw new ConferenciaRestricoesMudou({ anterior: conferida, atual });
      }
    }, 'Plano publicado para o paciente.');
    if (!reaberta) setConferencia(null);
  }

  function mudarPaginaPlanos(proximaPagina: number) {
    if (alterado || operacao || copiaEmAndamentoRef.current || proximaPagina < 1) return;
    const paginas = Math.max(1, Math.ceil(totalPlanos / LIMITE_PLANOS_LISTA));
    if (proximaPagina > paginas || proximaPagina === paginaPlanosRef.current) return;
    void carregar(undefined, proximaPagina);
  }

  function atualizarRefeicao(indice: number, refeicao: RefeicaoFormulario) {
    atualizar((atual) => ({ ...atual, refeicoes: atual.refeicoes.map((item, posicao) => posicao === indice ? refeicao : item) }));
  }

  function irPara(parte: { current: HTMLDivElement | null }) {
    parte.current?.scrollIntoView({ block: 'start' });
    parte.current?.focus({ preventScroll: true });
  }

  function alternarRefeicao(chave: string) {
    setRefeicoesAbertas((atuais) => {
      const proximas = new Set(atuais);
      if (proximas.has(chave)) proximas.delete(chave);
      else proximas.add(chave);
      return proximas;
    });
  }

  function definirTodasRefeicoesAbertas(aberto: boolean) {
    setRefeicoesAbertas(aberto ? new Set(formulario.refeicoes.map((refeicao) => refeicao.chaveCliente)) : new Set());
  }

  function adicionarRefeicao() {
    if (!permiteEscreverRascunho()) return;
    const refeicao = novaRefeicao();
    atualizar((atual) => ({ ...atual, refeicoes: [...atual.refeicoes, refeicao] }));
    setRefeicoesAbertas((atuais) => new Set(atuais).add(refeicao.chaveCliente));
  }

  function aplicarRefeicoesDeModelo(refeicoesEntrada: RefeicaoPlanoAlimentarEntrada[]) {
    if (!permiteEscreverRascunho()) return;
    const refeicoes = refeicoesDoModelo(refeicoesEntrada);
    atualizar((atual) => ({ ...atual, refeicoes }));
    setRefeicoesAbertas(new Set(refeicoes.map((refeicao) => refeicao.chaveCliente)));
  }

  function aplicarPlanoCopiado(versao: VersaoPlanoAlimentarApi, origem: { pacienteId: string; planoId: string }) {
    if (!permiteEscreverRascunho()) return;
    const refeicoes = formularioDaVersao(versao, '', origem).refeicoes.map((refeicao) => ({
      ...refeicao,
      chaveCliente: novaChaveCliente('refeicao'),
      itens: refeicao.itens.map((item) => ({
        ...item,
        chaveCliente: novaChaveCliente('alimento'),
        substituicoes: item.substituicoes.map((alternativa) => ({ ...alternativa, chaveCliente: novaChaveCliente('alimento') }))
      }))
    }));
    if (refeicoes.length > LIMITE_REFEICOES_PLANO || refeicoes.some((refeicao) => refeicao.itens.length > 100)) {
      setErro('O plano de origem excede os limites aceitos para cópia. Nenhuma alteração foi aplicada.');
      return;
    }
    atualizar((atual) => ({ ...atual, refeicoes }));
    setRefeicoesAbertas(new Set(refeicoes.map((refeicao) => refeicao.chaveCliente)));
    setSucesso('Plano copiado para o rascunho. Revise os itens e salve para validar novamente as equivalências.');
    setErro(null);
  }



  function duplicarRefeicaoLocal(indice: number) {
    if (!permiteEscreverRascunho()) return;
    try {
      const atual = formularioAtualRef.current;
      const refeicoes = duplicarRefeicaoNoRascunho(atual.refeicoes, indice, novaChaveCliente);
      atualizar((rascunho) => ({ ...rascunho, refeicoes }));
      const nova = refeicoes.find((refeicao) => !atual.refeicoes.some((anterior) => anterior.chaveCliente === refeicao.chaveCliente));
      if (nova) setRefeicoesAbertas((atuais) => new Set(atuais).add(nova.chaveCliente));
      setSucesso('Refeição duplicada no rascunho. Revise e salve as alterações.');
    } catch (falha) {
      setErro(mensagemFalhaInterface(falha, 'Não foi possível duplicar a refeição.'));
    }
  }

  function aplicarRefeicaoCopiada(
    refeicao: RefeicaoFormularioCopia,
    destino: { tipo: 'nova' } | { tipo: 'acrescentar'; chaveRefeicao?: string }
  ) {
    if (!permiteEscreverRascunho()) throw new Error('A edição foi transferida. Assuma novamente antes de copiar.');
    const atual = formularioAtualRef.current;
    let refeicoes: RefeicaoFormulario[];
    if (destino.tipo === 'nova') {
      if (atual.refeicoes.length >= LIMITE_REFEICOES_PLANO) {
        throw new Error(`O plano atingiu o limite de ${LIMITE_REFEICOES_PLANO} refeições.`);
      }
      refeicoes = [...atual.refeicoes, refeicao];
    } else {
      const indice = atual.refeicoes.findIndex((item) => item.chaveCliente === destino.chaveRefeicao);
      if (indice < 0) throw new Error('A refeição de destino não está mais disponível. Selecione-a novamente.');
      refeicoes = atual.refeicoes.map((item, posicao) => posicao === indice
        ? acrescentarItensDeRefeicao(item, refeicao.itens, novaChaveCliente)
        : item);
    }
    atualizar(() => ({ ...atual, refeicoes }));
    const aberta = destino.tipo === 'nova'
      ? refeicoes.find((item) => !atual.refeicoes.some((anterior) => anterior.chaveCliente === item.chaveCliente))
      : refeicoes.find((item) => item.chaveCliente === destino.chaveRefeicao);
    if (aberta) setRefeicoesAbertas((atuais) => new Set(atuais).add(aberta.chaveCliente));
    setSucesso(destino.tipo === 'nova'
      ? 'Refeição copiada para o rascunho. Revise e salve para recalcular.'
      : 'Alimentos e substituições acrescentados ao rascunho. Revise e salve para recalcular.');
    setErro(null);
  }

  function finalizarArrasteRefeicao(evento: DragEndEvent) {
    if (!permiteEscreverRascunho()) return;
    const { active, over } = evento;
    if (!over || active.id === over.id) return;
    atualizar((atual) => {
      const origem = atual.refeicoes.findIndex((refeicao) => refeicao.chaveCliente === active.id);
      const destino = atual.refeicoes.findIndex((refeicao) => refeicao.chaveCliente === over.id);
      if (origem < 0 || destino < 0 || origem === destino) return atual;
      return { ...atual, refeicoes: arrayMove(atual.refeicoes, origem, destino) };
    });
  }

  if (carregando || pacienteCarregadoRef.current !== pacienteId) {
    return <BarraCarregamento visivel rotulo="Carregando planos alimentares" />;
  }

  return (
    <div className="grid gap-4">
      {conferirRestricoes && podeGerenciar ? (
        <ConferenciaRestricoesPublicacao
          aberto={conferencia !== null}
          pacienteId={pacienteId}
          reabertura={conferencia?.reabertura ?? null}
          publicando={operacao === 'publicando'}
          aoCancelar={() => setConferencia(null)}
          aoPublicar={(conferida) => void publicarComConferencia(conferida)}
        />
      ) : null}
      <div className="nao-imprimir">
        <CalculoCombinadoPlanos
          pacienteId={pacienteId}
          planos={planos}
          selecoes={selecoesCalculo}
          aoMudarSelecoes={aoMudarSelecoesCalculo}
          revisaoOperacional={plano?.ativacaoRevisao ?? 0}
          versaoPublicadaSelecionada={plano?.current?.id}
        />
      </div>
      <div className="nao-imprimir grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)]">
        <ListaPlanosPaciente
          totalPlanos={totalPlanos}
          planos={planos}
          planoId={planoId}
          alterado={alterado}
          operacao={operacao}
          copiaEmAndamento={copiaEmAndamento}
          selecionarPlano={selecionarPlano}
          paginaPlanos={paginaPlanos}
          carregando={carregando}
          mudarPaginaPlanos={mudarPaginaPlanos}
          podeGerenciar={podeGerenciar}
          tituloNovo={tituloNovo}
          setTituloNovo={setTituloNovo}
          solicitarCriacao={solicitarCriacao}
        />

        <div className="grid min-w-0 content-start gap-4">
          <div aria-live="polite" className="grid gap-2">
            {erro ? <AlertaOperacional mensagem={erro} /> : null}
            {sucesso ? <div role="status" className="flex items-start gap-2 rounded-md border border-sucesso-borda bg-sucesso-suave px-4 py-3 text-sm text-sucesso-forte"><CheckCircle2 size={17} className="mt-0.5 shrink-0" />{sucesso}</div> : null}
            {aplicacaoCenario && formulario === aplicacaoCenario.depois && !alterado && edicaoEntreAbas.podeEditar ? <div>
              <Botao type="button" tamanho="sm" variante="secundario" disabled={Boolean(operacao) || copiaEmAndamento} onClick={desfazerAplicacaoCenario}>Desfazer a aplicação do {aplicacaoCenario.cenario.rotulo}</Botao>
            </div> : null}
            {estadoAutosave === 'acesso-negado' && cenarios.length ? <div role="alert" className="grid justify-items-start gap-2 rounded-md border border-alerta-borda bg-alerta-suave px-4 py-3 text-sm text-alerta-forte">
              <p>{cenarios.length === 1 ? 'O cenário existe só nesta tela e se perde' : `Os ${cenarios.length} cenários existem só nesta tela e se perdem`} se você recarregar a página. Se a sua sessão terminou, entre de novo em outra aba do navegador, volte aqui e use “Reconciliar”.</p>
              <a href="/login" target="_blank" rel="noopener" className="inline-flex min-h-11 items-center font-semibold underline">Entrar em outra aba</a>
            </div> : null}
            {alterado && plano?.draft ? <div role="status" className="rounded-md border border-alerta-borda bg-alerta-suave px-4 py-3 text-sm text-alerta-forte">Existem alterações não salvas neste rascunho.</div> : null}
            {ativacaoNaoConfirmada ? <div className="rounded-md border border-alerta-borda bg-alerta-suave p-3 text-sm text-alerta-forte">
              <p>Não foi possível confirmar a última alteração de visibilidade. Consulte o estado atualizado antes de tentar novamente.</p>
              <Botao type="button" tamanho="sm" className="mt-2" onClick={() => void reconciliarAtivacao()} disabled={Boolean(operacao)}>Consultar estado da visibilidade</Botao>
            </div> : null}
            {plano?.draft && podeGerenciar ? <div role="status" aria-live="polite" className="rounded-md border border-linha bg-superficie px-4 py-3 text-sm text-texto-suave">{edicaoEntreAbas.podeEditar ? `Salvamento automático ativo (60 segundos). ${mensagemEstadoAutosave(estadoAutosave)}` : 'Salvamento automático pausado nesta aba.'}{ultimoSalvamentoConfirmado?.chave === `${pacienteId}:${plano.id}:${plano.draft.id}` ? ` Último salvamento confirmado: ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(ultimoSalvamentoConfirmado.data)}.` : ''}</div> : null}
          </div>

          {!plano ? <EstadoVazio titulo={podeGerenciar ? 'Selecione ou crie um plano' : 'Selecione um plano'} descricao={podeGerenciar ? 'O editor será exibido depois que um plano alimentar for selecionado.' : 'O conteúdo será exibido somente para consulta.'} /> : null}

          {plano ? (
            <>
              <Cartao className="border border-linha shadow-none">
                <CartaoCabecalho>
                  <div>
                    <CartaoTitulo>{plano.titulo}</CartaoTitulo>
                    <CartaoSubtitulo>
                      {plano.draft ? `Rascunho da versão ${plano.draft.numero}` : 'Sem rascunho ativo'}
                    </CartaoSubtitulo>
                    {podeGerenciar ? <div className="mt-2 flex flex-wrap items-center gap-3">
                      <ControleAtivacao
                        rotulo="Plano alimentar para o paciente"
                        ativo={plano.ativoParaPaciente === true}
                        desabilitado={Boolean(operacao) || copiaEmAndamento || (!plano.ativoParaPaciente && !plano.current)}
                        aoAlternar={() => void alterarVisibilidadePlano(!(plano.ativoParaPaciente === true))}
                      />
                      <span className="text-xs text-texto-suave">
                        {plano.current ? `Versão publicada ${plano.current.numero}; mudanças de visibilidade são independentes do rascunho.` : 'Publique uma versão salva antes de liberar ao paciente.'}
                      </span>
                    </div> : <p className="mt-2 text-xs text-texto-suave">{plano.ativoParaPaciente ? 'Disponível no portal do paciente.' : 'Oculto do paciente.'}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Botao type="button" onClick={() => {
                      if (['conflito', 'incerto', 'acesso-negado'].includes(estadoAutosave)) setConfirmarReconciliacao(true);
                      else void carregar(plano.id);
                    }} disabled={Boolean(operacao) || (alterado && !['conflito', 'incerto', 'acesso-negado'].includes(estadoAutosave))}>
                      <RefreshCcw size={16} /> {['conflito', 'incerto', 'acesso-negado'].includes(estadoAutosave) ? 'Reconciliar' : 'Atualizar'}
                    </Botao>
                    {plano.draft ? <Botao type="button" onClick={() => void carregarProjecaoPaciente('rascunho')} disabled={alterado || carregandoProjecao || Boolean(operacao) || ativacaoNaoConfirmada}><Search size={16} /> Prévia do paciente</Botao> : null}
                    {plano.current ? <Botao type="button" onClick={() => void carregarProjecaoPaciente('impressao')} disabled={alterado || carregandoProjecao || Boolean(operacao) || ativacaoNaoConfirmada}>{carregandoProjecao ? <RefreshCcw size={16} className="animate-spin" /> : <Printer size={16} />} {carregandoProjecao ? 'Preparando impressão' : 'Imprimir'}</Botao> : null}
                    {podeGerenciar ? <Botao type="button" variante="perigo" onClick={() => setConfirmarArquivo(true)} disabled={!edicaoEntreAbas.podeEditar || alterado || Boolean(operacao)}>
                      <Archive size={16} /> Arquivar
                    </Botao> : null}
                  </div>
                </CartaoCabecalho>
              </Cartao>

              {podeGerenciar ? <AvisoEdicaoAbasPlano
                key={`${pacienteId}:${plano.id}`}
                estado={edicaoEntreAbas.estado}
                aoAssumir={edicaoEntreAbas.assumir}
                aoRecarregar={() => setConfirmarReconciliacao(true)}
              /> : null}

              {podeGerenciar ? (plano.draft ? (edicaoIndisponivel ? (
                <div role="alert" className="grid gap-3 rounded-md border border-alerta-borda bg-alerta-suave p-4 text-sm text-alerta-forte">
                  <p>O documento editorial protegido não pôde ser lido. O conteúdo materializado não será usado como substituto. Atualize o plano para tentar reconciliar o rascunho.</p>
                  <Botao type="button" onClick={() => setConfirmarReconciliacao(true)} disabled={Boolean(operacao)}>Recarregar rascunho</Botao>
                </div>
              ) : (
                <form noValidate onSubmit={(evento) => { evento.preventDefault(); void salvar(); }} onCompositionStartCapture={() => {
                  compondoRef.current = true;
                  coordenadorEdicaoRef.current?.configurar({ suspenso: true });
                }} onCompositionEndCapture={() => {
                  compondoRef.current = false;
                  coordenadorEdicaoRef.current?.configurar({ suspenso: copiaEmAndamento });
                }} className="grid gap-4 pb-16 lg:pb-0">
                  <nav aria-label="Ir para uma parte do editor" className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-texto-suave">Ir para:</span>
                    <Botao type="button" tamanho="sm" variante="secundario" onClick={() => irPara(refeicoesRef)}>Refeições</Botao>
                    <Botao type="button" tamanho="sm" variante="secundario" onClick={() => irPara(receitasRef)}>Receitas</Botao>
                  </nav>
                  {(() => {const fonte=fonteRegistroRascunho(plano);return <RegistroAnaliseFactual key={`registro-factual:${pacienteId}:${plano.id}:${plano.draft!.id}`} pacienteId={pacienteId} planos={fonte?[fonte]:[]} contexto={JSON.stringify([contextoEdicao,fonte,alterado,estadoAutosave,edicaoEntreAbas.podeEditar])} permitido={!!fonte&&edicaoEntreAbas.podeEditar&&!alterado&&estadoAutosave==='salvo'&&!operacao&&!copiaEmAndamento} aoSalvar={()=>setSucesso('Análise do rascunho salva para comparação no histórico de micronutrientes.')} aoInvalidar={status=>invalidarBasePrevia(status,{rascunhoIdEsperado:plano.draft!.id,rascunhoRevisaoEsperada:plano.draft!.rascunhoRevisao??0})}/>;})()}
                  {plano.draft?.edicaoEstado === 'materializada' && cenarios.length ? <ComparacaoCenariosRascunho
                    key={`cenarios:${donoCenarios}`}
                    pacienteId={pacienteId} planoId={plano.id} cenarios={cenarios}
                    base={{ rascunhoIdEsperado: plano.draft.id, rascunhoRevisaoEsperada: plano.draft.rascunhoRevisao ?? 0, ativacaoRevisaoEsperada: plano.ativacaoRevisao ?? 0 }}
                    bloqueio={!edicaoEntreAbas.podeEditar ? 'Retome a edição nesta aba antes de comparar.' : alterado || estadoAutosave !== 'salvo' ? 'Salve e confira as alterações do rascunho antes de comparar.' : operacao && operacao !== 'confirmando-previa' ? 'Aguarde a operação atual antes de comparar.' : undefined}
                    conferirBase={() => conferirBasePrevia({ rascunhoIdEsperado: plano.draft!.id, rascunhoRevisaoEsperada: plano.draft!.rascunhoRevisao ?? 0 })}
                    aoRemover={removerCenario}
                    aoRemoverAlteracao={removerAlteracaoCenario}
                    referencias={referenciasCenarios}
                    aoMudarReferencias={(e) => setReferenciasCenarios((atual) => ({ ...e, plano: atual.plano }))}
                    aoAtualizar={(atualizar) => setCenariosEstado((atual) => ({ ...atual, lista: atualizar(atual.lista) }))}
                    aoAplicar={async (cenario, fingerprint, signal) => {
                      const base = { rascunhoIdEsperado: plano.draft!.id, rascunhoRevisaoEsperada: plano.draft!.rascunhoRevisao ?? 0, ativacaoRevisaoEsperada: plano.ativacaoRevisao ?? 0 };
                      const operacoes = cenario.alteracoes.map((a) => a.operacao);
                      // Uma alteração segue a confirmação M04 (M12-2); várias usam a rota própria, que grava tudo ou nada.
                      const antes = formularioAtualRef.current;
                      const salvo = await confirmarPreviaEditor({ ...base, operacao: operacoes[0] } as PedidoOperacaoPrevia, fingerprint, signal,
                        operacoes.length > 1 ? (planoId, s) => aplicarCenarioRascunhoPlano(pacienteId, planoId, base, operacoes, fingerprint, s) : undefined);
                      if (salvo) {
                        setAplicacaoCenario(podeVoltarAoFormulario(antes, formularioAtualRef.current) ? { cenario, antes, depois: formularioAtualRef.current } : null);
                        // Só remove a alternativa aplicada; se uma alteração entrou durante a aplicação, ela fica na lista (R4 P3-3).
                        setCenariosEstado((atual) => ({ ...atual, lista: atual.lista.filter((c) => c.chave !== cenario.chave || c.alteracoes !== cenario.alteracoes) }));
                        setSucesso(`${nomeCenario(cenario)} aplicado ao rascunho${operacoes.length > 1 ? ` (${operacoes.length} alterações gravadas juntas)` : ''}. Os demais cenários ficaram desatualizados; recalcule antes de aplicar outro. A publicação permanece separada.`);
                      }
                      return salvo;
                    }}
                    aoInvalidar={(status) => invalidarBasePrevia(status, { rascunhoIdEsperado: plano.draft!.id, rascunhoRevisaoEsperada: plano.draft!.rascunhoRevisao ?? 0 })}
                  /> : null}
                  {removidoVisivel ? <div className="flex flex-wrap items-center gap-2 rounded-md border border-linha bg-superficie p-3 text-sm text-tinta">
                    <p role="status" className="min-w-0 break-words">{nomeCenario(removidoVisivel.cenario)} removido.</p>
                    {cenarios.length < LIMITE_CENARIOS_RASCUNHO ? <Botao type="button" tamanho="sm" variante="secundario" onClick={desfazerRemocaoCenario} aria-label={`Desfazer a remoção do ${removidoVisivel.cenario.rotulo}`}>Desfazer</Botao> : null}
                    <Botao type="button" tamanho="sm" variante="fantasma" onClick={() => setCenarioRemovido(null)}>Dispensar</Botao>
                  </div> : null}
                  {plano.draft.apresentacaoEstado === 'indisponivel' ? (
                    <div role="alert" className="rounded-md border border-alerta-borda bg-alerta-suave p-4 text-sm text-alerta-forte">
                      A configuração de exibição salva não pode ser lida. Revise as opções abaixo e salve novamente para reconferir esta versão antes de revisar ou publicar.
                    </div>
                  ) : null}
                  <CalculoEnergeticoPlano
                    edicaoEntreAbas={edicaoEntreAbas}
                    metaManual={metaManual}
                    formulario={formulario}
                    atualizar={atualizar}
                    avaliacoes={avaliacoes}
                    macrosPorPeso={macrosPorPeso}
                    somaMacros={somaMacros}
                  />

                  <fieldset disabled={!edicaoEntreAbas.podeEditar} className="grid gap-3 rounded-md border border-linha bg-white p-4">
                    <legend className="px-1 text-sm font-semibold text-tinta">Conduta</legend>
                    <label className="grid gap-1 text-xs font-semibold uppercase text-texto-suave">Objetivo clínico<AreaTexto value={formulario.objetivos} onChange={(evento) => atualizar((atual) => ({ ...atual, objetivos: evento.target.value }))} maxLength={4000} required /></label>
                    <label className="grid gap-1 text-xs font-semibold uppercase text-texto-suave">Observações para o plano<AreaTexto value={formulario.observacoes} onChange={(evento) => atualizar((atual) => ({ ...atual, observacoes: evento.target.value }))} maxLength={8000} /></label>
                  </fieldset>

                  <details className="rounded-lg border border-linha bg-white p-3">
                    <summary className="min-h-11 cursor-pointer content-center font-semibold text-tinta">Biblioteca de grupos de substituições</summary>
                    <div className="mt-3"><BibliotecaGruposSubstituicoes pacienteId={pacienteId} /></div>
                  </details>

                  <ModelosPlanoAlimentar
                    aoAlterarRascunho={setModeloNaoSalvo}
                    refeicoesAtuais={() => refeicoesParaModelo(formulario)}
                    aoAplicar={aplicarRefeicoesDeModelo}
                    desabilitado={!edicaoEntreAbas.podeEditar || Boolean(operacao)}
                  />

                  <CopiarRefeicaoDePlano
                    key={`${pacienteId}:${plano.id}:${plano.draft.id}`}
                    pacienteIdAtual={pacienteId}
                    planoIdDestino={plano.id}
                    versaoRascunhoDestinoId={plano.draft.id}
                    destinoChave={`${pacienteId}:${plano.id}:${plano.draft.id}`}
                    refeicoesDestino={formulario.refeicoes}
                    gerarChave={novaChaveCliente}
                    aoAplicar={aplicarRefeicaoCopiada}
                    aoIniciarCopia={iniciarCopia}
                    desabilitado={!edicaoEntreAbas.podeEditar || Boolean(operacao)}
                  />

                  {/* Mesma conversao do modelo de proposito: duplicar so difere na origem
                      das refeicoes, entao passar pelo mesmo par garante chaves novas e o
                      item completo, sem um segundo caminho de copia para divergir. */}
                  <DuplicarPlanoDeOutroPaciente
                    pacienteIdAtual={pacienteId}
                    aoAplicar={aplicarPlanoCopiado}
                    desabilitado={!edicaoEntreAbas.podeEditar || Boolean(operacao)}
                  />

                  <div ref={receitasRef} tabIndex={-1} className="scroll-mt-20 focus:outline-none">
                  <BibliotecaReceitasNutricionais
                    aoAlterarRascunho={setReceitaNaoSalva}
                    pacienteId={pacienteId}
                    renderizarImpactoReceita={plano.draft?.edicaoEstado==='materializada'?(receita,eventos)=><PreviaReceitaPlano
                      key={`${pacienteId}:${plano.id}:${plano.draft!.id}:${plano.draft!.rascunhoRevisao}:${contextoEdicao}:${receita.receitaId}:${receita.versao}:${receita.porcoes}:${edicaoEntreAbas.podeEditar}`}
                      pacienteId={pacienteId} planoId={plano.id} contexto={`${pacienteId}:${plano.id}:${contextoEdicao}`}
                      receitaNome={receita.receitaNome} refeicaoNome={receita.refeicaoNome} gramas={receita.gramas} podeEditar={edicaoEntreAbas.podeEditar}
                      bloqueio={alterado||estadoAutosave!=='salvo'?'Salve e confira as alterações do rascunho antes de simular.':operacao&&operacao!=='confirmando-previa'?'Aguarde a operação atual antes de simular.':undefined}
                      pedido={{rascunhoIdEsperado:plano.draft!.id,rascunhoRevisaoEsperada:plano.draft!.rascunhoRevisao??0,ativacaoRevisaoEsperada:plano.ativacaoRevisao??0,operacao:{tipo:'inserir_receita',refeicaoChave:receita.refeicaoChave,receitaId:receita.receitaId,receitaVersaoEsperada:receita.versao,porcoesDesejadas:receita.porcoes}}}
                      conferirBase={()=>conferirBasePrevia({rascunhoIdEsperado:plano.draft!.id,rascunhoRevisaoEsperada:plano.draft!.rascunhoRevisao??0})}
                      aoConfirmar={confirmarPreviaEditor} aoInvalidar={status=>invalidarBasePrevia(status,{rascunhoIdEsperado:plano.draft!.id,rascunhoRevisaoEsperada:plano.draft!.rascunhoRevisao??0})}
                      aoAdicionarCenario={adicionarCenario} aoVerCenarios={verCenarios} cenariosCheios={cenariosCheios} cenariosReceptores={cenariosReceptores}
                      {...eventos}/>:undefined}
                    validarAntesDeSalvar={(chaveRefeicao) => validarMicronutrientesFormulario(formularioAtualRef.current, chaveRefeicao)}
                    refeicoes={() => formulario.refeicoes.map((refeicao) => ({
                      chave: refeicao.chaveCliente,
                      nome: refeicao.nome,
                      itens: itensParaBiblioteca(refeicao.itens)
                    }))}
                    aoInserir={(chaveRefeicao, itens) => {
                      atualizar((atual) => ({
                        ...atual,
                        refeicoes: atual.refeicoes.map((refeicao) =>
                          refeicao.chaveCliente === chaveRefeicao
                            ? { ...refeicao, itens: [...refeicao.itens, ...itensDaBiblioteca(itens)] }
                            : refeicao
                        )
                      }));
                      setRefeicoesAbertas((atuais) => new Set(atuais).add(chaveRefeicao));
                    }}
                    desabilitado={!edicaoEntreAbas.podeEditar || Boolean(operacao)}
                  />
                  </div>

                  <PreferenciasApresentacaoPlano
                    profissional={formulario.preferenciasApresentacao.profissional}
                    paciente={formulario.preferenciasApresentacao.paciente}
                    aoAlterar={atualizarPreferenciaApresentacao}
                    desabilitado={!edicaoEntreAbas.podeEditar || Boolean(operacao) || copiaEmAndamento}
                    refeicoes={formulario.refeicoes}
                    metas={resultadosVigentes && metasSalvas ? {
                      energiaKcal: metasSalvas.metaEnergeticaKcal,
                      carboidratosG: metasSalvas.metasMacronutrientes.carboidratosG,
                      proteinasG: metasSalvas.metasMacronutrientes.proteinasG,
                      gordurasG: metasSalvas.metasMacronutrientes.gordurasG
                    } : undefined}
                  />

                  <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
                  <div ref={refeicoesRef} tabIndex={-1} className="grid scroll-mt-20 gap-4 focus:outline-none">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div><h3 className="text-base font-semibold text-tinta">Refeições e alimentos</h3><p className="text-sm text-texto-suave">A composição selecionada é congelada quando a versão é publicada.</p></div>
                      <div className="flex flex-wrap gap-2">
                        <Botao type="button" variante="fantasma" onClick={() => definirTodasRefeicoesAbertas(!todasRefeicoesAbertas)}>
                          {todasRefeicoesAbertas ? 'Recolher todas' : 'Expandir todas'}
                        </Botao>
                        <Botao type="button" onClick={adicionarRefeicao} disabled={!edicaoEntreAbas.podeEditar}><Plus size={16} /> Adicionar refeição</Botao>
                      </div>
                    </div>
                    <AlimentosRecentesDoEditor>
                    <DndContext sensors={sensoresArraste} collisionDetection={closestCenter} onDragEnd={finalizarArrasteRefeicao}>
                      <SortableContext items={formulario.refeicoes.map((refeicao) => refeicao.chaveCliente)} strategy={verticalListSortingStrategy}>
                    {formulario.refeicoes.map((refeicao, indiceRefeicao) => (
                      <RefeicaoOrdenavel
                        key={refeicao.chaveCliente}
                        id={refeicao.chaveCliente}
                        nome={refeicao.nome}
                        posicao={indiceRefeicao}
                        aberto={refeicoesAbertas.has(refeicao.chaveCliente)}
                        aoAlternar={() => alternarRefeicao(refeicao.chaveCliente)}
                        subtotalVisual={localizarAtivacaoRefeicao(plano.draft, refeicao.chaveCliente)?.ativa === false
                          ? 'Desativada · fora dos totais'
                          : !localizarAtivacaoRefeicao(plano.draft, refeicao.chaveCliente)
                            ? 'Visibilidade pendente de salvamento'
                            : resultadosVigentes ? (() => {
                          const subtotal = subtotaisRefeicoes[indiceRefeicao];
                          if (subtotal.estado === 'sem_alimentos') return 'Sem alimentos';
                          const partes = [
                            `${formatarNutrienteSubtotal(subtotal.energiaKcal)} kcal`,
                            `P ${formatarNutrienteSubtotal(subtotal.proteinasG, 1)} g`,
                            `C ${formatarNutrienteSubtotal(subtotal.carboidratosG, 1)} g`,
                            `G ${formatarNutrienteSubtotal(subtotal.gordurasG, 1)} g`
                          ];
                          if (subtotal.estado === 'incompleto') partes.push('Dados incompletos');
                          return partes.join(' · ');
                        })() : 'Pendente de materialização'}
                        subtotalAcessivel={localizarAtivacaoRefeicao(plano.draft, refeicao.chaveCliente)?.ativa === false
                          ? `Subtotal da refeição ${indiceRefeicao + 1} não incluído nos totais porque está desativada.`
                          : !localizarAtivacaoRefeicao(plano.draft, refeicao.chaveCliente)
                            ? `Visibilidade da refeição ${indiceRefeicao + 1} pendente de salvamento.`
                            : resultadosVigentes ? (() => {
                          const subtotal = subtotaisRefeicoes[indiceRefeicao];
                          if (subtotal.estado === 'sem_alimentos') return 'Sem alimentos';
                          const partes = [
                            `Energia: ${formatarNutrienteSubtotal(subtotal.energiaKcal)} quilocalorias`,
                            `Proteínas: ${formatarNutrienteSubtotal(subtotal.proteinasG, 1)} gramas`,
                            `Carboidratos: ${formatarNutrienteSubtotal(subtotal.carboidratosG, 1)} gramas`,
                            `Gorduras: ${formatarNutrienteSubtotal(subtotal.gordurasG, 1)} gramas`
                          ];
                          if (subtotal.estado === 'incompleto') partes.push('Dados incompletos');
                          return `Subtotal da refeição ${indiceRefeicao + 1}, ${refeicao.nome || 'sem nome'}: ${partes.join(', ')}`;
                        })() : `Subtotal da refeição ${indiceRefeicao + 1} indisponível enquanto o rascunho estiver pendente de materialização.`}
                        arrasteDesabilitado={!edicaoEntreAbas.podeEditar}
                        acoes={<>
                          {podeGerenciar ? (() => {
                            const estado = localizarAtivacaoRefeicao(plano.draft, refeicao.chaveCliente);
                            return estado ? <ControleAtivacao
                              rotulo={`Visibilidade da refeição ${refeicao.nome || indiceRefeicao + 1}`}
                              ativo={estado.ativa}
                              desabilitado={Boolean(operacao) || copiaEmAndamento}
                              aoAlternar={() => void alterarVisibilidadeRefeicao(estado.identidadeId, !estado.ativa)}
                            /> : <span className="px-2 text-xs text-texto-suave">Salve para definir a visibilidade</span>;
                          })() : null}
                          <Botao type="button" variante="fantasma" tamanho="sm" className="min-h-11 min-w-11" onClick={() => atualizar((atual) => ({ ...atual, refeicoes: mover(atual.refeicoes, indiceRefeicao, indiceRefeicao - 1) }))} disabled={!edicaoEntreAbas.podeEditar || indiceRefeicao === 0} aria-label={`Mover refeição ${refeicao.nome || indiceRefeicao + 1} para cima`}><ArrowUp size={15} /></Botao>
                          <Botao type="button" variante="fantasma" tamanho="sm" className="min-h-11 min-w-11" onClick={() => atualizar((atual) => ({ ...atual, refeicoes: mover(atual.refeicoes, indiceRefeicao, indiceRefeicao + 1) }))} disabled={!edicaoEntreAbas.podeEditar || indiceRefeicao === formulario.refeicoes.length - 1} aria-label={`Mover refeição ${refeicao.nome || indiceRefeicao + 1} para baixo`}><ArrowDown size={15} /></Botao>
                          <Botao type="button" variante="fantasma" tamanho="sm" className="min-h-11" onClick={() => duplicarRefeicaoLocal(indiceRefeicao)} disabled={!edicaoEntreAbas.podeEditar || Boolean(operacao)} aria-label={`Duplicar refeição ${refeicao.nome || indiceRefeicao + 1}`}>Duplicar</Botao>
                          <Botao type="button" variante="fantasma" tamanho="sm" className="min-h-11" onClick={() => {
                            atualizar((atual) => ({ ...atual, refeicoes: atual.refeicoes.filter((_, posicao) => posicao !== indiceRefeicao) }));
                            setRefeicoesAbertas((atuais) => {
                              const proximas = new Set(atuais);
                              proximas.delete(refeicao.chaveCliente);
                              return proximas;
                            });
                          }} disabled={!edicaoEntreAbas.podeEditar || formulario.refeicoes.length === 1}><Trash2 size={15} /> Remover</Botao>
                        </>}
                      >
                        <fieldset disabled={!edicaoEntreAbas.podeEditar} className="contents" aria-label="Campos da refeição">
                        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_160px]">
                          <label className="grid gap-1 text-xs font-semibold uppercase text-texto-suave">Nome da refeição<Campo value={refeicao.nome} onChange={(evento) => atualizarRefeicao(indiceRefeicao, { ...refeicao, nome: evento.target.value })} maxLength={180} required /></label>
                          <label className="grid gap-1 text-xs font-semibold uppercase text-texto-suave">Horário<Campo type="time" value={refeicao.horarioLocal ?? ''} onChange={(evento) => atualizarRefeicao(indiceRefeicao, { ...refeicao, horarioLocal: evento.target.value })} /></label>
                        </div>
                        <label className="grid gap-1 text-xs font-semibold uppercase text-texto-suave">Orientações da refeição<AreaTexto value={refeicao.orientacoes ?? ''} onChange={(evento) => atualizarRefeicao(indiceRefeicao, { ...refeicao, orientacoes: evento.target.value })} maxLength={2000} /></label>
                        <div className="grid gap-3">
                          {refeicao.itens.map((item, indiceItem) => (
                            <EditorItem
                              key={item.chaveCliente}
                              pacienteId={pacienteId}
                              planoId={plano.id}
                              contextoEdicao={`${pacienteId}:${plano.id}:${plano.draft?.id ?? ''}:${contextoEdicao}`}
                              podeEditar={edicaoEntreAbas.podeEditar}
                              ferramentaPrevia={plano.draft?.edicaoEstado==='materializada'?<PreviaAlteracaoAlimentar
                                key={`${pacienteId}:${plano.id}:${plano.draft.id}:${plano.draft.rascunhoRevisao}:${contextoEdicao}:${item.chaveCliente}:${edicaoEntreAbas.podeEditar}`}
                                pacienteId={pacienteId} planoId={plano.id} contexto={`${pacienteId}:${plano.id}:${contextoEdicao}`}
                                descricao={item.descricao} refeicaoNome={refeicao.nome} medidaCaseira={Boolean(item.medidaCaseira)} podeEditar={edicaoEntreAbas.podeEditar}
                                bloqueio={alterado||estadoAutosave!=='salvo'?'Salve e confira as alterações do rascunho antes de simular.':operacao&&operacao!=='confirmando-previa'?'Aguarde a operação atual antes de simular.':undefined}
                                pedido={{rascunhoIdEsperado:plano.draft.id,rascunhoRevisaoEsperada:plano.draft.rascunhoRevisao??0,ativacaoRevisaoEsperada:plano.ativacaoRevisao??0,operacao:{tipo:'definir_porcao_manual',refeicaoChave:refeicao.chaveCliente,itemChave:item.chaveCliente,quantidade:interpretarNumeroEdicao(item.quantidade)??0,unidade:item.unidade,porcaoGramas:interpretarNumeroEdicao(item.porcaoGramas)??0}}}
                                conferirBase={()=>conferirBasePrevia({rascunhoIdEsperado:plano.draft!.id,rascunhoRevisaoEsperada:plano.draft!.rascunhoRevisao??0})}
                                aoConfirmar={confirmarPreviaEditor} aoInvalidar={status=>invalidarBasePrevia(status,{rascunhoIdEsperado:plano.draft!.id,rascunhoRevisaoEsperada:plano.draft!.rascunhoRevisao??0})}
                                aoAdicionarCenario={adicionarCenario} aoVerCenarios={verCenarios} cenariosCheios={cenariosCheios} cenariosReceptores={cenariosReceptores}
                              />:undefined}
                              versaoId={plano.draft?.id}
                              rascunhoRevisao={plano.draft?.rascunhoRevisao}
                              documentoEdicao={documentoDoFormulario(formulario)}
                              equivalenciaDesabilitada={!edicaoEntreAbas.podeEditar || Boolean(operacao) || copiaEmAndamento || alterado || !resultadosVigentes || estadoAutosave !== 'salvo'}
                              equivalenciasAplicadas={plano.draft?.equivalenciasAplicadas}
                              equivalenciasEstado={plano.draft?.equivalenciasEstado}
                              aoAplicarGrupo={aplicarGrupoAoItem}
                              aoDesfazerGrupo={desfazerGrupo}
                              podeDesfazerGrupo={podeDesfazerGrupo}
                              item={item}
                              resumo={refeicoesParaResultado[indiceRefeicao]?.itens[indiceItem]}
                              indice={indiceItem}
                              total={refeicao.itens.length}
                              mostrarResumo={resultadosVigentes}
                              aoAlterar={(novo) => atualizarRefeicao(indiceRefeicao, { ...refeicao, itens: refeicao.itens.map((atual, posicao) => posicao === indiceItem ? novo : atual) })}
                              aoRemover={() => atualizarRefeicao(indiceRefeicao, { ...refeicao, itens: refeicao.itens.filter((_, posicao) => posicao !== indiceItem) })}
                              aoMover={(destino) => atualizarRefeicao(indiceRefeicao, { ...refeicao, itens: mover(refeicao.itens, indiceItem, destino) })}
                            />
                          ))}
                          <Botao type="button" onClick={() => atualizarRefeicao(indiceRefeicao, { ...refeicao, itens: [...refeicao.itens, novoItem()] })} disabled={!edicaoEntreAbas.podeEditar}><Plus size={16} /> Adicionar alimento</Botao>
                        </div>
                        </fieldset>
                      </RefeicaoOrdenavel>
                    ))}
                      </SortableContext>
                    </DndContext>
                    </AlimentosRecentesDoEditor>
                  </div>
                    {resultadosVigentes && plano.ativoParaPaciente === true ? (
                      <PainelNutricional
                        refeicoes={refeicoesPrevistas}
                        pesoTotalGramas={pesoTotalGramas}
                        metas={metasSalvas}
                        metasDesatualizadas={false}
                      />
                    ) : resultadosVigentes ? (
                      <div role="status" className="rounded-md border border-linha bg-superficie p-3 text-sm text-texto-suave">Plano oculto do paciente e excluído dos totais ativos. Ative o plano para incluir suas refeições que estiverem visíveis.</div>
                    ) : !ativacaoEdicaoCompleta && !alterado ? (
                      <div role="status" className="rounded-md border border-alerta-borda bg-alerta-suave p-3 text-sm text-alerta-forte">A visibilidade de uma ou mais refeições não pôde ser confirmada. Atualize o plano antes de consultar os totais.</div>
                    ) : <div role="status" className="rounded-md border border-alerta-borda bg-alerta-suave p-3 text-sm text-alerta-forte">Cálculos e subtotais indisponíveis enquanto há alterações locais ou uma revisão editorial pendente de materialização.</div>}
                  </div>

                  {resultadosVigentes && plano.draft.calculo ? (
                    <section className="grid gap-3 rounded-md border border-linha bg-white p-4">
                      <div><h3 className="text-sm font-semibold text-tinta">{plano.draft.calculo.estimativa ? 'Resultado calculado' : 'Meta definida manualmente'}</h3><p className="text-sm text-texto-suave">{plano.draft.calculo.estimativa ? plano.draft.calculo.estimativa.aviso : 'Condição especial: meta informada pelo profissional, sem fórmula populacional.'}</p></div>
                      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        {plano.draft.calculo.estimativa ? (
                          <>
                            <div><p className="text-xs text-texto-suave">Repouso estimado</p><p className="text-lg font-semibold text-tinta">{formatarNumero(plano.draft.calculo.estimativa.metabolismoRepousoKcal)} kcal</p></div>
                            <div><p className="text-xs text-texto-suave">GET estimado</p><p className="text-lg font-semibold text-tinta">{formatarNumero(plano.draft.calculo.estimativa.gastoEnergeticoTotalKcal)} kcal</p></div>
                          </>
                        ) : (
                          <div><p className="text-xs text-texto-suave">Método dos macros</p><p className="text-lg font-semibold text-tinta">{plano.draft.calculo.metodoMacrosManual === 'gramas_por_kg' ? 'g/kg' : 'Percentual'}</p></div>
                        )}
                        <div><p className="text-xs text-texto-suave">{plano.draft.calculo.estimativa ? 'Meta ajustada' : 'Meta energética'}</p><p className="text-lg font-semibold text-tinta">{formatarNumero(plano.draft.calculo.metaEnergeticaKcal)} kcal</p></div>
                      </div>
                      {plano.draft.calculo.alertasDivergenciaClinica?.length ? (
                        <div className="grid gap-3 rounded-md border border-alerta-borda bg-alerta-suave p-3">
                          <div>
                            <p className="text-sm font-semibold text-alerta-forte">Divergências que exigem revisão clínica</p>
                            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-alerta-forte">
                              {plano.draft.calculo.alertasDivergenciaClinica.map((alerta) => <li key={alerta}>{alerta}</li>)}
                            </ul>
                          </div>
                          <label className="grid gap-1 text-xs font-semibold uppercase text-alerta-forte">
                            Justificativa clínica para prosseguir
                            <AreaTexto
                              value={formulario.justificativaDivergenciaClinica}
                              onChange={(evento) => atualizar((atual) => ({ ...atual, justificativaDivergenciaClinica: evento.target.value }))}
                              minLength={10}
                              maxLength={2000}
                              required
                            />
                          </label>
                        </div>
                      ) : null}
                      {plano.draft.calculo.estimativa ? (
                        <details className="text-sm text-texto-suave"><summary className="cursor-pointer font-medium text-tinta">Fórmula e fonte</summary><p className="mt-2">{plano.draft.calculo.estimativa.formulaAplicada}</p><p className="mt-1">{plano.draft.calculo.estimativa.fonte}</p></details>
                      ) : (
                        <details className="text-sm text-texto-suave"><summary className="cursor-pointer font-medium text-tinta">Justificativa da condição especial</summary><p className="mt-2">{plano.draft.calculo.justificativaCondicaoEspecial}</p></details>
                      )}
                    </section>
                  ) : null}

                  {/* No mobile a previa nutricional ocupa a base da tela. A
                      barra de acoes sobe e fica acima dela no empilhamento:
                      com a folha expandida, tabular ate Salvar deixaria o foco
                      escondido atras dela (WCAG 2.2 SC 2.4.11). */}
                  <div className="sticky bottom-20 z-30 flex flex-wrap justify-end gap-2 rounded-md border border-linha bg-white p-3 shadow-cartao lg:bottom-3 lg:z-10">
                    {copiaEmAndamento ? <p role="status" className="w-full text-sm text-texto-suave">Aguarde a cópia antes de salvar, revisar ou publicar.</p> : null}
                    <div className="mr-auto flex flex-wrap gap-2">
                      <Botao type="button" variante="fantasma" className="min-w-11" aria-label="Desfazer a última alteração" title="Desfazer" onClick={() => andarNoHistorico('desfazer')} disabled={!passosHistorico.desfazer || !edicaoEntreAbas.podeEditar || Boolean(operacao) || copiaEmAndamento}><Undo2 size={16} aria-hidden="true" /></Botao>
                      <Botao type="button" variante="fantasma" className="min-w-11" aria-label="Refazer a alteração desfeita" title="Refazer" onClick={() => andarNoHistorico('refazer')} disabled={!passosHistorico.refazer || !edicaoEntreAbas.podeEditar || Boolean(operacao) || copiaEmAndamento}><Redo2 size={16} aria-hidden="true" /></Botao>
                      {formulario.refeicoes.length > 1 ? <Menu alinhamento="inicio" className="bottom-full mb-2 mt-0 max-h-72 w-64 max-w-[75vw] overflow-y-auto" gatilho={<Botao type="button" variante="fantasma" className="min-w-11" title="Ir para uma refeição"><ListOrdered size={16} aria-hidden="true" /><span className="sr-only sm:not-sr-only">Refeições</span></Botao>}>
                        {formulario.refeicoes.map((refeicao, indice) => <ItemMenu key={refeicao.chaveCliente} className="min-h-11" onClick={() => irParaRefeicao(refeicao.chaveCliente)}>
                          <span className="min-w-0 break-words">{indice + 1}. {refeicao.nome.trim() || 'Sem nome'}{refeicao.horarioLocal ? ` · ${refeicao.horarioLocal}` : ''}</span>
                        </ItemMenu>)}
                      </Menu> : null}
                    </div>
                    <Botao type="submit" variante="primario" carregando={operacao === 'salvando-edicao'} disabled={!edicaoEntreAbas.podeEditar || Boolean(operacao) || copiaEmAndamento || edicaoIndisponivel || ['conflito', 'incerto', 'acesso-negado'].includes(estadoAutosave)}><Save size={16} /> Salvar rascunho</Botao>
                    <Botao type="button" carregando={operacao === 'revisando'} disabled={!edicaoEntreAbas.podeEditar || alterado || estadoAutosave !== 'salvo' || Boolean(operacao) || copiaEmAndamento || !plano.draft.calculo} onClick={() => transicionarVersao('revisando')}><ClipboardCheck size={16} /> Revisar</Botao>
                    <Botao type="button" variante="primario" carregando={operacao === 'publicando'} disabled={!edicaoEntreAbas.podeEditar || alterado || estadoAutosave !== 'salvo' || Boolean(operacao) || copiaEmAndamento || !plano.draft.revisadaEm} onClick={() => transicionarVersao('publicando')}><CheckCircle2 size={16} /> Publicar</Botao>
                  </div>
                </form>
              )) : (
                plano.current ? <div className="grid gap-3">
                  {podeGerenciar ? <div role="status" className="rounded-md border border-linha bg-superficie p-3 text-sm text-texto-suave">O plano publicado continua disponível para o paciente enquanto você não o ocultar. As refeições podem ser ativadas separadamente.</div> : null}
                  <ResumoVersao
                    plano={plano}
                    versao={plano.current}
                    podeAlterarVisibilidade={podeGerenciar}
                    aoAlternarRefeicao={alterarVisibilidadeRefeicao}
                    operacaoPendente={Boolean(operacao) || copiaEmAndamento}
                  />
                  {podeGerenciar ? <Botao type="button" variante="primario" carregando={operacao === 'nova-versao'} onClick={() => void executar('nova-versao', () => criarNovaVersaoPlanoAlimentar(pacienteId, plano.id), 'Nova versão criada a partir da publicação atual.')} disabled={!edicaoEntreAbas.podeEditar || Boolean(operacao)}><Plus size={16} /> Criar nova versão</Botao> : null}
                </div> : <EstadoVazio titulo="Nenhum rascunho ativo" descricao="Crie uma versão para continuar a edição do plano." acao={undefined} />
              )) : (
                <div className="grid gap-4">
                  <div role="status" className="rounded-md border border-linha bg-superficie px-4 py-3 text-sm text-texto-suave">
                    Acesso somente para consulta. A edição e a públicação dependem da permissão de gestao de planos alimentares.
                  </div>
                  {plano.current || plano.draft ? (
                    <ResumoVersao plano={plano} versao={plano.current ?? plano.draft!} />
                  ) : (
                    <EstadoVazio titulo="Plano sem versão disponível" descricao="Não há conteúdo clínico disponível para consulta neste plano." />
                  )}
                </div>
              )}

              {plano.historico.length ? (
                <section className="grid gap-3 rounded-md border border-linha bg-white p-4">
                  <div className="flex items-center gap-2"><History size={17} className="text-primaria" /><h3 className="text-sm font-semibold text-tinta">Histórico de versões</h3></div>
                  <div className="grid gap-2">
                    {plano.historico.map((versao) => (
                      <div key={versao.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-linha pt-2 first:border-t-0 first:pt-0">
                        <div>
                          <p className="text-sm font-medium text-tinta">Versão {versao.numero}</p>
                          <p className="text-xs text-texto-suave">{versao.status === 'publicada' ? `Publicada em ${formatarData(versao.publicadaEm)}` : `Descartada em ${formatarData(versao.descartadaEm)}`}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Botao
                            type="button"
                            variante={numeroVersaoConsultada === versao.numero ? 'primario' : 'fantasma'}
                            tamanho="sm"
                            onClick={() => consultarVersao(versao.numero)}
                            disabled={carregandoAcompanhamento && numeroVersaoConsultada === versao.numero}
                          >
                            Consultar versão {versao.numero}
                          </Botao>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {carregandoProjecao ? <p role="status" className="text-sm text-texto-suave">Preparando a apresentação autorizada do paciente…</p> : null}
              {projecaoPaciente?.modo === 'rascunho' && projecaoPaciente.ativacaoRevisao === (plano.ativacaoRevisao ?? 0) && projecaoPaciente.chave.startsWith(`${pacienteId}:${plano.id}:`) ? (
                <section className="nao-imprimir grid gap-2" aria-label="Prévia do paciente">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-tinta">Prévia do paciente</h3>
                    <Botao type="button" variante="fantasma" tamanho="sm" onClick={() => setProjecaoPaciente(null)}>Fechar prévia</Botao>
                  </div>
                  <PlanoAlimentarPaciente plano={projecaoPaciente.dados} rotuloPreview="Prévia do rascunho salvo — ainda não publicado" mostrarBotaoImprimir={false} />
                </section>
              ) : null}

              {carregandoAcompanhamento ? <BarraCarregamento visivel rotulo="Carregando acompanhamento da versão" /> : null}
              {erroAcompanhamento ? <AlertaOperacional mensagem={erroAcompanhamento} /> : null}
              {versaoConsultada && plano.current?.numero !== versaoConsultada.numero ? (
                <section className="grid gap-3" aria-label={`Conteúdo histórico da versão ${versaoConsultada.numero}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-tinta">Conteúdo congelado da versão {versaoConsultada.numero}</p>
                    <Botao type="button" variante="fantasma" tamanho="sm" onClick={() => consultarVersao(plano.current?.numero ?? null)}>
                      Voltar à versão atual
                    </Botao>
                  </div>
                  <ResumoVersao plano={plano} versao={versaoConsultada} />
                  {versaoConsultada.status !== 'publicada' ? (
                    <p className="rounded-md border border-linha bg-superficie p-3 text-sm text-texto-suave">
                      Esta versão não foi publicada; não existe janela factual de acompanhamento.
                    </p>
                  ) : null}
                </section>
              ) : null}
              {acompanhamento ? (
                <PainelAcompanhamentoVersao
                  acompanhamento={acompanhamento}
                  aoMudarPagina={mudarPaginaAcompanhamento}
                />
              ) : null}
            </>
          ) : null}
        </div>
      </div>

      {projecaoPaciente?.modo === 'impressao' && plano?.current && projecaoPaciente.ativacaoRevisao === (plano.ativacaoRevisao ?? 0) && projecaoPaciente.chave.startsWith(`${pacienteId}:${plano.id}:`) ? (
        <div className="hidden print:block" data-impressao-paciente-chave={projecaoPaciente.chave}>
          <PlanoAlimentarPaciente plano={projecaoPaciente.dados} impressaoSomente mostrarBotaoImprimir={false} />
        </div>
      ) : null}

      <ModalConfirmacao
        aberto={Boolean(trocaPlanoPendente)}
        titulo="Trocar de plano"
        mensagem={`${cenarios.length === 1 ? 'O cenário deste rascunho será descartado.' : `Os ${cenarios.length} cenários deste rascunho serão descartados.`} O rascunho salvo não muda.`}
        rotuloConfirmar="Descartar cenários e trocar"
        rotuloCancelar="Continuar comparando"
        aoCancelar={() => setTrocaPlanoPendente(null)}
        aoConfirmar={() => {
          const destino = trocaPlanoPendente;
          setTrocaPlanoPendente(null);
          if (destino) selecionarPlano(destino, true);
        }}
      />

      {podeGerenciar ? <ModalConfirmacao
        aberto={confirmarCriacao}
        titulo="Criar outro plano"
        mensagem="Existem alterações não salvas no rascunho atual. Criar outro plano descartara essas alterações."
        rotuloConfirmar="Descartar e criar"
        confirmando={operacao === 'criando'}
        aoCancelar={() => setConfirmarCriacao(false)}
        aoConfirmar={() => {
          setConfirmarCriacao(false);
          void criar();
        }}
      /> : null}

      {podeGerenciar ? <ModalConfirmacao
        aberto={confirmarArquivo}
        titulo="Arquivar plano alimentar"
        mensagem="O plano deixará a lista ativa. As versões publicadas permanecem preservadas no histórico clínico."
        rotuloConfirmar="Arquivar plano"
        confirmando={operacao === 'arquivando'}
        aoCancelar={() => setConfirmarArquivo(false)}
        aoConfirmar={() => {
          if (!plano) return;
          void executar('arquivando', () => arquivarPlanoAlimentar(pacienteId, plano.id), 'Plano alimentar arquivado.', '').finally(() => setConfirmarArquivo(false));
        }}
      /> : null}

      {podeGerenciar ? <ModalConfirmacao
        aberto={confirmarReconciliacao}
        titulo="Recarregar rascunho"
        mensagem="As alterações que ainda estão somente nesta tela serão descartadas. O sistema carregará novamente a revisão confirmada pelo servidor."
        rotuloConfirmar="Descartar e recarregar"
        confirmando={carregando}
        aoCancelar={() => setConfirmarReconciliacao(false)}
        aoConfirmar={() => {
          const id = plano?.id;
          setConfirmarReconciliacao(false);
          edicaoEntreAbas.pausarParaReconferencia();
          coordenadorEdicaoRef.current?.encerrar();
          coordenadorEdicaoRef.current = null;
          if (id) void carregar(id).then(carregado => {
            if (carregado && pacienteAtualRef.current === pacienteId && planoAtualRef.current?.id === id) {
              void edicaoEntreAbas.reiniciarEmConsulta();
            }
          });
        }}
      /> : null}
    </div>
  );
}
