import { ForbiddenException } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { IsNull, type EntityManager } from 'typeorm';
import type { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { UsuarioOrm } from '../../usuarios/infraestrutura/usuario.orm';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { VinculoRepresentacaoPacienteOrm } from '../../pacientes/infraestrutura/vinculo-representacao-paciente.orm';
import { exigirFichaAceitaEscritaClinica, type FinalidadeAcessoClinico } from '../../pacientes/aplicacao/ciclo-vida-escrita-clinica';

export type AcessoPortalPaciente = 'propria' | 'representante';

/**
 * FOOD06 P2d-3a: prova, na transação fornecida e sob lock, que a conta `Patient` do token acessa o paciente escolhido:
 * é a conta do próprio paciente (`pacientes.usuario_id`) ou tem vínculo de representação vigente com ele. O `pacienteId`
 * vindo do cliente é só seletor. Ordem de locks: usuário → paciente → vínculo (a mesma de quem arquiva o paciente e de
 * quem desativa a conta). Nunca dá ação clínica.
 */
export async function autorizarPacientePortal(g: EntityManager, u: UsuarioAutenticado, pacienteId: string,
  finalidade: FinalidadeAcessoClinico): Promise<AcessoPortalPaciente> {
  const negar = () => new ForbiddenException('Operação não autorizada.');
  if (!g.queryRunner?.isTransactionActive || !u || !isUUID(u.tenantId) || !isUUID(u.usuarioId) || !isUUID(pacienteId) || u.papel !== 'Patient') throw negar();
  const tenantId = u.tenantId.toLowerCase(), usuarioId = u.usuarioId.toLowerCase(), paciente = pacienteId.toLowerCase();
  const conta = await g.getRepository(UsuarioOrm).findOne({ where: { id: usuarioId, tenantId }, select: { id: true, role: true, ativo: true },
    lock: { mode: 'pessimistic_read' } });
  if (!conta?.ativo || conta.role !== 'Patient') throw negar();
  const linha = await g.getRepository(PacienteOrm).findOne({ where: { id: paciente, tenantId, arquivadoEm: IsNull() },
    select: { id: true, usuarioId: true, statusCicloVida: true }, lock: { mode: 'pessimistic_write' } });
  // Paciente eliminado por LGPD nunca é acessível pelo portal (mesma regra do portal legado).
  if (!linha || linha.statusCicloVida === 'DELETED') throw negar();
  // FOOD06 ciclo de vida B: DELETION_PENDING mantém a leitura e nega escrita clínica (allowlist, falha fechado). R4-682-01: a
  // recusa de ciclo de vida só vem depois de provar titularidade inequívoca ou vínculo vigente; antes disso tudo é 403 uniforme.
  const exigirEscrita = () => { if (finalidade !== 'leitura') exigirFichaAceitaEscritaClinica(linha.statusCicloVida); };
  if (linha.usuarioId === usuarioId) {
    // `pacientes.usuario_id` não tem unique no banco: uma conta "própria" de mais de uma ficha falha fechado.
    const fichas: Array<{ total: number }> = await g.query('select count(*)::int as total from pacientes where tenant_id = $1 and usuario_id = $2',
      [tenantId, usuarioId]);
    if (fichas.length !== 1 || fichas[0].total !== 1) throw negar();
    exigirEscrita();
    return 'propria';
  }
  const vinculo = await g.getRepository(VinculoRepresentacaoPacienteOrm).findOne({ where: { tenantId, pacienteId: paciente,
    representanteUsuarioId: usuarioId, revogadoEm: IsNull() }, select: { id: true }, lock: { mode: 'pessimistic_read' } });
  if (!vinculo) throw negar();
  exigirEscrita();
  return 'representante';
}
