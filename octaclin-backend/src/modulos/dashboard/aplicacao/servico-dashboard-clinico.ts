import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Between, EntityManager, In, IsNull, LessThan, MoreThan, Not } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { PROFISSIONAL_SENTINELA_INEXISTENTE } from '../../../infraestrutura/seguranca/escopo-profissional';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { AgendaConsultaOrm } from '../../agenda/infraestrutura/agenda-consulta.orm';
import { lerReagendamentoAposFalta, prazoReagendamentoVencido } from '../../agenda/dominio/reagendamento-apos-falta';
import { AgendaSolicitacaoOrm } from '../../agenda/infraestrutura/agenda-solicitacao.orm';
import { MensagemNotificacaoOrm } from '../../comunicacoes/infraestrutura/mensagem-notificacao.orm';
import { AcompanhamentoTarefaOrm } from '../../pacientes/infraestrutura/acompanhamento-tarefa.orm';
import { CondutaTerapeuticaOrm } from '../../pacientes/infraestrutura/conduta-terapeutica.orm';
import { CondutaTerapeuticaVersaoOrm } from '../../pacientes/infraestrutura/conduta-terapeutica-versao.orm';
import { condutaEstaVencida, condutaEstaVencendo, resolverVersaoVigentePorConduta } from '../../pacientes/dominio/condutas-vencidas';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { consultarPrioridadesOperacionais, PrioridadeOperacional } from '../../pacientes/aplicacao/projecao-prioridade-acompanhamento';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { EnvioQuestionarioOrm } from '../../questionarios/infraestrutura/envio-questionario.orm';
import {
  AlertaDashboardClinicoDto,
  AtendimentoDashboardClinicoDto,
  ComunicacaoDashboardClinicoDto,
  ContextoDashboardClinicoDto,
  FaixaSemRetorno,
  FiltrosDashboardClinicoDto,
  FormularioPendenteDashboardClinicoDto,
  IndicadoresDashboardClinicoDto,
  PendenciaReagendamentoDashboardClinicoDto,
  OcultacaoAlertaDashboardClinicoDto,
  OrigemCancelamentoAtendimentoDashboard,
  PeriodoDashboardClinico,
  ResumoDashboardClinicoDto,
  SemRetornoDashboardClinicoDto,
  SolicitacaoPendenteDashboardClinicoDto,
  TarefaVencidaDashboardClinicoDto
} from './dtos-dashboard-clinico';
import { DashboardAlertaOcultoOrm } from '../infraestrutura/dashboard-alerta-oculto.orm';
import {
  dataIsoNoTimezoneClinico as calcularDataIsoNoTimezoneClinico,
  obterTimezoneClinico as calcularTimezoneClinico
} from '../../../infraestrutura/tempo/timezone-clinico';

const LIMITE_FILA = 50;
const STATUS_PACIENTE_INATIVO = new Set(['inativo', 'pausado', 'encerrado', 'fechado']);
const STATUS_COMUNICACAO_ALERTA = new Set(['pendente', 'falhou', 'recebido']);
const STATUS_CONSULTA_ATIVA = new Set(['agendada', 'reagendada']);
const UUID_VALIDO = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TIPOS_ALERTA_OCULTAVEIS = new Set([
  'tarefa_vencida',
  'conduta_vencida',
  'conduta_vencendo',
  'desmarcacao_paciente',
  'atendimento_proximo',
  'formulario_pendente',
  'solicitacao_pendente',
  'comunicacao_alerta'
]);

interface ContextoProfissionalResolvido {
  id: string;
  usuarioId: string;
  nome: string;
}

interface DadosAgregados {
  consultas: AgendaConsultaOrm[];
  faltasRecentes: AgendaConsultaOrm[];
  pacientes: PacienteOrm[];
  prioridades: Map<string, PrioridadeOperacional>;
  consultasConcluidas: AgendaConsultaOrm[];
  tarefas: AcompanhamentoTarefaOrm[];
  condutas: CondutaTerapeuticaOrm[];
  condutasVersoes: CondutaTerapeuticaVersaoOrm[];
  envios: EnvioQuestionarioOrm[];
  solicitacoes: AgendaSolicitacaoOrm[];
  mensagens: MensagemNotificacaoOrm[];
  ocultacoes: DashboardAlertaOcultoOrm[];
}

interface CondutaComValidadeResolvida {
  condutaId: string;
  versaoId: string;
  pacienteId: string;
  validadeFim: Date;
  vencida: boolean;
}

@Injectable()
export class ServicoDashboardClinico {
  constructor(
    private readonly executorTenant: ExecutorTenant,
    private readonly criptografia: CriptografiaDadosSensiveis
  ) {}

  async obterResumo(
    tenantId: string,
    filtros: FiltrosDashboardClinicoDto,
    usuario: UsuarioAutenticado
  ): Promise<ResumoDashboardClinicoDto> {
    this.garantirPapelPermitido(usuario);

    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const periodo = filtros.periodo ?? 'hoje';
      const intervalo = this.calcularIntervalo(periodo);
      const contexto = await this.resolverContextoProfissional(
        gerenciador,
        tenantId,
        filtros.profissionalId,
        usuario
      );

      if (!contexto) {
        return this.resumoVazio(periodo, intervalo.inicioEm, intervalo.fimEm, true);
      }

      const pacientes = await gerenciador.getRepository(PacienteOrm).find({
        where: {
          tenantId,
          profissionalResponsavelId: contexto.id,
          arquivadoEm: IsNull(),
          // CV-02b lote 3: ficha DELETED responde como inexistente.
          statusCicloVida: Not('DELETED')
        },
        order: { criadoEm: 'ASC' }
      });
      const pacientesAtivos = pacientes.filter(
        (paciente) =>
          paciente.tenantId === tenantId &&
          paciente.profissionalResponsavelId === contexto.id &&
          !paciente.arquivadoEm &&
          paciente.statusCicloVida !== 'DELETED' &&
          !STATUS_PACIENTE_INATIVO.has(paciente.statusAdesao)
      );
      const pacienteIds = pacientesAtivos.map((paciente) => paciente.id);

      const dados = await this.buscarDadosAgregados(
        gerenciador,
        tenantId,
        contexto,
        usuario.usuarioId,
        intervalo,
        pacientesAtivos,
        pacienteIds
      );

      return this.montarResumo(tenantId, periodo, intervalo, contexto, dados, usuario.usuarioId);
    }, 'REPEATABLE READ');
  }

  async ocultarAlerta(
    tenantId: string,
    alertaId: string,
    usuario: UsuarioAutenticado
  ): Promise<OcultacaoAlertaDashboardClinicoDto> {
    this.garantirPapelPermitido(usuario);
    const partes = this.validarAlertaId(alertaId);
    if (partes.tipo === 'sem_retorno_risco_alto') {
      throw new BadRequestException('Alertas de risco alto nao podem ser ocultados.');
    }

    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const contexto = await this.resolverContextoProfissional(
        gerenciador,
        tenantId,
        partes.profissionalId,
        usuario
      );
      if (!contexto || contexto.id !== partes.profissionalId) {
        throw new ForbiddenException('Alerta fora do escopo profissional.');
      }

      await this.garantirAlertaAtual(gerenciador, tenantId, contexto, partes);

      const repositorio = gerenciador.getRepository(DashboardAlertaOcultoOrm);
      const existente = await repositorio.findOne({
        where: { tenantId, usuarioId: usuario.usuarioId, alertaId }
      });
      const ocultoAteEm = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const registro =
        existente ??
        repositorio.create({
          tenantId,
          usuarioId: usuario.usuarioId,
          alertaId,
          ocultoAteEm
        });
      registro.ocultoAteEm = ocultoAteEm;
      await repositorio.save(registro);

      return { alertaId, ocultoAteEm };
    });
  }

  private async buscarDadosAgregados(
    gerenciador: EntityManager,
    tenantId: string,
    contexto: ContextoProfissionalResolvido,
    usuarioId: string,
    intervalo: { inicioEm: Date; fimEm: Date },
    pacientes: PacienteOrm[],
    pacienteIds: string[]
  ): Promise<DadosAgregados> {
    if (!pacienteIds.length) {
      const [consultas, solicitacoes, ocultacoes] = await Promise.all([
        gerenciador.getRepository(AgendaConsultaOrm).find({
          where: {
            tenantId,
            profissionalId: contexto.id,
            inicioEm: Between(intervalo.inicioEm, intervalo.fimEm)
          },
          order: { inicioEm: 'ASC' }
        }),
        gerenciador.getRepository(AgendaSolicitacaoOrm).find({
          where: {
            tenantId,
            profissionalId: contexto.id,
            status: 'pendente',
            expiraEm: MoreThan(new Date())
          },
          order: { inicioEm: 'ASC' }
        }),
        gerenciador.getRepository(DashboardAlertaOcultoOrm).find({
          where: { tenantId, usuarioId, ocultoAteEm: MoreThan(new Date()) }
        })
      ]);
      return {
        consultas,
        faltasRecentes: [],
        pacientes,
        prioridades: new Map(),
        consultasConcluidas: [],
        tarefas: [],
        condutas: [],
        condutasVersoes: [],
        envios: [],
        solicitacoes,
        mensagens: [],
        ocultacoes
      };
    }

    const [consultas, consultasConcluidas, faltasRecentes, tarefas, envios, solicitacoes, mensagens, ocultacoes] =
      await Promise.all([
        gerenciador.getRepository(AgendaConsultaOrm).find({
          where: {
            tenantId,
            profissionalId: contexto.id,
            inicioEm: Between(intervalo.inicioEm, intervalo.fimEm)
          },
          order: { inicioEm: 'ASC' }
        }),
        gerenciador.getRepository(AgendaConsultaOrm).find({
          where: {
            tenantId,
            pacienteId: In(pacienteIds),
            status: 'concluida'
          },
          order: { inicioEm: 'DESC' }
        }),
        gerenciador.getRepository(AgendaConsultaOrm).find({
          where: [
            {
              tenantId, profissionalId: contexto.id, pacienteId: In(pacienteIds), status: 'falta',
              inicioEm: MoreThan(new Date(Date.now() - 90 * 24 * 60 * 60 * 1000))
            },
            {
              tenantId, profissionalId: contexto.id, pacienteId: In(pacienteIds), status: 'falta',
              atualizadoEm: MoreThan(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000))
            }
          ],
          order: { inicioEm: 'DESC' }
        }),
        gerenciador.getRepository(AcompanhamentoTarefaOrm).find({
          where: {
            tenantId,
            profissionalId: contexto.usuarioId,
            pacienteId: In(pacienteIds),
            status: In(['pendente', 'em_andamento']),
            vencimentoEm: LessThan(new Date())
          },
          order: { vencimentoEm: 'ASC' }
        }),
        gerenciador.getRepository(EnvioQuestionarioOrm).find({
          where: {
            tenantId,
            pacienteId: In(pacienteIds),
            status: 'respondido',
            revisadoEm: IsNull()
          },
          order: { respondidoEm: 'ASC' }
        }),
        gerenciador.getRepository(AgendaSolicitacaoOrm).find({
          where: {
            tenantId,
            profissionalId: contexto.id,
            status: 'pendente',
            expiraEm: MoreThan(new Date())
          },
          order: { inicioEm: 'ASC' }
        }),
        gerenciador.getRepository(MensagemNotificacaoOrm).find({
          where: {
            tenantId,
            pacienteId: In(pacienteIds),
            status: In(['pendente', 'falhou', 'recebido'])
          },
          order: { criadoEm: 'DESC' }
        }),
        gerenciador.getRepository(DashboardAlertaOcultoOrm).find({
          where: { tenantId, usuarioId, ocultoAteEm: MoreThan(new Date()) }
        })
      ]);

    const condutas = await gerenciador.getRepository(CondutaTerapeuticaOrm).find({
      where: { tenantId, pacienteId: In(pacienteIds), arquivadaEm: IsNull() }
    });
    const condutaIds = condutas.map((conduta) => conduta.id);
    const condutasVersoes = condutaIds.length
      ? await gerenciador.getRepository(CondutaTerapeuticaVersaoOrm).find({
          where: {
            tenantId,
            condutaTerapeuticaId: In(condutaIds),
            publicadaEm: Not(IsNull()),
            descartadaEm: IsNull()
          }
        })
      : [];

    const prioridades = await consultarPrioridadesOperacionais(gerenciador, tenantId, pacienteIds);
    return {
      consultas,
      faltasRecentes,
      pacientes,
      prioridades,
      consultasConcluidas,
      tarefas,
      condutas,
      condutasVersoes,
      envios,
      solicitacoes,
      mensagens,
      ocultacoes
    };
  }

  private montarResumo(
    tenantId: string,
    periodo: PeriodoDashboardClinico,
    intervalo: { inicioEm: Date; fimEm: Date },
    contexto: ContextoProfissionalResolvido,
    dados: DadosAgregados,
    usuarioId: string
  ): ResumoDashboardClinicoDto {
    const pacientes = dados.pacientes.filter(
      (paciente) =>
        paciente.tenantId === tenantId &&
        paciente.profissionalResponsavelId === contexto.id &&
        !paciente.arquivadoEm &&
        paciente.statusCicloVida !== 'DELETED' &&
        !STATUS_PACIENTE_INATIVO.has(paciente.statusAdesao)
    );
    const pacientesPorId = new Map(pacientes.map((paciente) => [paciente.id, paciente]));
    const consultas = dados.consultas
      .filter(
        (consulta) =>
          consulta.tenantId === tenantId &&
          consulta.profissionalId === contexto.id &&
          consulta.inicioEm >= intervalo.inicioEm &&
          consulta.inicioEm <= intervalo.fimEm
      )
      .sort((a, b) => a.inicioEm.getTime() - b.inicioEm.getTime());
    const consultasConcluidas = dados.consultasConcluidas.filter(
      (consulta) =>
        consulta.tenantId === tenantId &&
        consulta.status === 'concluida' &&
        pacientesPorId.has(consulta.pacienteId)
    );
    const ultimaConcluidaPorPaciente = new Map<string, Date>();
    for (const consulta of consultasConcluidas) {
      const atual = ultimaConcluidaPorPaciente.get(consulta.pacienteId);
      if (!atual || consulta.inicioEm > atual) {
        ultimaConcluidaPorPaciente.set(consulta.pacienteId, consulta.inicioEm);
      }
    }

    const faltasPorPaciente = new Map<string, number>();
    for (const falta of dados.faltasRecentes) {
      if (falta.status === 'falta' && falta.tenantId === tenantId && falta.profissionalId === contexto.id && pacientesPorId.has(falta.pacienteId) && falta.inicioEm.getTime() > Date.now() - 90 * 24 * 60 * 60 * 1000) {
        faltasPorPaciente.set(falta.pacienteId, (faltasPorPaciente.get(falta.pacienteId) ?? 0) + 1);
      }
    }
    const semRetorno = this.montarSemRetorno(pacientes, ultimaConcluidaPorPaciente, contexto.id, faltasPorPaciente, dados.prioridades);
    const pendenciasReagendamento = dados.faltasRecentes
      .filter((falta) => falta.status === 'falta' && falta.tenantId === tenantId && falta.profissionalId === contexto.id && pacientesPorId.has(falta.pacienteId))
      .map((falta) => ({ falta, decisao: lerReagendamentoAposFalta(falta.payload) }))
      .filter((item): item is { falta: AgendaConsultaOrm; decisao: NonNullable<typeof item.decisao> } => Boolean(item.decisao))
      .map((item): PendenciaReagendamentoDashboardClinicoDto => ({
        consultaId: item.falta.id,
        pacienteId: item.falta.pacienteId,
        profissionalId: contexto.id,
        pacienteNome: this.nomePaciente(pacientesPorId, item.falta.pacienteId),
        faltaEm: item.falta.inicioEm,
        faltasRecentes: faltasPorPaciente.get(item.falta.pacienteId) ?? 0,
        estado: prazoReagendamentoVencido(item.falta.fimEm, new Date()) && (item.decisao.estado === 'pendente' || item.decisao.estado === 'aprovado')
          ? 'expirado' : item.decisao.estado,
        motivo: item.decisao.motivo
      }))
      .sort((a, b) => {
        const prioridade = (estado: string) => estado === 'pendente' ? 0 : estado === 'aprovado' ? 1 : 2;
        const diferenca = prioridade(a.estado) - prioridade(b.estado);
        return diferenca || (prioridade(a.estado) < 2
          ? a.faltaEm.getTime() - b.faltaEm.getTime()
          : b.faltaEm.getTime() - a.faltaEm.getTime());
      });
    const atendimentosCompletos = consultas
      .filter((consulta) => pacientesPorId.has(consulta.pacienteId))
      .map((consulta) =>
        this.mapearAtendimento(consulta, pacientesPorId.get(consulta.pacienteId)!, contexto.id)
      );
    const tarefasVencidas = this.montarTarefas(dados.tarefas, pacientesPorId, contexto);
    const formulariosPendentes = this.montarFormularios(dados.envios, pacientesPorId, contexto.id);
    const solicitacoesPendentes = this.montarSolicitacoes(
      dados.solicitacoes,
      contexto.id,
      tenantId
    );
    const comunicacoes = this.montarComunicacoes(dados.mensagens, pacientesPorId, contexto.id);
    const ocultas = new Set(
      dados.ocultacoes
        .filter(
          (ocultacao) =>
            ocultacao.usuarioId === usuarioId &&
            ocultacao.ocultoAteEm.getTime() > Date.now() &&
            ocultacao.tenantId === tenantId
        )
        .map((ocultacao) => ocultacao.alertaId)
    );
    const condutasComValidade = this.montarCondutasComValidade(dados.condutas, dados.condutasVersoes, pacientesPorId, tenantId, contexto.id);
    const alertas = this.montarAlertas(
      contexto.id,
      semRetorno,
      tarefasVencidas,
      atendimentosCompletos,
      formulariosPendentes,
      solicitacoesPendentes,
      comunicacoes,
      condutasComValidade
    ).filter((alerta) => !alerta.ocultavel || !ocultas.has(alerta.id));

    return {
      contexto: {
        periodo,
        inicioEm: intervalo.inicioEm,
        fimEm: intervalo.fimEm,
        profissionalId: contexto.id,
        profissionalNome: contexto.nome
      },
      indicadores: this.montarIndicadores(
        consultas,
        semRetorno,
        tarefasVencidas,
        formulariosPendentes,
        solicitacoesPendentes,
        comunicacoes
      ),
      atendimentos: atendimentosCompletos.slice(0, LIMITE_FILA),
      semRetorno: semRetorno.slice(0, LIMITE_FILA),
      pendenciasReagendamento: pendenciasReagendamento.slice(0, LIMITE_FILA),
      tarefasVencidas: tarefasVencidas.slice(0, LIMITE_FILA),
      formulariosPendentes: formulariosPendentes.slice(0, LIMITE_FILA),
      solicitacoesPendentes: solicitacoesPendentes.slice(0, LIMITE_FILA),
      comunicacoes: comunicacoes.slice(0, LIMITE_FILA),
      alertas: alertas.slice(0, LIMITE_FILA),
      selecaoObrigatoria: false
    };
  }

  private montarSemRetorno(
    pacientes: PacienteOrm[],
    ultimaConcluidaPorPaciente: Map<string, Date>,
    profissionalId: string,
    faltasPorPaciente: Map<string, number>,
    prioridades: Map<string, PrioridadeOperacional>
  ): SemRetornoDashboardClinicoDto[] {
    return pacientes
      .map((paciente) => {
        const ultimaConsultaConcluidaEm = ultimaConcluidaPorPaciente.get(paciente.id);
        const referencia = ultimaConsultaConcluidaEm ?? paciente.criadoEm;
        const diasSemRetorno = Math.floor((Date.now() - referencia.getTime()) / (24 * 60 * 60 * 1000));
        const prioridadeAcompanhamento = prioridades.get(paciente.id) ?? null;
        return {
          pacienteId: paciente.id,
          profissionalId,
          pacienteNome: this.criptografia.descriptografar(paciente.nomeCriptografado),
          prioridadeAcompanhamento,
          faltasRecentes: faltasPorPaciente.get(paciente.id) ?? 0,
          diasSemRetorno,
          faixa: this.calcularFaixaSemRetorno(diasSemRetorno),
          ultimaConsultaConcluidaEm
        };
      })
      .filter((item) => item.diasSemRetorno >= 30)
      .sort((a, b) => {
        const prioridade = this.pesoPrioridade(b.prioridadeAcompanhamento?.faixa) - this.pesoPrioridade(a.prioridadeAcompanhamento?.faixa);
        return prioridade || b.faltasRecentes - a.faltasRecentes || b.diasSemRetorno - a.diasSemRetorno;
      });
  }

  private montarTarefas(
    tarefas: AcompanhamentoTarefaOrm[],
    pacientes: Map<string, PacienteOrm>,
    contexto: ContextoProfissionalResolvido
  ): TarefaVencidaDashboardClinicoDto[] {
    return tarefas
      .filter(
        (tarefa) =>
          pacientes.has(tarefa.pacienteId) &&
          tarefa.profissionalId === contexto.usuarioId &&
          (tarefa.status === 'pendente' || tarefa.status === 'em_andamento') &&
          !!tarefa.vencimentoEm &&
          tarefa.vencimentoEm.getTime() < Date.now()
      )
      .map((tarefa) => ({
        id: tarefa.id,
        pacienteId: tarefa.pacienteId,
        profissionalId: contexto.id,
        pacienteNome: this.nomePaciente(pacientes, tarefa.pacienteId),
        titulo: this.lerTituloTarefa(tarefa),
        prioridade: tarefa.prioridade,
        vencimentoEm: tarefa.vencimentoEm!
      }))
      .sort((a, b) => a.vencimentoEm.getTime() - b.vencimentoEm.getTime());
  }

  private montarCondutasComValidade(
    condutas: CondutaTerapeuticaOrm[],
    versoes: CondutaTerapeuticaVersaoOrm[],
    pacientes: Map<string, PacienteOrm>,
    tenantId: string,
    profissionalId: string
  ): CondutaComValidadeResolvida[] {
    const hojeIso = this.dataIsoNoTimezoneClinico();
    const condutasEscopo = new Map(
      condutas
        .filter(
          (conduta) =>
            conduta.tenantId === tenantId &&
            conduta.profissionalId === profissionalId &&
            !conduta.arquivadaEm &&
            pacientes.has(conduta.pacienteId)
        )
        .map((conduta) => [conduta.id, conduta.pacienteId])
    );

    const versoesNoEscopo = versoes.filter(
      (versao) => versao.tenantId === tenantId && condutasEscopo.has(versao.condutaTerapeuticaId)
    );
    const vigentePorConduta = resolverVersaoVigentePorConduta(versoesNoEscopo);
    const comValidade: CondutaComValidadeResolvida[] = [];
    for (const [condutaId, versao] of vigentePorConduta) {
      const vencida = condutaEstaVencida(versao, hojeIso);
      if (!vencida && !condutaEstaVencendo(versao, hojeIso)) continue;
      comValidade.push({
        condutaId,
        versaoId: versao.id,
        pacienteId: condutasEscopo.get(condutaId)!,
        validadeFim: new Date(`${versao.validadeFim}T00:00:00.000Z`),
        vencida
      });
    }
    return comValidade;
  }

  private dataIsoNoTimezoneClinico(): string {
    return calcularDataIsoNoTimezoneClinico(this.obterTimezoneClinico());
  }

  private montarFormularios(
    envios: EnvioQuestionarioOrm[],
    pacientes: Map<string, PacienteOrm>,
    profissionalId: string
  ): FormularioPendenteDashboardClinicoDto[] {
    return envios
      .filter(
        (envio) =>
          pacientes.has(envio.pacienteId) &&
          envio.status === 'respondido' &&
          !envio.revisadoEm
      )
      .map((envio) => ({
        id: envio.id,
        pacienteId: envio.pacienteId,
        profissionalId,
        pacienteNome: this.nomePaciente(pacientes, envio.pacienteId),
        questionarioId: envio.questionarioId,
        respondidoEm: envio.respondidoEm
      }))
      .sort((a, b) => (a.respondidoEm?.getTime() ?? 0) - (b.respondidoEm?.getTime() ?? 0));
  }

  private montarSolicitacoes(
    solicitacoes: AgendaSolicitacaoOrm[],
    profissionalId: string,
    tenantId: string
  ): SolicitacaoPendenteDashboardClinicoDto[] {
    return solicitacoes
      .filter(
        (solicitacao) =>
          solicitacao.profissionalId === profissionalId &&
          solicitacao.tenantId === tenantId &&
          solicitacao.status === 'pendente' &&
          solicitacao.expiraEm.getTime() > Date.now()
      )
      .map((solicitacao) => ({
        id: solicitacao.id,
        profissionalId,
        solicitanteNome: this.criptografia.descriptografar(solicitacao.nomeCriptografado),
        inicioEm: solicitacao.inicioEm,
        fimEm: solicitacao.fimEm,
        expiraEm: solicitacao.expiraEm
      }))
      .sort((a, b) => a.inicioEm.getTime() - b.inicioEm.getTime());
  }

  private montarComunicacoes(
    mensagens: MensagemNotificacaoOrm[],
    pacientes: Map<string, PacienteOrm>,
    profissionalId: string
  ): ComunicacaoDashboardClinicoDto[] {
    return mensagens
      .filter(
        (mensagem) =>
          !!mensagem.pacienteId &&
          pacientes.has(mensagem.pacienteId) &&
          STATUS_COMUNICACAO_ALERTA.has(mensagem.status)
      )
      .map((mensagem) => ({
        id: mensagem.id,
        pacienteId: mensagem.pacienteId!,
        profissionalId,
        pacienteNome: this.nomePaciente(pacientes, mensagem.pacienteId!),
        status: mensagem.status as ComunicacaoDashboardClinicoDto['status'],
        criadoEm: mensagem.criadoEm
      }))
      .sort((a, b) => b.criadoEm.getTime() - a.criadoEm.getTime());
  }

  private montarAlertas(
    profissionalId: string,
    semRetorno: SemRetornoDashboardClinicoDto[],
    tarefas: TarefaVencidaDashboardClinicoDto[],
    atendimentos: AtendimentoDashboardClinicoDto[],
    formularios: FormularioPendenteDashboardClinicoDto[],
    solicitacoes: SolicitacaoPendenteDashboardClinicoDto[],
    comunicacoes: ComunicacaoDashboardClinicoDto[],
    condutasComValidade: CondutaComValidadeResolvida[]
  ): AlertaDashboardClinicoDto[] {
    const alertas: AlertaDashboardClinicoDto[] = [];

    for (const item of semRetorno.filter((paciente) => paciente.prioridadeAcompanhamento?.faixa === 'alta')) {
      alertas.push({
        id: `sem_retorno_risco_alto:${profissionalId}:${item.pacienteId}`,
        tipo: 'sem_retorno_risco_alto',
        prioridade: 1,
        recursoId: item.pacienteId,
        pacienteId: item.pacienteId,
        ocorridoEm: item.ultimaConsultaConcluidaEm ?? new Date(0),
        ocultavel: false
      });
    }
    for (const item of tarefas) {
      alertas.push({
        id: `tarefa_vencida:${profissionalId}:${item.id}`,
        tipo: 'tarefa_vencida',
        prioridade: 2,
        recursoId: item.id,
        pacienteId: item.pacienteId,
        ocorridoEm: item.vencimentoEm,
        ocultavel: true
      });
    }
    for (const item of condutasComValidade) {
      alertas.push({
        id: item.vencida
          ? `conduta_vencida:${profissionalId}:${item.condutaId}`
          : `conduta_vencendo:${profissionalId}:${item.versaoId}`,
        tipo: item.vencida ? 'conduta_vencida' : 'conduta_vencendo',
        prioridade: item.vencida ? 2 : 3,
        recursoId: item.condutaId,
        pacienteId: item.pacienteId,
        ocorridoEm: item.validadeFim,
        ocultavel: true
      });
    }
    for (const item of atendimentos.filter(
      (consulta) => consulta.status === 'cancelada' && consulta.origemCancelamento === 'paciente'
    )) {
      alertas.push({
        id: `desmarcacao_paciente:${profissionalId}:${item.id}`,
        tipo: 'desmarcacao_paciente',
        prioridade: 2,
        recursoId: item.id,
        pacienteId: item.pacienteId,
        ocorridoEm: item.canceladaEm ?? item.inicioEm,
        ocultavel: true
      });
    }
    for (const item of atendimentos.filter(
      (consulta) =>
        STATUS_CONSULTA_ATIVA.has(consulta.status) && consulta.inicioEm.getTime() >= Date.now()
    )) {
      alertas.push({
        id: `atendimento_proximo:${profissionalId}:${item.id}`,
        tipo: 'atendimento_proximo',
        prioridade: 3,
        recursoId: item.id,
        pacienteId: item.pacienteId,
        ocorridoEm: item.inicioEm,
        ocultavel: true
      });
    }
    for (const item of formularios) {
      alertas.push({
        id: `formulario_pendente:${profissionalId}:${item.id}`,
        tipo: 'formulario_pendente',
        prioridade: 4,
        recursoId: item.id,
        pacienteId: item.pacienteId,
        ocorridoEm: item.respondidoEm ?? new Date(0),
        ocultavel: true
      });
    }
    for (const item of solicitacoes) {
      alertas.push({
        id: `solicitacao_pendente:${profissionalId}:${item.id}`,
        tipo: 'solicitacao_pendente',
        prioridade: 5,
        recursoId: item.id,
        ocorridoEm: item.inicioEm,
        ocultavel: true
      });
    }
    for (const item of comunicacoes) {
      alertas.push({
        id: `comunicacao_alerta:${profissionalId}:${item.id}`,
        tipo: 'comunicacao_alerta',
        prioridade: 6,
        recursoId: item.id,
        pacienteId: item.pacienteId,
        ocorridoEm: item.criadoEm,
        ocultavel: true
      });
    }

    return alertas.sort(
      (a, b) => a.prioridade - b.prioridade || a.ocorridoEm.getTime() - b.ocorridoEm.getTime()
    );
  }

  private montarIndicadores(
    consultas: AgendaConsultaOrm[],
    semRetorno: SemRetornoDashboardClinicoDto[],
    tarefas: TarefaVencidaDashboardClinicoDto[],
    formularios: FormularioPendenteDashboardClinicoDto[],
    solicitacoes: SolicitacaoPendenteDashboardClinicoDto[],
    comunicacoes: ComunicacaoDashboardClinicoDto[]
  ): IndicadoresDashboardClinicoDto {
    const hoje = this.calcularIntervalo('hoje');
    return {
      consultasHoje: consultas.filter(
        (consulta) => consulta.inicioEm >= hoje.inicioEm && consulta.inicioEm <= hoje.fimEm
      ).length,
      proximas: consultas.filter(
        (consulta) => STATUS_CONSULTA_ATIVA.has(consulta.status) && consulta.inicioEm.getTime() >= Date.now()
      ).length,
      concluidas: consultas.filter((consulta) => consulta.status === 'concluida').length,
      reagendadas: consultas.filter((consulta) => consulta.status === 'reagendada').length,
      canceladas: consultas.filter((consulta) => consulta.status === 'cancelada').length,
      faltas: consultas.filter((consulta) => consulta.status === 'falta').length,
      semRetorno30: semRetorno.filter((paciente) => paciente.faixa === '30').length,
      semRetorno60: semRetorno.filter((paciente) => paciente.faixa === '60').length,
      semRetorno90Mais: semRetorno.filter((paciente) => paciente.faixa === '90+').length,
      formulariosPendentes: formularios.length,
      tarefasVencidas: tarefas.length,
      solicitacoesPendentes: solicitacoes.length,
      comunicacoesEmAlerta: comunicacoes.length,
      pacientesRiscoAlto: semRetorno.filter((paciente) => paciente.prioridadeAcompanhamento?.faixa === 'alta').length
    };
  }

  private mapearAtendimento(
    consulta: AgendaConsultaOrm,
    paciente: PacienteOrm,
    profissionalId: string
  ): AtendimentoDashboardClinicoDto {
    const ultimoEvento = consulta.status === 'cancelada' ? this.ultimoEventoHistorico(consulta) : undefined;
    return {
      id: consulta.id,
      pacienteId: consulta.pacienteId,
      profissionalId,
      pacienteNome: this.criptografia.descriptografar(paciente.nomeCriptografado),
      inicioEm: consulta.inicioEm,
      fimEm: consulta.fimEm,
      status: consulta.status,
      origemCancelamento: this.origemCancelamentoValida(ultimoEvento?.origem),
      canceladaEm: this.dataValidaOuIndefinida(ultimoEvento?.canceladaEm)
    };
  }

  private ultimoEventoHistorico(consulta: AgendaConsultaOrm): { origem?: unknown; canceladaEm?: unknown } | undefined {
    const payload = consulta.payload as { historico?: unknown } | undefined;
    const historico = Array.isArray(payload?.historico) ? (payload!.historico as unknown[]) : [];
    const ultimo = historico[historico.length - 1];
    return ultimo && typeof ultimo === 'object' ? (ultimo as Record<string, unknown>) : undefined;
  }

  private origemCancelamentoValida(valor: unknown): OrigemCancelamentoAtendimentoDashboard | undefined {
    return valor === 'profissional' || valor === 'paciente' || valor === 'google' ? valor : undefined;
  }

  private dataValidaOuIndefinida(valor: unknown): Date | undefined {
    if (typeof valor !== 'string') return undefined;
    const data = new Date(valor);
    return Number.isNaN(data.getTime()) ? undefined : data;
  }

  private async resolverContextoProfissional(
    gerenciador: EntityManager,
    tenantId: string,
    profissionalIdSolicitado: string | undefined,
    usuario: UsuarioAutenticado
  ): Promise<ContextoProfissionalResolvido | undefined> {
    const repositorio = gerenciador.getRepository(ProfissionalOrm);
    if (usuario.papel === 'Professional') {
      const profissional = await repositorio.findOne({
        where: { tenantId, usuarioId: usuario.usuarioId }
      });
      if (!profissional) {
        return {
          id: PROFISSIONAL_SENTINELA_INEXISTENTE,
          usuarioId: usuario.usuarioId,
          nome: ''
        };
      }
      return this.mapearContextoProfissional(profissional, tenantId);
    }

    if (!profissionalIdSolicitado) return undefined;
    const profissional = await repositorio.findOne({
      where: { id: profissionalIdSolicitado, tenantId }
    });
    if (!profissional) {
      throw new NotFoundException('Profissional nao encontrado.');
    }
    return this.mapearContextoProfissional(profissional, tenantId);
  }

  private mapearContextoProfissional(
    profissional: ProfissionalOrm,
    tenantId: string
  ): ContextoProfissionalResolvido {
    if (profissional.tenantId !== tenantId || profissional.arquivadoEm) {
      throw new NotFoundException('Profissional nao encontrado.');
    }
    return {
      id: profissional.id,
      usuarioId: profissional.usuarioId,
      nome: this.criptografia.descriptografar(profissional.nomeCriptografado)
    };
  }

  private resumoVazio(
    periodo: PeriodoDashboardClinico,
    inicioEm: Date,
    fimEm: Date,
    selecaoObrigatoria: boolean
  ): ResumoDashboardClinicoDto {
    return {
      contexto: { periodo, inicioEm, fimEm },
      indicadores: {
        consultasHoje: 0,
        proximas: 0,
        concluidas: 0,
        reagendadas: 0,
        canceladas: 0,
        faltas: 0,
        semRetorno30: 0,
        semRetorno60: 0,
        semRetorno90Mais: 0,
        formulariosPendentes: 0,
        tarefasVencidas: 0,
        solicitacoesPendentes: 0,
        comunicacoesEmAlerta: 0,
        pacientesRiscoAlto: 0
      },
      atendimentos: [],
      semRetorno: [],
      pendenciasReagendamento: [],
      tarefasVencidas: [],
      formulariosPendentes: [],
      solicitacoesPendentes: [],
      comunicacoes: [],
      alertas: [],
      selecaoObrigatoria
    };
  }

  private calcularIntervalo(periodo: PeriodoDashboardClinico): { inicioEm: Date; fimEm: Date } {
    const timezone = this.obterTimezoneClinico();
    const agora = new Date();
    const dataLocal = this.extrairPartesData(agora, timezone);
    const dias = periodo === 'hoje' ? 1 : periodo === 'sete_dias' ? 7 : 30;
    const inicioEm = this.converterInicioLocalParaUtc(
      dataLocal.ano,
      dataLocal.mes,
      dataLocal.dia,
      timezone
    );
    const dataFinal = new Date(Date.UTC(dataLocal.ano, dataLocal.mes - 1, dataLocal.dia + dias));
    const fimExclusivo = this.converterInicioLocalParaUtc(
      dataFinal.getUTCFullYear(),
      dataFinal.getUTCMonth() + 1,
      dataFinal.getUTCDate(),
      timezone
    );
    const fimEm = new Date(fimExclusivo.getTime() - 1);
    return { inicioEm, fimEm };
  }

  private obterTimezoneClinico(): string {
    return calcularTimezoneClinico();
  }

  private extrairPartesData(
    data: Date,
    timezone: string
  ): { ano: number; mes: number; dia: number } {
    const partes = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(data);
    const valor = (tipo: Intl.DateTimeFormatPartTypes) =>
      Number(partes.find((parte) => parte.type === tipo)?.value);
    return { ano: valor('year'), mes: valor('month'), dia: valor('day') };
  }

  private converterInicioLocalParaUtc(
    ano: number,
    mes: number,
    dia: number,
    timezone: string
  ): Date {
    const alvoUtc = Date.UTC(ano, mes - 1, dia);
    let instante = alvoUtc;

    for (let tentativa = 0; tentativa < 3; tentativa += 1) {
      const deslocamento = this.calcularDeslocamentoTimezone(new Date(instante), timezone);
      const ajustado = alvoUtc - deslocamento;
      if (ajustado === instante) break;
      instante = ajustado;
    }

    return new Date(instante);
  }

  private calcularDeslocamentoTimezone(data: Date, timezone: string): number {
    const partes = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(data);
    const valor = (tipo: Intl.DateTimeFormatPartTypes) =>
      Number(partes.find((parte) => parte.type === tipo)?.value);
    const representacaoUtc = Date.UTC(
      valor('year'),
      valor('month') - 1,
      valor('day'),
      valor('hour'),
      valor('minute'),
      valor('second')
    );
    const instanteSemMilissegundos = Math.floor(data.getTime() / 1000) * 1000;
    return representacaoUtc - instanteSemMilissegundos;
  }

  private async garantirAlertaAtual(
    gerenciador: EntityManager,
    tenantId: string,
    contexto: ContextoProfissionalResolvido,
    partes: { tipo: string; profissionalId: string; recursoId: string }
  ): Promise<void> {
    const agora = Date.now();
    let pacienteId: string | undefined;
    let alertaAtual = false;

    if (partes.tipo === 'tarefa_vencida') {
      const tarefa = await gerenciador.getRepository(AcompanhamentoTarefaOrm).findOne({
        where: {
          id: partes.recursoId,
          tenantId,
          profissionalId: contexto.usuarioId
        }
      });
      pacienteId = tarefa?.pacienteId;
      alertaAtual =
        !!tarefa &&
        (tarefa.status === 'pendente' || tarefa.status === 'em_andamento') &&
        !!tarefa.vencimentoEm &&
        tarefa.vencimentoEm.getTime() < agora;
    } else if (partes.tipo === 'conduta_vencida' || partes.tipo === 'conduta_vencendo') {
      const versaoDoAlerta = partes.tipo === 'conduta_vencendo'
        ? await gerenciador.getRepository(CondutaTerapeuticaVersaoOrm).findOne({
            where: { id: partes.recursoId, tenantId }
          })
        : null;
      const conduta = await gerenciador.getRepository(CondutaTerapeuticaOrm).findOne({
        where: {
          id: versaoDoAlerta?.condutaTerapeuticaId ?? partes.recursoId,
          tenantId,
          profissionalId: contexto.id
        }
      });
      pacienteId = conduta?.pacienteId;
      if (conduta && !conduta.arquivadaEm) {
        const versoesPublicadas = await gerenciador
          .getRepository(CondutaTerapeuticaVersaoOrm)
          .find({
            where: {
              tenantId,
              condutaTerapeuticaId: conduta.id,
              publicadaEm: Not(IsNull()),
              descartadaEm: IsNull()
            }
          });
        const versaoAtual = resolverVersaoVigentePorConduta(
          versoesPublicadas.filter((versao) => versao.tenantId === tenantId && versao.condutaTerapeuticaId === conduta.id)
        ).get(conduta.id);
        const hojeIso = this.dataIsoNoTimezoneClinico();
        alertaAtual = partes.tipo === 'conduta_vencida'
          ? !!versaoAtual && condutaEstaVencida(versaoAtual, hojeIso)
          : !!versaoDoAlerta && versaoAtual?.id === versaoDoAlerta.id && condutaEstaVencendo(versaoAtual, hojeIso);
      }
    } else if (partes.tipo === 'desmarcacao_paciente') {
      const consulta = await gerenciador.getRepository(AgendaConsultaOrm).findOne({
        where: {
          id: partes.recursoId,
          tenantId,
          profissionalId: contexto.id
        }
      });
      pacienteId = consulta?.pacienteId;
      alertaAtual =
        !!consulta &&
        consulta.status === 'cancelada' &&
        this.origemCancelamentoValida(this.ultimoEventoHistorico(consulta)?.origem) === 'paciente';
    } else if (partes.tipo === 'atendimento_proximo') {
      const consulta = await gerenciador.getRepository(AgendaConsultaOrm).findOne({
        where: {
          id: partes.recursoId,
          tenantId,
          profissionalId: contexto.id
        }
      });
      pacienteId = consulta?.pacienteId;
      alertaAtual =
        !!consulta &&
        STATUS_CONSULTA_ATIVA.has(consulta.status) &&
        consulta.inicioEm.getTime() >= agora &&
        consulta.inicioEm <= this.calcularIntervalo('trinta_dias').fimEm;
    } else if (partes.tipo === 'formulario_pendente') {
      const envio = await gerenciador.getRepository(EnvioQuestionarioOrm).findOne({
        where: { id: partes.recursoId, tenantId }
      });
      pacienteId = envio?.pacienteId;
      alertaAtual = !!envio && envio.status === 'respondido' && !envio.revisadoEm;
    } else if (partes.tipo === 'solicitacao_pendente') {
      const solicitacao = await gerenciador.getRepository(AgendaSolicitacaoOrm).findOne({
        where: {
          id: partes.recursoId,
          tenantId,
          profissionalId: contexto.id
        }
      });
      alertaAtual =
        !!solicitacao &&
        solicitacao.status === 'pendente' &&
        solicitacao.expiraEm.getTime() > agora;
    } else if (partes.tipo === 'comunicacao_alerta') {
      const mensagem = await gerenciador.getRepository(MensagemNotificacaoOrm).findOne({
        where: { id: partes.recursoId, tenantId }
      });
      pacienteId = mensagem?.pacienteId;
      alertaAtual =
        !!mensagem && !!mensagem.pacienteId && STATUS_COMUNICACAO_ALERTA.has(mensagem.status);
    }

    if (pacienteId) {
      alertaAtual =
        alertaAtual &&
        (await this.pacientePertenceAoContexto(
          gerenciador,
          tenantId,
          contexto.id,
          pacienteId
        ));
    }

    if (alertaAtual && pacienteId && partes.tipo === 'comunicacao_alerta') {
      // Uma associação de WhatsApp pode trocar o vínculo. Trave a mensagem depois da ficha, na mesma ordem.
      // Pule mensagens travadas para que envios em curso não prolonguem a trava da ficha.
      const mensagem = await gerenciador.getRepository(MensagemNotificacaoOrm).findOne({
        select: { id: true },
        where: { id: partes.recursoId, tenantId, pacienteId, status: In([...STATUS_COMUNICACAO_ALERTA]) },
        lock: { mode: 'pessimistic_read', onLocked: 'skip_locked' }
      });
      alertaAtual = !!mensagem;
    }

    if (!alertaAtual) {
      throw new BadRequestException('Alerta indisponivel para ocultacao.');
    }
  }

  private async pacientePertenceAoContexto(
    gerenciador: EntityManager,
    tenantId: string,
    profissionalId: string,
    pacienteId: string
  ): Promise<boolean> {
    const paciente = await gerenciador.getRepository(PacienteOrm).findOne({
      where: { id: pacienteId, tenantId, profissionalResponsavelId: profissionalId },
      // A ocultação precisa ser gravada antes que a ficha possa mudar de estado ou de carteira.
      lock: { mode: 'pessimistic_read' }
    });
    return (
      !!paciente &&
      !paciente.arquivadoEm &&
      paciente.statusCicloVida !== 'DELETED' &&
      !STATUS_PACIENTE_INATIVO.has(paciente.statusAdesao)
    );
  }

  private calcularFaixaSemRetorno(dias: number): FaixaSemRetorno {
    if (dias >= 90) return '90+';
    if (dias >= 60) return '60';
    return '30';
  }

  private pesoPrioridade(faixa?: PrioridadeOperacional['faixa']): number {
    return faixa === 'alta' ? 3 : faixa === 'media' ? 2 : faixa === 'baixa' ? 1 : 0;
  }

  private nomePaciente(pacientes: Map<string, PacienteOrm>, pacienteId: string): string {
    return this.criptografia.descriptografar(pacientes.get(pacienteId)!.nomeCriptografado);
  }

  /**
   * Registro novo so tem `tituloCriptografado`; registro anterior a Fase B da
   * criptografia residual (Fase 261) so tem `titulo` em claro. Ilegivel nao
   * derruba o painel, so troca o titulo por um aviso.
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

  private garantirPapelPermitido(usuario: UsuarioAutenticado): void {
    if (usuario.papel !== 'Professional' && usuario.papel !== 'SuperAdmin') {
      throw new ForbiddenException('Acesso restrito ao painel clinico.');
    }
  }

  private validarAlertaId(alertaId: string): {
    tipo: string;
    profissionalId: string;
    recursoId: string;
  } {
    if (!alertaId || alertaId.length > 240) {
      throw new BadRequestException('Alerta invalido.');
    }
    const [tipo, profissionalId, recursoId, ...excedente] = alertaId.split(':');
    if (
      excedente.length ||
      (!TIPOS_ALERTA_OCULTAVEIS.has(tipo) && tipo !== 'sem_retorno_risco_alto') ||
      !UUID_VALIDO.test(profissionalId ?? '') ||
      !UUID_VALIDO.test(recursoId ?? '')
    ) {
      throw new BadRequestException('Alerta invalido.');
    }
    return { tipo, profissionalId, recursoId };
  }
}
