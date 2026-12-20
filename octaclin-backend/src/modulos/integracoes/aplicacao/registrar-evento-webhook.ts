import { ArrayContains, EntityManager } from 'typeorm';
import type { EventoWebhook } from '../dominio/contratos-integracao';
import { WebhookAssinaturaOrm } from '../infraestrutura/webhook-assinatura.orm';
import { WebhookEntregaOrm } from '../infraestrutura/webhook-entrega.orm';
import { decidirEntregaWebhook, MOTIVO_DESCARTE_FICHA_INDISPONIVEL, payloadSemDadosDaFicha } from './escopo-webhook-profissional';

export async function registrarEventoWebhook(
  gerenciador: EntityManager,
  tenantId: string,
  entrada: {
    evento: EventoWebhook;
    recursoTipo: string;
    recursoId: string;
    dados: Record<string, unknown>;
    ocorridoEm?: Date;
  }
): Promise<void> {
  const assinaturas = await gerenciador.getRepository(WebhookAssinaturaOrm).find({
    where: { tenantId, ativo: true, eventos: ArrayContains([entrada.evento]) }
  });
  if (!assinaturas.length) return;

  const assinaturasPermitidas: WebhookAssinaturaOrm[] = [];
  const assinaturasDescartadas: WebhookAssinaturaOrm[] = [];
  for (const assinatura of assinaturas) {
    const decisao = await decidirEntregaWebhook(gerenciador, tenantId, assinatura, entrada.evento, entrada.dados);
    if (decisao === 'permitida') assinaturasPermitidas.push(assinatura);
    // CV-04 fatia 1: o descarte fica registrado, sem os dados da ficha.
    if (decisao === 'ficha_indisponivel') assinaturasDescartadas.push(assinatura);
  }
  if (!assinaturasPermitidas.length && !assinaturasDescartadas.length) return;

  const ocorridoEm = (entrada.ocorridoEm ?? new Date()).toISOString();
  const payload = { versao: '2026-08-01', evento: entrada.evento, ocorridoEm, dados: entrada.dados };
  const linha = (assinatura: WebhookAssinaturaOrm, descartada: boolean) => ({
    tenantId,
    assinaturaId: assinatura.id,
    evento: entrada.evento,
    recursoTipo: entrada.recursoTipo,
    recursoId: descartada ? null : entrada.recursoId,
    ...(descartada ? { chaveDedupDescarte: () => 'sha256(uuid_send(cast(:recursoDedup as uuid)))' } : {}),
    payload: descartada ? payloadSemDadosDaFicha(payload) : payload,
    status: descartada ? 'falhou' as const : 'pendente' as const,
    ...(descartada ? { ultimoErro: MOTIVO_DESCARTE_FICHA_INDISPONIVEL } : {}),
    tentativas: 0,
    proximaTentativaEm: new Date()
  });
  const repositorio = gerenciador.getRepository(WebhookEntregaOrm);
  const insercao = repositorio
    .createQueryBuilder()
    .insert()
    .values([
      ...assinaturasPermitidas.map((assinatura) => linha(assinatura, false)),
      ...assinaturasDescartadas.map((assinatura) => linha(assinatura, true))
    ]);
  if (assinaturasDescartadas.length) insercao.setParameter('recursoDedup', entrada.recursoId);
  await insercao.orIgnore().execute();
}
