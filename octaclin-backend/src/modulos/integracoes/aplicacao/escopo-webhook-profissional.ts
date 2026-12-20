import { EntityManager, IsNull } from 'typeorm';
import { fichaAceitaEscrita } from '../../pacientes/aplicacao/ciclo-vida-escrita-clinica';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { UsuarioOrm } from '../../usuarios/infraestrutura/usuario.orm';
import type { EventoWebhook } from '../dominio/contratos-integracao';
import { PermissaoIntegracaoProfissionalOrm } from '../infraestrutura/permissao-integracao-profissional.orm';
import { WebhookAssinaturaOrm } from '../infraestrutura/webhook-assinatura.orm';

export type DecisaoEntregaWebhook = 'permitida' | 'negada' | 'ficha_indisponivel';

/**
 * CV-04 fatia 1 (decisão do proprietário, 2026-12-17): evento de ficha em eliminação ou eliminada não sai e é
 * registrado como descartado, sem os dados da ficha. Vale para assinatura da clínica e do profissional.
 */
export const MOTIVO_DESCARTE_FICHA_INDISPONIVEL = 'Descartada: a ficha do paciente está em eliminação ou foi eliminada.';

export function payloadSemDadosDaFicha(payload: Record<string, unknown>) {
  const { versao, evento, ocorridoEm } = payload;
  return {
    versao: typeof versao === 'string' ? versao : undefined,
    evento: typeof evento === 'string' ? evento : undefined,
    ocorridoEm: typeof ocorridoEm === 'string' ? ocorridoEm : undefined,
    descartada: true as const
  };
}

/**
 * Reavalia a autorização e o ciclo de vida da ficha antes da fila e antes do envio externo. A autorização vem
 * primeiro: para assinatura do profissional, ficha fora da carteira é `negada`, sem revelar o estado dela.
 */
export async function decidirEntregaWebhook(
  gerenciador: EntityManager,
  tenantId: string,
  assinatura: WebhookAssinaturaOrm,
  evento: EventoWebhook,
  dados: unknown
): Promise<DecisaoEntregaWebhook> {
  const pacienteId = dados && typeof dados === 'object' && 'pacienteId' in dados
    ? (dados as { pacienteId: unknown }).pacienteId
    : undefined;
  if (!assinatura.profissionalUsuarioId) {
    if (typeof pacienteId !== 'string') return 'permitida';
    const ficha = await gerenciador.getRepository(PacienteOrm).findOne({
      select: { id: true, statusCicloVida: true },
      where: { id: pacienteId, tenantId }
    });
    return fichaAceitaEscrita(ficha?.statusCicloVida) ? 'permitida' : 'ficha_indisponivel';
  }
  if (typeof pacienteId !== 'string') return 'negada';

  const usuario = await gerenciador.getRepository(UsuarioOrm).findOne({
    where: { id: assinatura.profissionalUsuarioId, tenantId, role: 'Professional', ativo: true }
  });
  if (!usuario) return 'negada';

  const concessao = await gerenciador.getRepository(PermissaoIntegracaoProfissionalOrm).findOne({
    where: { tenantId, usuarioId: usuario.id, tipo: 'webhook', revogadaEm: IsNull() }
  });
  if (!concessao?.eventosWebhook.includes(evento)) return 'negada';

  const profissional = await gerenciador.getRepository(ProfissionalOrm).findOne({
    where: { tenantId, usuarioId: usuario.id, arquivadoEm: IsNull() }
  });
  if (!profissional) return 'negada';

  const paciente = await gerenciador.getRepository(PacienteOrm).findOne({
    where: { id: pacienteId, tenantId, profissionalResponsavelId: profissional.id, arquivadoEm: IsNull() }
  });
  if (!paciente) return 'negada';
  return fichaAceitaEscrita(paciente.statusCicloVida) ? 'permitida' : 'ficha_indisponivel';
}

/** Reavalia a autorização antes da fila e antes do envio externo. */
export async function podeEntregarWebhook(
  gerenciador: EntityManager,
  tenantId: string,
  assinatura: WebhookAssinaturaOrm,
  evento: EventoWebhook,
  dados: unknown
): Promise<boolean> {
  return (await decidirEntregaWebhook(gerenciador, tenantId, assinatura, evento, dados)) === 'permitida';
}
