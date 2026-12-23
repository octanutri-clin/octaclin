import { OutboxEventoOrm } from '../../../infraestrutura/outbox/outbox-evento.orm';
import { TenantOrm } from '../../tenancy/infraestrutura/tenant.orm';
import { EnvioMaterialPacienteOrm } from '../../materiais/infraestrutura/envio-material-paciente.orm';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { ProcessadorLembretesMateriais } from './processador-lembretes-materiais';

describe('ProcessadorLembretesMateriais', () => {
  it('agenda apenas vencimentos do tenant e move a próxima ocorrência para 72h sem catch-up', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-04T12:00:00.000Z'));
    const fichas = { findOne: jest.fn(async (_opcoes: unknown) => ({ id: 'paciente-1', statusCicloVida: 'ACTIVE' })) };
    const envio = {
      id: 'envio-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', status: 'enviado', visualizadoEm: undefined,
      proximoLembreteEm: new Date('2026-10-01T00:00:00.000Z')
    } as EnvioMaterialPacienteOrm;
    const envios = {
      find: jest.fn(async (opcoes: { where: { tenantId: string } }) => {
        expect(opcoes.where.tenantId).toBe('tenant-1');
        return envio.proximoLembreteEm && envio.proximoLembreteEm.getTime() <= Date.now() ? [{ ...envio }] : [];
      }),
      findOne: jest.fn(async (opcoes: { where: { id: string; tenantId: string; pacienteId: string }; lock: { mode: string; onLocked: string } }) => {
        // R4-741-02: a ficha já foi travada quando o envio é relido sob lock.
        expect(fichas.findOne).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'paciente-1', tenantId: 'tenant-1' }, lock: { mode: 'pessimistic_read' } }));
        expect(opcoes.where).toMatchObject({ id: 'envio-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', status: 'enviado' });
        expect(opcoes.lock).toEqual({ mode: 'pessimistic_write', onLocked: 'skip_locked' });
        return envio;
      }),
      save: jest.fn(async (valor: EnvioMaterialPacienteOrm) => valor)
    };
    const eventos: Array<Record<string, unknown>> = [];
    const outbox = {
      create: jest.fn((valor: Record<string, unknown>) => valor),
      save: jest.fn(async (valor: Record<string, unknown>) => { eventos.push(valor); return valor; })
    };
    const fonteDados = {
      createQueryRunner: jest.fn(() => ({
        connect: jest.fn(async () => undefined),
        release: jest.fn(async () => undefined),
        query: jest.fn(async (sql: string) => sql.includes('pg_try_advisory_lock') ? [{ obtida: true }] : [])
      })),
      getRepository: jest.fn((entidade: unknown) => {
        if (entidade === TenantOrm) return { find: jest.fn(async () => [{ id: 'tenant-1', status: 'ativo' }]) };
        throw new Error('Repositorio fora do tenant');
      })
    };
    const executorTenant = {
      executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
        operacao({ getRepository: (entidade: unknown) => {
          if (entidade === EnvioMaterialPacienteOrm) return envios;
          if (entidade === PacienteOrm) return fichas;
          if (entidade === OutboxEventoOrm) return outbox;
          throw new Error('Repositorio inesperado');
        } })
      )
    };

    try {
      const processador = new ProcessadorLembretesMateriais(fonteDados as never, executorTenant as never);
      await processador.agendarPendentes();
      await processador.agendarPendentes();
    } finally {
      jest.useRealTimers();
    }

    expect(envios.find).toHaveBeenCalledWith(expect.objectContaining({
      // CV-04 fatia 2: a ficha bloqueada sai no banco, antes do LIMIT (o SQL é provado em PostgreSQL).
      where: expect.objectContaining({ tenantId: 'tenant-1', status: 'enviado', pacienteId: expect.objectContaining({ type: 'raw' }) }),
      order: { proximoLembreteEm: 'ASC' },
      take: 100
    }));
    expect(envios.save).toHaveBeenCalledWith(expect.objectContaining({
      proximoLembreteEm: new Date('2026-10-07T12:00:00.000Z')
    }));
    expect(eventos).toEqual([expect.objectContaining({
      tenantId: 'tenant-1',
      tipo: 'material.nao_visualizado.lembrete',
      status: 'pendente',
      payload: {
        envioId: 'envio-1',
        chaveIdempotencia: 'material-nao-visualizado:envio-1:1790812800000'
      }
    })]);
  });

  it('não cria evento quando não há vencimento elegível', async () => {
    const envios = { find: jest.fn(async () => []), save: jest.fn() };
    const outbox = { create: jest.fn(), save: jest.fn() };
    const fonteDados = {
      createQueryRunner: jest.fn(() => ({
        connect: jest.fn(async () => undefined), release: jest.fn(async () => undefined),
        query: jest.fn(async (sql: string) => sql.includes('pg_try_advisory_lock') ? [{ obtida: true }] : [])
      })),
      getRepository: (entidade: unknown) => entidade === TenantOrm
        ? { find: jest.fn(async () => [{ id: 'tenant-1', status: 'ativo' }]) }
        : undefined
    };
    const executorTenant = {
      executar: (_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
        operacao({ getRepository: (entidade: unknown) => entidade === EnvioMaterialPacienteOrm ? envios : outbox })
    };

    await new ProcessadorLembretesMateriais(fonteDados as never, executorTenant as never).agendarPendentes();

    expect(outbox.save).not.toHaveBeenCalled();
  });
});
