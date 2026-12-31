import { randomUUID } from 'node:crypto';
import { EntityManager } from 'typeorm';

/**
 * CV-04 fatia 4a (R4-788-01): pedido durável de avisar o paciente de uma consulta criada. É só o pedido que entra na
 * transação da consulta. A mensagem nasce depois do Google, com o conteúdo que a consulta tiver então, na mesma transação
 * que encerra o pedido: até lá não existe nada que a rodada de entrega possa mandar. Se a requisição não chegar a esse
 * ponto, a rodada `ProcessadorConferenciaAvisos` faz o mesmo passo.
 */
export const EVENTO_CONFERIR_AVISOS = 'agenda.avisos.conferir';

/** Prazo para dar por perdida a reivindicação de um pedido. Bem acima de uma criação. */
export const PRAZO_CONFERENCIA_MS = 5 * 60_000;
const MAXIMO_TENTATIVAS = 5;
const ERRO_AVISO_NAO_GRAVADO = 'aviso_nao_conferido';

export type CanalDoPedido = 'email' | 'whatsapp';
const CANAIS_DO_PEDIDO: readonly CanalDoPedido[] = ['email', 'whatsapp'];

/** Pedido nas mãos de alguém: o instante da reivindicação identifica quem. */
export interface PedidoDeAvisos {
  id: string;
  desde: Date;
}

/** Grava o pedido na transação que cria a consulta, já reivindicado pela requisição. */
export async function pedirAvisos(gerenciador: EntityManager, tenantId: string, consultaId: string): Promise<PedidoDeAvisos> {
  const pedido = { id: randomUUID(), desde: new Date() };
  await gerenciador.query(
    `insert into outbox_eventos (id, tenant_id, tipo, status, reivindicado_em, payload)
     values ($1, $2, $3, 'processando', $4, $5::jsonb)`,
    [pedido.id, tenantId, EVENTO_CONFERIR_AVISOS, pedido.desde, JSON.stringify({ consultaId, canais: CANAIS_DO_PEDIDO })]
  );
  return pedido;
}

/** Trava o pedido e devolve os canais que faltam, ou `undefined` se outra tentativa já o assumiu ou encerrou. */
export async function travarPedidoDeAvisos(
  gerenciador: EntityManager, tenantId: string, pedido: PedidoDeAvisos
): Promise<CanalDoPedido[] | undefined> {
  const [linha] = await gerenciador.query<Array<{ canais: unknown }>>(
    `select payload->'canais' as canais from outbox_eventos
     where id = $1 and tenant_id = $2 and status = 'processando' and reivindicado_em = $3 for update`,
    [pedido.id, tenantId, pedido.desde]
  );
  if (!linha) return undefined;
  const { canais } = linha;
  return Array.isArray(canais) ? CANAIS_DO_PEDIDO.filter((canal) => canais.includes(canal)) : [...CANAIS_DO_PEDIDO];
}

/**
 * Encerra o pedido, ou o devolve para a próxima rodada só com os canais que faltam. Na última tentativa ele fica em falha,
 * visível na central. Sem `faltam` (a tentativa inteira falhou), os canais continuam os mesmos. R4-788-24: os canais em
 * `emEspera` têm um aviso nas mãos do worker e também continuam; se só eles sobraram, a rodada não conta como tentativa. A espera
 * acaba: a reserva abandonada é encerrada por `ProcessadorOutboxComunicacoes`.
 */
export async function devolverOuEncerrarPedido(
  gerenciador: EntityManager, tenantId: string, pedido: PedidoDeAvisos, faltam?: CanalDoPedido[], emEspera: CanalDoPedido[] = []
): Promise<void> {
  const soEspera = faltam?.length === 0 && emEspera.length > 0;
  const encerrado = faltam?.length === 0 && !soEspera;
  await gerenciador.query(
    `update outbox_eventos
     set status = case when $4 then 'processado' when $8 or tentativas < $5 then 'pendente' else 'falhou' end,
         tentativas = case when $8 then greatest(tentativas - 1, 0) else tentativas end,
         processado_em = case when $4 then now() end,
         erro = case when $4 or $8 then null else $6 end,
         reivindicado_em = null,
         payload = payload || $7::jsonb
     where id = $1 and tenant_id = $2 and status = 'processando' and reivindicado_em = $3`,
    [pedido.id, tenantId, pedido.desde, encerrado, MAXIMO_TENTATIVAS, ERRO_AVISO_NAO_GRAVADO,
      JSON.stringify(faltam ? { canais: [...faltam, ...emEspera] } : {}), soEspera]
  );
}
