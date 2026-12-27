import type { MigrationInterface, QueryRunner } from 'typeorm';

const TENANT_ATUAL = "nullif(current_setting('app.tenant_id', true), '')::uuid";

/**
 * CV-04 fatia 3a (decisão do proprietário, 2026-12-23): fila dos eventos do Google a apagar quando a ficha é eliminada.
 * Uma linha por consulta que ainda pode ter evento. Só identificadores: o vínculo é lido na consulta na hora de apagar,
 * e `ultimo_erro` aceita apenas um código, nunca o texto do provedor.
 * `on delete restrict`: enquanto a tarefa existir, o banco recusa apagar a consulta, que é quem leva ao evento.
 * Aditiva. Precisa estar aplicada antes do deploy: a eliminação grava a tarefa na mesma transação.
 * @aplicacao fora-de-banda
 */
export class RemocoesGoogleAgenda1720000001097 implements MigrationInterface {
  name = 'RemocoesGoogleAgenda1720000001097';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      create table agenda_remocoes_google (
        id uuid primary key default gen_random_uuid(),
        tenant_id uuid not null references tenants(id) on delete restrict,
        consulta_id uuid not null,
        estado varchar(10) not null default 'pendente' check (estado in ('pendente', 'bloqueada', 'concluida')),
        tentativas integer not null default 0 check (tentativas >= 0),
        proxima_tentativa_em timestamptz not null default now(),
        ultimo_erro varchar(40) check (ultimo_erro ~ '^[a-z_]+$'),
        concluida_em timestamptz,
        criado_em timestamptz not null default now(),
        atualizado_em timestamptz not null default now(),
        constraint ux_agenda_remocoes_google_consulta unique (tenant_id, consulta_id),
        constraint ck_agenda_remocoes_google_concluida check ((estado = 'concluida') = (concluida_em is not null)),
        foreign key (tenant_id, consulta_id) references agenda_consultas(tenant_id, id) on delete restrict
      );
      create index idx_agenda_remocoes_google_fila on agenda_remocoes_google (tenant_id, proxima_tentativa_em) where estado = 'pendente';
      alter table agenda_remocoes_google enable row level security;
      alter table agenda_remocoes_google force row level security;
      create policy agenda_remocoes_google_tenant on agenda_remocoes_google
        using (tenant_id = ${TENANT_ATUAL}) with check (tenant_id = ${TENANT_ATUAL});
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    if (!q.isTransactionActive) throw new Error('Rollback recusado: execute em transacao.');
    await q.query('set local row_security = off');
    await q.query('lock table agenda_remocoes_google in access exclusive mode');
    const linhas: Array<{ existe: boolean }> = await q.query(
      `select exists(select 1 from agenda_remocoes_google where estado <> 'concluida') as existe`
    );
    if (linhas[0]?.existe !== false) throw new Error('Rollback recusado: ha eventos do Google por apagar.');
    await q.query('drop table agenda_remocoes_google');
  }
}
