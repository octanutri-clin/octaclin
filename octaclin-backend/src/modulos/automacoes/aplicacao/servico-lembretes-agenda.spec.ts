import { Logger } from '@nestjs/common';
import { AgendaConsultaOrm } from '../../agenda/infraestrutura/agenda-consulta.orm';
import { PoliticaFollowupAgendaOrm } from '../../agenda/infraestrutura/politica-followup-agenda.orm';
import { CanalNotificacaoOrm } from '../../comunicacoes/infraestrutura/canal-notificacao.orm';
import { TemplateMensagemOrm } from '../../comunicacoes/infraestrutura/template-mensagem.orm';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { ServicoLembretesAgenda } from './servico-lembretes-agenda';

function criarRepositorioConsultas(dados: Record<string, unknown>) {
  return {
    find: jest.fn(async () => dados.consultas ?? []),
    findOne: jest.fn(async ({ where }: { where: { id: string } }) =>
      ((dados.consultas as Array<{ id: string }> | undefined) ?? []).find((consulta) => consulta.id === where.id) ?? null),
    update: jest.fn(async (_filtro: Record<string, unknown>, _alteracoes: Record<string, unknown>) => ({ affected: 1 }))
  };
}

function criarServico(dados: Record<string, unknown> = {}) {
  const repositorioConsultas = criarRepositorioConsultas(dados);
  const repositorioPacientes = {
    findOne: jest.fn(async ({ where }: { where: Record<string, unknown> }) => {
      const paciente = ((dados.pacientes as Record<string, unknown>[] | undefined) ?? []).find((item) =>
        Object.entries(where).every(([chave, valor]) => item[chave] === valor));
      return { id: where.id, statusCicloVida: 'ACTIVE', ...paciente };
    })
  };
  const gerenciador = {
    getRepository: jest.fn((entidade: { name: string }) => {
      if (entidade === AgendaConsultaOrm) return repositorioConsultas;
      if (entidade === PoliticaFollowupAgendaOrm) return { findOne: jest.fn(async () => dados.novoCalendario ?? null) };
      if (entidade === PacienteOrm) return repositorioPacientes;
      throw new Error(`Repositorio nao mapeado: ${entidade.name}`);
    })
  };
  const executorTenant = {
    executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
      operacao(gerenciador)
    )
  };
  const comunicacoes = {
    listarCanais: jest.fn(async () =>
      (dados.canais as CanalNotificacaoOrm[] | undefined) ?? [
        { id: 'canal-email', tipo: 'email', ativo: true, nome: 'Email' },
        { id: 'canal-whatsapp', tipo: 'whatsapp', ativo: true, nome: 'WhatsApp' }
      ]
    ),
    listarTemplates: jest.fn(async () =>
      (dados.templates as TemplateMensagemOrm[] | undefined) ?? [
        {
          id: 'template-email-lembrete',
          canal: 'email',
          aprovado: true,
          nome: 'Lembrete email',
          conteudo: { evento: 'agenda.consulta.lembrete' }
        },
        {
          id: 'template-whatsapp-lembrete',
          canal: 'whatsapp',
          aprovado: true,
          nome: 'Lembrete WhatsApp',
          codigoExterno: 'consulta_lembrete',
          conteudo: {
            evento: 'agenda.consulta.lembrete',
            idioma: 'pt_BR',
            parametros: ['nomePaciente', 'dataConsulta', 'horaConsulta']
          }
        }
      ]
    ),
    dispararMensagemSistema: jest.fn(async (_tenantId: string, entrada: { canalId: string }): Promise<{ id: string } | null> => ({
      id: entrada.canalId === 'canal-email' ? 'mensagem-email' : 'mensagem-whatsapp'
    })),
    publicarEventoNotificacao: jest.fn(async () => undefined)
  };
  const criptografia = {
    descriptografar: jest.fn((valor: Buffer) => valor.toString('utf8').replace('cripto:', ''))
  };

  return {
    servico: new ServicoLembretesAgenda(executorTenant as never, comunicacoes as never, criptografia as never),
    repositorioConsultas,
    repositorioPacientes,
    comunicacoes,
  };
}

describe('ServicoLembretesAgenda', () => {
  it('desliga o motor legado quando a clinica configura o novo calendario', async () => {
    const { servico, comunicacoes } = criarServico({ novoCalendario: { id: 'politica-1' } });
    await expect(servico.processarLembretesConsulta('tenant-1')).resolves.toEqual({ consultasAvaliadas: 0, lembretesProcessados: 0, lembretesIgnorados: 0 });
    expect(comunicacoes.dispararMensagemSistema).not.toHaveBeenCalled();
  });
  it('deve enviar um unico lembrete de consulta com idempotencia compativel com o novo calendario', async () => {
    const consulta = {
      id: 'consulta-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      titulo: 'Consulta - Ana Paula',
      inicioEm: new Date('2026-07-23T12:00:00.000Z'),
      fimEm: new Date('2026-07-23T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      status: 'agendada',
      notificacoes: {},
      payload: {
        pacienteNome: 'Ana Paula',
        profissionalNome: 'Dra Carla',
        emailContato: 'ana@example.com',
        whatsappContato: '5511992362080'
      }
    };
    const { servico, repositorioConsultas, comunicacoes } = criarServico({ consultas: [consulta] });

    const resultado = await servico.processarLembretesConsulta('tenant-1', new Date('2026-07-22T12:00:00.000Z'));

    expect(resultado).toEqual({ consultasAvaliadas: 1, lembretesProcessados: 1, lembretesIgnorados: 0 });
    expect(comunicacoes.dispararMensagemSistema).toHaveBeenCalledWith(
      'tenant-1',
      expect.objectContaining({
        canalId: 'canal-email',
        templateId: 'template-email-lembrete',
        chaveIdempotencia: `agenda-followup:consulta-1:${consulta.inicioEm.getTime()}:${consulta.inicioEm.getTime() - 86400000}`,
        payload: expect.objectContaining({
          destino: 'ana@example.com',
          evento: 'agenda.consulta.lembrete',
          texto: expect.stringContaining('lembrar que sua consulta esta agendada para 23/07/2026 as 09:00')
        })
      })
    );
    expect(comunicacoes.dispararMensagemSistema).toHaveBeenCalledTimes(1);
    expect(comunicacoes.publicarEventoNotificacao).toHaveBeenCalledWith('tenant-1', 'mensagem-email');
    expect(repositorioConsultas.update).toHaveBeenCalledWith(
      { id: 'consulta-1', tenantId: 'tenant-1' },
      expect.objectContaining({
        notificacoes: expect.objectContaining({
          lembrete24h: expect.objectContaining({
            status: 'processado',
            email: { status: 'pendente', mensagemId: 'mensagem-email' },
            whatsapp: { status: 'ignorado', motivo: 'outro_canal_selecionado' }
          })
        })
      })
    );
  });

  it('deve incluir o link da sala no lembrete de consulta online', async () => {
    const consulta = {
      id: 'consulta-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      titulo: 'Consulta - Ana Paula',
      inicioEm: new Date('2026-07-23T12:00:00.000Z'),
      fimEm: new Date('2026-07-23T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      status: 'agendada',
      modalidade: 'online',
      linkTeleconsulta: 'https://meet.google.com/abc-defg-hij',
      notificacoes: {},
      payload: { pacienteNome: 'Ana Paula', emailContato: 'ana@example.com' }
    };
    const { servico, comunicacoes } = criarServico({ consultas: [consulta] });

    await servico.processarLembretesConsulta('tenant-1', new Date('2026-07-22T12:00:00.000Z'));

    expect(comunicacoes.dispararMensagemSistema).toHaveBeenCalledWith(
      'tenant-1',
      expect.objectContaining({
        canalId: 'canal-email',
        payload: expect.objectContaining({
          modalidade: 'online',
          linkTeleconsulta: 'https://meet.google.com/abc-defg-hij',
          texto: expect.stringContaining('https://meet.google.com/abc-defg-hij')
        })
      })
    );
  });

  it('nao deve incluir link no lembrete quando a consulta e presencial', async () => {
    const consulta = {
      id: 'consulta-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      titulo: 'Consulta - Ana Paula',
      inicioEm: new Date('2026-07-23T12:00:00.000Z'),
      fimEm: new Date('2026-07-23T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      status: 'agendada',
      modalidade: 'presencial',
      linkTeleconsulta: 'https://meet.google.com/abc-defg-hij',
      notificacoes: {},
      payload: { pacienteNome: 'Ana Paula', emailContato: 'ana@example.com' }
    };
    const { servico, comunicacoes } = criarServico({ consultas: [consulta] });

    await servico.processarLembretesConsulta('tenant-1', new Date('2026-07-22T12:00:00.000Z'));

    expect(comunicacoes.dispararMensagemSistema).toHaveBeenCalledWith(
      'tenant-1',
      expect.objectContaining({
        canalId: 'canal-email',
        payload: expect.objectContaining({
          modalidade: 'presencial',
          texto: expect.not.stringContaining('meet.google.com')
        })
      })
    );
  });

  it.each([
    ['veio da ficha e foi removido de lá: não sai', { emailContatoConfirmado: 'ana@example.com', whatsappContatoConfirmado: '5511992362080' }, []],
    ['só o e-mail foi digitado à parte: sai para ele', { whatsappContatoConfirmado: '5511992362080' }, ['ana@example.com']],
    ['só o WhatsApp foi digitado à parte: sai para ele', { emailContatoConfirmado: 'ana@example.com' }, ['5511992362080']]
  ])('R4-788-22: contato guardado na consulta com a ficha sem contato; %s', async (_nome, confirmados, destinos) => {
    const consulta = {
      id: 'consulta-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', titulo: 'Consulta - Ana Paula',
      inicioEm: new Date('2026-07-23T12:00:00.000Z'), fimEm: new Date('2026-07-23T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo', status: 'agendada', notificacoes: {},
      payload: { pacienteNome: 'Ana Paula', emailContato: 'ana@example.com', whatsappContato: '5511992362080', ...confirmados }
    };
    const { servico, comunicacoes } = criarServico({ consultas: [consulta] });
    await servico.processarLembretesConsulta('tenant-1', new Date('2026-07-22T12:00:00.000Z'));
    const chamadas = comunicacoes.dispararMensagemSistema.mock.calls as unknown as Array<[string, { payload: { destino: string } }]>;
    expect(chamadas.map(([, { payload }]) => payload.destino)).toEqual(destinos);
  });

  it.each([
    ['da ficha', { contato: { email: 'ficha@example.com' } }, 'ficha@example.com', true],
    ['digitado na consulta', {}, 'ana@example.com', undefined]
  ])('R4-788-26: a mensagem registra se o contato é %s', async (_nome, dadosFicha: { contato?: object }, destino, destinoDaFicha) => {
    const consulta = {
      id: 'consulta-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', titulo: 'Consulta - Ana Paula',
      inicioEm: new Date('2026-07-23T12:00:00.000Z'), fimEm: new Date('2026-07-23T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo', status: 'agendada', notificacoes: {},
      payload: { pacienteNome: 'Ana Paula', emailContato: 'ana@example.com', emailContatoDigitado: true }
    };
    const { servico, comunicacoes } = criarServico({
      consultas: [consulta],
      pacientes: [{ id: 'paciente-1', tenantId: 'tenant-1', contatoCriptografado: dadosFicha.contato && Buffer.from(`cripto:${JSON.stringify(dadosFicha.contato)}`) }]
    });
    await servico.processarLembretesConsulta('tenant-1', new Date('2026-07-22T12:00:00.000Z'));
    const [[, { payload }]] = comunicacoes.dispararMensagemSistema.mock.calls as unknown as Array<[string, { payload: Record<string, unknown> }]>;
    expect([payload.destino, payload.destinoDaFicha]).toEqual([destino, destinoDaFicha]);
  });

  it('deve ignorar consulta com lembrete ja processado sem reenviar mensagens', async () => {
    const { servico, repositorioConsultas, comunicacoes } = criarServico({
      consultas: [
        {
          id: 'consulta-1',
          tenantId: 'tenant-1',
          pacienteId: 'paciente-1',
          titulo: 'Consulta - Ana Paula',
          inicioEm: new Date('2026-07-23T12:00:00.000Z'),
          fimEm: new Date('2026-07-23T13:00:00.000Z'),
          timezone: 'America/Sao_Paulo',
          status: 'agendada',
          notificacoes: { lembrete24h: { status: 'processado', processadoEm: '2026-07-22T11:00:00.000Z' } },
          payload: { pacienteNome: 'Ana Paula', emailContato: 'ana@example.com' }
        }
      ]
    });

    const resultado = await servico.processarLembretesConsulta('tenant-1', new Date('2026-07-22T12:00:00.000Z'));

    expect(resultado).toEqual({ consultasAvaliadas: 1, lembretesProcessados: 0, lembretesIgnorados: 1 });
    expect(comunicacoes.dispararMensagemSistema).not.toHaveBeenCalled();
    expect(repositorioConsultas.update).not.toHaveBeenCalled();
  });

  it('deve respeitar canal preferido do paciente quando houver contato disponivel', async () => {
    const consulta = {
      id: 'consulta-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      titulo: 'Consulta - Ana Paula',
      inicioEm: new Date('2026-07-23T12:00:00.000Z'),
      fimEm: new Date('2026-07-23T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      status: 'agendada',
      notificacoes: {},
      payload: {
        pacienteNome: 'Ana Paula',
        emailContato: 'ana@example.com',
        whatsappContato: '5511992362080'
      }
    };
    const { servico, repositorioConsultas, comunicacoes } = criarServico({
      consultas: [consulta],
      pacientes: [
        {
          id: 'paciente-1',
          tenantId: 'tenant-1',
          contatoCriptografado: Buffer.from(
            'cripto:{"email":"ana@example.com","whatsapp":"5511992362080","preferencias":{"email":true,"whatsapp":true,"canalPreferido":"whatsapp","horarioPermitido":{"inicio":"08:00","fim":"20:00","timezone":"America/Sao_Paulo"}}}'
          )
        }
      ]
    });

    await servico.processarLembretesConsulta('tenant-1', new Date('2026-07-22T12:00:00.000Z'));

    expect(comunicacoes.dispararMensagemSistema).toHaveBeenCalledTimes(1);
    expect(comunicacoes.dispararMensagemSistema).toHaveBeenCalledWith(
      'tenant-1',
      expect.objectContaining({
        canalId: 'canal-whatsapp',
        payload: expect.objectContaining({ destino: '5511992362080' })
      })
    );
    expect(repositorioConsultas.update).toHaveBeenCalledWith(
      { id: 'consulta-1', tenantId: 'tenant-1' },
      expect.objectContaining({
        notificacoes: expect.objectContaining({
          lembrete24h: expect.objectContaining({
            email: { status: 'ignorado', motivo: 'outro_canal_selecionado' },
            whatsapp: { status: 'pendente', mensagemId: 'mensagem-whatsapp' }
          })
        })
      })
    );
  });

  it('deve ignorar lembrete fora do horario permitido pelo paciente', async () => {
    const consulta = {
      id: 'consulta-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      titulo: 'Consulta - Ana Paula',
      inicioEm: new Date('2026-07-23T12:00:00.000Z'),
      fimEm: new Date('2026-07-23T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      status: 'agendada',
      notificacoes: {},
      payload: {
        pacienteNome: 'Ana Paula',
        emailContato: 'ana@example.com',
        whatsappContato: '5511992362080'
      }
    };
    const { servico, repositorioConsultas, comunicacoes } = criarServico({
      consultas: [consulta],
      pacientes: [
        {
          id: 'paciente-1',
          tenantId: 'tenant-1',
          contatoCriptografado: Buffer.from(
            'cripto:{"preferencias":{"email":true,"whatsapp":true,"canalPreferido":"qualquer","horarioPermitido":{"inicio":"13:00","fim":"18:00","timezone":"America/Sao_Paulo"}}}'
          )
        }
      ]
    });

    const resultado = await servico.processarLembretesConsulta('tenant-1', new Date('2026-07-22T12:00:00.000Z'));

    expect(resultado).toEqual({ consultasAvaliadas: 1, lembretesProcessados: 1, lembretesIgnorados: 0 });
    expect(comunicacoes.dispararMensagemSistema).not.toHaveBeenCalled();
    expect(repositorioConsultas.update).toHaveBeenCalledWith(
      { id: 'consulta-1', tenantId: 'tenant-1' },
      expect.objectContaining({
        notificacoes: expect.objectContaining({
          lembrete24h: expect.objectContaining({
            status: 'ignorado',
            motivo: 'fora_horario_preferido',
            email: { status: 'ignorado', motivo: 'fora_horario_preferido' },
            whatsapp: { status: 'ignorado', motivo: 'fora_horario_preferido' }
          })
        })
      })
    );
  });
});

describe('CV-04 fatia 2: lembrete legado respeita o ciclo de vida da ficha', () => {
  const AGORA = new Date('2026-07-22T12:00:00.000Z');
  const consulta = () => ({
    id: 'consulta-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', titulo: 'Consulta sintética',
    inicioEm: new Date('2026-07-23T12:00:00.000Z'), fimEm: new Date('2026-07-23T13:00:00.000Z'), timezone: 'America/Sao_Paulo',
    status: 'agendada', notificacoes: {}, payload: { emailContato: 'paciente@example.com' }
  });

  it.each(['DELETION_PENDING', 'DELETED', 'ESTADO_DESCONHECIDO', undefined])('ficha %s: não envia e não grava na consulta', async (statusCicloVida) => {
    const { servico, comunicacoes, repositorioConsultas } = criarServico({
      consultas: [consulta()], pacientes: [{ id: 'paciente-1', tenantId: 'tenant-1', statusCicloVida }]
    });
    comunicacoes.dispararMensagemSistema.mockResolvedValue(null);
    await expect(servico.processarLembretesConsulta('tenant-1', AGORA)).resolves.toEqual({
      consultasAvaliadas: 1, lembretesProcessados: 0, lembretesIgnorados: 1
    });
    expect(comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalled();
    expect(repositorioConsultas.update).not.toHaveBeenCalled();
  });

  it('a busca exclui no banco consultas de ficha bloqueada, para não ocupar o lote', async () => {
    const { servico, repositorioConsultas } = criarServico({ consultas: [] });
    await servico.processarLembretesConsulta('tenant-1', AGORA);
    const where = (repositorioConsultas.find.mock.calls as unknown as [{ where: { pacienteId: { type: string } } }][])[0][0].where;
    expect(where.pacienteId.type).toBe('raw');
  });

  it('R4-741-08: contato ilegível de um paciente não impede o lembrete da consulta seguinte', async () => {
    const { servico, comunicacoes } = criarServico({
      consultas: [{ ...consulta(), id: 'consulta-0', pacienteId: 'paciente-0' }, consulta()],
      pacientes: [{ id: 'paciente-0', tenantId: 'tenant-1', contatoCriptografado: { toString: () => { throw new Error('conteúdo ilegível'); } } }]
    });
    const aviso = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    await expect(servico.processarLembretesConsulta('tenant-1', AGORA)).resolves.toMatchObject({ consultasAvaliadas: 2, lembretesProcessados: 1 });
    expect(aviso).toHaveBeenCalledWith('Lembretes de agenda: 1 de 2 itens falharam nesta rodada (Error).');
    aviso.mockRestore();
    expect(comunicacoes.dispararMensagemSistema).toHaveBeenCalledTimes(1);
  });
});
