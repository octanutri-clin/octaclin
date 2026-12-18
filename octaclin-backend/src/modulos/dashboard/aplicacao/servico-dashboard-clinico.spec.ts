import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { EntityManager, FindOperator, In } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { AgendaConsultaOrm } from '../../agenda/infraestrutura/agenda-consulta.orm';
import { AgendaSolicitacaoOrm } from '../../agenda/infraestrutura/agenda-solicitacao.orm';
import { MensagemNotificacaoOrm } from '../../comunicacoes/infraestrutura/mensagem-notificacao.orm';
import { AcompanhamentoTarefaOrm } from '../../pacientes/infraestrutura/acompanhamento-tarefa.orm';
import { CondutaTerapeuticaOrm } from '../../pacientes/infraestrutura/conduta-terapeutica.orm';
import { CondutaTerapeuticaVersaoOrm } from '../../pacientes/infraestrutura/conduta-terapeutica-versao.orm';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { EnvioQuestionarioOrm } from '../../questionarios/infraestrutura/envio-questionario.orm';
import { ServicoDashboardClinico } from './servico-dashboard-clinico';
import { DashboardAlertaOcultoOrm } from '../infraestrutura/dashboard-alerta-oculto.orm';

type RegistroTeste =
  | PacienteOrm
  | ProfissionalOrm
  | AgendaConsultaOrm
  | AcompanhamentoTarefaOrm
  | CondutaTerapeuticaOrm
  | CondutaTerapeuticaVersaoOrm
  | EnvioQuestionarioOrm
  | AgendaSolicitacaoOrm
  | MensagemNotificacaoOrm
  | DashboardAlertaOcultoOrm;

const AGORA = new Date('2026-07-27T15:00:00.000Z');
const DIA = 24 * 60 * 60 * 1000;
const TIMEZONE_ANTERIOR = process.env.GOOGLE_CALENDAR_TIMEZONE;

function diasAntes(dias: number): Date {
  return new Date(AGORA.getTime() - dias * DIA);
}

function usuario(papel: UsuarioAutenticado['papel'], usuarioId: string): UsuarioAutenticado {
  return {
    usuarioId,
    tenantId: 'tenant-1',
    papel,
    emailHash: 'hash',
    permissoes: ['dashboard.ler']
  };
}

function profissional(id: string, usuarioId: string, tenantId = 'tenant-1'): ProfissionalOrm {
  return {
    id,
    tenantId,
    usuarioId,
    nomeCriptografado: Buffer.from(`nome-${id}`),
    criadoEm: diasAntes(200),
    atualizadoEm: diasAntes(1)
  };
}

function paciente(
  id: string,
  profissionalResponsavelId: string,
  criadoHaDias: number,
  opcoes: Partial<PacienteOrm> = {}
): PacienteOrm {
  return {
    id,
    tenantId: 'tenant-1',
    profissionalResponsavelId,
    nomeCriptografado: Buffer.from(`nome-${id}`),
    buscaHashes: [],
    statusAdesao: 'em_acompanhamento',
    scoreRisco: '10',
    criadoEm: diasAntes(criadoHaDias),
    atualizadoEm: diasAntes(1),
    ...opcoes
  };
}

function consulta(
  id: string,
  pacienteId: string,
  profissionalId: string,
  status: AgendaConsultaOrm['status'],
  inicioEm: Date,
  tenantId = 'tenant-1'
): AgendaConsultaOrm {
  return {
    id,
    tenantId,
    pacienteId,
    profissionalId,
    titulo: 'Consulta',
    inicioEm,
    fimEm: new Date(inicioEm.getTime() + 60 * 60 * 1000),
    timezone: 'America/Sao_Paulo',
    modalidade: 'presencial',
    status,
    valorCentavos: 0,
    statusPagamento: 'pendente',
    notificacoes: {},
    payload: {},
    criadoEm: diasAntes(100),
    atualizadoEm: diasAntes(1)
  };
}

function condutaTerapeutica(
  id: string,
  pacienteId: string,
  profissionalId: string,
  opcoes: Partial<CondutaTerapeuticaOrm> = {}
): CondutaTerapeuticaOrm {
  return {
    id,
    tenantId: 'tenant-1',
    pacienteId,
    profissionalId,
    tipo: 'meta',
    criadoEm: diasAntes(30),
    atualizadoEm: diasAntes(30),
    ...opcoes
  };
}

function condutaVersaoPublicada(
  id: string,
  condutaTerapeuticaId: string,
  validadeFim: string,
  opcoes: Partial<CondutaTerapeuticaVersaoOrm> = {}
): CondutaTerapeuticaVersaoOrm {
  return {
    id,
    tenantId: 'tenant-1',
    condutaTerapeuticaId,
    numero: 1,
    tituloCriptografado: Buffer.from('titulo'),
    conteudoCriptografado: Buffer.from('conteudo'),
    validadeFim,
    criadoPorUsuarioId: 'usuario-1',
    publicadaEm: diasAntes(20),
    criadoEm: diasAntes(20),
    atualizadoEm: diasAntes(20),
    ...opcoes
  };
}

describe('ServicoDashboardClinico', () => {
  let servico: ServicoDashboardClinico;
  let registros: Map<Function, RegistroTeste[]>;
  let buscarPaciente: jest.Mock;
  let buscarMensagem: jest.Mock;
  let salvarOcultacao: jest.Mock;
  let executarExecutor: jest.Mock;

  const profissionalUm = usuario('Professional', 'usuario-1');
  const superAdmin = usuario('SuperAdmin', 'usuario-admin');

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(AGORA);
    process.env.GOOGLE_CALENDAR_TIMEZONE = 'America/Sao_Paulo';
    salvarOcultacao = jest.fn(async (valor: DashboardAlertaOcultoOrm) => valor);

    registros = new Map<Function, RegistroTeste[]>([
      [
        ProfissionalOrm,
        [profissional('profissional-1', 'usuario-1'), profissional('profissional-2', 'usuario-2'), profissional('profissional-x', 'usuario-x', 'tenant-2')]
      ],
      [
        PacienteOrm,
        [
          paciente('paciente-risco', 'profissional-1', 120, { statusAdesao: 'risco', scoreRisco: '90' }),
          paciente('paciente-60', 'profissional-1', 150),
          paciente('paciente-90', 'profissional-1', 180),
          paciente('paciente-pausado', 'profissional-1', 180, { statusAdesao: 'inativo' }),
          paciente('paciente-outro', 'profissional-2', 180, { statusAdesao: 'risco', scoreRisco: '99' }),
          paciente('paciente-outro-tenant', 'profissional-1', 180, { tenantId: 'tenant-2' })
        ]
      ],
      [
        AgendaConsultaOrm,
        [
          consulta('concluida-risco', 'paciente-risco', 'profissional-1', 'concluida', diasAntes(35)),
          consulta('concluida-60', 'paciente-60', 'profissional-1', 'concluida', diasAntes(65)),
          consulta('concluida-90', 'paciente-90', 'profissional-1', 'concluida', diasAntes(95)),
          consulta('hoje-1', 'paciente-risco', 'profissional-1', 'agendada', new Date('2026-07-27T17:00:00.000Z')),
          consulta('hoje-outro', 'paciente-outro', 'profissional-2', 'agendada', new Date('2026-07-27T18:00:00.000Z')),
          consulta('hoje-outro-tenant', 'paciente-outro-tenant', 'profissional-1', 'agendada', new Date('2026-07-27T19:00:00.000Z'), 'tenant-2')
        ]
      ],
      [CondutaTerapeuticaOrm, []],
      [CondutaTerapeuticaVersaoOrm, []],
      [
        AcompanhamentoTarefaOrm,
        [
          {
            id: 'tarefa-1',
            tenantId: 'tenant-1',
            pacienteId: 'paciente-60',
            profissionalId: 'usuario-1',
            titulo: 'Retornar paciente',
            categoria: 'tarefa',
            prioridade: 'alta',
            status: 'pendente',
            vencimentoEm: diasAntes(2),
            criadoEm: diasAntes(10),
            atualizadoEm: diasAntes(2)
          },
          {
            id: 'tarefa-outro',
            tenantId: 'tenant-1',
            pacienteId: 'paciente-outro',
            profissionalId: 'usuario-2',
            titulo: 'Outro profissional',
            categoria: 'tarefa',
            prioridade: 'alta',
            status: 'pendente',
            vencimentoEm: diasAntes(3),
            criadoEm: diasAntes(10),
            atualizadoEm: diasAntes(2)
          }
        ]
      ],
      [
        EnvioQuestionarioOrm,
        [
          {
            id: 'envio-1',
            tenantId: 'tenant-1',
            questionarioId: 'questionario-1',
            pacienteId: 'paciente-90',
            status: 'respondido',
            respondidoEm: diasAntes(1)
          },
          {
            id: 'envio-outro',
            tenantId: 'tenant-1',
            questionarioId: 'questionario-1',
            pacienteId: 'paciente-outro',
            status: 'respondido',
            respondidoEm: diasAntes(1)
          }
        ]
      ],
      [
        AgendaSolicitacaoOrm,
        [
          {
            id: 'solicitacao-1',
            tenantId: 'tenant-1',
            profissionalId: 'profissional-1',
            inicioEm: new Date('2026-07-28T13:00:00.000Z'),
            fimEm: new Date('2026-07-28T14:00:00.000Z'),
            nomeCriptografado: Buffer.from('nome-solicitante'),
            contatoCriptografado: Buffer.from('contato'),
            status: 'pendente',
            expiraEm: new Date('2026-07-28T12:00:00.000Z'),
            criadoEm: diasAntes(1),
            atualizadoEm: diasAntes(1)
          }
        ]
      ],
      [
        MensagemNotificacaoOrm,
        [
          {
            id: 'mensagem-1',
            tenantId: 'tenant-1',
            pacienteId: 'paciente-risco',
            status: 'falhou',
            payload: { texto: 'nao deve sair no resumo' },
            erro: 'segredo tecnico',
            criadoEm: diasAntes(1)
          },
          {
            id: 'mensagem-outro',
            tenantId: 'tenant-1',
            pacienteId: 'paciente-outro',
            status: 'recebido',
            payload: { texto: 'outro profissional' },
            criadoEm: diasAntes(1)
          }
        ]
      ],
      [
        DashboardAlertaOcultoOrm,
        [
          {
            id: 'oculto-1',
            tenantId: 'tenant-1',
            usuarioId: 'usuario-1',
            alertaId: 'tarefa_vencida:profissional-1:tarefa-1',
            ocultoAteEm: new Date('2026-07-28T15:00:00.000Z'),
            criadoEm: diasAntes(1),
            atualizadoEm: diasAntes(1)
          },
          {
            id: 'oculto-risco',
            tenantId: 'tenant-1',
            usuarioId: 'usuario-1',
            alertaId: 'sem_retorno_risco_alto:profissional-1:paciente-risco',
            ocultoAteEm: new Date('2026-07-28T15:00:00.000Z'),
            criadoEm: diasAntes(1),
            atualizadoEm: diasAntes(1)
          },
          {
            id: 'oculto-expirado',
            tenantId: 'tenant-1',
            usuarioId: 'usuario-1',
            alertaId: 'formulario_pendente:profissional-1:envio-1',
            ocultoAteEm: new Date('2026-07-26T15:00:00.000Z'),
            criadoEm: diasAntes(3),
            atualizadoEm: diasAntes(3)
          }
        ]
      ]
    ]);

    const criarBusca = (entidade: Function) => jest.fn(async ({ where }: { where: Record<string, unknown> }) =>
      registros.get(entidade)?.find((registro) => Object.entries(where).every(([chave, valor]) => {
        const campo = (registro as unknown as Record<string, unknown>)[chave];
        return valor instanceof FindOperator && valor.type === 'in' ? valor.value.includes(campo) : campo === valor;
      })));
    buscarPaciente = criarBusca(PacienteOrm);
    buscarMensagem = criarBusca(MensagemNotificacaoOrm);
    const buscas = new Map<Function, jest.Mock>([[PacienteOrm, buscarPaciente], [MensagemNotificacaoOrm, buscarMensagem]]);
    const gerenciador = {
      query: jest.fn(async (_sql: string, parametros: [string, string[]]) =>
        parametros[1].includes('paciente-risco')
          ? [{
              paciente_id: 'paciente-risco', score: 75, faixa: 'alta',
              override_faixa: null, override_expira_em: null,
              calculado_em: diasAntes(1), possui_calculo: true
            }]
          : []
      ),
      getRepository: jest.fn((entidade: Function) => {
        const dados = registros.get(entidade) ?? [];
        return {
          find: jest.fn(async () => [...dados]),
          findOne: buscas.get(entidade) ?? criarBusca(entidade),
          create: jest.fn((valor: DashboardAlertaOcultoOrm) => valor),
          save: salvarOcultacao
        };
      })
    } as unknown as EntityManager;

    executarExecutor = jest.fn((_tenantId: string, operacao: (manager: EntityManager) => Promise<unknown>) => operacao(gerenciador));
    const executor = { executar: executarExecutor } as unknown as ExecutorTenant;
    const criptografia = {
      descriptografar: jest.fn((valor: Buffer) => valor.toString().replace(/^nome-/, ''))
    } as unknown as CriptografiaDadosSensiveis;

    servico = new ServicoDashboardClinico(executor, criptografia);
  });

  afterEach(() => {
    jest.useRealTimers();
    if (TIMEZONE_ANTERIOR === undefined) {
      delete process.env.GOOGLE_CALENDAR_TIMEZONE;
    } else {
      process.env.GOOGLE_CALENDAR_TIMEZONE = TIMEZONE_ANTERIOR;
    }
  });

  it('forca Professional ao proprio profissional e elimina dados de outro profissional e tenant', async () => {
    const resumo = await servico.obterResumo(
      'tenant-1',
      { periodo: 'hoje', profissionalId: 'profissional-2' },
      profissionalUm
    );

    expect(executarExecutor).toHaveBeenCalledWith('tenant-1', expect.any(Function), 'REPEATABLE READ');
    expect(resumo.contexto.profissionalId).toBe('profissional-1');
    expect(resumo.atendimentos.map((item) => item.id)).toEqual(['hoje-1']);
    expect(resumo.semRetorno.every((item) => item.profissionalId === 'profissional-1')).toBe(true);
    expect(resumo.semRetorno.map((item) => item.pacienteId)).not.toContain('paciente-outro');
    expect(resumo.comunicacoes).toEqual([
      expect.objectContaining({ id: 'mensagem-1', pacienteId: 'paciente-risco', status: 'falhou' })
    ]);
    expect(resumo.comunicacoes[0]).not.toHaveProperty('payload');
    expect(resumo.comunicacoes[0]).not.toHaveProperty('erro');
  });

  it('exige selecao explicita do SuperAdmin e permite selecionar profissional do tenant', async () => {
    const semSelecao = await servico.obterResumo('tenant-1', { periodo: 'hoje' }, superAdmin);
    expect(semSelecao.selecaoObrigatoria).toBe(true);
    expect(semSelecao.atendimentos).toEqual([]);

    const selecionado = await servico.obterResumo(
      'tenant-1',
      { periodo: 'sete_dias', profissionalId: 'profissional-2' },
      superAdmin
    );
    expect(selecionado.selecaoObrigatoria).toBe(false);
    expect(selecionado.contexto.profissionalId).toBe('profissional-2');
    expect(selecionado.atendimentos.map((item) => item.id)).toContain('hoje-outro');
    expect(selecionado.atendimentos.map((item) => item.id)).not.toContain('hoje-outro-tenant');
  });

  it('prioriza risco alto sem retorno, cria faixas 30/60/90+ e exclui paciente inativo', async () => {
    const resumo = await servico.obterResumo('tenant-1', { periodo: 'hoje' }, profissionalUm);

    expect(resumo.semRetorno.map((item) => [item.pacienteId, item.faixa])).toEqual([
      ['paciente-risco', '30'],
      ['paciente-90', '90+'],
      ['paciente-60', '60']
    ]);
    expect(resumo.semRetorno.find((item) => item.pacienteId === 'paciente-pausado')).toBeUndefined();
    expect(resumo.alertas[0]).toEqual(
      expect.objectContaining({
        id: 'sem_retorno_risco_alto:profissional-1:paciente-risco',
        tipo: 'sem_retorno_risco_alto',
        ocultavel: false
      })
    );
    expect(resumo.alertas.map((item) => item.tipo)).not.toContain('tarefa_vencida');
    expect(resumo.alertas.map((item) => item.tipo)).toContain('formulario_pendente');
  });

  it('CV-02b lote 3: ficha DELETED some do painel; DELETION_PENDING continua (leitura segue)', async () => {
    const pacientes = registros.get(PacienteOrm) as PacienteOrm[];
    pacientes.find((item) => item.id === 'paciente-risco')!.statusCicloVida = 'DELETED';
    pacientes.find((item) => item.id === 'paciente-90')!.statusCicloVida = 'DELETION_PENDING';

    const resumo = await servico.obterResumo('tenant-1', { periodo: 'hoje' }, profissionalUm);

    expect(resumo.semRetorno.map((item) => item.pacienteId)).toEqual(['paciente-90', 'paciente-60']);
    expect(resumo.atendimentos.map((item) => item.id)).not.toContain('hoje-1');
    expect(JSON.stringify(resumo)).not.toContain('paciente-risco');
  });

  it('CV-02b lote 3: nao oculta alerta de conduta de ficha DELETED', async () => {
    const profissionalUuid = '11111111-1111-4111-8111-111111111111';
    const pacienteUuid = '22222222-2222-4222-8222-222222222222';
    const condutaUuid = '33333333-3333-4333-8333-333333333333';
    (registros.get(ProfissionalOrm) as ProfissionalOrm[]).push(profissional(profissionalUuid, 'usuario-conduta-eliminada'));
    (registros.get(PacienteOrm) as PacienteOrm[]).push(paciente(pacienteUuid, profissionalUuid, 10, { statusCicloVida: 'DELETED' }));
    (registros.get(CondutaTerapeuticaOrm) as CondutaTerapeuticaOrm[]).push(condutaTerapeutica(condutaUuid, pacienteUuid, profissionalUuid));
    (registros.get(CondutaTerapeuticaVersaoOrm) as CondutaTerapeuticaVersaoOrm[]).push(
      condutaVersaoPublicada('44444444-4444-4444-8444-444444444444', condutaUuid, '2026-07-01')
    );

    await expect(
      servico.ocultarAlerta('tenant-1', `conduta_vencida:${profissionalUuid}:${condutaUuid}`, usuario('Professional', 'usuario-conduta-eliminada'))
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(salvarOcultacao).not.toHaveBeenCalled();
  });

  it('nao promove score e situacao manuais quando falta apuracao da prioridade', async () => {
    const semCalculo = (registros.get(PacienteOrm) as PacienteOrm[]).find((item) => item.id === 'paciente-60')!;
    semCalculo.scoreRisco = '99';
    semCalculo.statusAdesao = 'risco';

    const resumo = await servico.obterResumo('tenant-1', { periodo: 'hoje' }, profissionalUm);

    expect(resumo.semRetorno.find((item) => item.pacienteId === 'paciente-60')?.prioridadeAcompanhamento).toBeNull();
    expect(resumo.semRetorno[0]).not.toHaveProperty('scoreRisco');
    expect(resumo.semRetorno[0]).not.toHaveProperty('nivelRisco');
    expect(resumo.indicadores.pacientesRiscoAlto).toBe(1);
    expect(resumo.alertas.filter((item) => item.tipo === 'sem_retorno_risco_alto')).toHaveLength(1);
  });

  it('recusa papeis nao autorizados mesmo se a guarda HTTP for contornada', async () => {
    await expect(
      servico.obterResumo('tenant-1', { periodo: 'hoje' }, usuario('Collaborator', 'usuario-colaborador'))
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('nao permite ocultar alerta clinico de risco alto', async () => {
    await expect(
      servico.ocultarAlerta(
        'tenant-1',
        'sem_retorno_risco_alto:profissional-1:paciente-risco',
        profissionalUm
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(salvarOcultacao).not.toHaveBeenCalled();
  });

  it('recusa profissionalId e recursoId que nao sejam UUID antes de consultar o alerta', async () => {
    await expect(
      servico.ocultarAlerta(
        'tenant-1',
        'tarefa_vencida:profissional-invalido:11111111-1111-4111-8111-111111111111',
        profissionalUm
      )
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      servico.ocultarAlerta(
        'tenant-1',
        'tarefa_vencida:11111111-1111-4111-8111-111111111111:recurso-invalido',
        profissionalUm
      )
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(executarExecutor).not.toHaveBeenCalled();
  });

  it.each(['ACTIVE', 'DELETION_PENDING'] as const)('trava ficha %s antes de persistir a ocultacao individual', async statusCicloVida => {
    const profissionalUuid = '11111111-1111-4111-8111-111111111111';
    const outroProfissionalUuid = '22222222-2222-4222-8222-222222222222';
    const pacienteUuid = '33333333-3333-4333-8333-333333333333';
    const tarefaUuid = '44444444-4444-4444-8444-444444444444';
    (registros.get(ProfissionalOrm) as ProfissionalOrm[]).push(
      profissional(profissionalUuid, 'usuario-uuid'),
      profissional(outroProfissionalUuid, 'usuario-outro-uuid')
    );
    (registros.get(PacienteOrm) as PacienteOrm[]).push(paciente(pacienteUuid, profissionalUuid, 10, { statusCicloVida }));
    (registros.get(AcompanhamentoTarefaOrm) as AcompanhamentoTarefaOrm[]).push({
      id: tarefaUuid,
      tenantId: 'tenant-1',
      pacienteId: pacienteUuid,
      profissionalId: 'usuario-uuid',
      titulo: 'Retornar paciente',
      categoria: 'tarefa',
      prioridade: 'alta',
      status: 'pendente',
      vencimentoEm: diasAntes(2),
      criadoEm: diasAntes(10),
      atualizadoEm: diasAntes(2)
    });
    const usuarioUuid = usuario('Professional', 'usuario-uuid');

    const resultado = await servico.ocultarAlerta(
      'tenant-1',
      `tarefa_vencida:${profissionalUuid}:${tarefaUuid}`,
      usuarioUuid
    );

    expect(resultado).toEqual({
      alertaId: `tarefa_vencida:${profissionalUuid}:${tarefaUuid}`,
      ocultoAteEm: new Date('2026-07-28T15:00:00.000Z')
    });
    expect(buscarPaciente).toHaveBeenCalledWith({
      where: { id: pacienteUuid, tenantId: 'tenant-1', profissionalResponsavelId: profissionalUuid },
      lock: { mode: 'pessimistic_read' }
    });
    expect(buscarPaciente.mock.invocationCallOrder[0]).toBeLessThan(salvarOcultacao.mock.invocationCallOrder[0]);
    expect(salvarOcultacao).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-1',
        usuarioId: 'usuario-uuid',
        alertaId: `tarefa_vencida:${profissionalUuid}:${tarefaUuid}`
      })
    );

    await expect(
      servico.ocultarAlerta(
        'tenant-1',
        `tarefa_vencida:${outroProfissionalUuid}:${tarefaUuid}`,
        usuarioUuid
      )
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('oculta solicitacao pendente sem consultar ficha', async () => {
    const profissionalUuid = '11111111-1111-4111-8111-111111111111';
    const solicitacaoUuid = '22222222-2222-4222-8222-222222222222';
    const solicitacoes = registros.get(AgendaSolicitacaoOrm) as AgendaSolicitacaoOrm[];
    solicitacoes.push({ ...solicitacoes[0], id: solicitacaoUuid, profissionalId: profissionalUuid });
    (registros.get(ProfissionalOrm) as ProfissionalOrm[]).push(profissional(profissionalUuid, 'usuario-uuid'));
    const alertaId = `solicitacao_pendente:${profissionalUuid}:${solicitacaoUuid}`;

    await expect(servico.ocultarAlerta('tenant-1', alertaId, usuario('Professional', 'usuario-uuid')))
      .resolves.toMatchObject({ alertaId });
    expect(buscarPaciente).not.toHaveBeenCalled();
    expect(salvarOcultacao).toHaveBeenCalledWith(expect.objectContaining({ usuarioId: 'usuario-uuid', alertaId }));
  });

  describe('R4-711-19: ocultacao de alerta de comunicacao', () => {
    const profissionalUuid = '11111111-1111-4111-8111-111111111111';
    const mensagemUuid = '22222222-2222-4222-8222-222222222222';
    const pacienteId = 'paciente-em-alerta';
    const alertaId = `comunicacao_alerta:${profissionalUuid}:${mensagemUuid}`;
    const usuarioUuid = usuario('Professional', 'usuario-uuid');
    let mensagem: MensagemNotificacaoOrm;
    let ficha: PacienteOrm;

    beforeEach(() => {
      ficha = paciente(pacienteId, profissionalUuid, 10);
      mensagem = { id: mensagemUuid, tenantId: 'tenant-1', pacienteId, status: 'recebido', payload: {}, criadoEm: diasAntes(1) };
      registros.get(ProfissionalOrm)!.push(profissional(profissionalUuid, usuarioUuid.usuarioId));
      registros.get(PacienteOrm)!.push(ficha);
      registros.get(MensagemNotificacaoOrm)!.push(mensagem);
    });

    it('trava a mensagem no mesmo vinculo e ainda em alerta depois de travar a ficha', async () => {
      await expect(servico.ocultarAlerta('tenant-1', alertaId, usuarioUuid)).resolves.toMatchObject({ alertaId });

      expect(buscarMensagem).toHaveBeenLastCalledWith({
        select: { id: true },
        where: { id: mensagemUuid, tenantId: 'tenant-1', pacienteId, status: In(['pendente', 'falhou', 'recebido']) },
        lock: { mode: 'pessimistic_read', onLocked: 'skip_locked' }
      });
      const [leitura, releitura] = buscarMensagem.mock.invocationCallOrder;
      expect(leitura).toBeLessThan(buscarPaciente.mock.invocationCallOrder[0]);
      expect(buscarPaciente.mock.invocationCallOrder[0]).toBeLessThan(releitura);
      expect(releitura).toBeLessThan(salvarOcultacao.mock.invocationCallOrder[0]);
    });

    it.each([
      ['a associação vincula a mensagem a outra ficha', { pacienteId: 'paciente-outro' }],
      ['a mensagem deixa de gerar alerta', { status: 'enviado' }]
    ] as const)('recusa a ocultacao se %s durante a validacao', async (_cenario, mudanca) => {
      buscarPaciente.mockImplementationOnce(async () => {
        Object.assign(mensagem, mudanca);
        return ficha;
      });

      await expect(servico.ocultarAlerta('tenant-1', alertaId, usuarioUuid))
        .rejects.toMatchObject({ status: 400, message: 'Alerta indisponivel para ocultacao.' });
      expect(salvarOcultacao).not.toHaveBeenCalled();
    });

    it('R4-711-20: recusa a ocultacao quando a releitura pula uma mensagem travada', async () => {
      buscarMensagem.mockResolvedValueOnce(mensagem).mockResolvedValueOnce(null);

      await expect(servico.ocultarAlerta('tenant-1', alertaId, usuarioUuid))
        .rejects.toMatchObject({ status: 400, message: 'Alerta indisponivel para ocultacao.' });
      expect(buscarMensagem).toHaveBeenCalledTimes(2);
      expect(salvarOcultacao).not.toHaveBeenCalled();
    });
  });

  it('recusa ID arbitrario e recurso que deixou de gerar alerta antes de persistir', async () => {
    await expect(
      servico.ocultarAlerta(
        'tenant-1',
        'tarefa_vencida:profissional-1:joao-silva-hiv',
        profissionalUm
      )
    ).rejects.toBeInstanceOf(BadRequestException);

    const tarefas = registros.get(AcompanhamentoTarefaOrm) as AcompanhamentoTarefaOrm[];
    tarefas.find((tarefa) => tarefa.id === 'tarefa-1')!.status = 'concluida';

    await expect(
      servico.ocultarAlerta(
        'tenant-1',
        'tarefa_vencida:profissional-1:tarefa-1',
        profissionalUm
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(salvarOcultacao).not.toHaveBeenCalled();
  });

  it('gera alertas com a lista completa e ignora atendimento ativo que ja passou', async () => {
    const consultas = registros.get(AgendaConsultaOrm) as AgendaConsultaOrm[];
    for (let indice = 0; indice < 50; indice += 1) {
      consultas.push(
        consulta(
          `terminal-${indice}`,
          'paciente-risco',
          'profissional-1',
          'cancelada',
          new Date(`2026-07-27T${String(3 + Math.floor(indice / 60)).padStart(2, '0')}:${String(
            indice % 60
          ).padStart(2, '0')}:00.000Z`)
        )
      );
    }
    consultas.push(
      consulta(
        'ativo-passado',
        'paciente-risco',
        'profissional-1',
        'agendada',
        new Date('2026-07-27T14:00:00.000Z')
      ),
      consulta(
        'ativo-alem-limite-ui',
        'paciente-risco',
        'profissional-1',
        'agendada',
        new Date('2026-07-27T22:00:00.000Z')
      )
    );

    const resumo = await servico.obterResumo('tenant-1', { periodo: 'hoje' }, profissionalUm);

    expect(resumo.atendimentos).toHaveLength(50);
    expect(resumo.atendimentos.map((item) => item.id)).not.toContain('ativo-alem-limite-ui');
    expect(resumo.alertas.map((item) => item.id)).toContain(
      'atendimento_proximo:profissional-1:ativo-alem-limite-ui'
    );
    expect(resumo.alertas.map((item) => item.id)).not.toContain(
      'atendimento_proximo:profissional-1:ativo-passado'
    );
  });

  it('cria alerta de desmarcacao apenas quando a origem do cancelamento e o paciente, nunca o proprio profissional', async () => {
    const consultas = registros.get(AgendaConsultaOrm) as AgendaConsultaOrm[];
    consultas.push(
      {
        ...consulta('desmarcada-paciente', 'paciente-risco', 'profissional-1', 'cancelada', new Date('2026-07-27T09:00:00.000Z')),
        payload: { historico: [{ acao: 'cancelada', origem: 'paciente', canceladaEm: '2026-07-27T09:05:00.000Z' }] }
      },
      {
        ...consulta('cancelada-profissional', 'paciente-risco', 'profissional-1', 'cancelada', new Date('2026-07-27T10:00:00.000Z')),
        payload: { historico: [{ acao: 'cancelada', origem: 'profissional', canceladaEm: '2026-07-27T10:05:00.000Z' }] }
      }
    );

    const resumo = await servico.obterResumo('tenant-1', { periodo: 'hoje' }, profissionalUm);

    expect(resumo.alertas.map((item) => item.id)).toContain(
      'desmarcacao_paciente:profissional-1:desmarcada-paciente'
    );
    expect(resumo.alertas.map((item) => item.id)).not.toContain(
      'desmarcacao_paciente:profissional-1:cancelada-profissional'
    );
    const alertaDesmarcacao = resumo.alertas.find((item) => item.tipo === 'desmarcacao_paciente');
    expect(alertaDesmarcacao?.pacienteId).toBe('paciente-risco');
    expect(alertaDesmarcacao?.ocorridoEm).toEqual(new Date('2026-07-27T09:05:00.000Z'));
  });

  it('permite ocultar o alerta de desmarcacao somente enquanto a origem paciente ainda for a atual', async () => {
    const profissionalUuid = '55555555-5555-4555-8555-555555555555';
    const pacienteUuid = '66666666-6666-4666-8666-666666666666';
    const consultaUuid = '77777777-7777-4777-8777-777777777777';
    (registros.get(ProfissionalOrm) as ProfissionalOrm[]).push(profissional(profissionalUuid, 'usuario-uuid-2'));
    (registros.get(PacienteOrm) as PacienteOrm[]).push(paciente(pacienteUuid, profissionalUuid, 10));
    (registros.get(AgendaConsultaOrm) as AgendaConsultaOrm[]).push({
      ...consulta(consultaUuid, pacienteUuid, profissionalUuid, 'cancelada', new Date('2026-07-27T09:00:00.000Z')),
      payload: { historico: [{ acao: 'cancelada', origem: 'paciente', canceladaEm: '2026-07-27T09:05:00.000Z' }] }
    });
    const usuarioUuid = usuario('Professional', 'usuario-uuid-2');
    const alertaId = `desmarcacao_paciente:${profissionalUuid}:${consultaUuid}`;

    const resultado = await servico.ocultarAlerta('tenant-1', alertaId, usuarioUuid);
    expect(resultado.alertaId).toBe(alertaId);
    expect(salvarOcultacao).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-1', alertaId }));
  });

  it('gera alerta de conduta terapeutica vencida quando a validade fim ja passou', async () => {
    (registros.get(CondutaTerapeuticaOrm) as CondutaTerapeuticaOrm[]).push(
      condutaTerapeutica('conduta-vencida-1', 'paciente-risco', 'profissional-1')
    );
    (registros.get(CondutaTerapeuticaVersaoOrm) as CondutaTerapeuticaVersaoOrm[]).push(
      condutaVersaoPublicada('versao-vencida-1', 'conduta-vencida-1', '2026-07-01')
    );

    const resumo = await servico.obterResumo('tenant-1', { periodo: 'hoje' }, profissionalUm);

    expect(resumo.alertas.map((item) => item.id)).toContain(
      'conduta_vencida:profissional-1:conduta-vencida-1'
    );
    const alertaConduta = resumo.alertas.find((item) => item.tipo === 'conduta_vencida');
    expect(alertaConduta?.pacienteId).toBe('paciente-risco');
    expect(alertaConduta?.ocultavel).toBe(true);
  });

  it('permite ocultar o alerta de conduta terapeutica enquanto ela continuar vencida no escopo profissional', async () => {
    const profissionalUuid = '11111111-1111-4111-8111-111111111111';
    const pacienteUuid = '22222222-2222-4222-8222-222222222222';
    const condutaUuid = '33333333-3333-4333-8333-333333333333';
    (registros.get(ProfissionalOrm) as ProfissionalOrm[]).push(
      profissional(profissionalUuid, 'usuario-conduta-vencida')
    );
    (registros.get(PacienteOrm) as PacienteOrm[]).push(
      paciente(pacienteUuid, profissionalUuid, 10)
    );
    (registros.get(CondutaTerapeuticaOrm) as CondutaTerapeuticaOrm[]).push(
      condutaTerapeutica(condutaUuid, pacienteUuid, profissionalUuid)
    );
    (registros.get(CondutaTerapeuticaVersaoOrm) as CondutaTerapeuticaVersaoOrm[]).push(
      condutaVersaoPublicada(
        '44444444-4444-4444-8444-444444444444',
        condutaUuid,
        '2026-07-01'
      )
    );
    const usuarioConduta = usuario('Professional', 'usuario-conduta-vencida');
    const alertaId = `conduta_vencida:${profissionalUuid}:${condutaUuid}`;

    const resultado = await servico.ocultarAlerta('tenant-1', alertaId, usuarioConduta);

    expect(resultado.alertaId).toBe(alertaId);
    expect(salvarOcultacao).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 'tenant-1', alertaId })
    );
  });

  it('recusa ocultar conduta terapeutica que ainda nao venceu', async () => {
    const profissionalUuid = '55555555-5555-4555-8555-555555555555';
    const pacienteUuid = '66666666-6666-4666-8666-666666666666';
    const condutaUuid = '77777777-7777-4777-8777-777777777777';
    (registros.get(ProfissionalOrm) as ProfissionalOrm[]).push(
      profissional(profissionalUuid, 'usuario-conduta-valida')
    );
    (registros.get(PacienteOrm) as PacienteOrm[]).push(
      paciente(pacienteUuid, profissionalUuid, 10)
    );
    (registros.get(CondutaTerapeuticaOrm) as CondutaTerapeuticaOrm[]).push(
      condutaTerapeutica(condutaUuid, pacienteUuid, profissionalUuid)
    );
    (registros.get(CondutaTerapeuticaVersaoOrm) as CondutaTerapeuticaVersaoOrm[]).push(
      condutaVersaoPublicada(
        '88888888-8888-4888-8888-888888888888',
        condutaUuid,
        '2026-08-01'
      )
    );

    await expect(
      servico.ocultarAlerta(
        'tenant-1',
        `conduta_vencida:${profissionalUuid}:${condutaUuid}`,
        usuario('Professional', 'usuario-conduta-valida')
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(salvarOcultacao).not.toHaveBeenCalled();
  });

  it('nao gera alerta de conduta vencida quando a conduta esta arquivada ou a validade ainda nao passou', async () => {
    (registros.get(CondutaTerapeuticaOrm) as CondutaTerapeuticaOrm[]).push(
      condutaTerapeutica('conduta-arquivada-1', 'paciente-risco', 'profissional-1', { arquivadaEm: diasAntes(1) }),
      condutaTerapeutica('conduta-valida-1', 'paciente-risco', 'profissional-1')
    );
    (registros.get(CondutaTerapeuticaVersaoOrm) as CondutaTerapeuticaVersaoOrm[]).push(
      condutaVersaoPublicada('versao-arquivada-1', 'conduta-arquivada-1', '2026-07-01'),
      condutaVersaoPublicada('versao-valida-1', 'conduta-valida-1', '2026-08-01')
    );

    const resumo = await servico.obterResumo('tenant-1', { periodo: 'hoje' }, profissionalUm);

    expect(resumo.alertas.map((item) => item.tipo)).not.toContain('conduta_vencida');
  });

  it('nao mostra conduta vencida de outro profissional para quem tem escopo restrito', async () => {
    (registros.get(CondutaTerapeuticaOrm) as CondutaTerapeuticaOrm[]).push(
      condutaTerapeutica('conduta-outro-1', 'paciente-outro', 'profissional-2')
    );
    (registros.get(CondutaTerapeuticaVersaoOrm) as CondutaTerapeuticaVersaoOrm[]).push(
      condutaVersaoPublicada('versao-outro-1', 'conduta-outro-1', '2026-07-01')
    );

    const resumo = await servico.obterResumo('tenant-1', { periodo: 'hoje' }, profissionalUm);

    expect(resumo.alertas.map((item) => item.id)).not.toContain(
      'conduta_vencida:profissional-1:conduta-outro-1'
    );
    expect(resumo.alertas.map((item) => item.tipo)).not.toContain('conduta_vencida');
  });

  it('calcula hoje no timezone clinico e usa fallback para configuracao invalida', async () => {
    jest.setSystemTime(new Date('2026-07-27T02:30:00.000Z'));

    const resumo = await servico.obterResumo('tenant-1', { periodo: 'hoje' }, profissionalUm);

    expect(resumo.contexto.inicioEm).toEqual(new Date('2026-07-26T03:00:00.000Z'));
    expect(resumo.contexto.fimEm).toEqual(new Date('2026-07-27T02:59:59.999Z'));

    process.env.GOOGLE_CALENDAR_TIMEZONE = 'timezone-invalido';
    const fallback = await servico.obterResumo('tenant-1', { periodo: 'hoje' }, profissionalUm);
    expect(fallback.contexto.inicioEm).toEqual(new Date('2026-07-26T03:00:00.000Z'));
    expect(fallback.contexto.fimEm).toEqual(new Date('2026-07-27T02:59:59.999Z'));
  });

  it('usa a ultima consulta concluida do paciente no tenant apos reatribuicao', async () => {
    const consultas = registros.get(AgendaConsultaOrm) as AgendaConsultaOrm[];
    consultas.push(
      consulta(
        'concluida-profissional-anterior',
        'paciente-60',
        'profissional-2',
        'concluida',
        diasAntes(5)
      )
    );

    const resumo = await servico.obterResumo('tenant-1', { periodo: 'hoje' }, profissionalUm);

    expect(resumo.semRetorno.map((item) => item.pacienteId)).not.toContain('paciente-60');
  });
});
