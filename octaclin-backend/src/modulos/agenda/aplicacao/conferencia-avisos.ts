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
/** R4-788-33: até quando uma reserva do worker segura o pedido se a rodada inteira falha. A reserva abandonada é encerrada aos 10 minutos. */
const PRAZO_RESERVA = '15 minutes';
/** Quantas vezes a gravação de cada canal pode falhar. */
const MAXIMO_FALHAS = 5;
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
  return lerCanais(linha.canais);
}

const lerCanais = (canais: unknown): CanalDoPedido[] => CANAIS_DO_PEDIDO.filter((canal) => !Array.isArray(canais) || canais.includes(canal));

/**
 * Encerra o pedido, ou o devolve para a próxima rodada só com os canais que faltam, contando uma falha para cada um. R4-788-24: os
 * canais em `emEspera` têm um aviso nas mãos do worker e também continuam; se só eles sobraram, a rodada não conta como tentativa.
 * A espera acaba: a reserva abandonada é encerrada por `ProcessadorOutboxComunicacoes`.
 *
 * R4-788-27: o limite é de falhas de cada canal, e não do pedido. O canal que esgotou as dele não encerra o pedido enquanto o outro
 * espera ou ainda pode tentar; até lá, ele continua sendo tentado. O pedido só fica em falha, visível na central, quando nenhum dos
 * que sobraram pode mais. A contagem recomeça se a central o reabrir.
 *
 * R4-788-33: sem `decididos`, a tentativa inteira falhou e ninguém decidiu por canal. As reservas são lidas aqui: o canal que tem uma espera, sem
 * contar falha, e os outros contam. Quando ela termina ou vence, ele volta a contar as próprias.
 */
export async function devolverOuEncerrarPedido(
  gerenciador: EntityManager, tenantId: string, pedido: PedidoDeAvisos, decididos?: { faltam: CanalDoPedido[]; emEspera: CanalDoPedido[] }
): Promise<void> {
  const [linha] = await gerenciador.query<Array<{ consultaId: string; canais: unknown; falhas: Partial<Record<CanalDoPedido, number>> | null }>>(
    `select payload->'canais' as canais, payload->'falhas' as falhas, payload->>'consultaId' as "consultaId" from outbox_eventos
     where id = $1 and tenant_id = $2 and status = 'processando' and reivindicado_em = $3 for update`,
    [pedido.id, tenantId, pedido.desde]
  );
  if (!linha) return;
  const { faltam: falharam, emEspera } = decididos ?? await separarReservados(gerenciador, tenantId, linha.consultaId, lerCanais(linha.canais));
  const falhas = { ...linha.falhas };
  for (const canal of falharam) falhas[canal] = (falhas[canal] ?? 0) + 1;
  const canais = [...falharam, ...emEspera];
  const continua = emEspera.length > 0 || falharam.some((canal) => falhas[canal]! < MAXIMO_FALHAS);
  const status = !canais.length ? 'processado' : continua ? 'pendente' : 'falhou';
  await gerenciador.query(
    `update outbox_eventos
     set status = $3::text, tentativas = case when $4 then greatest(tentativas - 1, 0) else tentativas end,
         processado_em = case when $3::text = 'processado' then now() end, erro = $5::text, reivindicado_em = null,
         payload = (payload - 'falhas') || $6::jsonb
     where id = $1 and tenant_id = $2`,
    [pedido.id, tenantId, status, !falharam.length && emEspera.length > 0, falharam.length ? ERRO_AVISO_NAO_GRAVADO : null,
      JSON.stringify({ canais, ...(status === 'pendente' ? { falhas } : {}) })]
  );
}

/** R4-788-37: pedidos em falha em que a mensagem que o resumo mostra para algum dos canais já saiu. O sorteio não deixa um que continue em falha segurar os outros. */
export function listarFalhasComEnvio(gerenciador: EntityManager, tenantId: string): Promise<Array<{ id: string; consultaId: string }>> {
  return gerenciador.query(
    `select o.id, c.id as "consultaId" from outbox_eventos o join agenda_consultas c on c.tenant_id = o.tenant_id and c.id = (o.payload->>'consultaId')::uuid
     where o.tenant_id = $1 and o.tipo = $2 and o.status = 'falhou' and exists (
       select 1 from jsonb_array_elements_text(o.payload->'canais') canal join mensagens_notificacao m on m.id::text = c.notificacoes->canal->>'mensagemId'
       where m.tenant_id = $1 and m.status = 'enviado')
     order by random() limit 20`,
    [tenantId, EVENTO_CONFERIR_AVISOS]
  );
}

/** Trava o pedido em falha e devolve os canais dele, ou `undefined` se a central o reabriu. */
export async function travarPedidoEmFalha(gerenciador: EntityManager, tenantId: string, id: string): Promise<CanalDoPedido[] | undefined> {
  const [linha] = await gerenciador.query<Array<{ canais: unknown }>>(
    `select payload->'canais' as canais from outbox_eventos where id = $1 and tenant_id = $2 and tipo = $3 and status = 'falhou' for update`,
    [id, tenantId, EVENTO_CONFERIR_AVISOS]
  );
  return linha && lerCanais(linha.canais);
}

/** Tira do pedido em falha, já travado, os canais resolvidos. Sem nenhum, ele termina. */
export async function manterSoAsFalhas(gerenciador: EntityManager, tenantId: string, id: string, canais: CanalDoPedido[]): Promise<void> {
  await gerenciador.query(
    `update outbox_eventos set payload = payload || $3::jsonb${canais.length ? '' : `, status = 'processado', processado_em = now(), erro = null`}
     where id = $1 and tenant_id = $2`,
    [id, tenantId, JSON.stringify({ canais })]
  );
}

async function separarReservados(
  gerenciador: EntityManager, tenantId: string, consultaId: string, canais: CanalDoPedido[]
): Promise<{ faltam: CanalDoPedido[]; emEspera: CanalDoPedido[] }> {
  const linhas = await gerenciador.query<Array<{ tipo: string }>>(
    `select distinct c.tipo from mensagens_notificacao m join canais_notificacao c on c.id = m.canal_id and c.tenant_id = m.tenant_id
     where m.tenant_id = $1 and m.aviso_consulta_id = $2::uuid and m.status = 'processando' and m.tentativa_externa_em > now() - $3::interval`,
    [tenantId, consultaId, PRAZO_RESERVA]
  );
  const reservado = (canal: CanalDoPedido) => linhas.some(({ tipo }) => tipo === canal);
  return { faltam: canais.filter((canal) => !reservado(canal)), emEspera: canais.filter(reservado) };
}
