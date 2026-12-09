import { ForbiddenException } from '@nestjs/common';
import { IsNull, Not, type EntityManager } from 'typeorm';
import type { ServicoConcessoesPermissao } from '../../auth/aplicacao/servico-concessoes-permissao';
import type { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { exigirFichaAceitaEscritaClinica, type FinalidadeAcessoClinico } from '../../pacientes/aplicacao/ciclo-vida-escrita-clinica';

export async function autorizarRestricaoClinica(
  gerenciador: EntityManager, concessoes: ServicoConcessoesPermissao,
  usuario: UsuarioAutenticado, pacienteId: string, finalidade: FinalidadeAcessoClinico
): Promise<void> {
  const negar = () => new ForbiddenException('Operação não autorizada.');
  if (!gerenciador.queryRunner?.isTransactionActive || usuario?.papel !== 'Professional') throw negar();
  await concessoes.exigir(usuario.tenantId, usuario.usuarioId, 'restricoes.confirmar', gerenciador);
  const profissional = await gerenciador.getRepository(ProfissionalOrm).findOne({
    where: { usuarioId: usuario.usuarioId, tenantId: usuario.tenantId, arquivadoEm: IsNull() },
    lock: { mode: 'pessimistic_read' }
  });
  if (!profissional) throw negar();
  // R4-F06-04: ficha eliminada (`DELETED`) fica fora; `RETENTION_HELD` continua acessível.
  const paciente = await gerenciador.getRepository(PacienteOrm).findOne({
    where: { id: pacienteId, tenantId: usuario.tenantId, profissionalResponsavelId: profissional.id, arquivadoEm: IsNull(),
      statusCicloVida: Not('DELETED') },
    lock: { mode: 'pessimistic_write' }
  });
  if (!paciente) throw negar();
  // FOOD06 ciclo de vida B: DELETION_PENDING mantém a leitura e nega escrita clínica (allowlist, falha fechado).
  if (finalidade !== 'leitura') exigirFichaAceitaEscritaClinica(paciente.statusCicloVida);
}
