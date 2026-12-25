import { exigirFichaAceitaEscrita, exigirFichaAceitaEscritaClinica } from './ciclo-vida-escrita-clinica';
import { resumirNutrientesItensEfetivos, ResumoNutricionalPlano } from '../../planos-alimentares/dominio/resumo-nutricional-plano';
import { ListarPlanosAtivosPortalDto } from './dtos-planos-portal';
import { lerEstadosRefeicoes } from '../../planos-alimentares/infraestrutura/estados-refeicoes';
import { lerApresentacaoVersao, projetarRefeicoesPaciente, PreferenciasExibicaoRefeicoes } from '../../planos-alimentares/dominio/apresentacao-plano';
import { bloquearContextoPiloto317, invalidarContextoPiloto317 } from '../../gamificacao/aplicacao/invalidar-contexto-piloto';
import { createHash, createHmac, randomUUID } from 'crypto';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { EntityManager, In, IsNull, Not } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { ConsentimentoLgpdOrm } from '../../../infraestrutura/lgpd/consentimento-lgpd.orm';
import { cifrarDetalhesSolicitacaoLgpd, lerDetalhesSolicitacaoLgpd } from '../../../infraestrutura/lgpd/detalhes-solicitacao-lgpd';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { obterSegredoFormularioPublico } from '../../../infraestrutura/seguranca/segredo-formulario-publico';
import {
  ModalidadeConsulta,
  linkTeleconsultaParaPaciente,
  normalizarModalidadeConsulta
} from '../../agenda/dominio/teleconsulta';
import { AgendaConsultaOrm } from '../../agenda/infraestrutura/agenda-consulta.orm';
import { dispararGatilhoCheckinAdesaoBaixa } from '../../automacoes/aplicacao/disparar-gatilho-checkin-adesao-baixa';
import { AvaliacaoAntropometricaOrm } from '../infraestrutura/avaliacao-antropometrica.orm';
import type { MedidasAntropometricas } from '../dominio/antropometria';
import { MensagemNotificacaoOrm } from '../../comunicacoes/infraestrutura/mensagem-notificacao.orm';
import { ConversaPortalPacienteOrm, MensagemPortalPacienteOrm } from '../infraestrutura/conversa-portal-paciente.orm';
import { lerPayloadMensagem } from '../../comunicacoes/aplicacao/cripto-conteudo-mensagem';
import { EnvioMaterialPacienteOrm } from '../../materiais/infraestrutura/envio-material-paciente.orm';
import { MaterialEducativoOrm } from '../../materiais/infraestrutura/material-educativo.orm';
import { LogDiarioRapidoOrm } from '../../mobile/infraestrutura/log-diario-rapido.orm';
import { SincronizacaoMobileOrm } from '../../mobile/infraestrutura/sincronizacao-mobile.orm';
import { PlanoAlimentarEscolhaPacienteOrm } from '../../planos-alimentares/infraestrutura/plano-alimentar-escolha-paciente.orm';
import { PlanoAlimentarItemOrm } from '../../planos-alimentares/infraestrutura/plano-alimentar-item.orm';
import { PlanoAlimentarRefeicaoOrm } from '../../planos-alimentares/infraestrutura/plano-alimentar-refeicao.orm';
import { PlanoAlimentarSubstituicaoOrm } from '../../planos-alimentares/infraestrutura/plano-alimentar-substituicao.orm';
import { PlanoAlimentarVersaoOrm } from '../../planos-alimentares/infraestrutura/plano-alimentar-versao.orm';
import { PlanoAlimentarOrm } from '../../planos-alimentares/infraestrutura/plano-alimentar.orm';
import { EnvioQuestionarioOrm } from '../../questionarios/infraestrutura/envio-questionario.orm';
import { PerguntaOrm } from '../../questionarios/infraestrutura/pergunta.orm';
import { QuestionarioOrm } from '../../questionarios/infraestrutura/questionario.orm';
import { RespostaCheckinOrm } from '../../questionarios/infraestrutura/resposta-checkin.orm';
import { RespostaValorOrm } from '../../questionarios/infraestrutura/resposta-valor.orm';
import {
  AtualizarPerfilPacientePortalDto,
  RegistrarCheckinRapidoPortalDto,
  RegistrarConsentimentoLgpdPortalDto,
  RegistrarEscolhaSubstituicaoPortalDto,
  RegistrarSolicitacaoLgpdPortalDto
} from './dtos';
import { listarDocumentosLegaisPaciente } from '../../../infraestrutura/lgpd/documentos-legais';
import { AcompanhamentoTarefaOrm, CategoriaTarefaAcompanhamento } from '../infraestrutura/acompanhamento-tarefa.orm';
import { PacienteOrm } from '../infraestrutura/paciente.orm';
import { registrarNotificacao } from '../../notificacoes/aplicacao/registrar-notificacao';
import { DEFINICOES_METRICAS_COMPARTILHAVEIS_PORTAL } from '../dominio/progresso-paciente';

/**
 * Fase 257, Incremento 3: decisao de produto confirmada com o dono do
 * produto em 2026-09-10. Apenas `meta` e `tarefa` sao acoes discretas que o
 * paciente pode marcar como feitas; `checkin` ja tem fluxo proprio de
 * registro e `orientacao` e apenas informativa, nao uma acao.
 */
const CATEGORIAS_TAREFA_CONCLUIVEIS_PELO_PACIENTE: readonly CategoriaTarefaAcompanhamento[] = ['meta', 'tarefa'];

type CanalPreferidoComunicacao = 'email' | 'whatsapp' | 'qualquer';

interface HorarioPermitidoComunicacao {
  inicio: string;
  fim: string;
  timezone: string;
}

interface ContatoPacientePortal {
  email?: string;
  whatsapp?: string;
  preferencias: {
    email: boolean;
    whatsapp: boolean;
    canalPreferido: CanalPreferidoComunicacao;
    horarioPermitido: HorarioPermitidoComunicacao;
  };
}

interface NutrientesPlanoAlimentarPortal {
  energiaKcal?: number;
  proteinasG?: number;
  carboidratosG?: number;
  gordurasG?: number;
  fibrasG?: number;
  sodioMg?: number;
}

interface SubstituicaoPlanoAlimentarPortal {
  id: string;
  descricao: string;
  quantidade: number;
  unidade: string;
  porcaoGramas: number;
  nutrientes: NutrientesPlanoAlimentarPortal;
}

interface AlternativaPlanoAlimentarPortal extends SubstituicaoPlanoAlimentarPortal {
  /** Recomendada pelo profissional. Aparece antes das demais. */
  preferida: boolean;
}

interface ItemPlanoAlimentarPortal extends SubstituicaoPlanoAlimentarPortal {
  /** So chegam aqui as trocas que o profissional liberou para este paciente. */
  substituicoes: AlternativaPlanoAlimentarPortal[];
  /** Ausente significa mostrar todas as liberadas, sem recolher nenhuma. */
  substituicoesVisiveisInicialmente?: number;
  /** Ausente significa que o paciente segue no alimento principal. */
  escolhaAtualSubstituicaoId?: string;
}

export interface EscolhaSubstituicaoPortalPaciente {
  id: string;
  versaoId: string;
  itemId: string;
  substituicaoId?: string;
  escolhidoPorUsuarioId: string;
  criadoEm: Date;
}

export interface PlanoAlimentarPortalPaciente {
  resumoNutricionalVigente: ResumoNutricionalPlano;
  apresentacaoEstado?: 'legado' | 'configurada' | 'indisponivel';
  preferenciasApresentacao?: PreferenciasExibicaoRefeicoes;
  id: string;
  titulo: string;
  numeroVersao: number;
  publicadoEm: Date;
  objetivo?: string;
  orientacoes?: string;
  metaEnergeticaKcal?: number;
  macros?: {
    carboidratosG?: number;
    proteinasG?: number;
    gordurasG?: number;
  };
  refeicoes: {
    id: string;
    nome: string;
    horarioLocal?: string;
    orientacoes?: string;
    itens: ItemPlanoAlimentarPortal[];
  }[];
}

const CANAL_PREFERIDO_PADRAO: CanalPreferidoComunicacao = 'qualquer';
const HORARIO_PERMITIDO_PADRAO: HorarioPermitidoComunicacao = {
  inicio: '08:00',
  fim: '20:00',
  timezone: 'America/Sao_Paulo'
};

export interface ResumoPortalPaciente {
  paciente: {
    id: string;
    nome: string;
    statusAdesao: string;
    /**
     * `scoreRisco` NAO entra aqui. E um campo legado interno, sem funcao de
     * prioridade operacional; estava vazando neste payload ate a Fase 207.
     */
    ultimoCheckinEm?: Date;
  };
  perfil: {
    contato?: string;
    email?: string;
    whatsapp?: string;
    preferenciasContato: {
      email: boolean;
      whatsapp: boolean;
      canalPreferido: CanalPreferidoComunicacao;
      horarioPermitido: HorarioPermitidoComunicacao;
    };
    dataNascimento?: string;
    profissionalResponsavelId: string;
    ultimoCheckinEm?: Date;
  };
  resumo: {
    consultasProximas: number;
    formulariosPendentes: number;
    formulariosRespondidos: number;
    mensagensRecentes: number;
    tarefasPendentes: number;
    materiaisDisponiveis: number;
    checkinsRecentes: number;
    notificacoesPendentes: number;
    notificacoesHistorico: number;
  };
  /**
   * So peso e data. Sem IMC, sem percentual de gordura, sem classificacao: o
   * paciente ve a propria curva, e a leitura clinica continua sendo da consulta.
   */
  evolucaoPeso: { data: string; pesoKg: number }[];
  progresso: {
    metricas: {
      id: string;
      rotulo: string;
      unidade: string;
      pontos: { data: string; valor: number; origem: string }[];
    }[];
    marcos: { titulo: string; status: string; criadoEm: Date; vencimentoEm?: Date; concluidoEm?: Date }[];
  };
  consultasProximas: {
    id: string;
    titulo: string;
    inicioEm: Date;
    fimEm: Date;
    status: string;
    modalidade: ModalidadeConsulta;
    /** Preenchido apenas dentro da janela de abertura da sala. */
    linkTeleconsulta?: string;
    local?: string;
    googleEventHtmlLink?: string;
  }[];
  formulariosPendentes: {
    envioId: string;
    questionarioId: string;
    titulo: string;
    status: string;
    expiraEm?: Date;
    linkFormulario: string;
  }[];
  formulariosRespondidos: {
    respostaId: string;
    envioId: string;
    questionarioId: string;
    titulo: string;
    status: string;
    respondidoEm?: Date;
    finalizadoEm?: Date;
    scoreFinal?: string;
  }[];
  mensagensRecentes: {
    id: string;
    titulo: string;
    texto: string;
    status: string;
    criadoEm: Date;
    enviadoEm?: Date;
  }[];
  notificacoesPaciente: NotificacaoPortalPaciente[];
  tarefasAcompanhamento: TarefaAcompanhamentoPaciente[];
  materiaisDisponiveis: {
    id: string;
    materialId: string;
    titulo: string;
    tipo: string;
    categoria?: string;
    resumo?: string;
    url?: string;
    conteudo?: string;
    observacao?: string;
    status: string;
    enviadoEm?: Date;
    visualizadoEm?: Date;
    criadoEm: Date;
    atualizadoEm: Date;
  }[];
  diariosRecentes: CheckinRapidoPortalPaciente[];
  planoAlimentar?: PlanoAlimentarPortalPaciente;
  lgpd: LgpdPortalPaciente;
}

export interface CheckinRapidoPortalPaciente {
  id: string;
  pacienteId: string;
  tipo: 'humor';
  humor: 'muito_bem' | 'bem' | 'neutro' | 'mal' | 'muito_mal';
  adesaoPlano: number;
  sintomas?: string;
  observacoes?: string;
  registradoEm: Date;
  revisadoEm?: Date | null;
}

export interface NotificacaoPortalPaciente {
  id: string;
  canal: string;
  titulo: string;
  texto: string;
  status: string;
  evento?: string;
  erro?: string;
  criadoEm: Date;
  enviadoEm?: Date;
  agendadoPara?: Date;
}

export interface TarefaAcompanhamentoPaciente {
  id: string;
  titulo: string;
  descricao?: string;
  categoria: string;
  prioridade: string;
  status: string;
  vencimentoEm?: Date;
  concluidoEm?: Date;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface MaterialVisualizadoPortalPaciente {
  id: string;
  materialId: string;
  status: string;
  visualizadoEm?: Date;
}

export interface PerfilPortalPaciente {
  paciente: ResumoPortalPaciente['paciente'];
  perfil: ResumoPortalPaciente['perfil'];
}

export interface LgpdPortalPaciente {
  versaoAtual: string;
  ultimoAceiteEm?: Date;
  documentosLegais: DocumentoLegalPortalPaciente[];
  consentimentos: {
    id: string;
    tipo: string;
    versao: string;
    aceitoEm: Date;
    metadados: Record<string, unknown>;
  }[];
  solicitacoes: SolicitacaoLgpdPortalPaciente[];
}

export interface DocumentoLegalPortalPaciente {
  tipo: string;
  titulo: string;
  versao: string;
  perfil: 'paciente';
  resumo: string;
  obrigatorio: boolean;
  aceito: boolean;
  aceitoEm?: Date;
}

export interface ConsentimentoLgpdPortalPaciente extends PerfilPortalPaciente {
  lgpd: LgpdPortalPaciente;
}

export interface DetalheFormularioRespondidoPaciente {
  respostaId: string;
  envioId: string;
  questionarioId: string;
  titulo: string;
  descricao?: string;
  scoreFinal?: string;
  finalizadoEm?: Date;
  respostas: {
    perguntaId: string;
    enunciado: string;
    tipo: string;
    obrigatoria: boolean;
    ordem: number;
    valor: unknown;
    scorePonderado?: string;
  }[];
}

export interface ExportacaoDadosLgpdPaciente {
  formato: 'octaclin.lgpd.exportacao_paciente.v1';
  geradoEm: Date;
  titular: {
    pacienteId: string;
    nome: string;
    email?: string;
    whatsapp?: string;
  };
  escopo: {
    origem: 'portal_paciente';
    categorias: ('perfil' | 'consultas' | 'formularios' | 'comunicacoes' | 'acompanhamento' | 'lgpd')[];
    observacoes: string[];
  };
  pacote: {
    perfil: PerfilPortalPaciente;
    consultas: ResumoPortalPaciente['consultasProximas'];
    formularios: {
      pendentes: ResumoPortalPaciente['formulariosPendentes'];
      respondidos: DetalheFormularioRespondidoPaciente[];
    };
    comunicacoes: {
      mensagens: ResumoPortalPaciente['mensagensRecentes'];
      notificacoes: ResumoPortalPaciente['notificacoesPaciente'];
      respostasPortal: Array<{ autor: 'paciente' | 'equipe'; texto: string; criadoEm: Date }>;
    };
    acompanhamento: {
      tarefas: ResumoPortalPaciente['tarefasAcompanhamento'];
      materiais: ResumoPortalPaciente['materiaisDisponiveis'];
      diarios: ResumoPortalPaciente['diariosRecentes'];
    };
    lgpd: LgpdPortalPaciente;
  };
  integridade: {
    algoritmo: 'sha256';
    hash: string;
  };
  dados: ResumoPortalPaciente;
}

export interface SolicitacaoLgpdPaciente {
  protocolo: string;
  pacienteId: string;
  tipo: 'retificacao' | 'exclusao';
  status: 'recebida';
  criadoEm: Date;
}

type StatusSolicitacaoLgpdPortal = 'recebida' | 'em_tratamento' | 'concluida' | 'indeferida';

export interface SolicitacaoLgpdPortalPaciente {
  protocolo: string;
  pacienteId: string;
  tipo: 'retificacao' | 'exclusao';
  status: StatusSolicitacaoLgpdPortal;
  detalhes?: string;
  abertoEm: Date;
  atualizadoEm: Date;
}

@Injectable()
export class ServicoPortalPaciente {
  constructor(
    private readonly executorTenant: ExecutorTenant,
    private readonly criptografia: CriptografiaDadosSensiveis
  ) {}

  async obterResumoPortal(tenantId: string, usuarioId: string): Promise<ResumoPortalPaciente> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const paciente = await gerenciador.getRepository(PacienteOrm).findOne({
        where: { tenantId, usuarioId, arquivadoEm: IsNull(), statusCicloVida: Not('DELETED') },
        lock: { mode: 'pessimistic_read' }
      });
      if (!paciente) throw new ForbiddenException('Usuario nao possui paciente vinculado.');

      const planoAlimentar = await this.obterPlanoAlimentarPublicado(gerenciador, tenantId, paciente.id);

      const consultas = (
        await gerenciador.getRepository(AgendaConsultaOrm).find({
          where: { tenantId, pacienteId: paciente.id, status: 'agendada' },
          order: { inicioEm: 'ASC' },
          take: 20
        })
      )
        .filter((consulta) => consulta.inicioEm >= new Date())
        .slice(0, 5);

      const envios = await gerenciador.getRepository(EnvioQuestionarioOrm).find({
        where: { tenantId, pacienteId: paciente.id, status: In(['pendente', 'enviado']) },
        order: { expiraEm: 'ASC' },
        take: 20
      });
      const enviosRespondidos = await gerenciador.getRepository(EnvioQuestionarioOrm).find({
        where: { tenantId, pacienteId: paciente.id, status: 'respondido' },
        order: { respondidoEm: 'DESC' },
        take: 20
      });
      const todosEnvios = [...envios, ...enviosRespondidos];
      const questionarios = todosEnvios.length
        ? await gerenciador.getRepository(QuestionarioOrm).find({
            where: { tenantId, id: In(todosEnvios.map((envio) => envio.questionarioId)) }
          })
        : [];
      const questionariosPorId = new Map(questionarios.map((questionario) => [questionario.id, questionario]));
      const respostasCheckin = enviosRespondidos.length
        ? await gerenciador.getRepository(RespostaCheckinOrm).find({
            where: { tenantId, pacienteId: paciente.id, envioQuestionarioId: In(enviosRespondidos.map((envio) => envio.id)) },
            order: { finalizadoEm: 'DESC' },
            take: 20
          })
        : [];
      const respostasPorEnvioId = new Map(respostasCheckin.map((resposta) => [resposta.envioQuestionarioId, resposta]));

      const mensagens = await gerenciador.getRepository(MensagemNotificacaoOrm).find({
        where: { tenantId, pacienteId: paciente.id },
        order: { criadoEm: 'DESC' },
        take: 20
      });
      const tarefas = await gerenciador.getRepository(AcompanhamentoTarefaOrm).find({
        where: { tenantId, pacienteId: paciente.id, status: In(['pendente', 'em_andamento']) },
        order: { vencimentoEm: 'ASC', criadoEm: 'DESC' },
        take: 20
      });
      const enviosMateriais = await gerenciador.getRepository(EnvioMaterialPacienteOrm).find({
        where: { tenantId, pacienteId: paciente.id, status: In(['enviado', 'visualizado']) },
        order: { enviadoEm: 'DESC', criadoEm: 'DESC' },
        take: 20
      });
      const materiais = enviosMateriais.length
        ? await gerenciador.getRepository(MaterialEducativoOrm).find({
            where: { tenantId, id: In(enviosMateriais.map((envio) => envio.materialId)), ativo: true }
          })
        : [];
      const materiaisPorId = new Map(materiais.map((material) => [material.id, material]));
      const diarios = await gerenciador.getRepository(LogDiarioRapidoOrm).find({
        where: { tenantId, pacienteId: paciente.id },
        order: { registradoEm: 'DESC' },
        take: 5
      });
      const consentimentos = await this.listarConsentimentosPaciente(gerenciador, tenantId);

      const avaliacoes = await gerenciador.getRepository(AvaliacaoAntropometricaOrm).find({
        where: { tenantId, pacienteId: paciente.id, excluidaEm: IsNull() },
        order: { avaliadaEm: 'DESC' },
        take: 24
      });
      const avaliacoesPortal = avaliacoes.filter(avaliacao => {
        try {
          const r: unknown = JSON.parse(this.criptografia.descriptografar(avaliacao.resultadoCriptografado));
          return !!r && typeof r === 'object' && !Array.isArray(r) && !Object.hasOwn(r,'pediatrico');
        } catch { return false; }
      });
      const evolucaoPeso = avaliacoesPortal
        .map((avaliacao) => {
          const medidas = this.lerMedidasAvaliacao(avaliacao.medidasCriptografadas);
          return typeof medidas.pesoKg === 'number' ? { data: avaliacao.avaliadaEm, pesoKg: medidas.pesoKg } : null;
        })
        .filter((ponto): ponto is { data: string; pesoKg: number } => ponto !== null)
        .reverse();
      const metricas = DEFINICOES_METRICAS_COMPARTILHAVEIS_PORTAL.map((definicao) => ({
        ...definicao,
        pontos: avaliacoesPortal
          .filter((avaliacao) => Array.isArray(avaliacao.metricasCompartilhadasPortal)
            && avaliacao.metricasCompartilhadasPortal.includes(definicao.id))
          .map((avaliacao) => {
            try {
              const resultado = JSON.parse(this.criptografia.descriptografar(avaliacao.resultadoCriptografado)) as Record<string, unknown>;
              const valor = resultado[definicao.id];
              return typeof valor === 'number' && Number.isFinite(valor)
                ? { data: avaliacao.avaliadaEm, valor, origem: 'Avaliação antropométrica' }
                : null;
            } catch {
              return null;
            }
          })
          .filter((ponto): ponto is { data: string; valor: number; origem: string } => ponto !== null)
          .reverse()
      })).filter((metrica) => metrica.pontos.length > 0);
      const marcos = (await gerenciador.getRepository(AcompanhamentoTarefaOrm).find({
        where: {
          tenantId,
          pacienteId: paciente.id,
          categoria: 'meta',
          exibirNoProgresso: true,
          status: In(['pendente', 'em_andamento', 'concluida'])
        },
        order: { criadoEm: 'DESC' },
        take: 20
      })).map((tarefa) => ({
        titulo: this.lerTituloTarefa(tarefa),
        status: tarefa.status,
        criadoEm: tarefa.criadoEm,
        vencimentoEm: tarefa.vencimentoEm,
        concluidoEm: tarefa.concluidoEm
      }));

      const consultasProximas = consultas.map((consulta) => ({
        id: consulta.id,
        titulo: consulta.titulo,
        inicioEm: consulta.inicioEm,
        fimEm: consulta.fimEm,
        status: consulta.status,
        modalidade: normalizarModalidadeConsulta(consulta.modalidade),
        linkTeleconsulta: linkTeleconsultaParaPaciente(consulta),
        local: consulta.local,
        googleEventHtmlLink: consulta.googleEventHtmlLink
      }));
      const formulariosPendentes = envios.map((envio) => ({
        envioId: envio.id,
        questionarioId: envio.questionarioId,
        titulo: questionariosPorId.get(envio.questionarioId)?.titulo ?? 'Formulario',
        status: envio.status,
        expiraEm: envio.expiraEm,
        linkFormulario: this.montarLinkFormulario(tenantId, envio.id)
      }));
      const formulariosRespondidos = enviosRespondidos.map((envio) => {
        const resposta = respostasPorEnvioId.get(envio.id);
        return {
          respostaId: resposta?.id ?? envio.id,
          envioId: envio.id,
          questionarioId: envio.questionarioId,
          titulo: questionariosPorId.get(envio.questionarioId)?.titulo ?? 'Formulario',
          status: envio.status,
          respondidoEm: envio.respondidoEm,
          finalizadoEm: resposta?.finalizadoEm ?? envio.respondidoEm,
          scoreFinal: resposta?.scoreFinal
        };
      });
      const mensagensRecentes = mensagens.map((mensagem) => {
        const notificacao = this.mapearNotificacaoPaciente(mensagem);
        return {
          id: notificacao.id,
          titulo: notificacao.titulo,
          texto: notificacao.texto,
          status: notificacao.status,
          criadoEm: notificacao.criadoEm,
          enviadoEm: notificacao.enviadoEm
        };
      }).slice(0, 5);
      const notificacoesPaciente = mensagens.map((mensagem) => this.mapearNotificacaoPaciente(mensagem));
      const tarefasAcompanhamento = tarefas.map((tarefa) => this.mapearTarefaAcompanhamento(tarefa));
      const materiaisDisponiveis = enviosMateriais
        .map((envio) => {
          const material = materiaisPorId.get(envio.materialId);
          if (!material) return null;

          return {
            id: envio.id,
            materialId: envio.materialId,
            titulo: material.titulo,
            tipo: material.tipo,
            categoria: material.categoria,
            resumo: material.resumo,
            url: material.url,
            conteudo: material.conteudo,
            observacao: envio.observacaoCriptografada ? this.criptografia.descriptografar(envio.observacaoCriptografada) : undefined,
            status: envio.status,
            enviadoEm: envio.enviadoEm,
            visualizadoEm: envio.visualizadoEm,
            criadoEm: envio.criadoEm,
            atualizadoEm: envio.atualizadoEm
          };
        })
        .filter((envio): envio is NonNullable<typeof envio> => Boolean(envio));
      const diariosRecentes = diarios.map((diario) => this.mapearCheckinRapido(diario));
      const contato = this.obterContatoPaciente(paciente);

      return {
        paciente: {
          id: paciente.id,
          nome: this.criptografia.descriptografar(paciente.nomeCriptografado),
          statusAdesao: paciente.statusAdesao,
            ultimoCheckinEm: paciente.ultimoCheckinEm
        },
        perfil: {
          contato: contato.email ?? contato.whatsapp,
          email: contato.email,
          whatsapp: contato.whatsapp,
          preferenciasContato: contato.preferencias,
          dataNascimento: paciente.dataNascimento,
          profissionalResponsavelId: paciente.profissionalResponsavelId,
          ultimoCheckinEm: paciente.ultimoCheckinEm
        },
        resumo: {
          consultasProximas: consultasProximas.length,
          formulariosPendentes: formulariosPendentes.length,
          formulariosRespondidos: formulariosRespondidos.length,
          mensagensRecentes: mensagensRecentes.length,
          tarefasPendentes: tarefasAcompanhamento.length,
          materiaisDisponiveis: materiaisDisponiveis.length,
          checkinsRecentes: diariosRecentes.length,
          notificacoesPendentes: notificacoesPaciente.filter((notificacao) => this.ehNotificacaoPendente(notificacao.status)).length,
          notificacoesHistorico: notificacoesPaciente.length
        },
        evolucaoPeso,
        progresso: { metricas, marcos },
        consultasProximas,
        formulariosPendentes,
        formulariosRespondidos,
        mensagensRecentes,
        notificacoesPaciente,
        tarefasAcompanhamento,
        materiaisDisponiveis,
        diariosRecentes,
        ...(planoAlimentar ? { planoAlimentar } : {}),
        lgpd: this.mapearLgpd(consentimentos, paciente.id, usuarioId)
      };
    });
  }

  /**
   * Registra a troca escolhida pelo paciente.
   *
   * Grava sempre uma linha nova na trilha e nunca toca na versao publicada: e
   * assim que a imutabilidade da publicacao convive com o paciente registrando
   * trocas. `substituicaoId` ausente significa voltar ao alimento principal,
   * que tambem e uma decisao e por isso vira evento.
   */
  async registrarEscolhaSubstituicao(
    tenantId: string,
    usuarioId: string,
    itemId: string,
    dados: RegistrarEscolhaSubstituicaoPortalDto
  ): Promise<EscolhaSubstituicaoPortalPaciente> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const paciente = await gerenciador.getRepository(PacienteOrm).findOne({
        where: { tenantId, usuarioId, arquivadoEm: IsNull(), statusCicloVida: Not('DELETED') },
        lock: { mode: 'pessimistic_read' }
      });
      if (!paciente) throw new ForbiddenException('Usuario nao possui paciente vinculado.');
      // FOOD06 ciclo de vida B: DELETION_PENDING mantém a leitura do portal e nega novo registro clínico.
      exigirFichaAceitaEscritaClinica(paciente.statusCicloVida);

      const item = await gerenciador.getRepository(PlanoAlimentarItemOrm).findOne({
        where: { tenantId, id: itemId }
      });
      if (!item) throw new NotFoundException('Item de plano alimentar nao encontrado.');
      const refeicao = await gerenciador.getRepository(PlanoAlimentarRefeicaoOrm).findOne({
        where: { tenantId, id: item.refeicaoId }
      });
      if (!refeicao) throw new NotFoundException('Item de plano alimentar nao encontrado.');
      const versao = await gerenciador.getRepository(PlanoAlimentarVersaoOrm).findOne({
        where: { tenantId, id: refeicao.versaoId }
      });
      if (!versao) throw new NotFoundException('Item de plano alimentar nao encontrado.');
      // O vinculo com o paciente autenticado fecha aqui: sem este filtro, um
      // paciente poderia escrever na trilha de um item de outro paciente do
      // mesmo tenant.
      const plano = await gerenciador.getRepository(PlanoAlimentarOrm).findOne({
        where: { tenantId, id: versao.planoId, pacienteId: paciente.id, arquivadoEm: IsNull() }
      });
      if (!plano || plano.ativoParaPaciente !== true) throw new NotFoundException('Item de plano alimentar nao encontrado.');
      if (plano.versaoPublicadaAtualId !== versao.id) {
        throw new BadRequestException('A troca so pode ser registrada na versao publicada atual do plano.');
      }

      if (!versao.publicadaEm || versao.descartadaEm) throw new NotFoundException('Item de plano alimentar nao encontrado.');
      const estados = await lerEstadosRefeicoes(gerenciador,tenantId,plano.id,versao.id);
      if (!estados.some(e => e.refeicao_id === refeicao.id && e.ativa === true)) {
        throw new NotFoundException('Item de plano alimentar nao encontrado.');
      }

      if (dados.substituicaoId) {
        const substituicao = await gerenciador.getRepository(PlanoAlimentarSubstituicaoOrm).findOne({
          where: { tenantId, id: dados.substituicaoId, itemId: item.id }
        });
        if (!substituicao) throw new NotFoundException('Substituicao nao encontrada para este item.');
        if (substituicao.liberadaParaPaciente !== true) {
          throw new ForbiddenException('Esta alternativa nao foi liberada para escolha do paciente.');
        }
      }

      const repositorio = gerenciador.getRepository(PlanoAlimentarEscolhaPacienteOrm);
      const escolha = await repositorio.save(
        repositorio.create({
          tenantId,
          versaoId: versao.id,
          itemId: item.id,
          substituicaoId: dados.substituicaoId,
          escolhidoPorUsuarioId: usuarioId,
          criadoEm: new Date()
        })
      );
      return {
        id: escolha.id,
        versaoId: escolha.versaoId,
        itemId: escolha.itemId,
        substituicaoId: escolha.substituicaoId,
        escolhidoPorUsuarioId: escolha.escolhidoPorUsuarioId,
        criadoEm: escolha.criadoEm
      };
    });
  }

  async listarPlanosAlimentares(tenantId: string, usuarioId: string, consulta: ListarPlanosAtivosPortalDto = {pagina:1,limite:10}) {
    const {pagina,limite} = consulta;
    if (!Number.isInteger(pagina) || pagina < 1 || pagina > 1000000 || !Number.isInteger(limite) || limite < 1 || limite > 20) {
      throw new BadRequestException('Paginação de planos inválida.');
    }
    return this.executorTenant.executar(tenantId, async gerenciador => {
      const paciente = await gerenciador.getRepository(PacienteOrm).findOne({
        where: {tenantId,usuarioId,arquivadoEm:IsNull(),statusCicloVida:Not('DELETED')}, lock: {mode:'pessimistic_read'}
      });
      if (!paciente) throw new ForbiddenException('Usuario nao possui paciente vinculado.');
      // O lock do paciente serializa todas as mudanças de entrega e transferência.
      // Lista mínima; conteúdo clínico somente no detalhe autorizado, não em cursor.
      const escopo = `from planos_alimentares p join plano_alimentar_versoes v
        on v.tenant_id=p.tenant_id and v.plano_id=p.id and v.id=p.versao_publicada_atual_id
        where p.tenant_id=$1 and p.paciente_id=$2 and p.ativo_para_paciente=true
          and p.arquivado_em is null and v.publicada_em is not null and v.descartada_em is null`;
      const totais: Array<{total:string}> = await gerenciador.query(`select count(*)::text as total ${escopo}`, [tenantId,paciente.id]);
      const linhas: Array<{id:string;titulo_criptografado:Buffer;numero:number;publicada_em:Date}> = await gerenciador.query(
        `select p.id,p.titulo_criptografado,v.numero,v.publicada_em ${escopo}
         order by v.publicada_em desc,p.id desc limit $3 offset $4`,[tenantId,paciente.id,limite,(pagina-1)*limite]);
      return {itens:linhas.map(l=>({id:l.id,titulo:this.criptografia.descriptografar(l.titulo_criptografado),numeroVersao:l.numero,publicadoEm:l.publicada_em})),
        total:Number(totais[0]?.total ?? 0),pagina,limite};
    });
  }

  async obterPlanoAlimentar(tenantId: string, usuarioId: string, planoId: string): Promise<PlanoAlimentarPortalPaciente> {
    return this.executorTenant.executar(tenantId, async gerenciador => {
      const paciente = await gerenciador.getRepository(PacienteOrm).findOne({
        where: {tenantId,usuarioId,arquivadoEm:IsNull(),statusCicloVida:Not('DELETED')}, lock: {mode:'pessimistic_read'}
      });
      if (!paciente) throw new ForbiddenException('Usuario nao possui paciente vinculado.');
      const plano = await this.obterPlanoAlimentarPublicado(gerenciador,tenantId,paciente.id,planoId);
      if (!plano) throw new NotFoundException('Plano alimentar não encontrado.');
      return plano;
    });
  }

  private async obterPlanoAlimentarPublicado(
    gerenciador: EntityManager,
    tenantId: string,
    pacienteId: string,
    planoId?: string
  ): Promise<PlanoAlimentarPortalPaciente | undefined> {
    const planos = await gerenciador.getRepository(PlanoAlimentarOrm).find({
      where: { tenantId, pacienteId, arquivadoEm: IsNull(), ativoParaPaciente: true, ...(planoId ? {id:planoId} : {}) }
    });
    const planosComPublicacao = planos.filter(
      (plano): plano is PlanoAlimentarOrm & { versaoPublicadaAtualId: string } =>
        Boolean(plano.versaoPublicadaAtualId)
    );
    if (!planosComPublicacao.length) return undefined;

    const repositorioVersoes = gerenciador.getRepository(PlanoAlimentarVersaoOrm);
    const versoes = await repositorioVersoes.find({
      where: {
        tenantId,
        id: In(planosComPublicacao.map((plano) => plano.versaoPublicadaAtualId)),
        descartadaEm: IsNull()
      },
      order: { publicadaEm: 'DESC' }
    });
    const planoPorVersao = new Map(planosComPublicacao.map((plano) => [plano.versaoPublicadaAtualId, plano]));
    const versao = versoes.find(
      (candidata) =>
        Boolean(candidata.publicadaEm) && planoPorVersao.get(candidata.id)?.id === candidata.planoId
    );
    const plano = versao ? planoPorVersao.get(versao.id) : undefined;
    if (!plano || !versao?.publicadaEm) return undefined;

    const estados = await lerEstadosRefeicoes(gerenciador,tenantId,plano.id,versao.id);
    const idsAtivos = estados.filter(e => e.ativa === true).map(e => e.refeicao_id);
    const todasRefeicoes = await gerenciador.getRepository(PlanoAlimentarRefeicaoOrm).find({
      where: { tenantId, versaoId: versao.id }, order: { ordem: 'ASC' }
    });
    const estadoIndisponivel = todasRefeicoes.some(r => !estados.some(e => e.refeicao_id === r.id));
    // Selecionar os filhos só depois do filtro; nomes/notas OFF não são decifrados.
    const refeicoes = todasRefeicoes.filter(r => idsAtivos.includes(r.id));
    const refeicaoIds = refeicoes.map((refeicao) => refeicao.id);
    const itens = refeicaoIds.length
      ? await gerenciador.getRepository(PlanoAlimentarItemOrm).find({
          where: { tenantId, refeicaoId: In(refeicaoIds) },
          order: { ordem: 'ASC' }
        })
      : [];
    const itemIds = itens.map((item) => item.id);
    const substituicoes = itemIds.length
      ? await gerenciador.getRepository(PlanoAlimentarSubstituicaoOrm).find({
          // Filtro na consulta, e nao na montagem: alternativa nao liberada e
          // decisao interna do profissional e nao deve sair do banco a caminho
          // do paciente.
          where: { tenantId, itemId: In(itemIds), liberadaParaPaciente: true },
          order: { ordem: 'ASC' }
        })
      : [];
    const escolhas = await gerenciador.getRepository(PlanoAlimentarEscolhaPacienteOrm).find({
      where: { tenantId, versaoId: versao.id },
      order: { criadoEm: 'ASC' }
    });
    // A trilha e append-only, entao a escolha vigente e a ultima linha do item.
    const escolhaPorItem = new Map<string, string | undefined>();
    for (const escolha of escolhas) escolhaPorItem.set(escolha.itemId, escolha.substituicaoId ?? undefined);

    const substituicoesPorItem = new Map<string, PlanoAlimentarSubstituicaoOrm[]>();
    for (const substituicao of substituicoes) {
      const atuais = substituicoesPorItem.get(substituicao.itemId) ?? [];
      atuais.push(substituicao);
      substituicoesPorItem.set(substituicao.itemId, atuais);
    }
    const itensPorRefeicao = new Map<string, PlanoAlimentarItemOrm[]>();
    for (const item of itens) {
      const atuais = itensPorRefeicao.get(item.refeicaoId) ?? [];
      atuais.push(item);
      itensPorRefeicao.set(item.refeicaoId, atuais);
    }

    const calculo = this.lerSnapshotCriptografado(versao.calculoSnapshotCriptografado);
    const metasMacronutrientes = this.lerRegistro(calculo.metasMacronutrientes);
    const macros = this.mapearMacrosPaciente(metasMacronutrientes);
    const metaEnergeticaKcal = this.lerNumeroNaoNegativo(calculo.metaEnergeticaKcal);

    const apresentacao = lerApresentacaoVersao(versao.apresentacaoSnapshotCriptografado, versao.apresentacaoRevisao, valor => this.criptografia.descriptografar(valor));
    return {
      resumoNutricionalVigente: estadoIndisponivel ? {estado:'indisponivel'} : resumirNutrientesItensEfetivos(itens.map(i =>
        this.lerSnapshotCriptografado(i.composicaoSnapshotCriptografada).nutrientesPorcao)),
      apresentacaoEstado: apresentacao.apresentacaoEstado,
      ...(apresentacao.preferenciasApresentacao ? { preferenciasApresentacao: apresentacao.preferenciasApresentacao.paciente } : {}),
      id: plano.id,
      titulo: this.criptografia.descriptografar(plano.tituloCriptografado),
      numeroVersao: versao.numero,
      publicadoEm: versao.publicadaEm!,
      ...(versao.objetivosCriptografados
        ? { objetivo: this.criptografia.descriptografar(versao.objetivosCriptografados) }
        : {}),
      ...(versao.observacoesCriptografadas
        ? { orientacoes: this.criptografia.descriptografar(versao.observacoesCriptografadas) }
        : {}),
      ...(metaEnergeticaKcal !== undefined ? { metaEnergeticaKcal } : {}),
      ...(macros ? { macros } : {}),
      refeicoes: projetarRefeicoesPaciente(refeicoes
        .sort((a, b) => a.ordem - b.ordem)
        .map((refeicao) => ({
          id: refeicao.id,
          nome: this.criptografia.descriptografar(refeicao.nomeCriptografado),
          ...(refeicao.horarioLocal ? { horarioLocal: refeicao.horarioLocal } : {}),
          ...(refeicao.orientacoesCriptografadas
            ? { orientacoes: this.criptografia.descriptografar(refeicao.orientacoesCriptografadas) }
            : {}),
          itens: (itensPorRefeicao.get(refeicao.id) ?? [])
            .sort((a, b) => a.ordem - b.ordem)
            .map((item) => ({
              id: item.id,
              descricao: this.criptografia.descriptografar(item.descricaoCriptografada),
              quantidade: Number(item.quantidade),
              unidade: item.unidade,
              porcaoGramas: Number(item.porcaoGramas),
              nutrientes: this.mapearNutrientesPaciente(
                this.lerSnapshotCriptografado(item.composicaoSnapshotCriptografada)
              ),
              ...(item.substituicoesVisiveisInicialmente
                ? { substituicoesVisiveisInicialmente: item.substituicoesVisiveisInicialmente }
                : {}),
              ...(escolhaPorItem.get(item.id)
                ? { escolhaAtualSubstituicaoId: escolhaPorItem.get(item.id) }
                : {}),
              substituicoes: (substituicoesPorItem.get(item.id) ?? [])
                // Preferidas primeiro, mantendo a ordem do profissional dentro
                // de cada grupo.
                .sort(
                  (a, b) =>
                    Number(b.preferida === true) - Number(a.preferida === true) || a.ordem - b.ordem
                )
                .map((substituicao) => ({
                  id: substituicao.id,
                  descricao: this.criptografia.descriptografar(substituicao.descricaoCriptografada),
                  quantidade: Number(substituicao.quantidade),
                  unidade: substituicao.unidade,
                  porcaoGramas: Number(substituicao.porcaoGramas),
                  nutrientes: this.mapearNutrientesPaciente(
                    this.lerSnapshotCriptografado(substituicao.composicaoSnapshotCriptografada)
                  ),
                  liberadaParaPaciente: substituicao.liberadaParaPaciente === true,
                  preferida: substituicao.preferida === true
                }))
            }))
        })))
    };
  }

  private lerSnapshotCriptografado(valor?: Buffer): Record<string, unknown> {
    if (!valor) return {};
    try {
      return this.lerRegistro(JSON.parse(this.criptografia.descriptografar(valor)));
    } catch {
      return {};
    }
  }

  private lerRegistro(valor: unknown): Record<string, unknown> {
    return valor && typeof valor === 'object' && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};
  }

  private lerNumeroNaoNegativo(valor: unknown): number | undefined {
    return typeof valor === 'number' && Number.isFinite(valor) && valor >= 0 ? valor : undefined;
  }

  private mapearNutrientesPaciente(snapshot: Record<string, unknown>): NutrientesPlanoAlimentarPortal {
    const nutrientesPorcao = this.lerRegistro(snapshot.nutrientesPorcao);
    const nutrientesLegados = this.lerRegistro(snapshot.nutrientes);
    const origem = Object.keys(nutrientesPorcao).length
      ? nutrientesPorcao
      : Object.keys(nutrientesLegados).length
        ? nutrientesLegados
        : snapshot;
    return Object.fromEntries(
      (['energiaKcal', 'proteinasG', 'carboidratosG', 'gordurasG', 'fibrasG', 'sodioMg'] as const)
        .map((campo) => [campo, this.lerNumeroNaoNegativo(origem[campo])] as const)
        .filter((entrada): entrada is readonly [typeof entrada[0], number] => entrada[1] !== undefined)
    );
  }

  private mapearMacrosPaciente(snapshot: Record<string, unknown>): PlanoAlimentarPortalPaciente['macros'] | undefined {
    const macros = Object.fromEntries(
      (['carboidratosG', 'proteinasG', 'gordurasG'] as const)
        .map((campo) => [campo, this.lerNumeroNaoNegativo(snapshot[campo])] as const)
        .filter((entrada): entrada is readonly [typeof entrada[0], number] => entrada[1] !== undefined)
    );
    return Object.keys(macros).length ? macros : undefined;
  }

  async registrarCheckinRapido(
    tenantId: string,
    usuarioId: string,
    dados: RegistrarCheckinRapidoPortalDto
  ): Promise<CheckinRapidoPortalPaciente> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repositorioPacientes = gerenciador.getRepository(PacienteOrm);
      const paciente = await this.travarFichaDoUsuario(gerenciador, tenantId, usuarioId, 'pessimistic_write');
      if (dados.pacienteIdEsperado && dados.pacienteIdEsperado !== paciente.id) {
        throw new ForbiddenException('A operacao offline pertence a outra sessao de paciente.');
      }

      const repositorioSincronizacoes = gerenciador.getRepository(SincronizacaoMobileOrm);
      if (dados.idLocal) {
        const sincronizacaoExistente = await repositorioSincronizacoes.findOne({
          where: { tenantId, pacienteId: paciente.id, idLocal: dados.idLocal }
        });
        if (sincronizacaoExistente?.recursoId) {
          const diarioExistente = await gerenciador.getRepository(LogDiarioRapidoOrm).findOne({
            where: { id: sincronizacaoExistente.recursoId, tenantId, pacienteId: paciente.id }
          });
          if (diarioExistente) return this.mapearCheckinRapido(diarioExistente);
        }
      }
      // Depois da repetição idempotente, que só devolve o registro anterior.
      exigirFichaAceitaEscrita(paciente.statusCicloVida);

      const registradoEm = new Date();
      const valor = {
        humor: dados.humor,
        adesaoPlano: dados.adesaoPlano,
        sintomas: this.textoOpcional(dados.sintomas),
        observacoes: this.textoOpcional(dados.observacoes),
        origem: 'portal_paciente'
      };

      const repositorioDiario = gerenciador.getRepository(LogDiarioRapidoOrm);
      const diario = await repositorioDiario.save(
        repositorioDiario.create({
          tenantId,
          pacienteId: paciente.id,
          tipo: 'humor',
          valorCriptografado: this.criptografia.criptografar(JSON.stringify(valor)),
          registradoEm
        })
      );

      paciente.ultimoCheckinEm = registradoEm;
      await repositorioPacientes.save(paciente);

      // Fundacao duravel do PB-03 reutilizada pelo PB-05: cria execucao +
      // outbox na mesma transacao do check-in. So o tipo do evento entra no
      // contexto -- nunca a adesao declarada, o humor ou qualquer outro
      // conteudo do check-in (ver disparar-gatilho-checkin-adesao-baixa.ts).
      await dispararGatilhoCheckinAdesaoBaixa(gerenciador, tenantId, {
        pacienteId: paciente.id,
        profissionalId: paciente.profissionalResponsavelId,
        adesaoPlano: dados.adesaoPlano,
        checkinId: diario.id
      });

      if (dados.idLocal) {
        await repositorioSincronizacoes.save(
          repositorioSincronizacoes.create({
            tenantId,
            pacienteId: paciente.id,
            idLocal: dados.idLocal,
            tipo: 'portal_checkin',
            status: 'sincronizado',
            recursoTipo: 'log_diario_rapido',
            recursoId: diario.id
          })
        );
      }

      return this.mapearCheckinRapido(diario);
    });
  }

  async atualizarPerfil(
    tenantId: string,
    usuarioId: string,
    dados: AtualizarPerfilPacientePortalDto
  ): Promise<PerfilPortalPaciente> {
    const camposRecebidos = Object.values(dados).some((valor) => valor !== undefined && valor !== null && String(valor).trim() !== '');
    if (!camposRecebidos) throw new BadRequestException('Informe ao menos um dado para atualizar.');

    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      await bloquearContextoPiloto317(gerenciador, tenantId);
      const repositorio = gerenciador.getRepository(PacienteOrm);
      const paciente = await this.travarFichaDoUsuario(gerenciador, tenantId, usuarioId, 'pessimistic_write');
      exigirFichaAceitaEscrita(paciente.statusCicloVida);

      if (dados.nome?.trim()) paciente.nomeCriptografado = this.criptografia.criptografar(dados.nome.trim());
      const nascimentoAnterior = paciente.dataNascimento;
      if (dados.dataNascimento) paciente.dataNascimento = dados.dataNascimento;

      const contatoAtual = this.obterContatoPaciente(paciente);
      const contatoAtualizado: ContatoPacientePortal = {
        email: dados.email !== undefined ? this.normalizarEmail(dados.email) : contatoAtual.email,
        whatsapp: dados.whatsapp !== undefined ? this.normalizarWhatsapp(dados.whatsapp) : contatoAtual.whatsapp,
        preferencias: {
          email: dados.prefereEmail ?? contatoAtual.preferencias.email,
          whatsapp: dados.prefereWhatsapp ?? contatoAtual.preferencias.whatsapp,
          canalPreferido: dados.canalPreferido ?? contatoAtual.preferencias.canalPreferido,
          horarioPermitido: {
            inicio: dados.horarioInicio ?? contatoAtual.preferencias.horarioPermitido.inicio,
            fim: dados.horarioFim ?? contatoAtual.preferencias.horarioPermitido.fim,
            timezone: this.normalizarTimezone(dados.timezoneComunicacao) ?? contatoAtual.preferencias.horarioPermitido.timezone
          }
        }
      };
      if (
        dados.email !== undefined ||
        dados.whatsapp !== undefined ||
        dados.prefereEmail !== undefined ||
        dados.prefereWhatsapp !== undefined ||
        dados.canalPreferido !== undefined ||
        dados.horarioInicio !== undefined ||
        dados.horarioFim !== undefined ||
        dados.timezoneComunicacao !== undefined
      ) {
        paciente.contatoCriptografado = this.criptografia.criptografar(this.serializarContato(contatoAtualizado));
      }

      if (dados.nome?.trim() || dados.email !== undefined || dados.whatsapp !== undefined) {
        paciente.buscaHashes = this.criptografia.gerarHashesBuscaPii(tenantId, [
          dados.nome?.trim() ?? this.criptografia.descriptografar(paciente.nomeCriptografado),
          contatoAtualizado.email,
          contatoAtualizado.whatsapp
        ]);
      }

      if (paciente.dataNascimento !== nascimentoAnterior) {
        await invalidarContextoPiloto317(gerenciador, tenantId, { pacienteId: paciente.id });
      }
      return this.mapearPerfilPaciente(await repositorio.save(paciente));
    });
  }

  async registrarConsentimentoLgpd(
    tenantId: string,
    usuarioId: string,
    dados: RegistrarConsentimentoLgpdPortalDto
  ): Promise<ConsentimentoLgpdPortalPaciente> {
    if (!dados.aceiteTermosUso || !dados.aceitePoliticaPrivacidade || !dados.aceiteLgpd) {
      throw new BadRequestException('Aceite dos termos, politica de privacidade e LGPD e obrigatorio para registrar consentimento.');
    }

    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repositorioPacientes = gerenciador.getRepository(PacienteOrm);
      const paciente = await this.travarFichaDoUsuario(gerenciador, tenantId, usuarioId, 'pessimistic_write');
      exigirFichaAceitaEscrita(paciente.statusCicloVida);

      if (dados.prefereEmail !== undefined || dados.prefereWhatsapp !== undefined) {
        const contatoAtual = this.obterContatoPaciente(paciente);
        paciente.contatoCriptografado = this.criptografia.criptografar(
          this.serializarContato({
            email: contatoAtual.email,
            whatsapp: contatoAtual.whatsapp,
            preferencias: {
              email: dados.prefereEmail ?? contatoAtual.preferencias.email,
              whatsapp: dados.prefereWhatsapp ?? contatoAtual.preferencias.whatsapp,
              canalPreferido: contatoAtual.preferencias.canalPreferido,
              horarioPermitido: contatoAtual.preferencias.horarioPermitido
            }
          })
        );
        await repositorioPacientes.save(paciente);
      }

      const preferenciasContato = this.obterContatoPaciente(paciente).preferencias;
      const repositorioConsentimentos = gerenciador.getRepository(ConsentimentoLgpdOrm);
      const aceitoEm = new Date();
      for (const documento of listarDocumentosLegaisPaciente(dados)) {
        await repositorioConsentimentos.save(
          repositorioConsentimentos.create({
            tenantId,
            usuarioId,
            tipo: documento.tipo,
            versao: documento.versao,
            aceitoEm,
            metadados: {
              pacienteId: paciente.id,
              origem: 'portal_paciente',
              perfil: documento.perfil,
              documentoLegal: documento.tipo,
              ...(documento.tipo === 'consentimento_lgpd' ? { preferenciasContato } : {})
            }
          })
        );
      }

      return {
        ...this.mapearPerfilPaciente(paciente),
        lgpd: this.mapearLgpd(await this.listarConsentimentosPaciente(gerenciador, tenantId), paciente.id, usuarioId)
      };
    });
  }

  /** Registro ilegivel sai da curva em silencio: o paciente nao tem o que fazer com erro tecnico. */
  private lerMedidasAvaliacao(conteudo: Buffer): MedidasAntropometricas {
    try {
      return JSON.parse(this.criptografia.descriptografar(conteudo)) as MedidasAntropometricas;
    } catch {
      return {};
    }
  }

  async exportarDadosLgpd(tenantId: string, usuarioId: string): Promise<ExportacaoDadosLgpdPaciente> {
    const dados = await this.obterResumoPortal(tenantId, usuarioId);
    const geradoEm = new Date();
    const titular = {
      pacienteId: dados.paciente.id,
      nome: dados.paciente.nome,
      email: dados.perfil.email,
      whatsapp: dados.perfil.whatsapp
    };
    const escopo: ExportacaoDadosLgpdPaciente['escopo'] = {
      origem: 'portal_paciente',
      categorias: ['perfil', 'consultas', 'formularios', 'comunicacoes', 'acompanhamento', 'lgpd'],
      observacoes: [
        'Exportacao gerada a partir dos dados vinculados ao usuario autenticado.',
        'Dados de outros pacientes e outros tenants sao excluidos do pacote.'
      ]
    };
    const formulariosRespondidos = await Promise.all(
      dados.formulariosRespondidos.map((formulario) => this.obterFormularioRespondido(tenantId, usuarioId, formulario.respostaId))
    );
    const respostasPortal = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      await this.travarFichaDoUsuario(gerenciador, tenantId, usuarioId);
      const conversa = await gerenciador.getRepository(ConversaPortalPacienteOrm).findOne({
        where: { tenantId, pacienteId: dados.paciente.id }
      });
      if (!conversa) return [];
      const mensagens = await gerenciador.getRepository(MensagemPortalPacienteOrm).find({
        where: { tenantId, conversaId: conversa.id },
        order: { criadoEm: 'ASC', id: 'ASC' }
      });
      return mensagens.map((mensagem) => ({
        autor: mensagem.autorTipo,
        texto: this.criptografia.descriptografar(mensagem.conteudoCriptografado),
        criadoEm: mensagem.criadoEm
      }));
    });
    const pacote: ExportacaoDadosLgpdPaciente['pacote'] = {
      perfil: {
        paciente: dados.paciente,
        perfil: dados.perfil
      },
      consultas: dados.consultasProximas,
      formularios: {
        pendentes: dados.formulariosPendentes,
        respondidos: formulariosRespondidos
      },
      comunicacoes: {
        mensagens: dados.mensagensRecentes,
        notificacoes: dados.notificacoesPaciente,
        respostasPortal
      },
      acompanhamento: {
        tarefas: dados.tarefasAcompanhamento,
        materiais: dados.materiaisDisponiveis,
        diarios: dados.diariosRecentes
      },
      lgpd: dados.lgpd
    };
    const baseIntegridade = {
      formato: 'octaclin.lgpd.exportacao_paciente.v1',
      geradoEm,
      titular,
      escopo,
      pacote
    };

    return {
      formato: 'octaclin.lgpd.exportacao_paciente.v1',
      geradoEm,
      titular,
      escopo,
      pacote,
      integridade: {
        algoritmo: 'sha256',
        hash: this.gerarHashIntegridade(baseIntegridade)
      },
      dados
    };
  }

  async registrarSolicitacaoLgpd(
    tenantId: string,
    usuarioId: string,
    dados: RegistrarSolicitacaoLgpdPortalDto
  ): Promise<SolicitacaoLgpdPaciente> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      // Direito do titular: continua em DELETION_PENDING; só a ficha eliminada nega.
      const paciente = await this.travarFichaDoUsuario(gerenciador, tenantId, usuarioId);

      const criadoEm = new Date();
      const protocolo = `LGPD-${randomUUID()}`;
      const repositorioConsentimentos = gerenciador.getRepository(ConsentimentoLgpdOrm);
      await repositorioConsentimentos.save(
        repositorioConsentimentos.create({
          tenantId,
          usuarioId,
          tipo: `solicitacao_lgpd_${dados.tipo}`,
          versao: this.versaoLgpdAtual(),
          aceitoEm: criadoEm,
          detalhesCriptografados: cifrarDetalhesSolicitacaoLgpd(dados.detalhes, this.criptografia),
          metadados: {
            pacienteId: paciente.id,
            protocolo,
            status: 'recebida',
            canal: 'portal_paciente'
          }
        })
      );

      return {
        protocolo,
        pacienteId: paciente.id,
        tipo: dados.tipo,
        status: 'recebida',
        criadoEm
      };
    });
  }

  /**
   * Fase 257, Incremento 3. So `meta`/`tarefa` sao conclusiveis pelo portal
   * (decisao de produto, 2026-09-10); `checkin` tem fluxo proprio e
   * `orientacao` e informativa. A conclusao e definitiva pelo lado do
   * paciente -- reabrir exige o profissional pelo prontuario -- e notifica o
   * profissional responsavel pela tarefa via o centro de notificacoes.
   */
  async concluirTarefa(tenantId: string, usuarioId: string, tarefaId: string): Promise<TarefaAcompanhamentoPaciente> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const paciente = await this.travarFichaDoUsuario(gerenciador, tenantId, usuarioId);
      exigirFichaAceitaEscrita(paciente.statusCicloVida);

      const repositorio = gerenciador.getRepository(AcompanhamentoTarefaOrm);
      const tarefa = await repositorio.findOne({
        where: { id: tarefaId, tenantId, pacienteId: paciente.id }
      });
      if (!tarefa) throw new ForbiddenException('Tarefa indisponivel para este paciente.');

      if (!CATEGORIAS_TAREFA_CONCLUIVEIS_PELO_PACIENTE.includes(tarefa.categoria)) {
        throw new BadRequestException('Este item do plano nao pode ser concluido pelo portal.');
      }
      if (tarefa.status === 'concluida') {
        throw new ConflictException('Esta tarefa ja foi concluida.');
      }
      if (tarefa.status === 'cancelada') {
        throw new BadRequestException('Tarefa cancelada nao pode ser concluida.');
      }

      tarefa.status = 'concluida';
      tarefa.concluidoEm = new Date();
      await repositorio.save(tarefa);

      await registrarNotificacao(gerenciador, tenantId, {
        tipo: 'tarefa_concluida',
        recursoTipo: 'acompanhamento_tarefa',
        recursoId: tarefa.id,
        pacienteId: paciente.id,
        profissionalId: tarefa.profissionalId
      });

      return this.mapearTarefaAcompanhamento(tarefa);
    });
  }

  /** Idempotente: uma vez marcado, chamadas seguintes nao sobrescrevem a data original. */
  async marcarMaterialVisualizado(
    tenantId: string,
    usuarioId: string,
    envioId: string
  ): Promise<MaterialVisualizadoPortalPaciente> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const paciente = await this.travarFichaDoUsuario(gerenciador, tenantId, usuarioId);

      const repositorio = gerenciador.getRepository(EnvioMaterialPacienteOrm);
      const envio = await repositorio.findOne({
        where: { id: envioId, tenantId, pacienteId: paciente.id }
      });
      if (!envio) throw new NotFoundException('Material nao encontrado para este paciente.');

      if (!envio.visualizadoEm) {
        exigirFichaAceitaEscrita(paciente.statusCicloVida);
        envio.visualizadoEm = new Date();
        if (envio.status === 'enviado') envio.status = 'visualizado';
        await repositorio.save(envio);
      }

      return { id: envio.id, materialId: envio.materialId, status: envio.status, visualizadoEm: envio.visualizadoEm };
    });
  }

  async obterFormularioRespondido(
    tenantId: string,
    usuarioId: string,
    respostaId: string
  ): Promise<DetalheFormularioRespondidoPaciente> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const paciente = await this.travarFichaDoUsuario(gerenciador, tenantId, usuarioId);

      const resposta = await gerenciador.getRepository(RespostaCheckinOrm).findOne({
        where: { id: respostaId, tenantId, pacienteId: paciente.id }
      });
      if (!resposta) throw new ForbiddenException('Formulario respondido indisponivel para este paciente.');

      const envio = await gerenciador.getRepository(EnvioQuestionarioOrm).findOne({
        where: { id: resposta.envioQuestionarioId, tenantId, pacienteId: paciente.id, status: 'respondido' }
      });
      if (!envio) throw new ForbiddenException('Formulario respondido indisponivel para este paciente.');

      const questionario = await gerenciador.getRepository(QuestionarioOrm).findOne({
        where: { id: envio.questionarioId, tenantId }
      });
      const perguntas = await gerenciador.getRepository(PerguntaOrm).find({
        where: { tenantId, questionarioId: envio.questionarioId },
        order: { ordem: 'ASC' }
      });
      const valores = await gerenciador.getRepository(RespostaValorOrm).find({
        where: { tenantId, respostaCheckinId: resposta.id }
      });
      const valoresPorPerguntaId = new Map(valores.map((valor) => [valor.perguntaId, valor]));

      return {
        respostaId: resposta.id,
        envioId: envio.id,
        questionarioId: envio.questionarioId,
        titulo: questionario?.titulo ?? 'Formulario',
        descricao: questionario?.descricao,
        scoreFinal: resposta.scoreFinal,
        finalizadoEm: resposta.finalizadoEm ?? envio.respondidoEm,
        respostas: perguntas.map((pergunta) => {
          const valor = valoresPorPerguntaId.get(pergunta.id);
          return {
            perguntaId: pergunta.id,
            enunciado: pergunta.enunciado,
            tipo: pergunta.tipo,
            obrigatoria: pergunta.obrigatoria,
            ordem: pergunta.ordem,
            valor: valor?.valor,
            scorePonderado: valor?.scorePonderado
          };
        })
      };
    });
  }

  private textoPayload(payload: Record<string, unknown>, chave: string): string | undefined {
    const valor = payload[chave];
    return typeof valor === 'string' && valor.trim() ? valor : undefined;
  }

  private dataPayload(payload: Record<string, unknown>, chave: string): Date | undefined {
    const valor = payload[chave];
    if (valor instanceof Date && !Number.isNaN(valor.getTime())) return valor;
    if (typeof valor !== 'string' || !valor.trim()) return undefined;
    const data = new Date(valor);
    return Number.isNaN(data.getTime()) ? undefined : data;
  }

  private ehNotificacaoPendente(status: string): boolean {
    return ['pendente', 'agendada', 'processando', 'em_fila'].includes(status);
  }

  private mapearNotificacaoPaciente(mensagem: MensagemNotificacaoOrm): NotificacaoPortalPaciente {
    const evento = this.textoPayload(mensagem.payload, 'evento') ?? this.textoPayload(mensagem.payload, 'templateEvento');
    const avisoPortal = evento === 'plano_publicado_portal' || evento === 'material_nao_visualizado_portal' ||
      evento === 'lembrete_plano_portal' || evento === 'lembrete_tarefa_portal';
    const payload = avisoPortal
      ? lerPayloadMensagem(mensagem, this.criptografia)
      : mensagem.payload;
    return {
      id: mensagem.id,
      canal: avisoPortal
        ? 'portal'
        : this.textoPayload(mensagem.payload, 'canal') ?? (mensagem.canalId ? 'canal_configurado' : 'indefinido'),
      titulo: this.textoPayload(payload, 'assunto') ?? 'Mensagem OctaClin',
      texto: this.textoPayload(payload, 'texto') ?? this.textoPayload(payload, 'observacao') ?? '',
      status: mensagem.status,
      evento,
      erro: mensagem.erro,
      criadoEm: mensagem.criadoEm,
      enviadoEm: mensagem.enviadoEm,
      agendadoPara: this.dataPayload(mensagem.payload, 'agendadoPara')
    };
  }

  private textoOpcional(valor?: string): string | undefined {
    const texto = valor?.trim();
    return texto || undefined;
  }

  private mapearTarefaAcompanhamento(tarefa: AcompanhamentoTarefaOrm): TarefaAcompanhamentoPaciente {
    return {
      id: tarefa.id,
      titulo: this.lerTituloTarefa(tarefa),
      descricao: tarefa.descricaoCriptografada ? this.criptografia.descriptografar(tarefa.descricaoCriptografada) : undefined,
      categoria: tarefa.categoria,
      prioridade: tarefa.prioridade,
      status: tarefa.status,
      vencimentoEm: tarefa.vencimentoEm,
      concluidoEm: tarefa.concluidoEm,
      criadoEm: tarefa.criadoEm,
      atualizadoEm: tarefa.atualizadoEm
    };
  }

  private mapearCheckinRapido(diario: LogDiarioRapidoOrm): CheckinRapidoPortalPaciente {
    const valor = this.lerValorDiario(diario);
    return {
      id: diario.id,
      pacienteId: diario.pacienteId,
      tipo: 'humor',
      humor: this.valorTextoDiario(valor, 'humor', 'neutro') as CheckinRapidoPortalPaciente['humor'],
      adesaoPlano: this.valorNumeroDiario(valor, 'adesaoPlano', 0),
      sintomas: this.valorTextoDiario(valor, 'sintomas'),
      observacoes: this.valorTextoDiario(valor, 'observacoes'),
      registradoEm: diario.registradoEm,
      revisadoEm: diario.revisadoEm
    };
  }

  /**
   * Registro novo so tem `tituloCriptografado`; registro anterior a Fase B da
   * criptografia residual (Fase 261) so tem `titulo` em claro. Ilegivel nao
   * derruba a tarefa, so troca o titulo por um aviso.
   */
  private lerTituloTarefa(tarefa: AcompanhamentoTarefaOrm): string {
    if (tarefa.tituloCriptografado) {
      try {
        return this.criptografia.descriptografar(tarefa.tituloCriptografado);
      } catch {
        return 'Titulo ilegivel.';
      }
    }
    return tarefa.titulo ?? '';
  }

  /**
   * Registro novo so tem `valorCriptografado`; registro anterior a Fase B da
   * criptografia residual (Fase 261) so tem `valor` em claro. Ilegivel nao
   * derruba o checkin, so esvazia o registro.
   */
  private lerValorDiario(diario: LogDiarioRapidoOrm): Record<string, unknown> {
    if (!diario.valorCriptografado) return diario.valor ?? {};
    try {
      return JSON.parse(this.criptografia.descriptografar(diario.valorCriptografado)) as Record<string, unknown>;
    } catch {
      return {};
    }
  }

  private valorTextoDiario(valor: Record<string, unknown>, chave: string, padrao?: string): string | undefined {
    const texto = valor[chave];
    return typeof texto === 'string' && texto.trim() ? texto : padrao;
  }

  private valorNumeroDiario(valor: Record<string, unknown>, chave: string, padrao: number): number {
    const numero = valor[chave];
    return typeof numero === 'number' && Number.isFinite(numero) ? numero : padrao;
  }

  private mapearPerfilPaciente(paciente: PacienteOrm): PerfilPortalPaciente {
    const contato = this.obterContatoPaciente(paciente);
    return {
      paciente: {
        id: paciente.id,
        nome: this.criptografia.descriptografar(paciente.nomeCriptografado),
        statusAdesao: paciente.statusAdesao,
        ultimoCheckinEm: paciente.ultimoCheckinEm
      },
      perfil: {
        contato: contato.email ?? contato.whatsapp,
        email: contato.email,
        whatsapp: contato.whatsapp,
        preferenciasContato: contato.preferencias,
        dataNascimento: paciente.dataNascimento,
        profissionalResponsavelId: paciente.profissionalResponsavelId,
        ultimoCheckinEm: paciente.ultimoCheckinEm
      }
    };
  }

  /**
   * CV-02b lote 4: ficha do usuário do portal, relida sob trava na transação que lê ou grava. DELETED dá a mesma
   * negação de usuário sem ficha. Quem altera a própria ficha pede `pessimistic_write`: além de não disputar a
   * promoção da trava, o `save` nunca regrava um estado lido antes da eliminação.
   */
  private async travarFichaDoUsuario(
    gerenciador: EntityManager,
    tenantId: string,
    usuarioId: string,
    modo: 'pessimistic_read' | 'pessimistic_write' = 'pessimistic_read'
  ): Promise<PacienteOrm> {
    const paciente = await gerenciador.getRepository(PacienteOrm).findOne({
      where: { tenantId, usuarioId, arquivadoEm: IsNull(), statusCicloVida: Not('DELETED') },
      lock: { mode: modo }
    });
    if (!paciente) throw new ForbiddenException('Usuario nao possui paciente vinculado.');
    return paciente;
  }

  private async listarConsentimentosPaciente(
    gerenciador: EntityManager,
    tenantId: string
  ): Promise<ConsentimentoLgpdOrm[]> {
    return gerenciador.getRepository(ConsentimentoLgpdOrm).find({
      where: { tenantId },
      order: { aceitoEm: 'DESC' },
      take: 200
    });
  }

  private mapearLgpd(consentimentos: ConsentimentoLgpdOrm[], pacienteId: string, usuarioId: string): LgpdPortalPaciente {
    const consentimentosPaciente = consentimentos.filter(
      (consentimento) => consentimento.usuarioId === usuarioId && !this.ehEventoSolicitacaoLgpd(consentimento.tipo)
    );
    const documentosLegais = listarDocumentosLegaisPaciente().map((documento) => {
      const aceite = consentimentosPaciente.find(
        (consentimento) => consentimento.tipo === documento.tipo && consentimento.versao === documento.versao
      );
      return {
        ...documento,
        aceito: Boolean(aceite),
        aceitoEm: aceite?.aceitoEm
      };
    });

    return {
      versaoAtual: this.versaoLgpdAtual(),
      ultimoAceiteEm: consentimentosPaciente[0]?.aceitoEm,
      documentosLegais,
      consentimentos: consentimentosPaciente.map((consentimento) => ({
        id: consentimento.id,
        tipo: consentimento.tipo,
        versao: consentimento.versao,
        aceitoEm: consentimento.aceitoEm,
        metadados: consentimento.metadados ?? {}
      })),
      solicitacoes: this.consolidarSolicitacoesLgpdPortal(consentimentos, pacienteId, usuarioId)
    };
  }

  private consolidarSolicitacoesLgpdPortal(
    eventos: ConsentimentoLgpdOrm[],
    pacienteId: string,
    usuarioId: string
  ): SolicitacaoLgpdPortalPaciente[] {
    const solicitacoes = new Map<string, SolicitacaoLgpdPortalPaciente>();

    eventos
      .filter((evento) => this.ehEventoSolicitacaoLgpd(evento.tipo))
      .filter((evento) => evento.usuarioId === usuarioId || this.metadadoTexto(evento.metadados, 'pacienteId') === pacienteId)
      .sort((a, b) => this.timestampData(a.aceitoEm) - this.timestampData(b.aceitoEm))
      .forEach((evento) => {
        const protocolo = this.metadadoTexto(evento.metadados, 'protocolo');
        if (!protocolo) return;

        if (evento.tipo.startsWith('solicitacao_lgpd_')) {
          const tipo = evento.tipo.replace('solicitacao_lgpd_', '');
          if (tipo !== 'retificacao' && tipo !== 'exclusao') return;

          solicitacoes.set(protocolo, {
            protocolo,
            pacienteId: this.metadadoTexto(evento.metadados, 'pacienteId') ?? pacienteId,
            tipo,
            status: this.normalizarStatusLgpd(this.metadadoTexto(evento.metadados, 'status')),
            detalhes: lerDetalhesSolicitacaoLgpd(evento, this.criptografia),
            abertoEm: evento.aceitoEm,
            atualizadoEm: evento.aceitoEm
          });
          return;
        }

        const solicitacao = solicitacoes.get(protocolo);
        if (!solicitacao) return;
        // Rascunho preparado permanece interno: nao altera nem o estado nem a data do paciente.
        if (evento.tipo !== 'tratativa_lgpd') return;
        solicitacao.status = this.normalizarStatusLgpd(this.metadadoTexto(evento.metadados, 'status'));
        solicitacao.atualizadoEm = evento.aceitoEm;
      });

    return Array.from(solicitacoes.values()).sort((a, b) => this.timestampData(b.atualizadoEm) - this.timestampData(a.atualizadoEm));
  }

  private ehEventoSolicitacaoLgpd(tipo: string): boolean {
    return tipo.startsWith('solicitacao_lgpd_') || tipo === 'tratativa_lgpd' || tipo === 'resposta_lgpd_preparada';
  }

  private metadadoTexto(metadados: Record<string, unknown> | undefined, chave: string): string | undefined {
    const valor = metadados?.[chave];
    return typeof valor === 'string' && valor.trim() ? valor.trim() : undefined;
  }

  private normalizarStatusLgpd(status?: string): StatusSolicitacaoLgpdPortal {
    if (status === 'em_tratamento' || status === 'concluida' || status === 'indeferida') return status;
    return 'recebida';
  }

  private timestampData(valor?: Date): number {
    if (!valor) return 0;
    return valor instanceof Date ? valor.getTime() : new Date(valor).getTime();
  }

  private gerarHashIntegridade(valor: unknown): string {
    return createHash('sha256').update(JSON.stringify(valor)).digest('hex');
  }

  private obterContatoPaciente(paciente: PacienteOrm): ContatoPacientePortal {
    const preferencias = this.preferenciasContatoPadrao();
    if (!paciente.contatoCriptografado) return { preferencias };

    const contato = this.criptografia.descriptografar(paciente.contatoCriptografado);
    try {
      const parseado = JSON.parse(contato) as {
        email?: unknown;
        whatsapp?: unknown;
        preferencias?: {
          email?: unknown;
          whatsapp?: unknown;
          canalPreferido?: unknown;
          horarioPermitido?: unknown;
        };
      };
      return {
        email: typeof parseado.email === 'string' ? this.normalizarEmail(parseado.email) : undefined,
        whatsapp: typeof parseado.whatsapp === 'string' ? this.normalizarWhatsapp(parseado.whatsapp) : undefined,
        preferencias: {
          email: typeof parseado.preferencias?.email === 'boolean' ? parseado.preferencias.email : true,
          whatsapp: typeof parseado.preferencias?.whatsapp === 'boolean' ? parseado.preferencias.whatsapp : true,
          canalPreferido: this.normalizarCanalPreferido(parseado.preferencias?.canalPreferido),
          horarioPermitido: this.normalizarHorarioPermitido(parseado.preferencias?.horarioPermitido)
        }
      };
    } catch {
      return contato.includes('@')
        ? { email: this.normalizarEmail(contato), preferencias }
        : { whatsapp: this.normalizarWhatsapp(contato), preferencias };
    }
  }

  private serializarContato(contato: ContatoPacientePortal): string {
    return JSON.stringify({
      email: contato.email,
      whatsapp: contato.whatsapp,
      preferencias: contato.preferencias
    });
  }

  private normalizarEmail(email?: string): string | undefined {
    const normalizado = email?.trim().toLowerCase();
    return normalizado || undefined;
  }

  private normalizarWhatsapp(whatsapp?: string): string | undefined {
    const normalizado = whatsapp?.replace(/\D/g, '');
    return normalizado || undefined;
  }

  private preferenciasContatoPadrao(): ContatoPacientePortal['preferencias'] {
    return {
      email: true,
      whatsapp: true,
      canalPreferido: CANAL_PREFERIDO_PADRAO,
      horarioPermitido: { ...HORARIO_PERMITIDO_PADRAO }
    };
  }

  private normalizarCanalPreferido(valor: unknown): CanalPreferidoComunicacao {
    return valor === 'email' || valor === 'whatsapp' || valor === 'qualquer' ? valor : CANAL_PREFERIDO_PADRAO;
  }

  private normalizarHorarioPermitido(valor: unknown): HorarioPermitidoComunicacao {
    if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return { ...HORARIO_PERMITIDO_PADRAO };
    const horario = valor as Record<string, unknown>;
    return {
      inicio: typeof horario.inicio === 'string' && this.horarioValido(horario.inicio) ? horario.inicio : HORARIO_PERMITIDO_PADRAO.inicio,
      fim: typeof horario.fim === 'string' && this.horarioValido(horario.fim) ? horario.fim : HORARIO_PERMITIDO_PADRAO.fim,
      timezone: this.normalizarTimezone(horario.timezone) ?? HORARIO_PERMITIDO_PADRAO.timezone
    };
  }

  private normalizarTimezone(valor: unknown): string | undefined {
    return typeof valor === 'string' && valor.trim() ? valor.trim().slice(0, 80) : undefined;
  }

  private horarioValido(valor: string): boolean {
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(valor);
  }

  private versaoLgpdAtual(): string {
    return process.env.OCTACLIN_LGPD_VERSAO ?? '2026-07';
  }

  private montarLinkFormulario(tenantId: string, envioId: string): string {
    const baseUrl = (process.env.OCTACLIN_WEB_URL ?? process.env.WEB_URL ?? 'http://localhost:3000').replace(/\/$/, '');
    const assinatura = createHmac('sha256', obterSegredoFormularioPublico())
      .update(`${tenantId}.${envioId}`)
      .digest('base64url');
    return `${baseUrl}/formularios/${tenantId}.${envioId}.${assinatura}`;
  }
}
