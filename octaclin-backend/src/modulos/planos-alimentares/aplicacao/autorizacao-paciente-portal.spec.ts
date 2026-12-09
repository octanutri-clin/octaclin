import { ConflictException, ForbiddenException } from '@nestjs/common';
import type { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { UsuarioOrm } from '../../usuarios/infraestrutura/usuario.orm';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { VinculoRepresentacaoPacienteOrm } from '../../pacientes/infraestrutura/vinculo-representacao-paciente.orm';
import { autorizarPacientePortal } from './autorizacao-paciente-portal';

const tenant = '11111111-1111-4111-8111-111111111111';
const conta = '22222222-2222-4222-8222-222222222222';
const pacienteId = '33333333-3333-4333-8333-333333333333';
const ator: UsuarioAutenticado = { tenantId: tenant, usuarioId: conta, papel: 'Patient', emailHash: '', permissoes: [] };

function preparar() {
  const ordem: string[] = [];
  const usuario = { findOne: jest.fn(async (): Promise<unknown> => { ordem.push('usuario'); return { id: conta, role: 'Patient', ativo: true }; }) };
  const paciente = { findOne: jest.fn(async (): Promise<unknown> => { ordem.push('paciente'); return { id: pacienteId, usuarioId: 'outra-conta' }; }) };
  const vinculo = { findOne: jest.fn(async (): Promise<unknown> => { ordem.push('vinculo'); return { id: 'v' }; }) };
  const query = jest.fn(async (_sql: string, _p?: unknown[]): Promise<unknown[]> => [{ total: 1 }]);
  const g = { query, queryRunner: { isTransactionActive: true }, getRepository: jest.fn((e: unknown) => {
    if (e === UsuarioOrm) return usuario; if (e === PacienteOrm) return paciente; if (e === VinculoRepresentacaoPacienteOrm) return vinculo; throw new Error('Repositório inesperado');
  }) };
  return { ordem, usuario, paciente, vinculo, query, g, chamar: (u = ator, p = pacienteId, finalidade: 'leitura' | 'escrita_clinica' = 'leitura') => autorizarPacientePortal(g as never, u, p, finalidade) };
}

describe('autorização do portal do paciente (P2d-3a)', () => {
  it('DELETION_PENDING: o portal segue lendo; nova escrita clínica dá 409', async () => {
    const c = preparar(); c.paciente.findOne.mockResolvedValue({ id: pacienteId, usuarioId: conta, statusCicloVida: 'DELETION_PENDING' });
    await expect(c.chamar(ator, pacienteId, 'leitura')).resolves.toBe('propria');
    await expect(c.chamar(ator, pacienteId, 'escrita_clinica')).rejects.toBeInstanceOf(ConflictException);
  });
  it('R4-682-01: em DELETION_PENDING o 409 só vem depois do vínculo provado; sem vínculo ou ambígua continua 403', async () => {
    const pendente = { id: pacienteId, usuarioId: 'outra-conta', statusCicloVida: 'DELETION_PENDING' };
    const alheia = preparar(); alheia.paciente.findOne.mockResolvedValue(pendente); alheia.vinculo.findOne.mockResolvedValue(null);
    await expect(alheia.chamar(ator, pacienteId, 'escrita_clinica')).rejects.toBeInstanceOf(ForbiddenException);
    const ambigua = preparar(); ambigua.paciente.findOne.mockResolvedValue({ ...pendente, usuarioId: conta }); ambigua.query.mockResolvedValue([{ total: 2 }]);
    await expect(ambigua.chamar(ator, pacienteId, 'escrita_clinica')).rejects.toBeInstanceOf(ForbiddenException);
    const representante = preparar(); representante.paciente.findOne.mockResolvedValue(pendente);
    await expect(representante.chamar(ator, pacienteId, 'escrita_clinica')).rejects.toBeInstanceOf(ConflictException);
    expect(representante.vinculo.findOne).toHaveBeenCalled();
    await expect(representante.chamar(ator, pacienteId, 'leitura')).resolves.toBe('representante');
  });
  it('escrita clínica aceita ficha ativa', async () => {
    const c = preparar(); c.paciente.findOne.mockResolvedValue({ id: pacienteId, usuarioId: conta, statusCicloVida: 'ACTIVE' });
    await expect(c.chamar(ator, pacienteId, 'escrita_clinica')).resolves.toBe('propria');
  });
  it('a conta do próprio paciente acessa sem vínculo', async () => {
    const c = preparar(); c.paciente.findOne.mockResolvedValueOnce({ id: pacienteId, usuarioId: conta });
    await expect(c.chamar()).resolves.toBe('propria'); expect(c.vinculo.findOne).not.toHaveBeenCalled();
    expect(c.query).toHaveBeenCalledWith(expect.stringMatching(/from pacientes where tenant_id = \$1 and usuario_id = \$2/), [tenant, conta]);
  });
  it('conta "própria" de mais de uma ficha (usuario_id sem unique) falha fechado', async () => {
    for (const resposta of [[{ total: 2 }], [{ total: 0 }], []]) {
      const c = preparar(); c.paciente.findOne.mockResolvedValueOnce({ id: pacienteId, usuarioId: conta }); c.query.mockResolvedValueOnce(resposta);
      await expect(c.chamar()).rejects.toBeInstanceOf(ForbiddenException);
    }
  });
  it('representante com vínculo vigente acessa; ordem usuário → paciente → vínculo, com travas', async () => {
    const c = preparar();
    await expect(c.chamar({ ...ator, usuarioId: conta.toUpperCase() }, pacienteId.toUpperCase())).resolves.toBe('representante');
    expect(c.ordem).toEqual(['usuario', 'paciente', 'vinculo']);
    expect(c.usuario.findOne).toHaveBeenCalledWith(expect.objectContaining({ where: { id: conta, tenantId: tenant }, lock: { mode: 'pessimistic_read' } }));
    expect(c.paciente.findOne).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: pacienteId, tenantId: tenant }), lock: { mode: 'pessimistic_write' } }));
    expect(c.vinculo.findOne).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ tenantId: tenant, pacienteId,
      representanteUsuarioId: conta, revogadoEm: expect.anything() }), lock: { mode: 'pessimistic_read' } }));
  });
  it.each([
    ['sem vínculo vigente', (c: ReturnType<typeof preparar>) => { c.vinculo.findOne.mockResolvedValueOnce(null); }],
    ['conta inativa', (c: ReturnType<typeof preparar>) => { c.usuario.findOne.mockResolvedValueOnce({ id: conta, role: 'Patient', ativo: false }); }],
    ['papel trocado no banco', (c: ReturnType<typeof preparar>) => { c.usuario.findOne.mockResolvedValueOnce({ id: conta, role: 'Collaborator', ativo: true }); }],
    ['paciente arquivado, inexistente ou de outro tenant', (c: ReturnType<typeof preparar>) => { c.paciente.findOne.mockResolvedValueOnce(null); }],
    ['paciente eliminado por LGPD, mesmo pela própria conta', (c: ReturnType<typeof preparar>) => { c.paciente.findOne.mockResolvedValueOnce({ id: pacienteId, usuarioId: conta, statusCicloVida: 'DELETED' }); }]
  ])('%s: nega', async (_caso, ajustar) => {
    const c = preparar(); ajustar(c);
    await expect(c.chamar()).rejects.toBeInstanceOf(ForbiddenException);
  });
  it.each(['Professional', 'Collaborator', 'SuperAdmin', 'Client'] as const)('papel %s nunca passa', async papel => {
    const c = preparar(); await expect(c.chamar({ ...ator, papel })).rejects.toBeInstanceOf(ForbiddenException);
    expect(c.g.getRepository).not.toHaveBeenCalled();
  });
  it('fora de transação ou com ids inválidos nega antes do banco', async () => {
    const c = preparar(); c.g.queryRunner.isTransactionActive = false;
    await expect(c.chamar()).rejects.toBeInstanceOf(ForbiddenException);
    const d = preparar(); await expect(d.chamar(ator, 'x')).rejects.toBeInstanceOf(ForbiddenException);
    expect(d.g.getRepository).not.toHaveBeenCalled();
  });
});
