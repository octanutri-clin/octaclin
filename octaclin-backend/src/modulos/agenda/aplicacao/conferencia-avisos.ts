import { EntityManager } from 'typeorm';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';

/**
 * CV-04 fatia 4a (R4-788-01): pedido durável de conferir os avisos de uma consulta criada. A requisição grava os avisos
 * junto com a consulta, mas só os entrega depois do Google, com o horário que valer então. Se ela não chegar até lá, a
 * rodada (`ProcessadorConferenciaAvisos`) relê a consulta e gera o aviso atual.
 */
export const EVENTO_CONFERIR_AVISOS = 'agenda.avisos.conferir';

/** O mesmo prazo da rodada de entrega para dar uma reivindicação por perdida. Bem acima de uma criação. */
export const PRAZO_CONFERENCIA_MS = 5 * 60_000;

/** Entrega retida por uma requisição. O instante identifica quem reteve. */
export interface EntregaRetida {
  desde: Date;
  mensagens: string[];
}

/**
 * Retém a entrega dos avisos recém-gravados, na transação que os gravou: o evento de cada um nasce reivindicado por esta
 * requisição. Nenhuma versão o entrega antes do prazo, e depois dele a rodada de entrega o retoma sozinha.
 */
export async function reterEntregaAteConferencia(
  gerenciador: EntityManager, tenantId: string, consultaId: string, mensagens: string[]
): Promise<EntregaRetida> {
  const desde = new Date();
  await gerenciador.query(
    `update outbox_eventos set status = 'processando', reivindicado_em = $2
     where tenant_id = $1 and tipo = 'notificacao.enviar' and status = 'pendente' and payload->>'mensagemId' = any($3::text[])`,
    [tenantId, desde, mensagens]
  );
  await gerenciador.query(
    `insert into outbox_eventos (tenant_id, tipo, status, reivindicado_em, payload)
     values ($1, $2, 'processando', $3, jsonb_build_object('consultaId', $4::text))`,
    [tenantId, EVENTO_CONFERIR_AVISOS, desde, consultaId]
  );
  return { desde, mensagens };
}

/**
 * Libera a entrega e encerra o pedido, se os avisos estiverem resolvidos; senão, o pedido fica para a próxima rodada. Só
 * mexe no que ainda é desta requisição: passado o prazo, outra pode ter assumido.
 */
export async function liberarEntregaConferida(
  gerenciador: EntityManager, tenantId: string, consultaId: string, retida: EntregaRetida, resolvida: boolean
): Promise<void> {
  await gerenciador.query(
    `update outbox_eventos set status = 'pendente', reivindicado_em = null
     where tenant_id = $1 and tipo = 'notificacao.enviar' and status = 'processando' and reivindicado_em = $2
       and payload->>'mensagemId' = any($3::text[])`,
    [tenantId, retida.desde, retida.mensagens]
  );
  await gerenciador.query(
    `update outbox_eventos
     set status = case when $5 then 'processado' else 'pendente' end,
         processado_em = case when $5 then now() end,
         reivindicado_em = case when $5 then reivindicado_em end
     where tenant_id = $1 and tipo = $2 and status = 'processando' and reivindicado_em = $3 and payload->>'consultaId' = $4`,
    [tenantId, EVENTO_CONFERIR_AVISOS, retida.desde, consultaId, resolvida]
  );
}

/**
 * Há aviso do resumo que não vai sair com o conteúdo de agora? É o que está na fila com outra versão, o que o worker
 * suprimiu por estar velho e o que ele ainda está decidindo. Quem chama trava a consulta, para ela não mudar no meio.
 */
export async function temAvisoSuperado(
  gerenciador: EntityManager, consulta: AgendaConsultaOrm, mensagens: string[], chaveVigente: string
): Promise<boolean> {
  if (!mensagens.length) return false;
  const superados = await gerenciador.query<unknown[]>(
    `select 1 from mensagens_notificacao
     where tenant_id = $1 and id = any($2::uuid[]) and (
       status = 'processando'
       or (status = 'pendente' and chave_aviso_logico is distinct from $3)
       or (status = 'cancelado' and erro in ('conteudo_obsoleto', 'template_alterado'))
     ) limit 1`,
    [consulta.tenantId, mensagens, chaveVigente]
  );
  return superados.length > 0;
}
