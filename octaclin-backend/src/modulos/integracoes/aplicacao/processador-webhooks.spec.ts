import { createHmac, randomBytes } from 'crypto';
import { WebhookAssinaturaOrm } from '../infraestrutura/webhook-assinatura.orm';
import { WebhookEntregaOrm } from '../infraestrutura/webhook-entrega.orm';
import { ProcessadorWebhooks } from './processador-webhooks';
import { UsuarioOrm } from '../../usuarios/infraestrutura/usuario.orm';
import { PermissaoIntegracaoProfissionalOrm } from '../infraestrutura/permissao-integracao-profissional.orm';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';

describe('ProcessadorWebhooks', () => {
  it('cancela entrega pendente quando a concessao do profissional foi retirada', async () => {
    const entrega = {
      id: 'entrega-1',
      tenantId: 'tenant-1',
      assinaturaId: 'assinatura-1',
      evento: 'paciente.criado',
      recursoTipo: 'paciente',
      payload: { dados: { pacienteId: 'paciente-1' } },
      status: 'pendente',
      tentativas: 0,
      proximaTentativaEm: new Date(0),
      criadoEm: new Date(),
      atualizadoEm: new Date()
    } as WebhookEntregaOrm;
    const repositorioEntregas = {
      findOne: jest.fn(async () => entrega),
      update: jest.fn(async () => ({ affected: 1 }))
    };
    const gerenciador = {
      getRepository: jest.fn((entidade: unknown) => {
        if (entidade === WebhookEntregaOrm) return repositorioEntregas;
        if (entidade === WebhookAssinaturaOrm) return {
          findOne: jest.fn(async () => ({
            id: 'assinatura-1', ativo: true, profissionalUsuarioId: 'usuario-1'
          }))
        };
        if (entidade === UsuarioOrm) return { findOne: jest.fn(async () => ({ id: 'usuario-1' })) };
        if (entidade === PermissaoIntegracaoProfissionalOrm) return { findOne: jest.fn(async () => null) };
        throw new Error('Repositorio inesperado');
      })
    };
    const executor = {
      executar: jest.fn((_tenant: string, operacao: (manager: unknown) => Promise<unknown>) => operacao(gerenciador))
    };
    const servico = new ProcessadorWebhooks({} as never, executor as never, {} as never);
    const enviar = jest.spyOn(servico as never, 'enviar' as never).mockResolvedValue(204 as never);

    await servico.processarUma('tenant-1', 'entrega-1');

    expect(repositorioEntregas.update).toHaveBeenCalledWith(
      { id: 'entrega-1', tenantId: 'tenant-1', status: 'pendente' },
      expect.objectContaining({ status: 'falhou', tentativas: 1 })
    );
    expect(enviar).not.toHaveBeenCalled();
  });

  it.each(['DELETION_PENDING', 'DELETED', 'descarte legado'])('CV-04: %s descarta a entrega sem preservar dados do recurso', async (situacao) => {
    const entrega = {
      id: 'entrega-1', tenantId: 'tenant-1', assinaturaId: 'assinatura-1', evento: 'consulta.criada', recursoTipo: 'agenda_consulta',
      recursoId: 'consulta-1',
      payload: { versao: '2026-08-01', evento: 'consulta.criada', ocorridoEm: '2026-12-17T10:00:00.000Z',
        ...(situacao === 'descarte legado' ? { descartada: true } : {
          dados: { pacienteId: 'paciente-1', consultaId: 'consulta-1', referenciaExterna: 'ref-sintetica' }
        }) },
      status: 'pendente', tentativas: 0, proximaTentativaEm: new Date(0), criadoEm: new Date(), atualizadoEm: new Date()
    } as unknown as WebhookEntregaOrm;
    const repositorioEntregas = {
      findOne: jest.fn(async () => entrega), update: jest.fn(async () => ({ affected: 1 }))
    };
    const gerenciador = {
      getRepository: jest.fn((entidade: unknown) => {
        if (entidade === WebhookEntregaOrm) return repositorioEntregas;
        if (entidade === WebhookAssinaturaOrm) return { findOne: jest.fn(async () => ({ id: 'assinatura-1', ativo: true })) };
        if (entidade === PacienteOrm) return { findOne: jest.fn(async () => ({ id: 'paciente-1', statusCicloVida: situacao })) };
        throw new Error('Repositorio inesperado');
      })
    };
    const executor = { executar: jest.fn((_t: string, op: (m: unknown) => Promise<unknown>) => op(gerenciador)) };
    const servico = new ProcessadorWebhooks({} as never, executor as never, {} as never);
    const enviar = jest.spyOn(servico as never, 'enviar' as never).mockResolvedValue(204 as never);

    await servico.processarUma('tenant-1', 'entrega-1');

    expect(enviar).not.toHaveBeenCalled();
    expect(repositorioEntregas.update).toHaveBeenCalledWith(
      { id: 'entrega-1', tenantId: 'tenant-1', status: 'pendente' },
      {
        status: 'falhou', tentativas: 1, ultimoErro: expect.stringMatching(/^Descartada:/), recursoId: null,
        chaveDedupDescarte: expect.any(Function),
        payload: { versao: '2026-08-01', evento: 'consulta.criada', ocorridoEm: '2026-12-17T10:00:00.000Z', descartada: true }
      }
    );
  });

  it('devolve para a fila entregas cujo lease de processamento expirou', async () => {
    const repositorioEntregas = {
      update: jest.fn(async () => ({ affected: 1 })),
      find: jest.fn(async () => [])
    };
    const executor = {
      executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
        operacao({ getRepository: () => repositorioEntregas })
      )
    };
    const fonteDados = {
    createQueryRunner: jest.fn(() => ({
      connect: jest.fn(async () => undefined),
      release: jest.fn(async () => undefined),
      query: jest.fn(async (sql: string) => (sql.includes('pg_try_advisory_lock') ? [{ obtida: true }] : []))
    })),
      getRepository: jest.fn(() => ({ find: jest.fn(async () => [{ id: 'tenant-1' }]) }))
    };
    const servico = new ProcessadorWebhooks(fonteDados as never, executor as never, {} as never);

    await servico.processarPendentes();

    expect(repositorioEntregas.update).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 'tenant-1', status: 'processando' }),
      expect.objectContaining({ status: 'pendente' })
    );
  });

  it.each([false, true])('assina o corpo e só conclui a própria reivindicação (substituída: %s)', async (substituida) => {
    const entrega = {
      id: 'entrega-1',
      tenantId: 'tenant-1',
      assinaturaId: 'assinatura-1',
      evento: 'paciente.criado',
      recursoTipo: 'paciente',
      recursoId: 'paciente-1',
      payload: { versao: '2026-08-01', evento: 'paciente.criado', dados: { pacienteId: 'paciente-1' } },
      status: 'pendente',
      tentativas: 0,
      proximaTentativaEm: new Date(0),
      criadoEm: new Date(),
      atualizadoEm: new Date()
    } as WebhookEntregaOrm;
    const linha = { status: entrega.status, atualizadoEm: entrega.atualizadoEm };
    const repositorioEntregas = {
      findOne: jest.fn(async () => entrega),
      update: jest.fn(async (where: Partial<WebhookEntregaOrm>, dados: Partial<WebhookEntregaOrm>) => {
        if (linha.status !== where.status || (where.atualizadoEm && linha.atualizadoEm !== where.atualizadoEm)) {
          return { affected: 0 };
        }
        Object.assign(linha, dados);
        return { affected: 1 };
      })
    };
    const repositorioAssinaturas = {
      findOne: jest.fn(async () => ({
        id: 'assinatura-1',
        tenantId: 'tenant-1',
        ativo: true,
        url: 'https://example.com/webhook',
        segredoCriptografado: Buffer.from('cifrado')
      }))
    };
    const executor = {
      executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
        operacao({
          getRepository: (entidade: unknown) =>
            entidade === WebhookEntregaOrm ? repositorioEntregas
              // CV-04: a assinatura da clínica relê o ciclo de vida da ficha do evento.
              : entidade === PacienteOrm ? { findOne: jest.fn(async () => ({ id: 'paciente-1', statusCicloVida: 'ACTIVE' })) }
                : repositorioAssinaturas
        })
      )
    };
    const segredoHmac = randomBytes(32).toString('hex');
    const servico = new ProcessadorWebhooks({} as never, executor as never, {
      descriptografar: jest.fn(() => segredoHmac)
    } as never);
    const instancia = servico as unknown as { enviar(url: string, corpo: string, cabecalhos: Record<string, string>): Promise<number> };
    const enviar = jest.spyOn(instancia, 'enviar').mockImplementation(async () => {
      if (substituida) linha.atualizadoEm = new Date(linha.atualizadoEm.getTime() + 600_000);
      return 204;
    });

    await servico.processarUma('tenant-1', 'entrega-1');

    const [url, corpo, cabecalhos] = enviar.mock.calls[0] as unknown as [string, string, Record<string, string>];
    expect(url).toBe('https://example.com/webhook');
    expect(cabecalhos['X-OctaClin-Delivery']).toBe('entrega-1');
    const esperada = createHmac('sha256', segredoHmac)
      .update(`${cabecalhos['X-OctaClin-Timestamp']}.${corpo}`)
      .digest('hex');
    expect(cabecalhos['X-OctaClin-Signature']).toBe(`v1=${esperada}`);
    const tentativa = repositorioEntregas.update.mock.calls[0][1];
    expect(repositorioEntregas.update).toHaveBeenNthCalledWith(2,
      { id: 'entrega-1', tenantId: 'tenant-1', status: 'processando', atualizadoEm: tentativa.atualizadoEm },
      { status: 'entregue', entregueEm: expect.any(Date), ultimoErro: null, ultimoStatusHttp: 204 }
    );
    expect(linha.status).toBe(substituida ? 'processando' : 'entregue');
  });
});
