import { ConflictException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

/**
 * FOOD06 P3-11 (NUX-B2 da P3-9): o que o portal envia só é visto por quem tem a concessão `restricoes.confirmar` (Q6). Sem
 * ela no titular do paciente, informação e pedido cairiam no vazio. Verdadeiro só com titular não arquivado, conta Professional
 * ativa e concessão vigente; a linha da concessão fica travada (`for share`) até o fim da transação, então uma revogação
 * concorrente espera o envio terminar ou o envio vê a revogação. Usar dentro da transação que grava.
 */
export async function conferenciaPortalDisponivel(g: EntityManager, tenantId: string, pacienteId: string): Promise<boolean> {
  const linhas: unknown[] = await g.query(`select 1 as ok
      from pacientes p
      join profissionais f on f.tenant_id = p.tenant_id and f.id = p.profissional_responsavel_id and f.arquivado_em is null
      join usuarios u on u.tenant_id = f.tenant_id and u.id = f.usuario_id and u.ativo and u.role = 'Professional'
      join concessoes_permissao_usuario c on c.tenant_id = u.tenant_id and c.usuario_id = u.id
       and c.permissao = 'restricoes.confirmar' and c.revogada_em is null
     where p.tenant_id = $1 and p.id = $2
     limit 1 for share of c`, [tenantId, pacienteId]);
  return Array.isArray(linhas) && linhas.length === 1;
}

/** 409 genérico: a tela recarrega e passa a mostrar o aviso; o motivo (configuração da clínica) não vai ao portal. */
export async function exigirConferenciaPortalDisponivel(g: EntityManager, tenantId: string, pacienteId: string): Promise<void> {
  if (!(await conferenciaPortalDisponivel(g, tenantId, pacienteId))) throw new ConflictException('Operação indisponível ou concorrente.');
}
