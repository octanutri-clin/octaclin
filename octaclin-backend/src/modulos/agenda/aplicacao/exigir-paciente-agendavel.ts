import { NotFoundException } from '@nestjs/common';
import { EntityManager, IsNull, Not } from 'typeorm';
import { exigirFichaAceitaEscrita } from '../../pacientes/aplicacao/ciclo-vida-escrita-clinica';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';

/**
 * CV-02a: escopo de escrita da agenda sobre a ficha. Carteira primeiro (404 uniforme, DELETED incluída);
 * depois 409 em DELETION_PENDING. O lock compartilhado serializa com a eliminação (FOR UPDATE) até o
 * commit da transação que chama.
 */
export async function exigirPacienteAgendavel(
  gerenciador: EntityManager,
  tenantId: string,
  pacienteId: string,
  profissionalIdDoUsuario: string | undefined
): Promise<PacienteOrm> {
  const paciente = await gerenciador.getRepository(PacienteOrm).findOne({
    where: {
      id: pacienteId,
      tenantId,
      arquivadoEm: IsNull(),
      statusCicloVida: Not('DELETED'),
      ...(profissionalIdDoUsuario ? { profissionalResponsavelId: profissionalIdDoUsuario } : {})
    },
    lock: { mode: 'pessimistic_read' }
  });
  if (!paciente) throw new NotFoundException('Paciente nao encontrado.');
  exigirFichaAceitaEscrita(paciente.statusCicloVida);
  return paciente;
}
