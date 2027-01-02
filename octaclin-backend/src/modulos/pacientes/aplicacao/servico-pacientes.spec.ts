import { ServicoSenhas } from '../../../infraestrutura/seguranca/servico-senhas';
import { BadRequestException, ConflictException, ForbiddenException, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import * as vinculosRepresentacao from './servico-vinculos-representacao';
import { IsNull, QueryFailedError } from 'typeorm';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { AgendaConsultaOrm } from '../../agenda/infraestrutura/agenda-consulta.orm';
import { MensagemNotificacaoOrm } from '../../comunicacoes/infraestrutura/mensagem-notificacao.orm';
import { LogDiarioRapidoOrm } from '../../mobile/infraestrutura/log-diario-rapido.orm';
import { PlanoAlimentarOrm } from '../../planos-alimentares/infraestrutura/plano-alimentar.orm';
import { PlanoAlimentarVersaoOrm } from '../../planos-alimentares/infraestrutura/plano-alimentar-versao.orm';
import { PlanoAlimentarEscolhaPacienteOrm } from '../../planos-alimentares/infraestrutura/plano-alimentar-escolha-paciente.orm';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { EnvioQuestionarioOrm } from '../../questionarios/infraestrutura/envio-questionario.orm';
import { QuestionarioOrm } from '../../questionarios/infraestrutura/questionario.orm';
import { RespostaCheckinOrm } from '../../questionarios/infraestrutura/resposta-checkin.orm';
import { RespostaValorOrm } from '../../questionarios/infraestrutura/resposta-valor.orm';
import { WebhookAssinaturaOrm } from '../../integracoes/infraestrutura/webhook-assinatura.orm';
import { AcompanhamentoTarefaOrm } from '../infraestrutura/acompanhamento-tarefa.orm';
import { AvaliacaoAntropometricaOrm } from '../infraestrutura/avaliacao-antropometrica.orm';
import { ColetaExameLaboratorialOrm } from '../infraestrutura/coleta-exame-laboratorial.orm';
import { MarcadorExameLaboratorialOrm } from '../infraestrutura/marcador-exame-laboratorial.orm';
import { CondutaTerapeuticaOrm } from '../infraestrutura/conduta-terapeutica.orm';
import { CondutaTerapeuticaVersaoOrm } from '../infraestrutura/conduta-terapeutica-versao.orm';
import { EvolucaoClinicaOrm } from '../infraestrutura/evolucao-clinica.orm';
import { PacienteOrm } from '../infraestrutura/paciente.orm';
import { PerfilCadastroPacienteOrm } from '../infraestrutura/perfil-cadastro-paciente.orm';
import { PrioridadeAcompanhamentoHistoricoOrm } from '../infraestrutura/prioridade-acompanhamento-historico.orm';
import { PrioridadeAcompanhamentoPacienteOrm } from '../infraestrutura/prioridade-acompanhamento-paciente.orm';
import { TombstoneExclusaoLgpdOrm } from '../../../infraestrutura/lgpd/tombstone-exclusao-lgpd.orm';
import { UsuarioOrm } from '../../usuarios/infraestrutura/usuario.orm';
import { RefreshTokenOrm } from '../../auth/infraestrutura/refresh-token.orm';
import { SessaoUsuarioOrm } from '../../auth/infraestrutura/sessao-usuario.orm';
import { LIMITE_LINHAS_EXPORTACAO, ServicoPacientes } from './servico-pacientes';

function criarGerenciadorFake(repositorio: Record<string, unknown>) {
  if ('paciente' in repositorio || 'profissional' in repositorio) {
    return {
      query: jest.fn(async (sql: string) => (/^\s*update\s/i.test(String(sql)) ? [[], 0] : [])),
      getRepository: jest.fn((entidade: unknown) => {
        if (entidade === WebhookAssinaturaOrm) return { find: jest.fn(async () => []) };
        if (entidade === PerfilCadastroPacienteOrm) return { findOne: jest.fn(async () => null) };
        if (entidade === PacienteOrm) return repositorio.paciente;
        if (entidade === ProfissionalOrm) return repositorio.profissional;
        if (entidade === AgendaConsultaOrm) return repositorio.agenda ?? { find: jest.fn(async () => []) };
        return repositorio.paciente;
      })
    };
  }

  return {
    query: jest.fn(async (sql: string) => (/^\s*update\s/i.test(String(sql)) ? [[], 0] : [])),
    getRepository: jest.fn((entidade: unknown) => {
      if (entidade === WebhookAssinaturaOrm) return { find: jest.fn(async () => []) };
      if (entidade === PerfilCadastroPacienteOrm) return { findOne: jest.fn(async () => null) };
      return entidade === AgendaConsultaOrm ? repositorio.agenda ?? { find: jest.fn(async () => []) } : repositorio;
    })
  };
}

const limitesPermitidos = {
  checarLimite: jest.fn(async () => ({ permitido: true }))
};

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

describe('ServicoPacientes', () => {
  it('aceita o score legado no PATCH sem persistir nem expor seu valor', async () => {
    const paciente = {
      statusCicloVida: 'ACTIVE' as const,
      id: 'paciente-1',
      tenantId: 'tenant-1',
      profissionalResponsavelId: 'profissional-1',
      nomeCriptografado: Buffer.from('cripto:Maria'),
      statusAdesao: 'novo',
      scoreRisco: '82.50',
      atualizadoEm: new Date('2026-09-01T10:00:00.000Z')
    };
    const repositorio = {
      findOne: jest.fn(async () => paciente),
      save: jest.fn(async (atualizado: Record<string, unknown>) => atualizado)
    };
    const gerenciador = criarGerenciadorFake({ paciente: repositorio });
    const executor = {
      executar: jest.fn(async (_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
        operacao(gerenciador)
      )
    };
    const servico = new ServicoPacientes(
      executor as never,
      { descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('cripto:', '')) } as never,
      limitesPermitidos as never
    );

    const resposta = await servico.atualizar('tenant-1', 'paciente-1', { scoreRisco: 4 }, usuarioColaborador);

    expect(repositorio.save).not.toHaveBeenCalled();
    expect(paciente.scoreRisco).toBe('82.50');
    expect(paciente.atualizadoEm).toEqual(new Date('2026-09-01T10:00:00.000Z'));
    expect(resposta).not.toHaveProperty('scoreRisco');
    expect(executor.executar).toHaveBeenCalledWith('tenant-1', expect.any(Function));
  });

  it('ignora score legado em PATCH misto e preserva o valor histórico', async () => {
    const paciente = {
      statusCicloVida: 'ACTIVE' as const,
      id: 'paciente-1',
      tenantId: 'tenant-1',
      profissionalResponsavelId: 'profissional-1',
      nomeCriptografado: Buffer.from('cripto:Maria'),
      statusAdesao: 'novo',
      scoreRisco: '82.50'
    };
    const repositorio = {
      findOne: jest.fn(async () => paciente),
      save: jest.fn(async (atualizado: Record<string, unknown>) => atualizado)
    };
    const gerenciador = criarGerenciadorFake({ paciente: repositorio });
    const servico = new ServicoPacientes(
      {
        executar: jest.fn(async (_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao(gerenciador)
        )
      } as never,
      {
        criptografar: jest.fn((valor: string) => Buffer.from(`cripto:${valor}`)),
        descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('cripto:', '')),
        gerarHashesBuscaPii: jest.fn(() => ['hash-busca'])
      } as never,
      limitesPermitidos as never
    );

    const resposta = await servico.atualizar(
      'tenant-1',
      'paciente-1',
      { nome: 'Maria Atualizada', scoreRisco: 4 },
      usuarioColaborador
    );

    expect(repositorio.save).toHaveBeenCalledTimes(1);
    expect(paciente.scoreRisco).toBe('82.50');
    expect(resposta.nome).toBe('Maria Atualizada');
    expect(resposta).not.toHaveProperty('scoreRisco');
  });

  it('projeta leitura longitudinal factual apenas depois de validar paciente e permissões', async () => {
    const paciente = { statusCicloVida: 'ACTIVE' as const, id: 'paciente-1' };
    const envio = {
      id: 'envio-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', status: 'respondido',
      respondidoEm: new Date('2026-09-01T12:00:00.000Z'),
      snapshotEstrutura: {
        versaoQuestionario: 2, titulo: 'Questionário histórico', perguntas: [{
          id: 'pergunta-1', categoriaId: 'categoria-1', tipo: 'multipla_escolha', enunciado: 'Como se sentiu?',
          peso: '100', obrigatoria: false, configuracao: {}, ordem: 1,
          opcoes: [{ id: 'opcao-1', valor: 'bem', rotulo: 'Bem', ordem: 1 }]
        }]
      }
    };
    const resposta = { id: 'resposta-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', envioQuestionarioId: 'envio-1', finalizadoEm: envio.respondidoEm, scoreFinal: '99' };
    const avaliacao = {
      id: 'avaliacao-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', avaliadaEm: '2026-09-02',
      protocolo: 'nenhum', formulaAplicada: 'IMC = kg/m²', medidasCriptografadas: Buffer.from('{"pesoKg":70,"alturaCm":170}'),
      resultadoCriptografado: Buffer.from('{"imc":24.22,"classificacaoImc":"eutrofia","avisos":[]}'),
      observacoesCriptografadas: Buffer.from('nao retornar')
    };
    let totalRespostasValores: Array<{ respostaCheckinId: string; total: number }> = [];
    const valoresFind = jest.fn(async () => [{ tenantId: 'tenant-1', respostaCheckinId: 'resposta-1', perguntaId: 'pergunta-1', valor: 'bem', scorePonderado: '100' }]);
    const repositorios = new Map<unknown, unknown>([
      [PacienteOrm, { findOne: jest.fn(async () => paciente) }],
      [EnvioQuestionarioOrm, { find: jest.fn(async () => [envio]) }],
      [RespostaCheckinOrm, { find: jest.fn(async () => [resposta]) }],
      [RespostaValorOrm, { find: valoresFind }],
      [AvaliacaoAntropometricaOrm, { find: jest.fn(async () => [avaliacao]) }]
    ]);
    const gerenciador = {
      query: jest.fn(async () => totalRespostasValores),
      getRepository: jest.fn((entidade: unknown) => repositorios.get(entidade))
    };
    const executor = { executar: jest.fn((_tenant: string, operacao: (manager: unknown) => Promise<unknown>) => operacao(gerenciador)) };
    const criptografia = { descriptografar: jest.fn((valor: Buffer) => valor.toString()) };
    const usuario: UsuarioAutenticado = {
      usuarioId: 'superadmin-1', tenantId: 'tenant-1', papel: 'SuperAdmin', emailHash: 'hash',
      permissoes: ['pacientes.ler', 'questionarios.ler']
    };
    const servico = new ServicoPacientes(executor as never, criptografia as never, limitesPermitidos as never);

    const leitura = await servico.obterLeituraLongitudinal('tenant-1', 'paciente-1', usuario);

    expect(leitura.eventos.map(({ tipo }) => tipo)).toEqual(['antropometria', 'questionario']);
    expect(leitura.eventos[1]).toMatchObject({ titulo: 'Questionário histórico', versaoQuestionario: 2 });
    expect(leitura.eventos[0]).toMatchObject({ medidas: { pesoKg: 70, alturaCm: 170 }, resultado: { imc: 24.22 } });
    const serializado = JSON.stringify(leitura);
    expect(serializado).not.toContain('scoreFinal');
    expect(serializado).not.toContain('scorePonderado');
    expect(serializado).not.toContain('classificacaoImc');
    expect(serializado).not.toContain('nao retornar');

    totalRespostasValores = [{ respostaCheckinId: 'resposta-1', total: 101 }];
    const leituraLimitada = await servico.obterLeituraLongitudinal('tenant-1', 'paciente-1', usuario);
    expect(leituraLimitada.eventos.find((evento) => evento.tipo === 'questionario')).toMatchObject({
      respostasIndisponiveisPorLimite: true,
      respostas: []
    });
    expect(leituraLimitada.truncado.questionarios).toBe(true);
    expect(valoresFind).toHaveBeenCalledTimes(1);
  });

  it('nega leitura longitudinal antes de abrir o contexto de tenant sem as duas permissões', async () => {
    const executar = jest.fn();
    const servico = new ServicoPacientes({ executar } as never, {} as never, limitesPermitidos as never);
    await expect(servico.obterLeituraLongitudinal('tenant-1', 'paciente-1', usuarioColaborador))
      .rejects.toThrow('Permissão insuficiente');
    await expect(servico.obterLeituraLongitudinal('tenant-forjado', 'paciente-1', {
      ...usuarioColaborador, permissoes: ['pacientes.ler', 'questionarios.ler']
    })).rejects.toThrow('Permissão insuficiente');
    expect(executar).not.toHaveBeenCalled();
  });

  it('para um profissional, interrompe antes de consultar registros clínicos quando o paciente não pertence à carteira', async () => {
    const pacienteFindOne = jest.fn(async () => null);
    const profissionaisFindOne = jest.fn(async () => ({ id: 'profissional-1' }));
    const getRepository = jest.fn((entidade: unknown) => {
      if (entidade === ProfissionalOrm) return { findOne: profissionaisFindOne };
      if (entidade === PacienteOrm) return { findOne: pacienteFindOne };
      throw new Error('A consulta clínica não deve ocorrer.');
    });
    const gerenciador = { getRepository };
    const servico = new ServicoPacientes({
      executar: jest.fn((_tenant: string, operacao: (manager: unknown) => Promise<unknown>) => operacao(gerenciador))
    } as never, {} as never, limitesPermitidos as never);
    const usuario: UsuarioAutenticado = {
      ...usuarioProfissional, permissoes: ['pacientes.ler', 'questionarios.ler']
    };

    await expect(servico.obterLeituraLongitudinal('tenant-1', 'paciente-alheio', usuario))
      .rejects.toThrow('Paciente não encontrado.');
    expect(pacienteFindOne).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({
      id: 'paciente-alheio', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-1'
    }) }));
    expect(getRepository).toHaveBeenCalledTimes(2);
  });

  it('nao reutiliza referencia externa de paciente fora da carteira profissional', async () => {
    const repositorioPacientes = {
      findOne: jest.fn()
        .mockResolvedValueOnce({ id: 'paciente-alheio', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-2' })
        .mockResolvedValueOnce(null),
      save: jest.fn()
    };
    const gerenciador = criarGerenciadorFake({
      paciente: repositorioPacientes,
      profissional: { findOne: jest.fn(async () => ({ id: 'profissional-1' })) }
    });
    const executor = {
      executar: jest.fn((_tenant: string, operacao: (manager: unknown) => Promise<unknown>) => operacao(gerenciador))
    };
    const servico = new ServicoPacientes(executor as never, {} as never, limitesPermitidos as never);

    await expect(servico.criar(
      'tenant-1', {
        nome: 'Paciente', referenciaExterna: 'referencia-existente', profissionalResponsavelId: 'profissional-2'
      }, usuarioProfissional
    )).rejects.toThrow('Paciente não encontrado.');
    expect(repositorioPacientes.save).not.toHaveBeenCalled();
  });

  it('reutiliza o paciente vencedor quando duas criacoes usam a mesma referencia externa', async () => {
    const existente = {
      id: 'paciente-existente',
      tenantId: 'tenant-1',
      profissionalResponsavelId: 'profissional-1',
      nomeCriptografado: Buffer.from('criptografado:Maria'),
      buscaHashes: [],
      referenciaExterna: 'crm-42',
      statusAdesao: 'novo',
      scoreRisco: '0',
      criadoEm: new Date(),
      atualizadoEm: new Date()
    };
    const erroPostgres = Object.assign(new Error('duplicate key'), {
      code: '23505',
      constraint: 'ux_pacientes_referencia_externa'
    });
    const repositorioPacientes = {
      findOne: jest.fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(existente),
      create: jest.fn((dados: Record<string, unknown>) => dados),
      save: jest.fn(async () => {
        throw new QueryFailedError('insert into pacientes', [], erroPostgres);
      })
    };
    const gerenciador = criarGerenciadorFake({
      paciente: repositorioPacientes,
      profissional: { findOne: jest.fn(async () => ({ id: 'profissional-1', tenantId: 'tenant-1' })) }
    });
    const executorTenant = {
      executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) => operacao(gerenciador))
    };
    const criptografia = {
      criptografar: jest.fn((valor: string) => Buffer.from(`criptografado:${valor}`)),
      descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('criptografado:', '')),
      gerarHashesBuscaPii: jest.fn(() => ['hash-busca'])
    };
    const servico = new ServicoPacientes(executorTenant as never, criptografia as never, limitesPermitidos as never);

    const resposta = await servico.criar(
      'tenant-1',
      { profissionalResponsavelId: 'profissional-1', nome: 'Maria', referenciaExterna: '  crm-42  ' },
      usuarioColaborador
    );

    expect(resposta.id).toBe('paciente-existente');
    expect(repositorioPacientes.findOne).toHaveBeenNthCalledWith(1, { where: { tenantId: 'tenant-1', referenciaExterna: 'crm-42' } });
    expect(repositorioPacientes.findOne).toHaveBeenLastCalledWith({ where: { tenantId: 'tenant-1', referenciaExterna: 'crm-42' } });
  });

  it('deve criar paciente dentro do contexto do tenant e criptografar dados sensiveis', async () => {
    const repositorioPacientes = {
      create: jest.fn((dados: Record<string, unknown>) => dados),
      save: jest.fn(async (dados: Record<string, unknown>) => ({ id: 'paciente-1', ...dados }))
    };
    const repositorioProfissionais = {
      findOne: jest.fn(async () => ({ id: 'profissional-1', tenantId: 'tenant-1' }))
    };
    const gerenciador = criarGerenciadorFake({
      paciente: repositorioPacientes,
      profissional: repositorioProfissionais
    });
    const executorTenant = {
      executar: jest.fn((tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
        operacao(gerenciador)
      )
    };
    const criptografia = {
      criptografar: jest.fn((valor: string) => Buffer.from(`criptografado:${valor}`)),
      descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('criptografado:', '')),
      gerarHashesBuscaPii: jest.fn(() => ['hash-busca'])
    };
    const servico = new ServicoPacientes(executorTenant as never, criptografia as never, limitesPermitidos as never);

    const paciente = await servico.criar(
      'tenant-1',
      {
        profissionalResponsavelId: 'profissional-1',
        nome: 'Maria',
        contato: 'maria@example.com'
      },
      usuarioColaborador
    );

    expect(executorTenant.executar).toHaveBeenCalledWith('tenant-1', expect.any(Function));
    expect(criptografia.criptografar).toHaveBeenCalledWith('Maria');
    expect(paciente).toEqual(expect.objectContaining({ nome: 'Maria', contato: 'maria@example.com' }));
  });

  it('deve limitar a paginacao em no maximo 100 itens', async () => {
    const repositorio = {
      findAndCount: jest.fn(async () => [[], 0])
    };
    const servico = new ServicoPacientes(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao(criarGerenciadorFake(repositorio))
        )
      } as never,
      { criptografar: jest.fn(), descriptografar: jest.fn() } as never,
      limitesPermitidos as never
    );

    await servico.listar('tenant-1', usuarioColaborador, 1, 500);

    expect(repositorio.findAndCount).toHaveBeenCalledWith(expect.objectContaining({ take: 100 }));
  });

  describe('exportarCsv', () => {
    function montarServicoExportacao(paginas: Array<Array<Record<string, unknown>>>) {
      let chamada = 0;
      const repositorio = {
        findAndCount: jest.fn(async () => {
          const pagina = paginas[chamada] ?? [];
          chamada += 1;
          return [pagina, paginas.flat().length];
        })
      };
      const servico = new ServicoPacientes(
        {
          executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
            operacao(criarGerenciadorFake(repositorio))
          )
        } as never,
        {
          descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('criptografado:', '')),
          gerarHashesConsultaPii: jest.fn(() => ['hash'])
        } as never,
        limitesPermitidos as never
      );
      return { servico, repositorio };
    }

    const pacienteOrm = (id: string, nome: string) => ({
      id,
      tenantId: 'tenant-1',
      profissionalResponsavelId: 'profissional-1',
      nomeCriptografado: Buffer.from(`criptografado:${nome}`),
      dataNascimento: '1990-05-04',
      statusAdesao: 'novo',
      scoreRisco: '0',
      criadoEm: new Date('2026-01-02T10:00:00.000Z')
    });

    it('exporta CSV com cabecalho e uma linha por paciente', async () => {
      const { servico } = montarServicoExportacao([[pacienteOrm('paciente-1', 'Maria Souza')]]);

      const csv = await servico.exportarCsv('tenant-1', usuarioColaborador);

      const [cabecalho, primeira] = csv.trim().split('\n');
      expect(cabecalho).toBe('id,nome,contato,dataNascimento,statusAdesao,profissionalResponsavelId,ultimaConsultaConcluidaEm,proximaConsultaEm,ultimoCheckinEm,criadoEm');
      expect(cabecalho).not.toContain('scoreRisco');
      expect(primeira).toContain('Maria Souza');
      expect(primeira.split(',')).toHaveLength(cabecalho.split(',').length);
    });

    it('neutraliza nome com formula, que chega do proprio cadastro', async () => {
      const { servico } = montarServicoExportacao([[pacienteOrm('paciente-1', '=HYPERLINK("http://x")')]]);

      const csv = await servico.exportarCsv('tenant-1', usuarioColaborador);

      expect(csv).toContain(`"'=HYPERLINK`);
    });

    it('mantem o escopo da listagem: exporta paginando a mesma consulta filtrada', async () => {
      const { servico, repositorio } = montarServicoExportacao([
        [pacienteOrm('paciente-1', 'Maria')],
        []
      ]);

      await servico.exportarCsv('tenant-1', usuarioColaborador, {
        pagina: 1,
        limite: 100,
        status: 'aderente'
      } as never);

      expect(repositorio.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ statusAdesao: 'aderente' }) })
      );
    });

    it('para de paginar no teto de exportacao em vez de varrer a base inteira', async () => {
      const paginaCheia = Array.from({ length: 100 }, (_item, indice) =>
        pacienteOrm(`paciente-${indice}`, `Paciente ${indice}`)
      );
      const { servico, repositorio } = montarServicoExportacao(Array.from({ length: 100 }, () => paginaCheia));

      const csv = await servico.exportarCsv('tenant-1', usuarioColaborador);

      expect(csv.trim().split('\n')).toHaveLength(LIMITE_LINHAS_EXPORTACAO + 1);
      expect(repositorio.findAndCount.mock.calls.length).toBeLessThanOrEqual(LIMITE_LINHAS_EXPORTACAO / 100);
    });
  });

  it('deve aplicar busca e filtros no banco antes da paginacao', async () => {
    const repositorio = { findAndCount: jest.fn(async () => [[], 0]) };
    const criptografia = {
      gerarHashesConsultaPii: jest.fn(() => ['hash-ana']),
      descriptografar: jest.fn()
    };
    const servico = new ServicoPacientes(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao(criarGerenciadorFake(repositorio))
        )
      } as never,
      criptografia as never,
      limitesPermitidos as never
    );

    await servico.listar('tenant-1', usuarioColaborador, 2, 25, {
      pagina: 2,
      limite: 25,
      busca: 'Ana',
      profissionalId: '11111111-1111-4111-8111-111111111111',
      status: 'aderente',
      semProximaConsulta: true
    });

    expect(criptografia.gerarHashesConsultaPii).toHaveBeenCalledWith('tenant-1', 'Ana');
    expect(repositorio.findAndCount).toHaveBeenCalledWith(expect.objectContaining({
      skip: 25,
      take: 25,
      where: expect.objectContaining({
        tenantId: 'tenant-1',
        profissionalResponsavelId: '11111111-1111-4111-8111-111111111111',
        statusAdesao: 'aderente',
        buscaHashes: expect.objectContaining({ _type: 'arrayContains', _value: ['hash-ana'] }),
        id: expect.objectContaining({ _type: 'raw' })
      })
    }));
  });

  it('combina filtros exatos protegidos com tenant e escopo antes da paginacao', async () => {
    const repositorio = { findAndCount: jest.fn(async () => [[], 0]) };
    const criptografia = { gerarHashPerfilExato: jest.fn((_tenant: string, campo: string, valor: string) => `${campo}:${valor}`) };
    const servico = new ServicoPacientes(
      { executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
        operacao(criarGerenciadorFake(repositorio))) } as never,
      criptografia as never,
      limitesPermitidos as never
    );
    await servico.listar('tenant-1', usuarioColaborador, 1, 25, {
      pagina: 1, limite: 25, categoria: 'Ativo', origem: 'Indicação', tag: 'Retorno', risco: 'alto'
    });
    expect(criptografia.gerarHashPerfilExato).toHaveBeenCalledTimes(3);
    const where = (repositorio.findAndCount as jest.Mock).mock.calls[0][0].where;
    expect(where).toEqual(expect.objectContaining({
      tenantId: 'tenant-1',
      perfilFiltrosHashes: expect.objectContaining({
        _type: 'arrayContains', _value: ['categoria:Ativo', 'origem:Indicação', 'tag:Retorno']
      }),
      id: expect.objectContaining({ _type: 'raw', _objectLiteralParameters: expect.objectContaining({
        tenantPrioridade: 'tenant-1', faixaPrioridade: 'alta'
      }) })
    }));
  });

  it('combina prioridade efetiva e ausencia de consulta futura no mesmo filtro paginado', async () => {
    const repositorio = { findAndCount: jest.fn(async (_opcoes: unknown) => [[], 0]) };
    const servico = new ServicoPacientes(
      { executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
        operacao(criarGerenciadorFake(repositorio))) } as never,
      {} as never,
      limitesPermitidos as never
    );
    await servico.listar('tenant-1', usuarioColaborador, 2, 25, { pagina: 2, limite: 25, risco: 'medio', semProximaConsulta: true });
    const where = (repositorio.findAndCount as jest.Mock).mock.calls[0][0].where;
    const sql = where.id._getSql('paciente.id');
    expect(sql).toContain('agenda_consultas consulta');
    expect(sql).toContain('prioridades_acompanhamento_paciente prioridade');
    expect(sql).toContain(' AND ');
    expect(where.id._objectLiteralParameters).toEqual(expect.objectContaining({
      tenantBusca: 'tenant-1', tenantPrioridade: 'tenant-1', faixaPrioridade: 'media'
    }));
    expect(repositorio.findAndCount).toHaveBeenCalledWith(expect.objectContaining({ skip: 25, take: 25 }));
  });

  it('nao consulta indices protegidos com tenant divergente da credencial', async () => {
    const executar = jest.fn();
    const servico = new ServicoPacientes({ executar } as never, {} as never, limitesPermitidos as never);
    await expect(servico.listar('outro-tenant', usuarioColaborador, 1, 25, {
      pagina: 1, limite: 25, tag: 'Retorno'
    })).rejects.toThrow(ForbiddenException);
    expect(executar).not.toHaveBeenCalled();
  });

  it('deve incluir a ultima consulta concluida e a proxima consulta do proprio tenant', async () => {
    const agora = Date.now();
    const repositorioPacientes = {
      findAndCount: jest.fn(async () => [[
        {
          id: 'paciente-1', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-1',
          nomeCriptografado: Buffer.from('cripto:Maria'), statusAdesao: 'em_acompanhamento', scoreRisco: '20',
          criadoEm: new Date(agora - 10_000), atualizadoEm: new Date(agora - 10_000)
        }
      ], 1])
    };
    const repositorioAgenda = {
      find: jest.fn(async () => [
        { pacienteId: 'paciente-1', status: 'concluida', inicioEm: new Date(agora - 86_400_000) },
        { pacienteId: 'paciente-1', status: 'agendada', inicioEm: new Date(agora + 172_800_000) },
        { pacienteId: 'paciente-1', status: 'agendada', inicioEm: new Date(agora + 86_400_000) }
      ])
    };
    const servico = new ServicoPacientes(
      { executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) => operacao(criarGerenciadorFake({ paciente: repositorioPacientes, agenda: repositorioAgenda }))) } as never,
      { descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('cripto:', '')) } as never,
      limitesPermitidos as never
    );

    const resposta = await servico.listar('tenant-1', usuarioColaborador);

    expect(repositorioAgenda.find).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId: 'tenant-1', pacienteId: expect.any(Object) } }));
    expect(resposta.itens[0]).toEqual(expect.objectContaining({
      ultimaConsultaConcluidaEm: new Date(agora - 86_400_000),
      proximaConsultaEm: new Date(agora + 86_400_000)
    }));
  });

  it('deve bloquear criacao de paciente quando limite do plano for atingido', async () => {
    const repositorio = {
      create: jest.fn((dados: Record<string, unknown>) => dados),
      save: jest.fn(async (dados: Record<string, unknown>) => ({ id: 'paciente-1', ...dados }))
    };
    const executorTenant = {
      executar: jest.fn((tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
        operacao(criarGerenciadorFake(repositorio))
      )
    };
    const limites = {
      checarLimite: jest.fn(async () => ({
        permitido: false,
        recurso: 'pacientes',
        plano: 'Plano gratuito',
        uso: 25,
        limite: 25,
        restante: 0,
        mensagem: 'Limite de pacientes atingido para o Plano gratuito.'
      }))
    };
    const servico = new ServicoPacientes(
      executorTenant as never,
      { criptografar: jest.fn(), descriptografar: jest.fn() } as never,
      limites as never
    );

    await expect(
      servico.criar(
        'tenant-1',
        {
          profissionalResponsavelId: 'profissional-1',
          nome: 'Maria',
          contato: 'maria@example.com'
        },
        usuarioColaborador
      )
    ).rejects.toThrow('Limite de pacientes atingido para o Plano gratuito.');

    expect(limites.checarLimite).toHaveBeenCalledWith('tenant-1', 'pacientes');
    expect(repositorio.save).not.toHaveBeenCalled();
  });

  it('deve impedir criar paciente com profissional responsavel de outro tenant', async () => {
    const repositorioPacientes = {
      create: jest.fn((dados: Record<string, unknown>) => dados),
      save: jest.fn(async (dados: Record<string, unknown>) => ({ id: 'paciente-1', ...dados }))
    };
    const repositorioProfissionais = {
      findOne: jest.fn(async () => null)
    };
    const gerenciador = criarGerenciadorFake({
      paciente: repositorioPacientes,
      profissional: repositorioProfissionais
    });
    const servico = new ServicoPacientes(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao(gerenciador)
        )
      } as never,
      { criptografar: jest.fn(), descriptografar: jest.fn() } as never,
      limitesPermitidos as never
    );

    await expect(
      servico.criar(
        'tenant-1',
        {
          profissionalResponsavelId: 'profissional-tenant-2',
          nome: 'Maria',
          contato: 'maria@example.com'
        },
        usuarioColaborador
      )
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(repositorioProfissionais.findOne).toHaveBeenCalledWith({
      where: { id: 'profissional-tenant-2', tenantId: 'tenant-1', arquivadoEm: expect.any(Object) }
    });
    expect(repositorioPacientes.save).not.toHaveBeenCalled();
  });

  it('deve impedir atualizar paciente para profissional responsavel de outro tenant', async () => {
    const paciente = {
      statusCicloVida: 'ACTIVE' as const,
      id: 'paciente-1',
      tenantId: 'tenant-1',
      profissionalResponsavelId: 'profissional-1',
      nomeCriptografado: Buffer.from('cripto:Maria'),
      contatoCriptografado: Buffer.from('cripto:maria@example.com'),
      statusAdesao: 'novo',
      scoreRisco: '0'
    };
    const repositorioPacientes = {
      findOne: jest.fn(async () => paciente),
      save: jest.fn(async (dados: Record<string, unknown>) => dados)
    };
    const repositorioProfissionais = {
      findOne: jest.fn(async () => null)
    };
    const servico = new ServicoPacientes(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao(
            criarGerenciadorFake({
              paciente: repositorioPacientes,
              profissional: repositorioProfissionais
            })
          )
        )
      } as never,
      {
        criptografar: jest.fn(),
        descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('cripto:', ''))
      } as never,
      limitesPermitidos as never
    );

    await expect(
      servico.atualizar(
        'tenant-1',
        'paciente-1',
        {
          profissionalResponsavelId: 'profissional-tenant-2'
        },
        usuarioColaborador
      )
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(repositorioProfissionais.findOne).toHaveBeenCalledWith({
      where: { id: 'profissional-tenant-2', tenantId: 'tenant-1', arquivadoEm: expect.any(Object) }
    });
    expect(repositorioPacientes.save).not.toHaveBeenCalled();
  });

  it('deve retornar pacientes com campos sensiveis descriptografados na listagem', async () => {
    const repositorio = {
      findAndCount: jest.fn(async () => [
        [
          {
            id: 'paciente-1',
            tenantId: 'tenant-1',
            profissionalResponsavelId: 'profissional-1',
            nomeCriptografado: Buffer.from('cripto:Maria'),
            contatoCriptografado: Buffer.from('cripto:maria@example.com'),
            statusAdesao: 'novo',
            scoreRisco: '58.75',
            criadoEm: new Date('2026-01-01T00:00:00Z'),
            atualizadoEm: new Date('2026-01-01T00:00:00Z')
          }
        ],
        1
      ])
    };
    const servico = new ServicoPacientes(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao(criarGerenciadorFake(repositorio))
        )
      } as never,
      {
        criptografar: jest.fn(),
        descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('cripto:', ''))
      } as never,
      limitesPermitidos as never
    );

    const resposta = await servico.listar('tenant-1', usuarioColaborador);

    expect(resposta.itens[0]).toEqual(expect.objectContaining({ nome: 'Maria', contato: 'maria@example.com' }));
    expect(resposta.itens[0]).not.toHaveProperty('scoreRisco');
  });

  it('deve exibir contato principal quando paciente possui contato estruturado pelo portal', async () => {
    const repositorio = {
      findAndCount: jest.fn(async () => [
        [
          {
            id: 'paciente-1',
            tenantId: 'tenant-1',
            profissionalResponsavelId: 'profissional-1',
            nomeCriptografado: Buffer.from('cripto:Maria'),
            contatoCriptografado: Buffer.from(
              'cripto:{"email":"maria@example.com","whatsapp":"5511999999999","preferencias":{"email":true,"whatsapp":false}}'
            ),
            statusAdesao: 'novo',
            scoreRisco: '0',
            criadoEm: new Date('2026-01-01T00:00:00Z'),
            atualizadoEm: new Date('2026-01-01T00:00:00Z')
          }
        ],
        1
      ])
    };
    const servico = new ServicoPacientes(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao(criarGerenciadorFake(repositorio))
        )
      } as never,
      {
        criptografar: jest.fn(),
        descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('cripto:', ''))
      } as never,
      limitesPermitidos as never
    );

    const resposta = await servico.listar('tenant-1', usuarioColaborador);

    expect(resposta.itens[0]).toEqual(expect.objectContaining({ nome: 'Maria', contato: 'maria@example.com' }));
  });

  it('deve falhar ao arquivar paciente inexistente', async () => {
    const repositorio = {
      findOne: jest.fn(async () => null),
      update: jest.fn(async () => ({ affected: 0 }))
    };
    const servico = new ServicoPacientes(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao(criarGerenciadorFake(repositorio))
        )
      } as never,
      { criptografar: jest.fn(), descriptografar: jest.fn() } as never,
      limitesPermitidos as never
    );

    await expect(servico.arquivar('tenant-1', 'paciente-inexistente', usuarioColaborador)).rejects.toBeInstanceOf(
      NotFoundException
    );
  });

  describe('lixeira e restauracao', () => {
    it('lista somente arquivados e preserva o escopo do Professional', async () => {
      const repositorioProfissionais = {
        findOne: jest.fn(async () => ({ id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' }))
      };
      const repositorioPacientes = {
        findAndCount: jest.fn(async () => [[{
          id: 'paciente-1', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-1',
          nomeCriptografado: Buffer.from('cripto:Maria'), statusAdesao: 'aderente', scoreRisco: '20',
          arquivadoEm: new Date('2026-08-01T10:00:00.000Z'), criadoEm: new Date('2026-01-01T10:00:00.000Z')
        }], 1])
      };
      const servico = new ServicoPacientes(
        { executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao(criarGerenciadorFake({ paciente: repositorioPacientes, profissional: repositorioProfissionais }))) } as never,
        { descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('cripto:', '')) } as never,
        limitesPermitidos as never
      );

      const resultado = await servico.listarArquivados('tenant-1', usuarioProfissional, 1, 25);

      expect(repositorioPacientes.findAndCount).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-1', arquivadoEm: expect.any(Object) })
      }));
      expect(resultado.itens[0]).toEqual(expect.objectContaining({ nome: 'Maria', arquivadoEm: new Date('2026-08-01T10:00:00.000Z') }));
    });

    it('arquiva sem apagar o status clinico anterior', async () => {
      const repositorio = { findOne: jest.fn(async () => ({ id: 'paciente-1', statusCicloVida: 'ACTIVE' })), update: jest.fn(async () => ({ affected: 1 })) };
      const servico = new ServicoPacientes(
        { executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) => operacao(criarGerenciadorFake(repositorio))) } as never,
        {} as never,
        limitesPermitidos as never
      );

      const cascata = jest.spyOn(vinculosRepresentacao, 'revogarVinculosDoPaciente');
      await servico.arquivar('tenant-1', 'paciente-1', usuarioColaborador);

      expect(repositorio.update).toHaveBeenCalledWith(expect.any(Object), { arquivadoEm: expect.any(Date) });
      // FOOD06 P2d-3a: arquivar encerra as representações; restaurar não as revive.
      expect(cascata).toHaveBeenCalledWith(expect.anything(), 'tenant-1', 'paciente-1', usuarioColaborador.usuarioId, 'arquivamento');
      cascata.mockRestore();
    });

    it('restaura paciente arquivado somente se houver vaga no plano', async () => {
      const repositorio = { findOne: jest.fn(async () => ({ id: 'paciente-1', statusCicloVida: 'ACTIVE' })), update: jest.fn(async () => ({ affected: 1 })) };
      const portalCliente = { checarLimite: jest.fn(async () => ({ permitido: true })) };
      const servico = new ServicoPacientes(
        { executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) => operacao(criarGerenciadorFake(repositorio))) } as never,
        {} as never,
        portalCliente as never
      );

      await servico.restaurar('tenant-1', 'paciente-1', usuarioColaborador);

      expect(portalCliente.checarLimite).toHaveBeenCalledWith('tenant-1', 'pacientes');
      expect(repositorio.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'paciente-1', tenantId: 'tenant-1', arquivadoEm: expect.any(Object) }),
        { arquivadoEm: null }
      );
    });
  });

  it('deve montar prontuario longitudinal do paciente com agenda, formularios, respostas e mensagens', async () => {
    const paciente = {
      statusCicloVida: 'ACTIVE' as const,
      id: 'paciente-1',
      tenantId: 'tenant-1',
      profissionalResponsavelId: 'profissional-1',
      nomeCriptografado: Buffer.from('cripto:Maria'),
      contatoCriptografado: Buffer.from('cripto:maria@example.com'),
      statusAdesao: 'risco',
      scoreRisco: '82',
      ultimoCheckinEm: new Date('2026-07-21T10:00:00.000Z'),
      criadoEm: new Date('2026-07-01T10:00:00.000Z'),
      atualizadoEm: new Date('2026-07-21T10:00:00.000Z')
    };
    const coletasFind = jest.fn(async () => []);
    const marcadoresFind = jest.fn(async () => []);
    const repositorios = new Map<unknown, Record<string, unknown>>([
      [
        PacienteOrm,
        {
          findOne: jest.fn(async () => paciente)
        }
      ],
      [
        AgendaConsultaOrm,
        {
          find: jest.fn(async () => [
            {
              id: 'consulta-1',
              tenantId: 'tenant-1',
              pacienteId: 'paciente-1',
              titulo: 'Consulta de retorno',
              inicioEm: new Date('2026-07-22T13:00:00.000Z'),
              fimEm: new Date('2026-07-22T14:00:00.000Z'),
              status: 'agendada',
              local: 'Online'
            }
          ])
        }
      ],
      [ColetaExameLaboratorialOrm, { find: coletasFind }],
      [MarcadorExameLaboratorialOrm, { find: marcadoresFind }],
      [
        EnvioQuestionarioOrm,
        {
          find: jest.fn(async () => [
            {
              id: 'envio-1',
              tenantId: 'tenant-1',
              pacienteId: 'paciente-1',
              questionarioId: 'questionario-1',
              status: 'enviado',
              enviadoEm: new Date('2026-07-20T13:00:00.000Z'),
              expiraEm: new Date('2026-07-25T13:00:00.000Z')
            }
          ])
        }
      ],
      [
        RespostaCheckinOrm,
        {
          find: jest.fn(async () => [
            {
              id: 'resposta-1',
              tenantId: 'tenant-1',
              pacienteId: 'paciente-1',
              envioQuestionarioId: 'envio-1',
              scoreFinal: '74.5',
              finalizadoEm: new Date('2026-07-21T15:00:00.000Z'),
              criadoEm: new Date('2026-07-21T14:55:00.000Z')
            }
          ])
        }
      ],
      [
        LogDiarioRapidoOrm,
        {
          find: jest.fn(async () => [
            {
              id: 'diario-1',
              tenantId: 'tenant-1',
              pacienteId: 'paciente-1',
              tipo: 'humor',
              valor: { humor: 'bem', adesaoPlano: 85, sintomas: 'Sono leve' },
              registradoEm: new Date('2026-07-21T18:00:00.000Z')
            }
          ])
        }
      ],
      [
        QuestionarioOrm,
        {
          find: jest.fn(async () => [
            {
              id: 'questionario-1',
              tenantId: 'tenant-1',
              titulo: 'Check-in semanal',
              status: 'publicado',
              versao: 2
            }
          ])
        }
      ],
      [
        AcompanhamentoTarefaOrm,
        {
          find: jest.fn(async () => [])
        }
      ],
      [
        EvolucaoClinicaOrm,
        {
          find: jest.fn(async () => [])
        }
      ],
      [
        MensagemNotificacaoOrm,
        {
          find: jest.fn(async () => [
            {
              id: 'mensagem-1',
              tenantId: 'tenant-1',
              pacienteId: 'paciente-1',
              status: 'recebido',
              payload: { texto: 'Estou com duvida no plano.' },
              criadoEm: new Date('2026-07-22T16:00:00.000Z')
            }
          ])
        }
      ],
      [AvaliacaoAntropometricaOrm, { find: jest.fn(async () => []) }],
      [CondutaTerapeuticaOrm, { find: jest.fn(async () => []) }]
    ]);
    const linhasCanonicas = [
      {
        id: 'mensagem-1', tipo: 'mensagem', titulo: 'Mensagem recebida', data: '2026-07-22T16:00:00.000Z',
        status: 'recebido', origemId: 'mensagem-1', origem: 'Comunicacoes', metadados: {}
      },
      {
        id: 'consulta-1', tipo: 'consulta', titulo: 'Consulta de retorno', data: '2026-07-22T13:00:00.000Z',
        status: 'agendada', origemId: 'consulta-1', origem: 'Agenda',
        metadados: { fimEm: '2026-07-22T14:00:00.000Z' }
      },
      {
        id: 'diario-1', tipo: 'checkin_rapido', titulo: 'Registro de habitos', data: '2026-07-21T18:00:00.000Z',
        status: 'registrado', origemId: 'diario-1', origem: 'Portal do paciente', metadados: { tipoDiario: 'humor' }
      },
      {
        id: 'resposta-1', tipo: 'resposta_formulario', titulo: 'Resposta de formulário', data: '2026-07-21T15:00:00.000Z',
        status: 'finalizado', origemId: 'envio-1', origem: 'Formularios', metadados: { envioQuestionarioId: 'envio-1' }
      },
      {
        id: 'envio-1', tipo: 'formulario', titulo: 'Formulario', data: '2026-07-20T13:00:00.000Z',
        status: 'enviado', origemId: 'questionario-1', origem: 'Formularios',
        metadados: { envioQuestionarioId: 'envio-1', expiraEm: '2026-07-25T13:00:00.000Z' }
      }
    ];
    const servico = new ServicoPacientes(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao({
            getRepository: jest.fn((entidade) => repositorios.get(entidade)),
            query: jest.fn(async () => linhasCanonicas)
          })
        )
      } as never,
      {
        criptografar: jest.fn(),
        descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('cripto:', ''))
      } as never,
      limitesPermitidos as never
    );

    const prontuario = await servico.obterProntuario('tenant-1', 'paciente-1', {
      ...usuarioColaborador,
      permissoes: ['comunicacoes.mensagens.ler']
    });

    expect(prontuario.paciente).toEqual(expect.objectContaining({ id: 'paciente-1', nome: 'Maria', contato: 'maria@example.com' }));
    expect(prontuario.resumo).toEqual({
      consultas: 1,
      formulariosPendentes: 1,
      respostas: 1,
      checkinsRapidos: 1,
      mensagens: 1,
      evolucoes: 0,
      tarefasPendentes: 0,
      ultimoEventoEm: new Date('2026-07-22T16:00:00.000Z'),
      ultimoAtendimento: undefined,
      planoAtual: undefined,
      tarefaVencida: undefined,
      falhaComunicacao: undefined,
      indicadoresRecentes: [
        {
          tipo: 'adesao',
          valor: '85%',
          fonte: 'Registro de habitos',
          registradoEm: new Date('2026-07-21T18:00:00.000Z')
        },
        {
          tipo: 'sintomas',
          valor: 'Sono leve',
          fonte: 'Registro de habitos',
          registradoEm: new Date('2026-07-21T18:00:00.000Z')
        }
      ],
      proximaConduta: {
        tipo: 'formulario_pendente',
        titulo: 'Acompanhar formulário pendente',
        descricao: '1 envio(s) aguardando resposta do paciente.',
        destino: 'formularios',
        referenciaId: 'envio-1',
        dataReferencia: new Date('2026-07-20T13:00:00.000Z')
      },
      leituraClinica: {
        deltaUltimaAvaliacao: [],
        deltaDesdeInicio: [],
        objetivoPlanoVigente: undefined,
        condutasVencendo: []
      }
    });
    expect(prontuario.resumo.leituraClinica.examesForaFaixa).toBeUndefined();
    expect(coletasFind).not.toHaveBeenCalled();
    expect(marcadoresFind).not.toHaveBeenCalled();
    expect(prontuario.linhaDoTempo.map((evento: { tipo: string }) => evento.tipo)).toEqual([
      'mensagem',
      'consulta',
      'checkin_rapido',
      'resposta_formulario',
      'formulario'
    ]);
    expect(prontuario.linhaDoTempo[0]).toEqual(
      expect.objectContaining({
        titulo: 'Mensagem recebida',
        descricao: 'Estou com duvida no plano.'
      })
    );
    expect(prontuario.linhaDoTempo[2]).toEqual(
      expect.objectContaining({
        tipo: 'checkin_rapido',
        titulo: 'Registro de humor',
        descricao: 'Humor: bem - Adesão ao plano: 85% - Sintomas: Sono leve'
      })
    );
    expect(prontuario.linhaDoTempo[3]).toEqual(
      expect.objectContaining({
        titulo: 'Resposta de Check-in semanal',
        descricao: 'Score final 74.5'
      })
    );
  });

  it('nao deve incluir mensagens na linha do tempo do prontuario sem a permissao comunicacoes.mensagens.ler', async () => {
    const paciente = {
      statusCicloVida: 'ACTIVE' as const,
      id: 'paciente-1',
      tenantId: 'tenant-1',
      profissionalResponsavelId: 'profissional-1',
      nomeCriptografado: Buffer.from('cripto:Maria'),
      statusAdesao: 'novo',
      scoreRisco: '0',
      criadoEm: new Date('2026-07-01T10:00:00.000Z'),
      atualizadoEm: new Date('2026-07-01T10:00:00.000Z')
    };
    const repositorios = new Map<unknown, Record<string, unknown>>([
      [PacienteOrm, { findOne: jest.fn(async () => paciente) }],
      [AgendaConsultaOrm, { find: jest.fn(async () => []) }],
      [EnvioQuestionarioOrm, { find: jest.fn(async () => []) }],
      [RespostaCheckinOrm, { find: jest.fn(async () => []) }],
      [LogDiarioRapidoOrm, { find: jest.fn(async () => []) }],
      [QuestionarioOrm, { find: jest.fn(async () => []) }],
      [EvolucaoClinicaOrm, { find: jest.fn(async () => []) }],
      [AcompanhamentoTarefaOrm, { find: jest.fn(async () => []) }],
      [
        MensagemNotificacaoOrm,
        {
          find: jest.fn(async () => [
            {
              id: 'mensagem-1',
              tenantId: 'tenant-1',
              pacienteId: 'paciente-1',
              status: 'recebido',
              payload: { texto: 'Conteudo sensivel da mensagem.' },
              criadoEm: new Date('2026-07-22T16:00:00.000Z')
            }
          ])
        }
      ],
      [AvaliacaoAntropometricaOrm, { find: jest.fn(async () => []) }],
      [CondutaTerapeuticaOrm, { find: jest.fn(async () => []) }]
    ]);
    const servico = new ServicoPacientes(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao({
            getRepository: jest.fn((entidade) => repositorios.get(entidade)),
            query: jest.fn(async (sql: string) => (/^\s*update\s/i.test(String(sql)) ? [[], 0] : []))
          })
        )
      } as never,
      {
        criptografar: jest.fn(),
        descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('cripto:', ''))
      } as never,
      limitesPermitidos as never
    );

    const prontuario = await servico.obterProntuario('tenant-1', 'paciente-1', {
      ...usuarioColaborador,
      permissoes: []
    });

    expect(prontuario.linhaDoTempo).toHaveLength(0);
    expect(prontuario.resumo.mensagens).toBe(1);
    expect(prontuario.resumo.falhaComunicacao).toBeUndefined();
  });

  it('prioriza falha de comunicacao e projeta contexto operacional conforme permissoes', async () => {
    const paciente = {
      statusCicloVida: 'ACTIVE' as const,
      id: 'paciente-1',
      tenantId: 'tenant-1',
      profissionalResponsavelId: 'profissional-1',
      nomeCriptografado: Buffer.from('cripto:Maria'),
      statusAdesao: 'em_acompanhamento',
      scoreRisco: '40',
      criadoEm: new Date('2026-07-01T10:00:00.000Z'),
      atualizadoEm: new Date('2026-07-01T10:00:00.000Z')
    };
    const repositorios = new Map<unknown, Record<string, unknown>>([
      [PacienteOrm, { findOne: jest.fn(async () => paciente) }],
      [
        AgendaConsultaOrm,
        {
          find: jest.fn(async () => [
            {
              id: 'consulta-futura', tenantId: 'tenant-1', pacienteId: 'paciente-1',
              titulo: 'Retorno', inicioEm: new Date('2099-09-10T13:00:00.000Z'),
              fimEm: new Date('2099-09-10T14:00:00.000Z'), status: 'agendada'
            },
            {
              id: 'consulta-concluida', tenantId: 'tenant-1', pacienteId: 'paciente-1',
              titulo: 'Consulta inicial', inicioEm: new Date('2026-07-10T13:00:00.000Z'),
              fimEm: new Date('2026-07-10T14:00:00.000Z'), status: 'concluida'
            }
          ])
        }
      ],
      [EnvioQuestionarioOrm, { find: jest.fn(async () => []) }],
      [RespostaCheckinOrm, { find: jest.fn(async () => []) }],
      [LogDiarioRapidoOrm, { find: jest.fn(async () => []) }],
      [QuestionarioOrm, { find: jest.fn(async () => []) }],
      [EvolucaoClinicaOrm, { find: jest.fn(async () => []) }],
      [
        AcompanhamentoTarefaOrm,
        {
          find: jest.fn(async () => [{
            id: 'tarefa-vencida', tenantId: 'tenant-1', pacienteId: 'paciente-1',
            profissionalId: 'profissional-1', titulo: 'Revisar exames', status: 'pendente',
            prioridade: 'alta', categoria: 'tarefa', vencimentoEm: new Date('2026-07-20T13:00:00.000Z'),
            criadoEm: new Date('2026-07-18T13:00:00.000Z')
          }])
        }
      ],
      [
        MensagemNotificacaoOrm,
        {
          find: jest.fn(async () => [{
            id: 'mensagem-falha', tenantId: 'tenant-1', pacienteId: 'paciente-1',
            status: 'falhou', payload: {}, criadoEm: new Date('2026-07-22T16:00:00.000Z')
          }])
        }
      ],
      [
        PlanoAlimentarOrm,
        {
          findOne: jest.fn(async () => ({
            id: 'plano-1', tenantId: 'tenant-1', pacienteId: 'paciente-1',
            versaoPublicadaAtualId: 'versao-2', atualizadoEm: new Date('2026-07-21T12:00:00.000Z')
          }))
        }
      ],
      [
        PlanoAlimentarVersaoOrm,
        {
          findOne: jest.fn(async () => ({
            id: 'versao-2', tenantId: 'tenant-1', planoId: 'plano-1', numero: 2,
            publicadaEm: new Date('2026-07-21T12:00:00.000Z')
          }))
        }
      ],
      [AvaliacaoAntropometricaOrm, { find: jest.fn(async () => []) }],
      [CondutaTerapeuticaOrm, { find: jest.fn(async () => []) }],
      [PlanoAlimentarEscolhaPacienteOrm, { count: jest.fn(async () => 0) }]
    ]);
    const servico = new ServicoPacientes(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao({
            getRepository: jest.fn((entidade) => repositorios.get(entidade)),
            query: jest.fn(async (sql: string) => (/^\s*update\s/i.test(String(sql)) ? [[], 0] : []))
          })
        )
      } as never,
      {
        criptografar: jest.fn(),
        descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('cripto:', ''))
      } as never,
      limitesPermitidos as never
    );

    const prontuario = await servico.obterProntuario('tenant-1', 'paciente-1', {
      ...usuarioColaborador,
      permissoes: ['planos_alimentares.ler', 'comunicacoes.mensagens.ler']
    });

    expect(prontuario.resumo).toEqual(expect.objectContaining({
      ultimoAtendimento: {
        consultaId: 'consulta-concluida',
        titulo: 'Consulta inicial',
        concluidaEm: new Date('2026-07-10T13:00:00.000Z')
      },
      planoAtual: {
        planoId: 'plano-1',
        versaoId: 'versao-2',
        numeroVersao: 2,
        publicadaEm: new Date('2026-07-21T12:00:00.000Z')
      },
      tarefaVencida: {
        tarefaId: 'tarefa-vencida',
        titulo: 'Revisar exames',
        vencimentoEm: new Date('2026-07-20T13:00:00.000Z')
      },
      falhaComunicacao: {
        mensagemId: 'mensagem-falha',
        registradaEm: new Date('2026-07-22T16:00:00.000Z')
      },
      proximaConduta: expect.objectContaining({
        tipo: 'falha_comunicacao',
        destino: 'mensagens',
        referenciaId: 'mensagem-falha'
      })
    }));
  });

  it('deve criar evolucao clinica privada criptografada e listar no prontuario', async () => {
    const paciente = {
      statusCicloVida: 'ACTIVE' as const,
      id: 'paciente-1',
      tenantId: 'tenant-1',
      profissionalResponsavelId: 'profissional-1',
      nomeCriptografado: Buffer.from('cripto:Maria'),
      statusAdesao: 'em_acompanhamento',
      scoreRisco: '40',
      criadoEm: new Date('2026-07-01T10:00:00.000Z'),
      atualizadoEm: new Date('2026-07-01T10:00:00.000Z')
    };
    const evolucoesSalvas: Record<string, unknown>[] = [];
    const repositorios = new Map<unknown, Record<string, unknown>>([
      [PacienteOrm, { findOne: jest.fn(async () => paciente) }],
      [AgendaConsultaOrm, { find: jest.fn(async () => []) }],
      [EnvioQuestionarioOrm, { find: jest.fn(async () => []) }],
      [RespostaCheckinOrm, { find: jest.fn(async () => []) }],
      [LogDiarioRapidoOrm, { find: jest.fn(async () => []) }],
      [QuestionarioOrm, { find: jest.fn(async () => []) }],
      [MensagemNotificacaoOrm, { find: jest.fn(async () => []) }],
      [AcompanhamentoTarefaOrm, { find: jest.fn(async () => []) }],
      [
        EvolucaoClinicaOrm,
        {
          create: jest.fn((dados: Record<string, unknown>) => dados),
          save: jest.fn(async (dados: Record<string, unknown>) => {
            const salvo = {
              id: 'evolucao-1',
              criadoEm: new Date('2026-07-22T17:00:00.000Z'),
              atualizadoEm: new Date('2026-07-22T17:00:00.000Z'),
              ...dados
            };
            evolucoesSalvas.push(salvo);
            return salvo;
          }),
          find: jest.fn(async () => evolucoesSalvas)
        }
      ],
      [AvaliacaoAntropometricaOrm, { find: jest.fn(async () => []) }],
      [CondutaTerapeuticaOrm, { find: jest.fn(async () => []) }]
    ]);
    const servico = new ServicoPacientes(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao({
            getRepository: jest.fn((entidade) => repositorios.get(entidade)),
            query: jest.fn(async () =>
              evolucoesSalvas.map((evolucao) => ({
                id: evolucao.id,
                tipo: 'evolucao_clinica',
                titulo: null,
                tituloCriptografado: evolucao.tituloCriptografado,
                data: (evolucao.criadoEm as Date).toISOString(),
                status: evolucao.tipo,
                origemId: evolucao.id,
                origem: 'Prontuario',
                autorUsuarioId: evolucao.autorUsuarioId,
                metadados: { visibilidade: evolucao.visibilidade }
              }))
            )
          })
        )
      } as never,
      {
        criptografar: jest.fn((valor: string) => Buffer.from(`cripto:${valor}`)),
        descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('cripto:', ''))
      } as never,
      limitesPermitidos as never
    );

    const evolucao = await servico.criarEvolucaoClinica(
      'tenant-1',
      'paciente-1',
      'usuario-profissional-1',
      {
        titulo: 'Consulta inicial',
        conteudo: 'Paciente relatou melhora de adesao.',
        tipo: 'consulta',
        visibilidade: 'privada'
      },
      usuarioColaborador
    );
    const prontuario = await servico.obterProntuario('tenant-1', 'paciente-1', usuarioColaborador);

    expect(evolucao).toEqual(
      expect.objectContaining({
        pacienteId: 'paciente-1',
        autorUsuarioId: 'usuario-profissional-1',
        titulo: 'Consulta inicial',
        conteudo: 'Paciente relatou melhora de adesao.',
        tipo: 'consulta',
        visibilidade: 'privada'
      })
    );
    expect(evolucoesSalvas[0]).toEqual(
      expect.objectContaining({
        tenantId: 'tenant-1',
        conteudoCriptografado: Buffer.from('cripto:Paciente relatou melhora de adesao.')
      })
    );
    expect(prontuario.resumo.evolucoes).toBe(1);
    expect(prontuario.linhaDoTempo[0]).toEqual(
      expect.objectContaining({
        tipo: 'evolucao_clinica',
        titulo: 'Consulta inicial'
      })
    );
    expect(prontuario.linhaDoTempo[0]).not.toHaveProperty('descricao');
  });

  describe('PB-24 (Fase 275): vinculo opcional com consulta', () => {
    const paciente = {
      statusCicloVida: 'ACTIVE' as const,
      id: 'paciente-1',
      tenantId: 'tenant-1',
      profissionalResponsavelId: 'profissional-1',
      nomeCriptografado: Buffer.from('cripto:Maria'),
      statusAdesao: 'em_acompanhamento',
      scoreRisco: '40',
      criadoEm: new Date('2026-07-01T10:00:00.000Z'),
      atualizadoEm: new Date('2026-07-01T10:00:00.000Z')
    };

    function montarServicoComEvolucoes(agenda: Record<string, unknown>[]) {
      const evolucoesSalvas: Record<string, unknown>[] = [];
      const repositorios = new Map<unknown, Record<string, unknown>>([
        [PacienteOrm, { findOne: jest.fn(async () => paciente) }],
        [AgendaConsultaOrm, { findOne: jest.fn(async ({ where }: any) => agenda.find((c) => c.id === where.id && c.tenantId === where.tenantId && c.pacienteId === where.pacienteId) ?? null) }],
        [
          EvolucaoClinicaOrm,
          {
            create: jest.fn((dados: Record<string, unknown>) => dados),
            save: jest.fn(async (dados: Record<string, unknown>) => {
              const salvo = { id: 'evolucao-1', criadoEm: new Date('2026-07-22T17:00:00.000Z'), atualizadoEm: new Date('2026-07-22T17:00:00.000Z'), ...dados };
              evolucoesSalvas.push(salvo);
              return salvo;
            })
          }
        ]
      ]);
      const servico = new ServicoPacientes(
        { executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) => operacao({ getRepository: jest.fn((entidade) => repositorios.get(entidade)) })) } as never,
        { criptografar: jest.fn((valor: string) => Buffer.from(`cripto:${valor}`)), descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('cripto:', '')) } as never,
        limitesPermitidos as never
      );
      return { servico, evolucoesSalvas };
    }

    it('persiste consultaId na evolucao clinica quando a consulta pertence ao mesmo paciente', async () => {
      const { servico, evolucoesSalvas } = montarServicoComEvolucoes([{ id: 'consulta-1', tenantId: 'tenant-1', pacienteId: 'paciente-1' }]);

      const evolucao = await servico.criarEvolucaoClinica(
        'tenant-1',
        'paciente-1',
        'usuario-profissional-1',
        { titulo: 'Consulta inicial', conteudo: 'Paciente relatou melhora de adesao.', consultaId: 'consulta-1' },
        usuarioColaborador
      );

      expect(evolucao.consultaId).toBe('consulta-1');
      expect(evolucoesSalvas[0]).toEqual(expect.objectContaining({ consultaId: 'consulta-1' }));
    });

    it('rejeita com 404 (nao 403) quando a consulta e de outro paciente', async () => {
      const { servico } = montarServicoComEvolucoes([{ id: 'consulta-1', tenantId: 'tenant-1', pacienteId: 'outro-paciente' }]);

      await expect(
        servico.criarEvolucaoClinica(
          'tenant-1',
          'paciente-1',
          'usuario-profissional-1',
          { titulo: 'Consulta inicial', conteudo: 'Paciente relatou melhora de adesao.', consultaId: 'consulta-1' },
          usuarioColaborador
        )
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('lista as consultas recentes do paciente para o seletor', async () => {
      const consultas = [
        { id: 'consulta-1', titulo: 'Retorno', inicioEm: new Date('2026-07-20T13:00:00.000Z'), status: 'concluida' }
      ];
      const repositorios = new Map<unknown, Record<string, unknown>>([
        [PacienteOrm, { findOne: jest.fn(async () => paciente) }],
        [AgendaConsultaOrm, { find: jest.fn(async () => consultas) }]
      ]);
      const servico = new ServicoPacientes(
        { executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) => operacao({ getRepository: jest.fn((entidade) => repositorios.get(entidade)) })) } as never,
        { criptografar: jest.fn(), descriptografar: jest.fn() } as never,
        limitesPermitidos as never
      );

      const resultado = await servico.listarConsultasRecentes('tenant-1', 'paciente-1', usuarioColaborador);

      expect(resultado).toEqual([expect.objectContaining({ id: 'consulta-1', titulo: 'Retorno', status: 'concluida' })]);
    });
  });

  it('deve criar tarefa de acompanhamento e exibir pendencia no prontuario', async () => {
    const paciente = {
      statusCicloVida: 'ACTIVE' as const,
      id: 'paciente-1',
      tenantId: 'tenant-1',
      profissionalResponsavelId: 'profissional-1',
      nomeCriptografado: Buffer.from('cripto:Maria'),
      statusAdesao: 'em_acompanhamento',
      scoreRisco: '40',
      criadoEm: new Date('2026-07-01T10:00:00.000Z'),
      atualizadoEm: new Date('2026-07-01T10:00:00.000Z')
    };
    const tarefasSalvas: Record<string, unknown>[] = [];
    const repositorios = new Map<unknown, Record<string, unknown>>([
      [PacienteOrm, { findOne: jest.fn(async () => paciente) }],
      [AgendaConsultaOrm, { find: jest.fn(async () => []) }],
      [EnvioQuestionarioOrm, { find: jest.fn(async () => []) }],
      [RespostaCheckinOrm, { find: jest.fn(async () => []) }],
      [LogDiarioRapidoOrm, { find: jest.fn(async () => []) }],
      [QuestionarioOrm, { find: jest.fn(async () => []) }],
      [MensagemNotificacaoOrm, { find: jest.fn(async () => []) }],
      [EvolucaoClinicaOrm, { find: jest.fn(async () => []) }],
      [
        AcompanhamentoTarefaOrm,
        {
          create: jest.fn((dados: Record<string, unknown>) => dados),
          save: jest.fn(async (dados: Record<string, unknown>) => {
            const salvo = {
              id: 'tarefa-1',
              criadoEm: new Date('2026-07-22T18:00:00.000Z'),
              atualizadoEm: new Date('2026-07-22T18:00:00.000Z'),
              ...dados
            };
            tarefasSalvas.push(salvo);
            return salvo;
          }),
          find: jest.fn(async () => tarefasSalvas)
        }
      ],
      [AvaliacaoAntropometricaOrm, { find: jest.fn(async () => []) }],
      [CondutaTerapeuticaOrm, { find: jest.fn(async () => []) }]
    ]);
    const servico = new ServicoPacientes(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao({
            getRepository: jest.fn((entidade) => repositorios.get(entidade)),
            query: jest.fn(async () =>
              tarefasSalvas.map((tarefa) => ({
                id: tarefa.id,
                tipo: 'tarefa_acompanhamento',
                titulo: null,
                tituloCriptografado: tarefa.tituloCriptografado,
                data: (tarefa.vencimentoEm as Date) ?? (tarefa.criadoEm as Date),
                status: tarefa.status,
                origemId: tarefa.id,
                origem: 'Acompanhamento',
                metadados: { categoria: tarefa.categoria, prioridade: tarefa.prioridade }
              }))
            )
          })
        )
      } as never,
      {
        criptografar: jest.fn((valor: string) => Buffer.from(`cripto:${valor}`)),
        descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('cripto:', ''))
      } as never,
      limitesPermitidos as never
    );

    const tarefa = await servico.criarTarefaAcompanhamento(
      'tenant-1',
      'paciente-1',
      'usuario-profissional-1',
      {
        titulo: 'Beber agua no periodo da tarde',
        descricao: 'Meta diaria de 1 litro entre 13h e 18h.',
        categoria: 'meta',
        prioridade: 'media',
        vencimentoEm: '2026-07-29T18:00:00.000Z',
        exibirNoProgresso: true
      },
      usuarioColaborador
    );
    const prontuario = await servico.obterProntuario('tenant-1', 'paciente-1', usuarioColaborador);

    expect(tarefa).toEqual(
      expect.objectContaining({
        pacienteId: 'paciente-1',
        profissionalId: 'usuario-profissional-1',
        titulo: 'Beber agua no periodo da tarde',
        descricao: 'Meta diaria de 1 litro entre 13h e 18h.',
        categoria: 'meta',
        prioridade: 'media',
        status: 'pendente',
        exibirNoProgresso: true
      })
    );
    expect(tarefasSalvas[0]).toEqual(
      expect.objectContaining({
        tenantId: 'tenant-1',
        exibirNoProgresso: true,
        descricaoCriptografada: Buffer.from('cripto:Meta diaria de 1 litro entre 13h e 18h.')
      })
    );
    expect(prontuario.resumo.tarefasPendentes).toBe(1);
    expect(prontuario.linhaDoTempo[0]).toEqual(
      expect.objectContaining({
        tipo: 'tarefa_acompanhamento',
        titulo: 'Beber agua no periodo da tarde',
        status: 'pendente'
      })
    );
    expect(prontuario.linhaDoTempo[0]).not.toHaveProperty('descricao');
    await expect(servico.criarTarefaAcompanhamento(
      'tenant-1', 'paciente-1', 'usuario-profissional-1',
      { titulo: 'Tarefa comum', categoria: 'tarefa', exibirNoProgresso: true },
      usuarioColaborador
    )).rejects.toThrow('Somente metas podem ser destacadas');
    expect(tarefasSalvas).toHaveLength(1);
  });

  it('monta leituraClinica no resumo: deltas antropometricos, objetivo do plano vigente e condutas vencendo (PB-16)', async () => {
    const paciente = {
      statusCicloVida: 'ACTIVE' as const,
      id: 'paciente-1',
      tenantId: 'tenant-1',
      profissionalResponsavelId: 'profissional-1',
      nomeCriptografado: Buffer.from('cripto:Maria'),
      statusAdesao: 'em_acompanhamento',
      scoreRisco: '40',
      criadoEm: new Date('2026-01-01T10:00:00.000Z'),
      atualizadoEm: new Date('2026-01-01T10:00:00.000Z')
    };
    const coletasFind = jest.fn(async () => []);
    const marcadoresFind = jest.fn(async () => []);
    const avaliacaoAtual = {
      id: 'avaliacao-atual',
      pacienteId: 'paciente-1',
      avaliadaEm: '2026-07-20',
      protocolo: 'nenhum',
      medidasCriptografadas: Buffer.from(`cripto:${JSON.stringify({ pesoKg: 78 })}`),
      resultadoCriptografado: Buffer.from(
        `cripto:${JSON.stringify({ imc: 25, protocoloAplicado: 'nenhum', avisos: [] })}`
      ),
      criadoEm: new Date('2026-07-20T10:00:00.000Z')
    };
    const avaliacaoAnterior = {
      id: 'avaliacao-anterior',
      pacienteId: 'paciente-1',
      avaliadaEm: '2026-05-01',
      protocolo: 'nenhum',
      medidasCriptografadas: Buffer.from(`cripto:${JSON.stringify({ pesoKg: 80 })}`),
      resultadoCriptografado: Buffer.from(
        `cripto:${JSON.stringify({ imc: 25.8, protocoloAplicado: 'nenhum', avisos: [] })}`
      ),
      criadoEm: new Date('2026-05-01T10:00:00.000Z')
    };
    const avaliacaoPrimeira = {
      id: 'avaliacao-primeira',
      pacienteId: 'paciente-1',
      avaliadaEm: '2026-01-15',
      protocolo: 'nenhum',
      medidasCriptografadas: Buffer.from(`cripto:${JSON.stringify({ pesoKg: 90 })}`),
      resultadoCriptografado: Buffer.from(
        `cripto:${JSON.stringify({ imc: 29, protocoloAplicado: 'nenhum', avisos: [] })}`
      ),
      criadoEm: new Date('2026-01-15T10:00:00.000Z')
    };
    const condutaVencida = {
      id: 'conduta-vencida',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      profissionalId: 'profissional-1',
      tipo: 'orientacao',
      arquivadaEm: undefined
    };
    const condutaVigente = {
      id: 'conduta-vigente',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      profissionalId: 'profissional-1',
      tipo: 'meta',
      arquivadaEm: undefined
    };
    const repositorios = new Map<unknown, Record<string, unknown>>([
      [PacienteOrm, { findOne: jest.fn(async () => paciente) }],
      [AgendaConsultaOrm, { find: jest.fn(async () => []) }],
      [EnvioQuestionarioOrm, { find: jest.fn(async () => []) }],
      [RespostaCheckinOrm, { find: jest.fn(async () => []) }],
      [LogDiarioRapidoOrm, { find: jest.fn(async () => []) }],
      [QuestionarioOrm, { find: jest.fn(async () => []) }],
      [MensagemNotificacaoOrm, { find: jest.fn(async () => []) }],
      [EvolucaoClinicaOrm, { find: jest.fn(async () => []) }],
      [AcompanhamentoTarefaOrm, { find: jest.fn(async () => []) }],
      [ColetaExameLaboratorialOrm, { find: coletasFind }],
      [MarcadorExameLaboratorialOrm, { find: marcadoresFind }],
      [
        PlanoAlimentarOrm,
        {
          findOne: jest.fn(async () => ({
            id: 'plano-1',
            tenantId: 'tenant-1',
            pacienteId: 'paciente-1',
            versaoPublicadaAtualId: 'versao-1',
            atualizadoEm: new Date('2026-07-10T12:00:00.000Z')
          }))
        }
      ],
      [
        PlanoAlimentarVersaoOrm,
        {
          findOne: jest.fn(async () => ({
            id: 'versao-1',
            tenantId: 'tenant-1',
            planoId: 'plano-1',
            numero: 1,
            publicadaEm: new Date('2026-07-10T12:00:00.000Z'),
            objetivosCriptografados: Buffer.from('cripto:Reduzir 5kg em 3 meses.')
          }))
        }
      ],
      [
        AvaliacaoAntropometricaOrm,
        {
          find: jest.fn(async (opcoes: { order?: { avaliadaEm?: string } }) =>
            opcoes?.order?.avaliadaEm === 'ASC' ? [avaliacaoPrimeira] : [avaliacaoAtual, avaliacaoAnterior]
          )
        }
      ],
      [CondutaTerapeuticaOrm, { find: jest.fn(async () => [condutaVencida, condutaVigente]) }],
      [
        CondutaTerapeuticaVersaoOrm,
        {
          find: jest.fn(async () => [
            {
              condutaTerapeuticaId: 'conduta-vencida',
              numero: 1,
              publicadaEm: new Date('2026-01-01T00:00:00.000Z'),
              validadeFim: '2020-01-01'
            },
            {
              condutaTerapeuticaId: 'conduta-vigente',
              numero: 1,
              publicadaEm: new Date('2026-01-01T00:00:00.000Z'),
              validadeFim: '2099-01-01'
            }
          ])
        }
      ]
    ]);
    const servico = new ServicoPacientes(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao({
            getRepository: jest.fn((entidade) => repositorios.get(entidade)),
            query: jest.fn(async (sql: string) => (/^\s*update\s/i.test(String(sql)) ? [[], 0] : []))
          })
        )
      } as never,
      {
        criptografar: jest.fn(),
        descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('cripto:', ''))
      } as never,
      limitesPermitidos as never
    );

    const prontuario = await servico.obterProntuario('tenant-1', 'paciente-1', {
      ...usuarioColaborador,
      permissoes: ['pacientes.ler', 'planos_alimentares.ler']
    });

    expect(prontuario.resumo.leituraClinica.examesForaFaixa).toEqual({
      status: 'disponivel', coletasAnalisadas: 0, limiteColetas: 100, historicoTruncado: false,
      gruposAnalisados: 0, gruposNomeLivre: 0, semClassificacao: 0, duplicadosNaUltimaColeta: 0,
      totalForaFaixa: 0, itensLimitados: false, itens: []
    });
    expect(coletasFind).toHaveBeenCalledTimes(1);
    expect(marcadoresFind).not.toHaveBeenCalled();

    expect(prontuario.resumo.leituraClinica.deltaUltimaAvaliacao).toEqual([
      { campo: 'pesoKg', anterior: 80, atual: 78, variacao: -2 },
      { campo: 'imc', anterior: 25.8, atual: 25, variacao: -0.8 }
    ]);
    expect(prontuario.resumo.leituraClinica.deltaDesdeInicio).toEqual([
      { campo: 'pesoKg', anterior: 90, atual: 78, variacao: -12 },
      { campo: 'imc', anterior: 29, atual: 25, variacao: -4 }
    ]);
    expect(prontuario.resumo.leituraClinica.objetivoPlanoVigente).toBe('Reduzir 5kg em 3 meses.');
    expect(prontuario.resumo.leituraClinica.condutasVencendo).toEqual([
      {
        condutaId: 'conduta-vencida',
        tipo: 'orientacao',
        validadeFim: new Date('2020-01-01T00:00:00.000Z')
      }
    ]);
  });

  it('nao computa deltaDesdeInicio quando so ha uma avaliacao antropometrica registrada (PB-16)', async () => {
    const paciente = {
      statusCicloVida: 'ACTIVE' as const,
      id: 'paciente-1',
      tenantId: 'tenant-1',
      profissionalResponsavelId: 'profissional-1',
      nomeCriptografado: Buffer.from('cripto:Maria'),
      statusAdesao: 'novo',
      scoreRisco: '0',
      criadoEm: new Date('2026-01-01T10:00:00.000Z'),
      atualizadoEm: new Date('2026-01-01T10:00:00.000Z')
    };
    const avaliacaoUnica = {
      id: 'avaliacao-unica',
      pacienteId: 'paciente-1',
      avaliadaEm: '2026-07-20',
      protocolo: 'nenhum',
      medidasCriptografadas: Buffer.from(`cripto:${JSON.stringify({ pesoKg: 78 })}`),
      resultadoCriptografado: Buffer.from(
        `cripto:${JSON.stringify({ imc: 25, protocoloAplicado: 'nenhum', avisos: [] })}`
      ),
      criadoEm: new Date('2026-07-20T10:00:00.000Z')
    };
    const repositorios = new Map<unknown, Record<string, unknown>>([
      [PacienteOrm, { findOne: jest.fn(async () => paciente) }],
      [AgendaConsultaOrm, { find: jest.fn(async () => []) }],
      [EnvioQuestionarioOrm, { find: jest.fn(async () => []) }],
      [RespostaCheckinOrm, { find: jest.fn(async () => []) }],
      [LogDiarioRapidoOrm, { find: jest.fn(async () => []) }],
      [QuestionarioOrm, { find: jest.fn(async () => []) }],
      [MensagemNotificacaoOrm, { find: jest.fn(async () => []) }],
      [EvolucaoClinicaOrm, { find: jest.fn(async () => []) }],
      [AcompanhamentoTarefaOrm, { find: jest.fn(async () => []) }],
      [
        AvaliacaoAntropometricaOrm,
        {
          find: jest.fn(async (opcoes: { order?: { avaliadaEm?: string } }) =>
            opcoes?.order?.avaliadaEm === 'ASC' ? [avaliacaoUnica] : [avaliacaoUnica]
          )
        }
      ],
      [CondutaTerapeuticaOrm, { find: jest.fn(async () => []) }]
    ]);
    const servico = new ServicoPacientes(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao({
            getRepository: jest.fn((entidade) => repositorios.get(entidade)),
            query: jest.fn(async (sql: string) => (/^\s*update\s/i.test(String(sql)) ? [[], 0] : []))
          })
        )
      } as never,
      {
        criptografar: jest.fn(),
        descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('cripto:', ''))
      } as never,
      limitesPermitidos as never
    );

    const prontuario = await servico.obterProntuario('tenant-1', 'paciente-1', usuarioColaborador);

    expect(prontuario.resumo.leituraClinica.deltaUltimaAvaliacao).toEqual([]);
    expect(prontuario.resumo.leituraClinica.deltaDesdeInicio).toEqual([]);
    expect(prontuario.resumo.leituraClinica.objetivoPlanoVigente).toBeUndefined();
    expect(prontuario.resumo.leituraClinica.condutasVencendo).toEqual([]);
  });

  it('monta preparacaoConsulta com contadores desde o ultimo atendimento concluido e trocas do plano vigente (PB-25)', async () => {
    const paciente = {
      statusCicloVida: 'ACTIVE' as const,
      id: 'paciente-1',
      tenantId: 'tenant-1',
      profissionalResponsavelId: 'profissional-1',
      nomeCriptografado: Buffer.from('cripto:Maria'),
      statusAdesao: 'em_acompanhamento',
      scoreRisco: '40',
      criadoEm: new Date('2026-01-01T10:00:00.000Z'),
      atualizadoEm: new Date('2026-01-01T10:00:00.000Z')
    };
    const desdeAtendimentoEm = new Date('2026-06-01T13:00:00.000Z');
    const consultaConcluida = {
      id: 'consulta-concluida',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      titulo: 'Consulta anterior',
      inicioEm: desdeAtendimentoEm,
      fimEm: new Date('2026-06-01T14:00:00.000Z'),
      status: 'concluida'
    };
    const avaliacaoAtual = {
      id: 'avaliacao-atual',
      pacienteId: 'paciente-1',
      avaliadaEm: '2026-07-20',
      protocolo: 'nenhum',
      medidasCriptografadas: Buffer.from(`cripto:${JSON.stringify({ pesoKg: 78 })}`),
      resultadoCriptografado: Buffer.from(
        `cripto:${JSON.stringify({ imc: 25, protocoloAplicado: 'nenhum', avisos: [] })}`
      ),
      criadoEm: new Date('2026-07-20T10:00:00.000Z')
    };
    const repositorios = new Map<unknown, Record<string, unknown>>([
      [PacienteOrm, { findOne: jest.fn(async () => paciente) }],
      [AgendaConsultaOrm, { find: jest.fn(async () => [consultaConcluida]) }],
      [EnvioQuestionarioOrm, { find: jest.fn(async () => []) }],
      [
        RespostaCheckinOrm,
        {
          find: jest.fn(async () => [
            {
              id: 'resposta-antiga',
              tenantId: 'tenant-1',
              pacienteId: 'paciente-1',
              envioQuestionarioId: 'envio-antigo',
              finalizadoEm: new Date('2026-05-01T10:00:00.000Z'),
              criadoEm: new Date('2026-05-01T09:00:00.000Z')
            },
            {
              id: 'resposta-nova',
              tenantId: 'tenant-1',
              pacienteId: 'paciente-1',
              envioQuestionarioId: 'envio-novo',
              finalizadoEm: new Date('2026-06-15T10:00:00.000Z'),
              criadoEm: new Date('2026-06-15T09:00:00.000Z')
            }
          ])
        }
      ],
      [
        LogDiarioRapidoOrm,
        {
          find: jest.fn(async () => [
            {
              id: 'diario-antigo',
              tenantId: 'tenant-1',
              pacienteId: 'paciente-1',
              tipo: 'humor',
              valor: {},
              registradoEm: new Date('2026-05-01T18:00:00.000Z')
            },
            {
              id: 'diario-novo',
              tenantId: 'tenant-1',
              pacienteId: 'paciente-1',
              tipo: 'humor',
              valor: {},
              registradoEm: new Date('2026-06-20T18:00:00.000Z')
            }
          ])
        }
      ],
      [
        MensagemNotificacaoOrm,
        {
          find: jest.fn(async () => [
            {
              id: 'mensagem-recebida-antiga',
              tenantId: 'tenant-1',
              pacienteId: 'paciente-1',
              status: 'recebido',
              payload: {},
              criadoEm: new Date('2026-05-01T20:00:00.000Z')
            },
            {
              id: 'mensagem-recebida-nova',
              tenantId: 'tenant-1',
              pacienteId: 'paciente-1',
              status: 'recebido',
              payload: {},
              criadoEm: new Date('2026-06-25T20:00:00.000Z')
            },
            {
              id: 'mensagem-enviada-nova',
              tenantId: 'tenant-1',
              pacienteId: 'paciente-1',
              status: 'enviado',
              payload: {},
              criadoEm: new Date('2026-06-26T20:00:00.000Z')
            }
          ])
        }
      ],
      [EvolucaoClinicaOrm, { find: jest.fn(async () => []) }],
      [AcompanhamentoTarefaOrm, { find: jest.fn(async () => []) }],
      [
        PlanoAlimentarOrm,
        {
          findOne: jest.fn(async () => ({
            id: 'plano-1',
            tenantId: 'tenant-1',
            pacienteId: 'paciente-1',
            versaoPublicadaAtualId: 'versao-1',
            atualizadoEm: new Date('2026-06-10T12:00:00.000Z')
          }))
        }
      ],
      [
        PlanoAlimentarVersaoOrm,
        {
          findOne: jest.fn(async () => ({
            id: 'versao-1',
            tenantId: 'tenant-1',
            planoId: 'plano-1',
            numero: 1,
            publicadaEm: new Date('2026-06-10T12:00:00.000Z')
          }))
        }
      ],
      [
        AvaliacaoAntropometricaOrm,
        {
          find: jest.fn(async (opcoes: { order?: { avaliadaEm?: string } }) =>
            opcoes?.order?.avaliadaEm === 'ASC' ? [avaliacaoAtual] : [avaliacaoAtual]
          )
        }
      ],
      [CondutaTerapeuticaOrm, { find: jest.fn(async () => []) }],
      [PlanoAlimentarEscolhaPacienteOrm, { count: jest.fn(async () => 3) }]
    ]);
    const servico = new ServicoPacientes(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao({
            getRepository: jest.fn((entidade) => repositorios.get(entidade)),
            query: jest.fn(async (sql: string) => (/^\s*update\s/i.test(String(sql)) ? [[], 0] : []))
          })
        )
      } as never,
      {
        criptografar: jest.fn(),
        descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('cripto:', ''))
      } as never,
      limitesPermitidos as never
    );

    const prontuario = await servico.obterProntuario('tenant-1', 'paciente-1', {
      ...usuarioColaborador,
      permissoes: ['planos_alimentares.ler']
    });

    expect(prontuario.resumo.preparacaoConsulta).toEqual({
      desdeAtendimentoEm,
      novaAvaliacaoAntropometrica: true,
      checkinsRegistrados: 1,
      formulariosRespondidos: 1,
      mensagensRecebidas: 1,
      escolhasSubstituicao: 3
    });
    const chamadaEscolhas = (repositorios.get(PlanoAlimentarEscolhaPacienteOrm) as { count: jest.Mock }).count.mock
      .calls[0][0];
    expect(chamadaEscolhas.where.tenantId).toBe('tenant-1');
    expect(chamadaEscolhas.where.versaoId).toBe('versao-1');
  });

  it('preparacaoConsulta fica indefinido sem atendimento concluido anterior (PB-25)', async () => {
    const paciente = {
      statusCicloVida: 'ACTIVE' as const,
      id: 'paciente-1',
      tenantId: 'tenant-1',
      profissionalResponsavelId: 'profissional-1',
      nomeCriptografado: Buffer.from('cripto:Maria'),
      statusAdesao: 'novo',
      scoreRisco: '0',
      criadoEm: new Date('2026-01-01T10:00:00.000Z'),
      atualizadoEm: new Date('2026-01-01T10:00:00.000Z')
    };
    const repositorios = new Map<unknown, Record<string, unknown>>([
      [PacienteOrm, { findOne: jest.fn(async () => paciente) }],
      [AgendaConsultaOrm, { find: jest.fn(async () => []) }],
      [EnvioQuestionarioOrm, { find: jest.fn(async () => []) }],
      [RespostaCheckinOrm, { find: jest.fn(async () => []) }],
      [LogDiarioRapidoOrm, { find: jest.fn(async () => []) }],
      [MensagemNotificacaoOrm, { find: jest.fn(async () => []) }],
      [EvolucaoClinicaOrm, { find: jest.fn(async () => []) }],
      [AcompanhamentoTarefaOrm, { find: jest.fn(async () => []) }],
      [AvaliacaoAntropometricaOrm, { find: jest.fn(async () => []) }],
      [CondutaTerapeuticaOrm, { find: jest.fn(async () => []) }]
    ]);
    const servico = new ServicoPacientes(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao({
            getRepository: jest.fn((entidade) => repositorios.get(entidade)),
            query: jest.fn(async (sql: string) => (/^\s*update\s/i.test(String(sql)) ? [[], 0] : []))
          })
        )
      } as never,
      {
        criptografar: jest.fn(),
        descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('cripto:', ''))
      } as never,
      limitesPermitidos as never
    );

    const prontuario = await servico.obterProntuario('tenant-1', 'paciente-1', usuarioColaborador);

    expect(prontuario.resumo.preparacaoConsulta).toBeUndefined();
  });

  it('preparacaoConsulta computa contadores sem permissao de planos, deixando escolhasSubstituicao indefinido (PB-25)', async () => {
    const paciente = {
      statusCicloVida: 'ACTIVE' as const,
      id: 'paciente-1',
      tenantId: 'tenant-1',
      profissionalResponsavelId: 'profissional-1',
      nomeCriptografado: Buffer.from('cripto:Maria'),
      statusAdesao: 'em_acompanhamento',
      scoreRisco: '40',
      criadoEm: new Date('2026-01-01T10:00:00.000Z'),
      atualizadoEm: new Date('2026-01-01T10:00:00.000Z')
    };
    const desdeAtendimentoEm = new Date('2026-06-01T13:00:00.000Z');
    const consultaConcluida = {
      id: 'consulta-concluida',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      titulo: 'Consulta anterior',
      inicioEm: desdeAtendimentoEm,
      fimEm: new Date('2026-06-01T14:00:00.000Z'),
      status: 'concluida'
    };
    const repositorios = new Map<unknown, Record<string, unknown>>([
      [PacienteOrm, { findOne: jest.fn(async () => paciente) }],
      [AgendaConsultaOrm, { find: jest.fn(async () => [consultaConcluida]) }],
      [EnvioQuestionarioOrm, { find: jest.fn(async () => []) }],
      [RespostaCheckinOrm, { find: jest.fn(async () => []) }],
      [LogDiarioRapidoOrm, { find: jest.fn(async () => []) }],
      [MensagemNotificacaoOrm, { find: jest.fn(async () => []) }],
      [EvolucaoClinicaOrm, { find: jest.fn(async () => []) }],
      [AcompanhamentoTarefaOrm, { find: jest.fn(async () => []) }],
      [AvaliacaoAntropometricaOrm, { find: jest.fn(async () => []) }],
      [CondutaTerapeuticaOrm, { find: jest.fn(async () => []) }]
    ]);
    const servico = new ServicoPacientes(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao({
            getRepository: jest.fn((entidade) => repositorios.get(entidade)),
            query: jest.fn(async (sql: string) => (/^\s*update\s/i.test(String(sql)) ? [[], 0] : []))
          })
        )
      } as never,
      {
        criptografar: jest.fn(),
        descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('cripto:', ''))
      } as never,
      limitesPermitidos as never
    );

    const prontuario = await servico.obterProntuario('tenant-1', 'paciente-1', {
      ...usuarioColaborador,
      permissoes: []
    });

    expect(prontuario.resumo.preparacaoConsulta).toEqual({
      desdeAtendimentoEm,
      novaAvaliacaoAntropometrica: false,
      checkinsRegistrados: 0,
      formulariosRespondidos: 0,
      mensagensRecebidas: 0,
      escolhasSubstituicao: undefined
    });
    expect(repositorios.get(PlanoAlimentarEscolhaPacienteOrm)).toBeUndefined();
  });

  it('le titulo de evolucao historica (so em claro) e marca ilegivel a decifrada com falha', async () => {
    const paciente = { statusCicloVida: 'ACTIVE' as const, id: 'paciente-1', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-1' };
    const evolucoes = [
      {
        id: 'evolucao-legado',
        tenantId: 'tenant-1',
        pacienteId: 'paciente-1',
        autorUsuarioId: 'usuario-1',
        titulo: 'Consulta registrada antes da Fase B',
        conteudoCriptografado: Buffer.from('cripto:conteudo'),
        tipo: 'consulta',
        visibilidade: 'privada',
        criadoEm: new Date(),
        atualizadoEm: new Date()
      },
      {
        id: 'evolucao-ilegivel',
        tenantId: 'tenant-1',
        pacienteId: 'paciente-1',
        autorUsuarioId: 'usuario-1',
        tituloCriptografado: Buffer.from('ruido'),
        conteudoCriptografado: Buffer.from('cripto:conteudo'),
        tipo: 'consulta',
        visibilidade: 'privada',
        criadoEm: new Date(),
        atualizadoEm: new Date()
      }
    ];
    const descriptografar = jest.fn((valor: Buffer) => {
      const texto = valor.toString();
      if (texto === 'ruido') throw new Error('chave rotacionada');
      return texto.replace('cripto:', '');
    });
    const servico = new ServicoPacientes(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao({
            getRepository: jest.fn((entidade: unknown) => {
              if (entidade === PacienteOrm) return { findOne: jest.fn(async () => paciente) };
              if (entidade === EvolucaoClinicaOrm) return { find: jest.fn(async () => evolucoes) };
              return { find: jest.fn(async () => []) };
            })
          })
        )
      } as never,
      { criptografar: jest.fn(), descriptografar } as never,
      limitesPermitidos as never
    );

    const resultado = await servico.listarEvolucoesClinicas('tenant-1', 'paciente-1', usuarioColaborador);

    expect(resultado[0].titulo).toBe('Consulta registrada antes da Fase B');
    expect(resultado[1].titulo).toBe('Título ilegível.');
  });

  it('le titulo de tarefa historica (so em claro) e marca ilegivel a decifrada com falha', async () => {
    const paciente = { statusCicloVida: 'ACTIVE' as const, id: 'paciente-1', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-1' };
    const tarefas = [
      {
        id: 'tarefa-legado',
        tenantId: 'tenant-1',
        pacienteId: 'paciente-1',
        profissionalId: 'profissional-1',
        titulo: 'Meta registrada antes da Fase B',
        categoria: 'meta',
        prioridade: 'media',
        status: 'pendente',
        criadoEm: new Date(),
        atualizadoEm: new Date()
      },
      {
        id: 'tarefa-ilegivel',
        tenantId: 'tenant-1',
        pacienteId: 'paciente-1',
        profissionalId: 'profissional-1',
        tituloCriptografado: Buffer.from('ruido'),
        categoria: 'meta',
        prioridade: 'media',
        status: 'pendente',
        criadoEm: new Date(),
        atualizadoEm: new Date()
      }
    ];
    const descriptografar = jest.fn((valor: Buffer) => {
      const texto = valor.toString();
      if (texto === 'ruido') throw new Error('chave rotacionada');
      return texto.replace('cripto:', '');
    });
    const servico = new ServicoPacientes(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao({
            getRepository: jest.fn((entidade: unknown) => {
              if (entidade === PacienteOrm) return { findOne: jest.fn(async () => paciente) };
              if (entidade === AcompanhamentoTarefaOrm) return { find: jest.fn(async () => tarefas) };
              return { find: jest.fn(async () => []) };
            })
          })
        )
      } as never,
      { criptografar: jest.fn(), descriptografar } as never,
      limitesPermitidos as never
    );

    const resultado = await servico.listarTarefasAcompanhamento('tenant-1', 'paciente-1', usuarioColaborador);

    expect(resultado[0].titulo).toBe('Meta registrada antes da Fase B');
    expect(resultado[1].titulo).toBe('Título ilegível.');
  });

  describe('escopo pacientes_responsaveis para Professional', () => {
    it('deve listar apenas pacientes do proprio profissional quando o usuario for Professional', async () => {
      const repositorioProfissionais = {
        findOne: jest.fn(async () => ({ id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' }))
      };
      const repositorioPacientes = {
        findAndCount: jest.fn(async () => [[], 0])
      };
      const servico = new ServicoPacientes(
        {
          executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
            operacao(criarGerenciadorFake({ paciente: repositorioPacientes, profissional: repositorioProfissionais }))
          )
        } as never,
        { criptografar: jest.fn(), descriptografar: jest.fn(), gerarHashesBuscaPii: jest.fn(() => []) } as never,
        limitesPermitidos as never
      );

      await servico.listar('tenant-1', usuarioProfissional);

      expect(repositorioProfissionais.findOne).toHaveBeenCalledWith({
        where: { usuarioId: 'usuario-profissional-1', tenantId: 'tenant-1', arquivadoEm: expect.any(Object) }
      });
      expect(repositorioPacientes.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ profissionalResponsavelId: 'profissional-1' }) })
      );
    });

    it('nao deve filtrar pacientes por profissional quando o usuario for Collaborator ou SuperAdmin', async () => {
      const repositorioPacientes = {
        findAndCount: jest.fn(async (_opcoes: { where: Record<string, unknown> }) => [[], 0])
      };
      const servico = new ServicoPacientes(
        {
          executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
            operacao(criarGerenciadorFake(repositorioPacientes))
          )
        } as never,
        { criptografar: jest.fn(), descriptografar: jest.fn(), gerarHashesBuscaPii: jest.fn(() => []) } as never,
        limitesPermitidos as never
      );

      await servico.listar('tenant-1', usuarioColaborador);

      const chamada = repositorioPacientes.findAndCount.mock.calls[0][0];
      expect(chamada.where).not.toHaveProperty('profissionalResponsavelId');
    });

    it('deve forcar profissionalResponsavelId para o proprio profissional ao criar paciente como Professional', async () => {
      const repositorioPacientes = {
        create: jest.fn((dados: Record<string, unknown>) => dados),
        save: jest.fn(async (dados: Record<string, unknown>) => ({ id: 'paciente-1', ...dados }))
      };
      const repositorioProfissionais = {
        findOne: jest.fn(async () => ({ id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' }))
      };
      const servico = new ServicoPacientes(
        {
          executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
            operacao(criarGerenciadorFake({ paciente: repositorioPacientes, profissional: repositorioProfissionais }))
          )
        } as never,
        { criptografar: jest.fn(), descriptografar: jest.fn(), gerarHashesBuscaPii: jest.fn(() => []) } as never,
        limitesPermitidos as never
      );

      const paciente = await servico.criar(
        'tenant-1',
        {
          profissionalResponsavelId: 'profissional-outro-2',
          nome: 'Maria',
          contato: 'maria@example.com'
        },
        usuarioProfissional
      );

      expect(paciente.profissionalResponsavelId).toBe('profissional-1');
    });

    it('deve tratar paciente de outro profissional como nao encontrado para um Professional', async () => {
      const paciente = {
        statusCicloVida: 'ACTIVE' as const,
        id: 'paciente-2',
        tenantId: 'tenant-1',
        profissionalResponsavelId: 'profissional-outro-2',
        nomeCriptografado: Buffer.from('cripto:Joao'),
        statusAdesao: 'novo',
        scoreRisco: '0'
      };
      const repositorioProfissionais = {
        findOne: jest.fn(async () => ({ id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' }))
      };
      const repositorioPacientes = {
        findOne: jest.fn(async (opcoes: { where: Record<string, unknown> }) =>
          opcoes.where.profissionalResponsavelId && opcoes.where.profissionalResponsavelId !== paciente.profissionalResponsavelId
            ? null
            : paciente
        )
      };
      const servico = new ServicoPacientes(
        {
          executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
            operacao(criarGerenciadorFake({ paciente: repositorioPacientes, profissional: repositorioProfissionais }))
          )
        } as never,
        { criptografar: jest.fn(), descriptografar: jest.fn() } as never,
        limitesPermitidos as never
      );

      await expect(servico.obterPorId('tenant-1', 'paciente-2', usuarioProfissional)).rejects.toBeInstanceOf(
        NotFoundException
      );
    });

    it('deve impedir Professional de reatribuir paciente para outro profissional', async () => {
      const paciente = {
        statusCicloVida: 'ACTIVE' as const,
        id: 'paciente-1',
        tenantId: 'tenant-1',
        profissionalResponsavelId: 'profissional-1',
        nomeCriptografado: Buffer.from('cripto:Maria'),
        statusAdesao: 'novo',
        scoreRisco: '0'
      };
      const repositorioProfissionais = {
        findOne: jest.fn(async () => ({ id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' }))
      };
      const repositorioPacientes = {
        findOne: jest.fn(async () => paciente),
        save: jest.fn(async (dados: Record<string, unknown>) => dados)
      };
      const servico = new ServicoPacientes(
        {
          executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
            operacao(criarGerenciadorFake({ paciente: repositorioPacientes, profissional: repositorioProfissionais }))
          )
        } as never,
        { criptografar: jest.fn(), descriptografar: jest.fn() } as never,
        limitesPermitidos as never
      );

      await expect(
        servico.atualizar('tenant-1', 'paciente-1', { profissionalResponsavelId: 'profissional-outro-2' }, usuarioProfissional)
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(repositorioPacientes.save).not.toHaveBeenCalled();
    });

    it('deve travar a linha do paciente durante reatribuicao administrativa', async () => {
      const paciente = {
        statusCicloVida: 'ACTIVE' as const,
        id: 'paciente-1',
        tenantId: 'tenant-1',
        profissionalResponsavelId: 'profissional-1',
        nomeCriptografado: Buffer.from('cripto:Maria'),
        statusAdesao: 'novo',
        scoreRisco: '0'
      };
      const repositorioPacientes = {
        findOne: jest.fn(async () => paciente),
        save: jest.fn(async (dados: Record<string, unknown>) => dados)
      };
      const repositorioProfissionais = {
        findOne: jest.fn(async () => ({ id: 'profissional-2', tenantId: 'tenant-1' }))
      };
      const servico = new ServicoPacientes(
        {
          executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
            operacao(criarGerenciadorFake({ paciente: repositorioPacientes, profissional: repositorioProfissionais }))
          )
        } as never,
        { criptografar: jest.fn(), descriptografar: jest.fn() } as never,
        limitesPermitidos as never
      );

      await servico.atualizar(
        'tenant-1',
        'paciente-1',
        { profissionalResponsavelId: 'profissional-2' },
        usuarioColaborador
      );

      expect(repositorioPacientes.findOne).toHaveBeenCalledWith(
        expect.objectContaining({ lock: { mode: 'pessimistic_write' } })
      );
      expect(paciente.profissionalResponsavelId).toBe('profissional-2');
    });
  });
});

describe('ServicoPacientes - avaliacao antropometrica', () => {
  const criptografiaFake = () => ({
    criptografar: jest.fn((valor: string) => Buffer.from(`criptografado:${valor}`)),
    descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('criptografado:', '')),
    gerarHashesBuscaPii: jest.fn(() => ['hash-busca'])
  });

  function montarServico(opcoes: { avaliacoes?: Record<string, unknown>[]; agenda?: Record<string, unknown>[] } = {}) {
    const paciente = {
      statusCicloVida: 'ACTIVE' as const,
      id: 'paciente-1',
      tenantId: 'tenant-1',
      profissionalResponsavelId: 'profissional-1',
      dataNascimento: '1990-06-15',
      arquivadoEm: null
    };
    const repositorioAvaliacoes = {
      create: jest.fn((dados: Record<string, unknown>) => dados),
      save: jest.fn(async (dados: Record<string, unknown>) => ({
        id: 'avaliacao-1',
        criadoEm: new Date('2026-08-04T12:00:00.000Z'),
        ...dados
      })),
      find: jest.fn(async () => opcoes.avaliacoes ?? []),
      findOne: jest.fn(async () => (opcoes.avaliacoes ?? [])[0] ?? null)
    };
    const repositorioAgenda = {
      findOne: jest.fn(async ({ where }: any) =>
        (opcoes.agenda ?? []).find((c) => c.id === where.id && c.tenantId === where.tenantId && c.pacienteId === where.pacienteId) ?? null
      )
    };
    const gerenciador = {
      getRepository: jest.fn((entidade: unknown) => {
        if (entidade === PacienteOrm) return { findOne: jest.fn(async () => paciente) };
        if (entidade === AgendaConsultaOrm) return repositorioAgenda;
        return repositorioAvaliacoes;
      })
    };
    const executorTenant = {
      executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
        operacao(gerenciador)
      )
    };
    const criptografia = criptografiaFake();
    const servico = new ServicoPacientes(
      executorTenant as never,
      criptografia as never,
      limitesPermitidos as never
    );
    return { servico, repositorioAvaliacoes, criptografia };
  }

  it('deve calcular na gravacao e persistir medidas e resultado criptografados', async () => {
    const { servico, repositorioAvaliacoes, criptografia } = montarServico();

    const avaliacao = await servico.registrarAvaliacaoAntropometrica(
      'tenant-1',
      'paciente-1',
      'usuario-colaborador-1',
      {
        avaliadaEm: '2026-08-04',
        protocolo: 'pollock_3',
        sexo: 'masculino',
        pesoKg: 80,
        alturaCm: 180,
        dobras: { peitoral: 10, abdominal: 20, coxa: 15 },
        metricasCompartilhadasPortal: ['imc', 'percentualGordura']
      },
      usuarioColaborador
    );

    expect(avaliacao.resultado.imc).toBe(24.69);
    expect(avaliacao.protocolo).toBe('pollock_3');
    // Idade e snapshot do momento: 36 anos completos em 2026-08-04 para nascimento 1990-06-15.
    expect(avaliacao.idadeAnos).toBe(36);
    expect(avaliacao.formulaAplicada).toContain('Jackson & Pollock 1978');

    const gravado = repositorioAvaliacoes.save.mock.calls[0][0] as Record<string, unknown>;
    expect(avaliacao.metricasCompartilhadasPortal).toEqual(['imc', 'percentualGordura']);
    expect(gravado.metricasCompartilhadasPortal).toEqual(['imc', 'percentualGordura']);
    expect(Buffer.isBuffer(gravado.medidasCriptografadas)).toBe(true);
    expect(Buffer.isBuffer(gravado.resultadoCriptografado)).toBe(true);
    // A formula fica em claro: descreve o metodo, nao o paciente.
    expect(gravado.formulaAplicada).toContain('Jackson & Pollock 1978');
    expect(criptografia.criptografar).toHaveBeenCalledWith(expect.stringContaining('"pesoKg":80'));
  });

  it('PB-24 (Fase 275): persiste consultaId quando a consulta pertence ao mesmo paciente', async () => {
    const { servico, repositorioAvaliacoes } = montarServico({
      agenda: [{ id: 'consulta-1', tenantId: 'tenant-1', pacienteId: 'paciente-1' }]
    });

    const avaliacao = await servico.registrarAvaliacaoAntropometrica(
      'tenant-1',
      'paciente-1',
      'usuario-colaborador-1',
      { avaliadaEm: '2026-08-04', pesoKg: 80, alturaCm: 180, consultaId: 'consulta-1' },
      usuarioColaborador
    );

    expect(avaliacao.consultaId).toBe('consulta-1');
    const gravado = repositorioAvaliacoes.save.mock.calls[0][0] as Record<string, unknown>;
    expect(gravado.consultaId).toBe('consulta-1');
  });

  it('PB-24 (Fase 275): rejeita com 404 quando a consulta e de outro paciente', async () => {
    const { servico } = montarServico({
      agenda: [{ id: 'consulta-1', tenantId: 'tenant-1', pacienteId: 'outro-paciente' }]
    });

    await expect(
      servico.registrarAvaliacaoAntropometrica(
        'tenant-1',
        'paciente-1',
        'usuario-colaborador-1',
        { avaliadaEm: '2026-08-04', pesoKg: 80, alturaCm: 180, consultaId: 'consulta-1' },
        usuarioColaborador
      )
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('nao deve recalcular no historico: le o resultado gravado, nao o dominio atual', async () => {
    const resultadoAntigo = { imc: 99.9, percentualGordura: 42, protocoloAplicado: 'faulkner', avisos: [] };
    const { servico } = montarServico({
      avaliacoes: [
        {
          id: 'avaliacao-antiga',
          pacienteId: 'paciente-1',
          avaliadaEm: '2020-01-10',
          protocolo: 'faulkner',
          idadeAnos: 30,
          medidasCriptografadas: Buffer.from('criptografado:{"pesoKg":70}'),
          resultadoCriptografado: Buffer.from(`criptografado:${JSON.stringify(resultadoAntigo)}`),
          formulaAplicada: 'Faulkner 1968',
          criadoEm: new Date('2020-01-10T12:00:00.000Z')
        }
      ]
    });

    const serie = await servico.listarAvaliacoesAntropometricas('tenant-1', 'paciente-1', usuarioColaborador);

    // IMC 99,9 seria recusado pelo dominio hoje; o registro historico volta como esta.
    expect(serie.avaliacoes[0].resultado.imc).toBe(99.9);
    expect(serie.avaliacoes[0].formulaAplicada).toBe('Faulkner 1968');
  });

  it('deve devolver delta entre as duas avaliacoes mais recentes', async () => {
    const registro = (id: string, data: string, peso: number, imc: number) => ({
      id,
      pacienteId: 'paciente-1',
      avaliadaEm: data,
      protocolo: 'nenhum',
      medidasCriptografadas: Buffer.from(`criptografado:${JSON.stringify({ pesoKg: peso })}`),
      resultadoCriptografado: Buffer.from(
        `criptografado:${JSON.stringify({ imc, protocoloAplicado: 'nenhum', avisos: [] })}`
      ),
      criadoEm: new Date(`${data}T12:00:00.000Z`)
    });
    const { servico } = montarServico({
      avaliacoes: [registro('a2', '2026-08-04', 78.1, 25.5), registro('a1', '2026-06-04', 82.4, 26.9)]
    });

    const serie = await servico.listarAvaliacoesAntropometricas('tenant-1', 'paciente-1', usuarioColaborador);

    expect(serie.deltaUltimas).toEqual([
      { campo: 'pesoKg', anterior: 82.4, atual: 78.1, variacao: -4.3 },
      { campo: 'imc', anterior: 26.9, atual: 25.5, variacao: -1.4 }
    ]);
  });

  it('deve comparar a primeira e a atual quando os identificadores forem informados', async () => {
    const registro = (id: string, data: string, peso: number, imc: number) => ({
      id,
      pacienteId: 'paciente-1',
      avaliadaEm: data,
      protocolo: 'nenhum',
      medidasCriptografadas: Buffer.from(`criptografado:${JSON.stringify({ pesoKg: peso })}`),
      resultadoCriptografado: Buffer.from(
        `criptografado:${JSON.stringify({ imc, protocoloAplicado: 'nenhum', avisos: [] })}`
      ),
      criadoEm: new Date(`${data}T12:00:00.000Z`)
    });
    const { servico } = montarServico({
      avaliacoes: [
        registro('a3', '2026-08-04', 78.1, 25.5),
        registro('a2', '2026-07-04', 80.0, 26.1),
        registro('a1', '2026-01-04', 90.0, 30.0)
      ]
    });

    const serie = await servico.listarAvaliacoesAntropometricas('tenant-1', 'paciente-1', usuarioColaborador, {
      avaliacaoAnteriorId: 'a1',
      avaliacaoAtualId: 'a3'
    });

    expect(serie.deltaUltimas).toEqual([
      { campo: 'pesoKg', anterior: 80.0, atual: 78.1, variacao: -1.9 },
      { campo: 'imc', anterior: 26.1, atual: 25.5, variacao: -0.6 }
    ]);
    expect(serie.deltaSelecionado).toEqual([
      { campo: 'pesoKg', anterior: 90.0, atual: 78.1, variacao: -11.9 },
      { campo: 'imc', anterior: 30.0, atual: 25.5, variacao: -4.5 }
    ]);
  });

  it('nao devolve deltaSelecionado quando nenhum identificador de comparacao e informado', async () => {
    const registro = (id: string, data: string) => ({
      id,
      pacienteId: 'paciente-1',
      avaliadaEm: data,
      protocolo: 'nenhum',
      medidasCriptografadas: Buffer.from('criptografado:{"pesoKg":80}'),
      resultadoCriptografado: Buffer.from('criptografado:{"protocoloAplicado":"nenhum","avisos":[]}'),
      criadoEm: new Date(`${data}T12:00:00.000Z`)
    });
    const { servico } = montarServico({
      avaliacoes: [registro('a2', '2026-08-04'), registro('a1', '2026-06-04')]
    });

    const serie = await servico.listarAvaliacoesAntropometricas('tenant-1', 'paciente-1', usuarioColaborador);

    expect(serie.deltaSelecionado).toBeUndefined();
  });

  it('rejeita comparacao com avaliacao que nao pertence ao paciente do contexto', async () => {
    const registro = (id: string, data: string) => ({
      id,
      pacienteId: 'paciente-1',
      avaliadaEm: data,
      protocolo: 'nenhum',
      medidasCriptografadas: Buffer.from('criptografado:{"pesoKg":80}'),
      resultadoCriptografado: Buffer.from('criptografado:{"protocoloAplicado":"nenhum","avisos":[]}'),
      criadoEm: new Date(`${data}T12:00:00.000Z`)
    });
    const { servico } = montarServico({
      avaliacoes: [registro('a2', '2026-08-04'), registro('a1', '2026-06-04')]
    });

    await expect(
      servico.listarAvaliacoesAntropometricas('tenant-1', 'paciente-1', usuarioColaborador, {
        avaliacaoAnteriorId: 'avaliacao-de-outro-paciente',
        avaliacaoAtualId: 'a2'
      })
    ).rejects.toThrow(NotFoundException);
  });

  it('nao deve devolver delta com uma unica avaliacao', async () => {
    const { servico } = montarServico({
      avaliacoes: [
        {
          id: 'a1',
          pacienteId: 'paciente-1',
          avaliadaEm: '2026-08-04',
          protocolo: 'nenhum',
          medidasCriptografadas: Buffer.from('criptografado:{"pesoKg":80}'),
          resultadoCriptografado: Buffer.from('criptografado:{"protocoloAplicado":"nenhum","avisos":[]}'),
          criadoEm: new Date()
        }
      ]
    });

    const serie = await servico.listarAvaliacoesAntropometricas('tenant-1', 'paciente-1', usuarioColaborador);
    expect(serie.deltaUltimas).toEqual([]);
  });

  it('deve sinalizar registro ilegivel em vez de devolver avaliacao vazia', async () => {
    const { servico } = montarServico({
      avaliacoes: [
        {
          id: 'a1',
          pacienteId: 'paciente-1',
          avaliadaEm: '2026-08-04',
          protocolo: 'nenhum',
          medidasCriptografadas: Buffer.from('criptografado:isso-nao-e-json'),
          resultadoCriptografado: Buffer.from('criptografado:isso-nao-e-json'),
          criadoEm: new Date()
        }
      ]
    });

    const serie = await servico.listarAvaliacoesAntropometricas('tenant-1', 'paciente-1', usuarioColaborador);
    expect(serie.avaliacoes[0].resultado.avisos).toContain('registro_ilegivel');
  });

  it('deve excluir logicamente, sem apagar do banco', async () => {
    const { servico, repositorioAvaliacoes } = montarServico({
      avaliacoes: [{ id: 'avaliacao-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', excluidaEm: null }]
    });

    await servico.excluirAvaliacaoAntropometrica('tenant-1', 'paciente-1', 'avaliacao-1', usuarioColaborador);

    const salvo = repositorioAvaliacoes.save.mock.calls[0][0] as Record<string, unknown>;
    expect(salvo.excluidaEm).toBeInstanceOf(Date);
  });

  it('deve tratar paciente de outro profissional como inexistente ao registrar avaliacao', async () => {
    const gerenciador = { getRepository: jest.fn(() => ({ findOne: jest.fn(async () => null) })) };
    const servico = new ServicoPacientes(
      {
        executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
          operacao(gerenciador)
        )
      } as never,
      criptografiaFake() as never,
      limitesPermitidos as never
    );

    await expect(
      servico.registrarAvaliacaoAntropometrica(
        'tenant-1',
        'paciente-de-outro',
        'usuario-profissional-1',
        { pesoKg: 80 },
        usuarioProfissional
      )
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('pagina a timeline por cursor sem descriptografar conteudo clinico', async () => {
    const query = jest.fn(async (_sql: string, _params: unknown[]) => [
      {
        id: '00000000-0000-4000-8000-000000000002',
        tipo: 'evolucao_clinica',
        titulo: 'Ajuste de conduta',
        data: '2026-08-11T10:00:00.000Z',
        status: 'ajuste_plano',
        origemId: '00000000-0000-4000-8000-000000000002',
        origem: 'Prontuario',
        responsavelId: 'profissional-1',
        autorUsuarioId: 'usuario-colaborador-1',
        metadados: { visibilidade: 'privada' }
      },
      {
        id: '00000000-0000-4000-8000-000000000001',
        tipo: 'mensagem',
        titulo: 'Mensagem recebida',
        data: '2026-08-10T10:00:00.000Z',
        status: 'recebido',
        origemId: '00000000-0000-4000-8000-000000000001',
        metadados: {}
      }
    ]);
    const paciente = {
      statusCicloVida: 'ACTIVE' as const,
      id: 'paciente-1', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-1',
      nomeCriptografado: Buffer.from('criptografado:Maria'), statusAdesao: 'novo', scoreRisco: '0',
      criadoEm: new Date(), atualizadoEm: new Date()
    };
    const servico = new ServicoPacientes(
      { executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) => operacao({
        query,
        getRepository: jest.fn(() => ({ findOne: jest.fn(async () => paciente) }))
      })) } as never,
      criptografiaFake() as never,
      limitesPermitidos as never
    );

    const pagina = await servico.listarLinhaDoTempoPaginada('tenant-1', 'paciente-1', usuarioColaborador, {
      limite: 1,
      tipo: 'evolucao_clinica',
      inicio: '2026-08-01T00:00:00.000Z',
      fim: '2026-08-31T23:59:59.999Z'
    });

    expect(pagina.itens).toHaveLength(1);
    expect(pagina.itens[0]).toEqual(expect.objectContaining({
      titulo: 'Ajuste de conduta',
      origem: 'Prontuario',
      responsavelId: 'profissional-1',
      autorUsuarioId: 'usuario-colaborador-1'
    }));
    expect(pagina.itens[0]).not.toHaveProperty('descricao');
    expect(pagina.proximoCursor).toBeTruthy();
    const sql = query.mock.calls[0][0];
    expect(sql).toContain('plano_alimentar_versoes');
    expect(sql).toContain('avaliacoes_antropometricas');
    expect(sql).toContain('documentos_emitidos');
    expect(sql).toContain('arquivos_midia');
    expect(sql).toContain('coletas_exames_laboratoriais');
    expect(sql).toContain('evolucoes_fotograficas');
    expect(sql).toContain('pacotes_sessao');
    expect(sql).toContain('AND $9::boolean');
    expect(sql).toContain('AND $10::boolean');
    expect(sql).toContain('AND $11::boolean');
    // A timeline so busca titulo cifrado (Fase B da criptografia residual, Fase
    // 261); conteudo/descricao continuam fora, carregados so quando a area
    // especifica e aberta.
    expect(sql).toContain('titulo_criptografado');
    expect(sql).not.toContain('conteudo_criptografado');
    expect(sql).not.toContain('descricao_criptografada');
    expect(sql).not.toContain('corpo_criptografado');
    expect(sql).not.toContain('cabecalho_criptografado');
    expect(query.mock.calls[0][1]).toEqual([
      'tenant-1',
      'paciente-1',
      null,
      null,
      'evolucao_clinica',
      '2026-08-01T00:00:00.000Z',
      '2026-08-31T23:59:59.999Z',
      null,
      false,
      false,
      false,
      2
    ]);
    const responsavelId = '00000000-0000-4000-8000-000000000099';
    await servico.listarLinhaDoTempoPaginada(
      'tenant-1',
      'paciente-1',
      {
        ...usuarioProfissional,
        permissoes: ['planos_alimentares.ler', 'agenda.financeiro.ler', 'comunicacoes.mensagens.ler']
      },
      { responsavelId }
    );
    expect(query.mock.calls[1][1]).toEqual([
      'tenant-1',
      'paciente-1',
      null,
      null,
      null,
      null,
      null,
      responsavelId,
      true,
      true,
      true,
      21
    ]);
    const cursorFinanceiro = Buffer.from(JSON.stringify({
      data: '2026-08-10T10:00:00.000Z',
      id: 'consulta-pagamento:00000000-0000-4000-8000-000000000001'
    })).toString('base64url');
    await servico.listarLinhaDoTempoPaginada(
      'tenant-1',
      'paciente-1',
      usuarioColaborador,
      { cursor: cursorFinanceiro }
    );
    expect(query.mock.calls[2][1]).toEqual(expect.arrayContaining([
      '2026-08-10T10:00:00.000Z',
      'consulta-pagamento:00000000-0000-4000-8000-000000000001'
    ]));
    await expect(servico.listarLinhaDoTempoPaginada('tenant-1', 'paciente-1', usuarioColaborador, { cursor: 'invalido' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(servico.listarLinhaDoTempoPaginada('tenant-1', 'paciente-1', usuarioColaborador, {
      inicio: '2026-09-01T00:00:00.000Z',
      fim: '2026-08-01T00:00:00.000Z'
    })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('decifra titulo de evolucao e tarefa na timeline e marca ilegivel a decifra com falha', async () => {
    const query = jest.fn(async (_sql: string, _params: unknown[]) => [
      {
        id: 'evolucao-nova',
        tipo: 'evolucao_clinica',
        titulo: null,
        tituloCriptografado: Buffer.from('criptografado:Ajuste de conduta'),
        data: '2026-08-11T10:00:00.000Z',
        status: 'ajuste_plano',
        origemId: 'evolucao-nova',
        origem: 'Prontuario',
        responsavelId: 'profissional-1',
        autorUsuarioId: 'usuario-colaborador-1',
        metadados: { visibilidade: 'privada' }
      },
      {
        id: 'tarefa-ilegivel',
        tipo: 'tarefa_acompanhamento',
        titulo: null,
        tituloCriptografado: Buffer.from('ruido'),
        data: '2026-08-10T10:00:00.000Z',
        status: 'pendente',
        origemId: 'tarefa-ilegivel',
        origem: 'Acompanhamento',
        metadados: {}
      }
    ]);
    const paciente = {
      statusCicloVida: 'ACTIVE' as const,
      id: 'paciente-1', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-1',
      nomeCriptografado: Buffer.from('criptografado:Maria'), statusAdesao: 'novo', scoreRisco: '0',
      criadoEm: new Date(), atualizadoEm: new Date()
    };
    const criptografia = criptografiaFake();
    (criptografia.descriptografar as jest.Mock).mockImplementation((valor: Buffer) => {
      const texto = valor.toString();
      if (texto === 'ruido') throw new Error('chave rotacionada');
      return texto.replace('criptografado:', '');
    });
    const servico = new ServicoPacientes(
      { executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) => operacao({
        query,
        getRepository: jest.fn(() => ({ findOne: jest.fn(async () => paciente) }))
      })) } as never,
      criptografia as never,
      limitesPermitidos as never
    );

    const pagina = await servico.listarLinhaDoTempoPaginada('tenant-1', 'paciente-1', usuarioColaborador);

    expect(pagina.itens[0].titulo).toBe('Ajuste de conduta');
    expect(pagina.itens[1].titulo).toBe('Título ilegível.');
  });
});

/**
 * Fase 264.2: resumo (`obterProntuario`) e historico (`listarLinhaDoTempoPaginada`)
 * passam a consultar a mesma definicao canonica de eventos (a mesma SQL, extraida
 * para um metodo privado compartilhado). Cada superficie continua projetando um
 * nivel de detalhe proprio: o resumo enriquece alguns tipos com descricao textual
 * usando as entidades que ja busca para o "contexto operacional"; o historico
 * permanece um indice enxuto, sem descriptografar conteudo clinico so para
 * exibi-lo na timeline.
 */
describe('ServicoPacientes - timeline canonica do prontuario (Fase 264.2)', () => {
  const criptografiaFakeTimeline = () => ({
    criptografar: jest.fn((valor: string) => Buffer.from(`criptografado:${valor}`)),
    descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('criptografado:', ''))
  });

  const pacientePadrao = {
    statusCicloVida: 'ACTIVE',
    id: 'paciente-1',
    tenantId: 'tenant-1',
    profissionalResponsavelId: 'profissional-1',
    nomeCriptografado: Buffer.from('criptografado:Maria'),
    statusAdesao: 'novo',
    scoreRisco: '0',
    criadoEm: new Date('2026-07-01T10:00:00.000Z'),
    atualizadoEm: new Date('2026-07-01T10:00:00.000Z')
  };

  function criarGerenciadorProntuario(
    query: jest.Mock,
    overrides: Map<unknown, { find?: jest.Mock; findOne?: jest.Mock }> = new Map(),
    paciente: Record<string, unknown> = pacientePadrao
  ) {
    const padrao = new Map<unknown, { find?: jest.Mock; findOne?: jest.Mock }>([
      [PacienteOrm, { findOne: jest.fn(async () => paciente) }],
      [ProfissionalOrm, { findOne: jest.fn(async () => null) }],
      [AgendaConsultaOrm, { find: jest.fn(async () => []) }],
      [EnvioQuestionarioOrm, { find: jest.fn(async () => []) }],
      [RespostaCheckinOrm, { find: jest.fn(async () => []) }],
      [LogDiarioRapidoOrm, { find: jest.fn(async () => []) }],
      [MensagemNotificacaoOrm, { find: jest.fn(async () => []) }],
      [EvolucaoClinicaOrm, { find: jest.fn(async () => []) }],
      [AcompanhamentoTarefaOrm, { find: jest.fn(async () => []) }],
      [QuestionarioOrm, { find: jest.fn(async () => []) }],
      [PlanoAlimentarOrm, { findOne: jest.fn(async () => null) }],
      [AvaliacaoAntropometricaOrm, { find: jest.fn(async () => []) }],
      [CondutaTerapeuticaOrm, { find: jest.fn(async () => []) }],
      [CondutaTerapeuticaVersaoOrm, { find: jest.fn(async () => []) }]
    ]);
    for (const [entidade, implementacao] of overrides) padrao.set(entidade, implementacao);

    return {
      query,
      getRepository: jest.fn((entidade: unknown) => {
        const implementacao = padrao.get(entidade);
        if (!implementacao) {
          throw new Error(`Repositorio nao mapeado no teste: ${(entidade as { name?: string })?.name ?? entidade}`);
        }
        return implementacao;
      })
    };
  }

  function montarServicoTimeline(gerenciador: ReturnType<typeof criarGerenciadorProntuario>) {
    return new ServicoPacientes(
      { executar: jest.fn((_tenantId: string, operacao: (g: unknown) => Promise<unknown>) => operacao(gerenciador)) } as never,
      criptografiaFakeTimeline() as never,
      limitesPermitidos as never
    );
  }

  it('resumo e historico enviam exatamente a mesma consulta SQL para a mesma definicao de eventos', async () => {
    const queryResumo = jest.fn(async (_sql: string, _parametros: unknown[]) => [] as unknown[]);
    const servicoResumo = montarServicoTimeline(criarGerenciadorProntuario(queryResumo));
    await servicoResumo.obterProntuario('tenant-1', 'paciente-1', usuarioColaborador);

    const queryHistorico = jest.fn(async (_sql: string, _parametros: unknown[]) => [] as unknown[]);
    const servicoHistorico = montarServicoTimeline(criarGerenciadorProntuario(queryHistorico));
    await servicoHistorico.listarLinhaDoTempoPaginada('tenant-1', 'paciente-1', usuarioColaborador);

    expect(queryResumo).toHaveBeenCalledTimes(1);
    expect(queryHistorico).toHaveBeenCalledTimes(1);
    expect(queryResumo.mock.calls[0][0]).toBe(queryHistorico.mock.calls[0][0]);
  });

  it('resumo passa a incluir tipos de evento que antes so apareciam no historico, respeitando a permissao', async () => {
    const eventosCanonicos = [
      {
        id: 'documento-1', tipo: 'documento_emitido', titulo: 'Atestado', data: '2026-08-05T10:00:00.000Z',
        status: 'emitido', origemId: 'documento-1', origem: 'Documentos', metadados: {}
      },
      {
        id: 'exame-1', tipo: 'exame_laboratorial', titulo: 'Coleta de exames laboratoriais',
        data: '2026-08-04T10:00:00.000Z', status: 'registrada', origemId: 'exame-1',
        origem: 'Exames laboratoriais', metadados: {}
      }
    ];
    const query = jest.fn(async () => eventosCanonicos);
    const servico = montarServicoTimeline(criarGerenciadorProntuario(query));

    const prontuario = await servico.obterProntuario('tenant-1', 'paciente-1', usuarioColaborador);

    expect(prontuario.linhaDoTempo.map((evento) => evento.tipo)).toEqual(
      expect.arrayContaining(['documento_emitido', 'exame_laboratorial'])
    );
  });

  it('resumo passa as mesmas tres flags de permissao para a consulta canonica que o historico ja usava', async () => {
    const query = jest.fn(async (_sql: string, _parametros: unknown[]) => [] as unknown[]);
    const servico = montarServicoTimeline(criarGerenciadorProntuario(query));

    await servico.obterProntuario('tenant-1', 'paciente-1', {
      ...usuarioColaborador,
      permissoes: ['planos_alimentares.ler']
    });

    expect(query).toHaveBeenCalledTimes(1);
    const parametros = query.mock.calls[0][1] as unknown[];
    // Mesma ordem/posicao usada por listarLinhaDoTempoPaginada: [8]=planos, [9]=financeiro, [10]=comunicacoes.
    expect(parametros[8]).toBe(true);
    expect(parametros[9]).toBe(false);
    expect(parametros[10]).toBe(false);
  });

  it('resumo nao inclui mensagem na timeline quando falta comunicacoes.mensagens.ler, mesmo com mensagens no canal', async () => {
    const eventosCanonicos = [
      {
        id: 'mensagem-1', tipo: 'mensagem', titulo: 'Mensagem recebida', data: '2026-08-05T10:00:00.000Z',
        status: 'recebido', origemId: 'mensagem-1', origem: 'Comunicacoes', metadados: {}
      }
    ];
    // A propria fonte canonica ja filtra por permissao (mesma logica de sempre);
    // este mock simula esse filtro para o proposito do teste, retornando vazio
    // quando o parametro de permissao (indice 10) e falso -- exatamente como o
    // SQL real faz com `AND $11::boolean`.
    const query = jest.fn(async (_sql: string, parametros: unknown[]) =>
      parametros[10] ? eventosCanonicos : []
    );
    const servico = montarServicoTimeline(criarGerenciadorProntuario(query));

    const prontuario = await servico.obterProntuario('tenant-1', 'paciente-1', {
      ...usuarioColaborador,
      permissoes: []
    });

    expect(prontuario.linhaDoTempo).toHaveLength(0);
  });

  it('historico nao expoe descricao nem conteudo decifrado de mensagem (indice enxuto)', async () => {
    const query = jest.fn(async () => [
      {
        id: 'mensagem-1', tipo: 'mensagem', titulo: 'Mensagem recebida', data: '2026-08-05T10:00:00.000Z',
        status: 'recebido', origemId: 'mensagem-1', origem: 'Comunicacoes', metadados: {}
      }
    ]);
    const servico = montarServicoTimeline(criarGerenciadorProntuario(query));

    const pagina = await servico.listarLinhaDoTempoPaginada('tenant-1', 'paciente-1', {
      ...usuarioColaborador,
      permissoes: ['comunicacoes.mensagens.ler']
    });

    expect(pagina.itens[0]).not.toHaveProperty('descricao');
    expect(pagina.itens[0].metadados).toEqual({});
  });

  it('historico nao descriptografa registro de habitos automaticamente (so titulo generico e metadados minimos)', async () => {
    const query = jest.fn(async () => [
      {
        id: 'diario-1', tipo: 'checkin_rapido', titulo: 'Registro de habitos', data: '2026-08-05T10:00:00.000Z',
        status: 'registrado', origemId: 'diario-1', origem: 'Portal do paciente',
        metadados: { tipoDiario: 'humor' }
      }
    ]);
    const servico = montarServicoTimeline(criarGerenciadorProntuario(query));

    const pagina = await servico.listarLinhaDoTempoPaginada('tenant-1', 'paciente-1', usuarioColaborador);

    expect(pagina.itens[0]).not.toHaveProperty('descricao');
    expect(pagina.itens[0].titulo).toBe('Registro de habitos');
    expect(pagina.itens[0].metadados).toEqual({ tipoDiario: 'humor' });
  });

  it('resumo enriquece registro de habitos com o detalhe decifrado, so na application layer', async () => {
    const diarioCriptografado = {
      id: 'diario-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      tipo: 'humor' as const,
      valorCriptografado: Buffer.from('criptografado:{"humor":"bem","adesaoPlano":90}'),
      registradoEm: new Date('2026-08-05T10:00:00.000Z')
    };
    const eventosCanonicos = [
      {
        id: 'diario-1', tipo: 'checkin_rapido', titulo: 'Registro de habitos', data: '2026-08-05T10:00:00.000Z',
        status: 'registrado', origemId: 'diario-1', origem: 'Portal do paciente',
        metadados: { tipoDiario: 'humor' }
      }
    ];
    const query = jest.fn(async () => eventosCanonicos);
    const overrides = new Map<unknown, { find?: jest.Mock; findOne?: jest.Mock }>([
      [LogDiarioRapidoOrm, { find: jest.fn(async () => [diarioCriptografado]) }]
    ]);
    const servico = montarServicoTimeline(criarGerenciadorProntuario(query, overrides));

    const prontuario = await servico.obterProntuario('tenant-1', 'paciente-1', usuarioColaborador);

    expect(prontuario.linhaDoTempo[0]).toEqual(
      expect.objectContaining({
        tipo: 'checkin_rapido',
        titulo: 'Registro de humor',
        descricao: 'Humor: bem - Adesão ao plano: 90%'
      })
    );
  });

  it('evolucao clinica e tarefa de acompanhamento continuam sem descricao clinica no resumo e no historico', async () => {
    const eventosCanonicos = [
      {
        id: 'evolucao-1', tipo: 'evolucao_clinica', titulo: null,
        tituloCriptografado: Buffer.from('criptografado:Ajuste de plano'),
        data: '2026-08-05T10:00:00.000Z', status: 'ajuste_plano', origemId: 'evolucao-1',
        origem: 'Prontuario', metadados: { visibilidade: 'privada' }
      },
      {
        id: 'tarefa-1', tipo: 'tarefa_acompanhamento', titulo: null,
        tituloCriptografado: Buffer.from('criptografado:Beber agua'),
        data: '2026-08-04T10:00:00.000Z', status: 'pendente', origemId: 'tarefa-1',
        origem: 'Acompanhamento', metadados: { categoria: 'meta' }
      }
    ];

    const queryResumo = jest.fn(async () => eventosCanonicos);
    const servicoResumo = montarServicoTimeline(criarGerenciadorProntuario(queryResumo));
    const prontuario = await servicoResumo.obterProntuario('tenant-1', 'paciente-1', usuarioColaborador);
    expect(prontuario.linhaDoTempo[0]).not.toHaveProperty('descricao');
    expect(prontuario.linhaDoTempo[1]).not.toHaveProperty('descricao');
    expect(prontuario.linhaDoTempo[0].titulo).toBe('Ajuste de plano');
    expect(prontuario.linhaDoTempo[1].titulo).toBe('Beber agua');

    const queryHistorico = jest.fn(async () => eventosCanonicos);
    const servicoHistorico = montarServicoTimeline(criarGerenciadorProntuario(queryHistorico));
    const pagina = await servicoHistorico.listarLinhaDoTempoPaginada('tenant-1', 'paciente-1', usuarioColaborador);
    expect(pagina.itens[0]).not.toHaveProperty('descricao');
    expect(pagina.itens[1]).not.toHaveProperty('descricao');
  });

  it('nao permite obter prontuario de paciente fora do escopo do profissional autenticado', async () => {
    const query = jest.fn(async () => []);
    const overrides = new Map<unknown, { find?: jest.Mock; findOne?: jest.Mock }>([
      [PacienteOrm, { findOne: jest.fn(async () => null) }]
    ]);
    const servico = montarServicoTimeline(criarGerenciadorProntuario(query, overrides));

    await expect(
      servico.obterProntuario('tenant-1', 'paciente-de-outro-profissional', usuarioProfissional)
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(query).not.toHaveBeenCalled();
  });

  it('retorna 404 (nao vaza existencia) quando obterProntuario e chamado para paciente de outro tenant', async () => {
    const query = jest.fn(async () => []);
    const overrides = new Map<unknown, { find?: jest.Mock; findOne?: jest.Mock }>([
      [PacienteOrm, { findOne: jest.fn(async () => null) }]
    ]);
    const servico = montarServicoTimeline(criarGerenciadorProntuario(query, overrides));

    await expect(
      servico.obterProntuario('tenant-1', 'paciente-de-outro-tenant', usuarioColaborador)
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(query).not.toHaveBeenCalled();
  });

  it('retorna 404 (nao vaza existencia) quando listarLinhaDoTempoPaginada e chamado para paciente de outro tenant', async () => {
    const query = jest.fn(async () => []);
    const overrides = new Map<unknown, { find?: jest.Mock; findOne?: jest.Mock }>([
      [PacienteOrm, { findOne: jest.fn(async () => null) }]
    ]);
    const servico = montarServicoTimeline(criarGerenciadorProntuario(query, overrides));

    await expect(
      servico.listarLinhaDoTempoPaginada('tenant-1', 'paciente-de-outro-tenant', usuarioColaborador)
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(query).not.toHaveBeenCalled();
  });
});

describe('ServicoPacientes - prioridade de acompanhamento (Fase 265.4)', () => {
  const AGORA = new Date('2026-09-18T12:00:00.000Z');
  const DIA_MS = 24 * 60 * 60 * 1000;

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(AGORA);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const pacientePadrao = {
    statusCicloVida: 'ACTIVE',
    id: 'paciente-1',
    tenantId: 'tenant-1',
    profissionalResponsavelId: 'profissional-1'
  };

  function criptografiaFakePrioridade() {
    return {
      criptografar: jest.fn((valor: string) => Buffer.from(`cripto:${valor}`)),
      descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('cripto:', ''))
    };
  }

  function montarServicoPrioridade(opcoes: {
    prioridadeAtual?: Record<string, unknown> | null;
    paciente?: Record<string, unknown> | null;
    apurado?: boolean;
  }) {
    let prioridadeAtual = opcoes.prioridadeAtual ?? null;
    const historicoSalvo: Record<string, unknown>[] = [];
    const criptografia = criptografiaFakePrioridade();

    const repositorioPaciente = {
      findOne: jest.fn(async () => ('paciente' in opcoes ? opcoes.paciente : pacientePadrao))
    };
    const repositorioProfissional = { findOne: jest.fn(async () => null) };
    const repositorioPrioridadeAtual = {
      findOne: jest.fn(async () => prioridadeAtual),
      create: jest.fn((dados: Record<string, unknown>) => ({ ...dados })),
      save: jest.fn(async (registro: Record<string, unknown>) => {
        prioridadeAtual = { ...registro };
        return prioridadeAtual;
      })
    };
    const repositorioHistorico = {
      exists: jest.fn(async () => opcoes.apurado ?? Boolean(opcoes.prioridadeAtual)),
      create: jest.fn((dados: Record<string, unknown>) => ({ criadoEm: AGORA, ...dados })),
      save: jest.fn(async (registro: Record<string, unknown>) => {
        historicoSalvo.push(registro);
        return registro;
      })
    };

    const gerenciador = {
      getRepository: jest.fn((entidade: unknown) => {
        if (entidade === PacienteOrm) return repositorioPaciente;
        if (entidade === ProfissionalOrm) return repositorioProfissional;
        if (entidade === PrioridadeAcompanhamentoPacienteOrm) return repositorioPrioridadeAtual;
        if (entidade === PrioridadeAcompanhamentoHistoricoOrm) return repositorioHistorico;
        throw new Error(`Repositorio nao mapeado no teste: ${(entidade as { name?: string })?.name ?? entidade}`);
      })
    };

    const servico = new ServicoPacientes(
      { executar: jest.fn((_tenantId: string, operacao: (g: unknown) => Promise<unknown>) => operacao(gerenciador)) } as never,
      criptografia as never,
      limitesPermitidos as never
    );

    return { servico, repositorioPrioridadeAtual, repositorioHistorico, historicoSalvo, criptografia };
  }

  it('CV-02a: ficha em DELETION_PENDING mantém a leitura e recusa criar ou remover override com 409', async () => {
    const pendente = { ...pacientePadrao, statusCicloVida: 'DELETION_PENDING' };
    const leitura = montarServicoPrioridade({ paciente: pendente, prioridadeAtual: null });
    await expect(leitura.servico.obterPrioridadeAcompanhamento('tenant-1', 'paciente-1', usuarioColaborador)).resolves.toMatchObject({ apurado: false });

    const criar = montarServicoPrioridade({ paciente: pendente, prioridadeAtual: null });
    await expect(criar.servico.solicitarOverridePrioridadeAcompanhamento('tenant-1', 'paciente-1', 'usuario-profissional-1',
      { faixa: 'alta', codigoMotivo: 'acompanhamento_intensificado', justificativa: 'texto sintetico', expiraEm: new Date(AGORA.getTime() + 30 * DIA_MS).toISOString() },
      usuarioColaborador)).rejects.toBeInstanceOf(ConflictException);
    expect(criar.repositorioPrioridadeAtual.save).not.toHaveBeenCalled();

    const remover = montarServicoPrioridade({ paciente: pendente, prioridadeAtual: null });
    await expect(remover.servico.removerOverridePrioridadeAcompanhamento('tenant-1', 'paciente-1', usuarioColaborador)).rejects.toBeInstanceOf(ConflictException);
    expect(remover.historicoSalvo).toHaveLength(0);
  });

  it('CV-02a (R4-684-01): GET com override vencido em DELETION_PENDING devolve o calculado sem gravar prioridade nem histórico', async () => {
    const prioridadeAtual = {
      pacienteId: 'paciente-1', tenantId: 'tenant-1', score: 10, faixa: 'baixa', fatores: [], versaoFormula: '1.1.0', calculadoEm: AGORA,
      overrideFaixa: 'alta', overrideCodigoMotivo: 'acompanhamento_intensificado',
      overrideJustificativaCriptografada: Buffer.from('cripto:texto sintetico'),
      overrideExpiraEm: new Date(AGORA.getTime() - DIA_MS), overrideAtorUsuarioId: 'usuario-profissional-1',
      overrideCriadoEm: new Date(AGORA.getTime() - 10 * DIA_MS)
    };
    const pendente = montarServicoPrioridade({ paciente: { ...pacientePadrao, statusCicloVida: 'DELETION_PENDING' }, prioridadeAtual: { ...prioridadeAtual } });
    const resposta = await pendente.servico.obterPrioridadeAcompanhamento('tenant-1', 'paciente-1', usuarioColaborador);
    expect(resposta.valorEfetivo).toEqual({ faixa: 'baixa', origem: 'calculado' });
    expect(pendente.repositorioPrioridadeAtual.save).not.toHaveBeenCalled();
    expect(pendente.historicoSalvo).toHaveLength(0);

    const ativa = montarServicoPrioridade({ prioridadeAtual: { ...prioridadeAtual } });
    await ativa.servico.obterPrioridadeAcompanhamento('tenant-1', 'paciente-1', usuarioColaborador);
    expect(ativa.repositorioPrioridadeAtual.save).toHaveBeenCalledTimes(1);
    expect(ativa.historicoSalvo[0]).toEqual(expect.objectContaining({ tipoEvento: 'override_expirado' }));
  });

  it('sem calculo ainda, devolve baixa/score 0 como valor efetivo, sem override', async () => {
    const { servico } = montarServicoPrioridade({ prioridadeAtual: null });

    const resposta = await servico.obterPrioridadeAcompanhamento('tenant-1', 'paciente-1', usuarioColaborador);

    expect(resposta.valorCalculado).toEqual({ score: 0, faixa: 'baixa', fatores: [] });
    expect(resposta.apurado).toBe(false);
    expect(resposta.valorEfetivo).toEqual({ faixa: 'baixa', origem: 'calculado' });
    expect(resposta.override).toBeUndefined();
  });

  it('sem override ativo, o valor efetivo e o calculado', async () => {
    const { servico } = montarServicoPrioridade({
      prioridadeAtual: {
        pacienteId: 'paciente-1',
        tenantId: 'tenant-1',
        score: 60,
        faixa: 'media',
        fatores: [{ codigo: 'faltas_recentes', pontos: 60, quantidade: 2 }],
        versaoFormula: '1.1.0',
        calculadoEm: AGORA
      }
    });

    const resposta = await servico.obterPrioridadeAcompanhamento('tenant-1', 'paciente-1', usuarioColaborador);

    expect(resposta.valorEfetivo).toEqual({ faixa: 'media', origem: 'calculado' });
    expect(resposta.apurado).toBe(true);
    expect(resposta.override).toBeUndefined();
  });

  it('com override ativo (nao expirado), o valor efetivo e o override, mas o calculado continua visivel', async () => {
    const { servico } = montarServicoPrioridade({
      prioridadeAtual: {
        pacienteId: 'paciente-1',
        tenantId: 'tenant-1',
        score: 10,
        faixa: 'baixa',
        fatores: [],
        versaoFormula: '1.1.0',
        calculadoEm: AGORA,
        overrideFaixa: 'alta',
        overrideCodigoMotivo: 'acompanhamento_intensificado',
        overrideJustificativaCriptografada: Buffer.from('cripto:paciente em risco social'),
        overrideExpiraEm: new Date(AGORA.getTime() + 10 * DIA_MS),
        overrideAtorUsuarioId: 'usuario-profissional-1',
        overrideCriadoEm: new Date(AGORA.getTime() - DIA_MS)
      }
    });

    const resposta = await servico.obterPrioridadeAcompanhamento('tenant-1', 'paciente-1', usuarioColaborador);

    expect(resposta.valorEfetivo).toEqual({ faixa: 'alta', origem: 'override' });
    expect(resposta.valorCalculado).toEqual(expect.objectContaining({ score: 10, faixa: 'baixa' }));
    expect(resposta.override).toEqual(
      expect.objectContaining({ faixa: 'alta', codigoMotivo: 'acompanhamento_intensificado', atorUsuarioId: 'usuario-profissional-1' })
    );
  });

  it('override antes do primeiro calculo informa que a faixa calculada ainda nao foi apurada', async () => {
    const { servico, repositorioHistorico } = montarServicoPrioridade({
      prioridadeAtual: {
        pacienteId: 'paciente-1', tenantId: 'tenant-1', score: 0, faixa: 'baixa', fatores: [],
        versaoFormula: '1.1.0', calculadoEm: AGORA, overrideFaixa: 'alta',
        overrideCodigoMotivo: 'acompanhamento_intensificado',
        overrideExpiraEm: new Date(AGORA.getTime() + DIA_MS),
        overrideAtorUsuarioId: 'usuario-profissional-1', overrideCriadoEm: AGORA
      },
      apurado: false
    });
    const resposta = await servico.obterPrioridadeAcompanhamento('tenant-1', 'paciente-1', usuarioColaborador);
    expect(resposta.apurado).toBe(false);
    expect(resposta.valorEfetivo).toEqual({ faixa: 'alta', origem: 'override' });
    expect(repositorioHistorico.exists).toHaveBeenCalledWith({
      where: { tenantId: 'tenant-1', pacienteId: 'paciente-1', tipoEvento: 'calculo' }
    });
  });

  it('com override expirado, expira sozinho na leitura: volta ao calculado e registra o evento no historico', async () => {
    const { servico, repositorioPrioridadeAtual, historicoSalvo } = montarServicoPrioridade({
      prioridadeAtual: {
        pacienteId: 'paciente-1',
        tenantId: 'tenant-1',
        score: 10,
        faixa: 'baixa',
        fatores: [],
        versaoFormula: '1.1.0',
        calculadoEm: AGORA,
        overrideFaixa: 'alta',
        overrideCodigoMotivo: 'acompanhamento_intensificado',
        overrideJustificativaCriptografada: Buffer.from('cripto:justificativa'),
        overrideExpiraEm: new Date(AGORA.getTime() - DIA_MS),
        overrideAtorUsuarioId: 'usuario-profissional-1',
        overrideCriadoEm: new Date(AGORA.getTime() - 5 * DIA_MS)
      }
    });

    const resposta = await servico.obterPrioridadeAcompanhamento('tenant-1', 'paciente-1', usuarioColaborador);

    expect(resposta.valorEfetivo).toEqual({ faixa: 'baixa', origem: 'calculado' });
    expect(resposta.override).toBeUndefined();
    expect(repositorioPrioridadeAtual.findOne).toHaveBeenCalledWith({
      where: { tenantId: 'tenant-1', pacienteId: 'paciente-1' },
      lock: { mode: 'pessimistic_write' }
    });
    expect(repositorioPrioridadeAtual.save).toHaveBeenCalledWith(expect.objectContaining({ overrideFaixa: null }));
    expect(historicoSalvo).toHaveLength(1);
    expect(historicoSalvo[0]).toEqual(expect.objectContaining({ tipoEvento: 'override_expirado' }));
  });

  it('cria override valido, criptografa a justificativa e nunca grava o texto em claro', async () => {
    const { servico, repositorioPrioridadeAtual, historicoSalvo, criptografia } = montarServicoPrioridade({
      prioridadeAtual: {
        pacienteId: 'paciente-1',
        tenantId: 'tenant-1',
        score: 10,
        faixa: 'baixa',
        fatores: [],
        versaoFormula: '1.1.0',
        calculadoEm: AGORA
      }
    });

    const resposta = await servico.solicitarOverridePrioridadeAcompanhamento(
      'tenant-1',
      'paciente-1',
      'usuario-profissional-1',
      { faixa: 'alta', codigoMotivo: 'acompanhamento_intensificado', justificativa: 'paciente em risco social', expiraEm: new Date(AGORA.getTime() + 30 * DIA_MS).toISOString() },
      usuarioColaborador
    );

    expect(resposta.valorEfetivo).toEqual({ faixa: 'alta', origem: 'override' });
    expect(criptografia.criptografar).toHaveBeenCalledWith('paciente em risco social');
    const salvo = repositorioPrioridadeAtual.save.mock.calls[0][0] as Record<string, unknown>;
    expect(salvo.overrideJustificativaCriptografada).toEqual(Buffer.from('cripto:paciente em risco social'));
    expect(JSON.stringify(salvo)).not.toContain('risco social');
    expect(historicoSalvo[0]).toEqual(expect.objectContaining({ tipoEvento: 'override_criado' }));
    expect(JSON.stringify(historicoSalvo[0])).not.toContain('risco social');
  });

  it('alterar um override ja ativo registra override_alterado, nao override_criado', async () => {
    const { servico, historicoSalvo } = montarServicoPrioridade({
      prioridadeAtual: {
        pacienteId: 'paciente-1',
        tenantId: 'tenant-1',
        score: 10,
        faixa: 'baixa',
        fatores: [],
        versaoFormula: '1.1.0',
        calculadoEm: AGORA,
        overrideFaixa: 'media',
        overrideCodigoMotivo: 'acompanhamento_reduzido',
        overrideJustificativaCriptografada: Buffer.from('cripto:antiga'),
        overrideExpiraEm: new Date(AGORA.getTime() + 5 * DIA_MS),
        overrideAtorUsuarioId: 'usuario-profissional-1',
        overrideCriadoEm: new Date(AGORA.getTime() - DIA_MS)
      }
    });

    await servico.solicitarOverridePrioridadeAcompanhamento(
      'tenant-1',
      'paciente-1',
      'usuario-profissional-2',
      { faixa: 'alta', codigoMotivo: 'correcao_de_dado', justificativa: 'novo motivo', expiraEm: new Date(AGORA.getTime() + 30 * DIA_MS).toISOString() },
      usuarioColaborador
    );

    expect(historicoSalvo[0]).toEqual(
      expect.objectContaining({ tipoEvento: 'override_alterado' })
    );
  });

  it('rejeita override com expiracao alem de 90 dias', async () => {
    const { servico } = montarServicoPrioridade({ prioridadeAtual: null });

    await expect(
      servico.solicitarOverridePrioridadeAcompanhamento(
        'tenant-1',
        'paciente-1',
        'usuario-profissional-1',
        { faixa: 'alta', codigoMotivo: 'outro', justificativa: 'justificativa valida', expiraEm: new Date(AGORA.getTime() + 91 * DIA_MS).toISOString() },
        usuarioColaborador
      )
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejeita override com expiracao no passado', async () => {
    const { servico } = montarServicoPrioridade({ prioridadeAtual: null });

    await expect(
      servico.solicitarOverridePrioridadeAcompanhamento(
        'tenant-1',
        'paciente-1',
        'usuario-profissional-1',
        { faixa: 'alta', codigoMotivo: 'outro', justificativa: 'justificativa valida', expiraEm: new Date(AGORA.getTime() - DIA_MS).toISOString() },
        usuarioColaborador
      )
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('remove o override ativo, limpa os campos e registra override_removido', async () => {
    const { servico, repositorioPrioridadeAtual, historicoSalvo } = montarServicoPrioridade({
      prioridadeAtual: {
        pacienteId: 'paciente-1',
        tenantId: 'tenant-1',
        score: 10,
        faixa: 'baixa',
        fatores: [],
        versaoFormula: '1.1.0',
        calculadoEm: AGORA,
        overrideFaixa: 'alta',
        overrideCodigoMotivo: 'acompanhamento_intensificado',
        overrideJustificativaCriptografada: Buffer.from('cripto:justificativa'),
        overrideExpiraEm: new Date(AGORA.getTime() + 10 * DIA_MS),
        overrideAtorUsuarioId: 'usuario-profissional-1',
        overrideCriadoEm: new Date(AGORA.getTime() - DIA_MS)
      }
    });

    const resposta = await servico.removerOverridePrioridadeAcompanhamento('tenant-1', 'paciente-1', usuarioColaborador);

    expect(resposta.valorEfetivo).toEqual({ faixa: 'baixa', origem: 'calculado' });
    expect(repositorioPrioridadeAtual.save).toHaveBeenCalledWith(
      expect.objectContaining({
        overrideFaixa: null,
        overrideCodigoMotivo: null,
        overrideJustificativaCriptografada: null,
        overrideExpiraEm: null,
        overrideAtorUsuarioId: null,
        overrideCriadoEm: null
      })
    );
    expect(historicoSalvo[0]).toEqual(expect.objectContaining({ tipoEvento: 'override_removido' }));
  });

  it('nao permite ler nem alterar prioridade de paciente fora do escopo do profissional', async () => {
    const { servico, repositorioPrioridadeAtual } = montarServicoPrioridade({
      prioridadeAtual: null,
      paciente: null
    });

    await expect(
      servico.obterPrioridadeAcompanhamento('tenant-1', 'paciente-1', usuarioProfissional)
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(repositorioPrioridadeAtual.findOne).not.toHaveBeenCalled();
  });
});

describe('ServicoPacientes - LGPD retencao e eliminacao', () => {
  function montarServicoLgpd(opcoes: {
    paciente: Record<string, unknown> | null;
    ultimoRegistroClinico?: string;
    contaAtualizada?: number;
    papelConta?: UsuarioOrm['role'];
    profissionalId?: string;
  }) {
    const paciente = opcoes.paciente ? { ...opcoes.paciente } : null;
    const repositorioPaciente = {
      findOne: jest.fn(async ({ where }: { where: Record<string, unknown> }) => {
        if (!paciente) return null;
        if (
          where.profissionalResponsavelId !== undefined &&
          where.profissionalResponsavelId !== paciente.profissionalResponsavelId
        ) {
          return null;
        }
        return paciente;
      }),
      save: jest.fn(async (dados: Record<string, unknown>) => dados)
    };
    const repositorioTombstone = {
      create: jest.fn((dados: Record<string, unknown>) => dados),
      save: jest.fn(async (dados: Record<string, unknown>) => dados)
    };
    // R4-717-01: por padrão a conta vinculada é Patient e a atualização atinge 1 linha.
    const contasAtualizadas = opcoes.contaAtualizada ?? 1;
    const papelConta = opcoes.papelConta ?? 'Patient';
    const repositorioUsuario = {
      findOne: jest.fn(async ({ where }: { where: { id: string; role?: UsuarioOrm['role'] } }) =>
        !where.role || where.role === papelConta ? { id: where.id } : null),
      update: jest.fn(async () => ({ affected: contasAtualizadas }))
    };
    const repositorioRefreshToken = { update: jest.fn(async () => undefined) };
    const repositorioSessao = { update: jest.fn(async () => undefined) };
    const query = jest.fn(async (sql: string) => sql.includes('as ultimo') ? [{ ultimo: opcoes.ultimoRegistroClinico ?? 'epoch' }]
      : /^\s*update pacientes\s/i.test(sql) ? [[], 1] : /^\s*update usuarios\s/i.test(sql) ? [[], contasAtualizadas]
        : /^\s*update\s/i.test(sql) ? [[], 0] : []);

    const gerenciador = {
      query,
      getRepository: jest.fn((entidade: unknown) => {
        if (entidade === PacienteOrm) return repositorioPaciente;
        if (entidade === TombstoneExclusaoLgpdOrm) return repositorioTombstone;
        if (entidade === UsuarioOrm) return repositorioUsuario;
        if (entidade === RefreshTokenOrm) return repositorioRefreshToken;
        if (entidade === SessaoUsuarioOrm) return repositorioSessao;
        if (entidade === ProfissionalOrm && opcoes.profissionalId) {
          return { findOne: jest.fn(async () => ({ id: opcoes.profissionalId })) };
        }
        return { findOne: jest.fn(async () => null), find: jest.fn(async () => []) };
      })
    };
    const executorTenant = {
      executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
        operacao(gerenciador)
      )
    };
    const criptografia = {
      criptografar: jest.fn((valor: string) => Buffer.from(`cripto:${valor}`)),
      descriptografar: jest.fn((valor: Buffer) => valor.toString().replace('cripto:', ''))
    };
    const servico = new ServicoPacientes(executorTenant as never, criptografia as never, limitesPermitidos as never);

    return {
      servico,
      gerenciador,
      repositorioPaciente,
      repositorioTombstone,
      repositorioUsuario,
      repositorioRefreshToken,
      repositorioSessao,
      criptografia
    };
  }

  it('fica RETENTION_HELD quando ha registro assistencial dentro dos 20 anos', async () => {
    const recente = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { servico, repositorioPaciente, gerenciador } = montarServicoLgpd({
      paciente: { id: 'paciente-1', tenantId: 'tenant-1', statusCicloVida: 'ACTIVE' },
      ultimoRegistroClinico: recente
    });

    const resultado = await servico.solicitarEliminacaoDadosLgpd('tenant-1', 'paciente-1', usuarioColaborador);

    expect(resultado.status).toBe('RETENTION_HELD');
    expect(resultado.retentionReason).toBe('prontuario_clinico_20_anos');
    expect(resultado.retentionUntil).toBeInstanceOf(Date);
    const salvo = await repositorioPaciente.save.mock.results[0].value;
    expect(salvo.statusCicloVida).toBe('RETENTION_HELD');
    // CV-03 P1: a base da guarda segue a política v1 (Resolução CFN nº 594/2017 e Lei nº 13.787/2018).
    expect(salvo.legalBasis).toBe('cfn_594_2017_lei_13787_2018');
    expect(salvo.nomeCriptografado).toBeUndefined();
    expect(gerenciador.query.mock.calls.filter(([sql]) => String(sql).includes('as ultimo'))).toHaveLength(1);
  });

  it('elimina de verdade quando nao ha registro assistencial nenhum', async () => {
    const { servico, gerenciador, repositorioPaciente, repositorioTombstone, criptografia } = montarServicoLgpd({
      paciente: {
        id: 'paciente-1',
        tenantId: 'tenant-1',
        statusCicloVida: 'ACTIVE',
        nomeCriptografado: Buffer.from('cripto:Ana Souza'),
        contatoCriptografado: Buffer.from('cripto:contato'),
        buscaHashes: ['hash-1'],
        dataNascimento: '1990-01-01',
        referenciaExterna: 'erp-123'
      }
    });

    const cascataEliminacao = jest.spyOn(vinculosRepresentacao, 'revogarVinculosDoPaciente');
    const resultado = await servico.solicitarEliminacaoDadosLgpd('tenant-1', 'paciente-1', usuarioColaborador);

    expect(resultado.status).toBe('DELETED');
    expect(gerenciador.query).toHaveBeenCalledWith(
      'delete from conversas_portal_paciente where tenant_id = $1 and paciente_id = $2',
      ['tenant-1', 'paciente-1']
    );
    // FOOD06 P2d-3a: a eliminação revoga as representações no portal.
    expect(cascataEliminacao).toHaveBeenCalledWith(expect.anything(), 'tenant-1', 'paciente-1', usuarioColaborador.usuarioId, 'eliminacao');
    cascataEliminacao.mockRestore();
    expect(resultado.deletedAt).toBeInstanceOf(Date);
    const salvo = await repositorioPaciente.save.mock.results[0].value;
    expect(salvo.statusCicloVida).toBe('DELETED');
    expect(salvo.nomeCriptografado).toEqual(Buffer.from('cripto:[dados eliminados por solicitacao LGPD]'));
    expect(salvo.contatoCriptografado).toBeUndefined();
    expect(salvo.buscaHashes).toEqual([]);
    expect(salvo.dataNascimento).toBeUndefined();
    expect(salvo.referenciaExterna).toBeUndefined();
    expect(criptografia.criptografar).toHaveBeenCalledWith('[dados eliminados por solicitacao LGPD]');
    expect(repositorioTombstone.save).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 'tenant-1', tabela: 'pacientes', registroId: 'paciente-1' })
    );
  });

  it('CV-01: eliminacao grava NULL explicito nas colunas que o save com undefined ignoraria', async () => {
    // Ficha que ja passou por RETENTION_HELD e voltou a pedir eliminacao depois do prazo: os campos
    // de retencao e os dados pessoais ja estao preenchidos na linha carregada.
    const { servico, gerenciador } = montarServicoLgpd({
      paciente: {
        id: 'paciente-1',
        tenantId: 'tenant-1',
        statusCicloVida: 'RETENTION_HELD',
        retentionReason: 'prontuario_clinico_20_anos',
        retentionUntil: new Date('2020-01-01T00:00:00.000Z'),
        nomeCriptografado: Buffer.from('cripto:Ana Souza'),
        contatoCriptografado: Buffer.from('cripto:contato'),
        dataNascimento: '1990-01-01',
        referenciaExterna: 'erp-123'
      }
    });

    const resultado = await servico.solicitarEliminacaoDadosLgpd('tenant-1', 'paciente-1', usuarioColaborador);

    expect(resultado.status).toBe('DELETED');
    const limpeza = (gerenciador.query.mock.calls as unknown[][]).filter(([sql]) => /update pacientes/i.test(String(sql)));
    expect(limpeza).toHaveLength(1);
    const [sql, parametros] = limpeza[0] as [string, unknown[]];
    for (const coluna of ['contato_criptografado', 'data_nascimento', 'referencia_externa', 'retention_reason', 'retention_until']) {
      expect(sql).toMatch(new RegExp(`${coluna}\\s*=\\s*null`, 'i'));
    }
    expect(sql).toMatch(/where\s+tenant_id\s*=\s*\$1\s+and\s+id\s*=\s*\$2/i);
    expect(sql).toMatch(/status_ciclo_vida\s*=\s*'DELETED'/i);
    expect(parametros).toEqual(['tenant-1', 'paciente-1']);
  });

  it('CV-01: limpeza que nao atinge exatamente a ficha desfaz a eliminacao', async () => {
    const { servico, gerenciador, repositorioTombstone } = montarServicoLgpd({
      paciente: { id: 'paciente-1', tenantId: 'tenant-1', contatoCriptografado: Buffer.from('cripto:contato') }
    });
    const original = gerenciador.query.getMockImplementation()!;
    gerenciador.query.mockImplementation(async (sql: string) => /^\s*update pacientes\s/i.test(sql) ? [[], 0] : original(sql));

    await expect(servico.solicitarEliminacaoDadosLgpd('tenant-1', 'paciente-1', usuarioColaborador))
      .rejects.toBeInstanceOf(InternalServerErrorException);
    expect(repositorioTombstone.save).not.toHaveBeenCalled();
  });

  it('CV-01: guarda vigente nao limpa dados pessoais', async () => {
    const { servico, gerenciador } = montarServicoLgpd({
      paciente: { id: 'paciente-1', tenantId: 'tenant-1', contatoCriptografado: Buffer.from('cripto:contato') },
      ultimoRegistroClinico: new Date().toISOString()
    });

    const resultado = await servico.solicitarEliminacaoDadosLgpd('tenant-1', 'paciente-1', usuarioColaborador);

    expect(resultado.status).toBe('RETENTION_HELD');
    expect((gerenciador.query.mock.calls as unknown[][]).some(([sql]) => /update pacientes/i.test(String(sql)))).toBe(false);
  });

  // Decisões do proprietário (2026-12-17): a eliminação desativa a conta do portal, também em RETENTION_HELD e
  // mesmo que a conta represente outros pacientes; no DELETED, e-mail e senha da conta são apagados.
  describe('eliminação desativa a conta do portal', () => {
    const contaEliminada = (gerenciador: { query: jest.Mock }) =>
      (gerenciador.query.mock.calls as unknown[][]).filter(([sql]) => /update usuarios/i.test(String(sql))) as Array<[string, unknown[]]>;

    it('DELETED: desativa a conta, apaga e-mail e senha e revoga sessões, tokens e representações', async () => {
      const { servico, gerenciador, repositorioRefreshToken, repositorioSessao, criptografia } = montarServicoLgpd({
        paciente: { id: 'paciente-1', tenantId: 'tenant-1', statusCicloVida: 'ACTIVE', usuarioId: 'usuario-paciente-1' }
      });
      const representacoes = jest.spyOn(vinculosRepresentacao, 'revogarVinculosPorAlteracaoAcesso');

      await expect(servico.solicitarEliminacaoDadosLgpd('tenant-1', 'paciente-1', usuarioColaborador)).resolves.toMatchObject({ status: 'DELETED' });

      const chamadas = contaEliminada(gerenciador);
      expect(chamadas).toHaveLength(1);
      const [sql, parametros] = chamadas[0];
      expect(sql).toMatch(/set\s+ativo\s*=\s*false/i);
      for (const coluna of ['email_hash', 'email_criptografado', 'senha_hash']) expect(sql).toMatch(new RegExp(`${coluna}\\s*=\\s*\\$\\d`, 'i'));
      expect(sql).toMatch(/where\s+tenant_id\s*=\s*\$1\s+and\s+id\s*=\s*\$2\s+and\s+role\s*=\s*'Patient'/i);
      const [tenant, conta, emailHash, emailCifrado, senha] = parametros as [string, string, string, Buffer, string];
      expect([tenant, conta]).toEqual(['tenant-1', 'usuario-paciente-1']);
      expect(emailHash).toMatch(/^eliminado:[0-9a-f-]{36}$/);
      expect(criptografia.criptografar).toHaveBeenCalledWith('[conta eliminada por solicitacao LGPD]');
      expect(emailCifrado).toEqual(Buffer.from('cripto:[conta eliminada por solicitacao LGPD]'));
      // Nenhuma senha confere com o marcador.
      expect(new ServicoSenhas().verificar('qualquer-senha', senha)).toBe(false);
      expect(senha.startsWith('pbkdf2$')).toBe(false);
      expect(representacoes).toHaveBeenCalledWith(expect.anything(), 'tenant-1', 'usuario-paciente-1', usuarioColaborador.usuarioId);
      representacoes.mockRestore();
      expect(repositorioRefreshToken.update).toHaveBeenCalledWith(
        { tenantId: 'tenant-1', usuarioId: 'usuario-paciente-1', revogadoEm: IsNull() }, expect.objectContaining({ revogadoEm: expect.any(Date) }));
      expect(repositorioSessao.update).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: 'tenant-1', usuarioId: 'usuario-paciente-1' }),
        expect.objectContaining({ revogadoEm: expect.any(Date), motivoRevogacao: 'acesso_alterado' }));
    });

    it('DELETED: duas eliminações geram marcadores de e-mail distintos (unique tenant_id, email_hash)', async () => {
      const marcadores: unknown[] = [];
      for (const n of [1, 2]) {
        const { servico, gerenciador } = montarServicoLgpd({
          paciente: { id: `paciente-${n}`, tenantId: 'tenant-1', statusCicloVida: 'ACTIVE', usuarioId: `usuario-${n}` }
        });
        await servico.solicitarEliminacaoDadosLgpd('tenant-1', `paciente-${n}`, usuarioColaborador);
        marcadores.push(contaEliminada(gerenciador)[0][1][2]);
      }
      expect(marcadores[0]).not.toEqual(marcadores[1]);
    });

    it('RETENTION_HELD: desativa a conta e revoga acesso, sem apagar e-mail nem dado da ficha', async () => {
      const { servico, gerenciador, repositorioUsuario, repositorioRefreshToken, repositorioSessao, repositorioPaciente } = montarServicoLgpd({
        paciente: { id: 'paciente-1', tenantId: 'tenant-1', statusCicloVida: 'ACTIVE', usuarioId: 'usuario-paciente-1',
          nomeCriptografado: Buffer.from('cripto:Nome Sintetico') },
        ultimoRegistroClinico: new Date().toISOString()
      });
      const representacoes = jest.spyOn(vinculosRepresentacao, 'revogarVinculosPorAlteracaoAcesso');
      const representantes = jest.spyOn(vinculosRepresentacao, 'revogarVinculosDoPaciente');

      await expect(servico.solicitarEliminacaoDadosLgpd('tenant-1', 'paciente-1', usuarioColaborador)).resolves.toMatchObject({ status: 'RETENTION_HELD' });

      expect(repositorioUsuario.update).toHaveBeenCalledWith({ id: 'usuario-paciente-1', tenantId: 'tenant-1', role: 'Patient' }, { ativo: false });
      expect(contaEliminada(gerenciador)).toHaveLength(0);
      expect(representacoes).toHaveBeenCalledWith(expect.anything(), 'tenant-1', 'usuario-paciente-1', usuarioColaborador.usuarioId);
      expect(representantes).toHaveBeenCalledWith(expect.anything(), 'tenant-1', 'paciente-1', usuarioColaborador.usuarioId, 'eliminacao');
      representacoes.mockRestore();
      representantes.mockRestore();
      expect(repositorioRefreshToken.update).toHaveBeenCalled();
      expect(repositorioSessao.update).toHaveBeenCalled();
      const salvo = await repositorioPaciente.save.mock.results[0].value;
      expect(salvo.nomeCriptografado).toEqual(Buffer.from('cripto:Nome Sintetico'));
    });

    it.each([['DELETED', undefined], ['RETENTION_HELD', new Date().toISOString()]])(
      '%s sem conta vinculada revoga representantes da ficha e preserva usuários, tokens e sessões', async (status, ultimoRegistroClinico) => {
        const { servico, gerenciador, repositorioUsuario, repositorioRefreshToken, repositorioSessao } = montarServicoLgpd({
          paciente: { id: 'paciente-1', tenantId: 'tenant-1', statusCicloVida: 'ACTIVE' }, ultimoRegistroClinico
        });
        const representantes = jest.spyOn(vinculosRepresentacao, 'revogarVinculosDoPaciente');
        try {
          await expect(servico.solicitarEliminacaoDadosLgpd('tenant-1', 'paciente-1', usuarioColaborador)).resolves.toMatchObject({ status });
          expect(representantes).toHaveBeenCalledWith(expect.anything(), 'tenant-1', 'paciente-1', usuarioColaborador.usuarioId, 'eliminacao');
        } finally {
          representantes.mockRestore();
        }
        expect(contaEliminada(gerenciador)).toHaveLength(0);
        expect(repositorioUsuario.findOne).not.toHaveBeenCalled();
        expect(repositorioUsuario.update).not.toHaveBeenCalled();
        expect(repositorioRefreshToken.update).not.toHaveBeenCalled();
        expect(repositorioSessao.update).not.toHaveBeenCalled();
      });

    it('trava a conta antes da ficha e mantém o escopo nas duas leituras da ficha', async () => {
      const { servico, repositorioPaciente, repositorioUsuario } = montarServicoLgpd({
        paciente: { id: 'paciente-1', tenantId: 'tenant-1', usuarioId: 'usuario-paciente-1', profissionalResponsavelId: 'profissional-1' },
        profissionalId: 'profissional-1'
      });
      const where = { id: 'paciente-1', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-1' };
      await servico.solicitarEliminacaoDadosLgpd('tenant-1', 'paciente-1', usuarioProfissional);

      expect(repositorioPaciente.findOne).toHaveBeenNthCalledWith(1, { where, select: { id: true, usuarioId: true } });
      expect(repositorioUsuario.findOne).toHaveBeenCalledWith({
        where: { id: 'usuario-paciente-1', tenantId: 'tenant-1', role: 'Patient' }, select: { id: true }, lock: { mode: 'for_no_key_update' }
      });
      expect(repositorioPaciente.findOne).toHaveBeenNthCalledWith(2, { where, lock: { mode: 'for_no_key_update' } });
      expect(repositorioPaciente.findOne.mock.invocationCallOrder[0]).toBeLessThan(repositorioUsuario.findOne.mock.invocationCallOrder[0]);
      expect(repositorioUsuario.findOne.mock.invocationCallOrder[0]).toBeLessThan(repositorioPaciente.findOne.mock.invocationCallOrder[1]);
    });

    it.each([
      ['usuario-antigo', 'usuario-novo'], ['usuario-antigo', null], [null, 'usuario-novo']
    ])('recusa a eliminação se a releitura encontra vínculo diferente (%s → %s)', async (anterior, atual) => {
      const paciente = { id: 'paciente-1', tenantId: 'tenant-1', statusCicloVida: 'ACTIVE', usuarioId: anterior };
      const { servico, gerenciador, repositorioPaciente, repositorioUsuario, repositorioTombstone } = montarServicoLgpd({ paciente });
      repositorioPaciente.findOne.mockResolvedValueOnce(paciente).mockResolvedValueOnce({ ...paciente, usuarioId: atual });

      await expect(servico.solicitarEliminacaoDadosLgpd('tenant-1', 'paciente-1', usuarioColaborador))
        .rejects.toBeInstanceOf(ConflictException);
      expect(repositorioPaciente.save).not.toHaveBeenCalled();
      expect(repositorioUsuario.update).not.toHaveBeenCalled();
      expect(repositorioTombstone.save).not.toHaveBeenCalled();
      expect(gerenciador.query.mock.calls.map(([sql]) => sql)).toEqual(['select pg_advisory_xact_lock(hashtextextended($1,0))']);
    });

    it.each([['DELETED', undefined], ['RETENTION_HELD', new Date().toISOString()]])(
      'R4-717-01: %s preserva os acessos da conta quando a atualização não confirma o alvo',
      async (status, ultimoRegistroClinico) => {
        const { servico, repositorioRefreshToken, repositorioSessao } = montarServicoLgpd({
          paciente: { id: 'paciente-1', tenantId: 'tenant-1', statusCicloVida: 'ACTIVE', usuarioId: 'usuario-equipe-1' },
          ultimoRegistroClinico,
          contaAtualizada: 0
        });
        const representacoes = jest.spyOn(vinculosRepresentacao, 'revogarVinculosPorAlteracaoAcesso');
        const representantes = jest.spyOn(vinculosRepresentacao, 'revogarVinculosDoPaciente');
        try {
          await expect(servico.solicitarEliminacaoDadosLgpd('tenant-1', 'paciente-1', usuarioColaborador)).resolves.toMatchObject({ status });
          expect(repositorioRefreshToken.update).not.toHaveBeenCalled();
          expect(repositorioSessao.update).not.toHaveBeenCalled();
          expect(representacoes).not.toHaveBeenCalled();
          // Quem representa o paciente continua perdendo o acesso: é vínculo da ficha, não da conta.
          expect(representantes).toHaveBeenCalledWith(expect.anything(), 'tenant-1', 'paciente-1', usuarioColaborador.usuarioId, 'eliminacao');
        } finally {
          representacoes.mockRestore();
          representantes.mockRestore();
        }
      });

    it.each([
      { status: 'DELETED', papelConta: 'Client' },
      { status: 'RETENTION_HELD', papelConta: 'SuperAdmin', ultimoRegistroClinico: new Date().toISOString() }
    ] as const)('$status preserva conta $papelConta vinculada por engano', async (cenario) => {
      const { servico, gerenciador, repositorioPaciente, repositorioUsuario } = montarServicoLgpd({
        ...cenario, paciente: { id: 'paciente-1', tenantId: 'tenant-1', statusCicloVida: 'ACTIVE', usuarioId: 'usuario-equipe-1' }
      });

      await expect(servico.solicitarEliminacaoDadosLgpd('tenant-1', 'paciente-1', usuarioColaborador))
        .resolves.toMatchObject({ status: cenario.status });
      expect(repositorioPaciente.save).toHaveBeenCalledWith(expect.objectContaining({ statusCicloVida: cenario.status }));
      expect(repositorioUsuario.findOne).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: 'usuario-equipe-1', tenantId: 'tenant-1', role: 'Patient' }
      }));
      expect(repositorioUsuario.update).not.toHaveBeenCalled();
      expect(contaEliminada(gerenciador)).toHaveLength(0);
    });

    it('ficha já DELETED não chega a tocar a conta', async () => {
      const { servico, gerenciador, repositorioUsuario } = montarServicoLgpd({
        paciente: { id: 'paciente-1', tenantId: 'tenant-1', statusCicloVida: 'DELETED', usuarioId: 'usuario-paciente-1' }
      });
      await expect(servico.solicitarEliminacaoDadosLgpd('tenant-1', 'paciente-1', usuarioColaborador)).rejects.toBeInstanceOf(ConflictException);
      expect(contaEliminada(gerenciador)).toHaveLength(0);
      expect(repositorioUsuario.update).not.toHaveBeenCalled();
    });
  });

  it('recusa solicitar eliminacao de paciente ja eliminado', async () => {
    const { servico } = montarServicoLgpd({
      paciente: { id: 'paciente-1', tenantId: 'tenant-1', statusCicloVida: 'DELETED' }
    });

    await expect(
      servico.solicitarEliminacaoDadosLgpd('tenant-1', 'paciente-1', usuarioColaborador)
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('recusa solicitar eliminacao de paciente inexistente', async () => {
    const { servico } = montarServicoLgpd({ paciente: null });

    await expect(
      servico.solicitarEliminacaoDadosLgpd('tenant-1', 'paciente-1', usuarioColaborador)
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('Professional nao solicita eliminacao de paciente fora do proprio escopo', async () => {
    const { servico } = montarServicoLgpd({
      paciente: { id: 'paciente-1', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-dono', statusCicloVida: 'ACTIVE' }
    });

    await expect(
      servico.solicitarEliminacaoDadosLgpd('tenant-1', 'paciente-1', usuarioProfissional)
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('Professional nao desativa conta de paciente fora do proprio escopo', async () => {
    const { servico } = montarServicoLgpd({
      paciente: { id: 'paciente-1', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-dono', usuarioId: 'usuario-paciente-1' }
    });

    await expect(
      servico.desativarContaAcesso('tenant-1', 'paciente-1', usuarioProfissional)
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('desativa a conta de acesso sem tocar o prontuario', async () => {
    const { servico, repositorioUsuario, repositorioRefreshToken, repositorioSessao, repositorioPaciente } =
      montarServicoLgpd({
        paciente: { id: 'paciente-1', tenantId: 'tenant-1', usuarioId: 'usuario-paciente-1' }
      });

    const cascata = jest.spyOn(vinculosRepresentacao, 'revogarVinculosPorAlteracaoAcesso');
    const cascataRepresentados = jest.spyOn(vinculosRepresentacao, 'revogarVinculosDoPaciente');
    await servico.desativarContaAcesso('tenant-1', 'paciente-1', usuarioColaborador);

    expect(repositorioUsuario.update).toHaveBeenCalledWith(
      { id: 'usuario-paciente-1', tenantId: 'tenant-1' },
      { ativo: false }
    );
    // FOOD06 P2d-3a: a conta desativada perde as representações de outros pacientes.
    expect(cascata).toHaveBeenCalledWith(expect.anything(), 'tenant-1', 'usuario-paciente-1', usuarioColaborador.usuarioId);
    expect(repositorioUsuario.update.mock.invocationCallOrder[0]).toBeLessThan(cascata.mock.invocationCallOrder[0]);
    cascata.mockRestore();
    // Decisão do proprietário: desativar a conta do paciente também derruba quem o representa.
    expect(cascataRepresentados).toHaveBeenCalledWith(expect.anything(), 'tenant-1', 'paciente-1', usuarioColaborador.usuarioId, 'desativacao_conta');
    cascataRepresentados.mockRestore();
    expect(repositorioRefreshToken.update).toHaveBeenCalledWith(
      { tenantId: 'tenant-1', usuarioId: 'usuario-paciente-1' },
      expect.objectContaining({ revogadoEm: expect.any(Date) })
    );
    expect(repositorioSessao.update).toHaveBeenCalled();
    expect(repositorioPaciente.save).not.toHaveBeenCalled();
  });

  it('recusa desativar conta de paciente sem usuario vinculado', async () => {
    const { servico } = montarServicoLgpd({ paciente: { id: 'paciente-1', tenantId: 'tenant-1' } });

    await expect(
      servico.desativarContaAcesso('tenant-1', 'paciente-1', usuarioColaborador)
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('recusa desativar conta de paciente inexistente', async () => {
    const { servico } = montarServicoLgpd({ paciente: null });

    await expect(
      servico.desativarContaAcesso('tenant-1', 'paciente-1', usuarioColaborador)
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('ServicoPacientes — ciclo de vida da ficha (CV-02a)', () => {
  function servicoCom(repositorio: Record<string, unknown>) {
    return new ServicoPacientes(
      { executar: jest.fn((_t: string, op: (g: unknown) => Promise<unknown>) => op(criarGerenciadorFake(repositorio))) } as never,
      {} as never,
      limitesPermitidos as never
    );
  }

  it.each([
    ['arquivar', (s: ServicoPacientes) => s.arquivar('tenant-1', 'paciente-1', usuarioColaborador)],
    ['restaurar', (s: ServicoPacientes) => s.restaurar('tenant-1', 'paciente-1', usuarioColaborador)]
  ])('%s em DELETION_PENDING devolve 409 sem gravar', async (_nome, acao) => {
    const repositorio = {
      findOne: jest.fn(async () => ({ id: 'paciente-1', statusCicloVida: 'DELETION_PENDING' })),
      update: jest.fn(async () => ({ affected: 1 }))
    };
    await expect(acao(servicoCom(repositorio))).rejects.toBeInstanceOf(ConflictException);
    expect(repositorio.update).not.toHaveBeenCalled();
  });

  it('arquivar e restaurar nunca alcançam ficha DELETED: o filtro está na consulta e no update', async () => {
    const repositorio = { findOne: jest.fn(async () => null), update: jest.fn(async () => ({ affected: 0 })) };
    const servico = servicoCom(repositorio);
    await expect(servico.arquivar('tenant-1', 'paciente-1', usuarioColaborador)).rejects.toBeInstanceOf(NotFoundException);
    await expect(servico.restaurar('tenant-1', 'paciente-1', usuarioColaborador)).rejects.toBeInstanceOf(NotFoundException);
    for (const [where] of [...repositorio.update.mock.calls as unknown as Array<[Record<string, { type?: string; value?: unknown }>]>]) {
      expect(where.statusCicloVida).toMatchObject({ type: 'not', value: 'DELETED' });
    }
    for (const [opcoes] of repositorio.findOne.mock.calls as unknown as Array<[{ where: Record<string, { type?: string; value?: unknown }> }]>) {
      expect(opcoes.where.statusCicloVida).toMatchObject({ type: 'not', value: 'DELETED' });
    }
  });

  it('lista, busca e CSV filtram DELETED na consulta e mantêm DELETION_PENDING', async () => {
    const repositorio = { findAndCount: jest.fn(async () => [[], 0]), find: jest.fn(async () => []) };
    await servicoCom(repositorio).listar('tenant-1', usuarioColaborador, 1, 25);
    const [[{ where }]] = repositorio.findAndCount.mock.calls as unknown as Array<[{ where: Record<string, { type?: string; value?: unknown }> }]>;
    expect(where.statusCicloVida).toMatchObject({ type: 'not', value: 'DELETED' });
  });

  it('lixeira (arquivados) também não mostra DELETED', async () => {
    const repositorio = { findAndCount: jest.fn(async () => [[], 0]) };
    await servicoCom(repositorio).listarArquivados('tenant-1', usuarioColaborador, 1, 25);
    const [[{ where }]] = repositorio.findAndCount.mock.calls as unknown as Array<[{ where: Record<string, { type?: string; value?: unknown }> }]>;
    expect(where.statusCicloVida).toMatchObject({ type: 'not', value: 'DELETED' });
  });

  it('R4-684-07: arquivar e restaurar não executam UPDATE quando a busca travada não acha a ficha', async () => {
    const repositorio = { findOne: jest.fn(async () => null), update: jest.fn(async () => ({ affected: 1 })) };
    const servico = servicoCom(repositorio);
    await expect(servico.arquivar('tenant-1', 'paciente-1', usuarioColaborador)).rejects.toBeInstanceOf(NotFoundException);
    await expect(servico.restaurar('tenant-1', 'paciente-1', usuarioColaborador)).rejects.toBeInstanceOf(NotFoundException);
    expect(repositorio.update).not.toHaveBeenCalled();
  });

  it('R4-684-04: replay por referência externa não devolve ficha DELETED a papel sem carteira profissional', async () => {
    const repositorio = {
      findOne: jest.fn(async () => ({ id: 'paciente-1', tenantId: 'tenant-1', referenciaExterna: 'ref-sintetica', statusCicloVida: 'DELETED',
        nomeCriptografado: Buffer.from('x') })),
      save: jest.fn()
    };
    const servico = new ServicoPacientes(
      { executar: jest.fn((_t: string, op: (g: unknown) => Promise<unknown>) => op(criarGerenciadorFake(repositorio))) } as never,
      { descriptografar: jest.fn(() => 'Nome Sintetico'), criptografar: jest.fn() } as never,
      limitesPermitidos as never
    );
    await expect(servico.criar('tenant-1', { nome: 'Nome Sintetico', referenciaExterna: 'ref-sintetica' } as never, usuarioColaborador))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(repositorio.save).not.toHaveBeenCalled();
  });
});
