# FOOD06: correções da auditoria R4 independente (Codex, 2026-12-08)

Pareceres de origem:
- `tasks/food06-m12-3a-revisao-codex-2026-12-08.md`, com os achados R4-01 e R4-02;
- `tasks/food06-auditoria-r4-codex-restante-2026-12-08.md`, com os achados R4-F06-01 a 04 e a prova E3 que falta.

Este arquivo registra o que cada PR corrige. A flag continua desligada. Mobile segue NO-GO.

| Achado | Prioridade | PR | Estado |
| --- | --- | --- | --- |
| R4-F06-01: o resumo do portal devolve gravidade e id de catálogo | P2 | `claude/food06-r4-f06-01-portal-projecao` | Corrigido, aguarda CI e revisão do Codex |
| R4-F06-04: autorização da equipe não exclui ficha `DELETED` | P2 | a seguir | Pendente |
| R4-01 e R4-F06-02: chaves especiais aceitas pelo pipe | P3 | a seguir | Pendente. O proprietário decidiu pela opção A (recusar com 400) |
| R4-F06-03: o BFF de comparar não recusa `tenantId`/`pacienteId` | P3 | a seguir | Pendente |
| R4-02: comentário obsoleto na rota de aplicar | P3 | a seguir | Pendente |
| E3: prova PostgreSQL da corrida entre confirmação e publicação | — | a seguir | Pendente |

## R4-F06-01: projeção do portal

Risco R4 (PHI no portal). A decisão Q-E (2026-11-17) diz para não mostrar a gravidade no portal. A web já descartava o campo, mas o
backend ainda o enviava, junto com o id de catálogo do alvo.

**Correção:**
- `projetarResumoPortal` (domínio) passa a levar só o tipo do alvo, sem gravidade e sem id.
- `projetarResumo` no controlador do portal faz a mesma allowlist. Mesmo que um serviço futuro traga esses campos, eles não
  chegam à resposta.
- O `alvoDeclarado` continua. É o texto que o próprio paciente informou.
- Natureza e subtipo continuam. A web precisa deles para agrupar a lista.

**TDD:**

1. RED: os testes de domínio e o HTTP com guardas reais esperavam a ausência dos campos e receberam os dois.
2. GREEN: os testes passam depois da correção.

Testes alterados ou novos:
- domínio `projecao-portal-restricoes.spec.ts`;
- HTTP `controlador-portal-restricoes-paciente.jwt.http.spec.ts`, com canários `CANARIO_GRAVIDADE` e `CANARIO_ALVO_CATALOGO`
  vindos do serviço;
- serviço `servico-portal-restricoes.pedidos.spec.ts`, cuja expectativa antiga incluía o id;
- PostgreSQL `rls-isolamento-tenant.integracao.spec.ts`: uma alergia grave e de catálogo, confirmada, sai no resumo só com o
  tipo do alvo.

**Rollback:** reverter o commit. Não há migration nem formato persistido novo, e a web já ignorava os dois campos.

| Gate | Resultado |
| --- | --- |
| Jest `planos-alimentares` (2.761 testes) | PASS (7 skipped, já existentes) |
| Jest `pacientes` e `profissionais` | PASS |
| Backend `typecheck` e `build` | PASS |
| PostgreSQL/Testcontainers local | SKIPPED: o daemon do Docker não está disponível nesta sessão. A prova é o job "Backend NestJS" da PR |
| Web | NA: nenhuma mudança. A web já descartava os campos (`lib/restricoes-portal.ts`) |
| UX | NA: a tela não muda, porque a web nunca mostrou esses campos |
| Revisão R4 | Pendente: a revisão independente das correções é do Codex |
| HawkScan | SKIPPED: sem `HAWK_API_KEY` |
