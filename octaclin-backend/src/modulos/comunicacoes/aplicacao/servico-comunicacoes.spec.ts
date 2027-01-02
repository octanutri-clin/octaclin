import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { QueryFailedError, FindOperator, IsNull, Not } from 'typeorm';
import { PRAZO_RECUPERACAO_FILA_MS, ServicoComunicacoes } from './servico-comunicacoes';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { OutboxEventoOrm } from '../../../infraestrutura/outbox/outbox-evento.orm';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { CanalNotificacaoOrm } from '../infraestrutura/canal-notificacao.orm';
import { MensagemNotificacaoOrm } from '../infraestrutura/mensagem-notificacao.orm';
import { TemplateMensagemOrm } from '../infraestrutura/template-mensagem.orm';
import { PlanoAlimentarOrm } from '../../planos-alimentares/infraestrutura/plano-alimentar.orm';
import { EnvioMaterialPacienteOrm } from '../../materiais/infraestrutura/envio-material-paciente.orm';
import * as origemAcompanhamento from './validar-origem-lembrete-acompanhamento';
import { comPayloadCompleto } from './cripto-conteudo-mensagem';
import * as configuracaoRedis from './configuracao-redis';
import { chaveMensagemSubstituta, revisaoTemplateMensagem } from '../dominio/revisao-mensagem';
import { AgendaConsultaOrm } from '../../agenda/infraestrutura/agenda-consulta.orm';
import { versaoAvisoConsulta } from '../../agenda/dominio/aviso-consulta';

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

function criarRepositorioFake(nome: string, dados: Record<string, unknown>) {
  const atualizacao = {
    update: jest.fn().mockReturnThis(),
    set: jest.fn().mockReturnThis(),
    setParameter: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    execute: jest.fn<Promise<{ affected: number }>, []>().mockResolvedValue({ affected: 1 })
  };
  const lerEntidade = jest.fn(async () => dados.mensagem ?? null);
  const consulta = {
    innerJoin: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    setLock: jest.fn().mockReturnThis(),
    getMany: jest.fn(async () => []),
    lerEntidade,
    getRawAndEntities: jest.fn(async () => {
      const mensagem = await lerEntidade();
      const ficha = dados.paciente as { statusCicloVida?: string } | undefined;
      return mensagem ? { entities: [mensagem], raw: [{ estado_ficha: ficha?.statusCicloVida }] } : { entities: [], raw: [] };
    })
  };
  return {
    atualizacao,
    consulta,
    createQueryBuilder: jest.fn((alias?: string) => alias ? consulta : atualizacao),
    create: jest.fn((entrada: Record<string, unknown>) => entrada),
    save: jest.fn(async (entrada: Record<string, unknown>) => ({ id: `${nome}-1`, ...entrada })),
    update: jest.fn(async () => ({ affected: 1 })),
    find: jest.fn(async () => {
      if (nome === 'mensagem') return dados.mensagens ?? [];
      if (nome === 'paciente') return dados.pacientes ?? [];
      if (nome === 'canal') return dados.canais ?? (dados.canal ? [dados.canal] : []);
      if (nome === 'template') return dados.templates ?? (dados.template ? [dados.template] : []);
      if (nome === 'plano') return dados.plano ? [dados.plano] : [];
      if (nome === 'envio') return dados.envio ? [dados.envio] : [];
      return [];
    }),
    findOne: jest.fn(async (consulta: { where: Record<string, unknown>; lock?: { mode: string } }) => {
      if (nome === 'canal') return dados.canal ?? (dados.canais as Record<string, unknown>[] | undefined)?.find((item) => item.id === consulta.where.id) ?? null;
      if (nome === 'template') return dados.template ?? (dados.templates as Record<string, unknown>[] | undefined)?.find((item) => item.id === consulta.where.id) ?? null;
      if (nome === 'plano') return dados.plano ?? null;
      if (nome === 'envio') {
        const envio = dados.envio as Record<string, unknown> | undefined;
        if (!envio) return null;
        if (consulta.where.id && consulta.where.id !== envio.id) return null;
        if (consulta.where.tenantId && consulta.where.tenantId !== envio.tenantId) return null;
        if (consulta.where.status && consulta.where.status !== envio.status) return null;
        if ('visualizadoEm' in consulta.where && envio.visualizadoEm != null) return null;
        return envio;
      }
      if (nome === 'paciente') {
        const paciente = dados.paciente as Record<string, unknown> | undefined;
        if (!paciente) return null;
        return Object.entries(consulta.where).every(([chave, valor]) => (valor instanceof FindOperator && valor.type === 'not'
          ? paciente[chave] !== valor.value
          : paciente[chave] === valor))
          ? paciente
          : null;
      }
      if (nome === 'profissional') return dados.profissional ?? null;
      if (nome === 'mensagem' && consulta.where.criadoEm) return dados.mensagemRecente ?? null;
      if (nome === 'mensagem' && consulta.lock?.mode === 'pessimistic_write' && 'pacienteId' in consulta.where) {
        const mensagens = dados.mensagens as Array<{ id: string; tenantId: string; pacienteId?: string | null }> | undefined;
        const { id, tenantId, pacienteId } = consulta.where;
        return mensagens?.find((item) => item.id === id && item.tenantId === tenantId &&
          (pacienteId instanceof FindOperator && pacienteId.type === 'isNull' ? item.pacienteId == null : item.pacienteId === pacienteId)
        ) ?? null;
      }
      return consulta.where.id || consulta.where.chaveIdempotencia ? dados.mensagem ?? null : null;
    })
  };
}

function criarServico(dados: Record<string, unknown>) {
  const repositorios = {
    canal: criarRepositorioFake('canal', dados),
    template: criarRepositorioFake('template', dados),
    plano: criarRepositorioFake('plano', dados),
    envio: criarRepositorioFake('envio', dados),
    mensagem: criarRepositorioFake('mensagem', dados),
    outbox: criarRepositorioFake('outbox', dados),
    paciente: criarRepositorioFake('paciente', dados),
    profissional: criarRepositorioFake('profissional', dados)
  };
  const gerenciador = {
    getRepository: jest.fn((entidade: { name: string }) => {
      if (entidade === CanalNotificacaoOrm) return repositorios.canal;
      if (entidade === TemplateMensagemOrm) return repositorios.template;
      if (entidade === PlanoAlimentarOrm) return repositorios.plano;
      if (entidade === EnvioMaterialPacienteOrm) return repositorios.envio;
      if (entidade === MensagemNotificacaoOrm) return repositorios.mensagem;
      if (entidade === OutboxEventoOrm) return repositorios.outbox;
      if (entidade === PacienteOrm) return repositorios.paciente;
      if (entidade === ProfissionalOrm) return repositorios.profissional;
      throw new Error(`Repositorio nao mapeado: ${entidade.name}`);
    }),
    query: jest.fn(async () => [{ bloqueado: true }])
  };
  const executorTenant = {
    executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
      operacao(gerenciador)
    )
  };
  // O add registra o job em 'waiting', como o BullMQ: a publicação confere o estado depois de enfileirar.
  const jobsNaFila = new Map<string, { getState: () => Promise<string> }>();
  const fila = {
    add: jest.fn(async (_nome: string, _dados: unknown, opcoes?: { jobId?: string }) => {
      if (opcoes?.jobId) jobsNaFila.set(opcoes.jobId, { getState: async () => 'waiting' });
      return undefined;
    }),
    getJob: jest.fn(async (jobId: string): Promise<unknown> => jobsNaFila.get(jobId))
  };

  const criptografia = {
      criptografar: jest.fn((valor: string) => Buffer.from(`cripto:${valor}`)),
      descriptografar: jest.fn((valor: Buffer) => valor.toString('utf8').replace('cripto:', '')),
      gerarHashesBuscaPii: jest.fn(() => ['hash-busca']),
      gerarChaveAvisoConsulta: jest.fn((tenantId: string, marca: { consultaId: string; tipo: string; versao: string }) =>
        `chave:${tenantId}:${marca.consultaId}:${marca.tipo}:${marca.versao}`)
  };

  return {
    servico: new ServicoComunicacoes(executorTenant as never, fila as never, criptografia as never),
    fila,
    repositorios,
    gerenciador,
    criptografia,
    executorTenant
  };
}

describe('ServicoComunicacoes', () => {
  afterEach(() => jest.restoreAllMocks());

  it('escolhe no máximo um canal permitido para lembrete de acompanhamento', async () => {
    jest.spyOn(origemAcompanhamento, 'validarOrigemLembreteAcompanhamento')
      .mockResolvedValue({ pacienteId: 'paciente-1' });
    const { servico } = criarServico({
      mensagem: { id: 'aviso-portal', tenantId: 'tenant-1', pacienteId: 'paciente-1' },
      canais: [
        { id: 'canal-email', tenantId: 'tenant-1', tipo: 'email', ativo: true },
        { id: 'canal-whatsapp', tenantId: 'tenant-1', tipo: 'whatsapp', ativo: true }
      ],
      templates: [
        { id: 'template-email', tenantId: 'tenant-1', canal: 'email', codigoExterno: 'octaclin_inicial_lembrete_tarefa', aprovado: false },
        { id: 'template-whatsapp', tenantId: 'tenant-1', canal: 'whatsapp', codigoExterno: 'octaclin_lembrete_tarefa', aprovado: true }
      ],
      paciente: { statusCicloVida: 'ACTIVE', id: 'paciente-1', tenantId: 'tenant-1',
        contatoCriptografado: Buffer.from('cripto:{"email":"paciente@example.com","whatsapp":"5511999999999","preferencias":{"email":true,"whatsapp":true,"canalPreferido":"qualquer","horarioPermitido":{"inicio":"00:00","fim":"23:59","timezone":"UTC"}}}') }
    });
    const enviar = jest.spyOn(servico, 'enfileirarMensagemAutomacao')
      .mockResolvedValue({ status: 'enfileirada', mensagemId: 'mensagem-a' });
    const origem = { tipo: 'tarefa' as const, recursoId: 'tarefa-a',
      chaveIdempotencia: 'tarefa-acompanhamento:tarefa-a:1' };
    await servico.processarLembreteAcompanhamento('tenant-1', origem);
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(enviar).toHaveBeenCalledWith('tenant-1', expect.objectContaining({
      canalId: 'canal-email', origemAcompanhamento: origem
    }));
  });
  it('bloqueia a mensagem do motor legado apos o cutover sob o mesmo lock da politica', async () => {
    const { servico, gerenciador, repositorios } = criarServico({});
    gerenciador.query.mockResolvedValueOnce([]).mockResolvedValueOnce([{ bloqueado: true }]);
    await expect(servico.dispararMensagemSistema('tenant-1', {
      pacienteId: 'paciente-1', canalId: 'canal-1', templateId: 'template-1',
      chaveIdempotencia: 'agenda-followup:consulta-1:1:2',
      payload: { evento: 'agenda.consulta.lembrete' }
    })).rejects.toThrow('Calendário configurável já assumiu');
    expect(gerenciador.query).toHaveBeenCalledWith(expect.stringContaining('pg_advisory_xact_lock'), ['followup-padrao:tenant-1']);
    expect(repositorios.mensagem.save).not.toHaveBeenCalled();
  });
  const ambienteOriginal = process.env;

  beforeEach(() => {
    process.env = { ...ambienteOriginal };
    delete process.env.REDIS_URL;
    delete process.env.REDIS_HOST;
    delete process.env.REDIS_PORTA;
  });

  afterAll(() => {
    process.env = ambienteOriginal;
  });

  it('instala somente modelos iniciais ausentes no tenant e preserva os personalizados', async () => {
    const { servico, repositorios, gerenciador } = criarServico({});
    repositorios.template.find.mockResolvedValueOnce([
      { id: 'existente-1', tenantId: 'tenant-1', codigoExterno: 'octaclin_inicial_boas_vindas', nome: 'Personalizado' }
    ]);

    const resultado = await servico.instalarTemplatesIniciais('tenant-1');

    expect(repositorios.template.find).toHaveBeenCalledWith({ where: { tenantId: 'tenant-1' } });
    expect(gerenciador.query).toHaveBeenCalledWith(expect.stringContaining('pg_advisory_xact_lock'), [expect.stringContaining('tenant-1')]);
    expect(resultado.criados).toHaveLength(11);
    expect(repositorios.template.save).toHaveBeenCalledTimes(11);
    expect(repositorios.template.save).not.toHaveBeenCalledWith(expect.objectContaining({ codigoExterno: 'octaclin_inicial_boas_vindas' }));
    expect(repositorios.template.save).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-1', canal: 'email', aprovado: false }));
    expect(repositorios.template.save).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-1', canal: 'email', codigoExterno: 'octaclin_inicial_retorno', aprovado: false }));
    expect(repositorios.template.save).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-1', canal: 'whatsapp', codigoExterno: 'octaclin_plano_publicado', aprovado: false }));
  });

  it('seleciona só o e-mail quando a preferência é qualquer e nunca inclui dados do plano', async () => {
    const { servico, repositorios } = criarServico({
      canais: [{ id: 'canal-email', tenantId: 'tenant-1', tipo: 'email', ativo: true }],
      templates: [{ id: 'template-email', tenantId: 'tenant-1', canal: 'email', codigoExterno: 'octaclin_inicial_plano_publicado', aprovado: false }],
      plano: { id: 'plano-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', versaoPublicadaAtualId: 'versao-1', arquivadoEm: null },
      paciente: { statusCicloVida: 'ACTIVE',
        id: 'paciente-1', tenantId: 'tenant-1',
        contatoCriptografado: Buffer.from('cripto:{"email":"paciente@example.com","preferencias":{"email":true,"whatsapp":true,"canalPreferido":"qualquer","horarioPermitido":{"inicio":"00:00","fim":"23:59","timezone":"UTC"}}}')
      }
    });

    await servico.processarAvisoPlanoPublicado('tenant-1', {
      pacienteId: 'paciente-1', planoId: 'plano-1', versaoId: 'versao-1'
    });

    expect(repositorios.mensagem.save).toHaveBeenCalledWith(expect.objectContaining({
      canalId: 'canal-email', templateId: 'template-email',
      chaveIdempotencia: 'plano-publicado:paciente-1:versao-1:email',
      payload: { destino: 'paciente@example.com', evento: 'automacao.regra.template' }
    }));
  });

  it('não encaminha canal externo quando a versão saiu de vigência ou o plano foi arquivado', async () => {
    const { servico, repositorios } = criarServico({ plano: null });

    await servico.processarAvisoPlanoPublicado('tenant-1', {
      pacienteId: 'paciente-1', planoId: 'plano-1', versaoId: 'versao-1'
    });

    expect(repositorios.plano.findOne).toHaveBeenCalledWith({
      where: expect.objectContaining({
        id: 'plano-1', tenantId: 'tenant-1', pacienteId: 'paciente-1',
        versaoPublicadaAtualId: 'versao-1', arquivadoEm: expect.anything()
      })
    });
    expect(repositorios.template.save).not.toHaveBeenCalled();
    expect(repositorios.mensagem.save).not.toHaveBeenCalled();
  });

  it('registra lembrete cifrado no portal e enfileira um canal externo permitido', async () => {
    const { servico, repositorios } = criarServico({
      envio: { id: 'envio-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', status: 'enviado', visualizadoEm: null },
      paciente: { statusCicloVida: 'ACTIVE',
        id: 'paciente-1', tenantId: 'tenant-1', arquivadoEm: null,
        contatoCriptografado: Buffer.from('cripto:{"email":"paciente@example.com","preferencias":{"email":true,"whatsapp":true,"canalPreferido":"qualquer","horarioPermitido":{"inicio":"00:00","fim":"23:59","timezone":"UTC"}}}')
      },
      canais: [{ id: 'canal-email', tenantId: 'tenant-1', tipo: 'email', ativo: true }],
      templates: [{ id: 'template-email', tenantId: 'tenant-1', canal: 'email', codigoExterno: 'octaclin_inicial_material_nao_visualizado', aprovado: false }]
    });

    await servico.processarLembreteMaterialNaoVisualizado('tenant-1', {
      envioId: 'envio-1', chaveIdempotencia: 'material-nao-visualizado:envio-1:2026-10-01T00:00:00.000Z'
    });

    expect(repositorios.envio.findOne).toHaveBeenCalledWith({ where: {
      id: 'envio-1', tenantId: 'tenant-1', status: 'enviado', visualizadoEm: expect.anything()
    } });
    expect(repositorios.mensagem.save).toHaveBeenCalledWith(expect.objectContaining({
      tenantId: 'tenant-1', pacienteId: 'paciente-1', status: 'enviado',
      chaveIdempotencia: 'material-nao-visualizado:envio-1:2026-10-01T00:00:00.000Z:portal',
      payload: { evento: 'material_nao_visualizado_portal' }
    }));
    expect(repositorios.mensagem.save).toHaveBeenCalledWith(expect.objectContaining({
      canalId: 'canal-email', templateId: 'template-email',
      chaveIdempotencia: 'material-nao-visualizado:envio-1:2026-10-01T00:00:00.000Z:email'
    }));
  });

  it('nao cria lembrete se o material ja foi visualizado', async () => {
    const { servico, repositorios } = criarServico({
      envio: { id: 'envio-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', status: 'visualizado', visualizadoEm: new Date() }
    });

    await servico.processarLembreteMaterialNaoVisualizado('tenant-1', {
      envioId: 'envio-1', chaveIdempotencia: 'material-nao-visualizado:envio-1:2026-10-01T00:00:00.000Z'
    });

    expect(repositorios.mensagem.save).not.toHaveBeenCalled();
    expect(repositorios.template.save).not.toHaveBeenCalled();
  });

  it('nao atravessa tenant ao resolver um envio indicado pelo evento de outbox', async () => {
    const { servico, repositorios } = criarServico({
      envio: { id: 'envio-1', tenantId: 'tenant-2', pacienteId: 'paciente-2', status: 'enviado', visualizadoEm: null }
    });

    await servico.processarLembreteMaterialNaoVisualizado('tenant-1', {
      envioId: 'envio-1', chaveIdempotencia: 'material-nao-visualizado:envio-1:4'
    });

    expect(repositorios.envio.findOne).toHaveBeenCalledWith({ where: {
      id: 'envio-1', tenantId: 'tenant-1', status: 'enviado', visualizadoEm: expect.anything()
    } });
    expect(repositorios.mensagem.save).not.toHaveBeenCalled();
  });

  it('mantem o aviso no portal mesmo com opt-out de todos os canais externos', async () => {
    const { servico, repositorios, criptografia } = criarServico({
      envio: { id: 'envio-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', status: 'enviado', visualizadoEm: null },
      paciente: { statusCicloVida: 'ACTIVE',
        id: 'paciente-1', tenantId: 'tenant-1', arquivadoEm: null,
        contatoCriptografado: Buffer.from('cripto:{"email":"paciente@example.com","whatsapp":"5511999999999","preferencias":{"email":false,"whatsapp":false,"canalPreferido":"qualquer"}}')
      },
      canais: [
        { id: 'canal-email', tenantId: 'tenant-1', tipo: 'email', ativo: true },
        { id: 'canal-whatsapp', tenantId: 'tenant-1', tipo: 'whatsapp', ativo: true }
      ]
    });

    await servico.processarLembreteMaterialNaoVisualizado('tenant-1', {
      envioId: 'envio-1', chaveIdempotencia: 'material-nao-visualizado:envio-1:1'
    });

    expect(repositorios.mensagem.save).toHaveBeenCalledTimes(1);
    expect(criptografia.criptografar).toHaveBeenCalledWith(expect.stringContaining('Um material educativo'));
    expect(criptografia.criptografar.mock.calls[0][0]).not.toContain('material-1');
  });

  it('usa o WhatsApp somente quando preferido e com template aprovado', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-01T12:00:00.000Z'));
    try {
      const { servico, repositorios } = criarServico({
        envio: { id: 'envio-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', status: 'enviado', visualizadoEm: null },
        paciente: { statusCicloVida: 'ACTIVE',
          id: 'paciente-1', tenantId: 'tenant-1', arquivadoEm: null,
          contatoCriptografado: Buffer.from('cripto:{"whatsapp":"5511999999999","preferencias":{"email":true,"whatsapp":true,"canalPreferido":"whatsapp","horarioPermitido":{"inicio":"00:00","fim":"23:59","timezone":"UTC"}}}')
        },
        canais: [{ id: 'canal-whatsapp', tenantId: 'tenant-1', tipo: 'whatsapp', ativo: true }],
        templates: [{ id: 'template-whatsapp', tenantId: 'tenant-1', canal: 'whatsapp', codigoExterno: 'octaclin_material_nao_visualizado', aprovado: true }]
      });

      await servico.processarLembreteMaterialNaoVisualizado('tenant-1', {
        envioId: 'envio-1', chaveIdempotencia: 'material-nao-visualizado:envio-1:2'
      });

      expect(repositorios.mensagem.save).toHaveBeenCalledWith(expect.objectContaining({
        canalId: 'canal-whatsapp', templateId: 'template-whatsapp',
        chaveIdempotencia: 'material-nao-visualizado:envio-1:2:whatsapp'
      }));
    } finally {
      jest.useRealTimers();
    }
  });

  it('nao encaminha WhatsApp quando o template ainda nao foi aprovado', async () => {
    const { servico, repositorios } = criarServico({
      envio: { id: 'envio-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', status: 'enviado', visualizadoEm: null },
      paciente: { statusCicloVida: 'ACTIVE',
        id: 'paciente-1', tenantId: 'tenant-1', arquivadoEm: null,
        contatoCriptografado: Buffer.from('cripto:{"whatsapp":"5511999999999","preferencias":{"whatsapp":true,"canalPreferido":"whatsapp"}}')
      },
      canais: [{ id: 'canal-whatsapp', tenantId: 'tenant-1', tipo: 'whatsapp', ativo: true }],
      templates: [{ id: 'template-whatsapp', tenantId: 'tenant-1', canal: 'whatsapp', codigoExterno: 'octaclin_material_nao_visualizado', aprovado: false }]
    });

    await servico.processarLembreteMaterialNaoVisualizado('tenant-1', {
      envioId: 'envio-1', chaveIdempotencia: 'material-nao-visualizado:envio-1:3'
    });

    expect(repositorios.mensagem.save).toHaveBeenCalledTimes(1);
    expect(repositorios.mensagem.save).toHaveBeenCalledWith(expect.objectContaining({
      payload: { evento: 'material_nao_visualizado_portal' }
    }));
  });

  it('edita template do tenant sem trocar o canal e recusa id de outro tenant', async () => {
    const template = { id: 'template-1', tenantId: 'tenant-1', canal: 'email', nome: 'Antigo', conteudo: { corpo: 'Antigo' }, aprovado: false };
    const { servico, repositorios } = criarServico({ template });
    const dados = { canal: 'email' as const, nome: 'Novo', conteudo: { assunto: 'Novo', corpo: 'Olá' }, aprovado: true };

    await expect(servico.atualizarTemplate('tenant-1', 'template-1', dados)).resolves.toMatchObject({ nome: 'Novo', conteudo: dados.conteudo });
    expect(repositorios.template.findOne).toHaveBeenCalledWith({ where: { tenantId: 'tenant-1', id: 'template-1' } });
    expect(repositorios.template.save).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-1', canal: 'email', nome: 'Novo' }));

    const outro = criarServico({ template: null });
    await expect(outro.servico.atualizarTemplate('tenant-1', 'template-de-outro-tenant', dados)).rejects.toThrow(NotFoundException);
    expect(outro.repositorios.template.save).not.toHaveBeenCalled();
  });

  it('retira aprovação de template WhatsApp ao alterar conteúdo ou código externo', async () => {
    const { servico } = criarServico({ template: {
      id: 'template-1', tenantId: 'tenant-1', canal: 'whatsapp', codigoExterno: 'codigo_antigo',
      nome: 'Antigo', conteudo: { corpo: 'Antigo' }, aprovado: true
    } });
    const atualizado = await servico.atualizarTemplate('tenant-1', 'template-1', {
      canal: 'whatsapp', codigoExterno: 'codigo_novo', nome: 'Novo', conteudo: { corpo: 'Novo' }, aprovado: true
    });
    expect(atualizado.aprovado).toBe(false);
    await expect(servico.atualizarTemplate('tenant-1', 'template-1', {
      canal: 'email', nome: 'Troca', conteudo: { corpo: 'Troca' }
    })).rejects.toThrow(BadRequestException);
  });

  it('preserva codigo estavel de modelo inicial ao editar o texto', async () => {
    const { servico, repositorios } = criarServico({ template: {
      id: 'template-1', tenantId: 'tenant-1', canal: 'email',
      codigoExterno: 'octaclin_inicial_boas_vindas', nome: 'Original',
      conteudo: { corpo: 'Original' }, aprovado: false
    } });
    await expect(servico.atualizarTemplate('tenant-1', 'template-1', {
      canal: 'email', codigoExterno: 'codigo_alterado', nome: 'Editado', conteudo: { corpo: 'Editado' }
    })).rejects.toThrow(BadRequestException);
    expect(repositorios.template.save).not.toHaveBeenCalled();

    await expect(servico.atualizarTemplate('tenant-1', 'template-1', {
      canal: 'email', codigoExterno: 'octaclin_inicial_boas_vindas', nome: 'Editado',
      conteudo: { corpo: 'Editado' }
    })).resolves.toMatchObject({ nome: 'Editado' });
  });

  it('preserva o identificador do template WhatsApp de plano e remove aprovação ao editar conteúdo', async () => {
    const { servico, repositorios } = criarServico({ template: {
      id: 'template-plano-whatsapp', tenantId: 'tenant-1', canal: 'whatsapp',
      codigoExterno: 'octaclin_plano_publicado', nome: 'Plano publicado',
      conteudo: { idioma: 'pt_BR', components: [] }, aprovado: true
    } });

    await expect(servico.atualizarTemplate('tenant-1', 'template-plano-whatsapp', {
      canal: 'whatsapp', codigoExterno: 'nome_meta_diferente', nome: 'Plano', conteudo: { idioma: 'pt_BR', components: [] }
    })).rejects.toThrow(BadRequestException);
    expect(repositorios.template.save).not.toHaveBeenCalled();

    await expect(servico.atualizarTemplate('tenant-1', 'template-plano-whatsapp', {
      canal: 'whatsapp', codigoExterno: 'octaclin_plano_publicado', nome: 'Plano',
      conteudo: { idioma: 'pt_BR', components: [{ type: 'BODY' }] }, aprovado: true
    })).resolves.toMatchObject({ aprovado: false });
  });

  it('deve criar mensagem pendente e evento outbox na mesma transacao', async () => {
    const { servico, fila, repositorios } = criarServico({
      canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'email', ativo: true },
      template: { id: 'template-1', tenantId: 'tenant-1', canal: 'email', aprovado: true },
      paciente: { statusCicloVida: 'ACTIVE', id: 'paciente-1', tenantId: 'tenant-1' }
    });

    const mensagem = await servico.dispararMensagem('tenant-1', {
      pacienteId: 'paciente-1',
      canalId: 'canal-1',
      templateId: 'template-1',
      payload: { destino: 'paciente@example.com' }
    }, usuarioColaborador);

    expect(repositorios.mensagem.save).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-1',
        status: 'pendente',
        payload: { destino: 'paciente@example.com' }
      })
    );
    expect(repositorios.outbox.save).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-1',
        tipo: 'notificacao.enviar',
        status: 'pendente',
        payload: { mensagemId: mensagem.id }
      })
    );
    expect(fila.add).not.toHaveBeenCalled();
  });

  it('deve publicar evento de notificacao na fila com job idempotente', async () => {
    const { servico, fila } = criarServico({});
    process.env.REDIS_URL = 'rediss://default:senha@redis.example.com:6379';

    await servico.publicarEventoNotificacao('tenant-1', 'mensagem-1');

    expect(fila.add).toHaveBeenCalledWith(
      'enviar',
      { tenantId: 'tenant-1', mensagemId: 'mensagem-1' },
      expect.objectContaining({ jobId: 'mensagem-mensagem-1', attempts: 3 })
    );
  });

  describe('R4-691-32/33/34: publicar com o job retido ou removido', () => {
    const jobNoEstado = (estado: string, retry = jest.fn(async () => undefined)) => ({
      getState: jest.fn(async () => estado),
      retry
    });
    const comRedis = () => {
      const criado = criarServico({});
      process.env.REDIS_URL = 'rediss://default:senha@redis.example.com:6379';
      return criado;
    };

    for (const estado of ['failed', 'completed']) {
      it(`R4-691-33: publicação automática com job retido em ${estado} é idempotente (sem retry nem add)`, async () => {
        const { servico, fila } = comRedis();
        const job = jobNoEstado(estado);
        fila.getJob.mockResolvedValue(job);
        await servico.publicarEventoNotificacao('tenant-1', 'mensagem-1');
        expect(job.retry).not.toHaveBeenCalled();
        expect(fila.add).not.toHaveBeenCalled();
      });

      it(`reprocessamento explícito com job retido em ${estado}: volta para a fila com as tentativas zeradas`, async () => {
        const { servico, fila } = comRedis();
        const job = jobNoEstado(estado);
        fila.getJob.mockResolvedValue(job);
        await servico.retomarEventoNotificacao('tenant-1', 'mensagem-1');
        expect(fila.getJob).toHaveBeenCalledWith('mensagem-mensagem-1');
        expect(job.retry).toHaveBeenCalledWith(estado, { resetAttemptsMade: true, resetAttemptsStarted: true });
        expect(fila.add).not.toHaveBeenCalled();
      });
    }

    it('R4-691-49: reprocessamento explícito de um id existente grava a autorização explícita antes de retomar', async () => {
      const { servico, fila, repositorios } = comRedis();
      fila.getJob.mockResolvedValue(jobNoEstado('failed'));
      await servico.retomarEventoNotificacao('tenant-1', 'mensagem-1');
      const [criterio, valores] = (repositorios.mensagem.update as jest.Mock).mock.calls[0] as [Record<string, unknown>, Record<string, unknown>];
      expect(criterio).toEqual(expect.objectContaining({ id: 'mensagem-1', tenantId: 'tenant-1' }));
      expect((criterio.status as FindOperator<string[]>).value).toEqual(['pendente', 'falhou']);
      expect(valores).toEqual({ reenvioExplicito: true });
      expect((repositorios.mensagem.update as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(fila.getJob.mock.invocationCallOrder[0]);
    });

    it('R4-691-49: quem já está numa transação que alterou a mensagem marca nela, sem abrir outra (evita esperar o próprio lock)', async () => {
      const { servico, fila, repositorios, executorTenant } = comRedis();
      fila.getJob.mockResolvedValue(jobNoEstado('failed'));
      const update = jest.fn(async () => ({ affected: 1 }));
      const externo = { getRepository: jest.fn(() => ({ update })) };
      executorTenant.executar.mockClear();
      await servico.retomarEventoNotificacao('tenant-1', 'mensagem-1', externo as never);
      expect(executorTenant.executar).not.toHaveBeenCalled();
      expect(repositorios.mensagem.update).not.toHaveBeenCalled();
      expect(update).toHaveBeenCalledWith(expect.objectContaining({ id: 'mensagem-1', tenantId: 'tenant-1' }), { reenvioExplicito: true });
    });

    for (const [status, esperado] of [['cancelado', 'indisponivel'], ['enviado', 'indisponivel'], ['processando', 'em_envio']] as const) {
      it(`R4-691-49 (rodada 25): marca que não pega (mensagem ${status}) não retoma o job e devolve ${esperado}`, async () => {
        const { servico, fila, repositorios } = comRedis();
        fila.getJob.mockResolvedValue(jobNoEstado('completed'));
        (repositorios.mensagem.update as jest.Mock).mockResolvedValueOnce({ affected: 0 });
        (repositorios.mensagem.findOne as jest.Mock).mockResolvedValueOnce({ id: 'mensagem-1', tenantId: 'tenant-1', status });
        await expect(servico.retomarEventoNotificacao('tenant-1', 'mensagem-1')).resolves.toBe(esperado);
        expect(fila.getJob).not.toHaveBeenCalled();
        expect(fila.add).not.toHaveBeenCalled();
      });
    }

    it('R4-691-49 (rodada 25): marca aplicada retoma e devolve retomada', async () => {
      const { servico, fila } = comRedis();
      fila.getJob.mockResolvedValue(jobNoEstado('failed'));
      await expect(servico.retomarEventoNotificacao('tenant-1', 'mensagem-1')).resolves.toBe('retomada');
    });

    it('R4-691-49 (controle): publicação automática não marca reenvio explícito', async () => {
      const { servico, fila, repositorios } = comRedis();
      fila.getJob.mockResolvedValue(jobNoEstado('failed'));
      await servico.publicarEventoNotificacao('tenant-1', 'mensagem-1');
      expect(repositorios.mensagem.update).not.toHaveBeenCalled();
    });

    it('job ainda ativo, atrasado ou aguardando: não duplica nem reinicia, com ou sem reprocessamento', async () => {
      for (const estado of ['active', 'delayed', 'waiting', 'prioritized', 'waiting-children']) {
        for (const metodo of ['publicarEventoNotificacao', 'retomarEventoNotificacao'] as const) {
          const { servico, fila } = comRedis();
          const job = jobNoEstado(estado);
          fila.getJob.mockResolvedValue(job);
          await servico[metodo]('tenant-1', 'mensagem-1');
          expect(job.retry).not.toHaveBeenCalled();
          expect(fila.add).not.toHaveBeenCalled();
        }
      }
    });

    it('R4-691-34: job removido entre getJob e getState (unknown) é tratado como ausente e recebe add', async () => {
      for (const metodo of ['publicarEventoNotificacao', 'retomarEventoNotificacao'] as const) {
        const { servico, fila } = comRedis();
        const job = jobNoEstado('unknown');
        fila.getJob.mockResolvedValueOnce(job);
        await servico[metodo]('tenant-1', 'mensagem-1');
        expect(job.retry).not.toHaveBeenCalled();
        expect(fila.add).toHaveBeenCalledWith(
          'enviar',
          { tenantId: 'tenant-1', mensagemId: 'mensagem-1' },
          expect.objectContaining({ jobId: 'mensagem-mensagem-1', attempts: 3 })
        );
      }
    });

    it('R4-691-34: retenção remove o job entre getState e retry: volta ao add pelo mesmo id', async () => {
      const { servico, fila } = comRedis();
      const job = jobNoEstado('failed', jest.fn(async () => { throw new Error('Missing key for job mensagem-mensagem-1'); }));
      job.getState.mockResolvedValueOnce('failed').mockResolvedValue('unknown');
      fila.getJob.mockResolvedValueOnce(job);
      await servico.retomarEventoNotificacao('tenant-1', 'mensagem-1');
      expect(fila.add).toHaveBeenCalledWith(
        'enviar',
        { tenantId: 'tenant-1', mensagemId: 'mensagem-1' },
        expect.objectContaining({ jobId: 'mensagem-mensagem-1' })
      );
    });

    it('retomada concorrente: só aceita quando um estado conhecido prova que o job voltou à fila', async () => {
      const { servico, fila } = comRedis();
      const job = jobNoEstado('failed', jest.fn(async () => { throw new Error('Job is not in the failed state'); }));
      job.getState.mockResolvedValueOnce('failed').mockResolvedValue('waiting');
      fila.getJob.mockResolvedValue(job);
      await expect(servico.retomarEventoNotificacao('tenant-1', 'mensagem-1')).resolves.toBe('retomada');
      expect(fila.add).not.toHaveBeenCalled();
    });

    it('retomada que falha com o job ainda em failed propaga o erro', async () => {
      const { servico, fila } = comRedis();
      const job = jobNoEstado('failed', jest.fn(async () => { throw new Error('redis indisponivel'); }));
      fila.getJob.mockResolvedValue(job);
      await expect(servico.retomarEventoNotificacao('tenant-1', 'mensagem-1')).rejects.toThrow('redis indisponivel');
      expect(fila.add).not.toHaveBeenCalled();
    });

    describe('R4-703-05: recuperar o pendente não autoriza reenvio', () => {
      for (const estado of ['failed', 'completed']) {
        it(`pendente com job retido em ${estado} volta à fila pelo mesmo id, sem marcar reenvio explícito`, async () => {
          const { servico, fila, repositorios } = comRedis();
          const job = jobNoEstado(estado);
          fila.getJob.mockResolvedValue(job);
          (repositorios.mensagem.findOne as jest.Mock).mockResolvedValueOnce({ id: 'mensagem-1', tenantId: 'tenant-1', status: 'pendente' });
          await expect(servico.recuperarEventoNotificacao('tenant-1', 'mensagem-1')).resolves.toBe('retomada');
          expect(job.retry).toHaveBeenCalledWith(estado, { resetAttemptsMade: true, resetAttemptsStarted: true });
          // O worker continua tratando o envio como automático (deduplicação lógica do aviso).
          expect(repositorios.mensagem.update).not.toHaveBeenCalled();
          expect(repositorios.mensagem.save).not.toHaveBeenCalled();
        });
      }

      it('lê o estado com a linha travada (o worker não reivindica no meio) e só no tenant', async () => {
        const { servico, fila, repositorios } = comRedis();
        fila.getJob.mockResolvedValue(jobNoEstado('failed'));
        (repositorios.mensagem.findOne as jest.Mock).mockResolvedValueOnce({ id: 'mensagem-1', tenantId: 'tenant-1', status: 'pendente' });
        await servico.recuperarEventoNotificacao('tenant-1', 'mensagem-1');
        expect(repositorios.mensagem.findOne).toHaveBeenCalledWith(expect.objectContaining({
          where: { id: 'mensagem-1', tenantId: 'tenant-1' },
          lock: { mode: 'pessimistic_write' }
        }));
      });

      for (const [status, esperado] of [['falhou', 'indisponivel'], ['enviado', 'indisponivel'], ['cancelado', 'indisponivel'], ['processando', 'em_envio']] as const) {
        it(`mensagem ${status}: não mexe na fila e devolve ${esperado}`, async () => {
          const { servico, fila, repositorios } = comRedis();
          const job = jobNoEstado('completed');
          fila.getJob.mockResolvedValue(job);
          (repositorios.mensagem.findOne as jest.Mock).mockResolvedValueOnce({ id: 'mensagem-1', tenantId: 'tenant-1', status });
          await expect(servico.recuperarEventoNotificacao('tenant-1', 'mensagem-1')).resolves.toBe(esperado);
          expect(fila.getJob).not.toHaveBeenCalled();
          expect(job.retry).not.toHaveBeenCalled();
          expect(repositorios.mensagem.update).not.toHaveBeenCalled();
        });
      }

      it('R4-703-08: Redis que não responde não segura a linha travada: a transação termina em erro fixo no prazo', async () => {
        jest.useFakeTimers();
        try {
          const { servico, fila, repositorios } = comRedis();
          fila.getJob.mockImplementation(() => new Promise(() => undefined));
          (repositorios.mensagem.findOne as jest.Mock).mockResolvedValueOnce({ id: 'mensagem-1', tenantId: 'tenant-1', status: 'pendente' });
          const resultado = servico.recuperarEventoNotificacao('tenant-1', 'mensagem-1');
          const conferido = expect(resultado).rejects.toThrow('Fila indisponível; reprocesse para tentar de novo.');
          await jest.advanceTimersByTimeAsync(PRAZO_RECUPERACAO_FILA_MS);
          await conferido;
        } finally {
          jest.useRealTimers();
        }
      });

      it('R4-703-10: leitura do Redis que volta depois do prazo não emite retry nem add', async () => {
        jest.useFakeTimers();
        try {
          const { servico, fila, repositorios } = comRedis();
          let liberarEstado: (estado: string) => void = () => undefined;
          const job = { getState: jest.fn(() => new Promise<string>((resolver) => { liberarEstado = resolver; })), retry: jest.fn(async () => undefined) };
          fila.getJob.mockResolvedValue(job);
          (repositorios.mensagem.findOne as jest.Mock).mockResolvedValueOnce({ id: 'mensagem-1', tenantId: 'tenant-1', status: 'pendente' });
          const resultado = servico.recuperarEventoNotificacao('tenant-1', 'mensagem-1');
          const conferido = expect(resultado).rejects.toThrow('Fila indisponível; reprocesse para tentar de novo.');
          await jest.advanceTimersByTimeAsync(PRAZO_RECUPERACAO_FILA_MS);
          await conferido;
          // Depois do rollback o worker grava `falhou`; só então o Redis responde.
          liberarEstado('failed');
          await jest.advanceTimersByTimeAsync(1);
          expect(job.retry).not.toHaveBeenCalled();
          expect(fila.add).not.toHaveBeenCalled();
        } finally {
          jest.useRealTimers();
        }
      });

      it('R4-703-10: getJob que volta depois do prazo com job ausente não faz add', async () => {
        jest.useFakeTimers();
        try {
          const { servico, fila, repositorios } = comRedis();
          let liberarJob: (job: unknown) => void = () => undefined;
          fila.getJob.mockImplementation(() => new Promise((resolver) => { liberarJob = resolver; }));
          (repositorios.mensagem.findOne as jest.Mock).mockResolvedValueOnce({ id: 'mensagem-1', tenantId: 'tenant-1', status: 'pendente' });
          const conferido = expect(servico.recuperarEventoNotificacao('tenant-1', 'mensagem-1')).rejects.toThrow('Fila indisponível');
          await jest.advanceTimersByTimeAsync(PRAZO_RECUPERACAO_FILA_MS);
          await conferido;
          liberarJob(undefined);
          await jest.advanceTimersByTimeAsync(1);
          expect(fila.add).not.toHaveBeenCalled();
        } finally {
          jest.useRealTimers();
        }
      });

      it('R4-703-08: dentro do prazo a recuperação segue normal e não deixa timer pendente', async () => {
        jest.useFakeTimers();
        try {
          const { servico, fila, repositorios } = comRedis();
          fila.getJob.mockResolvedValue(jobNoEstado('failed'));
          (repositorios.mensagem.findOne as jest.Mock).mockResolvedValueOnce({ id: 'mensagem-1', tenantId: 'tenant-1', status: 'pendente' });
          await expect(servico.recuperarEventoNotificacao('tenant-1', 'mensagem-1')).resolves.toBe('retomada');
          expect(jest.getTimerCount()).toBe(0);
        } finally {
          jest.useRealTimers();
        }
      });
    });

    it('corrida que não se resolve em poucas voltas termina em erro, sem sucesso falso', async () => {
      const { servico, fila } = comRedis();
      const job = jobNoEstado('unknown');
      fila.getJob.mockResolvedValue(job);
      await expect(servico.publicarEventoNotificacao('tenant-1', 'mensagem-1')).rejects.toThrow();
    });
  });

  it('deve ignorar publicacao na fila quando Redis nao estiver configurado', async () => {
    const { servico, fila } = criarServico({});

    await servico.publicarEventoNotificacao('tenant-1', 'mensagem-1');

    expect(fila.add).not.toHaveBeenCalled();
  });

  it('deve enfileirar mensagem de automacao com outbox, lock e chave idempotente', async () => {
    const contato = JSON.stringify({
      email: 'paciente@example.com',
      preferencias: {
        email: true,
        whatsapp: true,
        canalPreferido: 'qualquer',
        horarioPermitido: { inicio: '08:00', fim: '20:00', timezone: 'America/Sao_Paulo' }
      }
    });
    const { servico, repositorios, gerenciador } = criarServico({
      canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'email', ativo: true },
      template: { id: 'template-1', tenantId: 'tenant-1', canal: 'email', aprovado: false },
      paciente: { statusCicloVida: 'ACTIVE',
        id: 'paciente-1',
        tenantId: 'tenant-1',
        contatoCriptografado: Buffer.from(`cripto:${contato}`)
      }
    });

    await expect(
      servico.enfileirarMensagemAutomacao(
        'tenant-1',
        {
          pacienteId: 'paciente-1',
          canalId: 'canal-1',
          templateId: 'template-1',
          intervaloMinimoHoras: 24,
          chaveIdempotencia: 'automacao:execucao-1:acao:0'
        },
        new Date('2026-09-19T13:00:00.000Z')
      )
    ).resolves.toEqual({ status: 'enfileirada', mensagemId: 'mensagem-1' });

    expect(gerenciador.query).toHaveBeenCalledWith(
      'select pg_advisory_xact_lock(hashtextextended($1, 0))',
      ['automacao-comunicacao:tenant-1:paciente-1:canal-1']
    );
    expect(repositorios.mensagem.save).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-1',
        pacienteId: 'paciente-1',
        canalId: 'canal-1',
        templateId: 'template-1',
        status: 'pendente',
        categoria: 'administrativo',
        chaveIdempotencia: 'automacao:execucao-1:acao:0',
        payload: { destino: 'paciente@example.com', evento: 'automacao.regra.template' }
      })
    );
    expect(repositorios.outbox.save).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-1',
        tipo: 'notificacao.enviar',
        status: 'pendente',
        payload: { mensagemId: 'mensagem-1' }
      })
    );
  });

  it('deve devolver a mensagem existente antes de reavaliar politicas no retry idempotente', async () => {
    const { servico, repositorios } = criarServico({ mensagem: { id: 'mensagem-existente' } });

    await expect(
      servico.enfileirarMensagemAutomacao('tenant-1', {
        pacienteId: 'paciente-1',
        canalId: 'canal-1',
        templateId: 'template-1',
        intervaloMinimoHoras: 24,
        chaveIdempotencia: 'automacao:execucao-1:acao:0'
      })
    ).resolves.toEqual({ status: 'enfileirada', mensagemId: 'mensagem-existente' });

    expect(repositorios.paciente.findOne).not.toHaveBeenCalled();
    expect(repositorios.outbox.save).not.toHaveBeenCalled();
  });

  it.each([
    {
      nome: 'opt-out',
      contato: {
        email: 'paciente@example.com',
        preferencias: { email: false, whatsapp: true, canalPreferido: 'qualquer' }
      },
      agora: '2026-09-19T13:00:00.000Z',
      motivo: 'opt_out'
    },
    {
      nome: 'fora da janela',
      contato: {
        email: 'paciente@example.com',
        preferencias: {
          email: true,
          whatsapp: true,
          canalPreferido: 'qualquer',
          horarioPermitido: { inicio: '08:00', fim: '20:00', timezone: 'America/Sao_Paulo' }
        }
      },
      agora: '2026-09-19T02:00:00.000Z',
      motivo: 'fora_horario_permitido'
    }
  ])('deve ignorar automacao por $nome sem criar mensagem', async ({ contato, agora, motivo }) => {
    const { servico, repositorios } = criarServico({
      canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'email', ativo: true },
      template: { id: 'template-1', tenantId: 'tenant-1', canal: 'email', aprovado: true },
      paciente: { statusCicloVida: 'ACTIVE',
        id: 'paciente-1',
        tenantId: 'tenant-1',
        contatoCriptografado: Buffer.from(`cripto:${JSON.stringify(contato)}`)
      }
    });

    await expect(
      servico.enfileirarMensagemAutomacao(
        'tenant-1',
        {
          pacienteId: 'paciente-1',
          canalId: 'canal-1',
          templateId: 'template-1',
          intervaloMinimoHoras: 24,
          chaveIdempotencia: 'automacao:execucao-1:acao:0'
        },
        new Date(agora)
      )
    ).resolves.toEqual({ status: 'ignorada', motivo });

    expect(repositorios.mensagem.save).not.toHaveBeenCalled();
    expect(repositorios.outbox.save).not.toHaveBeenCalled();
  });

  it('deve aplicar limite de frequencia somente depois das preferencias e antes do outbox', async () => {
    const contato = JSON.stringify({
      whatsapp: '5511999999999',
      preferencias: {
        email: true,
        whatsapp: true,
        canalPreferido: 'whatsapp',
        horarioPermitido: { inicio: '08:00', fim: '20:00', timezone: 'America/Sao_Paulo' }
      }
    });
    const { servico, repositorios } = criarServico({
      canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'whatsapp', ativo: true },
      template: { id: 'template-1', tenantId: 'tenant-1', canal: 'whatsapp', aprovado: true },
      paciente: { statusCicloVida: 'ACTIVE',
        id: 'paciente-1',
        tenantId: 'tenant-1',
        contatoCriptografado: Buffer.from(`cripto:${contato}`)
      },
      mensagemRecente: { id: 'mensagem-recente' }
    });

    await expect(
      servico.enfileirarMensagemAutomacao(
        'tenant-1',
        {
          pacienteId: 'paciente-1',
          canalId: 'canal-1',
          templateId: 'template-1',
          intervaloMinimoHoras: 24,
          chaveIdempotencia: 'automacao:execucao-1:acao:0'
        },
        new Date('2026-09-19T13:00:00.000Z')
      )
    ).resolves.toEqual({ status: 'ignorada', motivo: 'limite_frequencia' });

    expect(repositorios.mensagem.findOne).toHaveBeenCalledWith({
      select: { id: true },
      where: expect.objectContaining({
        tenantId: 'tenant-1',
        pacienteId: 'paciente-1',
        canalId: 'canal-1'
      })
    });
    expect(repositorios.outbox.save).not.toHaveBeenCalled();
  });

  it('deve recusar recurso removido ou template WhatsApp nao aprovado sem retry externo', async () => {
    const { servico, repositorios } = criarServico({
      canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'whatsapp', ativo: true },
      template: { id: 'template-1', tenantId: 'tenant-1', canal: 'whatsapp', aprovado: false },
      paciente: { statusCicloVida: 'ACTIVE', id: 'paciente-1', tenantId: 'tenant-1' }
    });

    await expect(
      servico.enfileirarMensagemAutomacao('tenant-1', {
        pacienteId: 'paciente-1',
        canalId: 'canal-1',
        templateId: 'template-1',
        intervaloMinimoHoras: 24,
        chaveIdempotencia: 'automacao:execucao-1:acao:0'
      })
    ).resolves.toEqual({ status: 'indisponivel', motivo: 'template_indisponivel' });

    expect(repositorios.mensagem.save).not.toHaveBeenCalled();
    expect(repositorios.outbox.save).not.toHaveBeenCalled();
  });

  it('deve listar mensagens somente no contexto do tenant', async () => {
    const { servico, repositorios } = criarServico({});

    await servico.listarMensagens('tenant-1', usuarioColaborador);

    expect(repositorios.mensagem.find).toHaveBeenCalledWith({
      where: { tenantId: 'tenant-1' },
      order: { criadoEm: 'DESC' },
      take: 200
    });
  });

  it('deve listar mensagens apenas dos proprios pacientes quando o usuario for Professional', async () => {
    const { servico, repositorios } = criarServico({
      profissional: { id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' },
      pacientes: [{ id: 'paciente-1', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-1' }]
    });

    await servico.listarMensagens('tenant-1', usuarioProfissional);

    const { consulta } = repositorios.mensagem;
    expect(consulta.where).toHaveBeenCalledWith('mensagem.tenantId = :tenantId', { tenantId: 'tenant-1' });
    expect(consulta.innerJoin).toHaveBeenCalledWith(ProfissionalOrm, 'profissional',
      expect.stringContaining('profissional.id = paciente.profissionalResponsavelId'), { usuarioId: usuarioProfissional.usuarioId });
    expect(consulta.orderBy).toHaveBeenCalledWith('mensagem.criadoEm', 'DESC');
    expect(consulta.limit).toHaveBeenCalledWith(200);
    expect(consulta.getMany).toHaveBeenCalledTimes(1);
  });

  it('deve retornar lista vazia quando Professional nao possui pacientes proprios', async () => {
    const { servico, repositorios } = criarServico({
      profissional: { id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' },
      pacientes: []
    });

    const mensagens = await servico.listarMensagens('tenant-1', usuarioProfissional);

    expect(mensagens).toEqual([]);
    expect(repositorios.mensagem.find).not.toHaveBeenCalled();
  });

  it('deve negar disparo para paciente de outro profissional do mesmo tenant', async () => {
    const { servico, repositorios } = criarServico({
      profissional: { id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' },
      canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'email', ativo: true },
      template: { id: 'template-1', tenantId: 'tenant-1', canal: 'email', aprovado: true },
      paciente: { statusCicloVida: 'ACTIVE', id: 'paciente-2', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-2' }
    });

    await expect(
      servico.dispararMensagem('tenant-1', {
        pacienteId: 'paciente-2',
        canalId: 'canal-1',
        templateId: 'template-1',
        payload: { destino: 'paciente@example.com' }
      }, usuarioProfissional)
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(repositorios.mensagem.save).not.toHaveBeenCalled();
    expect(repositorios.outbox.save).not.toHaveBeenCalled();
  });

  it('deve permitir disparo para paciente da carteira do Professional', async () => {
    const { servico, repositorios } = criarServico({
      profissional: { id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' },
      canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'email', ativo: true },
      template: { id: 'template-1', tenantId: 'tenant-1', canal: 'email', aprovado: true },
      paciente: { statusCicloVida: 'ACTIVE', id: 'paciente-1', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-1' }
    });

    await expect(
      servico.dispararMensagem('tenant-1', {
        pacienteId: 'paciente-1',
        canalId: 'canal-1',
        templateId: 'template-1',
        payload: { destino: 'paciente@example.com' }
      }, usuarioProfissional)
    ).resolves.toEqual(expect.objectContaining({ pacienteId: 'paciente-1', status: 'pendente' }));

    expect(repositorios.paciente.findOne).toHaveBeenCalledWith({
      where: {
        id: 'paciente-1',
        tenantId: 'tenant-1',
        statusCicloVida: Not('DELETED'),
        profissionalResponsavelId: 'profissional-1'
      },
      lock: { mode: 'pessimistic_read' }
    });
  });

  describe('opt-out no disparo manual', () => {
    function pacienteComPreferencia(preferencias: Record<string, unknown>) {
      return {
        id: 'paciente-1',
        tenantId: 'tenant-1',
        statusCicloVida: 'ACTIVE',
        contatoCriptografado: Buffer.from(`cripto:${JSON.stringify({ preferencias })}`)
      };
    }

    it('deve recusar disparo manual quando o paciente optou por nao receber no canal', async () => {
      const { servico, repositorios } = criarServico({
        canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'whatsapp', ativo: true },
        template: { id: 'template-1', tenantId: 'tenant-1', canal: 'whatsapp', aprovado: true },
        paciente: pacienteComPreferencia({ whatsapp: false })
      });

      await expect(
        servico.dispararMensagem('tenant-1', {
          pacienteId: 'paciente-1',
          canalId: 'canal-1',
          templateId: 'template-1',
          payload: { destino: '5511999999999' }
        }, usuarioColaborador)
      ).rejects.toBeInstanceOf(ConflictException);

      expect(repositorios.mensagem.save).not.toHaveBeenCalled();
      expect(repositorios.outbox.save).not.toHaveBeenCalled();
    });

    it('deve permitir o disparo quando o chamador confirma explicitamente com ignorarOptOut', async () => {
      const { servico, repositorios } = criarServico({
        canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'whatsapp', ativo: true },
        template: { id: 'template-1', tenantId: 'tenant-1', canal: 'whatsapp', aprovado: true },
        paciente: pacienteComPreferencia({ whatsapp: false })
      });

      await expect(
        servico.dispararMensagem('tenant-1', {
          pacienteId: 'paciente-1',
          canalId: 'canal-1',
          templateId: 'template-1',
          payload: { destino: '5511999999999' },
          ignorarOptOut: true
        }, usuarioColaborador)
      ).resolves.toEqual(expect.objectContaining({ status: 'pendente' }));

      expect(repositorios.mensagem.save).toHaveBeenCalled();
    });

    it('deve permitir o disparo quando o paciente autorizou o canal', async () => {
      const { servico, repositorios } = criarServico({
        canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'whatsapp', ativo: true },
        template: { id: 'template-1', tenantId: 'tenant-1', canal: 'whatsapp', aprovado: true },
        paciente: pacienteComPreferencia({ whatsapp: true })
      });

      await expect(
        servico.dispararMensagem('tenant-1', {
          pacienteId: 'paciente-1',
          canalId: 'canal-1',
          templateId: 'template-1',
          payload: { destino: '5511999999999' }
        }, usuarioColaborador)
      ).resolves.toEqual(expect.objectContaining({ status: 'pendente' }));

      expect(repositorios.mensagem.save).toHaveBeenCalled();
    });

    it('nao deve checar opt-out em disparo de sistema (automacoes ja tem sua propria checagem)', async () => {
      const { servico, repositorios } = criarServico({
        canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'whatsapp', ativo: true },
        template: { id: 'template-1', tenantId: 'tenant-1', canal: 'whatsapp', aprovado: true },
        paciente: pacienteComPreferencia({ whatsapp: false })
      });

      await expect(
        servico.dispararMensagemSistema('tenant-1', {
          pacienteId: 'paciente-1',
          canalId: 'canal-1',
          templateId: 'template-1',
          payload: { destino: '5511999999999' }
        })
      ).resolves.toEqual(expect.objectContaining({ status: 'pendente' }));

      expect(repositorios.mensagem.save).toHaveBeenCalled();
    });
  });

  describe('idempotencia do disparo', () => {
    it('deve gravar a chave de idempotencia na mensagem criada', async () => {
      const { servico, repositorios } = criarServico({
        canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'email', ativo: true },
        template: { id: 'template-1', tenantId: 'tenant-1', canal: 'email', aprovado: true },
        paciente: { statusCicloVida: 'ACTIVE', id: 'paciente-1', tenantId: 'tenant-1' }
      });

      await servico.dispararMensagem('tenant-1', {
        pacienteId: 'paciente-1',
        canalId: 'canal-1',
        templateId: 'template-1',
        payload: { destino: 'paciente@example.com' },
        chaveIdempotencia: 'lembrete-consulta-42'
      }, usuarioColaborador);

      expect(repositorios.mensagem.save).toHaveBeenCalledWith(
        expect.objectContaining({ chaveIdempotencia: 'lembrete-consulta-42' })
      );
    });

    it('deve retornar a mensagem existente sem criar nova quando a chave ja foi usada', async () => {
      const mensagemExistente = {
        id: 'mensagem-existente-1',
        tenantId: 'tenant-1',
        pacienteId: 'paciente-1',
        status: 'pendente',
        chaveIdempotencia: 'lembrete-consulta-42'
      };
      const { servico, repositorios } = criarServico({
        canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'email', ativo: true },
        template: { id: 'template-1', tenantId: 'tenant-1', canal: 'email', aprovado: true },
        paciente: { statusCicloVida: 'ACTIVE', id: 'paciente-1', tenantId: 'tenant-1' },
        mensagem: mensagemExistente
      });

      const resultado = await servico.dispararMensagem('tenant-1', {
        pacienteId: 'paciente-1',
        canalId: 'canal-1',
        templateId: 'template-1',
        payload: { destino: 'paciente@example.com' },
        chaveIdempotencia: 'lembrete-consulta-42'
      }, usuarioColaborador);

      expect(resultado).toBe(mensagemExistente);
      expect(repositorios.mensagem.save).not.toHaveBeenCalled();
      expect(repositorios.outbox.save).not.toHaveBeenCalled();
    });

    it('deve criar mensagens distintas para chamadas sem chave de idempotencia', async () => {
      const { servico, repositorios } = criarServico({
        canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'email', ativo: true },
        template: { id: 'template-1', tenantId: 'tenant-1', canal: 'email', aprovado: true },
        paciente: { statusCicloVida: 'ACTIVE', id: 'paciente-1', tenantId: 'tenant-1' }
      });

      await servico.dispararMensagem('tenant-1', {
        pacienteId: 'paciente-1',
        canalId: 'canal-1',
        templateId: 'template-1',
        payload: { destino: 'paciente@example.com' }
      }, usuarioColaborador);
      await servico.dispararMensagem('tenant-1', {
        pacienteId: 'paciente-1',
        canalId: 'canal-1',
        templateId: 'template-1',
        payload: { destino: 'paciente@example.com' }
      }, usuarioColaborador);

      expect(repositorios.mensagem.save).toHaveBeenCalledTimes(2);
      expect(repositorios.outbox.save).toHaveBeenCalledTimes(2);
    });

    /**
     * Simula a corrida real: duas requisicoes concorrentes passam pela
     * checagem previa (nenhuma encontra a mensagem ainda) e so o banco, via o
     * indice unico parcial, rejeita a segunda gravacao. O servico deve
     * absorver o erro 23505 e devolver a mensagem que venceu a corrida, em
     * vez de propagar um 500 para o chamador.
     */
    it('deve absorver conflito de indice unico sob concorrencia e devolver a mensagem vencedora', async () => {
      const mensagemVencedora = {
        id: 'mensagem-vencedora-1',
        tenantId: 'tenant-1',
        pacienteId: 'paciente-1',
        status: 'pendente',
        chaveIdempotencia: 'lembrete-consulta-42'
      };
      const { servico, repositorios } = criarServico({
        canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'email', ativo: true },
        template: { id: 'template-1', tenantId: 'tenant-1', canal: 'email', aprovado: true },
        paciente: { statusCicloVida: 'ACTIVE', id: 'paciente-1', tenantId: 'tenant-1' }
      });
      const erroPostgres = Object.assign(new Error('duplicate key'), {
        code: '23505',
        constraint: 'uq_mensagens_notificacao_tenant_chave_idempotencia'
      });
      repositorios.mensagem.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(mensagemVencedora);
      repositorios.mensagem.consulta.lerEntidade.mockResolvedValueOnce(mensagemVencedora);
      repositorios.mensagem.save.mockImplementationOnce(async () => {
        throw new QueryFailedError('insert into mensagens_notificacao', [], erroPostgres);
      });

      const resultado = await servico.dispararMensagem('tenant-1', {
        pacienteId: 'paciente-1',
        canalId: 'canal-1',
        templateId: 'template-1',
        payload: { destino: 'paciente@example.com' },
        chaveIdempotencia: 'lembrete-consulta-42'
      }, usuarioColaborador);

      expect(resultado).toBe(mensagemVencedora);
      expect(repositorios.outbox.save).not.toHaveBeenCalled();
    });

    it('CV-04 fatia 4a: na transacao de quem chama, o conflito volta a quem chama sem nenhuma leitura pela chave', async () => {
      const { servico, repositorios, gerenciador } = criarServico({
        canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'email', ativo: true },
        template: { id: 'template-1', tenantId: 'tenant-1', canal: 'email', aprovado: true },
        paciente: { statusCicloVida: 'ACTIVE', id: 'paciente-1', tenantId: 'tenant-1' }
      });
      const conflito = new QueryFailedError('insert into mensagens_notificacao', [], Object.assign(new Error('duplicate key'), {
        code: '23505', constraint: 'uq_mensagens_notificacao_tenant_chave_idempotencia'
      }));
      repositorios.mensagem.findOne.mockResolvedValue(null);
      repositorios.mensagem.save.mockRejectedValueOnce(conflito);
      await expect(servico.dispararAvisoAgenda('tenant-1', {
        pacienteId: 'paciente-1', canalId: 'canal-1', templateId: 'template-1', payload: { destino: 'paciente@example.com' }, chaveIdempotencia: 'aviso-1'
      }, { transacao: gerenciador as never })).rejects.toBe(conflito);
      expect(repositorios.mensagem.findOne).not.toHaveBeenCalled();
    });

    it('deve propagar outros erros de gravacao sem tratar como conflito de idempotencia', async () => {
      const { servico, repositorios } = criarServico({
        canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'email', ativo: true },
        template: { id: 'template-1', tenantId: 'tenant-1', canal: 'email', aprovado: true },
        paciente: { statusCicloVida: 'ACTIVE', id: 'paciente-1', tenantId: 'tenant-1' }
      });
      repositorios.mensagem.save.mockImplementationOnce(async () => {
        throw new Error('falha de conexao com o banco');
      });

      await expect(
        servico.dispararMensagem('tenant-1', {
          pacienteId: 'paciente-1',
          canalId: 'canal-1',
          templateId: 'template-1',
          payload: { destino: 'paciente@example.com' },
          chaveIdempotencia: 'lembrete-consulta-42'
        }, usuarioColaborador)
      ).rejects.toThrow('falha de conexao com o banco');
    });
  });

  it('deve associar mensagens WhatsApp de um contato a um paciente', async () => {
    const mensagemRecebida = {
      id: 'mensagem-1',
      tenantId: 'tenant-1',
      payload: { origem: 'whatsapp', remetente: '+55 11 99236-2080', texto: 'Ola' }
    };
    const mensagemEnviada = {
      id: 'mensagem-2',
      tenantId: 'tenant-1',
      canalId: 'canal-whatsapp',
      payload: { destino: '5511992362080', observacao: 'Resposta' }
    };
    const { servico, repositorios } = criarServico({
      paciente: { statusCicloVida: 'ACTIVE', id: 'paciente-1', tenantId: 'tenant-1', nomeCriptografado: Buffer.from('cripto:Ana') },
      mensagens: [mensagemRecebida, mensagemEnviada, { id: 'mensagem-3', tenantId: 'tenant-1', payload: { remetente: '5511888888888' } }]
    });

    const resultado = await servico.associarContatoWhatsapp('tenant-1', {
      contato: '5511992362080',
      pacienteId: 'paciente-1',
      atualizarContatoPaciente: true
    }, usuarioColaborador);

    expect(resultado).toEqual({
      pacienteId: 'paciente-1',
      contato: '5511992362080',
      mensagensAtualizadas: 2,
      contatoPacienteAtualizado: true
    });
    expect(repositorios.mensagem.atualizacao.where.mock.calls).toEqual([
      [{ id: 'mensagem-1', tenantId: 'tenant-1', pacienteId: IsNull() }],
      [{ id: 'mensagem-2', tenantId: 'tenant-1', pacienteId: IsNull() }]
    ]);
    expect(repositorios.paciente.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'paciente-1', contatoCriptografado: Buffer.from('cripto:5511992362080') })
    );
  });

  it('nao associa mensagem usando recipientId herdado do prototipo', async () => {
    const ultimoStatusMeta = Object.create({ recipientId: '5511992362080' }) as Record<string, unknown>;
    const { servico, repositorios } = criarServico({
      paciente: { statusCicloVida: 'ACTIVE', id: 'paciente-1', tenantId: 'tenant-1', nomeCriptografado: Buffer.from('cripto:Ana') },
      mensagens: [{
        id: 'mensagem-herdada',
        tenantId: 'tenant-1',
        payload: { origem: 'whatsapp', ultimoStatusMeta }
      }]
    });

    const resultado = await servico.associarContatoWhatsapp('tenant-1', {
      contato: '5511992362080',
      pacienteId: 'paciente-1'
    }, usuarioColaborador);

    expect(resultado.mensagensAtualizadas).toBe(0);
    expect(repositorios.mensagem.atualizacao.execute).not.toHaveBeenCalled();
  });

  it('deve negar associacao WhatsApp a paciente de outro profissional do mesmo tenant', async () => {
    const { servico, repositorios } = criarServico({
      profissional: { id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' },
      paciente: { statusCicloVida: 'ACTIVE', id: 'paciente-2', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-2' },
      mensagens: [{ id: 'mensagem-1', tenantId: 'tenant-1', payload: { origem: 'whatsapp', remetente: '5511992362080' } }]
    });

    await expect(
      servico.associarContatoWhatsapp('tenant-1', {
        contato: '5511992362080',
        pacienteId: 'paciente-2'
      }, usuarioProfissional)
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(repositorios.mensagem.atualizacao.execute).not.toHaveBeenCalled();
    expect(repositorios.paciente.save).not.toHaveBeenCalled();
  });

  it('nao reatribui ao Professional mensagem ja vinculada a outro paciente', async () => {
    const mensagemSemPaciente = {
      id: 'mensagem-livre',
      tenantId: 'tenant-1',
      payload: { origem: 'whatsapp', remetente: '5511992362080' }
    };
    const mensagemDeOutroPaciente = {
      id: 'mensagem-alheia',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-2',
      payload: { origem: 'whatsapp', remetente: '5511992362080' }
    };
    const { servico, repositorios } = criarServico({
      profissional: { id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' },
      paciente: { statusCicloVida: 'ACTIVE',
        id: 'paciente-1',
        tenantId: 'tenant-1',
        profissionalResponsavelId: 'profissional-1',
        nomeCriptografado: Buffer.from('cripto:Ana')
      },
      mensagens: [mensagemSemPaciente, mensagemDeOutroPaciente]
    });

    const resultado = await servico.associarContatoWhatsapp('tenant-1', {
      contato: '5511992362080',
      pacienteId: 'paciente-1'
    }, usuarioProfissional);

    expect(resultado.mensagensAtualizadas).toBe(1);
    expect(repositorios.mensagem.atualizacao.where.mock.calls).toEqual([
      [{ id: 'mensagem-livre', tenantId: 'tenant-1', pacienteId: IsNull() }]
    ]);
    expect(mensagemDeOutroPaciente.pacienteId).toBe('paciente-2');
  });

  it('deve registrar nota interna WhatsApp sem criar evento de envio', async () => {
    const { servico, repositorios } = criarServico({
      paciente: { statusCicloVida: 'ACTIVE', id: 'paciente-1', tenantId: 'tenant-1' }
    });

    const nota = await servico.registrarNotaWhatsapp('tenant-1', {
      contato: '5511992362080',
      pacienteId: 'paciente-1',
      texto: 'Paciente pediu retorno amanha.',
      statusAtendimento: 'acompanhamento'
    }, usuarioColaborador);

    expect(nota).toEqual(
      expect.objectContaining({
        id: 'mensagem-1',
        tenantId: 'tenant-1',
        pacienteId: 'paciente-1',
        status: 'nota',
        payload: expect.objectContaining({
          origem: 'whatsapp',
          direcao: 'nota',
          tipo: 'nota_interna',
          contato: '5511992362080',
          texto: 'Paciente pediu retorno amanha.',
          statusAtendimento: 'acompanhamento'
        })
      })
    );
    expect(repositorios.outbox.save).not.toHaveBeenCalled();
  });

  it('deve negar nota interna em paciente de outro profissional do mesmo tenant', async () => {
    const { servico, repositorios } = criarServico({
      profissional: { id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' },
      paciente: { statusCicloVida: 'ACTIVE', id: 'paciente-2', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-2' }
    });

    await expect(
      servico.registrarNotaWhatsapp('tenant-1', {
        contato: '5511992362080',
        pacienteId: 'paciente-2',
        texto: 'Contato clinico restrito.',
        statusAtendimento: 'acompanhamento'
      }, usuarioProfissional)
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(repositorios.mensagem.save).not.toHaveBeenCalled();
  });

  it('deve impedir disparo de mensagem para paciente de outro tenant', async () => {
    const { servico, repositorios } = criarServico({
      canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'email', ativo: true },
      template: { id: 'template-1', tenantId: 'tenant-1', canal: 'email', aprovado: true },
      paciente: null
    });

    await expect(
      servico.dispararMensagem('tenant-1', {
        pacienteId: 'paciente-tenant-2',
        canalId: 'canal-1',
        templateId: 'template-1',
        payload: { destino: 'paciente@example.com' }
      }, usuarioColaborador)
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(repositorios.paciente.findOne).toHaveBeenCalledWith({
      where: { id: 'paciente-tenant-2', tenantId: 'tenant-1', statusCicloVida: Not('DELETED') },
      lock: { mode: 'pessimistic_read' }
    });
    expect(repositorios.mensagem.save).not.toHaveBeenCalled();
    expect(repositorios.outbox.save).not.toHaveBeenCalled();
  });

  it('deve rejeitar template WhatsApp nao aprovado', async () => {
    const { servico } = criarServico({
      canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'whatsapp', ativo: true },
      template: { id: 'template-1', tenantId: 'tenant-1', canal: 'whatsapp', aprovado: false },
      paciente: { statusCicloVida: 'ACTIVE', id: 'paciente-1', tenantId: 'tenant-1' }
    });

    await expect(
      servico.dispararMensagem('tenant-1', {
        pacienteId: 'paciente-1',
        canalId: 'canal-1',
        templateId: 'template-1',
        payload: { destino: '+5511999999999' }
      }, usuarioColaborador)
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('deve rejeitar template incompativel com canal', async () => {
    const { servico } = criarServico({
      canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'email', ativo: true },
      template: { id: 'template-1', tenantId: 'tenant-1', canal: 'whatsapp', aprovado: true },
      paciente: { statusCicloVida: 'ACTIVE', id: 'paciente-1', tenantId: 'tenant-1' }
    });

    await expect(
      servico.dispararMensagem('tenant-1', {
        pacienteId: 'paciente-1',
        canalId: 'canal-1',
        templateId: 'template-1',
        payload: { destino: 'paciente@example.com' }
      }, usuarioColaborador)
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('ServicoComunicacoes - conteudo fora do payload em claro', () => {
  /*
   * `mensagens_notificacao.payload` e jsonb legivel por quem alcancar o banco ou
   * um backup. Antes disto, toda confirmacao de consulta gravava ali o nome do
   * paciente e o texto inteiro da mensagem; a declaracao de comparecimento da
   * Fase 208 gravava o corpo do documento.
   */
  it('grava roteamento em claro e conteudo criptografado ao disparar', async () => {
    const { servico, repositorios } = criarServico({
      canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'email', ativo: true },
      template: { id: 'template-1', tenantId: 'tenant-1', canal: 'email', aprovado: true },
      paciente: { statusCicloVida: 'ACTIVE', id: 'paciente-1', tenantId: 'tenant-1' }
    });

    await servico.dispararMensagem('tenant-1', {
      pacienteId: 'paciente-1',
      canalId: 'canal-1',
      templateId: 'template-1',
      payload: {
        destino: 'ana@example.com',
        assunto: 'Declaração de comparecimento',
        texto: 'Declaro que Ana Souza compareceu em 15/07/2026.',
        nomePaciente: 'Ana Souza',
        consultaId: 'consulta-1'
      }
    }, usuarioColaborador);

    const [[gravada]] = repositorios.mensagem.save.mock.calls;

    expect(gravada.payload).toEqual({ destino: 'ana@example.com', consultaId: 'consulta-1' });
    expect(JSON.stringify(gravada.payload)).not.toContain('Ana Souza');
    expect(JSON.stringify(gravada.payload)).not.toContain('compareceu');
    expect(Buffer.isBuffer(gravada.conteudoCriptografado)).toBe(true);
  });

  it('R4-703-14: chaves reservadas de rastro do provedor no payload do disparo não são gravadas, nem como JSON null', async () => {
    const { servico, repositorios } = criarServico({
      canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'email', ativo: true },
      template: { id: 'template-1', tenantId: 'tenant-1', canal: 'email', aprovado: true },
      paciente: { statusCicloVida: 'ACTIVE', id: 'paciente-1', tenantId: 'tenant-1' }
    });

    await servico.dispararMensagem('tenant-1', {
      pacienteId: 'paciente-1',
      canalId: 'canal-1',
      templateId: 'template-1',
      payload: { destino: 'ana@example.com', idExterno: null, resultadoEnvio: null }
    }, usuarioColaborador);
    await servico.dispararMensagem('tenant-1', {
      pacienteId: 'paciente-1',
      canalId: 'canal-1',
      templateId: 'template-1',
      payload: { destino: 'ana@example.com', idExterno: 'wamid.sintetico', resultadoEnvio: { idExterno: 'wamid.sintetico' } }
    }, usuarioColaborador);

    for (const [gravada] of repositorios.mensagem.save.mock.calls) {
      expect(gravada.payload).toEqual({ destino: 'ana@example.com' });
      expect(gravada.payload).not.toHaveProperty('idExterno');
      expect(gravada.payload).not.toHaveProperty('resultadoEnvio');
    }
    expect(repositorios.mensagem.save).toHaveBeenCalledTimes(2);
  });

  it('grava categoria administrativo por padrao quando o chamador nao informa', async () => {
    const { servico, repositorios } = criarServico({
      canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'email', ativo: true },
      template: { id: 'template-1', tenantId: 'tenant-1', canal: 'email', aprovado: true },
      paciente: { statusCicloVida: 'ACTIVE', id: 'paciente-1', tenantId: 'tenant-1' }
    });

    await servico.dispararMensagem(
      'tenant-1',
      { pacienteId: 'paciente-1', canalId: 'canal-1', templateId: 'template-1', payload: {} },
      usuarioColaborador
    );

    const [[gravada]] = repositorios.mensagem.save.mock.calls;
    expect(gravada.categoria).toBe('administrativo');
  });

  it('grava categoria clinico quando o chamador informa explicitamente (Fase 261)', async () => {
    const { servico, repositorios } = criarServico({
      canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'email', ativo: true },
      template: { id: 'template-1', tenantId: 'tenant-1', canal: 'email', aprovado: true },
      paciente: { statusCicloVida: 'ACTIVE', id: 'paciente-1', tenantId: 'tenant-1' }
    });

    await servico.dispararMensagem(
      'tenant-1',
      { pacienteId: 'paciente-1', canalId: 'canal-1', templateId: 'template-1', payload: {}, categoria: 'clinico' },
      usuarioColaborador
    );

    const [[gravada]] = repositorios.mensagem.save.mock.calls;
    expect(gravada.categoria).toBe('clinico');
  });

  it('devolve o payload remontado na leitura, para a tela nao ficar sem texto', async () => {
    const { servico } = criarServico({
      mensagem: {
        id: 'mensagem-1',
        tenantId: 'tenant-1',
        payload: { destino: 'ana@example.com' },
        conteudoCriptografado: Buffer.from(`cripto:${JSON.stringify({ texto: 'Ola Ana.' })}`)
      }
    });

    const mensagem = await servico.obterMensagem('tenant-1', 'mensagem-1');

    expect(mensagem.payload).toEqual({ destino: 'ana@example.com', texto: 'Ola Ana.' });
  });

  it('nao derruba a leitura quando o conteudo esta ilegivel', async () => {
    const { servico } = criarServico({
      mensagem: {
        id: 'mensagem-1',
        tenantId: 'tenant-1',
        payload: { destino: 'ana@example.com' },
        conteudoCriptografado: Buffer.from('ruido-sem-json')
      }
    });

    const mensagem = await servico.obterMensagem('tenant-1', 'mensagem-1');

    expect(mensagem.payload.destino).toBe('ana@example.com');
    expect(mensagem.payload.conteudoIlegivel).toBe(true);
  });
});

describe('ServicoComunicacoes - envio de documento clinico respeita o ciclo de vida (R4-688-03)', () => {
  const dadosEnvio = {
    pacienteId: 'paciente-1',
    canalId: 'canal-1',
    templateId: 'template-1',
    payload: { destino: 'sintetico@example.test' }
  };
  const contexto = (statusCicloVida: string) => ({
    canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'email', ativo: true },
    template: { id: 'template-1', tenantId: 'tenant-1', canal: 'email', aprovado: true },
    paciente: { id: 'paciente-1', tenantId: 'tenant-1', statusCicloVida }
  });

  it('DELETION_PENDING: 409 sem gravar mensagem nem outbox', async () => {
    const { servico, repositorios } = criarServico(contexto('DELETION_PENDING'));
    await expect(servico.dispararMensagemDocumentoClinico('tenant-1', dadosEnvio, usuarioColaborador))
      .rejects.toThrow('Ficha em processo de eliminação: novas alterações estão bloqueadas.');
    expect(repositorios.mensagem.save).not.toHaveBeenCalled();
    expect(repositorios.outbox.save).not.toHaveBeenCalled();
  });

  it('DELETED: 404 de ficha inexistente sem gravar', async () => {
    const { servico, repositorios } = criarServico(contexto('DELETED'));
    await expect(servico.dispararMensagemDocumentoClinico('tenant-1', dadosEnvio, usuarioColaborador))
      .rejects.toThrow('Paciente não encontrado.');
    expect(repositorios.mensagem.save).not.toHaveBeenCalled();
    expect(repositorios.outbox.save).not.toHaveBeenCalled();
  });

  it('ficha ativa: grava sob FOR SHARE da ficha', async () => {
    const { servico, repositorios } = criarServico(contexto('ACTIVE'));
    await servico.dispararMensagemDocumentoClinico('tenant-1', dadosEnvio, usuarioColaborador);
    expect(repositorios.paciente.findOne).toHaveBeenCalledWith(expect.objectContaining({ lock: { mode: 'pessimistic_read' } }));
    expect(repositorios.mensagem.save).toHaveBeenCalled();
    expect(repositorios.outbox.save).toHaveBeenCalled();
  });

});

describe('ServicoComunicacoes - CV-02b lote 3: comunicacoes manuais da equipe respeitam o ciclo de vida', () => {
  const dadosEnvio = {
    pacienteId: 'paciente-1',
    canalId: 'canal-1',
    templateId: 'template-1',
    payload: { destino: 'sintetico@example.test' }
  };
  const contexto = (statusCicloVida?: string) => ({
    canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'email', ativo: true },
    template: { id: 'template-1', tenantId: 'tenant-1', canal: 'email', aprovado: true },
    paciente: { id: 'paciente-1', tenantId: 'tenant-1', nomeCriptografado: Buffer.from('cripto:Sintetico'), statusCicloVida }
  });
  const nota = { contato: '5511900000000', pacienteId: 'paciente-1', texto: 'Nota sintetica.', statusAtendimento: 'acompanhamento' as const };
  const associacao = { contato: '5511900000000', pacienteId: 'paciente-1', atualizarContatoPaciente: true };

  it.each([
    ['DELETION_PENDING', 'Ficha em processo de eliminação: novas alterações estão bloqueadas.'],
    ['DELETED', 'Paciente não encontrado.'],
    [undefined, 'Ficha em processo de eliminação: novas alterações estão bloqueadas.']
  ])('disparo manual: %s bloqueia sem gravar mensagem nem outbox', async (status, erro) => {
    const { servico, repositorios } = criarServico(contexto(status));
    await expect(servico.dispararMensagem('tenant-1', dadosEnvio, usuarioColaborador)).rejects.toThrow(erro);
    expect(repositorios.mensagem.save).not.toHaveBeenCalled();
    expect(repositorios.outbox.save).not.toHaveBeenCalled();
  });

  it('disparo manual: ficha ativa grava sob FOR SHARE, filtrando DELETED', async () => {
    const { servico, repositorios } = criarServico(contexto('ACTIVE'));
    await servico.dispararMensagem('tenant-1', dadosEnvio, usuarioColaborador);
    expect(repositorios.paciente.findOne).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ statusCicloVida: Not('DELETED') }),
      lock: { mode: 'pessimistic_read' }
    }));
    expect(repositorios.mensagem.save).toHaveBeenCalled();
  });

  it.each([
    ['DELETION_PENDING', ConflictException],
    ['DELETED', NotFoundException]
  ])('nota interna WhatsApp: %s bloqueia sem gravar', async (status, erro) => {
    const { servico, repositorios } = criarServico(contexto(status));
    await expect(servico.registrarNotaWhatsapp('tenant-1', nota, usuarioColaborador)).rejects.toBeInstanceOf(erro);
    expect(repositorios.mensagem.save).not.toHaveBeenCalled();
  });

  it('nota interna sem paciente continua permitida', async () => {
    const { servico, repositorios } = criarServico({});
    await servico.registrarNotaWhatsapp('tenant-1', { ...nota, pacienteId: undefined }, usuarioColaborador);
    expect(repositorios.paciente.findOne).not.toHaveBeenCalled();
    expect(repositorios.mensagem.save).toHaveBeenCalled();
  });

  it.each([
    ['DELETION_PENDING', ConflictException],
    ['DELETED', NotFoundException]
  ])('associar contato WhatsApp: %s bloqueia sem gravar mensagem nem ficha', async (status, erro) => {
    const { servico, repositorios } = criarServico({
      ...contexto(status),
      mensagens: [{ id: 'mensagem-1', tenantId: 'tenant-1', payload: { origem: 'whatsapp', remetente: '5511900000000' } }]
    });
    await expect(servico.associarContatoWhatsapp('tenant-1', associacao, usuarioColaborador)).rejects.toBeInstanceOf(erro);
    expect(repositorios.mensagem.atualizacao.execute).not.toHaveBeenCalled();
    expect(repositorios.paciente.save).not.toHaveBeenCalled();
  });

  it('listagem do Professional: pacientes DELETED ficam fora; DELETION_PENDING continua', async () => {
    const { servico, repositorios } = criarServico({
      profissional: { id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' },
      pacientes: [{ id: 'paciente-1', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-1', statusCicloVida: 'DELETION_PENDING' }]
    });
    await servico.listarMensagens('tenant-1', usuarioProfissional);
    expect(repositorios.mensagem.consulta.innerJoin).toHaveBeenCalledWith(PacienteOrm, 'paciente',
      expect.stringContaining('paciente.statusCicloVida <> :eliminado'), { eliminado: 'DELETED' });
  });

  it('R4-711-01: associar contato nao reatribui mensagem de outra ficha DELETED, DELETION_PENDING ou sem estado', async () => {
    const whatsapp = (id: string, pacienteId: string | null) => ({
      id, tenantId: 'tenant-1', pacienteId, payload: { origem: 'whatsapp', remetente: '5511900000000' }
    });
    const { servico, repositorios } = criarServico({
      ...contexto('ACTIVE'),
      mensagens: [
        whatsapp('mensagem-livre', null),
        whatsapp('mensagem-eliminada', 'paciente-eliminado'),
        whatsapp('mensagem-pendente', 'paciente-pendente'),
        whatsapp('mensagem-sem-estado', 'paciente-sem-estado'),
        whatsapp('mensagem-ativa', 'paciente-ativo')
      ],
      pacientes: [
        { id: 'paciente-eliminado', tenantId: 'tenant-1', statusCicloVida: 'DELETED' },
        { id: 'paciente-pendente', tenantId: 'tenant-1', statusCicloVida: 'DELETION_PENDING' },
        { id: 'paciente-sem-estado', tenantId: 'tenant-1' },
        { id: 'paciente-ativo', tenantId: 'tenant-1', statusCicloVida: 'ACTIVE' }
      ]
    });

    const resultado = await servico.associarContatoWhatsapp('tenant-1', { ...associacao, atualizarContatoPaciente: false }, usuarioColaborador);

    expect(resultado.mensagensAtualizadas).toBe(2);
    expect(repositorios.mensagem.atualizacao.where.mock.calls).toEqual([
      [{ id: 'mensagem-ativa', tenantId: 'tenant-1', pacienteId: 'paciente-ativo' }],
      [{ id: 'mensagem-livre', tenantId: 'tenant-1', pacienteId: IsNull() }]
    ]);
    // R4-788-21: espera quem estiver gravando uma mensagem na outra ficha.
    expect(repositorios.paciente.find).toHaveBeenCalledWith(expect.objectContaining({ lock: { mode: 'for_no_key_update' } }));
  });

  it('R4-711-03: associar contato trava a ficha de destino para atualizar (FOR UPDATE)', async () => {
    const { servico, repositorios } = criarServico(contexto('ACTIVE'));
    await servico.associarContatoWhatsapp('tenant-1', associacao, usuarioColaborador);
    expect(repositorios.paciente.findOne).toHaveBeenCalledWith(expect.objectContaining({ lock: { mode: 'pessimistic_write' } }));
  });

  it('R4-711-08: associar contato trava destino e demais fichas na ordem crescente de id (sem ordem inversa entre operacoes)', async () => {
    const whatsapp = (id: string, pacienteId: string | null) => ({
      id, tenantId: 'tenant-1', pacienteId, payload: { origem: 'whatsapp', remetente: '5511900000000' }
    });
    const { servico, repositorios } = criarServico({
      ...contexto('ACTIVE'),
      mensagens: [whatsapp('mensagem-depois', 'paciente-2'), whatsapp('mensagem-antes', 'paciente-0')],
      pacientes: [
        { id: 'paciente-0', tenantId: 'tenant-1', statusCicloVida: 'ACTIVE' },
        { id: 'paciente-2', tenantId: 'tenant-1', statusCicloVida: 'ACTIVE' }
      ]
    });

    const resultado = await servico.associarContatoWhatsapp('tenant-1', { ...associacao, atualizarContatoPaciente: false }, usuarioColaborador);

    type Chamada = { where: { id: unknown }; lock?: { mode: string } };
    const travas = [
      ...(repositorios.paciente.findOne as jest.Mock).mock.calls.map((args, i) => ({ args: args[0] as Chamada, ordem: (repositorios.paciente.findOne as jest.Mock).mock.invocationCallOrder[i] })),
      ...(repositorios.paciente.find as jest.Mock).mock.calls.map((args, i) => ({ args: args[0] as Chamada, ordem: (repositorios.paciente.find as jest.Mock).mock.invocationCallOrder[i] }))
    ].filter(({ args }) => args?.lock)
      .sort((a, b) => a.ordem - b.ordem)
      .map(({ args }) => {
        const id = args.where.id as { value?: unknown } | string;
        return [typeof id === 'string' ? id : (id.value as string[]).join(','), args.lock?.mode];
      });
    expect(travas).toEqual([
      ['paciente-0', 'for_no_key_update'],
      ['paciente-1', 'pessimistic_write'],
      ['paciente-2', 'for_no_key_update']
    ]);
    expect(resultado.mensagensAtualizadas).toBe(2);
  });

  it('R4-711-08: mensagem de ficha que surgiu depois das travas nao muda de dono', async () => {
    const whatsapp = (id: string, pacienteId: string | null) => ({
      id, tenantId: 'tenant-1', pacienteId, payload: { origem: 'whatsapp', remetente: '5511900000000' }
    });
    const mensagens = [whatsapp('mensagem-livre', null)];
    const { servico, repositorios } = criarServico({
      ...contexto('ACTIVE'),
      mensagens,
      pacientes: [{ id: 'paciente-novo', tenantId: 'tenant-1', statusCicloVida: 'ACTIVE' }]
    });
    // Leitura antes das travas: só a mensagem livre. Releitura sob as travas: outra operação ligou uma mensagem
    // nova à ficha `paciente-novo`, que esta transação não travou.
    (repositorios.mensagem.find as jest.Mock)
      .mockResolvedValueOnce(mensagens)
      .mockResolvedValueOnce([...mensagens, whatsapp('mensagem-nova', 'paciente-novo')]);

    const resultado = await servico.associarContatoWhatsapp('tenant-1', { ...associacao, atualizarContatoPaciente: false }, usuarioColaborador);

    expect(resultado.mensagensAtualizadas).toBe(1);
    expect(repositorios.mensagem.atualizacao.where.mock.calls).toEqual([
      [{ id: 'mensagem-livre', tenantId: 'tenant-1', pacienteId: IsNull() }]
    ]);
  });

  it('R4-711-09: conta so as mensagens que o banco atualiza', async () => {
    const { servico, repositorios } = criarServico({
      ...contexto('ACTIVE'),
      mensagens: [
        { id: 'mensagem-2', tenantId: 'tenant-1', pacienteId: 'paciente-1', payload: { origem: 'whatsapp', remetente: associacao.contato } },
        { id: 'mensagem-1', tenantId: 'tenant-1', pacienteId: null, payload: { origem: 'whatsapp', remetente: associacao.contato } }
      ]
    });
    const atualizacao = repositorios.mensagem.atualizacao;
    atualizacao.execute.mockResolvedValueOnce({ affected: 0 }).mockResolvedValueOnce({ affected: 1 });

    const resultado = await servico.associarContatoWhatsapp('tenant-1', {
      ...associacao, atualizarContatoPaciente: false
    }, usuarioColaborador);

    expect(resultado.mensagensAtualizadas).toBe(1);
    expect(atualizacao.where.mock.calls).toEqual([
      [{ id: 'mensagem-1', tenantId: 'tenant-1', pacienteId: IsNull() }],
      [{ id: 'mensagem-2', tenantId: 'tenant-1', pacienteId: 'paciente-1' }]
    ]);
    expect(repositorios.mensagem.findOne.mock.calls).toEqual(atualizacao.where.mock.calls.map(([where]) => [{
      where, select: { id: true, canalId: true, payload: true }, lock: { mode: 'pessimistic_write' }
    }]));
    expect(atualizacao.set).toHaveBeenCalledWith({ pacienteId: 'paciente-1', payload: expect.any(Function) });
  });

  it('R4-711-15: deixa a mensagem sem vínculo quando o contato deixa de corresponder sob a trava', async () => {
    const mensagem = {
      id: 'mensagem-1', tenantId: 'tenant-1', pacienteId: null,
      payload: { origem: 'whatsapp', ultimoStatusMeta: { recipientId: associacao.contato } }
    };
    const { servico, repositorios } = criarServico({ ...contexto('ACTIVE'), mensagens: [mensagem] });
    repositorios.mensagem.findOne.mockResolvedValueOnce({
      ...mensagem, payload: { origem: 'whatsapp', ultimoStatusMeta: { status: 'delivered' } }
    });

    await expect(servico.associarContatoWhatsapp('tenant-1', { ...associacao, atualizarContatoPaciente: false }, usuarioColaborador))
      .resolves.toMatchObject({ mensagensAtualizadas: 0 });
    expect(repositorios.mensagem.atualizacao.execute).not.toHaveBeenCalled();
  });

  describe('R4-711-02: repeticao do disparo manual com a mesma chave', () => {
    const repeticao = { ...dadosEnvio, chaveIdempotencia: 'chave-sintetica-1' };
    const existente = { id: 'mensagem-existente', tenantId: 'tenant-1', pacienteId: 'paciente-1', status: 'pendente', payload: {} };

    it('ficha DELETED: 404 sem devolver a mensagem', async () => {
      const { servico, repositorios } = criarServico({ ...contexto('DELETED'), mensagem: existente });
      repositorios.mensagem.consulta.lerEntidade.mockResolvedValueOnce(null);
      await expect(servico.dispararMensagem('tenant-1', repeticao, usuarioColaborador)).rejects.toBeInstanceOf(NotFoundException);
      expect(repositorios.mensagem.save).not.toHaveBeenCalled();
    });

    it('ficha DELETION_PENDING: devolve a existente (e leitura), sem gravar', async () => {
      const { servico, repositorios } = criarServico({ ...contexto('DELETION_PENDING'), mensagem: existente });
      await expect(servico.dispararMensagem('tenant-1', repeticao, usuarioColaborador))
        .resolves.toEqual(expect.objectContaining({ id: 'mensagem-existente' }));
      expect(repositorios.mensagem.save).not.toHaveBeenCalled();
    });

    it('chave de outra ficha: 404', async () => {
      const { servico, repositorios } = criarServico({ ...contexto('ACTIVE'), mensagem: { ...existente, pacienteId: 'paciente-outro' } });
      repositorios.mensagem.consulta.lerEntidade.mockResolvedValueOnce(null);
      await expect(servico.dispararMensagem('tenant-1', repeticao, usuarioColaborador)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('Professional fora da carteira: 404', async () => {
      const { servico, repositorios } = criarServico({
        ...contexto('ACTIVE'),
        paciente: { ...contexto('ACTIVE').paciente, profissionalResponsavelId: 'profissional-2' },
        profissional: { id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' },
        mensagem: existente
      });
      repositorios.mensagem.consulta.lerEntidade.mockResolvedValueOnce(null);
      await expect(servico.dispararMensagem('tenant-1', repeticao, usuarioProfissional)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('ficha ativa na carteira: devolve a existente filtrando DELETED, sem lock', async () => {
      const { servico, repositorios } = criarServico({ ...contexto('ACTIVE'), mensagem: existente });
      await expect(servico.dispararMensagem('tenant-1', repeticao, usuarioColaborador))
        .resolves.toEqual(expect.objectContaining({ id: 'mensagem-existente' }));
      const { consulta } = repositorios.mensagem;
      expect(consulta.andWhere).toHaveBeenCalledWith(
        'mensagem.id = :mensagemId AND mensagem.pacienteId = :pacienteId',
        { mensagemId: existente.id, pacienteId: 'paciente-1' }
      );
      expect(consulta.setLock).not.toHaveBeenCalled();
    });
  });

  describe('R4-711-10/11: resposta do disparo manual', () => {
    const mensagem = { id: 'mensagem-1', pacienteId: 'paciente-1', status: 'pendente', payload: {} };
    const concluir = (servico: ServicoComunicacoes) =>
      servico.concluirDisparoManual('tenant-1', mensagem.id, mensagem.pacienteId, usuarioColaborador);
    afterEach(() => jest.restoreAllMocks());

    it.each([false, true])('responde sem travar quando Redis está habilitado=%s e não há recuperação', async redisAtivo => {
      jest.spyOn(configuracaoRedis, 'redisConfigurado').mockReturnValue(redisAtivo);
      const { servico, repositorios, fila } = criarServico({ ...contexto('ACTIVE'), mensagem });
      fila.getJob.mockResolvedValue({ getState: async () => 'active' });

      await expect(concluir(servico)).resolves.toMatchObject({ id: mensagem.id });
      expect(repositorios.paciente.findOne).not.toHaveBeenCalled();
      expect(repositorios.mensagem.consulta.setLock).not.toHaveBeenCalled();
      expect(fila.getJob).toHaveBeenCalledTimes(redisAtivo ? 1 : 0);
      expect(fila.add).not.toHaveBeenCalled();
    });

    it('confere o escopo depois da sondagem de um job existente, sem locks nem publicação', async () => {
      jest.spyOn(configuracaoRedis, 'redisConfigurado').mockReturnValue(true);
      const { servico, repositorios, fila } = criarServico({ ...contexto('ACTIVE'), mensagem });
      fila.getJob.mockResolvedValue({ getState: async () => 'active' });
      repositorios.mensagem.consulta.lerEntidade.mockResolvedValueOnce(mensagem).mockResolvedValueOnce(null);

      await expect(concluir(servico)).rejects.toMatchObject({ status: 404, message: 'Paciente não encontrado.' });
      expect(repositorios.paciente.findOne).not.toHaveBeenCalled();
      expect(repositorios.mensagem.consulta.setLock).not.toHaveBeenCalled();
      expect(fila.add).not.toHaveBeenCalled();
    });

    it('encerra a sondagem atrasada sem travar linhas ou publicar quando o Redis responde', async () => {
      jest.useFakeTimers();
      try {
        jest.spyOn(configuracaoRedis, 'redisConfigurado').mockReturnValue(true);
        const { servico, repositorios, fila } = criarServico({ ...contexto('ACTIVE'), mensagem });
        let liberarJob: (job: unknown) => void = () => undefined;
        fila.getJob.mockImplementation(() => new Promise(resolver => { liberarJob = resolver; }));

        const conferido = expect(concluir(servico)).rejects.toThrow('Fila indisponível; reprocesse para tentar de novo.');
        await jest.advanceTimersByTimeAsync(PRAZO_RECUPERACAO_FILA_MS);
        await conferido;
        liberarJob(undefined);
        await jest.advanceTimersByTimeAsync(1);

        expect(fila.getJob).toHaveBeenCalledTimes(1);
        expect(repositorios.paciente.findOne).not.toHaveBeenCalled();
        expect(repositorios.mensagem.consulta.setLock).not.toHaveBeenCalled();
        expect(fila.add).not.toHaveBeenCalled();
      } finally {
        jest.useRealTimers();
      }
    });

    it('relê sob o mesmo escopo depois de recuperar um job ausente', async () => {
      jest.spyOn(configuracaoRedis, 'redisConfigurado').mockReturnValue(true);
      const { servico, repositorios, fila } = criarServico({ ...contexto('ACTIVE'), mensagem });
      const { consulta } = repositorios.mensagem;
      consulta.lerEntidade.mockResolvedValueOnce(mensagem).mockResolvedValueOnce(mensagem)
        .mockResolvedValueOnce({ ...mensagem, status: 'enviado' });

      await expect(concluir(servico)).resolves.toMatchObject({ id: mensagem.id, status: 'enviado' });
      expect(fila.add).toHaveBeenCalledWith('enviar', { tenantId: 'tenant-1', mensagemId: mensagem.id },
        expect.objectContaining({ jobId: 'mensagem-mensagem-1' }));
      expect(consulta.andWhere).toHaveBeenCalledTimes(3);
      expect(consulta.andWhere).toHaveBeenLastCalledWith(
        'mensagem.id = :mensagemId AND mensagem.pacienteId = :pacienteId',
        { mensagemId: mensagem.id, pacienteId: mensagem.pacienteId }
      );
      expect(consulta.setLock).toHaveBeenCalledTimes(1);
      expect(consulta.setLock).toHaveBeenCalledWith('pessimistic_read', undefined, ['mensagem']);
      expect(repositorios.paciente.findOne.mock.invocationCallOrder[0]).toBeLessThan(consulta.setLock.mock.invocationCallOrder[0]);
    });

    it('retorna 404 uniforme se a mensagem sair do escopo depois da publicação', async () => {
      jest.spyOn(configuracaoRedis, 'redisConfigurado').mockReturnValue(true);
      const { servico, repositorios, fila } = criarServico({ ...contexto('ACTIVE'), mensagem });
      repositorios.mensagem.consulta.lerEntidade.mockResolvedValueOnce(mensagem).mockResolvedValueOnce(mensagem)
        .mockResolvedValueOnce(null);

      await expect(concluir(servico)).rejects.toMatchObject({ status: 404, message: 'Paciente não encontrado.' });
      expect(fila.add).toHaveBeenCalledTimes(1);
    });

    it('em DELETION_PENDING devolve a mensagem sem consultar a fila', async () => {
      jest.spyOn(configuracaoRedis, 'redisConfigurado').mockReturnValue(true);
      const { servico, repositorios, fila } = criarServico({ ...contexto('DELETION_PENDING'), mensagem });
      fila.getJob.mockRejectedValue(new Error('Fila indisponível na fixture'));

      await expect(concluir(servico)).resolves.toMatchObject({ id: mensagem.id, status: 'pendente' });
      expect(fila.getJob).not.toHaveBeenCalled();
      expect(fila.add).not.toHaveBeenCalled();
      expect(repositorios.paciente.findOne).not.toHaveBeenCalled();
      expect(repositorios.mensagem.consulta.setLock).not.toHaveBeenCalled();
    });

    it('revalida a ficha antes da recuperação se o estado mudar durante a sondagem', async () => {
      jest.spyOn(configuracaoRedis, 'redisConfigurado').mockReturnValue(true);
      const { servico, repositorios, fila } = criarServico({ ...contexto('ACTIVE'), mensagem });
      repositorios.paciente.findOne.mockResolvedValueOnce(contexto('DELETION_PENDING').paciente);

      await expect(concluir(servico)).resolves.toMatchObject({ id: mensagem.id, status: 'pendente' });
      expect(fila.getJob).toHaveBeenCalledTimes(1);
      expect(fila.add).not.toHaveBeenCalled();
      expect(repositorios.mensagem.consulta.setLock).not.toHaveBeenCalled();
    });
  });

  it('listagem geral: mensagem de ficha DELETED some; de DELETION_PENDING e sem paciente continuam', async () => {
    const { servico } = criarServico({
      mensagens: [
        { id: 'mensagem-eliminada', tenantId: 'tenant-1', pacienteId: 'paciente-eliminado', payload: {} },
        { id: 'mensagem-pendente', tenantId: 'tenant-1', pacienteId: 'paciente-pendente', payload: {} },
        { id: 'mensagem-sem-paciente', tenantId: 'tenant-1', pacienteId: null, payload: {} }
      ],
      pacientes: [{ id: 'paciente-eliminado', tenantId: 'tenant-1', statusCicloVida: 'DELETED' }]
    });
    const mensagens = await servico.listarMensagens('tenant-1', usuarioColaborador);
    expect(mensagens.map((mensagem) => mensagem.id)).toEqual(['mensagem-pendente', 'mensagem-sem-paciente']);
  });
});

describe('ServicoComunicacoes - aviso da agenda trava a ficha até o commit (R4-691-40)', () => {
  const aviso = {
    pacienteId: 'paciente-1', canalId: 'canal-1', templateId: 'template-1',
    payload: { destino: 'sintetico@example.test', consultaId: 'consulta-1', avisoConsulta: 'agendamento', versaoAviso: 'b'.repeat(64) }
  };
  const contexto = (statusCicloVida: string) => ({
    canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'email', ativo: true },
    template: { id: 'template-1', tenantId: 'tenant-1', canal: 'email', aprovado: true },
    paciente: { id: 'paciente-1', tenantId: 'tenant-1', statusCicloVida }
  });

  it.each(['DELETION_PENDING', 'DELETED'])('%s: devolve null sem gravar mensagem nem outbox', async (status) => {
    const { servico, repositorios } = criarServico(contexto(status));
    await expect(servico.dispararAvisoAgenda('tenant-1', aviso)).resolves.toBeNull();
    expect(repositorios.mensagem.save).not.toHaveBeenCalled();
    expect(repositorios.outbox.save).not.toHaveBeenCalled();
  });

  it('ficha ativa: grava mensagem e outbox sob FOR SHARE da ficha, filtrando DELETED', async () => {
    const { servico, repositorios } = criarServico(contexto('ACTIVE'));
    const mensagem = await servico.dispararAvisoAgenda('tenant-1', aviso);
    expect(mensagem).not.toBeNull();
    expect(repositorios.paciente.findOne).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ statusCicloVida: Not('DELETED') }),
      lock: { mode: 'pessimistic_read' }
    }));
    expect(repositorios.mensagem.save).toHaveBeenCalled();
    expect(repositorios.outbox.save).toHaveBeenCalled();
  });

  it('reprocessamento explícito continua marcando a mensagem', async () => {
    const { servico, repositorios } = criarServico(contexto('ACTIVE'));
    await servico.dispararAvisoAgenda('tenant-1', aviso, { reenvioExplicito: true });
    expect((repositorios.mensagem.save as jest.Mock).mock.calls[0][0]).toEqual(expect.objectContaining({ reenvioExplicito: true }));
  });

  it('R4-701-01: chave já usada devolve a mesma mensagem sem ler a ficha nem gravar, mesmo com a ficha bloqueada', async () => {
    const existente = { id: 'mensagem-existente', tenantId: 'tenant-1', pacienteId: 'paciente-1', status: 'pendente' };
    const { servico, repositorios } = criarServico({ ...contexto('DELETION_PENDING'), mensagem: existente });
    await expect(servico.dispararAvisoAgenda('tenant-1', { ...aviso, chaveIdempotencia: 'mensagem-substituta:anterior' }))
      .resolves.toEqual(expect.objectContaining({ id: 'mensagem-existente' }));
    expect(repositorios.paciente.findOne).not.toHaveBeenCalled();
    expect(repositorios.mensagem.save).not.toHaveBeenCalled();
    expect(repositorios.outbox.save).not.toHaveBeenCalled();
  });

  it('canal inexistente continua sendo erro, não ficha indisponível', async () => {
    const { servico } = criarServico({ ...contexto('ACTIVE'), canal: null });
    await expect(servico.dispararAvisoAgenda('tenant-1', aviso)).rejects.toThrow('Canal de notificação não encontrado ou inativo.');
  });
});

describe('ServicoComunicacoes - identidade indexada do aviso de consulta (R4-691-39/48)', () => {
  const contexto = {
    canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'email', ativo: true },
    template: { id: 'template-1', tenantId: 'tenant-1', canal: 'email', aprovado: true },
    paciente: { id: 'paciente-1', tenantId: 'tenant-1', statusCicloVida: 'ACTIVE' }
  };
  const aviso = {
    pacienteId: 'paciente-1', canalId: 'canal-1', templateId: 'template-1',
    payload: { destino: 'sintetico@example.test', consultaId: 'consulta-1', avisoConsulta: 'agendamento', versaoAviso: 'a'.repeat(64) }
  };
  const gravada = (repositorios: ReturnType<typeof criarServico>['repositorios']) =>
    (repositorios.mensagem.save as jest.Mock).mock.calls[0][0] as Record<string, unknown>;

  it('aviso da agenda grava consulta e chave cega, sem a versão em claro fora do conteúdo cifrado', async () => {
    const { servico, repositorios } = criarServico(contexto);
    await servico.dispararMensagemSistema('tenant-1', aviso);
    const mensagem = gravada(repositorios);
    expect(mensagem).toEqual(expect.objectContaining({
      avisoConsultaId: 'consulta-1',
      chaveAvisoLogico: `chave:tenant-1:consulta-1:agendamento:${'a'.repeat(64)}`,
      reenvioExplicito: false
    }));
    expect(JSON.stringify(mensagem.payload)).not.toContain('a'.repeat(64));
  });

  it('reprocessamento explícito marca a mensagem como reenvio explícito', async () => {
    const { servico, repositorios } = criarServico(contexto);
    await servico.dispararMensagemSistema('tenant-1', aviso, { reenvioExplicito: true });
    expect(gravada(repositorios)).toEqual(expect.objectContaining({ reenvioExplicito: true }));
  });

  it('controle: mensagem sem marca de aviso não recebe identidade de aviso', async () => {
    const { servico, repositorios } = criarServico(contexto);
    await servico.dispararMensagemSistema('tenant-1', { ...aviso, payload: { destino: 'sintetico@example.test' } });
    expect(gravada(repositorios)).toEqual(expect.objectContaining({ avisoConsultaId: null, chaveAvisoLogico: null, reenvioExplicito: false }));
  });
});

describe('ServicoComunicacoes - conferência antes de republicar aviso de consulta (R4-691-18/21/24/25)', () => {
  const consultaAviso = () => ({
    id: 'consulta-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', status: 'agendada',
    inicioEm: new Date('2026-12-20T13:00:00.000Z'), fimEm: new Date('2026-12-20T13:50:00.000Z'),
    timezone: 'America/Sao_Paulo', modalidade: 'presencial', local: 'Sala sintetica', titulo: 'Consulta sintetica',
    payload: { pacienteNome: 'Paciente Sintetico' }
  });
  const VERSAO_ATUAL = versaoAvisoConsulta(consultaAviso() as never, 'agendamento');
  const esperado = { consultaId: 'consulta-1', avisoConsulta: 'agendamento', versaoAviso: VERSAO_ATUAL };
  const conteudo = (versao: string) => Buffer.from(`cripto:${JSON.stringify({
    avisoConsulta: 'agendamento', versaoAviso: versao, assunto: 'Consulta agendada - OctaClin', texto: 'sintetico'
  })}`);
  type Registro = Record<string, unknown> & { id: string; status: string };
  let ordemCriacao = 0;
  const registro = (id: string, status: string, versao: string, chave?: string): Registro => ({
    id, tenantId: 'tenant-1', canalId: 'canal-1', status, chaveIdempotencia: chave,
    payload: { destino: 'sintetico@example.test', consultaId: 'consulta-1' },
    conteudoCriptografado: conteudo(versao),
    // R4-691-48: identidade indexada gravada na criação (consulta em claro, chave cega da versão).
    avisoConsultaId: 'consulta-1',
    chaveAvisoLogico: `chave:tenant-1:consulta-1:agendamento:${versao}`,
    criadoEm: new Date(Date.UTC(2026, 11, 1, 0, 0, (ordemCriacao += 1)))
  });
  /** Avaliação de FindOperator (Not, IsNull, In) como no PostgreSQL. */
  const casa = (valor: unknown, condicao: unknown): boolean => {
    if (condicao instanceof FindOperator) {
      if (condicao.type === 'not') return !casa(valor, condicao.value);
      if (condicao.type === 'isNull') return valor == null;
      if (condicao.type === 'in') return (condicao.value as unknown as unknown[]).includes(valor);
      throw new Error(`Operador não simulado: ${condicao.type}`);
    }
    return valor === condicao;
  };

  /** Repositório de mensagens com transição condicional como no PostgreSQL. */
  function montar(
    registros: Registro[],
    opcoes: { consulta?: Record<string, unknown> | null; template?: Record<string, unknown> } = {}
  ) {
    const { servico, repositorios, gerenciador } = criarServico({});
    const consulta = opcoes.consulta === undefined ? consultaAviso() : opcoes.consulta;
    const repoConsulta = { findOne: jest.fn(async () => consulta) };
    const repoTemplate = { findOne: jest.fn(async () => opcoes.template ?? null) };
    const original = gerenciador.getRepository.getMockImplementation()!;
    gerenciador.getRepository.mockImplementation((entidade: { name: string }) => {
      if (entidade === AgendaConsultaOrm) return repoConsulta as never;
      if (entidade === TemplateMensagemOrm && opcoes.template) return repoTemplate as never;
      return original(entidade);
    });
    repositorios.mensagem.findOne.mockImplementation(async (consulta: { where: Record<string, unknown> }) =>
      registros.find((item) => consulta.where.tenantId === 'tenant-1' && (
        consulta.where.id ? item.id === consulta.where.id : item.chaveIdempotencia === consulta.where.chaveIdempotencia
      )) ?? null);
    // R4-691-48: última saída do aviso por consulta e canal, pelas colunas indexadas (sem JSONB).
    (repositorios.mensagem.find as jest.Mock).mockImplementation(async (consulta: {
      where: Record<string, unknown> | Record<string, unknown>[]; order?: Record<string, unknown>; take?: number
    }) => {
      const clausulas = Array.isArray(consulta.where) ? consulta.where : [consulta.where];
      const achadas = registros
        .filter((item) => clausulas.some((clausula) => Object.entries(clausula).every(([campo, valor]) => casa(item[campo], valor))))
        .sort((a, b) => {
          // Ordem do ORM: tentativa externa, confirmação e criação, todas decrescentes com nulos por último.
          for (const campo of Object.keys(consulta.order ?? { criadoEm: 'DESC' })) {
            const va = (a[campo] as Date | undefined)?.getTime() ?? -Infinity;
            const vb = (b[campo] as Date | undefined)?.getTime() ?? -Infinity;
            if (va !== vb) return vb - va;
          }
          return 0;
        });
      return consulta.take ? achadas.slice(0, consulta.take) : achadas;
    });
    (repositorios.mensagem.update as jest.Mock).mockImplementation(async (criterio: { id: string; status: { _value: string[] } }, valores: Record<string, unknown>) => {
      const alvo = registros.find((item) => item.id === criterio.id);
      if (!alvo || !criterio.status._value.includes(alvo.status)) return { affected: 0 };
      // IsNull() na marca de tentativa externa, como no PostgreSQL.
      if ('tentativaExternaEm' in criterio && alvo.tentativaExternaEm) return { affected: 0 };
      Object.assign(alvo, valores);
      return { affected: 1 };
    });
    return { servico, repositorios, repoConsulta, repoTemplate };
  }
  const conferir = (servico: ReturnType<typeof criarServico>['servico']) =>
    servico.conferirMensagemParaRepublicar('tenant-1', 'mensagem-1', esperado);

  it('conteúdo igual e status reivindicável: republica o mesmo id, sem alterar a mensagem', async () => {
    const { servico, repositorios } = montar([registro('mensagem-1', 'falhou', VERSAO_ATUAL)]);
    await expect(conferir(servico)).resolves.toEqual({ decisao: 'republicar', mensagemId: 'mensagem-1', situacao: 'falhou' });
    expect(repositorios.mensagem.update).not.toHaveBeenCalled();
  });

  it('R4-691-32: conteúdo igual distingue mensagem ainda pendente de mensagem em falha', async () => {
    await expect(conferir(montar([registro('mensagem-1', 'pendente', VERSAO_ATUAL)]).servico))
      .resolves.toEqual({ decisao: 'republicar', mensagemId: 'mensagem-1', situacao: 'pendente' });
    await expect(conferir(montar([registro('mensagem-1', 'falhou', VERSAO_ATUAL)]).servico))
      .resolves.toEqual({ decisao: 'republicar', mensagemId: 'mensagem-1', situacao: 'falhou' });
  });

  it('R4-691-24: conteúdo igual mas cancelado pelo worker (A → B → A): substitui a partir do id cancelado', async () => {
    const original = registro('mensagem-1', 'cancelado', VERSAO_ATUAL);
    const { servico } = montar([original]);
    await expect(conferir(servico)).resolves.toEqual({ decisao: 'substituir', mensagemId: 'mensagem-1' });
  });

  it('R4-691-24: conteúdo igual em processamento ou já enviado: em_envio e enviada, sem republicar', async () => {
    await expect(conferir(montar([registro('mensagem-1', 'processando', VERSAO_ATUAL)]).servico))
      .resolves.toEqual({ decisao: 'em_envio', mensagemId: 'mensagem-1' });
    await expect(conferir(montar([registro('mensagem-1', 'enviado', VERSAO_ATUAL)]).servico))
      .resolves.toEqual({ decisao: 'enviada', mensagemId: 'mensagem-1' });
  });

  it('versão divergente e ainda não enviada: cancela com conteudo_obsoleto e pede substituição', async () => {
    const original = registro('mensagem-1', 'falhou', 'b'.repeat(64));
    const { servico } = montar([original]);
    await expect(conferir(servico)).resolves.toEqual({ decisao: 'substituir', mensagemId: 'mensagem-1' });
    expect(original).toEqual(expect.objectContaining({ status: 'cancelado', erro: 'conteudo_obsoleto' }));
  });

  describe('R4-691-36: caminho automático preserva a falha de entrega', () => {
    const conferirAutomatico = (servico: ReturnType<typeof criarServico>['servico']) =>
      servico.conferirMensagemParaRepublicar('tenant-1', 'mensagem-1', esperado, undefined, { preservarFalha: true });

    it('divergente em falha: não cancela nem pede substituto (falha_preservada)', async () => {
      const original = registro('mensagem-1', 'falhou', 'b'.repeat(64));
      const { servico } = montar([original]);
      await expect(conferirAutomatico(servico)).resolves.toEqual({ decisao: 'falha_preservada', mensagemId: 'mensagem-1' });
      expect(original.status).toBe('falhou');
    });

    it('divergente ainda pendente (nunca tentou): cancela e substitui também no automático', async () => {
      const original = registro('mensagem-1', 'pendente', 'b'.repeat(64));
      const { servico } = montar([original]);
      await expect(conferirAutomatico(servico)).resolves.toEqual({ decisao: 'substituir', mensagemId: 'mensagem-1' });
      expect(original).toEqual(expect.objectContaining({ status: 'cancelado', erro: 'conteudo_obsoleto' }));
    });

    it('divergente suprimido pelo worker (cancelado): substituição automática continua', async () => {
      const { servico } = montar([registro('mensagem-1', 'cancelado', 'b'.repeat(64))]);
      await expect(conferirAutomatico(servico)).resolves.toEqual({ decisao: 'substituir', mensagemId: 'mensagem-1' });
    });

    describe('R4-691-38: a marca de tentativa externa protege o elo mesmo depois de suprimido', () => {
      const tentou = (item: Registro) => Object.assign(item, { tentativaExternaEm: new Date('2026-12-12T10:00:00.000Z') });

      it('divergente cancelado pelo worker depois de uma tentativa em falha: falha_preservada, sem substituto', async () => {
        const original = tentou(registro('mensagem-1', 'cancelado', 'b'.repeat(64)));
        const { servico } = montar([original]);
        await expect(conferirAutomatico(servico)).resolves.toEqual({ decisao: 'falha_preservada', mensagemId: 'mensagem-1' });
        expect(original.status).toBe('cancelado');
      });

      it('conteúdo igual cancelado depois de uma tentativa (A → B → A): falha_preservada', async () => {
        const { servico } = montar([tentou(registro('mensagem-1', 'cancelado', VERSAO_ATUAL))]);
        await expect(conferirAutomatico(servico)).resolves.toEqual({ decisao: 'falha_preservada', mensagemId: 'mensagem-1' });
      });

      it('divergente pendente que já tentou sair: não cancela nem substitui', async () => {
        const original = tentou(registro('mensagem-1', 'pendente', 'b'.repeat(64)));
        const { servico } = montar([original]);
        await expect(conferirAutomatico(servico)).resolves.toEqual({ decisao: 'falha_preservada', mensagemId: 'mensagem-1' });
        expect(original.status).toBe('pendente');
      });

      it('elo intermediário: substituto suprimido depois de tentar também é preservado', async () => {
        const original = registro('mensagem-1', 'cancelado', 'b'.repeat(64));
        const substituto = tentou(registro('mensagem-2', 'cancelado', 'c'.repeat(64), chaveMensagemSubstituta('mensagem-1')));
        const { servico } = montar([original, substituto]);
        await expect(conferirAutomatico(servico)).resolves.toEqual({ decisao: 'falha_preservada', mensagemId: 'mensagem-2' });
      });

      it('controle: elo que tentou mas já tem substituto segue a cadeia', async () => {
        const original = tentou(registro('mensagem-1', 'cancelado', 'b'.repeat(64)));
        const substituto = registro('mensagem-2', 'pendente', VERSAO_ATUAL, chaveMensagemSubstituta('mensagem-1'));
        const { servico } = montar([original, substituto]);
        await expect(conferirAutomatico(servico)).resolves.toEqual({ decisao: 'republicar', mensagemId: 'mensagem-2', situacao: 'pendente' });
      });

      describe('R4-691-39: aviso já enviado não ganha outro envio no caminho automático', () => {
        it('divergente enviado sem sucessor: enviada, sem cancelar nem pedir substituto', async () => {
          const enviado = tentou(registro('mensagem-1', 'enviado', 'b'.repeat(64)));
          const { servico, repositorios } = montar([enviado]);
          await expect(conferirAutomatico(servico)).resolves.toEqual({ decisao: 'enviada', mensagemId: 'mensagem-1' });
          expect(enviado.status).toBe('enviado');
          expect(repositorios.mensagem.update).toHaveBeenCalledTimes(1);
        });

        it('fim de cadeia: substituto já enviado com conteúdo divergente também é preservado', async () => {
          const original = registro('mensagem-1', 'cancelado', 'b'.repeat(64));
          const substituto = tentou(registro('mensagem-2', 'enviado', 'c'.repeat(64), chaveMensagemSubstituta('mensagem-1')));
          await expect(conferirAutomatico(montar([original, substituto]).servico))
            .resolves.toEqual({ decisao: 'enviada', mensagemId: 'mensagem-2' });
        });

        describe('residual: elo anterior entregue e sucessor suprimido antes de enviar', () => {
          const cadeia = (statusSucessor: string) => {
            const t1 = tentou(registro('mensagem-1', 'enviado', 'a'.repeat(64)));
            const t2 = registro('mensagem-2', statusSucessor, 'b'.repeat(64), chaveMensagemSubstituta('mensagem-1'));
            return { t1, t2 };
          };
          const automaticoDe = (servico: ReturnType<typeof criarServico>['servico'], id: string) =>
            servico.conferirMensagemParaRepublicar('tenant-1', id, esperado, undefined, { preservarFalha: true });

          it('conferência que começa no sucessor suprimido: enviada com o elo entregue, sem novo id', async () => {
            const { t1, t2 } = cadeia('cancelado');
            await expect(automaticoDe(montar([t1, t2]).servico, 'mensagem-2'))
              .resolves.toEqual({ decisao: 'entrega_anterior', mensagemId: 'mensagem-2', entregueId: 'mensagem-1' });
          });

          it('conferência que começa no elo entregue e segue o sucessor suprimido: enviada', async () => {
            const { t1, t2 } = cadeia('cancelado');
            await expect(automaticoDe(montar([t1, t2]).servico, 'mensagem-1'))
              .resolves.toEqual({ decisao: 'entrega_anterior', mensagemId: 'mensagem-2', entregueId: 'mensagem-1' });
          });

          it('sucessor divergente ainda pendente: não pede outro id', async () => {
            const { t1, t2 } = cadeia('pendente');
            await expect(automaticoDe(montar([t1, t2]).servico, 'mensagem-2'))
              .resolves.toEqual({ decisao: 'entrega_anterior', mensagemId: 'mensagem-2', entregueId: 'mensagem-1' });
          });

          describe('R4-691-39 (rodada 21): elo inicial ausente no histórico', () => {
            it('início ausente com sucessor suprimido: não autoriza outro id', async () => {
              const t1 = tentou(registro('mensagem-1', 'enviado', 'a'.repeat(64)));
              const t3 = registro('mensagem-3', 'cancelado', 'b'.repeat(64), chaveMensagemSubstituta('mensagem-2'));
              await expect(automaticoDe(montar([t1, t3]).servico, 'mensagem-2'))
                .resolves.toEqual({ decisao: 'falha_preservada', mensagemId: 'mensagem-3' });
            });

            it('início ausente sem sucessor: não autoriza outro id', async () => {
              await expect(automaticoDe(montar([]).servico, 'mensagem-2'))
                .resolves.toEqual({ decisao: 'falha_preservada', mensagemId: 'mensagem-2' });
            });

            it('controle: início presente sem antecessor e sem saída: substituição automática continua', async () => {
              await expect(automaticoDe(montar([registro('mensagem-1', 'cancelado', 'a'.repeat(64))]).servico, 'mensagem-1'))
                .resolves.toEqual({ decisao: 'substituir', mensagemId: 'mensagem-1' });
            });

            it('controle: o explícito mantém a recuperação de original ausente (R4-691-27)', async () => {
              await expect(montar([]).servico.conferirMensagemParaRepublicar('tenant-1', 'mensagem-2', esperado))
                .resolves.toEqual({ decisao: 'substituir', mensagemId: 'mensagem-2' });
            });
          });

          describe('R4-691-39 (rodada 22): lacuna depois do elo do resumo', () => {
            it('T2 ausente e T3 já entregue: o automático reconhece a entrega do aviso lógico', async () => {
              const t1 = registro('mensagem-1', 'cancelado', 'a'.repeat(64));
              const t3 = tentou(registro('mensagem-3', 'enviado', VERSAO_ATUAL, chaveMensagemSubstituta('mensagem-2')));
              await expect(automaticoDe(montar([t1, t3]).servico, 'mensagem-1'))
                .resolves.toEqual({ decisao: 'entrega_anterior', mensagemId: 'mensagem-1', entregueId: 'mensagem-3' });
            });

            it('controle: entrega em outro canal não conta', async () => {
              const t1 = registro('mensagem-1', 'cancelado', 'a'.repeat(64));
              const outroCanal = { ...tentou(registro('mensagem-9', 'enviado', VERSAO_ATUAL)), canalId: 'canal-2' };
              await expect(automaticoDe(montar([t1, outroCanal]).servico, 'mensagem-1'))
                .resolves.toEqual({ decisao: 'substituir', mensagemId: 'mensagem-1' });
            });

            it('controle: entrega de outra versão do aviso (outro aviso lógico) não conta', async () => {
              const t1 = registro('mensagem-1', 'cancelado', 'a'.repeat(64));
              const antigo = tentou(registro('mensagem-9', 'enviado', 'c'.repeat(64)));
              await expect(automaticoDe(montar([t1, antigo]).servico, 'mensagem-1'))
                .resolves.toEqual({ decisao: 'substituir', mensagemId: 'mensagem-1' });
            });

            it('controle: o explícito não consulta o aviso lógico e substitui', async () => {
              const t1 = registro('mensagem-1', 'cancelado', 'a'.repeat(64));
              const t3 = tentou(registro('mensagem-3', 'enviado', VERSAO_ATUAL, chaveMensagemSubstituta('mensagem-2')));
              await expect(montar([t1, t3]).servico.conferirMensagemParaRepublicar('tenant-1', 'mensagem-1', esperado))
                .resolves.toEqual({ decisao: 'substituir', mensagemId: 'mensagem-1' });
            });
          });

          describe('R4-691-39/48 (rodada 23): última saída do aviso lógico, indexada', () => {
            it('corrida: T3 explícito entregue depois da busca negativa; T4 automático igual e pendente não é republicado', async () => {
              const t3 = { ...tentou(registro('mensagem-3', 'enviado', VERSAO_ATUAL)), reenvioExplicito: true };
              const t4 = registro('mensagem-4', 'pendente', VERSAO_ATUAL, chaveMensagemSubstituta('mensagem-1'));
              const t1 = registro('mensagem-1', 'cancelado', 'a'.repeat(64));
              await expect(automaticoDe(montar([t1, t3, t4]).servico, 'mensagem-4'))
                .resolves.toEqual({ decisao: 'entrega_anterior', mensagemId: 'mensagem-4', entregueId: 'mensagem-3' });
              expect(t4.status).toBe('pendente');
            });

            it('mesma corrida com T4 em falha: também não republica no automático', async () => {
              const t3 = tentou(registro('mensagem-3', 'enviado', VERSAO_ATUAL));
              const t4 = registro('mensagem-4', 'falhou', VERSAO_ATUAL);
              await expect(automaticoDe(montar([t3, t4]).servico, 'mensagem-4'))
                .resolves.toEqual({ decisao: 'entrega_anterior', mensagemId: 'mensagem-4', entregueId: 'mensagem-3' });
            });

            it('controle: o explícito republica T4 mesmo com T3 entregue', async () => {
              const t3 = tentou(registro('mensagem-3', 'enviado', VERSAO_ATUAL));
              const t4 = registro('mensagem-4', 'falhou', VERSAO_ATUAL);
              await expect(montar([t3, t4]).servico.conferirMensagemParaRepublicar('tenant-1', 'mensagem-4', esperado))
                .resolves.toEqual({ decisao: 'republicar', mensagemId: 'mensagem-4', situacao: 'falhou' });
            });

            it('T3 com tentativa externa sem confirmação: o automático não republica nem substitui T4 (falha_preservada)', async () => {
              const t3 = tentou(registro('mensagem-3', 'falhou', VERSAO_ATUAL));
              const t4 = registro('mensagem-4', 'pendente', VERSAO_ATUAL);
              await expect(automaticoDe(montar([t3, t4]).servico, 'mensagem-4'))
                .resolves.toEqual({ decisao: 'falha_preservada', mensagemId: 'mensagem-4' });
              const t4Cancelado = registro('mensagem-5', 'cancelado', VERSAO_ATUAL);
              const t3b = tentou(registro('mensagem-6', 'falhou', VERSAO_ATUAL));
              await expect(automaticoDe(montar([t4Cancelado, t3b]).servico, 'mensagem-5'))
                .resolves.toEqual({ decisao: 'falha_preservada', mensagemId: 'mensagem-5' });
            });

            it('A → B → A: a entrega mais recente é de outra versão; o aviso A volta a sair', async () => {
              const a1 = tentou(registro('mensagem-1', 'enviado', VERSAO_ATUAL));
              const b = tentou(registro('mensagem-2', 'enviado', 'b'.repeat(64)));
              const a2 = registro('mensagem-3', 'pendente', VERSAO_ATUAL);
              await expect(automaticoDe(montar([a1, b, a2]).servico, 'mensagem-3'))
                .resolves.toEqual({ decisao: 'republicar', mensagemId: 'mensagem-3', situacao: 'pendente' });
            });

            it('R4-691-50: a última saída é a da tentativa mais recente, não a da criação mais recente', async () => {
              // A criado antes, saiu depois (fila atrasada); B criado depois, saiu antes.
              const a = { ...registro('mensagem-1', 'enviado', VERSAO_ATUAL), tentativaExternaEm: new Date('2026-12-12T11:00:00.000Z') };
              const b = { ...registro('mensagem-2', 'enviado', 'b'.repeat(64)), tentativaExternaEm: new Date('2026-12-12T10:00:00.000Z') };
              const a2 = registro('mensagem-3', 'pendente', VERSAO_ATUAL);
              await expect(automaticoDe(montar([a, b, a2]).servico, 'mensagem-3'))
                .resolves.toEqual({ decisao: 'entrega_anterior', mensagemId: 'mensagem-3', entregueId: 'mensagem-1' });
            });

            it('R4-691-50 (rodada 25): entrega confirmada sem marca de tentativa vence tentativa mais antiga de outra linha', async () => {
              // A: enviado às 12h sem tentativa gravada (formato antigo). B: outra versão, tentou às 10h e falhou.
              const a = { ...registro('mensagem-1', 'enviado', VERSAO_ATUAL), enviadoEm: new Date('2026-12-12T12:00:00.000Z') };
              const b = { ...registro('mensagem-2', 'falhou', 'b'.repeat(64)), tentativaExternaEm: new Date('2026-12-12T10:00:00.000Z') };
              const a2 = registro('mensagem-3', 'pendente', VERSAO_ATUAL);
              await expect(automaticoDe(montar([a, b, a2]).servico, 'mensagem-3'))
                .resolves.toEqual({ decisao: 'entrega_anterior', mensagemId: 'mensagem-3', entregueId: 'mensagem-1' });
            });

            it('a busca usa as colunas indexadas e nunca o JSONB do payload', async () => {
              const t3 = tentou(registro('mensagem-3', 'enviado', VERSAO_ATUAL));
              const t4 = registro('mensagem-4', 'pendente', VERSAO_ATUAL);
              const { servico, repositorios } = montar([t3, t4]);
              await automaticoDe(servico, 'mensagem-4');
              const chamadas = (repositorios.mensagem.find as jest.Mock).mock.calls.map(([consulta]) => consulta);
              expect(chamadas.length).toBeGreaterThan(0);
              for (const consulta of chamadas) {
                expect(JSON.stringify(consulta.where)).not.toContain('payload');
                for (const clausula of Array.isArray(consulta.where) ? consulta.where : [consulta.where]) {
                  expect(clausula).toEqual(expect.objectContaining({ tenantId: 'tenant-1', avisoConsultaId: 'consulta-1', canalId: 'canal-1' }));
                }
                // Lote limitado por consulta e canal; a ordem efetiva (tentativa ou envio) é aplicada sobre ele.
                expect(consulta.take).toBeLessThanOrEqual(200);
              }
            });
          });

          describe('R4-691-47 (rodada 22): elo enviado divergente com busca inconclusiva', () => {
            it('início ausente e T3 enviado divergente: enviada (T3), sem falha no resumo', async () => {
              const t3 = tentou(registro('mensagem-3', 'enviado', 'b'.repeat(64), chaveMensagemSubstituta('mensagem-2')));
              await expect(automaticoDe(montar([t3]).servico, 'mensagem-2'))
                .resolves.toEqual({ decisao: 'enviada', mensagemId: 'mensagem-3' });
            });

            it('cadeia acima do limite com o último elo enviado divergente: enviada', async () => {
              const elos: Registro[] = [registro('mensagem-1', 'cancelado', 'a'.repeat(64))];
              for (let indice = 2; indice <= 23; indice += 1) {
                elos.push(registro(`mensagem-${indice}`, 'cancelado', 'b'.repeat(64), chaveMensagemSubstituta(`mensagem-${indice - 1}`)));
              }
              Object.assign(elos[22], { status: 'enviado', tentativaExternaEm: new Date('2026-07-20T10:00:00.000Z') });
              await expect(automaticoDe(montar(elos).servico, 'mensagem-23'))
                .resolves.toEqual({ decisao: 'enviada', mensagemId: 'mensagem-23' });
            });
          });

          it('R4-691-47: o próprio elo atual já entregue prevalece sobre a entrega do antecessor', async () => {
            const t1 = tentou(registro('mensagem-1', 'enviado', 'a'.repeat(64)));
            const t2 = tentou(registro('mensagem-2', 'enviado', 'b'.repeat(64), chaveMensagemSubstituta('mensagem-1')));
            await expect(automaticoDe(montar([t1, t2]).servico, 'mensagem-2'))
              .resolves.toEqual({ decisao: 'enviada', mensagemId: 'mensagem-2' });
            await expect(automaticoDe(montar([t1, t2]).servico, 'mensagem-1'))
              .resolves.toEqual({ decisao: 'enviada', mensagemId: 'mensagem-2' });
          });

          describe('R4-691-39 (rodada 20): cadeia mais longa que o limite de busca', () => {
            const cadeiaLonga = (total: number) => {
              const elos: Registro[] = [tentou(registro('mensagem-1', 'enviado', 'a'.repeat(64)))];
              for (let indice = 2; indice <= total; indice += 1) {
                elos.push(registro(`mensagem-${indice}`, 'cancelado', 'b'.repeat(64), chaveMensagemSubstituta(`mensagem-${indice - 1}`)));
              }
              return elos;
            };

            it('busca inconclusiva no automático: não autoriza outro id', async () => {
              await expect(automaticoDe(montar(cadeiaLonga(23)).servico, 'mensagem-23'))
                .resolves.toEqual({ decisao: 'falha_preservada', mensagemId: 'mensagem-23' });
            });

            it('controle: dentro do limite, encontra a entrega', async () => {
              await expect(automaticoDe(montar(cadeiaLonga(10)).servico, 'mensagem-10'))
                .resolves.toEqual({ decisao: 'entrega_anterior', mensagemId: 'mensagem-10', entregueId: 'mensagem-1' });
            });

            it('controle: o explícito continua substituindo', async () => {
              await expect(montar(cadeiaLonga(23)).servico.conferirMensagemParaRepublicar('tenant-1', 'mensagem-23', esperado))
                .resolves.toEqual({ decisao: 'substituir', mensagemId: 'mensagem-23' });
            });
          });

          it('controle: nenhum elo saiu (suprimidos antes de enviar): substituição automática continua', async () => {
            const t1 = registro('mensagem-1', 'cancelado', 'a'.repeat(64));
            const t2 = registro('mensagem-2', 'cancelado', 'b'.repeat(64), chaveMensagemSubstituta('mensagem-1'));
            await expect(automaticoDe(montar([t1, t2]).servico, 'mensagem-2'))
              .resolves.toEqual({ decisao: 'substituir', mensagemId: 'mensagem-2' });
          });

          it('controle: o reprocessamento explícito ainda pode reenviar', async () => {
            const { t1, t2 } = cadeia('cancelado');
            await expect(montar([t1, t2]).servico.conferirMensagemParaRepublicar('tenant-1', 'mensagem-2', esperado))
              .resolves.toEqual({ decisao: 'substituir', mensagemId: 'mensagem-2' });
          });
        });

        it('política do explícito (inalterada): divergente enviado sem sucessor pede substituto', async () => {
          const enviado = tentou(registro('mensagem-1', 'enviado', 'b'.repeat(64)));
          await expect(conferir(montar([enviado]).servico)).resolves.toEqual({ decisao: 'substituir', mensagemId: 'mensagem-1' });
        });
      });

      it('controle: o reprocessamento explícito substitui o elo que tentou', async () => {
        const original = tentou(registro('mensagem-1', 'cancelado', 'b'.repeat(64)));
        await expect(conferir(montar([original]).servico)).resolves.toEqual({ decisao: 'substituir', mensagemId: 'mensagem-1' });
        const emFalha = tentou(registro('mensagem-1', 'falhou', 'b'.repeat(64)));
        await expect(conferir(montar([emFalha]).servico)).resolves.toEqual({ decisao: 'substituir', mensagemId: 'mensagem-1' });
        expect(emFalha.status).toBe('cancelado');
      });
    });
  });

  it('R4-691-21: divergente e o worker reivindicou primeiro: em_envio, sem cancelar', async () => {
    const original = registro('mensagem-1', 'processando', 'b'.repeat(64));
    const { servico } = montar([original]);
    await expect(conferir(servico)).resolves.toEqual({ decisao: 'em_envio', mensagemId: 'mensagem-1' });
    expect(original.status).toBe('processando');
  });

  it('R4-691-21/24: substituto já existente é seguido na cadeia, em vez de criar outro', async () => {
    const original = registro('mensagem-1', 'cancelado', 'b'.repeat(64));
    const substituto = registro('mensagem-2', 'pendente', VERSAO_ATUAL, chaveMensagemSubstituta('mensagem-1'));
    const { servico } = montar([original, substituto]);
    await expect(conferir(servico)).resolves.toEqual({ decisao: 'republicar', mensagemId: 'mensagem-2', situacao: 'pendente' });
  });

  it('R4-691-24: substituto também obsoleto é cancelado e a substituição parte dele', async () => {
    const original = registro('mensagem-1', 'cancelado', 'b'.repeat(64));
    const substituto = registro('mensagem-2', 'falhou', 'c'.repeat(64), chaveMensagemSubstituta('mensagem-1'));
    const { servico } = montar([original, substituto]);
    await expect(conferir(servico)).resolves.toEqual({ decisao: 'substituir', mensagemId: 'mensagem-2' });
    expect(substituto.status).toBe('cancelado');
  });

  it('R4-691-27: original ausente com substituto existente segue o substituto', async () => {
    const substituto = registro('mensagem-2', 'pendente', VERSAO_ATUAL, chaveMensagemSubstituta('mensagem-1'));
    await expect(conferir(montar([substituto]).servico)).resolves.toEqual({ decisao: 'republicar', mensagemId: 'mensagem-2', situacao: 'pendente' });
  });

  it('R4-691-29: esperado de uma versão superada não cancela o aviso vigente nem segue a cadeia', async () => {
    const original = registro('mensagem-1', 'cancelado', 'b'.repeat(64));
    const vigente = registro('mensagem-2', 'pendente', 'c'.repeat(64), chaveMensagemSubstituta('mensagem-1'));
    const remarcada = { ...consultaAviso(), inicioEm: new Date('2026-12-21T13:00:00.000Z'), fimEm: new Date('2026-12-21T13:50:00.000Z') };
    const { servico, repositorios, repoConsulta } = montar([original, vigente], { consulta: remarcada });
    await expect(conferir(servico)).resolves.toEqual({ decisao: 'obsoleto', mensagemId: 'mensagem-1' });
    expect(vigente.status).toBe('pendente');
    expect(repositorios.mensagem.update).not.toHaveBeenCalled();
    expect(repoConsulta.findOne).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'consulta-1', tenantId: 'tenant-1' }, lock: { mode: 'pessimistic_read' }
    }));
  });

  it('R4-691-29: consulta ausente ou encerrada também torna o esperado obsoleto', async () => {
    await expect(conferir(montar([registro('mensagem-1', 'falhou', 'b'.repeat(64))], { consulta: null }).servico))
      .resolves.toEqual({ decisao: 'obsoleto', mensagemId: 'mensagem-1' });
    await expect(conferir(montar([registro('mensagem-1', 'falhou', 'b'.repeat(64))], { consulta: { ...consultaAviso(), status: 'cancelada' } }).servico))
      .resolves.toEqual({ decisao: 'obsoleto', mensagemId: 'mensagem-1' });
  });

  it('R4-691-29: revisão de template superada torna o esperado obsoleto; a vigente segue (controle)', async () => {
    const template = { id: 'template-1', canal: 'email', nome: 'Agendamento', conteudo: { assunto: 'novo' } };
    const comTemplate = (revisao: string) => ({ ...esperado, revisaoTemplate: revisao });
    const antigo = montar([registro('mensagem-1', 'falhou', 'b'.repeat(64))], { template });
    await expect(antigo.servico.conferirMensagemParaRepublicar('tenant-1', 'mensagem-1', comTemplate('r'.repeat(64)), 'template-1'))
      .resolves.toEqual({ decisao: 'obsoleto', mensagemId: 'mensagem-1' });
    expect(antigo.repositorios.mensagem.update).not.toHaveBeenCalled();
    expect(antigo.repoTemplate.findOne).toHaveBeenCalledWith(expect.objectContaining({ lock: { mode: 'pessimistic_read' } }));
    const atual = montar([registro('mensagem-1', 'falhou', 'b'.repeat(64))], { template });
    await expect(atual.servico.conferirMensagemParaRepublicar('tenant-1', 'mensagem-1', comTemplate(revisaoTemplateMensagem(template)), 'template-1'))
      .resolves.toEqual({ decisao: 'substituir', mensagemId: 'mensagem-1' });
  });

  it('mensagem ausente ou ilegível: pede substituição a partir dela', async () => {
    await expect(conferir(montar([]).servico)).resolves.toEqual({ decisao: 'substituir', mensagemId: 'mensagem-1' });
    const ilegivel = { ...registro('mensagem-1', 'falhou', ''), conteudoCriptografado: Buffer.from('cripto:{nao-json') };
    await expect(conferir(montar([ilegivel]).servico)).resolves.toEqual({ decisao: 'substituir', mensagemId: 'mensagem-1' });
  });

  it('R4-691-25: a listagem não devolve a versão do aviso nem a revisão do template', async () => {
    const mensagem = {
      ...registro('mensagem-1', 'enviado', VERSAO_ATUAL),
      conteudoCriptografado: Buffer.from(`cripto:${JSON.stringify({ texto: 'sintetico', versaoAviso: VERSAO_ATUAL, revisaoTemplate: 'r'.repeat(64) })}`)
    };
    const criptografia = { descriptografar: (valor: Buffer) => valor.toString('utf8').replace('cripto:', '') };
    const lida = comPayloadCompleto(mensagem as never, criptografia as never) as unknown as { payload: Record<string, unknown> };
    expect(lida.payload.texto).toBe('sintetico');
    expect(lida.payload).not.toHaveProperty('versaoAviso');
    expect(lida.payload).not.toHaveProperty('revisaoTemplate');
  });
});

describe('CV-04 fatia 2: criação de mensagem por worker respeita o ciclo de vida da ficha', () => {
  const contato = Buffer.from('cripto:{"email":"paciente@example.com","preferencias":{"email":true,"whatsapp":true,"canalPreferido":"qualquer","horarioPermitido":{"inicio":"00:00","fim":"23:59","timezone":"UTC"}}}');
  const base = (statusCicloVida: string | undefined) => ({
    canal: { id: 'canal-1', tenantId: 'tenant-1', tipo: 'email', ativo: true },
    template: { id: 'template-1', tenantId: 'tenant-1', canal: 'email', aprovado: true, codigoExterno: 'octaclin_inicial_material_nao_visualizado' },
    paciente: { statusCicloVida, id: 'paciente-1', tenantId: 'tenant-1', arquivadoEm: null, contatoCriptografado: contato },
    envio: { id: 'envio-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', status: 'enviado', visualizadoEm: null }
  });
  const entrada = { pacienteId: 'paciente-1', canalId: 'canal-1', templateId: 'template-1', payload: { destino: 'paciente@example.com' } };
  const travouFicha = (repositorios: ReturnType<typeof criarServico>['repositorios']) =>
    repositorios.paciente.findOne.mock.calls.some(([opcoes]) => opcoes.lock?.mode === 'pessimistic_read');

  it.each(['DELETION_PENDING', 'DELETED', 'ESTADO_DESCONHECIDO', undefined])('ficha %s: nenhum caminho de sistema grava mensagem nem outbox', async (estado) => {
    const { servico, repositorios } = criarServico(base(estado));
    await expect(servico.dispararMensagemSistema('tenant-1', entrada)).resolves.toBeNull();
    await expect(servico.enfileirarMensagemAutomacao('tenant-1', {
      ...entrada, intervaloMinimoHoras: 0, chaveIdempotencia: 'automacao:1'
    })).resolves.toEqual({ status: 'ignorada', motivo: 'ficha_indisponivel' });
    await servico.processarLembreteMaterialNaoVisualizado('tenant-1', { envioId: 'envio-1', chaveIdempotencia: 'material:1' });
    expect(repositorios.mensagem.save).not.toHaveBeenCalled();
    expect(repositorios.outbox.save).not.toHaveBeenCalled();
  });

  it.each(['ACTIVE', 'ARCHIVED', 'RETENTION_HELD'])('ficha %s: grava com a ficha travada em FOR SHARE', async (estado) => {
    for (const operar of [
      (s: ServicoComunicacoes) => s.dispararMensagemSistema('tenant-1', entrada),
      (s: ServicoComunicacoes) => s.enfileirarMensagemAutomacao('tenant-1', { ...entrada, intervaloMinimoHoras: 0, chaveIdempotencia: 'automacao:1' }),
      (s: ServicoComunicacoes) => s.processarLembreteMaterialNaoVisualizado('tenant-1', { envioId: 'envio-1', chaveIdempotencia: 'material:1' })
    ]) {
      const { servico, repositorios } = criarServico(base(estado));
      await operar(servico);
      expect(repositorios.mensagem.save).toHaveBeenCalled();
      expect(travouFicha(repositorios)).toBe(true);
    }
  });
});
