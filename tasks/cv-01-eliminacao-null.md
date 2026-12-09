# CV-01: eliminação LGPD grava NULL explícito

Risco R4 (PHI/PII, persistência). Origem: auditoria Codex do ciclo de vida da ficha (2026-12-08), achado P2 CV-01.
Ordem aprovada pelo proprietário: PR B, depois da PR A (#679).

## Defeito

`ServicoPacientes.solicitarEliminacaoDadosLgpd` marcava a ficha `DELETED` atribuindo `undefined` a
`contatoCriptografado`, `dataNascimento`, `referenciaExterna`, `retentionReason` e `retentionUntil` e chamava `save`.
O TypeORM não inclui propriedades `undefined` no `UPDATE`. Numa linha já preenchida, contato, nascimento, referência
externa e a retenção anterior continuavam gravados depois de a operação responder `DELETED`. O teste de unidade antigo
inspecionava só a entidade entregue ao mock de `save`, por isso não pegava o defeito.

## Correção

Depois do `save`, na mesma transação e sob o `pessimistic_write` da ficha, um `UPDATE` explícito grava `NULL` nas cinco
colunas. O `where` exige tenant, id e `status_ciclo_vida = 'DELETED'`. Se a linha atingida não for exatamente uma,
a operação lança `InternalServerErrorException`; a transação é desfeita e nenhum tombstone é gravado.

O caminho `RETENTION_HELD` (guarda vigente) não muda e não limpa dados pessoais.

## Fora do escopo

- CV-02 (fichas `DELETED` alcançáveis por carteira ou conta em outras famílias), CV-03 (inventário de retenção por
  família) e CV-04 (entregas assíncronas): PRs próprias.
- Ficha já eliminada antes desta correção com dados residuais: não há backfill aqui. Corrigir linhas existentes exige
  procedimento deliberado fora de banda, com alvo confirmado; fica como pendência para decisão do proprietário.
- `usuarioId`, `profissionalResponsavelId` e `arquivadoEm` continuam preservados, como antes.

## Testes

- Unidade (`servico-pacientes.spec.ts`), RED antes do GREEN: a eliminação emite um único `update pacientes` com as cinco
  colunas em `NULL`, filtrado por tenant, id e `DELETED`; uma limpeza que atinge 0 linhas desfaz a eliminação sem
  tombstone; a guarda vigente não emite limpeza.
- PostgreSQL (`rls-isolamento-tenant.integracao.spec.ts`, "CV-01"): ficha sintética em `RETENTION_HELD` com prazo vencido
  e sem registro clínico. Depois da eliminação, a releitura no banco mostra as cinco colunas `NULL`, `deleted_at`
  preenchido, base legal de eliminação, nome substituído, hashes vazios e tombstone. Uma ficha vizinha do mesmo tenant
  fica idêntica. Segunda eliminação: conflito. Tenant B não alcança a ficha.
- A fonte runtime da suíte passou a registrar `TombstoneExclusaoLgpdOrm`.

## Rollback

Revert da PR. Sem migration. Linhas eliminadas depois desta correção ficam com as colunas em `NULL`; o revert não
recupera esses valores, e isso é o comportamento pedido pela eliminação LGPD.

## Revisão Codex R4 (2026-12-09)

Aprovável no HEAD `c0aa0462`, com um P3 de cobertura, corrigido no HEAD seguinte:

- **R4-680-01.** O negativo entre tenants reutilizava o usuário do tenant A e aceitava qualquer erro. Agora usa o usuário
  e o profissional válidos do tenant B, exige `NotFoundException` de ficha e confirma, por SQL na role runtime com o
  contexto do tenant B, que os ids das fichas de A não aparecem.

## Resíduos de fichas já eliminadas (decisão do proprietário, 2026-12-09)

Decisão: medir antes de mexer; limpar fora de banda só se houver resíduo; cobrir também o restore de backup.

- `scripts/lgpd/cv01-contar-residuos-eliminacao.sql`: somente leitura, devolve só números.
- `scripts/lgpd/cv01-limpar-residuos-eliminacao.sql`: irreversível e idempotente, só em fichas `DELETED` com resíduo.
- Os dois percorrem `tenants` e fixam `app.tenant_id` por tenant, porque `pacientes` tem RLS forçada também para o
  owner sem `BYPASSRLS`. A primeira versão da contagem, entregue fora do repositório, não fazia isso e daria resultado
  inválido nesse caso; use a versão versionada.
- `RUNBOOK_BACKUP_RESTORE.md`: procedimento de backfill e passo novo após restore (a aplicação recusa eliminar de novo
  uma ficha `DELETED`, então a reaplicação de tombstones não limpa resíduos vindos de backup antigo).
- Prova: teste "CV-01 scripts de resíduos" na suíte de RLS (CI) e execução local em PostgreSQL 16 descartável com
  schema reduzido, RLS forçada e owner sem `BYPASSRLS`: contagem 2 resíduos em 2 tenants, limpeza de 2, recontagem 0,
  segunda limpeza 0, fichas `ACTIVE` e `RETENTION_HELD` intactas.
- Execução em ensaio e produção: pendente, pelo proprietário, conforme o runbook.
