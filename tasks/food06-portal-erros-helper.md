# FOOD06 — helper compartilhado de erros do portal do paciente (web, R4)

## Problema

A revisão R4 da PR de planos do portal (#651) listou 18 rotas de `octaclin-web/app/api/portal/paciente/**` que devolviam
`await resposta.text()` em qualquer status. O navegador mostra esse texto ao paciente (`lib/portal-api.ts`,
`extrairMensagemErro`): mensagens sem acento, lista do `ValidationPipe` em inglês, "Falha HTTP 500" e, nas rotas de LGPD, a
mensagem de qualquer exceção como 401. Várias rotas não enviavam `no-store` e quatro montavam o caminho sem
`encodeURIComponent`.

## Mudança

- `lib/server/respostas-portal-bff.ts`: `encaminharPortal`, `respostaPortal`, `respostaFalhaPortal` e `mensagemErroPortal`.
  - Sucesso: corpo e `Content-Type` do backend, com `private, no-store` e `Vary: Cookie`.
  - Erro: só `{ mensagem }`, com o mesmo status. Em 400, 409 e 422, uma mensagem de negócio conhecida (igualdade exata, lida até
    8 KiB de JSON) vira o texto próprio de `TRADUCOES_ERRO_PORTAL`; o resto vira o texto fixo do status
    (`MENSAGENS_ERRO_PORTAL`). Nenhum texto do backend passa como veio.
  - Ação que altera dados (`alteraDados`): 5xx ou falha de conexão diz "Não conseguimos confirmar se a ação foi concluída…"
    (PUX-01).
  - Sessão ausente: 401 com texto próprio; outra exceção: 502 sem detalhe.
- As 18 rotas usam o helper; ids do caminho com `encodeURIComponent`. A rota de gestações mantém suas validações próprias.
- Teste `scripts/portal-paciente-bff.spec.ts` com runner próprio, ligado ao `test:authz`. Um teste confere que cada chave de
  `TRADUCOES_ERRO_PORTAL` ainda existe como literal no código do backend; se o backend mudar o texto, o CI falha e a tradução é
  revista.

## Fora do escopo

- As três rotas de planos do portal (PR #651, `lib/server/erros-portal-planos.ts`). Depois do merge das duas, aquele módulo pode
  passar a usar este helper.
- `restricoes/**` já usa `lib/server/restricoes-portal-bff.ts` com mensagem fixa.
- Mudanças de tela sugeridas na revisão UX (botões "Entrar"/"Atualizar" no aviso, campo destacado, contador): BACKLOG.

## Rollback

Reverter os commits. Sem migration, flag ou dado persistido.
