# R4-691-40 e R4-691-44: ficha conferida antes de gravar o aviso e antes do Google (R4)

PR independente da #691, por decisão do proprietário de 2026-12-12 ("o que já estava, fazer em uma PR
independente depois"). Os achados vieram da varredura completa do Codex sobre a #691 (`febb3bd4`) e já existiam
antes dela. R4: ciclo de vida da ficha (PHI) e efeitos externos. Sem migration.

Os outros achados anteriores à #691 saem em PRs próprias, nesta ordem:
- R4-691-42: mapa de notificações sem sobrescrever o cancelamento, e chave estável na primeira criação;
- R4-691-43: ordem da propagação para o Google.

## R4-691-40: mensagem e outbox gravadas depois do início da eliminação

**Fato.** A agenda relia a ficha e chamava `dispararMensagemSistema`. Esse caminho lê a ficha no escopo padrão:
não filtra `DELETED`, não trava e não valida escrita. Se a ficha mudasse durante a leitura do canal ou do
template, a mesma transação gravava a mensagem (com destinatário e conteúdo da consulta) e a outbox. A releitura
seguinte da agenda já via `ficha_indisponivel`, mas os registros estavam gravados. O worker suprimia o envio.

**Correção.**
- Nova entrada `ServicoComunicacoes.dispararAvisoAgenda`, só para os avisos da agenda (agendamento, cancelamento
  e reprocessamento). Ela usa o mesmo caminho de `dispararMensagemSistema`, mas:
  - lê a ficha sem `DELETED`;
  - trava a ficha em `FOR SHARE` até o commit da mensagem e da outbox;
  - se a ficha não aceita escrita (`DELETION_PENDING`, `DELETED` ou ausente), devolve `null` sem gravar nada.
- A agenda trata `null` como `ignorado/ficha_indisponivel`.
- A releitura da ficha antes de publicar continua com a agenda.
- Os demais chamadores de `dispararMensagemSistema` são workers (follow-ups, lembretes, recall, reagendamento
  após falta, retornos) e ficam na CV-04.

## R4-691-44 (parte anterior à #691): espera pelo token OAuth antes do POST, do PATCH e do DELETE

**Fato.** A #691 já tinha corrigido o cancelamento: o `sendUpdates` do DELETE é decidido depois do token
(`decidirAvisoNoEnvio`). Ainda restavam:
- na criação, a última leitura da ficha acontecia antes da busca da conexão do profissional;
- criação, remarcação e reprocessamento esperavam o token OAuth e montavam o POST ou o PATCH sem reler a ficha;
- o reprocessamento do DELETE (agenda e central operacional) não relia a ficha depois do token.

**Correção.**
- O adaptador do Google ganha `confirmarNoEnvio` em `criarEvento` e `atualizarEvento`. A conferência roda
  depois do token e imediatamente antes de montar a requisição. `false` não chama o Google e devolve
  `ficha_indisponivel`.
- Na criação, a releitura da ficha passa para depois da busca da conexão. O POST também confere no envio.
- A remarcação confere no envio do PATCH.
- O reprocessamento, na agenda e na central, confere no envio:
  - no POST e no PATCH;
  - no DELETE, por `decidirAvisoNoEnvio`. Reprocessar é escrita: ficha que deixou de aceitá-la aborta o DELETE.
- O que acontece depois do Google não mudou: o resultado é gravado ou descartado pela mesma releitura de sempre.

**Janela residual (opção C, já aceita).** Entre a última leitura e o envio HTTP ainda existe uma janela. Ela é
pequena e fica com a eliminação (CV-04), que cancela eventos externos.

## Testes

- `servico-comunicacoes.spec.ts`:
  - `DELETION_PENDING` e `DELETED` devolvem `null` sem gravar mensagem nem outbox;
  - ficha ativa grava sob `FOR SHARE`, filtrando `DELETED`;
  - o reenvio explícito continua marcado;
  - canal inexistente continua sendo erro.
- `servico-agenda.spec.ts`:
  - `null` da comunicação vira `ficha_indisponivel` sem publicar;
  - transição durante a busca da conexão: o adaptador não é chamado;
  - transição durante o OAuth na criação, remarcação e reprocessamento (POST, PATCH e DELETE), com controles ativos.
- `servico-google-calendar.spec.ts`: a conferência roda depois do token e antes do POST ou PATCH; `false` não
  chama o Google.
- `servico-operacoes.spec.ts`: reprocessamento pela central no POST, no PATCH e no DELETE, com controles.

## Rollback

Reverter os commits da PR. Não há migration nem dado persistente novo.
