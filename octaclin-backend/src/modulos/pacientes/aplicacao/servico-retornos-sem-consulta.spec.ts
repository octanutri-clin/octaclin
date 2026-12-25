import { MensagemNotificacaoOrm } from '../../comunicacoes/infraestrutura/mensagem-notificacao.orm';
import { EVENTO_RETORNO } from '../../comunicacoes/dominio/politica-retorno';
import * as politicaRetorno from '../../comunicacoes/dominio/politica-retorno';
import { PacienteOrm } from '../infraestrutura/paciente.orm';
import { ServicoRetornosSemConsulta } from './servico-retornos-sem-consulta';

const usuario = { usuarioId: 'usuario-1', tenantId: 'tenant-1', papel: 'SuperAdmin', emailHash: 'sintetico',
  permissoes: ['pacientes.gerenciar', 'comunicacoes.mensagens.enviar'] } as never;

function cenario(statusCicloVida: string | undefined) {
  const contato = { email: 'paciente@example.com', preferencias: { email: true, whatsapp: false, canalPreferido: 'email',
    horarioPermitido: { inicio: '00:00', fim: '23:59', timezone: 'UTC' } } };
  const ficha = { id: 'paciente-1', tenantId: 'tenant-1', statusAdesao: 'ativo', statusCicloVida, contatoCriptografado: Buffer.from(JSON.stringify(contato)) };
  const gerenciador = { getRepository: (entidade: unknown) => {
    if (entidade === PacienteOrm) return { find: jest.fn(async () => [ficha]) };
    if (entidade === MensagemNotificacaoOrm) return { find: jest.fn(async () => []) };
    throw new Error('Repositorio desconhecido');
  }, query: jest.fn(async () => []) };
  const comunicacoes = {
    listarCanais: jest.fn(async () => [{ id: 'canal-email', tipo: 'email', ativo: true }]),
    listarTemplates: jest.fn(async () => [{ id: 'template-email', canal: 'email', conteudo: { evento: EVENTO_RETORNO } }]),
    dispararMensagemSistema: jest.fn(async (): Promise<{ id: string } | null> => ({ id: 'mensagem-1' })),
    publicarEventoNotificacao: jest.fn(async () => undefined)
  };
  const servico = new ServicoRetornosSemConsulta(
    { executar: (_tenant: string, operacao: (g: unknown) => Promise<unknown>) => operacao(gerenciador) } as never,
    comunicacoes as never, { descriptografar: (valor: Buffer) => valor.toString() } as never);
  return { servico, comunicacoes };
}

describe('ServicoRetornosSemConsulta: ciclo de vida da ficha (CV-04 fatia 2)', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-20T12:00:00Z'));
    jest.spyOn(politicaRetorno, 'impedimentoRetorno').mockResolvedValue(undefined);
  });
  afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

  it.each(['DELETION_PENDING', 'DELETED', 'ESTADO_DESCONHECIDO', undefined])('ficha %s: inelegível e sem mensagem', async (estado) => {
    const { servico, comunicacoes } = cenario(estado);
    await expect(servico.simular('tenant-1', usuario, ['paciente-1'])).resolves.toEqual([
      { pacienteId: 'paciente-1', elegivel: false, motivo: 'paciente_indisponivel' }
    ]);
    await expect(servico.aprovar('tenant-1', usuario, ['paciente-1'], 'lote-1')).resolves.toEqual({
      resultados: [{ pacienteId: 'paciente-1', status: 'ignorada', motivo: 'paciente_indisponivel' }], totalEnfileirado: 0
    });
    expect(comunicacoes.dispararMensagemSistema).not.toHaveBeenCalled();
  });

  it('ficha bloqueada durante a criação: responde ignorada e não publica', async () => {
    const { servico, comunicacoes } = cenario('ACTIVE');
    comunicacoes.dispararMensagemSistema.mockResolvedValueOnce(null);
    await expect(servico.aprovar('tenant-1', usuario, ['paciente-1'], 'lote-1')).resolves.toEqual({
      resultados: [{ pacienteId: 'paciente-1', status: 'ignorada', motivo: 'paciente_indisponivel' }], totalEnfileirado: 0
    });
    expect(comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalled();
  });

  it.each(['ACTIVE', 'RETENTION_HELD'])('ficha %s: continua enfileirando', async (estado) => {
    const { servico } = cenario(estado);
    await expect(servico.aprovar('tenant-1', usuario, ['paciente-1'], 'lote-1')).resolves.toMatchObject({ totalEnfileirado: 1 });
  });
});
