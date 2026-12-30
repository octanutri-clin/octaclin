import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { MENSAGEM_ESCRITA_FICHA_BLOQUEADA } from '../../pacientes/aplicacao/ciclo-vida-escrita-clinica';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import { PacoteSessaoOrm } from '../infraestrutura/pacote-sessao.orm';
import { ServicoFinanceiroAgenda } from './servico-financeiro-agenda';

const colaborador: UsuarioAutenticado = {
  usuarioId: 'usuario-1',
  tenantId: 'tenant-1',
  papel: 'Collaborator',
  emailHash: 'hash',
  permissoes: []
};

const profissionalLogado: UsuarioAutenticado = { ...colaborador, papel: 'Professional' };

const criptografia = {
  criptografar: jest.fn((valor: string) => Buffer.from(valor, 'utf8')),
  descriptografar: jest.fn((valor: Buffer) => valor.toString('utf8')),
  gerarCodigoPagador: jest.fn((tenantId: string, pacienteId: string) => `codigo:${tenantId}:${pacienteId}`)
};

function consulta(sobrescrever: Partial<AgendaConsultaOrm> = {}): AgendaConsultaOrm {
  return {
    id: 'consulta-1',
    tenantId: 'tenant-1',
    pacienteId: 'paciente-1',
    profissionalId: 'profissional-1',
    status: 'concluida',
    statusPagamento: 'pendente',
    valorCentavos: 0,
    inicioEm: new Date('2026-08-04T13:00:00.000Z'),
    fimEm: new Date('2026-08-04T14:00:00.000Z'),
    payload: {},
    ...sobrescrever
  } as AgendaConsultaOrm;
}

function montarServico(opcoes: {
  consulta?: AgendaConsultaOrm | null;
  consultas?: Partial<AgendaConsultaOrm>[];
  consultasPeriodoAnterior?: Partial<AgendaConsultaOrm>[];
  pacote?: Partial<PacoteSessaoOrm> | null;
  pacotes?: Partial<PacoteSessaoOrm>[];
  pacotesPeriodoAnterior?: Partial<PacoteSessaoOrm>[];
  profissionalDoUsuario?: unknown;
  paciente?: unknown;
} = {}) {
  const salvarConsulta = jest.fn(async (dados: AgendaConsultaOrm) => dados);
  const salvarPacote = jest.fn(async (dados: Record<string, unknown>) => ({
    id: 'pacote-1',
    criadoEm: new Date('2026-08-01T12:00:00.000Z'),
    ...dados
  }));
  const buscasPaciente = jest.fn();
  const buscasConsulta = jest.fn();
  const buscasPacote = jest.fn();
  let filtroConsultas: Record<string, unknown> = {};
  let filtroPacotes: Record<string, unknown> = {};
  let numeroBuscaConsultas = 0;
  let numeroBuscaPacotes = 0;

  const gerenciador = {
    // Leituras agregadas do relatorio: uma linha por consulta e um grupo valido de um elemento.
    query: jest.fn(async (sql: string, [, , , profissionalId, pacienteId]: unknown[]) => {
      if (sql.includes('from agenda_consultas')) {
        filtroConsultas = { profissionalId, pacienteId };
        const origem = numeroBuscaConsultas++ === 0 ? opcoes.consultas : opcoes.consultasPeriodoAnterior;
        return (origem ?? []).map((linha) => ({
          profissionalId: linha.profissionalId, status: linha.status, statusPagamento: linha.statusPagamento,
          quantidade: 1, valorCentavos: String(linha.valorCentavos)
        }));
      }
      filtroPacotes = { profissionalId, pacienteId };
      const origem = numeroBuscaPacotes++ === 0 ? opcoes.pacotes : opcoes.pacotesPeriodoAnterior;
      return (origem ?? []).map((linha) => ({ statusPagamento: linha.statusPagamento, valorCentavos: String(linha.valorTotalCentavos) }));
    }),
    getRepository: jest.fn((entidade: unknown) => {
      if (entidade === AgendaConsultaOrm) {
        return {
          findOne: jest.fn(async (criterios: unknown) => {
            buscasConsulta(criterios);
            return opcoes.consulta === undefined ? consulta() : opcoes.consulta;
          }),
          find: jest.fn(async () => opcoes.consultas ?? []),
          save: salvarConsulta
        };
      }
      if (entidade === PacoteSessaoOrm) {
        return {
          findOne: jest.fn(async (criterios: unknown) => {
            buscasPacote(criterios);
            return opcoes.pacote ?? null;
          }),
          find: jest.fn(async () => opcoes.pacotes ?? []),
          create: jest.fn((dados: Record<string, unknown>) => dados),
          save: salvarPacote
        };
      }
      if (entidade === ProfissionalOrm) {
        return {
          findOne: jest.fn(async () => opcoes.profissionalDoUsuario ?? null),
          find: jest.fn(async () => [
            {
              id: 'profissional-1',
              tenantId: 'tenant-1',
              nomeCriptografado: Buffer.from('Dra. Carla Lima', 'utf8')
            }
          ])
        };
      }
      if (entidade === PacienteOrm) {
        return {
          findOne: jest.fn(async (criterios: unknown) => {
            buscasPaciente(criterios);
            return opcoes.paciente === undefined
              ? {
                  id: 'paciente-1',
                  tenantId: 'tenant-1',
                  profissionalResponsavelId: 'profissional-1',
                  statusCicloVida: 'ACTIVE',
                  nomeCriptografado: Buffer.from('Ana Souza', 'utf8')
                }
              : opcoes.paciente;
          }),
          find: jest.fn(async () => [
            { id: 'paciente-1', nomeCriptografado: Buffer.from('Ana Souza', 'utf8') }
          ])
        };
      }
      return { find: jest.fn(async () => []), findOne: jest.fn(async () => null) };
    })
  };

  const executorTenant = {
    executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
      operacao(gerenciador)
    )
  };
  const servicoAgenda = { mapearRespostaAtual: jest.fn(async (_gerenciador: unknown, registro: AgendaConsultaOrm) => registro) };

  return {
    servico: new ServicoFinanceiroAgenda(
      executorTenant as never,
      criptografia as never,
      servicoAgenda as never
    ),
    executorTenant,
    salvarConsulta,
    salvarPacote,
    buscasPaciente,
    buscasConsulta,
    buscasPacote,
    filtroConsultas: () => filtroConsultas,
    filtroPacotes: () => filtroPacotes
  };
}

describe('ServicoFinanceiroAgenda', () => {
  describe('registro de pagamento', () => {
    it('deve gravar valor, forma e data quando a consulta e marcada como paga', async () => {
      const { servico, salvarConsulta } = montarServico();

      await servico.registrarPagamento(
        'tenant-1',
        'consulta-1',
        { statusPagamento: 'pago', valorCentavos: 18000, formaPagamento: 'pix' },
        colaborador
      );

      const salva = salvarConsulta.mock.calls[0][0];
      expect(salva.valorCentavos).toBe(18000);
      expect(salva.formaPagamento).toBe('pix');
      expect(salva.pagoEm).toBeInstanceOf(Date);
    });

    it('deve recusar pagamento de consulta cancelada', async () => {
      const { servico } = montarServico({ consulta: consulta({ status: 'cancelada' }) });

      await expect(
        servico.registrarPagamento(
          'tenant-1',
          'consulta-1',
          { statusPagamento: 'pago', valorCentavos: 18000, formaPagamento: 'pix' },
          colaborador
        )
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('deve recusar marcar como paga sem valor ou sem forma de pagamento', async () => {
      const semValor = montarServico();
      await expect(
        semValor.servico.registrarPagamento(
          'tenant-1',
          'consulta-1',
          { statusPagamento: 'pago', formaPagamento: 'pix' },
          colaborador
        )
      ).rejects.toThrow('Informe o valor');

      const semForma = montarServico();
      await expect(
        semForma.servico.registrarPagamento(
          'tenant-1',
          'consulta-1',
          { statusPagamento: 'pago', valorCentavos: 18000 },
          colaborador
        )
      ).rejects.toThrow('forma de pagamento');
    });

    it('deve limpar a data de pagamento ao voltar para pendente', async () => {
      const { servico, salvarConsulta } = montarServico({
        consulta: consulta({ statusPagamento: 'pago', valorCentavos: 18000, pagoEm: new Date() })
      });

      await servico.registrarPagamento('tenant-1', 'consulta-1', { statusPagamento: 'pendente' }, colaborador);

      expect(salvarConsulta.mock.calls[0][0].pagoEm).toBeUndefined();
    });

    it('deve recusar pagamento avulso em consulta de pacote', async () => {
      const { servico } = montarServico({ consulta: consulta({ pacoteId: 'pacote-1' }) });

      await expect(
        servico.registrarPagamento(
          'tenant-1',
          'consulta-1',
          { statusPagamento: 'pago', valorCentavos: 18000, formaPagamento: 'pix' },
          colaborador
        )
      ).rejects.toThrow('paga no pacote');
    });

    it('deve manter o escopo do profissional na busca da consulta', async () => {
      const { servico } = montarServico({
        consulta: null,
        profissionalDoUsuario: { id: 'profissional-9', tenantId: 'tenant-1' }
      });

      await expect(
        servico.registrarPagamento('tenant-1', 'consulta-1', { statusPagamento: 'isento' }, profissionalLogado)
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('CV-02b lote 2: escritas financeiras respeitam o ciclo de vida da ficha', () => {
    const fichaPendente = { id: 'paciente-1', tenantId: 'tenant-1', statusCicloVida: 'DELETION_PENDING' };
    const pagamento = { statusPagamento: 'pago' as const, valorCentavos: 18000, formaPagamento: 'pix' as const };
    const naoDeleted = expect.objectContaining({ _type: 'not', _value: 'DELETED' });

    it('registrar pagamento: DELETION_PENDING responde 409 sem gravar', async () => {
      const { servico, salvarConsulta } = montarServico({ paciente: fichaPendente });
      await expect(servico.registrarPagamento('tenant-1', 'consulta-1', pagamento, colaborador)).rejects.toThrow(
        new ConflictException(MENSAGEM_ESCRITA_FICHA_BLOQUEADA)
      );
      expect(salvarConsulta).not.toHaveBeenCalled();
    });

    it('registrar pagamento: ficha DELETED (filtrada) responde o 404 da consulta sem gravar', async () => {
      const { servico, salvarConsulta, buscasPaciente } = montarServico({ paciente: null });
      await expect(servico.registrarPagamento('tenant-1', 'consulta-1', pagamento, colaborador)).rejects.toThrow(
        new NotFoundException('Consulta nao encontrada.')
      );
      expect(buscasPaciente).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ statusCicloVida: naoDeleted }), lock: { mode: 'pessimistic_read' } })
      );
      expect(salvarConsulta).not.toHaveBeenCalled();
    });

    it('registrar pagamento: trava a ficha antes da consulta', async () => {
      const { servico, buscasPaciente, buscasConsulta } = montarServico();
      await servico.registrarPagamento('tenant-1', 'consulta-1', pagamento, colaborador);
      const ficha = buscasPaciente.mock.invocationCallOrder[0];
      const travada = buscasConsulta.mock.calls.findIndex(
        ([criterios]) => (criterios as { lock?: { mode?: string } }).lock?.mode === 'pessimistic_write'
      );
      expect(travada).toBeGreaterThanOrEqual(0);
      expect(ficha).toBeLessThan(buscasConsulta.mock.invocationCallOrder[travada]);
    });

    it('criar pacote: trava a ficha sem DELETED; DELETION_PENDING responde 409 e DELETED 404, sem gravar', async () => {
      const dados = { pacienteId: 'paciente-1', titulo: 'Pacote', sessoesContratadas: 5 };
      const pendente = montarServico({ paciente: fichaPendente });
      await expect(pendente.servico.criarPacote('tenant-1', dados, colaborador)).rejects.toThrow(
        new ConflictException(MENSAGEM_ESCRITA_FICHA_BLOQUEADA)
      );
      expect(pendente.salvarPacote).not.toHaveBeenCalled();
      expect(pendente.buscasPaciente).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ statusCicloVida: naoDeleted }), lock: { mode: 'pessimistic_read' } })
      );

      const eliminada = montarServico({ paciente: null });
      await expect(eliminada.servico.criarPacote('tenant-1', dados, colaborador)).rejects.toThrow(
        new NotFoundException('Paciente nao encontrado.')
      );
      expect(eliminada.salvarPacote).not.toHaveBeenCalled();
    });

    it('cancelar pacote: DELETION_PENDING responde 409 e DELETED 404, sem gravar; trava a ficha antes do pacote', async () => {
      const pacote = { id: 'pacote-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', profissionalId: 'profissional-1', sessoesContratadas: 5 };
      const pendente = montarServico({ pacote, paciente: fichaPendente });
      await expect(pendente.servico.cancelarPacote('tenant-1', 'pacote-1', colaborador)).rejects.toThrow(
        new ConflictException(MENSAGEM_ESCRITA_FICHA_BLOQUEADA)
      );
      expect(pendente.salvarPacote).not.toHaveBeenCalled();

      const eliminada = montarServico({ pacote, paciente: null });
      await expect(eliminada.servico.cancelarPacote('tenant-1', 'pacote-1', colaborador)).rejects.toThrow(
        new NotFoundException('Pacote nao encontrado.')
      );
      expect(eliminada.salvarPacote).not.toHaveBeenCalled();

      const ativo = montarServico({ pacote });
      await ativo.servico.cancelarPacote('tenant-1', 'pacote-1', colaborador);
      const travado = ativo.buscasPacote.mock.calls.findIndex(
        ([criterios]) => (criterios as { lock?: { mode?: string } }).lock?.mode === 'pessimistic_write'
      );
      expect(travado).toBeGreaterThanOrEqual(0);
      expect(ativo.buscasPaciente.mock.invocationCallOrder[0]).toBeLessThan(ativo.buscasPacote.mock.invocationCallOrder[travado]);
    });
  });

  describe('recebimentos do periodo', () => {
    it('lê consultas e registros financeiros na mesma foto do banco', async () => {
      const { servico, executorTenant } = montarServico();
      await servico.resumoRecebimentos('tenant-1', { inicioEm: '2026-08-01T00:00:00Z', fimEm: '2026-08-31T00:00:00Z' }, colaborador);
      expect(executorTenant.executar).toHaveBeenCalledWith('tenant-1', expect.any(Function), 'REPEATABLE READ');
    });

    it('deve fechar o periodo com recebido, pendente e quebra por profissional', async () => {
      const { servico } = montarServico({
        consultas: [
          consulta({ statusPagamento: 'pago', valorCentavos: 18000 }),
          consulta({ statusPagamento: 'pendente', valorCentavos: 15000 }),
          consulta({ status: 'cancelada', statusPagamento: 'pendente', valorCentavos: 99900 })
        ],
        pacotes: [
          { statusPagamento: 'pago', valorTotalCentavos: 150000 },
          { statusPagamento: 'pendente', valorTotalCentavos: 90000 }
        ]
      });

      const resumo = await servico.resumoRecebimentos(
        'tenant-1',
        { inicioEm: '2026-08-01T00:00:00.000Z', fimEm: '2026-08-31T23:59:59.000Z' },
        colaborador
      );

      expect(resumo.recebidoCentavos).toBe(18000);
      expect(resumo.pendenteCentavos).toBe(15000);
      expect(resumo.consultas).toBe(2);
      // Pacote sai em linha propria: somar junto contaria o atendimento duas vezes.
      expect(resumo.pacotesRecebidoCentavos).toBe(150000);
      expect(resumo.pacotesPendenteCentavos).toBe(90000);
      expect(resumo.performance).toEqual({
        totalConsultas: 3,
        concluidas: 2,
        faltas: 0,
        canceladas: 1,
        taxaComparecimentoPercentual: 100,
        taxaFaltaPercentual: 0,
        taxaCancelamentoPercentual: 33.3,
        ticketMedioRecebidoCentavos: 18000
      });
      expect(resumo.porProfissional).toEqual([
        {
          profissionalId: 'profissional-1',
          profissionalNome: 'Dra. Carla Lima',
          consultas: 2,
          recebidoCentavos: 18000,
          pendenteCentavos: 15000,
          isentas: 0,
          performance: resumo.performance
        }
      ]);
    });

    it('deve calcular a performance de cada profissional separadamente, com as mesmas formulas do consolidado', async () => {
      const { servico } = montarServico({
        consultas: [
          // profissional-1: duas concluidas e uma falta -> comparecimento 66.7%.
          consulta({ profissionalId: 'profissional-1', status: 'concluida', statusPagamento: 'pago', valorCentavos: 20000 }),
          consulta({
            id: 'consulta-2',
            profissionalId: 'profissional-1',
            status: 'concluida',
            statusPagamento: 'pago',
            valorCentavos: 10000
          }),
          consulta({ id: 'consulta-3', profissionalId: 'profissional-1', status: 'falta', valorCentavos: 0 }),
          // profissional-2: uma concluida paga e uma cancelada -> comparecimento 100%, cancelamento 50%.
          consulta({
            id: 'consulta-4',
            profissionalId: 'profissional-2',
            status: 'concluida',
            statusPagamento: 'pago',
            valorCentavos: 30000
          }),
          consulta({ id: 'consulta-5', profissionalId: 'profissional-2', status: 'cancelada', valorCentavos: 99900 })
        ]
      });

      const resumo = await servico.resumoRecebimentos(
        'tenant-1',
        { inicioEm: '2026-08-01T00:00:00.000Z', fimEm: '2026-08-31T23:59:59.000Z' },
        colaborador
      );

      const performancePorId = new Map(resumo.porProfissional.map((linha) => [linha.profissionalId, linha]));

      expect(performancePorId.get('profissional-1')?.performance).toEqual({
        totalConsultas: 3,
        concluidas: 2,
        faltas: 1,
        canceladas: 0,
        taxaComparecimentoPercentual: 66.7,
        taxaFaltaPercentual: 33.3,
        taxaCancelamentoPercentual: 0,
        ticketMedioRecebidoCentavos: 15000
      });
      expect(performancePorId.get('profissional-2')?.performance).toEqual({
        totalConsultas: 2,
        concluidas: 1,
        faltas: 0,
        canceladas: 1,
        taxaComparecimentoPercentual: 100,
        taxaFaltaPercentual: 0,
        taxaCancelamentoPercentual: 50,
        ticketMedioRecebidoCentavos: 30000
      });
      // O consolidado nao e a soma ingenua dos dois: continua vindo do mesmo
      // calculo sobre todas as consultas do periodo, independente da quebra.
      expect(resumo.performance.totalConsultas).toBe(5);
    });

    it('deve ignorar o filtro de profissional pedido e usar o escopo do usuario Professional', async () => {
      const { servico, filtroConsultas } = montarServico({
        profissionalDoUsuario: { id: 'profissional-7', tenantId: 'tenant-1' }
      });

      await servico.resumoRecebimentos(
        'tenant-1',
        {
          inicioEm: '2026-08-01T00:00:00.000Z',
          fimEm: '2026-08-31T23:59:59.000Z',
          profissionalId: 'profissional-outro'
        },
        profissionalLogado
      );

      expect(filtroConsultas().profissionalId).toBe('profissional-7');
    });

    it('exporta CSV com o mesmo consolidado e a mesma quebra por profissional do resumo', async () => {
      const { servico } = montarServico({
        consultas: [
          consulta({ statusPagamento: 'pago', valorCentavos: 18000 }),
          consulta({ statusPagamento: 'pendente', valorCentavos: 15000 }),
          consulta({ status: 'cancelada', statusPagamento: 'pendente', valorCentavos: 99900 })
        ]
      });

      const csv = await servico.exportarRecebimentosCsv(
        'tenant-1',
        { inicioEm: '2026-08-01T00:00:00.000Z', fimEm: '2026-08-31T23:59:59.000Z' },
        colaborador
      );

      expect(csv).toBe(
        'profissional,consultas,recebidoCentavos,pendenteCentavos,isentas,totalConsultasPeriodo,concluidas,faltas,canceladas,taxaComparecimentoPercentual,taxaFaltaPercentual,taxaCancelamentoPercentual,ticketMedioRecebidoCentavos\n' +
          'Dra. Carla Lima,2,18000,15000,0,3,2,0,1,100,0,33.3,18000\n' +
          'Consolidado,2,18000,15000,0,3,2,0,1,100,0,33.3,18000\n'
      );
    });

    it('exportacao respeita o mesmo escopo do usuario Professional que o resumo', async () => {
      const { servico, filtroConsultas } = montarServico({
        profissionalDoUsuario: { id: 'profissional-7', tenantId: 'tenant-1' }
      });

      await servico.exportarRecebimentosCsv(
        'tenant-1',
        {
          inicioEm: '2026-08-01T00:00:00.000Z',
          fimEm: '2026-08-31T23:59:59.000Z',
          profissionalId: 'profissional-outro'
        },
        profissionalLogado
      );

      expect(filtroConsultas().profissionalId).toBe('profissional-7');
    });

    it('deve comparar com uma janela anterior de mesma duracao sem sobrepor os limites', async () => {
      const { servico } = montarServico({
        consultas: [
          consulta({ status: 'concluida', statusPagamento: 'pago', valorCentavos: 20000 }),
          consulta({ id: 'consulta-2', status: 'falta', statusPagamento: 'pendente', valorCentavos: 12000 })
        ],
        consultasPeriodoAnterior: [
          consulta({ id: 'consulta-anterior-1', status: 'concluida', statusPagamento: 'pago', valorCentavos: 15000 }),
          consulta({ id: 'consulta-anterior-2', status: 'cancelada', statusPagamento: 'pago', valorCentavos: 99900 })
        ],
        pacotes: [{ statusPagamento: 'pago', valorTotalCentavos: 50000 }],
        pacotesPeriodoAnterior: [{ statusPagamento: 'pago', valorTotalCentavos: 30000 }]
      });

      const resumo = await servico.resumoRecebimentos(
        'tenant-1',
        { inicioEm: '2026-08-01T00:00:00.000Z', fimEm: '2026-08-31T23:59:59.999Z' },
        colaborador
      );

      expect(resumo.comparacaoPeriodoAnterior).toEqual({
        inicioEm: '2026-07-01T00:00:00.000Z',
        fimEm: '2026-07-31T23:59:59.999Z',
        consultas: 1,
        recebidoCentavos: 15000,
        pendenteCentavos: 0,
        isentas: 0,
        pacotesRecebidoCentavos: 30000,
        pacotesPendenteCentavos: 0,
        performance: {
          totalConsultas: 2,
          concluidas: 1,
          faltas: 0,
          canceladas: 1,
          taxaComparecimentoPercentual: 100,
          taxaFaltaPercentual: 0,
          taxaCancelamentoPercentual: 50,
          ticketMedioRecebidoCentavos: 15000
        }
      });
    });

    it('deve filtrar consultas e pacotes pelo paciente do deep link financeiro', async () => {
      const { servico, filtroConsultas, filtroPacotes } = montarServico();

      await servico.resumoRecebimentos(
        'tenant-1',
        {
          inicioEm: '2026-08-01T00:00:00.000Z',
          fimEm: '2026-08-31T23:59:59.000Z',
          pacienteId: 'paciente-1'
        },
        colaborador
      );

      expect(filtroConsultas().pacienteId).toBe('paciente-1');
      expect(filtroPacotes().pacienteId).toBe('paciente-1');
    });

    it('deve recusar periodo invertido e periodo maior que o teto', async () => {
      const { servico } = montarServico();

      await expect(
        servico.resumoRecebimentos(
          'tenant-1',
          { inicioEm: '2026-08-31T00:00:00.000Z', fimEm: '2026-08-01T00:00:00.000Z' },
          colaborador
        )
      ).rejects.toThrow('posterior');

      await expect(
        servico.resumoRecebimentos(
          'tenant-1',
          { inicioEm: '2020-01-01T00:00:00.000Z', fimEm: '2026-08-01T00:00:00.000Z' },
          colaborador
        )
      ).rejects.toThrow('Periodo maximo');
    });
  });

  describe('pacote de sessoes', () => {
    it('deve criar pacote pago com data de pagamento', async () => {
      const { servico } = montarServico();

      const pacote = await servico.criarPacote(
        'tenant-1',
        {
          pacienteId: 'paciente-1',
          titulo: 'Pacote 10 consultas',
          sessoesContratadas: 10,
          valorTotalCentavos: 150000,
          formaPagamento: 'pix',
          statusPagamento: 'pago'
        },
        colaborador
      );

      expect(pacote.sessoesDisponiveis).toBe(10);
      expect(pacote.pagoEm).toBeInstanceOf(Date);
      expect(pacote.pacienteNome).toBe('Ana Souza');
    });

    it('deve recusar pacote pago sem valor e validade no passado', async () => {
      const { servico } = montarServico();

      await expect(
        servico.criarPacote(
          'tenant-1',
          { pacienteId: 'paciente-1', titulo: 'Pacote', sessoesContratadas: 5, statusPagamento: 'pago' },
          colaborador
        )
      ).rejects.toThrow('valor total');

      await expect(
        servico.criarPacote(
          'tenant-1',
          {
            pacienteId: 'paciente-1',
            titulo: 'Pacote',
            sessoesContratadas: 5,
            validadeEm: '2020-01-01T00:00:00.000Z'
          },
          colaborador
        )
      ).rejects.toThrow('passado');
    });

    it('deve recusar pacote para paciente fora do escopo do profissional', async () => {
      const { servico } = montarServico({
        paciente: null,
        profissionalDoUsuario: { id: 'profissional-7', tenantId: 'tenant-1' }
      });

      await expect(
        servico.criarPacote(
          'tenant-1',
          { pacienteId: 'paciente-1', titulo: 'Pacote', sessoesContratadas: 5 },
          profissionalLogado
        )
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('deve devolver o consumo real do pacote na listagem', async () => {
      const { servico } = montarServico({
        pacotes: [
          {
            id: 'pacote-1',
            tenantId: 'tenant-1',
            pacienteId: 'paciente-1',
            titulo: 'Pacote 10 consultas',
            sessoesContratadas: 10,
            valorTotalCentavos: 150000,
            statusPagamento: 'pago',
            criadoEm: new Date('2026-08-01T12:00:00.000Z')
          }
        ],
        consultas: [
          { pacoteId: 'pacote-1', status: 'concluida' },
          { pacoteId: 'pacote-1', status: 'falta' },
          { pacoteId: 'pacote-1', status: 'cancelada' },
          { pacoteId: 'pacote-1', status: 'agendada' }
        ]
      });

      const [pacote] = await servico.listarPacotes('tenant-1', colaborador);

      expect(pacote.sessoesConsumidas).toBe(2);
      expect(pacote.sessoesReservadas).toBe(1);
      expect(pacote.sessoesDisponiveis).toBe(7);
    });
  });
});
