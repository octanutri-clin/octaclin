import { NotFoundException } from '@nestjs/common';
import { EntityManager, IsNull, Not } from 'typeorm';
import { resolverProfissionalIdDoUsuario } from '../../../infraestrutura/seguranca/escopo-profissional';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { PacienteOrm } from '../infraestrutura/paciente.orm';
import { exigirFichaAceitaEscrita, FinalidadeAcessoFicha } from './ciclo-vida-escrita-clinica';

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
