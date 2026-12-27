import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { DataSource, EntityManager, In, IsNull, LessThan, LessThanOrEqual, Like, MoreThan, Not } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { resolverProfissionalIdDoUsuario } from '../../../infraestrutura/seguranca/escopo-profissional';
import { ServicoProtecaoAbuso } from '../../auth/aplicacao/servico-protecao-abuso';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { registrarNotificacao } from '../../notificacoes/aplicacao/registrar-notificacao';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { TenantConfiguracaoOrm } from '../../tenancy/infraestrutura/tenant-configuracao.orm';
import { TenantOrm } from '../../tenancy/infraestrutura/tenant.orm';
import { AgendaBloqueioExternoOrm } from '../infraestrutura/agenda-bloqueio-externo.orm';
import { AgendaBloqueioManualOrm } from '../infraestrutura/agenda-bloqueio-manual.orm';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import { AgendaLinkPublicoOrm } from '../infraestrutura/agenda-link-publico.orm';
import { AgendaSolicitacaoOrm, StatusAgendaSolicitacao } from '../infraestrutura/agenda-solicitacao.orm';
import { ExpedienteProfissionalOrm } from '../infraestrutura/expediente-profissional.orm';
import { TipoAtendimentoOrm } from '../infraestrutura/tipo-atendimento.orm';
import {
  AprovarSolicitacaoAgendamentoDto,
  CriarSolicitacaoAgendamentoPublicoDto,
  RecusarSolicitacaoAgendamentoDto,
  RotacionarLinkPublicoAgendaDto
} from './dtos';
import { exigirPacienteAgendavel } from './exigir-paciente-agendavel';
import { PREFIXO_REFERENCIA_PEDIDO, ServicoAgenda } from './servico-agenda';

const POLITICA_PUBLICA_CONSULTA = {
  maxTentativas: 30,
  janelaMs: 15 * 60 * 1000,
  bloqueioMs: 15 * 60 * 1000,
  mensagemBloqueio: 'Muitas tentativas de agendamento. Tente novamente em alguns minutos.'
} as const;

const POLITICA_PUBLICA_ENVIO = {
  maxTentativas: 10,
  janelaMs: 15 * 60 * 1000,
  bloqueioMs: 30 * 60 * 1000,
  mensagemBloqueio: 'Muitas tentativas de agendamento. Tente novamente em alguns minutos.'
} as const;

const JANELA_DISPONIBILIDADE_MS = 30 * 24 * 60 * 60 * 1000;
const DURACAO_PADRAO_LINK_MINUTOS = 50;
const TIMEZONE_PADRAO = 'America/Sao_Paulo';
const MENSAGEM_LINK_INDISPONIVEL = 'Link de agendamento indisponivel.';
const MENSAGEM_HORARIO_INDISPONIVEL = 'Horario indisponivel.';
const MENSAGEM_EM_PROCESSAMENTO = 'Solicitacao em processamento.';
const DURACAO_CLAIM_APROVACAO_MS = 5 * 60 * 1000;

interface LinkPublicoAtivo {
  tenantId: string;
  profissionalId: string;
  duracaoMinutos: number;
}

interface FaixaHorario {
  inicioEm: Date;
  fimEm: Date;
}

interface FaixaExpediente {
  diaSemana: number;
  horaInicio: string;
  horaFim: string;
}

interface ContatoSolicitacao {
  email?: string;
  whatsapp?: string;
}

interface ContextoAprovacaoSolicitacao {
  solicitacao: AgendaSolicitacaoOrm;
  observacao?: string;
  claimedAt: Date;
}

interface ReservaDoPedido { id: string; tenantId: string; status: 'processando'; decididaPorUsuarioId: string; decididaEm: Date }

/** O que a consulta de um pedido tem de repetir dele. */
const marcacaoDo = ({ profissionalId, inicioEm, fimEm }: AgendaSolicitacaoOrm) => ({ profissionalId, inicioEm, fimEm });

export interface ResumoAgendaPublica {
  profissionalNome: string;
  clinica: {
    nome: string;
    corPrimaria: string;
  };
  timezone: string;
  duracaoMinutos: number;
  horariosLivres: string[];
}

export interface ResultadoSolicitacaoPublica {
  status: 'pendente';
}

export interface LinkAgendaPublicaAutenticado {
  id: string;
  profissionalId: string;
  duracaoMinutos: number;
  tipoAtendimentoId?: string;
  ativo: boolean;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface LinkAgendaPublicaRotacionado extends LinkAgendaPublicaAutenticado {
  token: string;
}

export interface SolicitacaoAgendaAutenticada {
  id: string;
  profissionalId: string;
  inicioEm: Date;
  fimEm: Date;
  nome: string;
  contato: ContatoSolicitacao;
  observacao?: string;
  status: StatusAgendaSolicitacao;
  expiraEm: Date;
  decididaEm?: Date | null;
  decididaPorUsuarioId?: string | null;
  pacienteId?: string | null;
  consultaId?: string | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

function dataValida(valor: string): Date {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) throw new BadRequestException('Data de agendamento invalida.');
  return data;
}

function textoOpcional(valor?: string): string | undefined {
  const texto = valor?.trim();
  return texto ? texto : undefined;
}

function sobrepoe(janela: FaixaHorario, intervalo: FaixaHorario): boolean {
  return intervalo.inicioEm < janela.fimEm && intervalo.fimEm > janela.inicioEm;
}

/** Dia da semana (0 = domingo) e minutos desde meia-noite, no timezone informado. */
function diaEMinutosNoTimezone(data: Date, timezone: string): { diaSemana: number; minutos: number } {
  const mapaDias: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(data);
  const weekday = partes.find((parte) => parte.type === 'weekday')?.value ?? 'Sun';
  const hora = Number(partes.find((parte) => parte.type === 'hour')?.value ?? '0') % 24;
  const minuto = Number(partes.find((parte) => parte.type === 'minute')?.value ?? '0');
  return { diaSemana: mapaDias[weekday] ?? 0, minutos: hora * 60 + minuto };
}

/**
 * PB-18 (Fase 276): sem nenhuma faixa cadastrada, nao ha restricao (mesmo
 * comportamento de antes desta fase). Com faixas cadastradas, a janela
 * inteira (inicio e fim) precisa caber dentro de uma unica faixa do mesmo
 * dia da semana -- um expediente nunca atravessa a meia-noite.
 */
function dentroDoExpediente(janela: FaixaHorario, timezone: string, faixas: FaixaExpediente[]): boolean {
  if (!faixas.length) return true;

  const inicio = diaEMinutosNoTimezone(janela.inicioEm, timezone);
  const fim = diaEMinutosNoTimezone(janela.fimEm, timezone);
  if (inicio.diaSemana !== fim.diaSemana) return false;

  return faixas.some((faixa) => {
    if (faixa.diaSemana !== inicio.diaSemana) return false;
    const [horaInicio, minutoInicio] = faixa.horaInicio.split(':').map(Number);
    const [horaFim, minutoFim] = faixa.horaFim.split(':').map(Number);
    const inicioFaixaMin = horaInicio * 60 + minutoInicio;
    const fimFaixaMin = horaFim * 60 + minutoFim;
    return inicio.minutos >= inicioFaixaMin && fim.minutos <= fimFaixaMin;
  });
}

function timezoneValido(valor: string): boolean {
  try {
    new Intl.DateTimeFormat('pt-BR', { timeZone: valor }).format();
    return true;
  } catch {
    return false;
  }
}

function normalizarIdentidadeAgendaPublica(valor: Record<string, unknown>, nomeTenant?: string) {
  const marca = valor.marca && typeof valor.marca === 'object' ? (valor.marca as Record<string, unknown>) : {};
  const nomeConfigurado = typeof marca.nomeExibido === 'string' ? marca.nomeExibido.trim() : '';
  const corConfigurada = typeof marca.corPrimaria === 'string' ? marca.corPrimaria.trim() : '';
  const timezoneConfigurado = typeof valor.timezone === 'string' ? valor.timezone.trim() : '';

  return {
    clinica: {
      nome: nomeConfigurado || nomeTenant?.trim() || 'OctaClin',
      corPrimaria: /^#[0-9a-fA-F]{6}$/.test(corConfigurada) ? corConfigurada : '#197d8f'
    },
    timezone: timezoneConfigurado && timezoneValido(timezoneConfigurado) ? timezoneConfigurado : TIMEZONE_PADRAO
  };
}

export function solicitacaoPendenteExpirou(expiraEm: Date, agora = new Date()): boolean {
  return expiraEm.getTime() <= agora.getTime();
}

@Injectable()
export class ServicoAgendamentoPublico {
  constructor(
    private readonly executorTenant: ExecutorTenant,
    private readonly fonteDados: DataSource,
    private readonly criptografia: CriptografiaDadosSensiveis,
    private readonly protecaoAbuso: ServicoProtecaoAbuso,
    private readonly servicoAgenda: ServicoAgenda
  ) {}

  async obterAgendaPublica(token: string, ip: string): Promise<ResumoAgendaPublica> {
    const link = await this.resolverLinkAtivo(token, ip, 'consulta');
    return this.executorTenant.executar(link.tenantId, async (gerenciador) => {
      const [profissional, configuracao, tenant] = await Promise.all([
        gerenciador.getRepository(ProfissionalOrm).findOne({
          where: { id: link.profissionalId, tenantId: link.tenantId, arquivadoEm: IsNull() }
        }),
        gerenciador.getRepository(TenantConfiguracaoOrm).findOne({
          where: { tenantId: link.tenantId, chave: 'conta_cliente' }
        }),
        gerenciador.getRepository(TenantOrm).findOne({ where: { id: link.tenantId } })
      ]);
      if (!profissional) throw new NotFoundException(MENSAGEM_LINK_INDISPONIVEL);

      const identidade = normalizarIdentidadeAgendaPublica(configuracao?.valor ?? {}, tenant?.nome);
      const agora = new Date(Date.now());
      const fimJanela = new Date(agora.getTime() + JANELA_DISPONIBILIDADE_MS);
      const [ocupacoes, expediente] = await Promise.all([
        this.listarOcupacoes(gerenciador, link.tenantId, link.profissionalId, agora, fimJanela),
        this.listarExpediente(gerenciador, link.tenantId, link.profissionalId)
      ]);

      return {
        profissionalNome: this.criptografia.descriptografar(profissional.nomeCriptografado),
        clinica: identidade.clinica,
        timezone: identidade.timezone,
        duracaoMinutos: link.duracaoMinutos,
        horariosLivres: this.calcularHorariosLivres(
          agora,
          fimJanela,
          link.duracaoMinutos,
          ocupacoes,
          identidade.timezone,
          expediente
        )
      };
    });
  }

  async criarSolicitacaoPublica(
    token: string,
    dados: CriarSolicitacaoAgendamentoPublicoDto,
    ip: string
  ): Promise<ResultadoSolicitacaoPublica> {
    const link = await this.resolverLinkAtivo(token, ip, 'solicitacao');
    const inicioEm = dataValida(dados.inicioEm);
    const fimEm = new Date(inicioEm.getTime() + link.duracaoMinutos * 60 * 1000);
    const agora = new Date(Date.now());
    const fimJanela = new Date(agora.getTime() + JANELA_DISPONIBILIDADE_MS);

    if (inicioEm < agora || fimEm > fimJanela) {
      throw new BadRequestException(MENSAGEM_HORARIO_INDISPONIVEL);
    }

    return this.executorTenant.executar(link.tenantId, async (gerenciador) => {
      const [profissional, configuracao, tenant] = await Promise.all([
        gerenciador.getRepository(ProfissionalOrm).findOne({
          where: { id: link.profissionalId, tenantId: link.tenantId, arquivadoEm: IsNull() }
        }),
        gerenciador.getRepository(TenantConfiguracaoOrm).findOne({
          where: { tenantId: link.tenantId, chave: 'conta_cliente' }
        }),
        gerenciador.getRepository(TenantOrm).findOne({ where: { id: link.tenantId } })
      ]);
      if (!profissional) throw new NotFoundException(MENSAGEM_LINK_INDISPONIVEL);

      const identidade = normalizarIdentidadeAgendaPublica(configuracao?.valor ?? {}, tenant?.nome);
      const expediente = await this.listarExpediente(gerenciador, link.tenantId, link.profissionalId);
      await this.validarDisponibilidade(gerenciador, link.tenantId, link.profissionalId, { inicioEm, fimEm }, {
        timezone: identidade.timezone,
        expediente
      });

      const repositorio = gerenciador.getRepository(AgendaSolicitacaoOrm);
      const observacao = textoOpcional(dados.observacao);

      const solicitacao = await repositorio.save(
        repositorio.create({
          tenantId: link.tenantId,
          profissionalId: link.profissionalId,
          inicioEm,
          fimEm,
          nomeCriptografado: this.criptografia.criptografar(dados.nome.trim()),
          contatoCriptografado: this.criptografia.criptografar(this.serializarContato(dados)),
          observacaoCriptografada: observacao ? this.criptografia.criptografar(observacao) : undefined,
          status: 'pendente',
          expiraEm: inicioEm
        })
      );

      // Solicitacao publica so existe se alguem da clinica olhar; ate a Fase 210
      // ela dependia de o usuario abrir a tela certa por conta propria.
      await registrarNotificacao(gerenciador, link.tenantId, {
        tipo: 'solicitacao_agendamento',
        recursoTipo: 'agenda_solicitacao',
        recursoId: solicitacao.id,
        profissionalId: link.profissionalId
      });

      return { status: 'pendente' };
    });
  }

  async listarLinksPublicos(
    tenantId: string,
    usuario: UsuarioAutenticado,
    profissionalId?: string
  ): Promise<LinkAgendaPublicaAutenticado[]> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const profissionalIdEscopo = await this.resolverProfissionalIdEscopo(gerenciador, tenantId, usuario, profissionalId);
      const links = await gerenciador.getRepository(AgendaLinkPublicoOrm).find({
        where: {
          tenantId,
          ativo: true,
          ...(profissionalIdEscopo ? { profissionalId: profissionalIdEscopo } : {})
        }
      });
      return links
        .slice()
        .sort((a, b) => b.atualizadoEm.getTime() - a.atualizadoEm.getTime())
        .map((link) => this.mapearLinkAutenticado(link));
    });
  }

  async rotacionarLinkPublico(
    tenantId: string,
    usuario: UsuarioAutenticado,
    profissionalId?: string,
    dados?: RotacionarLinkPublicoAgendaDto
  ): Promise<LinkAgendaPublicaRotacionado> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const profissional = await this.resolverProfissionalAlvo(gerenciador, tenantId, usuario, profissionalId);
      const repositorio = gerenciador.getRepository(AgendaLinkPublicoOrm);
      const ativos = await repositorio.find({
        where: { tenantId, profissionalId: profissional.id, ativo: true }
      });

      for (const link of ativos) {
        link.ativo = false;
        await repositorio.save(link);
      }

      let duracaoMinutos = ativos[0]?.duracaoMinutos ?? DURACAO_PADRAO_LINK_MINUTOS;
      let tipoAtendimentoId: string | undefined;
      if (dados?.tipoAtendimentoId) {
        const tipo = await gerenciador
          .getRepository(TipoAtendimentoOrm)
          .findOne({ where: { id: dados.tipoAtendimentoId, tenantId, ativo: true } });
        if (!tipo) throw new NotFoundException('Tipo de atendimento nao encontrado.');
        duracaoMinutos = tipo.duracaoMinutos;
        tipoAtendimentoId = tipo.id;
      }

      const token = randomBytes(24).toString('hex');
      const tokenHash = createHash('sha256').update(token).digest('hex');
      const criado = await repositorio.save(
        repositorio.create({
          tenantId,
          profissionalId: profissional.id,
          tokenHash,
          ativo: true,
          duracaoMinutos,
          tipoAtendimentoId
        })
      );

      return {
        ...this.mapearLinkAutenticado(criado),
        token
      };
    });
  }

  async listarSolicitacoes(
    tenantId: string,
    usuario: UsuarioAutenticado,
    profissionalId?: string
  ): Promise<SolicitacaoAgendaAutenticada[]> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const profissionalIdEscopo = await this.resolverProfissionalIdEscopo(gerenciador, tenantId, usuario, profissionalId);
      const solicitacoes = await gerenciador.getRepository(AgendaSolicitacaoOrm).find({
        where: {
          tenantId,
          ...(profissionalIdEscopo ? { profissionalId: profissionalIdEscopo } : {})
        }
      });

      return solicitacoes
        .slice()
        .sort((a, b) => a.inicioEm.getTime() - b.inicioEm.getTime())
        .map((solicitacao) => this.mapearSolicitacaoAutenticada(solicitacao));
    });
  }

  async aprovarSolicitacao(
    tenantId: string,
    solicitacaoId: string,
    dados: AprovarSolicitacaoAgendamentoDto,
    usuario: UsuarioAutenticado
  ): Promise<SolicitacaoAgendaAutenticada> {
    const contexto = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const now = new Date(Date.now());
      // R4-758-04: a reserva só existe com a ficha provada (carteira, ativa, sem arquivar). É essa prova que permite,
      // mais adiante, apagar o pedido se a ficha for eliminada no meio. O banco não guarda a ficha durante a reserva.
      const profissionalId = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
      await exigirPacienteAgendavel(gerenciador, tenantId, dados.pacienteId, profissionalId);
      const solicitacao = await this.claimSolicitacaoParaAprovacao(gerenciador, tenantId, solicitacaoId, usuario, now);
      return {
        solicitacao,
        observacao: solicitacao.observacaoCriptografada
          ? this.criptografia.descriptografar(solicitacao.observacaoCriptografada)
          : undefined,
        claimedAt: now
      } satisfies ContextoAprovacaoSolicitacao;
    });

    let consultaCriadaId: string | undefined;
    let pedidoEncerrado = false;

    // A reserva é desta tentativa só enquanto tudo isto continuar igual: vencida, outra pode ter retomado o pedido.
    const reivindicada = {
      id: solicitacaoId,
      tenantId,
      status: 'processando' as const,
      decididaPorUsuarioId: usuario.usuarioId,
      decididaEm: contexto.claimedAt
    };
    // Trava o pedido até o fim da transação de quem chama: ninguém o retoma enquanto a consulta é criada ou desfeita.
    const travarReserva = async (gerenciador: EntityManager) => Boolean(await gerenciador.getRepository(AgendaSolicitacaoOrm).findOne({
      where: reivindicada, select: { id: true }, lock: { mode: 'pessimistic_write' }
    }));

    try {
      const referenciaExterna = await this.executorTenant.executar(tenantId, (gerenciador) =>
        this.prepararConsultaDoPedido(gerenciador, tenantId, contexto.solicitacao, reivindicada, dados.pacienteId)
      );

      const consulta = await this.servicoAgenda.criarConsulta(
        tenantId,
        {
          pacienteId: dados.pacienteId,
          profissionalId: contexto.solicitacao.profissionalId,
          inicioEm: contexto.solicitacao.inicioEm.toISOString(),
          fimEm: contexto.solicitacao.fimEm.toISOString(),
          referenciaExterna,
          ...(contexto.observacao ? { observacoes: contexto.observacao } : {})
        },
        usuario,
        undefined,
        // R4-758-08: entre a preparação e a gravação, outra tentativa pode ter retomado o pedido.
        async (gerenciador) => {
          if (!(await travarReserva(gerenciador))) throw new BadRequestException(MENSAGEM_EM_PROCESSAMENTO);
        }
      );
      consultaCriadaId = consulta.id;

      const aprovada = await this.executorTenant.executar(tenantId, async (gerenciador) => {
        const repositorio = gerenciador.getRepository(AgendaSolicitacaoOrm);
        // R4-758-01: a associacao espera a eliminacao da ficha, e a eliminacao espera a associacao. Ficha ja eliminada
        // leva o pedido junto: ele guarda o nome e o contato de quem pediu a exclusao, e a consulta pode nem existir.
        const ficha = await gerenciador.getRepository(PacienteOrm).findOne({
          where: { id: dados.pacienteId, tenantId },
          select: { id: true, statusCicloVida: true },
          lock: { mode: 'pessimistic_write' }
        });
        if (!ficha || ficha.statusCicloVida === 'DELETED') {
          await repositorio.delete(reivindicada);
          return undefined;
        }
        // R4-758-06 e 09: a agenda devolve a consulta que já existe com a mesma referência, e no meio ela pode ter mudado
        // de ficha, situação, horário ou profissional. Essa não é associada nem desfeita aqui.
        const doPedido = await gerenciador.getRepository(AgendaConsultaOrm).findOne({
          where: { id: consulta.id, tenantId, pacienteId: dados.pacienteId, status: Not('cancelada'), ...marcacaoDo(contexto.solicitacao) },
          select: { id: true },
          lock: { mode: 'pessimistic_write' }
        });
        if (!doPedido) {
          consultaCriadaId = undefined;
          throw new BadRequestException('A consulta deste pedido mudou durante a aprovacao. Confira a agenda e tente de novo.');
        }
        const affected = await repositorio.update(
          reivindicada,
          {
            status: 'aprovada',
            decididaEm: new Date(Date.now()),
            decididaPorUsuarioId: usuario.usuarioId,
            pacienteId: dados.pacienteId,
            consultaId: consulta.id
          }
        );

        if (!affected.affected) {
          throw new BadRequestException(MENSAGEM_EM_PROCESSAMENTO);
        }
        pedidoEncerrado = true;

        const salva = await repositorio.findOne({ where: { id: solicitacaoId, tenantId } });
        if (!salva) throw new NotFoundException('Solicitacao nao encontrada.');
        return this.mapearSolicitacaoAutenticada(salva);
      });
      if (!aprovada) {
        pedidoEncerrado = true;
        throw new NotFoundException('Paciente nao encontrado.');
      }
      return aprovada;
    } catch (erro) {
      if (consultaCriadaId && !pedidoEncerrado) {
        try {
          // R4-758-05: só desfaz se a reserva ainda for desta tentativa.
          await this.servicoAgenda.desfazerConsultaCriada(tenantId, consultaCriadaId, usuario, travarReserva);
        } catch {
          throw erro;
        }
      }

      if (!pedidoEncerrado) {
        await this.devolverSolicitacaoAposFalha(tenantId, dados.pacienteId, reivindicada);
      }
      throw erro;
    }
  }

  async recusarSolicitacao(
    tenantId: string,
    solicitacaoId: string,
    _dados: RecusarSolicitacaoAgendamentoDto,
    usuario: UsuarioAutenticado
  ): Promise<SolicitacaoAgendaAutenticada> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      // Com a linha travada, a recusa e a reserva da aprovação esperam uma pela outra: sem isso, a recusa gravava por
      // cima de um pedido já aprovado e deixava a consulta marcada na agenda.
      const solicitacao = await this.obterSolicitacaoSobEscopo(gerenciador, tenantId, solicitacaoId, usuario, true);
      await this.garantirSolicitacaoPendente(gerenciador, solicitacao);

      solicitacao.status = 'recusada';
      solicitacao.decididaEm = new Date(Date.now());
      solicitacao.decididaPorUsuarioId = usuario.usuarioId;

      const salva = await gerenciador.getRepository(AgendaSolicitacaoOrm).save(solicitacao);
      return this.mapearSolicitacaoAutenticada(salva);
    });
  }

  private async resolverLinkAtivo(token: string, ip: string, escopo: 'consulta' | 'solicitacao'): Promise<LinkPublicoAtivo> {
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const chaveAbusoGlobal = `agenda_publica:${escopo}:${ip || 'ip-desconhecido'}`;
    const chaveAbuso = `agenda_publica:${escopo}:${ip || 'ip-desconhecido'}:${tokenHash}`;
    const politica = escopo === 'consulta' ? POLITICA_PUBLICA_CONSULTA : POLITICA_PUBLICA_ENVIO;

    await this.protecaoAbuso.consumirTentativa(chaveAbusoGlobal, politica);
    await this.protecaoAbuso.consumirTentativa(chaveAbuso, politica);

    const [link] = (await this.fonteDados.query(
      'select tenant_id as "tenantId", profissional_id as "profissionalId", duracao_minutos as "duracaoMinutos" from resolver_agenda_link_publico($1)',
      [tokenHash]
    )) as Array<{ tenantId: string; profissionalId: string; duracaoMinutos: number }>;
    if (!link) throw new NotFoundException(MENSAGEM_LINK_INDISPONIVEL);

    return {
      tenantId: link.tenantId,
      profissionalId: link.profissionalId,
      duracaoMinutos: link.duracaoMinutos
    };
  }

  private async listarOcupacoes(
    gerenciador: EntityManager,
    tenantId: string,
    profissionalId: string,
    inicioJanela: Date,
    fimJanela: Date
  ): Promise<FaixaHorario[]> {
    const [consultas, bloqueios, bloqueiosManuais] = await Promise.all([
      gerenciador.getRepository(AgendaConsultaOrm).find({
        where: {
          tenantId,
          profissionalId,
          status: In(['agendada', 'reagendada']),
          inicioEm: LessThan(fimJanela),
          fimEm: MoreThan(inicioJanela)
        }
      }),
      gerenciador.getRepository(AgendaBloqueioExternoOrm).find({
        where: {
          tenantId,
          profissionalId,
          inicioEm: LessThan(fimJanela),
          fimEm: MoreThan(inicioJanela)
        }
      }),
      gerenciador.getRepository(AgendaBloqueioManualOrm).find({
        where: {
          tenantId,
          profissionalId,
          inicioEm: LessThan(fimJanela),
          fimEm: MoreThan(inicioJanela)
        }
      })
    ]);

    return [...consultas, ...bloqueios, ...bloqueiosManuais]
      .map((item) => ({ inicioEm: item.inicioEm, fimEm: item.fimEm }))
      .sort((a, b) => a.inicioEm.getTime() - b.inicioEm.getTime());
  }

  private async listarExpediente(
    gerenciador: EntityManager,
    tenantId: string,
    profissionalId: string
  ): Promise<FaixaExpediente[]> {
    const faixas = await gerenciador
      .getRepository(ExpedienteProfissionalOrm)
      .find({ where: { tenantId, profissionalId } });
    return faixas.map((faixa) => ({
      diaSemana: faixa.diaSemana,
      horaInicio: faixa.horaInicio,
      horaFim: faixa.horaFim
    }));
  }

  private calcularHorariosLivres(
    agora: Date,
    fimJanela: Date,
    duracaoMinutos: number,
    ocupacoes: FaixaHorario[],
    timezone: string,
    expediente: FaixaExpediente[]
  ): string[] {
    const horarios: string[] = [];
    const passoMs = duracaoMinutos * 60 * 1000;
    let cursor = new Date(Math.ceil(agora.getTime() / passoMs) * passoMs);

    while (cursor.getTime() + passoMs <= fimJanela.getTime()) {
      const janela = {
        inicioEm: new Date(cursor),
        fimEm: new Date(cursor.getTime() + passoMs)
      };
      const ocupado = ocupacoes.some((ocupacao) => sobrepoe(janela, ocupacao));
      if (!ocupado && dentroDoExpediente(janela, timezone, expediente)) horarios.push(janela.inicioEm.toISOString());
      cursor = new Date(cursor.getTime() + passoMs);
    }

    return horarios;
  }

  private async validarDisponibilidade(
    gerenciador: EntityManager,
    tenantId: string,
    profissionalId: string,
    janela: FaixaHorario,
    contextoExpediente?: { timezone: string; expediente: FaixaExpediente[] }
  ): Promise<void> {
    const ocupacoes = await this.listarOcupacoes(gerenciador, tenantId, profissionalId, janela.inicioEm, janela.fimEm);
    if (ocupacoes.some((ocupacao) => sobrepoe(janela, ocupacao))) {
      throw new BadRequestException(MENSAGEM_HORARIO_INDISPONIVEL);
    }
    if (contextoExpediente && !dentroDoExpediente(janela, contextoExpediente.timezone, contextoExpediente.expediente)) {
      throw new BadRequestException(MENSAGEM_HORARIO_INDISPONIVEL);
    }
  }

  /**
   * Devolve a referência que torna a criação repetível. A consulta ativa de uma tentativa interrompida serve à mesma
   * ficha, e só a ela (R4-758-06). A cancelada não volta a valer, senão o pedido nunca mais poderia ser aprovado: a nova
   * referência segue o maior número em uso, porque a limpeza da agenda apaga as canceladas e deixa buracos (R4-758-07).
   */
  private async prepararConsultaDoPedido(
    gerenciador: EntityManager,
    tenantId: string,
    solicitacao: AgendaSolicitacaoOrm,
    reivindicada: ReservaDoPedido,
    pacienteId: string
  ): Promise<string> {
    if (!(await gerenciador.getRepository(AgendaSolicitacaoOrm).findOne({ where: reivindicada }))) {
      throw new BadRequestException(MENSAGEM_EM_PROCESSAMENTO);
    }
    const referencia = `${PREFIXO_REFERENCIA_PEDIDO}${solicitacao.id}`;
    const parecidas = await gerenciador.getRepository(AgendaConsultaOrm).find({ where: { tenantId, referenciaExterna: Like(`${referencia}%`) } });
    // Consulta anterior à reserva do prefixo (R4-758-09) pode ter uma referência parecida: só contam as que este serviço monta.
    const doPedido = parecidas.filter((consulta) => /^(:[1-9]\d{0,8})?$/.test(consulta.referenciaExterna?.slice(referencia.length) ?? '-'));
    const ativa = doPedido.find((consulta) => consulta.status !== 'cancelada');
    if (ativa && ativa.pacienteId !== pacienteId) {
      throw new BadRequestException('Este pedido ja tem consulta marcada para outra ficha. Cancele essa consulta na agenda ou escolha a mesma ficha.');
    }
    // A referência não prova a origem: a consulta tem de ser a do pedido, com o mesmo horário e profissional (R4-758-09).
    const marcacao = marcacaoDo(solicitacao);
    if (ativa && (ativa.profissionalId !== marcacao.profissionalId || +ativa.inicioEm !== +marcacao.inicioEm || +ativa.fimEm !== +marcacao.fimEm)) {
      throw new BadRequestException('Este pedido ja tem consulta em outro horario ou outro profissional. Cancele essa consulta na agenda e aprove de novo.');
    }
    if (ativa?.referenciaExterna) return ativa.referenciaExterna;
    await this.validarDisponibilidade(gerenciador, tenantId, solicitacao.profissionalId, { inicioEm: solicitacao.inicioEm, fimEm: solicitacao.fimEm });
    if (!doPedido.length) return referencia;
    const numeros = doPedido.map((consulta) => Number(consulta.referenciaExterna?.slice(referencia.length + 1)));
    return `${referencia}:${Math.max(...numeros) + 1}`;
  }

  private async resolverProfissionalIdEscopo(
    gerenciador: EntityManager,
    tenantId: string,
    usuario: UsuarioAutenticado,
    profissionalId?: string
  ): Promise<string | undefined> {
    const profissionalIdDoUsuario = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
    return profissionalIdDoUsuario ?? profissionalId;
  }

  private async resolverProfissionalAlvo(
    gerenciador: EntityManager,
    tenantId: string,
    usuario: UsuarioAutenticado,
    profissionalId?: string
  ): Promise<ProfissionalOrm> {
    const profissionalIdEscopo = await this.resolverProfissionalIdEscopo(gerenciador, tenantId, usuario, profissionalId);
    if (!profissionalIdEscopo) throw new BadRequestException('Profissional nao informado.');

    const profissional = await gerenciador.getRepository(ProfissionalOrm).findOne({
      where: { id: profissionalIdEscopo, tenantId, arquivadoEm: IsNull() }
    });
    if (!profissional) throw new NotFoundException('Profissional nao encontrado.');
    return profissional;
  }

  private async obterSolicitacaoSobEscopo(
    gerenciador: EntityManager,
    tenantId: string,
    solicitacaoId: string,
    usuario: UsuarioAutenticado,
    travar = false
  ): Promise<AgendaSolicitacaoOrm> {
    const profissionalId = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
    const solicitacao = await gerenciador.getRepository(AgendaSolicitacaoOrm).findOne({
      where: {
        id: solicitacaoId,
        tenantId,
        ...(profissionalId ? { profissionalId } : {})
      },
      ...(travar ? { lock: { mode: 'pessimistic_write' as const } } : {})
    });
    if (!solicitacao) throw new NotFoundException('Solicitacao nao encontrada.');
    return solicitacao;
  }

  private async garantirSolicitacaoPendente(
    gerenciador: EntityManager,
    solicitacao: AgendaSolicitacaoOrm
  ): Promise<void> {
    if (solicitacao.status !== 'pendente') {
      throw new BadRequestException('Solicitacao ja decidida.');
    }

    if (!solicitacaoPendenteExpirou(solicitacao.expiraEm, new Date(Date.now()))) return;

    solicitacao.status = 'expirada';
    solicitacao.decididaEm = new Date(Date.now());
    await gerenciador.getRepository(AgendaSolicitacaoOrm).save(solicitacao);
    throw new BadRequestException('Solicitacao expirada.');
  }

  private async claimSolicitacaoParaAprovacao(
    gerenciador: EntityManager,
    tenantId: string,
    solicitacaoId: string,
    usuario: UsuarioAutenticado,
    claimedAt: Date
  ): Promise<AgendaSolicitacaoOrm> {
    const solicitacao = await this.obterSolicitacaoSobEscopo(gerenciador, tenantId, solicitacaoId, usuario);
    if (solicitacaoPendenteExpirou(solicitacao.expiraEm, claimedAt)) {
      solicitacao.status = 'expirada';
      solicitacao.decididaEm = claimedAt;
      await gerenciador.getRepository(AgendaSolicitacaoOrm).save(solicitacao);
      throw new BadRequestException('Solicitacao expirada.');
    }

    const repositorio = gerenciador.getRepository(AgendaSolicitacaoOrm);
    const affected = await repositorio.update(
      {
        id: solicitacaoId,
        tenantId,
        status: 'pendente',
        expiraEm: MoreThan(claimedAt)
      },
      {
        status: 'processando',
        decididaEm: claimedAt,
        decididaPorUsuarioId: usuario.usuarioId
      }
    );

    if (affected.affected) {
      const claimed = await repositorio.findOne({ where: { id: solicitacaoId, tenantId } });
      if (!claimed) throw new NotFoundException('Solicitacao nao encontrada.');
      return claimed;
    }

    const limiteClaimAbandonado = new Date(claimedAt.getTime() - DURACAO_CLAIM_APROVACAO_MS);
    const recuperado = await repositorio.update(
      {
        id: solicitacaoId,
        tenantId,
        status: 'processando',
        decididaEm: LessThanOrEqual(limiteClaimAbandonado),
        expiraEm: MoreThan(claimedAt)
      },
      {
        decididaEm: claimedAt,
        decididaPorUsuarioId: usuario.usuarioId
      }
    );
    if (recuperado.affected) {
      const claimed = await repositorio.findOne({ where: { id: solicitacaoId, tenantId } });
      if (!claimed) throw new NotFoundException('Solicitacao nao encontrada.');
      return claimed;
    }

    const atual = await this.obterSolicitacaoSobEscopo(gerenciador, tenantId, solicitacaoId, usuario);
    if (atual.status === 'processando') throw new BadRequestException(MENSAGEM_EM_PROCESSAMENTO);
    await this.garantirSolicitacaoPendente(gerenciador, atual);
    throw new BadRequestException('Solicitacao ja decidida.');
  }

  /**
   * A aprovação falhou: o pedido volta à fila. Se a ficha escolhida, provada na reserva (R4-758-04), foi eliminada no
   * meio (R4-758-03), ele ainda não aponta para ela e a eliminação não o viu: sai aqui, com o nome e o contato. O lock
   * espera a eliminação em andamento.
   */
  private async devolverSolicitacaoAposFalha(
    tenantId: string,
    pacienteId: string,
    reivindicada: ReservaDoPedido
  ): Promise<void> {
    await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repositorio = gerenciador.getRepository(AgendaSolicitacaoOrm);
      const ficha = await gerenciador.getRepository(PacienteOrm).findOne({
        where: { id: pacienteId, tenantId },
        select: { id: true, statusCicloVida: true },
        lock: { mode: 'pessimistic_write' }
      });
      if (ficha?.statusCicloVida === 'DELETED') {
        await repositorio.delete(reivindicada);
        return;
      }
      await repositorio.update(
        reivindicada,
        {
          status: 'pendente',
          decididaEm: null,
          decididaPorUsuarioId: null,
          pacienteId: null,
          consultaId: null
        }
      );
    });
  }

  private serializarContato(dados: CriarSolicitacaoAgendamentoPublicoDto): string {
    const whatsapp = textoOpcional(dados.whatsapp);
    const contato = {
      email: dados.email.trim().toLowerCase(),
      ...(whatsapp ? { whatsapp } : {})
    };
    return JSON.stringify(contato);
  }

  private deserializarContato(contatoCriptografado: Buffer): ContatoSolicitacao {
    try {
      const contato = JSON.parse(this.criptografia.descriptografar(contatoCriptografado)) as {
        email?: unknown;
        whatsapp?: unknown;
      };
      return {
        ...(typeof contato.email === 'string' ? { email: contato.email } : {}),
        ...(typeof contato.whatsapp === 'string' ? { whatsapp: contato.whatsapp } : {})
      };
    } catch {
      return {};
    }
  }

  private mapearLinkAutenticado(link: AgendaLinkPublicoOrm): LinkAgendaPublicaAutenticado {
    return {
      id: link.id,
      profissionalId: link.profissionalId,
      duracaoMinutos: link.duracaoMinutos,
      tipoAtendimentoId: link.tipoAtendimentoId,
      ativo: link.ativo,
      criadoEm: link.criadoEm,
      atualizadoEm: link.atualizadoEm
    };
  }

  private mapearSolicitacaoAutenticada(solicitacao: AgendaSolicitacaoOrm): SolicitacaoAgendaAutenticada {
    return {
      id: solicitacao.id,
      profissionalId: solicitacao.profissionalId,
      inicioEm: solicitacao.inicioEm,
      fimEm: solicitacao.fimEm,
      nome: this.criptografia.descriptografar(solicitacao.nomeCriptografado),
      contato: this.deserializarContato(solicitacao.contatoCriptografado),
      observacao: solicitacao.observacaoCriptografada
        ? this.criptografia.descriptografar(solicitacao.observacaoCriptografada)
        : undefined,
      status:
        solicitacao.status === 'pendente' && solicitacaoPendenteExpirou(solicitacao.expiraEm, new Date(Date.now()))
          ? 'expirada'
          : solicitacao.status,
      expiraEm: solicitacao.expiraEm,
      decididaEm: solicitacao.decididaEm,
      decididaPorUsuarioId: solicitacao.decididaPorUsuarioId,
      pacienteId: solicitacao.pacienteId,
      consultaId: solicitacao.consultaId,
      criadoEm: solicitacao.criadoEm,
      atualizadoEm: solicitacao.atualizadoEm
    };
  }
}
