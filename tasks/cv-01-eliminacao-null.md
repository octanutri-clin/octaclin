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
- Execução em ensaio e produção: feita pelo proprietário em 2026-12-10, só a contagem (somente leitura, transação
  encerrada em `ROLLBACK`), com a versão versionada do script e a role owner de cada alvo. Saída copiada só com os
  números:

  | Alvo | `tenants_existentes` | `tenants_verificados` | `fichas_eliminadas` | `fichas_com_residuo` | `tenants_afetados` |
  | --- | --- | --- | --- | --- | --- |
  | Staging | 2 | 2 | 0 | 0 | 0 |
  | Produção | 1 | 1 | 0 | 0 | 0 |

  Nas duas linhas, `com_contato`, `com_nascimento`, `com_referencia_externa` e `com_retencao` também deram 0. O passo 3
  do runbook se aplica: não há resíduo, a limpeza não foi executada e o backfill está encerrado nos dois alvos.
  - **Por que deu zero:** nenhum dos dois alvos tinha ficha eliminada. Por isso, o resultado não exercita o caminho de
    resíduo real; esse caminho continua provado só pelo teste de CI.
  - **Conferência do número de tenants (passo 2 do runbook):** o proprietário confirmou em 2026-12-10 ("Tenants
    conferem") que 2 em staging e 1 em produção batem com o inventário esperado de cada alvo.
  - **Backups anteriores à PR #680:** continuam cobertos pelo passo 5 da reaplicação após restore.

### Revisão Codex R4 da PR #681 (2026-12-09)

Reprovada no HEAD `065edc51` com três P2. Correções no HEAD seguinte:

- **R4-681-01.** O teste dos scripts dependia de uma conexão administrativa que só existe no modo Testcontainers e
  falharia no service container do CI. Agora os dois modos têm conexão administrativa explícita (Testcontainers: owner
  do container; CI: `RLS_PROVA_ADMIN_BANCO_*`, superusuário do service container descartável). Sem ela, o caso falha e
  não é pulado. O caso cria a role `cv01_dono_prova` (sem `SUPERUSER`, sem `BYPASSRLS`). Ela recebe a propriedade de
  `tenants`, `pacientes` e `tombstones_exclusao_lgpd` e roda os scripts. Antes, o caso confere `rolsuper=false`,
  `rolbypassrls=false` e `relforcerowsecurity=true`. No `finally`, devolve a propriedade ao owner original, sem
  `drop owned`. Há controles `ACTIVE`, `ARCHIVED`, `RETENTION_HELD` e `DELETION_PENDING`. As fixtures continuam
  gravadas pela role runtime.
- **R4-681-02.** A promoção aceitava 0/0 e os scripts emitiam sucesso com o alvo sem tenants. Agora os três scripts
  abortam se o alvo não tiver tenants ou se o número percorrido divergir do inventário. O runbook exige
  `tenants_verificados = tenants_existentes > 0`, conferido com o inventário esperado no alvo. Prova: o teste cria um
  banco vazio sintético e espera o erro dos três scripts.
- **R4-681-03 (preexistente).** No runbook, a listagem de tombstones posteriores ao backup era um `SELECT` direto. Com
  a RLS forçada, ela devolveria zero e pareceria "nada a reaplicar". O script novo
  `scripts/lgpd/listar-tombstones-desde.sql` lista por tenant, valida o inventário e é somente leitura. A promoção agora
  exige que o inventário da reaplicação esteja fechado. Prova: no teste, o `SELECT` direto do owner devolve 0 e o
  script lista os tombstones de A e de B.
- Ensaio local (PostgreSQL 16 descartável, schema reduzido, owner sem `BYPASSRLS`, RLS forçada):
  - os três scripts abortam sem tenants;
  - o `SELECT` direto devolve 0 tombstones e a listagem devolve 2 (A e B), excluindo o anterior ao ponto no tempo;
  - o executor do teste, com o cliente `pg`, devolve números e linhas iguais aos do `psql`.
- `validar-documentacao.ps1` falha igual na base e no HEAD (checklist da Fase 321). É preexistente e fica fora desta PR.

### Re-revisão Codex R4 da PR #681 (2026-12-09)

Reprovada no HEAD `01b7485a`: R4-681-01/02/03 resolvidos, CI verde nos dois modos de PostgreSQL, dois achados novos.
Correções no HEAD seguinte:

- **R4-681-04 (P2).** Fora do Testcontainers, a conexão administrativa aceitava qualquer destino configurado. Agora o
  destino é validado pela conexão runtime **antes** de conectar como administrador e conferido de novo depois:
  - Testcontainers: a marca `descartavel-testcontainers-<uuid>` é gravada pelo próprio harness em
    `comment on database`;
  - CI: exige `GITHUB_ACTIONS=true`, host local e a marca `descartavel-ci-<run>-<tentativa>`, gravada pelo passo de
    provisionamento do workflow.

  Role e banco vazio têm nomes únicos por execução e o caso só remove o que criou, sem `drop ... if exists`. No
  `finally`, cada restauração e cada revogação rodam mesmo se outra falhar; as falhas são reunidas num `AggregateError`.
- **R4-681-05 (P3).** O NOTICE da limpeza passou a emitir `tenants_existentes`. O teste confere esse número contra a
  contagem e contra `tenants_percorridos`. O runbook cita os campos da limpeza.

### Segunda re-revisão Codex R4 da PR #681 (2026-12-09)

Aprovável no HEAD `fb08d69a`: R4-681-04 e R4-681-05 resolvidos e CI verde nos dois modos de PostgreSQL (Testcontainers
15/15 suítes, 410/410 testes). Um P3 de diagnóstico, corrigido no HEAD seguinte:

- **R4-681-06.** Se a limpeza falhasse depois de uma falha do caso, o erro da limpeza substituía o do caso. Os erros ao
  fechar conexões eram descartados, e uma falha na conferência da marca, depois de conectar como administrador, deixava
  a sessão aberta. Correção:
  - o erro do caso fica no índice 0 do `AggregateError` e só é relançado sozinho quando a limpeza não falha;
  - as falhas de `end()` entram na agregação;
  - a sessão administrativa é encerrada se a própria conferência lançar erro.
