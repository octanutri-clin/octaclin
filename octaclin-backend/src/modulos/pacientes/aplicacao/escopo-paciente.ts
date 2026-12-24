import { NotFoundException } from '@nestjs/common';
import { EntityManager, IsNull, Not } from 'typeorm';
import { resolverProfissionalIdDoUsuario } from '../../../infraestrutura/seguranca/escopo-profissional';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { PacienteOrm } from '../infraestrutura/paciente.orm';
import { exigirFichaAceitaEscrita, fichaAceitaEscrita, FinalidadeAcessoFicha } from './ciclo-vida-escrita-clinica';

/**
 * Escopo da ficha para a equipe. CV-02a: DELETED some para qualquer finalidade (404 uniforme, como
 * ficha inexistente). Escrita só depois da prova de carteira: em DELETION_PENDING recebe 409. A
 * escrita sem lock exclusivo pega lock compartilhado para serializar com a eliminação (FOR UPDATE).
 */
export async function garantirEscopoPaciente(
  m: EntityManager,
  tenantId: string,
  pacienteId: string,
  usuario: UsuarioAutenticado,
  bloquear = false,
  finalidade: FinalidadeAcessoFicha = 'leitura'
) {
  const profissionalResponsavelId = await resolverProfissionalIdDoUsuario(m, tenantId, usuario);
  const lock = bloquear
    ? { lock: { mode: 'pessimistic_write' as const } }
    : finalidade === 'escrita' ? { lock: { mode: 'pessimistic_read' as const } } : {};
  const paciente = await m.getRepository(PacienteOrm).findOne({
    where: {
      id: pacienteId,
      tenantId,
      arquivadoEm: IsNull(),
      statusCicloVida: Not('DELETED'),
      ...(profissionalResponsavelId ? { profissionalResponsavelId } : {})
    },
    ...lock
  });
  if (!paciente) throw new NotFoundException('Paciente nao encontrado.');
  if (finalidade === 'escrita') exigirFichaAceitaEscrita(paciente.statusCicloVida);
  return paciente;
}

/**
 * CV-03: robôs que criam dado da ficha (sem usuário, sem carteira) conferem o ciclo de vida sob FOR SHARE, até o
 * commit. Sem a trava, a eliminação poderia terminar no meio e a linha nova sobraria numa ficha DELETED.
 * Chamar antes de travar qualquer mensagem da ficha: a eliminação trava a ficha primeiro e as mensagens depois.
 */
export async function travarFichaSeAceitaEscrita(m: EntityManager, tenantId: string, pacienteId: string): Promise<boolean> {
  const ficha = await m.getRepository(PacienteOrm).findOne({
    select: { id: true, statusCicloVida: true },
    where: { id: pacienteId, tenantId },
    lock: { mode: 'pessimistic_read' }
  });
  return fichaAceitaEscrita(ficha?.statusCicloVida);
}
