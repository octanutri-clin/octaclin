import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import { ProcessadorReagendamentoAposFalta } from './processador-reagendamento-apos-falta';

const AGORA = new Date('2026-10-20T15:00:00Z');

function cenario(estadoInicial: string | undefined, evento = 'agenda.consulta.reagendamento_proativo') {
  const ficha = { id: 'paciente-1', tenantId: 'tenant-1', statusAdesao: 'ativo', statusCicloVida: estadoInicial,
    contatoCriptografado: Buffer.from(JSON.stringify({ email: 'teste@example.com', preferencias: { email: true, whatsapp: false } })) };
  const consulta = { id: 'consulta-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', status: 'falta', timezone: 'America/Sao_Paulo',
    inicioEm: new Date('2026-10-19T14:00:00Z'), fimEm: new Date('2026-10-19T15:00:00Z'),
    payload: { reagendamentoAposFalta: { estado: 'aprovado', registradoEm: '2026-10-19T16:00:00Z' } } as Record<string, unknown> };
  const query = { select: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(), take: jest.fn().mockReturnThis(), getMany: jest.fn(async () => [{ id: consulta.id }]) };
  const repoConsulta = {
    createQueryBuilder: jest.fn(() => query),
    findOne: jest.fn(async ({ where }: { where: Record<string, unknown> }) => (where.id === consulta.id ? consulta : null)),
    update: jest.fn(async (_filtro: unknown, dados: { payload: Record<string, unknown> }) => { Object.assign(consulta, dados); return { affected: 1 }; })
  };
  const repoPaciente = { findOne: jest.fn(async (opcoes: { where: Record<string, unknown>; lock?: unknown }) =>
    ('statusCicloVida' in opcoes.where && ficha.statusCicloVida === 'DELETED' ? null : ficha)) };
  const gerenciador = { getRepository: (entidade: unknown) => {
    if (entidade === AgendaConsultaOrm) return repoConsulta;
    if (entidade === PacienteOrm) return repoPaciente;
    throw new Error('Repositorio desconhecido');
  } };
  const comunicacoes = {
    listarCanais: jest.fn(async () => [{ id: 'canal-email', tipo: 'email', ativo: true }]),
    listarTemplates: jest.fn(async () => [{ id: 'template-email', canal: 'email', conteudo: { evento } }]),
    dispararMensagemSistema: jest.fn(async (): Promise<{ id: string } | null> => ({ id: 'mensagem-1' }))
  };
  const processador = new ProcessadorReagendamentoAposFalta({} as never,
    { executar: (_tenant: string, operacao: (g: unknown) => Promise<unknown>) => operacao(gerenciador) } as never,
    comunicacoes as never, { descriptografar: (valor: Buffer) => valor.toString() } as never);
  const estado = () => (consulta.payload.reagendamentoAposFalta as { estado: string }).estado;
  return { processador, ficha, query, repoConsulta, repoPaciente, comunicacoes, estado };
}

describe('ProcessadorReagendamentoAposFalta: ciclo de vida da ficha (CV-04 fatia 2)', () => {
  // O worker confere o prazo de novo com o relógio real antes de enviar.
  beforeEach(() => { jest.useFakeTimers().setSystemTime(AGORA); });
  afterEach(() => { jest.useRealTimers(); });

  it.each(['ACTIVE', 'ARCHIVED', 'RETENTION_HELD'])('ficha %s: cria a mensagem e registra o envio com a ficha travada em FOR SHARE', async (estadoFicha) => {
    const { processador, comunicacoes, repoPaciente, estado } = cenario(estadoFicha);
    await processador.processarTenant('tenant-1', AGORA);
    expect(comunicacoes.dispararMensagemSistema).toHaveBeenCalledTimes(1);
    expect(estado()).toBe('enfileirado');
    expect(repoPaciente.findOne).toHaveBeenCalledWith(expect.objectContaining({ lock: { mode: 'pessimistic_read' } }));
  });

  it.each(['DELETION_PENDING', 'DELETED', 'ESTADO_DESCONHECIDO', undefined])('ficha %s: não cria mensagem nem altera a consulta', async (estadoFicha) => {
    const { processador, comunicacoes, repoConsulta } = cenario(estadoFicha);
    await processador.processarTenant('tenant-1', AGORA);
    expect(comunicacoes.dispararMensagemSistema).not.toHaveBeenCalled();
    expect(repoConsulta.update).not.toHaveBeenCalled();
  });

  it('ficha bloqueada durante a criação da mensagem: não altera a consulta', async () => {
    const { processador, comunicacoes, repoConsulta } = cenario('ACTIVE');
    comunicacoes.dispararMensagemSistema.mockResolvedValueOnce(null);
    await processador.processarTenant('tenant-1', AGORA);
    expect(repoConsulta.update).not.toHaveBeenCalled();
  });

  it('ficha bloqueada antes de registrar falha técnica ou configuração ausente: não altera a consulta', async () => {
    const falha = cenario('ACTIVE');
    falha.comunicacoes.dispararMensagemSistema.mockImplementationOnce(async () => {
      falha.ficha.statusCicloVida = 'DELETED';
      throw new Error('falha sintética');
    });
    await falha.processador.processarTenant('tenant-1', AGORA);
    expect(falha.repoConsulta.update).not.toHaveBeenCalled();

    const semModelo = cenario('ACTIVE', 'outro.evento');
    semModelo.comunicacoes.listarCanais.mockImplementationOnce(async () => { semModelo.ficha.statusCicloVida = 'DELETION_PENDING'; return []; });
    await semModelo.processador.processarTenant('tenant-1', AGORA);
    expect(semModelo.repoConsulta.update).not.toHaveBeenCalled();
  });

  it('falha técnica com ficha aceita continua registrando nova tentativa', async () => {
    const { processador, comunicacoes, repoConsulta, estado } = cenario('ACTIVE');
    comunicacoes.dispararMensagemSistema.mockRejectedValueOnce(new Error('falha sintética'));
    await processador.processarTenant('tenant-1', AGORA);
    expect(repoConsulta.update).toHaveBeenCalledTimes(1);
    expect(estado()).toBe('aprovado');
  });

  it('a seleção exclui ficha bloqueada no banco', async () => {
    const { processador, query } = cenario('ACTIVE');
    await processador.processarTenant('tenant-1', AGORA);
    expect(query.andWhere).toHaveBeenCalledWith(expect.stringContaining("status_ciclo_vida in ('ACTIVE', 'ARCHIVED', 'RETENTION_HELD')"));
  });
});
