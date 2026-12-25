import { TERMO_GESTACAO } from '../dominio/contexto-gestacional';
import { ConsentimentoGestacaoOrm } from '../infraestrutura/consentimento-gestacao.orm';
import { GestacaoPacienteOrm } from '../infraestrutura/gestacao-paciente.orm';
import { PacienteOrm } from '../infraestrutura/paciente.orm';
import { ServicoGestacoesPaciente } from './servico-gestacoes-paciente';

/** CV-02b lote 4: consentimento da gestação no portal. O SQL do filtro tem prova na suíte PostgreSQL do lote. */
describe('Gestação no portal e ciclo de vida da ficha', () => {
  const T = 'tenant-1';
  const usuario = { tenantId: T, usuarioId: 'usuario-1', papel: 'Patient', emailHash: 'sintetico', permissoes: [] } as never;
  function montar(statusCicloVida: string) {
    const consentimento = { versao: 1, revogadoEm: null as Date | null, termoVersao: TERMO_GESTACAO };
    const consulta: Record<string, jest.Mock> = {};
    for (const metodo of ['where', 'andWhere', 'orderBy', 'take', 'setLock']) consulta[metodo] = jest.fn(() => consulta);
    consulta.getMany = jest.fn(async () => (statusCicloVida === 'DELETED' && consulta.andWhere.mock.calls.length ? [] : [{ id: 'paciente-1', statusCicloVida }]));
    const salvar = jest.fn(async (dados: unknown) => dados);
    const repos = new Map<unknown, unknown>([
      [PacienteOrm, { createQueryBuilder: () => consulta }],
      [GestacaoPacienteOrm, { findOne: async () => ({ id: 'g-1', tenantId: T, pacienteId: 'paciente-1', compartilhada: true, geracaoCompartilhamento: 1 }) }],
      [ConsentimentoGestacaoOrm, { findOne: async () => consentimento, save: salvar }]
    ]);
    const executor = { executar: (_t: string, f: (m: unknown) => unknown) => f({ getRepository: (e: unknown) => repos.get(e) }) };
    return { servico: new ServicoGestacoesPaciente(executor as never, {} as never), salvar };
  }
  const pedido = (aceitar: boolean) => ({ confirmar: true, aceitar, geracao: 1, versao: 1, termoVersao: TERMO_GESTACAO }) as never;

  it('DELETION_PENDING: aceitar dá 409; revogar continua', async () => {
    const f = montar('DELETION_PENDING');
    await expect(f.servico.consentir(T, 'g-1', usuario, pedido(true))).rejects.toMatchObject({ status: 409, message: 'Ficha em processo de eliminação: novas alterações estão bloqueadas.' });
    expect(f.salvar).not.toHaveBeenCalled();
    await expect(f.servico.consentir(T, 'g-1', usuario, pedido(false))).resolves.toMatchObject({ aceito: false });
  });
  it('ficha ativa aceita; DELETED nega até a revogação', async () => {
    await expect(montar('ACTIVE').servico.consentir(T, 'g-1', usuario, pedido(true))).resolves.toMatchObject({ aceito: true });
    const eliminada = montar('DELETED');
    await expect(eliminada.servico.consentir(T, 'g-1', usuario, pedido(false))).rejects.toMatchObject({ status: 403 });
    expect(eliminada.salvar).not.toHaveBeenCalled();
  });
});
