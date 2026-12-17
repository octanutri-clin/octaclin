import { ServicoWebhookWhatsapp } from './servico-webhook-whatsapp';
import { AgendaConsultaOrm } from '../../agenda/infraestrutura/agenda-consulta.orm';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { UsuarioOrm } from '../../usuarios/infraestrutura/usuario.orm';
import { CanalNotificacaoOrm } from '../infraestrutura/canal-notificacao.orm';
import { MensagemNotificacaoOrm } from '../infraestrutura/mensagem-notificacao.orm';

describe('ServicoWebhookWhatsapp', () => {
  function criarServico(
    mensagem?: Record<string, unknown>,
    opcoes?: {
      mensagemExistente?: boolean;
      contatoPaciente?: string;
      mensagensRecentes?: Array<{ pacienteId?: string; payload: Record<string, unknown> }>;
      consulta?: Record<string, unknown>;
      statusFicha?: string;
    }
  ) {
    const entidadeMensagem:
      | {
          id?: string;
          status: string;
          payload: Record<string, unknown>;
          erro?: string;
          statusEntregaWhatsapp?: string;
          statusEntregaAtualizadoEm?: Date;
        }
      | null = mensagem
      ? {
          id: 'mensagem-1',
          status: 'enviado',
          payload: mensagem
        }
      : null;
    // Estado no banco, separado da cópia em memória lida pelo webhook: permite simular a disputa
    // com o cancelamento feito pelo worker entre a leitura e a gravação.
    const linhaBanco = { status: entidadeMensagem?.status, erro: entidadeMensagem?.erro as string | undefined };

    const repositorioMensagens = {
      createQueryBuilder: jest.fn(() => ({
        where: jest.fn(() => ({
          getOne: jest.fn(async () => (opcoes?.mensagemExistente ? { id: 'mensagem-existente' } : entidadeMensagem))
        }))
      })),
      find: jest.fn(async () => opcoes?.mensagensRecentes ?? []),
      create: jest.fn((registro) => registro),
      save: jest.fn(async (registro) => registro),
      update: jest.fn(async (criterio: { status?: string }, valores: { status?: string; erro?: string }) => {
        if (criterio.status !== undefined && criterio.status !== linhaBanco.status) return { affected: 0 };
        if (valores.status !== undefined) linhaBanco.status = valores.status;
        if (valores.erro !== undefined) linhaBanco.erro = valores.erro;
        return { affected: 1 };
      })
    };
    const repositorioCanais = {
      find: jest.fn(async () => [
        {
          id: 'canal-whatsapp',
          tenantId: 'tenant-1',
          tipo: 'whatsapp',
          nome: 'WhatsApp',
          ativo: true,
          configuracao: { phoneNumberId: 'phone-1' }
        }
      ])
    };
    const repositorioPacientes = {
      find: jest.fn(async () => [
        {
          id: 'paciente-1',
          tenantId: 'tenant-1',
          contatoCriptografado: Buffer.from(opcoes?.contatoPaciente ?? '5511999999999'),
          statusCicloVida: opcoes?.statusFicha ?? 'ACTIVE'
        }
      ]),
      findOne: jest.fn(async () => ({ id: 'paciente-1', profissionalResponsavelId: 'profissional-ana', statusCicloVida: opcoes?.statusFicha ?? 'ACTIVE' }))
    };
    const repositorioConsultas = {
      findOne: jest.fn(async () => opcoes?.consulta ?? null),
      save: jest.fn(async (registro) => registro)
    };

    const fonteDados = {
      getRepository: jest.fn(() => ({
        find: jest.fn(async () => [{ id: 'tenant-1' }])
      }))
    };

    const criptografia = {
      criptografar: jest.fn((valor: string) => Buffer.from(valor, 'utf8')),
      descriptografar: jest.fn((valor: Buffer) => valor.toString())
    };

    const repositorioUsuarios = {
      find: jest.fn(async () => [
        { id: 'usuario-admin', role: 'SuperAdmin' },
        { id: 'usuario-ana', role: 'Professional' },
        { id: 'usuario-bruno', role: 'Professional' }
      ])
    };
    const repositorioProfissionais = {
      findOne: jest.fn(async () => ({ usuarioId: 'usuario-ana' }))
    };
    const notificacoesGravadas: Record<string, unknown>[] = [];
    const construtorInsercao: Record<string, jest.Mock> = {
      insert: jest.fn(() => construtorInsercao),
      into: jest.fn(() => construtorInsercao),
      values: jest.fn((linhas: Record<string, unknown>[]) => {
        notificacoesGravadas.push(...linhas);
        return construtorInsercao;
      }),
      orIgnore: jest.fn(() => construtorInsercao),
      execute: jest.fn(async () => ({ identifiers: notificacoesGravadas.map(() => ({ id: 'notificacao' })) }))
    };

    const executorTenant = {
      executar: jest.fn(async (_tenantId, operacao) =>
        operacao({
          getRepository: jest.fn((entidade) => {
            if (entidade === MensagemNotificacaoOrm) return repositorioMensagens;
            if (entidade === CanalNotificacaoOrm) return repositorioCanais;
            if (entidade === PacienteOrm) return repositorioPacientes;
            if (entidade === AgendaConsultaOrm) return repositorioConsultas;
            if (entidade === UsuarioOrm) return repositorioUsuarios;
            if (entidade === ProfissionalOrm) return repositorioProfissionais;
            return repositorioMensagens;
          }),
          createQueryBuilder: jest.fn(() => construtorInsercao)
        })
      )
    };

    return {
      servico: new ServicoWebhookWhatsapp(fonteDados as never, executorTenant as never, criptografia as never),
      entidadeMensagem,
      linhaBanco,
      repositorioMensagens,
      repositorioCanais,
      repositorioPacientes,
      repositorioConsultas,
      notificacoesGravadas,
      criptografia,
      executorTenant
    };
  }

  it('deve anexar o ultimo status Meta na mensagem correspondente', async () => {
    const { servico, entidadeMensagem, repositorioMensagens } = criarServico({
      resultadoEnvio: { idExterno: 'wamid-1' }
    });

    await expect(
      servico.registrarStatus([{ id: 'wamid-1', status: 'delivered', timestamp: '1780000000', recipient_id: '5511999999999' }])
    ).resolves.toEqual({ atualizados: 1, ignorados: 0 });

    expect(entidadeMensagem?.payload).toMatchObject({
      resultadoEnvio: { idExterno: 'wamid-1' },
      ultimoStatusMeta: {
        status: 'delivered',
        timestamp: '1780000000',
        recipientId: '5511999999999'
      }
    });
    expect(entidadeMensagem).toMatchObject({
      statusEntregaWhatsapp: 'delivered',
      statusEntregaAtualizadoEm: new Date(1780000000 * 1000)
    });
    expect(repositorioMensagens.update).toHaveBeenCalledWith({ id: 'mensagem-1' }, {
      payload: entidadeMensagem?.payload,
      statusEntregaWhatsapp: 'delivered',
      statusEntregaAtualizadoEm: new Date(1780000000 * 1000)
    });
    expect(repositorioMensagens.save).not.toHaveBeenCalled();
  });

  it('usa o instante do processamento como statusEntregaAtualizadoEm quando a Meta nao informa timestamp', async () => {
    const { servico, entidadeMensagem } = criarServico({ resultadoEnvio: { idExterno: 'wamid-1' } });
    const antesDoRegistro = Date.now();

    await servico.registrarStatus([{ id: 'wamid-1', status: 'sent' }]);

    expect(entidadeMensagem?.statusEntregaWhatsapp).toBe('sent');
    expect(entidadeMensagem?.statusEntregaAtualizadoEm?.getTime()).toBeGreaterThanOrEqual(antesDoRegistro);
  });

  it('deve marcar mensagem como falhou quando a Meta reportar failed', async () => {
    const { servico, entidadeMensagem } = criarServico({
      resultadoEnvio: { idExterno: 'wamid-1' }
    });

    await servico.registrarStatus([
      {
        id: 'wamid-1',
        status: 'failed',
        errors: [{ title: 'Telefone indisponivel' }]
      }
    ]);

    expect(entidadeMensagem?.status).toBe('falhou');
    expect(entidadeMensagem?.erro).toBe('Telefone indisponivel');
  });

  it('CV-02a (R4-684-13): failed tardio não desfaz o cancelamento por ficha em eliminação', async () => {
    const { servico, entidadeMensagem, linhaBanco } = criarServico({ resultadoEnvio: { idExterno: 'wamid-1' } });
    entidadeMensagem!.status = 'cancelado';
    entidadeMensagem!.erro = 'ficha_indisponivel';
    linhaBanco.status = 'cancelado';
    linhaBanco.erro = 'ficha_indisponivel';
    await servico.registrarStatus([{ id: 'wamid-1', status: 'failed', errors: [{ title: 'Falha sintetica' }] }]);
    expect(linhaBanco).toEqual({ status: 'cancelado', erro: 'ficha_indisponivel' });
    expect(entidadeMensagem?.status).toBe('cancelado');
    expect(entidadeMensagem?.statusEntregaWhatsapp).toBe('failed');
  });

  it('CV-02a (R4-684-13): failed tardio não sobrescreve cancelamento feito pelo worker depois da leitura', async () => {
    const { servico, linhaBanco, repositorioMensagens } = criarServico({ resultadoEnvio: { idExterno: 'wamid-1' } });
    // O worker cancela entre a leitura do webhook (que viu 'enviado') e a gravação do status.
    linhaBanco.status = 'cancelado';
    linhaBanco.erro = 'ficha_indisponivel';
    await servico.registrarStatus([{ id: 'wamid-1', status: 'failed', errors: [{ title: 'Falha sintetica' }] }]);
    expect(linhaBanco).toEqual({ status: 'cancelado', erro: 'ficha_indisponivel' });
    for (const [registro] of repositorioMensagens.save.mock.calls as unknown as Array<[Record<string, unknown>]>) {
      expect(registro.status).not.toBe('falhou');
    }
  });

  it('deve ignorar status sem mensagem correspondente', async () => {
    const { servico, repositorioMensagens } = criarServico();

    await expect(servico.registrarStatus([{ id: 'wamid-inexistente', status: 'read' }])).resolves.toEqual({
      atualizados: 0,
      ignorados: 1
    });
    expect(repositorioMensagens.save).not.toHaveBeenCalled();
  });

  it('deve persistir mensagem recebida do WhatsApp e associar paciente por contato', async () => {
    const { servico, repositorioMensagens } = criarServico();

    await expect(
      servico.registrarMensagensRecebidas([
        {
          phoneNumberId: 'phone-1',
          mensagem: {
            id: 'wamid-in-1',
            from: '5511999999999',
            timestamp: '1780000000',
            type: 'text',
            text: { body: 'Oi, preciso remarcar.' }
          }
        }
      ])
    ).resolves.toEqual({ criadas: 1, ignoradas: 0 });

    expect(repositorioMensagens.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-1',
        pacienteId: 'paciente-1',
        canalId: 'canal-whatsapp',
        status: 'recebido'
      })
    );

    // O roteamento fica em claro; o texto escrito pelo paciente, nao.
    const [[gravada]] = repositorioMensagens.save.mock.calls;
    expect(gravada.payload).toEqual({
      direcao: 'recebida',
      origem: 'whatsapp',
      idExterno: 'wamid-in-1',
      remetente: '5511999999999',
      phoneNumberId: 'phone-1',
      tipo: 'text',
      timestamp: '1780000000'
    });
    expect(gravada.payload).not.toHaveProperty('texto');
    expect(JSON.stringify(gravada.payload)).not.toContain('Oi, preciso remarcar.');
    expect(JSON.parse(gravada.conteudoCriptografado.toString('utf8'))).toEqual({
      texto: 'Oi, preciso remarcar.'
    });
    expect(repositorioMensagens.save).toHaveBeenCalledTimes(1);
  });

  it('deve ignorar mensagem recebida duplicada pelo id externo', async () => {
    const { servico, repositorioMensagens } = criarServico(undefined, { mensagemExistente: true });

    await expect(
      servico.registrarMensagensRecebidas([
        {
          phoneNumberId: 'phone-1',
          mensagem: { id: 'wamid-in-1', from: '5511999999999', type: 'text' }
        }
      ])
    ).resolves.toEqual({ criadas: 0, ignoradas: 1 });

    expect(repositorioMensagens.save).not.toHaveBeenCalled();
  });

  it('deve associar mensagem recebida ao paciente por envio WhatsApp anterior', async () => {
    const { servico, repositorioMensagens } = criarServico(undefined, {
      contatoPaciente: '5511888888888',
      mensagensRecentes: [
        {
          pacienteId: 'paciente-1',
          payload: { destino: '55 (11) 99999-9999' }
        }
      ]
    });

    await expect(
      servico.registrarMensagensRecebidas([
        {
          phoneNumberId: 'phone-1',
          mensagem: {
            id: 'wamid-in-2',
            from: '5511999999999',
            timestamp: '1780000001',
            type: 'text',
            text: { body: 'Obrigado.' }
          }
        }
      ])
    ).resolves.toEqual({ criadas: 1, ignoradas: 0 });

    expect(repositorioMensagens.create).toHaveBeenCalledWith(
      expect.objectContaining({ pacienteId: 'paciente-1', status: 'recebido' })
    );

    const [[gravada]] = repositorioMensagens.save.mock.calls;
    expect(gravada.payload).toEqual(
      expect.objectContaining({ idExterno: 'wamid-in-2', remetente: '5511999999999' })
    );
    expect(gravada.payload).not.toHaveProperty('texto');
    expect(JSON.parse(gravada.conteudoCriptografado.toString('utf8'))).toEqual({ texto: 'Obrigado.' });
  });

  it('deve marcar consulta como confirmada quando paciente responde confirmo ao lembrete', async () => {
    const consulta = {
      id: 'consulta-1',
      tenantId: 'tenant-1',
      status: 'agendada',
      inicioEm: new Date('2030-01-01T12:00:00Z'),
      notificacoes: { lembrete24h: { status: 'processado' } },
      payload: {}
    };
    const { servico, repositorioConsultas } = criarServico(undefined, {
      contatoPaciente: '5511888888888',
      consulta,
      mensagensRecentes: [
        {
          pacienteId: 'paciente-1',
          payload: {
            destino: '5511999999999',
            consultaId: 'consulta-1',
            evento: 'agenda.consulta.lembrete'
          }
        }
      ]
    });

    await expect(
      servico.registrarMensagensRecebidas([
        {
          phoneNumberId: 'phone-1',
          mensagem: {
            id: 'wamid-in-confirmacao',
            from: '5511999999999',
            timestamp: '1780000002',
            type: 'text',
            text: { body: 'Confirmo' }
          }
        }
      ])
    ).resolves.toEqual({ criadas: 1, ignoradas: 0 });

    expect(repositorioConsultas.findOne).toHaveBeenCalledWith({ where: { id: 'consulta-1', tenantId: 'tenant-1' } });
    expect(repositorioConsultas.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'consulta-1',
        notificacoes: expect.objectContaining({
          confirmacaoPaciente: expect.objectContaining({
            status: 'confirmada',
            origem: 'whatsapp',
            texto: 'Confirmo'
          })
        })
      })
    );
  });

  it('nao confirma uma consulta remarcada por resposta a follow-up do horario antigo', async () => {
    const { servico, repositorioConsultas } = criarServico(undefined, {
      contatoPaciente: '5511888888888',
      consulta: { id: 'consulta-1', tenantId: 'tenant-1', status: 'reagendada', inicioEm: new Date('2030-01-02T12:00:00Z'), notificacoes: {}, payload: {} },
      mensagensRecentes: [{ pacienteId: 'paciente-1', payload: { destino: '5511999999999', consultaId: 'consulta-1', consultaInicioEm: '2030-01-01T12:00:00.000Z', evento: 'agenda.consulta.followup' } }]
    });
    await servico.registrarMensagensRecebidas([{ phoneNumberId: 'phone-1', mensagem: { id: 'wamid-in-antigo', from: '5511999999999', timestamp: '1780000002', type: 'text', text: { body: 'Confirmo' } } }]);
    expect(repositorioConsultas.save).not.toHaveBeenCalled();
  });

  // CV-04 fatia 1 (decisão do proprietário, 2026-12-17): mensagem recebida que só casaria com ficha em
  // eliminação ou eliminada fica sem paciente (caixa geral) e não confirma consulta.
  describe('CV-04: ficha que não aceita escrita', () => {
    const recebida = (id: string, texto = 'Oi.') => [{ phoneNumberId: 'phone-1', mensagem: { id, from: '5511999999999', timestamp: '1780000003', type: 'text', text: { body: texto } } }];

    it.each(['DELETION_PENDING', 'DELETED'])('contato que casa com ficha %s: mensagem fica sem paciente', async (statusFicha) => {
      const { servico, repositorioMensagens, notificacoesGravadas } = criarServico(undefined, { statusFicha });
      await expect(servico.registrarMensagensRecebidas(recebida(`wamid-cv04-${statusFicha}`))).resolves.toEqual({ criadas: 1, ignoradas: 0 });
      expect(repositorioMensagens.create).toHaveBeenCalledWith(expect.objectContaining({ pacienteId: undefined, status: 'recebido' }));
      expect(notificacoesGravadas.every((linha) => !linha.pacienteId)).toBe(true);
    });

    it('envio anterior de ficha DELETED: mensagem fica sem paciente e a consulta não é confirmada', async () => {
      const { servico, repositorioMensagens, repositorioConsultas } = criarServico(undefined, {
        contatoPaciente: '5511888888888',
        statusFicha: 'DELETED',
        consulta: { id: 'consulta-1', tenantId: 'tenant-1', status: 'agendada', inicioEm: new Date('2030-01-01T12:00:00Z'), notificacoes: {}, payload: {} },
        mensagensRecentes: [{ pacienteId: 'paciente-1', payload: { destino: '5511999999999', consultaId: 'consulta-1', evento: 'agenda.consulta.lembrete' } }]
      });
      await servico.registrarMensagensRecebidas(recebida('wamid-cv04-envio', 'Confirmo'));
      expect(repositorioMensagens.create).toHaveBeenCalledWith(expect.objectContaining({ pacienteId: undefined }));
      expect(repositorioConsultas.save).not.toHaveBeenCalled();
    });

    it('a ficha associada é relida com lock compartilhado antes de gravar', async () => {
      const { servico, repositorioPacientes, repositorioMensagens } = criarServico();
      await servico.registrarMensagensRecebidas(recebida('wamid-cv04-lock'));
      expect(repositorioPacientes.findOne).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: 'paciente-1', tenantId: 'tenant-1' }, lock: { mode: 'pessimistic_read' }
      }));
      expect(repositorioPacientes.findOne.mock.invocationCallOrder[0]).toBeLessThan(repositorioMensagens.save.mock.invocationCallOrder[0]);
      expect(repositorioMensagens.create).toHaveBeenCalledWith(expect.objectContaining({ pacienteId: 'paciente-1' }));
    });
  });

  it('avisa o console sobre a mensagem recebida sem copiar o texto do paciente', async () => {
    const { servico, notificacoesGravadas } = criarServico();

    await servico.registrarMensagensRecebidas([
      {
        phoneNumberId: 'phone-1',
        mensagem: {
          id: 'wamid-in-1',
          from: '5511999999999',
          timestamp: '1780000001',
          type: 'text',
          text: { body: 'Preciso remarcar minha consulta' }
        }
      }
    ]);

    // SuperAdmin (visao total) e a profissional responsavel pelo paciente.
    expect(notificacoesGravadas.map((linha) => linha.usuarioId)).toEqual(['usuario-admin', 'usuario-ana']);
    // Bruno atende outros pacientes: mensagem dela nao aparece no sino dele.
    expect(notificacoesGravadas.map((linha) => linha.usuarioId)).not.toContain('usuario-bruno');

    // A notificacao aponta para a mensagem; o texto do paciente continua so no
    // campo cifrado da Fase 208.
    expect(JSON.stringify(notificacoesGravadas)).not.toContain('remarcar');
    expect(notificacoesGravadas[0]).toMatchObject({
      tipo: 'mensagem_recebida',
      recursoTipo: 'mensagem_notificacao',
      pacienteId: 'paciente-1'
    });
  });
});
