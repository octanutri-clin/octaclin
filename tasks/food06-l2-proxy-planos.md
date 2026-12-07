# FOOD06 L2 — erro do backend no proxy de planos (2026-12-06)

Lacuna L2 da reauditoria de 2026-12-06 (PR #649), também registrada como R4 P3-1 da M12-2.
Risco R4 (BFF, exposição de dado em resposta HTTP). Só web.

## Problema

`app/api/pacientes/[id]/planos-alimentares/_proxy.ts` (`executarProxyPlanoAlimentar`) devolvia `await resposta.text()` com o
status original, inclusive em 4xx e 5xx. As telas não mostram esse texto em 401, 403, 404 e 5xx, mas a resposta HTTP do BFF o
continha. O proxy atende 37 arquivos de rota de planos (pacientes, modelos, receitas, alimentos, favoritos, medidas, cenários,
publicação e outros), incluindo os proxies de alimentos personalizados e de análises factuais, que o reutilizam.

Os proxies de grupos (FOOD04), receitas (FOOD07) e análises factuais já devolviam mensagens fixas.

## Mudança

- Para status 400 ou mais, o proxy lê até 8 KiB do corpo e responde `{ mensagem }` em JSON, com o mesmo status e
  `Cache-Control: private, no-store`. Nenhum outro campo do backend é repassado.
- `lib/server/erros-backend-planos.ts` escolhe a mensagem:
  - **400, 409 e 422:** o texto do backend passa só se for idêntico a um texto do catálogo ou, em 400, se casar com um molde
    de validação do plano. Fora disso, a mensagem fixa do status, igual ao padrão de `classificarFalhaInterface`. Por isso a
    tela fica igual à de antes quando o texto não é aproveitado.
  - **Qualquer status:** as mensagens fixas do próprio BFF (sem conexão, cold start, caminho inválido, reautenticação)
    continuam chegando. Elas agora são constantes exportadas por `lib/server/sessao-bff.ts`.
  - **Demais casos:** a mensagem fixa do status (401, 403, 404, 413, 429 ou a padrão).
- O catálogo `lib/server/mensagens-backend-planos.gerado.ts` é gerado por `scripts/gerar-mensagens-backend-planos.mjs` a partir
  do código de `octaclin-backend/src/modulos/planos-alimentares`. Ele inclui:
  - os literais de `BadRequest`, `Conflict` e `UnprocessableEntityException`;
  - os literais dos erros de domínio repassados com `erro.message`;
  - os moldes de validação do plano. Cada interpolação vira um padrão restrito: índice de 1 a 999, limite numérico,
    chave de `NutrientesPorcaoPlano` ou o rótulo composto só por índices. Uma interpolação desconhecida faz o gerador falhar.
- O runner `test:planos-alimentares:bff` (dentro de `test:authz`) roda o gerador com `--check`. Se o backend mudar uma
  mensagem, o CI acusa, e o texto novo não passa até o catálogo ser regenerado.

## Efeito na tela

- Mensagens do `ValidationPipe` (em inglês, com nome de campo) e textos montados em tempo de execução fora dos moldes passam a
  aparecer como "Confira os dados informados e tente novamente." ou "Os dados foram alterados em outra operação. Atualize e tente
  novamente.".
- Mensagens de produto do backend (conflitos e validações de publicação) continuam iguais.
- Paciente: N/A, porque o portal não usa este proxy.

## Limites

- O catálogo confia que os literais do backend não carregam dado de paciente. Por construção são constantes do código.
- A mensagem dinâmica "backend retornou HTML" de `sessao-bff.ts` vira a mensagem fixa nas rotas deste proxy; a tela já a
  ignorava em 5xx.
- Os specs Playwright interceptam `/api` no navegador e não exercitam o BFF. A prova do proxy é o teste do BFF em Node.

## Revisão R4

Revisão pelo `tenant-security-reviewer`. É o mesmo modelo do autor, portanto **não é independente**. Veredito: aprovável, sem P0
nem P1.

- **P3 aplicados:**
  - o corpo do backend é cancelado quando a leitura limitada falha, inclusive com `Content-Length` acima do limite;
  - o teste exige que cada uma das 19 rotas chegue ao backend, em vez de tolerar até quatro sem chamada.
- **Ganho registrado:** o 502 de `normalizarRespostaBackend` monta a mensagem com o caminho, que contém o id do paciente.
  Antes ela chegava ao navegador; nas rotas deste proxy agora vira a mensagem fixa.
- **P3 que já existiam, sem mudança:**
  - exceção não prevista no proxy vira o 500 padrão do Next, sem `Cache-Control` explícito;
  - não há timeout se o backend travar o envio do corpo de erro, como já acontecia com `resposta.text()`.

## Lacuna residual (P2, já existia, fora desta PR)

Três rotas do portal do paciente ainda repassam o corpo de erro do backend com `resposta.text()`:

- `app/api/portal/paciente/planos-alimentares/route.ts`;
- `app/api/portal/paciente/planos-alimentares/[planoId]/route.ts`;
- `app/api/portal/paciente/plano-alimentar/itens/[itemId]/escolha/route.ts`. Esta também não envia `no-store` nas respostas
  e lê o corpo sem limite.

Proposta: uma PR própria, R4, com o mesmo canário. Ela tem impacto ao paciente e exige a revisão UX paciente.

## Rollback

Reverter os commits. Não há migration, flag nem dado persistido.
