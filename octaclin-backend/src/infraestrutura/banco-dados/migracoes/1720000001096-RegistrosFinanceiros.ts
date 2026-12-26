import type { MigrationInterface, QueryRunner } from 'typeorm';

const TENANT_ATUAL = "nullif(current_setting('app.tenant_id', true), '')::uuid";

/**
 * CV-03 P6 (decisões 9 e 10 do proprietário, 2026-12-24): o que sobra de um pagamento quando a consulta ou o pacote é
 * apagado. Só data, valor, forma e situação; o pagador é um código (HMAC por clínica), sem nome, ficha ou consulta.
 * Sem política de UPDATE nem de DELETE: o registro não muda, e apagar depois de 6 anos (decisão 11) exige outra
 * migration, com a aprovação da clínica.
 * `agenda_consultas.google_escritas_respondidas` (R4-756-01): `true` só na consulta criada pela versão que grava a coluna,
 * enquanto toda escrita no Google teve a resposta gravada antes da seguinte. Nas linhas que já existem, a falta de id e
 * de resumo não prova que o evento nunca foi criado.
 * Aditiva. Precisa estar aplicada antes do deploy: o relatório lê a tabela e a agenda grava a coluna.
 * @aplicacao fora-de-banda
 */
export class RegistrosFinanceiros1720000001096 implements MigrationInterface {
  name = 'RegistrosFinanceiros1720000001096';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      create table registros_financeiros (
        id uuid primary key default gen_random_uuid(),
        tenant_id uuid not null references tenants(id) on delete restrict,
        origem varchar(10) not null check (origem in ('consulta', 'pacote')),
        situacao varchar(20) not null,
        referencia_em timestamptz not null,
        profissional_id uuid,
        codigo_pagador varchar(43) not null check (codigo_pagador ~ '^[A-Za-z0-9_-]{43}$'),
        valor_centavos integer not null check (valor_centavos between 0 and 100000000),
        forma_pagamento varchar(30),
        status_pagamento varchar(20) not null check (status_pagamento in ('pendente', 'pago', 'isento')),
        pago_em timestamptz,
        criado_em timestamptz not null default now(),
        constraint ck_registros_financeiros_pago_em check ((status_pagamento = 'pago') = (pago_em is not null)),
        constraint ck_registros_financeiros_situacao check (
          (origem = 'consulta' and situacao in ('agendada', 'reagendada', 'concluida', 'falta', 'cancelada'))
          or (origem = 'pacote' and situacao in ('ativo', 'cancelado'))),
        foreign key (tenant_id, profissional_id) references profissionais(tenant_id, id) on delete restrict
      );
      create index idx_registros_financeiros_referencia on registros_financeiros (tenant_id, origem, referencia_em);
      alter table registros_financeiros enable row level security;
      alter table registros_financeiros force row level security;
      create policy registros_financeiros_leitura on registros_financeiros for select using (tenant_id = ${TENANT_ATUAL});
      create policy registros_financeiros_criacao on registros_financeiros for insert with check (tenant_id = ${TENANT_ATUAL});
      alter table agenda_consultas add column google_escritas_respondidas boolean not null default false;
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    if (!q.isTransactionActive) throw new Error('Rollback recusado: execute em transacao.');
    await q.query('set local row_security = off');
    await q.query('lock table registros_financeiros in access exclusive mode');
    const linhas: Array<{ existe: boolean }> = await q.query('select exists(select 1 from registros_financeiros) as existe');
    // A origem já foi apagada: esta é a única cópia do pagamento.
    if (linhas[0]?.existe !== false) throw new Error('Rollback recusado: preservar os registros financeiros.');
    // Sem a coluna, a consulta volta a contar como não provada: a limpeza a mantém.
    await q.query('alter table agenda_consultas drop column google_escritas_respondidas');
    await q.query('drop table registros_financeiros');
  }
}
