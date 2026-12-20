import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ServicoGestaoIntegracoes } from './servico-gestao-integracoes';
import { WebhookAssinaturaOrm } from '../infraestrutura/webhook-assinatura.orm';
import { WebhookEntregaOrm } from '../infraestrutura/webhook-entrega.orm';
import { validarDestinoWebhook } from './seguranca-destino-webhook';

jest.mock('./seguranca-destino-webhook', () => ({ validarDestinoWebhook: jest.fn(async () => undefined) }));

describe('ServicoGestaoIntegracoes', () => {
  it('profissional ve apenas as proprias chaves, mesmo quando outras tem os mesmos escopos', async () => {
    const chaves = [
      { id: 'chave-propria', escopos: ['pacientes:ler'], profissionalUsuarioId: 'profissional-1' },
      { id: 'chave-de-outro', escopos: ['pacientes:ler'], profissionalUsuarioId: 'profissional-2' },
      { id: 'chave-da-clinica', escopos: ['pacientes:ler'] }
    ];
    const repositorio = { find: jest.fn(async () => chaves) };
    const executor = {
      executar: jest.fn((_tenant: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
        operacao({ getRepository: () => repositorio })
      )
    };
    const concessao = {
      obterConcessaoNoGerenciador: jest.fn(async () => ({ escoposApi: ['pacientes:ler'] }))
    };
    const servico = new ServicoGestaoIntegracoes(
      executor as never, {} as never, { registrar: jest.fn() } as never, concessao as never
    );

    await expect(servico.listarChaves('tenant-1', { usuarioId: 'profissional-1' }))
      .resolves.toEqual([expect.objectContaining({ id: 'chave-propria' })]);
    expect(repositorio.find).toHaveBeenCalledWith(expect.objectContaining({
      where: { tenantId: 'tenant-1', profissionalUsuarioId: 'profissional-1' }
    }));
  });

  it('nao permite reprocessar entrega que ja foi confirmada', async () => {
    const repositorio = { findOne: jest.fn(async () => null), update: jest.fn() };
    const executor = {
      executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
        operacao({ getRepository: () => repositorio })
      )
    };
    const auditoria = { registrar: jest.fn() };
    const servico = new ServicoGestaoIntegracoes(executor as never, {} as never, auditoria as never, {} as never);

    await expect(servico.reprocessarEntrega('tenant-1', 'usuario-1', 'entrega-confirmada'))
      .rejects.toThrow('Entrega de webhook com falha nao encontrada.');
    expect(repositorio.findOne).toHaveBeenCalledWith({
      where: { id: 'entrega-confirmada', tenantId: 'tenant-1', status: 'falhou' },
      select: { assinaturaId: true }
    });
    expect(repositorio.update).not.toHaveBeenCalled();
    expect(auditoria.registrar).not.toHaveBeenCalled();
  });

  it('nunca devolve o segredo criptografado ao listar webhooks', async () => {
    const executor = {
      executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
        operacao({
          getRepository: () => ({
            find: jest.fn(async () => [{
              id: 'webhook-1',
              nome: 'Automacao',
              url: 'https://example.com/webhook',
              eventos: ['paciente.criado'],
              ativo: true,
              segredoCriptografado: Buffer.from('nao-pode-sair'),
              criadoEm: new Date(),
              atualizadoEm: new Date()
            }])
          })
        })
      )
    };
    const servico = new ServicoGestaoIntegracoes(executor as never, {} as never, { registrar: jest.fn() } as never, {} as never);
    const resposta = await servico.listarWebhooks('tenant-1');
    expect(JSON.stringify(resposta)).not.toContain('segredo');
    expect(JSON.stringify(resposta)).not.toContain('nao-pode-sair');
  });

  it('projeta entregas em DTO sem payload nem erro externo bruto', async () => {
    const entrega = {
      id: 'entrega-1', assinaturaId: 'webhook-1', evento: 'paciente.criado', status: 'falhou',
      tentativas: 2, ultimoStatusHttp: 503, ultimoErro: 'url interna revelada',
      payload: { dadoSensivel: 'nao-retornar' }, criadoEm: new Date()
    };
    const repositorioWebhooks = { find: jest.fn(async () => [{
      id: 'webhook-1', eventos: ['paciente.criado'], profissionalUsuarioId: 'profissional-1'
    }]) };
    const repositorioEntregas = { find: jest.fn(async () => [entrega]) };
    const gerenciador = { getRepository: (entidade: unknown) => entidade === WebhookAssinaturaOrm ? repositorioWebhooks : repositorioEntregas };
    const executor = { executar: jest.fn(async (_tenant: string, operacao: (manager: unknown) => Promise<unknown>) => operacao(gerenciador)) };
    const concessao = { obterConcessaoNoGerenciador: jest.fn(async () => ({ eventosWebhook: ['paciente.criado'], escoposApi: [] })) };
    const servico = new ServicoGestaoIntegracoes(executor as never, {} as never, { registrar: jest.fn() } as never, concessao as never);

    const resposta = await servico.listarEntregas('tenant-1', { usuarioId: 'profissional-1' });

    expect(resposta).toEqual([expect.objectContaining({
      id: 'entrega-1', ultimoErro: 'A entrega falhou. Consulte o endpoint de destino e tente novamente.'
    })]);
    expect(JSON.stringify(resposta)).not.toContain('dadoSensivel');
    expect(JSON.stringify(resposta)).not.toContain('url interna revelada');
    expect(repositorioEntregas.find).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ tenantId: 'tenant-1' }) }));
  });

  it('nega reprocessamento quando o webhook relacionado contém eventos fora da concessão', async () => {
    const entrega = {
      id: 'entrega-1', assinaturaId: 'webhook-1', evento: 'consulta.criada', status: 'falhou',
      tentativas: 2, payload: {}, criadoEm: new Date()
    };
    const repositorioEntregas = { findOne: jest.fn(async () => entrega), update: jest.fn() };
    const repositorioWebhooks = { findOne: jest.fn(async () => ({
      id: 'webhook-1', eventos: ['paciente.criado', 'consulta.criada'], profissionalUsuarioId: 'profissional-1'
    })) };
    const gerenciador = { getRepository: (entidade: unknown) => entidade === WebhookAssinaturaOrm ? repositorioWebhooks : repositorioEntregas };
    const executor = { executar: jest.fn(async (_tenant: string, operacao: (manager: unknown) => Promise<unknown>) => operacao(gerenciador)) };
    const concessao = { obterConcessaoNoGerenciador: jest.fn(async () => ({ eventosWebhook: ['paciente.criado'], escoposApi: [] })) };
    const servico = new ServicoGestaoIntegracoes(executor as never, {} as never, { registrar: jest.fn() } as never, concessao as never);

    await expect(servico.reprocessarEntrega('tenant-1', 'profissional-1', 'entrega-1', { usuarioId: 'profissional-1' }))
      .rejects.toThrow('Entrega de webhook com falha nao encontrada.');
    expect(repositorioEntregas.update).not.toHaveBeenCalled();
  });

  it('nega evento não autorizado antes de validar destino webhook com DNS', async () => {
    const concessao = {
      obterAcessoAtual: jest.fn(async () => ({ escoposApi: [], eventosWebhook: ['paciente.criado'] }))
    };
    const servico = new ServicoGestaoIntegracoes({ executar: jest.fn() } as never, {} as never, { registrar: jest.fn() } as never, concessao as never);

    await expect(servico.criarWebhook('tenant-1', 'profissional-1', {
      nome: 'Webhook', url: 'https://example.com/hook', eventos: ['consulta.criada']
    }, { usuarioId: 'profissional-1' })).rejects.toThrow('Eventos solicitados não estão disponíveis para esta integração.');

    expect(validarDestinoWebhook).not.toHaveBeenCalled();
  });

  describe('CV-04: entrega descartada por ficha em eliminação', () => {
    it('lista com o motivo do descarte, sem dados da ficha', async () => {
      const entrega = { id: 'entrega-1', assinaturaId: 'webhook-1', evento: 'paciente.criado', status: 'falhou', tentativas: 0,
        ultimoErro: 'Descartada: interno', payload: { evento: 'paciente.criado', descartada: true }, criadoEm: new Date() };
      const repositorioWebhooks = { find: jest.fn(async () => [{ id: 'webhook-1', eventos: ['paciente.criado'], profissionalUsuarioId: 'profissional-1' }]) };
      const repositorioEntregas = { find: jest.fn(async () => [entrega]) };
      const gerenciador = { getRepository: (entidade: unknown) => entidade === WebhookAssinaturaOrm ? repositorioWebhooks : repositorioEntregas };
      const executor = { executar: jest.fn(async (_t: string, op: (m: unknown) => Promise<unknown>) => op(gerenciador)) };
      const concessao = { obterConcessaoNoGerenciador: jest.fn(async () => ({ eventosWebhook: ['paciente.criado'], escoposApi: [] })) };
      const servico = new ServicoGestaoIntegracoes(executor as never, {} as never, { registrar: jest.fn() } as never, concessao as never);

      await expect(servico.listarEntregas('tenant-1', { usuarioId: 'profissional-1' })).resolves.toEqual([expect.objectContaining({
        id: 'entrega-1', ultimoErro: 'Entrega descartada: a ficha do paciente está em eliminação ou foi eliminada.'
      })]);
    });

    it.each([true, false])('reconfere o descarte na versão travada antes de reprocessar (descartada: %s)', async (descartada) => {
      const findOne = jest.fn()
        .mockResolvedValueOnce({ assinaturaId: 'webhook-1' })
        .mockResolvedValueOnce({ payload: { evento: 'paciente.criado', descartada } });
      const repositorioEntregas = { findOne, update: jest.fn(async () => ({ affected: 1 })) };
      const repositorioWebhooks = { findOne: jest.fn(async () => ({ id: 'webhook-1', eventos: ['paciente.criado'] })) };
      const gerenciador = { getRepository: (entidade: unknown) => entidade === WebhookAssinaturaOrm ? repositorioWebhooks : repositorioEntregas };
      const executor = { executar: jest.fn(async (_t: string, op: (m: unknown) => Promise<unknown>) => op(gerenciador)) };
      const auditoria = { registrar: jest.fn() };
      const servico = new ServicoGestaoIntegracoes(executor as never, {} as never, auditoria as never, {} as never);

      const pedido = servico.reprocessarEntrega('tenant-1', 'usuario-1', 'entrega-1');
      const escopo = { id: 'entrega-1', tenantId: 'tenant-1', assinaturaId: 'webhook-1', status: 'falhou' };
      if (descartada) {
        await expect(pedido).rejects.toBeInstanceOf(ConflictException);
        expect(repositorioEntregas.update).not.toHaveBeenCalled();
        expect(auditoria.registrar).not.toHaveBeenCalled();
      } else {
        await expect(pedido).resolves.toBeUndefined();
        expect(repositorioEntregas.update).toHaveBeenCalledWith(escopo, {
          status: 'pendente', tentativas: 0, proximaTentativaEm: expect.any(Date),
          ultimoErro: null, ultimoStatusHttp: null, entregueEm: null
        });
        expect(auditoria.registrar).toHaveBeenCalledTimes(1);
      }
      expect(findOne).toHaveBeenNthCalledWith(2, {
        where: escopo, select: { payload: true }, lock: { mode: 'for_no_key_update' }
      });
    });

    // R4-718-03: o conflito específico de descarte só aparece depois de provar titularidade e concessão; fora do
    // escopo, a resposta é a mesma de entrega inexistente (sem oráculo sobre o estado da ficha).
    it.each([
      ['de outro profissional', { id: 'webhook-1', eventos: ['paciente.criado'], profissionalUsuarioId: 'profissional-2' }, ['paciente.criado']],
      ['sem concessão do evento', { id: 'webhook-1', eventos: ['paciente.criado'], profissionalUsuarioId: 'profissional-1' }, []],
      ['sem concessão vigente', { id: 'webhook-1', eventos: ['paciente.criado'], profissionalUsuarioId: 'profissional-1' }, null]
    ])('R4-718-03: entrega descartada %s responde como não encontrada, não como conflito', async (_caso, webhook, eventosConcedidos) => {
      const entrega = { id: 'entrega-1', assinaturaId: 'webhook-1', evento: 'paciente.criado', status: 'falhou', tentativas: 0,
        payload: { evento: 'paciente.criado', descartada: true }, criadoEm: new Date() };
      const repositorioEntregas = { findOne: jest.fn(async () => entrega), update: jest.fn() };
      const repositorioWebhooks = { findOne: jest.fn(async () => webhook) };
      const gerenciador = { getRepository: (entidade: unknown) => entidade === WebhookAssinaturaOrm ? repositorioWebhooks : repositorioEntregas };
      const executor = { executar: jest.fn(async (_t: string, op: (m: unknown) => Promise<unknown>) => op(gerenciador)) };
      const concessao = { obterConcessaoNoGerenciador: jest.fn(async () => {
        if (!eventosConcedidos) throw new ForbiddenException('Concessão ausente.');
        return { eventosWebhook: eventosConcedidos, escoposApi: [] };
      }) };
      const servico = new ServicoGestaoIntegracoes(executor as never, {} as never, { registrar: jest.fn() } as never, concessao as never);

      const pedido = servico.reprocessarEntrega('tenant-1', 'profissional-1', 'entrega-1', { usuarioId: 'profissional-1' });
      await expect(pedido).rejects.toBeInstanceOf(NotFoundException);
      await expect(pedido).rejects.toThrow('Entrega de webhook com falha nao encontrada.');
      expect(repositorioEntregas.findOne).toHaveBeenCalledTimes(1);
      expect(repositorioEntregas.update).not.toHaveBeenCalled();
    });
  });
});
