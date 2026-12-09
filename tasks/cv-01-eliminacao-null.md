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
