import { CompartilhamentoReceitaNutricionalOrm } from '../infraestrutura/compartilhamento-receita-nutricional.orm';
import { EntregaCompartilhamentoReceitaOrm } from '../infraestrutura/entrega-compartilhamento-receita.orm';
import { PreferenciaCompartilhamentoReceitaOrm } from '../infraestrutura/preferencia-compartilhamento-receita.orm';
import { SubscriptionPushPacienteOrm } from '../infraestrutura/subscription-push-paciente.orm';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { ProcessadorCompartilhamentoReceitas } from './processador-compartilhamento-receitas';

// CV-04 fatia 1: o aviso de receita compartilhada não sai, nem ativa o compartilhamento, para ficha que não aceita
// escrita (DELETION_PENDING, DELETED ou ausente). Dados sintéticos.
describe('ProcessadorCompartilhamentoReceitas — ciclo de vida da ficha (CV-04)', () => {
  function montar(opcoes: { canal: string; statusFicha: string | null; statusShare?: string }) {
    const entrega = { id: 'entrega-1', tenantId: 'tenant-1', compartilhamentoId: 'share-1', canal: opcoes.canal, status: 'pendente',
      agendadoPara: new Date(Date.now() - 1000) } as Record<string, unknown>;
    const share = { id: 'share-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', receitaId: 'receita-1', status: opcoes.statusShare ?? 'ativo' };
    const entregas = { findOne: jest.fn(async () => entrega), save: jest.fn(async (e: unknown) => e) };
    const shares = { findOne: jest.fn(async () => share), update: jest.fn(async () => ({ affected: 1 })), save: jest.fn(async (s: unknown) => s) };
    const paciente = opcoes.statusFicha === null ? null
      : { id: 'paciente-1', tenantId: 'tenant-1', usuarioId: 'usuario-1', statusCicloVida: opcoes.statusFicha, arquivadoEm: null };
    const pacientes = { findOne: jest.fn(async () => paciente) };
    const preferencias = { findOne: jest.fn(async () => ({ optInPush: true, optInEmail: true, optInWhatsapp: true })) };
    const subscriptions = { find: jest.fn(async () => []) };
    const em = {
      query: jest.fn(async () => []),
      getRepository: jest.fn((entidade: unknown) => {
        if (entidade === EntregaCompartilhamentoReceitaOrm) return entregas;
        if (entidade === CompartilhamentoReceitaNutricionalOrm) return shares;
        if (entidade === PacienteOrm) return pacientes;
        if (entidade === PreferenciaCompartilhamentoReceitaOrm) return preferencias;
        if (entidade === SubscriptionPushPacienteOrm) return subscriptions;
        return { findOne: jest.fn(async () => null), find: jest.fn(async () => []) };
      })
    };
    const executorTenant = { executar: jest.fn((_t: string, op: (g: unknown) => Promise<unknown>) => op(em)) };
    const processador = new ProcessadorCompartilhamentoReceitas({} as never, executorTenant as never, {} as never, {} as never, {} as never);
    const processar = () => (processador as unknown as { processar(t: string, id: string): Promise<void> }).processar('tenant-1', 'entrega-1');
    return { processar, entrega, entregas, shares, pacientes, preferencias };
  }

  it.each([
    ['push', 'DELETION_PENDING'], ['push', 'DELETED'], ['email', 'DELETED'], ['portal', 'DELETION_PENDING'], ['portal', 'DELETED'], ['push', null]
  ])('canal %s com ficha %s: suprime com ficha_indisponivel, sem ler consentimento', async (canal, statusFicha) => {
    const { processar, entrega, preferencias } = montar({ canal, statusFicha });
    await processar();
    expect(entrega).toMatchObject({ status: 'suprimido', erroCodigo: 'ficha_indisponivel' });
    expect(preferencias.findOne).not.toHaveBeenCalled();
  });

  it('compartilhamento agendado de ficha em eliminação não é ativado', async () => {
    const { processar, entrega, shares } = montar({ canal: 'portal', statusFicha: 'DELETION_PENDING', statusShare: 'agendado' });
    await processar();
    expect(shares.update).not.toHaveBeenCalled();
    expect(shares.save).not.toHaveBeenCalled();
    expect(entrega.status).toBe('suprimido');
  });

  it('ficha ACTIVE no canal portal segue como antes (enviado)', async () => {
    const { processar, entrega, pacientes } = montar({ canal: 'portal', statusFicha: 'ACTIVE' });
    await processar();
    expect(entrega.status).toBe('enviado');
    expect(pacientes.findOne).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId: 'tenant-1', id: 'paciente-1' } }));
  });

  // R4-718-01: a ficha é travada (FOR SHARE) antes de entrega e compartilhamento, na mesma ordem de `compartilhar`
  // (ficha antes de share), para que a transição de ciclo de vida não aconteça durante a espera do advisory lock.
  it('R4-718-01: trava a ficha antes de travar entrega e compartilhamento', async () => {
    const { processar, entregas, shares, pacientes } = montar({ canal: 'portal', statusFicha: 'ACTIVE', statusShare: 'agendado' });
    const ordem: string[] = [];
    const registrar = (nome: string, repo: { findOne: jest.Mock }) => {
      const original = repo.findOne.getMockImplementation()!;
      repo.findOne.mockImplementation(async (opcoes: { lock?: { mode: string } }) => { ordem.push(`${nome}:${opcoes?.lock?.mode ?? 'sem-lock'}`); return original(opcoes); });
    };
    registrar('entrega', entregas); registrar('share', shares); registrar('ficha', pacientes);
    await processar();
    const ficha = ordem.indexOf('ficha:pessimistic_read');
    expect(ficha).toBeGreaterThanOrEqual(0);
    expect(ficha).toBeLessThan(ordem.indexOf('entrega:pessimistic_write'));
    expect(ficha).toBeLessThan(ordem.indexOf('share:pessimistic_write'));
  });

  it('R4-718-01: compartilhamento cuja ficha mudou entre a leitura prévia e o lock não é ativado nem enviado', async () => {
    const { processar, entrega, shares } = montar({ canal: 'portal', statusFicha: 'ACTIVE', statusShare: 'agendado' });
    const original = shares.findOne.getMockImplementation()!;
    let chamadas = 0;
    shares.findOne.mockImplementation(async () => {
      const s = await original();
      chamadas += 1;
      return chamadas === 1 ? s : { ...s, pacienteId: 'paciente-2' };
    });
    await processar();
    expect(shares.update).not.toHaveBeenCalled();
    expect(shares.save).not.toHaveBeenCalled();
    expect(entrega.status).toBe('pendente');
  });
});
