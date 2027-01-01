import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { EntityManager, IsNull, Not } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { montarCsv } from '../../../infraestrutura/exportacao/csv';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { resolverProfissionalIdDoUsuario } from '../../../infraestrutura/seguranca/escopo-profissional';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { exigirFichaAceitaEscrita } from '../../pacientes/aplicacao/ciclo-vida-escrita-clinica';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import {
  calcularIndicadoresPerformance,
  calcularConsumoPacote,
  entraNoFaturamento,
  pacoteVencido,
  somarRecebimentos,
  StatusPagamentoConsulta
} from '../dominio/financeiro-consulta';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import { PacoteSessaoOrm } from '../infraestrutura/pacote-sessao.orm';
import {
  ConsultaAgendaRespostaDto,
  ConsultarRecebimentosDto,
  CriarPacoteSessaoDto,
  IndicadoresPerformanceDto,
  LinhaRecebimentoProfissionalDto,
  PacoteSessaoRespostaDto,
  RegistrarPagamentoConsultaDto,
  ResumoRecebimentosDto
} from './dtos';
import { travarConsultaComFicha } from './ficha-da-consulta';
import { ServicoAgenda } from './servico-agenda';

/** Periodo maximo consultavel de uma vez. Fecha o mes, o trimestre e o ano. */
const DIAS_MAXIMOS_PERIODO = 400;

interface EscopoRecebimentos {
  tenantId: string;
  profissionalId?: string;
  pacienteId?: string;
}

interface LinhaRecebimento {
  profissionalId?: string;
  status: string;
  statusPagamento: StatusPagamentoConsulta;
  valorCentavos: number;
  quantidade: number;
}

/**
 * Financeiro da consulta: registro de pagamento, visao de recebimentos e pacote
 * de sessoes.
 *
 * **Todo caminho aqui respeita o escopo por profissional.** Valor e forma de
 * pagamento sao dados que nao podem cruzar tenant (garantido pela RLS) nem
 * escopo de profissional (garantido por `resolverProfissionalIdDoUsuario`, que
 * devolve sentinela inexistente para Professional sem cadastro em vez de abrir
 * a clinica inteira).
 */
@Injectable()
export class ServicoFinanceiroAgenda {
  constructor(
    private readonly executorTenant: ExecutorTenant,
    private readonly criptografia: CriptografiaDadosSensiveis,
    private readonly servicoAgenda: ServicoAgenda
  ) {}

  async registrarPagamento(
    tenantId: string,
    consultaId: string,
    dados: RegistrarPagamentoConsultaDto,
    usuario: UsuarioAutenticado
  ): Promise<ConsultaAgendaRespostaDto> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const profissionalIdEscopo = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
      const repositorio = gerenciador.getRepository(AgendaConsultaOrm);
      // CV-02b lote 2: pagamento é escrita na ficha (409 em DELETION_PENDING, 404 em DELETED); ficha antes da consulta.
      const consulta = await travarConsultaComFicha(gerenciador, tenantId, consultaId, {
        finalidade: 'escrita',
        escopo: { profissionalId: profissionalIdEscopo }
      });
      if (!consulta) throw new NotFoundException('Consulta nao encontrada.');

      // Criterio de aceite: consulta cancelada nao entra no faturamento. Marcar
      // como paga o que a clinica cancelou e cobranca indevida.
      if (!entraNoFaturamento(consulta.status)) {
        throw new BadRequestException('Consulta cancelada nao recebe pagamento.');
      }
      if (consulta.pacoteId) {
        throw new BadRequestException(
          'Consulta de pacote e paga no pacote, nao na sessao. Registre o pagamento no pacote de sessoes.'
        );
      }

      if (dados.valorCentavos !== undefined) consulta.valorCentavos = dados.valorCentavos;
      if (dados.formaPagamento !== undefined) consulta.formaPagamento = dados.formaPagamento;
      consulta.statusPagamento = dados.statusPagamento;

      if (dados.statusPagamento === 'pago') {
        if (consulta.valorCentavos <= 0) {
          throw new BadRequestException('Informe o valor da consulta antes de marcar como paga.');
        }
        if (!consulta.formaPagamento) {
          throw new BadRequestException('Informe a forma de pagamento antes de marcar como paga.');
        }
        consulta.pagoEm = dados.pagoEm ? this.dataValida(dados.pagoEm) : new Date();
      } else {
        // O `check` do banco exige que pago_em exista **somente** quando pago.
        consulta.pagoEm = undefined;
      }

      consulta.payload = {
        ...(consulta.payload ?? {}),
        historicoFinanceiro: [
          ...(Array.isArray(consulta.payload?.historicoFinanceiro)
            ? (consulta.payload.historicoFinanceiro as unknown[])
            : []),
          {
            statusPagamento: consulta.statusPagamento,
            valorCentavos: consulta.valorCentavos,
            formaPagamento: consulta.formaPagamento,
            registradoPor: usuario.usuarioId,
            registradoEm: new Date().toISOString()
          }
        ].slice(-20)
      };

      return this.servicoAgenda.mapearRespostaAtual(gerenciador, await repositorio.save(consulta));
    });
  }

  /**
   * Fecha o periodo: total recebido, total pendente e quebra por profissional.
   * Pacote entra em linha separada porque o dinheiro dele nao esta na consulta —
   * somar os dois no mesmo numero contaria o atendimento duas vezes.
   */
  async resumoRecebimentos(
    tenantId: string,
    filtro: ConsultarRecebimentosDto,
    usuario: UsuarioAutenticado
  ): Promise<ResumoRecebimentosDto> {
    const inicioEm = this.dataValida(filtro.inicioEm);
    const fimEm = this.dataValida(filtro.fimEm);
    if (fimEm <= inicioEm) throw new BadRequestException('Fim do periodo deve ser posterior ao inicio.');
    if (fimEm.getTime() - inicioEm.getTime() > DIAS_MAXIMOS_PERIODO * 86_400_000) {
      throw new BadRequestException(`Periodo maximo de consulta e de ${DIAS_MAXIMOS_PERIODO} dias.`);
    }

    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const profissionalIdEscopo = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
      const profissionalId = profissionalIdEscopo ?? filtro.profissionalId;

      const escopo = {
        tenantId,
        ...(profissionalId ? { profissionalId } : {}),
        ...(filtro.pacienteId ? { pacienteId: filtro.pacienteId } : {})
      };
      const linhas = await this.linhasDeConsulta(gerenciador, escopo, inicioEm, fimEm);
      const totais = somarRecebimentos(linhas);
      const performance = calcularIndicadoresPerformance(linhas);

      const duracaoInclusivaMs = fimEm.getTime() - inicioEm.getTime() + 1;
      const fimPeriodoAnterior = new Date(inicioEm.getTime() - 1);
      const inicioPeriodoAnterior = new Date(inicioEm.getTime() - duracaoInclusivaMs);
      const linhasPeriodoAnterior = await this.linhasDeConsulta(gerenciador, escopo, inicioPeriodoAnterior, fimPeriodoAnterior);
      const totaisPeriodoAnterior = somarRecebimentos(linhasPeriodoAnterior);
      const performancePeriodoAnterior = calcularIndicadoresPerformance(linhasPeriodoAnterior);

      const pacotes = await this.linhasDePacote(gerenciador, escopo, inicioEm, fimEm);
      const pacotesPeriodoAnterior = await this.linhasDePacote(gerenciador, escopo, inicioPeriodoAnterior, fimPeriodoAnterior);

      return {
        inicioEm: inicioEm.toISOString(),
        fimEm: fimEm.toISOString(),
        ...totais,
        performance,
        pacotesRecebidoCentavos: this.somarPacotes(pacotes, 'pago'),
        pacotesPendenteCentavos: this.somarPacotes(pacotes, 'pendente'),
        comparacaoPeriodoAnterior: {
          inicioEm: inicioPeriodoAnterior.toISOString(),
          fimEm: fimPeriodoAnterior.toISOString(),
          ...totaisPeriodoAnterior,
          pacotesRecebidoCentavos: this.somarPacotes(pacotesPeriodoAnterior, 'pago'),
          pacotesPendenteCentavos: this.somarPacotes(pacotesPeriodoAnterior, 'pendente'),
          performance: performancePeriodoAnterior
        },
        porProfissional: await this.quebrarPorProfissional(gerenciador, tenantId, linhas)
      };
      // Uma foto so: a limpeza da agenda move a linha da consulta para o registro financeiro entre uma leitura e outra.
    }, 'REPEATABLE READ');
  }

  /**
   * Exportacao auditada do mesmo resumo de `resumoRecebimentos` (Fase 263,
   * incremento 4): reaproveita o calculo inteiro, incluindo filtro e escopo por
   * profissional/paciente, e so muda a saida para CSV. O controlador registra o
   * volume exportado (`contarLinhasCsv`), nunca o conteudo das linhas.
   */
  async exportarRecebimentosCsv(
    tenantId: string,
    filtro: ConsultarRecebimentosDto,
    usuario: UsuarioAutenticado
  ): Promise<string> {
    const resumo = await this.resumoRecebimentos(tenantId, filtro, usuario);

    const linhaIndicadores = (rotulo: string, dados: {
      consultas: number;
      recebidoCentavos: number;
      pendenteCentavos: number;
      isentas: number;
      performance: IndicadoresPerformanceDto;
    }) => [
      rotulo,
      dados.consultas,
      dados.recebidoCentavos,
      dados.pendenteCentavos,
      dados.isentas,
      dados.performance.totalConsultas,
      dados.performance.concluidas,
      dados.performance.faltas,
      dados.performance.canceladas,
      dados.performance.taxaComparecimentoPercentual,
      dados.performance.taxaFaltaPercentual,
      dados.performance.taxaCancelamentoPercentual,
      dados.performance.ticketMedioRecebidoCentavos
    ];

    return montarCsv(
      [
        'profissional',
        'consultas',
        'recebidoCentavos',
        'pendenteCentavos',
        'isentas',
        'totalConsultasPeriodo',
        'concluidas',
        'faltas',
        'canceladas',
        'taxaComparecimentoPercentual',
        'taxaFaltaPercentual',
        'taxaCancelamentoPercentual',
        'ticketMedioRecebidoCentavos'
      ],
      [
        ...resumo.porProfissional.map((linha) => linhaIndicadores(linha.profissionalNome, linha)),
        linhaIndicadores('Consolidado', resumo)
      ]
    );
  }

  async criarPacote(
    tenantId: string,
    dados: CriarPacoteSessaoDto,
    usuario: UsuarioAutenticado
  ): Promise<PacoteSessaoRespostaDto> {
    const statusPagamento = dados.statusPagamento ?? 'pendente';
    const validadeEm = dados.validadeEm ? this.dataValida(dados.validadeEm) : undefined;
    if (validadeEm && pacoteVencido(validadeEm, new Date())) {
      throw new BadRequestException('Validade do pacote nao pode estar no passado.');
    }
    if (statusPagamento === 'pago' && !(dados.valorTotalCentavos ?? 0)) {
      throw new BadRequestException('Pacote marcado como pago precisa de valor total.');
    }

    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const profissionalIdEscopo = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
      // CV-02b lote 2: pacote é escrita na ficha. DELETED fica no mesmo 404; a ficha é travada (FOR SHARE) até o
      // commit, para serializar com a eliminação, e DELETION_PENDING responde 409.
      const paciente = await gerenciador.getRepository(PacienteOrm).findOne({
        where: {
          id: dados.pacienteId,
          tenantId,
          arquivadoEm: IsNull(),
          statusCicloVida: Not('DELETED'),
          ...(profissionalIdEscopo ? { profissionalResponsavelId: profissionalIdEscopo } : {})
        },
        lock: { mode: 'pessimistic_read' }
      });
      if (!paciente) throw new NotFoundException('Paciente nao encontrado.');
      exigirFichaAceitaEscrita(paciente.statusCicloVida);

      const repositorio = gerenciador.getRepository(PacoteSessaoOrm);
      const pacote = await repositorio.save(
        repositorio.create({
          tenantId,
          pacienteId: paciente.id,
          profissionalId: profissionalIdEscopo ?? dados.profissionalId ?? paciente.profissionalResponsavelId,
          titulo: dados.titulo.trim(),
          sessoesContratadas: dados.sessoesContratadas,
          valorTotalCentavos: dados.valorTotalCentavos ?? 0,
          formaPagamento: dados.formaPagamento,
          statusPagamento,
          pagoEm: statusPagamento === 'pago' ? new Date() : undefined,
          validadeEm
        })
      );

      return this.mapearPacote(pacote, [], this.nomeDoPaciente(paciente));
    });
  }

  async listarPacotes(
    tenantId: string,
    usuario: UsuarioAutenticado,
    pacienteId?: string
  ): Promise<PacoteSessaoRespostaDto[]> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const profissionalIdEscopo = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
      const pacotes = await gerenciador.getRepository(PacoteSessaoOrm).find({
        where: {
          tenantId,
          ...(pacienteId ? { pacienteId } : {}),
          ...(profissionalIdEscopo ? { profissionalId: profissionalIdEscopo } : {})
        },
        order: { criadoEm: 'DESC' },
        take: 200
      });
      if (!pacotes.length) return [];

      const consultas = await gerenciador.getRepository(AgendaConsultaOrm).find({
        where: pacotes.map((pacote) => ({ tenantId, pacoteId: pacote.id })),
        select: { pacoteId: true, status: true },
        take: 5000
      });
      const nomes = await this.nomesDosPacientes(
        gerenciador,
        tenantId,
        pacotes.map((pacote) => pacote.pacienteId)
      );

      return pacotes.map((pacote) =>
        this.mapearPacote(
          pacote,
          consultas.filter((consulta) => consulta.pacoteId === pacote.id).map((consulta) => consulta.status),
          nomes.get(pacote.pacienteId)
        )
      );
    });
  }

  async cancelarPacote(
    tenantId: string,
    pacoteId: string,
    usuario: UsuarioAutenticado
  ): Promise<PacoteSessaoRespostaDto> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const profissionalIdEscopo = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
      const repositorio = gerenciador.getRepository(PacoteSessaoOrm);
      const escopo = { id: pacoteId, tenantId, ...(profissionalIdEscopo ? { profissionalId: profissionalIdEscopo } : {}) };
      const previa = await repositorio.findOne({ where: escopo });
      if (!previa) throw new NotFoundException('Pacote nao encontrado.');
      // CV-02b lote 2: cancelar pacote é escrita financeira na ficha (409 em DELETION_PENDING, 404 em DELETED).
      // Ficha (FOR SHARE) antes do pacote (FOR UPDATE), a mesma ordem das escritas da agenda.
      const ficha = await gerenciador.getRepository(PacienteOrm).findOne({
        select: { id: true, statusCicloVida: true },
        where: { id: previa.pacienteId, tenantId, statusCicloVida: Not('DELETED') },
        lock: { mode: 'pessimistic_read' }
      });
      if (!ficha) throw new NotFoundException('Pacote nao encontrado.');
      exigirFichaAceitaEscrita(ficha.statusCicloVida);
      const pacote = await repositorio.findOne({
        where: { ...escopo, pacienteId: previa.pacienteId },
        lock: { mode: 'pessimistic_write' }
      });
      if (!pacote) throw new NotFoundException('Pacote nao encontrado.');
      if (pacote.canceladoEm) throw new BadRequestException('Pacote ja cancelado.');

      pacote.canceladoEm = new Date();
      return this.mapearPacote(await repositorio.save(pacote), []);
    });
  }

  /**
   * Consultas do periodo e, junto, o que ficou das consultas ja apagadas pela limpeza da agenda (CV-03 P6): o dinheiro
   * recebido num mes nao muda porque a consulta saiu do banco. O banco soma tudo (R4-756-02): com um limite de linhas
   * por origem, o total mudaria quando uma consulta passasse de uma para a outra.
   */
  private async linhasDeConsulta(
    gerenciador: EntityManager, escopo: EscopoRecebimentos, inicioEm: Date, fimEm: Date
  ): Promise<LinhaRecebimento[]> {
    const linhas = await gerenciador.query<Array<LinhaRecebimento & { valorCentavos: string }>>(
      `select profissional_id as "profissionalId", status, status_pagamento as "statusPagamento",
         count(*)::int as quantidade, sum(valor_centavos) as "valorCentavos"
       from (
         select profissional_id, status, status_pagamento, valor_centavos from agenda_consultas
         where tenant_id = $1 and inicio_em between $2 and $3
           and ($4::uuid is null or profissional_id = $4) and ($5::uuid is null or paciente_id = $5)
         union all
         select profissional_id, situacao, status_pagamento, valor_centavos from registros_financeiros
         where tenant_id = $1 and origem = 'consulta' and referencia_em between $2 and $3
           and ($4::uuid is null or profissional_id = $4) and ($6::text is null or codigo_pagador = $6)
       ) linhas group by 1, 2, 3 order by 1, 2, 3`,
      this.filtrosDeRecebimento(escopo, inicioEm, fimEm)
    );
    return linhas.map((linha) => ({
      ...linha, profissionalId: linha.profissionalId ?? undefined, valorCentavos: Number(linha.valorCentavos)
    }));
  }

  private async linhasDePacote(
    gerenciador: EntityManager, escopo: EscopoRecebimentos, inicioEm: Date, fimEm: Date
  ): Promise<Array<Pick<LinhaRecebimento, 'statusPagamento' | 'valorCentavos'>>> {
    const linhas = await gerenciador.query<Array<{ statusPagamento: StatusPagamentoConsulta; valorCentavos: string }>>(
      `select status_pagamento as "statusPagamento", sum(valor_centavos) as "valorCentavos"
       from (
         select status_pagamento, valor_total_centavos as valor_centavos from pacotes_sessao
         where tenant_id = $1 and criado_em between $2 and $3 and cancelado_em is null
           and ($4::uuid is null or profissional_id = $4) and ($5::uuid is null or paciente_id = $5)
         union all
         select status_pagamento, valor_centavos from registros_financeiros
         where tenant_id = $1 and origem = 'pacote' and situacao <> 'cancelado' and referencia_em between $2 and $3
           and ($4::uuid is null or profissional_id = $4) and ($6::text is null or codigo_pagador = $6)
       ) linhas group by 1`,
      this.filtrosDeRecebimento(escopo, inicioEm, fimEm)
    );
    return linhas.map((linha) => ({ ...linha, valorCentavos: Number(linha.valorCentavos) }));
  }

  /** O registro financeiro nao conhece a ficha: o filtro por paciente recalcula o codigo do pagador ($6). */
  private filtrosDeRecebimento({ tenantId, profissionalId, pacienteId }: EscopoRecebimentos, inicioEm: Date, fimEm: Date): unknown[] {
    return [
      tenantId, inicioEm, fimEm, profissionalId ?? null, pacienteId ?? null,
      pacienteId ? this.criptografia.gerarCodigoPagador(tenantId, pacienteId) : null
    ];
  }

  private somarPacotes(pacotes: Array<Pick<LinhaRecebimento, 'statusPagamento' | 'valorCentavos'>>, status: 'pago' | 'pendente'): number {
    return pacotes
      .filter((pacote) => pacote.statusPagamento === status)
      .reduce((total, pacote) => total + pacote.valorCentavos, 0);
  }

  /**
   * Quebra por profissional. O nome sai descriptografado uma vez por
   * profissional, nao uma vez por consulta: a agenda de um mes cheio tem
   * centenas de linhas e dezenas de profissionais.
   */
  private async quebrarPorProfissional(
    gerenciador: EntityManager,
    tenantId: string,
    consultas: LinhaRecebimento[]
  ): Promise<LinhaRecebimentoProfissionalDto[]> {
    const porProfissional = new Map<string, LinhaRecebimento[]>();
    for (const consulta of consultas) {
      const chave = consulta.profissionalId ?? '';
      porProfissional.set(chave, [...(porProfissional.get(chave) ?? []), consulta]);
    }

    const identificadores = [...porProfissional.keys()].filter(Boolean);
    const profissionais = identificadores.length
      ? await gerenciador.getRepository(ProfissionalOrm).find({
          where: identificadores.map((id) => ({ id, tenantId })),
          select: { id: true, nomeCriptografado: true }
        })
      : [];
    const nomes = new Map(
      profissionais.map((profissional) => [
        profissional.id,
        this.descriptografarOuRotulo(profissional.nomeCriptografado, 'Profissional')
      ])
    );

    return [...porProfissional.entries()]
      .map(([profissionalId, linhas]) => {
        const totais = somarRecebimentos(linhas);
        return {
          profissionalId: profissionalId || undefined,
          profissionalNome: profissionalId ? (nomes.get(profissionalId) ?? 'Profissional') : 'Sem profissional',
          consultas: totais.consultas,
          recebidoCentavos: totais.recebidoCentavos,
          pendenteCentavos: totais.pendenteCentavos,
          isentas: totais.isentas,
          // Mesmas formulas do consolidado (Fase 263): gestor enxerga
          // comparecimento/falta/cancelamento/ticket medio por profissional,
          // nao so o dinheiro.
          performance: calcularIndicadoresPerformance(linhas)
        };
      })
      .filter((linha) => linha.consultas > 0)
      .sort((a, b) => b.recebidoCentavos - a.recebidoCentavos);
  }

  private async nomesDosPacientes(
    gerenciador: EntityManager,
    tenantId: string,
    pacienteIds: string[]
  ): Promise<Map<string, string>> {
    const unicos = [...new Set(pacienteIds)];
    if (!unicos.length) return new Map();
    const pacientes = await gerenciador.getRepository(PacienteOrm).find({
      where: unicos.map((id) => ({ id, tenantId })),
      select: { id: true, nomeCriptografado: true }
    });
    return new Map(pacientes.map((paciente) => [paciente.id, this.nomeDoPaciente(paciente)]));
  }

  private nomeDoPaciente(paciente: Pick<PacienteOrm, 'nomeCriptografado'>): string {
    return this.descriptografarOuRotulo(paciente.nomeCriptografado, 'Paciente');
  }

  /** Registro ilegivel nao derruba a lista inteira: aparece rotulado. */
  private descriptografarOuRotulo(valor: Buffer | undefined, rotulo: string): string {
    if (!valor) return rotulo;
    try {
      return this.criptografia.descriptografar(valor);
    } catch {
      return rotulo;
    }
  }

  private mapearPacote(
    pacote: PacoteSessaoOrm,
    statusDasConsultas: string[],
    pacienteNome?: string
  ): PacoteSessaoRespostaDto {
    const consumo = calcularConsumoPacote(pacote.sessoesContratadas, statusDasConsultas);
    const validadeEm = pacote.validadeEm ? new Date(pacote.validadeEm) : undefined;

    return {
      id: pacote.id,
      pacienteId: pacote.pacienteId,
      pacienteNome,
      profissionalId: pacote.profissionalId,
      titulo: pacote.titulo,
      sessoesContratadas: consumo.contratadas,
      sessoesConsumidas: consumo.consumidas,
      sessoesReservadas: consumo.reservadas,
      sessoesDisponiveis: consumo.disponiveis,
      valorTotalCentavos: pacote.valorTotalCentavos ?? 0,
      formaPagamento: pacote.formaPagamento,
      statusPagamento: pacote.statusPagamento ?? 'pendente',
      pagoEm: pacote.pagoEm,
      validadeEm: validadeEm?.toISOString().slice(0, 10),
      vencido: pacoteVencido(validadeEm, new Date()),
      canceladoEm: pacote.canceladoEm,
      criadoEm: pacote.criadoEm
    };
  }

  private dataValida(valor: string): Date {
    const data = new Date(valor);
    if (Number.isNaN(data.getTime())) throw new BadRequestException('Data invalida.');
    return data;
  }
}
