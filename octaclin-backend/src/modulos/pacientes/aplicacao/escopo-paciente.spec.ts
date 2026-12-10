import { ConflictException, NotFoundException } from '@nestjs/common';
import { FindOperator } from 'typeorm';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { garantirEscopoPaciente } from './escopo-paciente';

const usuario = { usuarioId: 'u-1', tenantId: 't-1', papel: 'Collaborator' } as unknown as UsuarioAutenticado;

function gerenciador(paciente: Record<string, unknown> | null) {
  const findOne = jest.fn(async () => paciente);
  return { m: { getRepository: () => ({ findOne }) } as never, findOne };
}

describe('garantirEscopoPaciente — ciclo de vida (CV-02a)', () => {
  it('exclui DELETED na própria consulta, para qualquer finalidade', async () => {
    for (const finalidade of ['leitura', 'escrita'] as const) {
      const { m, findOne } = gerenciador({ id: 'p-1', statusCicloVida: 'ACTIVE' });
      await garantirEscopoPaciente(m, 't-1', 'p-1', usuario, false, finalidade);
      const where = (findOne.mock.calls[0] as unknown as [{ where: { statusCicloVida: FindOperator<string> } }])[0].where;
      expect(where.statusCicloVida).toBeInstanceOf(FindOperator);
      expect(where.statusCicloVida.type).toBe('not');
      expect(where.statusCicloVida.value).toBe('DELETED');
    }
  });

  it('ficha não encontrada (inclusive DELETED filtrada) continua 404 uniforme', async () => {
    const { m } = gerenciador(null);
    await expect(garantirEscopoPaciente(m, 't-1', 'p-1', usuario, false, 'escrita')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('DELETION_PENDING: leitura passa e escrita recebe 409', async () => {
    const leitura = gerenciador({ id: 'p-1', statusCicloVida: 'DELETION_PENDING' });
    await expect(garantirEscopoPaciente(leitura.m, 't-1', 'p-1', usuario)).resolves.toMatchObject({ id: 'p-1' });
    const escrita = gerenciador({ id: 'p-1', statusCicloVida: 'DELETION_PENDING' });
    await expect(garantirEscopoPaciente(escrita.m, 't-1', 'p-1', usuario, true, 'escrita')).rejects.toBeInstanceOf(ConflictException);
  });

  it.each(['ACTIVE', 'ARCHIVED', 'RETENTION_HELD'])('%s aceita escrita', async (status) => {
    const { m } = gerenciador({ id: 'p-1', statusCicloVida: status });
    await expect(garantirEscopoPaciente(m, 't-1', 'p-1', usuario, false, 'escrita')).resolves.toMatchObject({ id: 'p-1' });
  });

  it('estado ausente ou desconhecido falha fechado na escrita', async () => {
    for (const status of [undefined, 'OUTRO']) {
      const { m } = gerenciador({ id: 'p-1', statusCicloVida: status });
      await expect(garantirEscopoPaciente(m, 't-1', 'p-1', usuario, false, 'escrita')).rejects.toBeInstanceOf(ConflictException);
    }
  });

  it('escrita sem lock exclusivo usa lock compartilhado para serializar com a eliminação; leitura não bloqueia', async () => {
    const escrita = gerenciador({ id: 'p-1', statusCicloVida: 'ACTIVE' });
    await garantirEscopoPaciente(escrita.m, 't-1', 'p-1', usuario, false, 'escrita');
    expect(escrita.findOne).toHaveBeenCalledWith(expect.objectContaining({ lock: { mode: 'pessimistic_read' } }));
    const exclusiva = gerenciador({ id: 'p-1', statusCicloVida: 'ACTIVE' });
    await garantirEscopoPaciente(exclusiva.m, 't-1', 'p-1', usuario, true, 'escrita');
    expect(exclusiva.findOne).toHaveBeenCalledWith(expect.objectContaining({ lock: { mode: 'pessimistic_write' } }));
    const leitura = gerenciador({ id: 'p-1', statusCicloVida: 'ACTIVE' });
    await garantirEscopoPaciente(leitura.m, 't-1', 'p-1', usuario);
    expect(leitura.findOne).toHaveBeenCalledWith(expect.not.objectContaining({ lock: expect.anything() }));
  });
});
