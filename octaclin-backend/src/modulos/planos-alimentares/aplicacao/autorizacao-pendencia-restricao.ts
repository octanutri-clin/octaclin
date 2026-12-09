import { ForbiddenException } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { IsNull, Not, type EntityManager } from 'typeorm';
import type { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { UsuarioOrm } from '../../usuarios/infraestrutura/usuario.orm';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { autorizarColaboradorDelegado } from '../../profissionais/aplicacao/servico-delegacoes-carteira';
import { autorizarPacientePortal } from './autorizacao-paciente-portal';
import { exigirFichaAceitaEscritaClinica, type FinalidadeAcessoClinico } from '../../pacientes/aplicacao/ciclo-vida-escrita-clinica';

/**
 * Quem pode registrar PENDÊNCIA (nunca confirmação clínica): o Professional responsável pelo paciente ou, desde a P2d-2,
 * o Collaborator com delegação vigente da carteira do responsável ATUAL, provada sob lock na mesma transação.
 * Desde a P2d-3b, o Patient (conta do próprio paciente ou representante com vínculo vigente, provado por
 * `autorizarPacientePortal`) registra DECLARAÇÃO: pendência com origem `declaracao_paciente`, nunca confirmada por si.
 * Quem administra vínculos ou lê por autoria exige o retorno específico (`profissional`/`colaborador`).
 */
export async function autorizarPendenciaRestricao(g: EntityManager, u: UsuarioAutenticado, pacienteId: string,
  finalidade: FinalidadeAcessoClinico): Promise<'profissional' | 'colaborador' | 'declaracao_paciente'> {
  const negar = () => new ForbiddenException('Operação não autorizada.');
  if (!g.queryRunner?.isTransactionActive || !u || !isUUID(u.tenantId) || !isUUID(u.usuarioId) || !isUUID(pacienteId) ||
    (u.papel !== 'Professional' && u.papel !== 'Collaborator' && u.papel !== 'Patient')) throw negar();
  if (u.papel === 'Patient') {
    await autorizarPacientePortal(g, u, pacienteId, finalidade);
    return 'declaracao_paciente';
  }
  if (u.papel === 'Collaborator') {
    await autorizarColaboradorDelegado(g, u.tenantId, u.usuarioId, pacienteId, finalidade);
    return 'colaborador';
  }
  const usuario = await g.getRepository(UsuarioOrm).findOne({
    where: { id: u.usuarioId, tenantId: u.tenantId }, select: { id: true, role: true, ativo: true }, lock: { mode: 'pessimistic_read' }
  });
  if (!usuario?.ativo || usuario.role !== u.papel) throw negar();
  const profissional = await g.getRepository(ProfissionalOrm).findOne({
    where: { tenantId: u.tenantId, usuarioId: u.usuarioId, arquivadoEm: IsNull() }, lock: { mode: 'pessimistic_read' }
  });
  if (!profissional) throw negar();
  const repo = g.getRepository(PacienteOrm);
  // R4-F06-04 (auditoria Codex 2026-12-08): ficha eliminada por LGPD (`DELETED`) não fica arquivada nem perde o responsável;
  // sem este filtro a equipe ainda a alcançaria por id. `RETENTION_HELD` continua acessível (guarda do prontuário).
  const paciente = await repo.findOne({ where: { id: pacienteId, tenantId: u.tenantId, arquivadoEm: IsNull(),
    profissionalResponsavelId: profissional.id, statusCicloVida: Not('DELETED') },
    lock: { mode: 'pessimistic_write' } });
  if (!paciente) throw negar();
  if (finalidade !== 'leitura') exigirFichaAceitaEscritaClinica(paciente.statusCicloVida);
  return 'profissional';
}
