# FOOD06 — R4-01/R4-F06-02 (decisão A), R4-F06-03, R4-02 e prova E3

Correções dos achados das auditorias Codex de 2026-12-08 (`tasks/food06-m12-3a-revisao-codex-2026-12-08.md` e
`tasks/food06-auditoria-r4-codex-restante-2026-12-08.md`). Risco R4: borda HTTP de rotas clínicas, BFF e prova de concorrência.
Sem migration, sem mudança de produto visível e sem alteração da flag.

## R4-01 e R4-F06-02 — chaves especiais no corpo (decisão A do proprietário)

**Fato.** O `ValidationPipe` global (`transform: true`) remove `__proto__`, `prototype` e `constructor` do objeto antes do
class-validator. Um corpo com essas chaves era aceito silenciosamente.

**Decisão A (proprietário, 2026-12-08).** Recusar com 400 nas rotas FOOD06. O corpo original é verificado antes da sanitização
do pipe, e a proteção do framework e a ordem de autenticação continuam como estão.

**Correção.**

- `octaclin-backend/src/infraestrutura/http/guarda-chaves-proibidas-corpo.ts`: uma guarda sem dependências. Ela percorre o
  `req.body` do body-parser, onde `JSON.parse` cria `__proto__` como chave própria, de forma iterativa. Os limites são
  profundidade 64 e 20.000 nós; se passar de um limite, recusa. Ao encontrar uma das três chaves em qualquer nível, responde
  400 `Solicitação inválida.`.
- **Mídia (revisão Codex de 2026-12-08, achado 2).** O parser urlencoded (`qs`) apaga `__proto__` ao montar o objeto, antes
  da guarda. Por isso, quando há corpo declarado (`transfer-encoding` ou `content-length > 0`) e a mídia não é
  `application/json` (com ou sem parâmetros), a resposta é 400 sem olhar a forma parseada. O BFF sempre envia
  `application/json`. Uma requisição sem corpo continua passando pela guarda, e o DTO da rota decide.
- A guarda entra **por último**, depois de JWT, papel, permissão e flag. Por isso a resposta continua 401 sem token, 403 para
  papel ou permissão errados e 403 com a flag desligada.
- Ela foi aplicada em nível de classe nos controladores de restrições: clínico, colaborador, portal, portal-paciente,
  conferência, pendências da carteira, delegações da carteira e representantes. Também foi aplicada em nível de método nas
  rotas de planos `rascunho/cenarios`, `rascunho/cenarios/aplicar` e `publicacao`.
- A rota de confirmação da M04 ficou de fora deste escopo. Ela está coberta pelo briefing M01–M11
  (`tasks/food06-briefing-codex-m01-m11.md`).

**Testes.**

- Unidade (`guarda-chaves-proibidas-corpo.spec.ts`, 14 casos): raiz, aninhado, array, profundidade, nós e corpo vazio.
- HTTP real (`chaves-proibidas-food06.jwt.http.spec.ts`, 11 casos) com JWT, pipe e body-parser reais:
  - corpo válido passa;
  - `__proto__`, `constructor` e `prototype` na raiz e na operação de aplicar, comparar e publicar dão 400 sem chamar o
    serviço;
  - no portal, um corpo de declarar com essas chaves dá 400 sem registrar;
  - a ordem 401/403 é preservada;
  - os metadados confirmam a guarda por último nos 8 controladores e nos 3 métodos.
- Mídia: no teste HTTP, urlencoded com `__proto__[...]`, urlencoded comum, `text/plain`, multipart e corpo sem tipo dão 400
  sem chamar o serviço; sem corpo e JSON com charset passam. Há também casos unitários de `midiaJson`.
- `modulo-restricoes.spec.ts`: o congelamento da lista de guardas foi atualizado de propósito.

## R4-F06-03 — envelope no BFF de comparar cenários

- `executarProxyPlanoAlimentar` ganhou um validador de envelope opcional.
- `envelopeObjetoSemEscopo` exige um objeto JSON na raiz, sem `tenantId` nem `pacienteId`. Os casos abaixo dão 400
  `Solicitação inválida.` com `no-store` e **sem chamar o backend**:
  - JSON inválido;
  - array, `null` ou string na raiz;
  - presença de `tenantId` ou `pacienteId`.
- O validador foi usado em `rascunho/cenarios` e, pela mesma lacuna, em `rascunho/cenarios/aplicar`. A validação completa do
  DTO continua no backend, e o tenant continua vindo da sessão.
- Teste em `octaclin-web/scripts/planos-alimentares-bff.spec.ts`. Ele foi RED antes da correção. Um campo aninhado com nome
  parecido continua passando.

## R4-02 — comentário obsoleto

- O comentário da rota de aplicar dizia que o proxy ainda repassava o corpo de erro do backend. Desde a L2 isso não é verdade:
  o proxy só devolve uma mensagem fixa ou do catálogo.
- O comentário foi corrigido. A rota de comparar também foi atualizada.

## E3 — prova PostgreSQL da corrida entre confirmação e publicação

Os dois testes estão em `rls-isolamento-tenant.integracao.spec.ts` e usam o padrão `disputarPa06`. A primeira transação para
com o lock do paciente; a segunda só é liberada depois que o `pg_blocking_pids` mostra a espera.

- **Confirmação primeiro.** A publicação com a impressão anterior à confirmação responde 409, e a versão continua não
  publicada. Com a impressão da lista atual, a publicação conclui.
- **Publicação primeiro.** A publicação conclui com a lista conferida, e a confirmação espera e conclui depois. A impressão
  antiga deixa de valer.

A flag é simulada como ligada só para o tenant da prova. A concessão `restricoes.confirmar` e uma restrição clínica pendente
são criadas com dados sintéticos.

## Re-revisão Codex (2026-12-08): ressalvas P3

Parecer: aprovável com ressalva. Dois achados P3 nesta PR, ambos de precisão e cobertura.

- **Achado 1: enquadramento.** A regra "há corpo declarado" é uma política sobre o enquadramento HTTP/1.1 entregue ao
  backend, não equivalência com `type-is`:
  - `Transfer-Encoding` presente conta como corpo, mesmo chunked vazio. Sem mídia JSON, dá 400.
  - `Content-Length` maior que zero conta como corpo.
  - `Content-Length: 0` sem mídia passa, e o DTO da rota decide (`type-is` trataria esse caso como corpo).
  - O bootstrap Nest/Express não cria servidor HTTP/2. Se HTTP/2 nativo for adotado, a política precisa ser testada nesse
    transporte antes de ser considerada válida. Proxy implantado não foi testado.
  - O comentário de `declaraCorpo` registra a política.
- **Achado 2: caso "sem tipo".** `fetch` preenche `text/plain` quando o corpo é string, então o teste anterior não omitia o
  cabeçalho. O teste JWT agora usa `node:http`, que envia só os cabeçalhos dados, e um listener no servidor confirma que
  nenhum `Content-Type` chegou. Casos:
  - JSON e `__proto__` com `Content-Length` explícito dão 400;
  - chunked vazio dá 400;
  - `Content-Length: 0` dá 201.
  - Prova de mutação: sem a regra para ausência de tipo, o teste falha (201 em vez de 400).
- **Ordem preservada.** Um teste novo cruza mídia inválida com as negativas anteriores. Sem token dá 401. Papel errado no
  plano e no portal, e flag desligada no portal, dão 403. O serviço não é chamado.

## Gates

Os resultados por gate estão no corpo da PR. Neste ambiente não há Docker, então o PostgreSQL local fica SKIPPED e a prova é
o job "Backend NestJS" da CI (`pnpm test:rls:testcontainers`).

## Rollback

Reverter a PR. Não há estado persistente: a guarda e o validador só recusam requisições, e os testes não alteram schema.
