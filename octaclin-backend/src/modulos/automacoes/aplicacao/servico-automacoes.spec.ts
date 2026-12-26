import { BadRequestException, NotFoundException } from '@nestjs/common';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { ExecucaoRegraOrm } from '../infraestrutura/execucao-regra.orm';
import { RegraAutomacaoOrm } from '../infraestrutura/regra-automacao.orm';
import { ServicoAutomacoes } from './servico-automacoes';

const usuarioColaborador: UsuarioAutenticado = {
  usuarioId: 'usuario-colaborador-1',
  tenantId: 'tenant-1',
  papel: 'Collaborator',
  emailHash: 'hash-colaborador',
  permissoes: []
};

const usuarioProfissional: UsuarioAutenticado = {
  usuarioId: 'usuario-profissional-1',
  tenantId: 'tenant-1',
  papel: 'Professional',
  emailHash: 'hash-profissional',
  permissoes: []
};

const usuarioSuperAdmin: UsuarioAutenticado = {
  usuarioId: 'usuario-admin-1',
  tenantId: 'tenant-1',
  papel: 'SuperAdmin',
  emailHash: 'hash-admin',
  permissoes: []
};

function criarRepositorioFake(nome: string, dados: Record<string, unknown>) {
  return {
    create: jest.fn((entrada: Record<string, unknown>) => ({ id: `${nome}-1`, ...entrada })),
    save: jest.fn(async (entrada: Record<string, unknown>) => entrada),
    find: jest.fn(async () => {
      if (nome === 'regra') return dados.regras ?? [];
      if (nome === 'execucao') return dados.execucoes ?? [];
      return [];
    }),
    findOne: jest.fn(async (opcoes?: { where?: Record<string, unknown> }) => {
      if (nome === 'profissional') return dados.profissional ?? null;
      if (nome === 'execucao') return dados.execucao ?? null;
      if (nome === 'paciente') return dados.paciente === null ? null : dados.paciente ?? { id: 'paciente-1', tenantId: 'tenant-1' };
      return dados.regra ?? null;
    })
  };
}

function criarServico(dados: Record<string, unknown> = {}) {
  const repositorios = {
    regra: criarRepositorioFake('regra', dados),
    execucao: criarRepositorioFake('execucao', dados),
    profissional: criarRepositorioFake('profissional', dados),
    paciente: criarRepositorioFake('paciente', dados)
  };
  const gerenciador = {
    getRepository: jest.fn((entidade: { name: string }) => {
      if (entidade === RegraAutomacaoOrm) return repositorios.regra;
      if (entidade === ExecucaoRegraOrm) return repositorios.execucao;
      if (entidade === ProfissionalOrm) return repositorios.profissional;
      if (entidade === PacienteOrm) return repositorios.paciente;
      throw new Error(`Repositorio nao mapeado: ${entidade.name}`);
    })
  };
  const executorTenant = {
    executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
      operacao(gerenciador)
    )
  };
  const fila = { add: jest.fn(async () => undefined) };

  return { servico: new ServicoAutomacoes(executorTenant as never, fila as never), fila, repositorios, executorTenant };
}

describe('ServicoAutomacoes', () => {
  it('deve criar regra no contexto do tenant', async () => {
    const { servico, executorTenant, repositorios } = criarServico({
      profissional: { id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' }
    });

    await servico.criarRegra(
      'tenant-1',
      {
        profissionalId: 'profissional-1',
        nome: 'Risco alto',
        gatilho: { tipo: 'questionario.respondido' },
        condicoes: [{ campo: 'frustracaoScore', operador: 'maior_que', valor: 70 }],
        acoes: [{ tipo: 'notificar_profissional' }]
      },
      usuarioColaborador
    );

    expect(executorTenant.executar).toHaveBeenCalledWith('tenant-1', expect.any(Function));
    expect(repositorios.regra.save).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 'tenant-1', profissionalId: 'profissional-1', ativa: false })
    );
  });

  it('deve rejeitar profissional inexistente ou fora do tenant ao criar regra como SuperAdmin', async () => {
    const { servico, repositorios } = criarServico({ profissional: null });

    await expect(
      servico.criarRegra(
        'tenant-1',
        {
          profissionalId: 'profissional-de-outro-tenant',
          nome: 'Regra fora do tenant',
          gatilho: { tipo: 'questionario.respondido' },
          condicoes: [],
          acoes: [{ tipo: 'notificar_profissional' }]
        },
        usuarioSuperAdmin
      )
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(repositorios.profissional.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'profissional-de-outro-tenant',
          tenantId: 'tenant-1',
          arquivadoEm: expect.objectContaining({ _type: 'isNull' })
        })
      })
    );
    expect(repositorios.regra.save).not.toHaveBeenCalled();
  });

  it('deve rejeitar gatilho de tipo desconhecido antes de persistir a regra', async () => {
    const { servico, repositorios } = criarServico();

    await expect(
      servico.criarRegra(
        'tenant-1',
        {
          profissionalId: 'profissional-1',
          nome: 'Regra com gatilho invalido',
          gatilho: { tipo: 'checkin' } as never,
          condicoes: [],
          acoes: [{ tipo: 'notificar_profissional' }]
        },
        usuarioColaborador
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repositorios.regra.save).not.toHaveBeenCalled();
  });

  it('deve rejeitar gatilho com campo fora do contrato antes de persistir a regra', async () => {
    const { servico, repositorios } = criarServico();

    await expect(
      servico.criarRegra(
        'tenant-1',
        {
          profissionalId: 'profissional-1',
          nome: 'Regra com campo extra no gatilho',
          gatilho: { tipo: 'questionario.respondido', campoExtra: 1 } as never,
          condicoes: [],
          acoes: [{ tipo: 'notificar_profissional' }]
        },
        usuarioColaborador
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repositorios.regra.save).not.toHaveBeenCalled();
  });

  it('deve rejeitar acao fora do contrato antes de persistir a regra', async () => {
    const { servico, repositorios } = criarServico();

    await expect(
      servico.criarRegra(
        'tenant-1',
        {
          profissionalId: 'profissional-1',
          nome: 'Regra insegura',
          gatilho: { tipo: 'questionario.respondido' },
          condicoes: [],
          acoes: [{ tipo: 'executar_codigo' }] as never
        },
        usuarioColaborador
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repositorios.regra.save).not.toHaveBeenCalled();
  });

  it('deve rejeitar criar_tarefa sem titulo, prioridade e prazo antes de persistir', async () => {
    const { servico, repositorios } = criarServico();

    await expect(
      servico.criarRegra(
        'tenant-1',
        {
          profissionalId: 'profissional-1',
          nome: 'Tarefa incompleta',
          gatilho: { tipo: 'questionario.respondido' },
          condicoes: [],
          acoes: [{ tipo: 'criar_tarefa' }] as never
        },
        usuarioColaborador
      )
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repositorios.regra.save).not.toHaveBeenCalled();
  });

  it('deve persistir criar_tarefa com contrato normalizado', async () => {
    const { servico, repositorios } = criarServico({
      profissional: { id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' }
    });

    await servico.criarRegra(
      'tenant-1',
      {
        profissionalId: 'profissional-1',
        nome: 'Tarefa de retorno',
        gatilho: { tipo: 'questionario.respondido' },
        condicoes: [],
        acoes: [{ tipo: 'criar_tarefa', titulo: '  Revisar retorno  ', prioridade: 'alta', prazoDias: 2 }]
      },
      usuarioColaborador
    );

    expect(repositorios.regra.save).toHaveBeenCalledWith(
      expect.objectContaining({
        acoes: [{ tipo: 'criar_tarefa', titulo: 'Revisar retorno', prioridade: 'alta', prazoDias: 2 }]
      })
    );
  });

  it('deve simular regra inativa e persistir o historico sem enfileirar acoes', async () => {
    const { servico, fila, repositorios } = criarServico({
      regra: {
        id: 'regra-1',
        tenantId: 'tenant-1',
        ativa: false,
        condicoes: [{ campo: 'checkinsPerdidos', operador: 'maior_ou_igual', valor: 3 }],
        acoes: [{ tipo: 'notificar_profissional' }]
      }
    });

    const simulacao = await servico.simularRegra(
      'tenant-1',
      { regraId: 'regra-1', pacienteId: 'paciente-1', contexto: { checkinsPerdidos: 3 } },
      usuarioColaborador
    );

    expect(simulacao).toEqual(
      expect.objectContaining({
        status: 'executado',
        resultado: expect.objectContaining({
          simulacao: true,
          executar: true,
          acoes: [
            expect.objectContaining({
              tipo: 'notificar_profissional',
              status: 'simulada',
              chaveIdempotencia: 'automacao:execucao-1:acao:0'
            })
          ]
        })
      })
    );
    expect(repositorios.regra.findOne).toHaveBeenCalledWith({
      where: { id: 'regra-1', tenantId: 'tenant-1' }
    });
    expect(fila.add).not.toHaveBeenCalled();
  });

  it('deve bloquear ativacao antes de uma simulacao persistida', async () => {
    const { servico } = criarServico({
      regra: { id: 'regra-1', tenantId: 'tenant-1', ativa: false },
      execucao: null
    });

    await expect(
      servico.alterarAtivacao('tenant-1', 'regra-1', true, usuarioColaborador)
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('deve ativar regra depois de uma simulacao persistida', async () => {
    const regra = { id: 'regra-1', tenantId: 'tenant-1', ativa: false };
    const { servico, repositorios } = criarServico({
      regra,
      execucao: { id: 'execucao-1', tenantId: 'tenant-1', regraId: 'regra-1', resultado: { simulacao: true } }
    });

    await expect(
      servico.alterarAtivacao('tenant-1', 'regra-1', true, usuarioColaborador)
    ).resolves.toEqual(expect.objectContaining({ ativa: true }));
    expect(repositorios.execucao.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId: 'tenant-1',
          regraId: 'regra-1',
          resultado: expect.objectContaining({ _type: 'jsonContains' })
        })
      })
    );
    expect(repositorios.regra.save).toHaveBeenCalledWith(regra);
  });

  it('deve solicitar avaliacao com busca isolada por tenant e job idempotente', async () => {
    const { servico, fila, repositorios } = criarServico({ regra: { id: 'regra-1', ativa: true } });

    const execucao = await servico.solicitarAvaliacao(
      'tenant-1',
      {
        regraId: 'regra-1',
        pacienteId: 'paciente-1',
        contexto: { frustracaoScore: 80 }
      },
      usuarioColaborador
    );

    expect(repositorios.regra.findOne).toHaveBeenCalledWith({
      where: { id: 'regra-1', tenantId: 'tenant-1', ativa: true }
    });
    expect(repositorios.execucao.save).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 'tenant-1', regraId: 'regra-1', status: 'pendente' })
    );
    expect(fila.add).toHaveBeenCalledWith(
      'avaliar',
      expect.objectContaining({ tenantId: 'tenant-1', execucaoId: execucao.id }),
      expect.objectContaining({ jobId: `execucao-regra-${execucao.id}`, attempts: 3, removeOnComplete: 1000, removeOnFail: 5000 })
    );
  });

  it('deve rejeitar avaliacao de regra inexistente ou fora do tenant', async () => {
    const { servico } = criarServico({ regra: null });

    await expect(servico.solicitarAvaliacao('tenant-1', { regraId: 'regra-x' }, usuarioColaborador)).rejects.toBeInstanceOf(
      NotFoundException
    );
  });

  describe('escopo pacientes_responsaveis para Professional', () => {
    it('deve forcar profissionalId para o proprio profissional ao criar regra como Professional', async () => {
      const { servico, repositorios } = criarServico({
        profissional: { id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' }
      });

      await servico.criarRegra(
        'tenant-1',
        {
          profissionalId: 'profissional-outro-2',
          nome: 'Risco alto',
          gatilho: { tipo: 'questionario.respondido' },
          condicoes: [],
          acoes: [{ tipo: 'notificar_profissional' }]
        },
        usuarioProfissional
      );

      expect(repositorios.regra.save).toHaveBeenCalledWith(expect.objectContaining({ profissionalId: 'profissional-1' }));
    });

    it('deve listar apenas regras do proprio profissional quando o usuario for Professional', async () => {
      const { servico, repositorios } = criarServico({
        profissional: { id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' }
      });

      await servico.listarRegras('tenant-1', usuarioProfissional);

      expect(repositorios.regra.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ profissionalId: 'profissional-1' }) })
      );
    });

    it('deve tratar regra de outro profissional como nao encontrada ao solicitar avaliacao', async () => {
      const { servico, repositorios } = criarServico({
        profissional: { id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' },
        regra: null
      });

      await expect(
        servico.solicitarAvaliacao('tenant-1', { regraId: 'regra-de-outro' }, usuarioProfissional)
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repositorios.execucao.save).not.toHaveBeenCalled();
    });

    it('deve listar somente execucoes das regras do proprio profissional', async () => {
      const { servico, repositorios } = criarServico({
        profissional: { id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' },
        regras: [{ id: 'regra-1', profissionalId: 'profissional-1' }]
      });

      await servico.listarExecucoes('tenant-1', usuarioProfissional);

      expect(repositorios.regra.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ profissionalId: 'profissional-1' }) })
      );
      expect(repositorios.execucao.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ regraId: expect.anything() }) })
      );
    });

    it('deve rejeitar simulacao para paciente fora da responsabilidade profissional', async () => {
      const { servico, fila } = criarServico({
        profissional: { id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' },
        regra: { id: 'regra-1', tenantId: 'tenant-1', profissionalId: 'profissional-1', ativa: false, condicoes: [], acoes: [] },
        paciente: null
      });

      await expect(
        servico.simularRegra(
          'tenant-1',
          { regraId: 'regra-1', pacienteId: 'paciente-outro', contexto: {} },
          usuarioProfissional
        )
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(fila.add).not.toHaveBeenCalled();
    });
  });
});
