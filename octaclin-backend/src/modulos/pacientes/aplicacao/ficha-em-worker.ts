import { EntityManager, FindOperator, In, Raw } from 'typeorm';
import { PacienteOrm } from '../infraestrutura/paciente.orm';
import { ESTADOS_QUE_ACEITAM_ESCRITA, fichaAceitaEscrita } from './ciclo-vida-escrita-clinica';

/**
 * CV-04 fatia 2: um worker não cria registro para ficha que não aceita escrita (DELETION_PENDING, DELETED, ausente ou
 * estado desconhecido). São duas camadas:
 *
 * 1. Na seleção, o filtro no banco (abaixo) tira a ficha bloqueada antes do LIMIT, para ela não ocupar o lote.
 * 2. Na gravação, `travarFichaEmWorker` relê a ficha em FOR SHARE na mesma transação. A eliminação trava a ficha em
 *    FOR UPDATE, então ela espera este commit ou este worker enxerga o estado novo.
 *
 * Chamar antes de travar qualquer mensagem da ficha: a eliminação trava a ficha primeiro e as mensagens depois.
 *
 * Para o worker, ficha bloqueada é "nada a fazer", não erro: não repete tentativa nem interrompe o lote.
 */
export async function travarFichaEmWorker(gerenciador: EntityManager, tenantId: string, pacienteId: string): Promise<boolean> {
  const ficha = await gerenciador.getRepository(PacienteOrm).findOne({
    select: { id: true, statusCicloVida: true },
    where: { id: pacienteId, tenantId },
    lock: { mode: 'pessimistic_read' }
  });
  return fichaAceitaEscrita(ficha?.statusCicloVida);
}

/** Filtro de `find` na própria tabela de pacientes. */
export function estadoFichaAceitaEscrita() {
  return In([...ESTADOS_QUE_ACEITAM_ESCRITA]);
}

/**
 * Condição SQL para uma tabela que aponta para a ficha. `colunaPacienteId` é sempre uma constante do código, nunca
 * entrada externa. Exige o parâmetro `:tenantId` na consulta.
 */
export function sqlFichaAceitaEscrita(colunaPacienteId: string): string {
  const estados = ESTADOS_QUE_ACEITAM_ESCRITA.map((estado) => `'${estado}'`).join(', ');
  return `exists (select 1 from pacientes ficha_worker where ficha_worker.tenant_id = :tenantId and ficha_worker.id = ${colunaPacienteId} and ficha_worker.status_ciclo_vida in (${estados}))`;
}

/** A mesma condição como operador de `find`, para usar em `pacienteId`. */
export function pacienteComFichaAceitaEscrita(tenantId: string): FindOperator<string> {
  return Raw((coluna) => sqlFichaAceitaEscrita(coluna), { tenantId }) as FindOperator<string>;
}
