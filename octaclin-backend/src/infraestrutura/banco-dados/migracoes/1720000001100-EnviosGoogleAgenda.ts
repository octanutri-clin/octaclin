import type { MigrationInterface, QueryRunner } from 'typeorm';

const TENANT_ATUAL = "nullif(current_setting('app.tenant_id', true), '')::uuid";

/**
 * CV-04 fatia 4b (decisões do proprietário, 2026-12-28): pedido de sincronizar uma consulta com o Google Agenda.
 * No máximo um por consulta, gravado junto com ela; enviado o último estado, a linha sai. Só identificadores e contadores: o conteúdo é
 * lido da consulta na hora do envio, e `ultimo_erro` aceita apenas um código, nunca o texto do provedor.
 * `pedido` aumenta a cada mudança da consulta: quem envia só encerra o pedido que leu. `reserva` identifica quem está enviando.
 * `sem_evento_em`: no cancelamento, agendas já conferidas sem o evento (os mesmos hashes de `google_destinos`, da 1098). Valem enquanto
 * `sem_evento_visto` é o `google_visto_ativo` da consulta: se o evento for visto ativo depois, a conferência recomeça.
 * `resumo_visto`: no último pedido feito antes de a consulta começar, o número do resumo do Google que ela tinha. Se ela começa e nenhum
 * resultado mais novo confirmou o conteúdo, a consulta deixa de constar como sincronizada. Nulo: nenhum pedido antes do início.
 * `conexao_vista`: sha256 da credencial cifrada que a última tentativa leu. Uma credencial diferente reabre o pedido bloqueado.
 * `on delete restrict`: enquanto o pedido existir, o banco recusa apagar a consulta.
 * Aditiva e sem preencher nada do passado. Precisa estar aplicada antes do deploy: a consulta grava o pedido na mesma transação.
 * @aplicacao fora-de-banda
 */
export class EnviosGoogleAgenda1720000001100 implements MigrationInterface {
  name = 'EnviosGoogleAgenda1720000001100';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      create table agenda_envios_google (
        id uuid primary key default gen_random_uuid(),
        tenant_id uuid not null references tenants(id) on delete restrict,
        consulta_id uuid not null,
        pedido bigint not null default 1 check (pedido > 0),
        estado varchar(10) not null default 'pendente' check (estado in ('pendente', 'bloqueado')),
        tentativas integer not null default 0 check (tentativas >= 0),
        proxima_tentativa_em timestamptz not null default clock_timestamp(),
        reserva uuid,
        conexao_vista bytea,
        sem_evento_em text[] not null default '{}',
        sem_evento_visto bigint not null default 0,
        resumo_visto bigint,
        ultimo_erro varchar(40) check (ultimo_erro ~ '^[a-z_]+$'),
        criado_em timestamptz not null default clock_timestamp(),
        atualizado_em timestamptz not null default clock_timestamp(),
        constraint ux_agenda_envios_google_consulta unique (tenant_id, consulta_id),
        foreign key (tenant_id, consulta_id) references agenda_consultas(tenant_id, id) on delete restrict
      );
      create index idx_agenda_envios_google_fila on agenda_envios_google (tenant_id, proxima_tentativa_em) where estado = 'pendente';
      alter table agenda_envios_google enable row level security;
      alter table agenda_envios_google force row level security;
      create policy agenda_envios_google_tenant on agenda_envios_google
        using (tenant_id = ${TENANT_ATUAL}) with check (tenant_id = ${TENANT_ATUAL});
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    if (!q.isTransactionActive) throw new Error('Rollback recusado: execute em transacao.');
    await q.query('set local row_security = off');
    await q.query('lock table agenda_envios_google in access exclusive mode');
    const linhas: Array<{ existe: boolean }> = await q.query('select exists(select 1 from agenda_envios_google) as existe');
    if (linhas[0]?.existe !== false) throw new Error('Rollback recusado: ha envios ao Google na fila.');
    await q.query('drop table agenda_envios_google');
  }
}
