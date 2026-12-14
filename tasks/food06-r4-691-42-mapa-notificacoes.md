# R4-691-42: mapa de notificações preservado e chave estável no primeiro aviso (R4)

PR independente da #691, por decisão do proprietário de 2026-12-12 ("o que já estava, fazer em uma PR
independente depois"). O achado veio da varredura completa do Codex sobre a #691 (`febb3bd4`) e já existia antes
dela. Base: branch da #701 (R4-691-40/44), que mexe no mesmo trecho; mergear depois da #701. R4: efeitos externos
sobre o paciente e idempotência. Sem migration.

## Fato

1. **Sobrescrita do mapa.** A criação grava a consulta antes de chamar o Google. Se um cancelamento grava o aviso
   enquanto o POST espera resposta, a criação relê a consulta encerrada e não envia confirmação, mas gravava o mapa
   `notificacoes` só com o próprio resultado (`email`, `whatsapp`, `googleCalendar`). `cancelamentoEmail` e
   `cancelamentoWhatsapp` sumiam, com os ids. Repetir o cancelamento pedia outra mensagem para o mesmo aviso.
2. **Primeira criação sem chave.** Duas operações que leem o canal vazio (cancelamento repetido, cancelamento e
   reprocessamento, criação e reprocessamento) criavam duas mensagens com ids diferentes para o mesmo aviso.

## Correção

- `atualizarResultadoIntegracoes` parte do mapa lido sob o lock da consulta e só atualiza os canais da criação:
  `{ ...gravado, ...canaisDaCriacao, googleCalendar }`. A regra do template superado (R4-691-31) continua valendo.
- Novo `criarPrimeiroAviso`, usado na criação e no fim de `reprocessarNotificacao` (canal sem mensagem):
  - a mensagem é pedida com uma chave de idempotência estável por tenant (índice único), consulta, aviso lógico
    (tipo e versão) e canal;
  - a chave é `aviso-inicial:` mais um SHA-256 do id do canal e do índice cego HMAC do aviso lógico
    (`gerarChaveAvisoConsulta`, o mesmo de `chave_aviso_logico`). Nem o id da consulta nem a versão (hash de PII)
    entram em claro;
  - a mensagem devolvida pela chave pode ser de outra operação. Antes de publicar, ela passa pela mesma conferência
    do caminho automático (`percorrerCadeiaDoAviso`, extraído sem mudança de comportamento do laço de
    `reprocessarNotificacao`). Já enviada vira `enviado`, em envio ou com tentativa ambígua fica em falha
    reprocessável, e pendente com o conteúdo atual é publicada;
  - a primeira criação usa sempre a conferência automática (`preservarFalha`), como antes, quando a mensagem saía
    sem marca explícita, inclusive no reprocessamento explícito.
- Conteúdo diferente (outro horário, contato, consulta ou tipo de aviso) gera outra chave: o aviso novo não reaproveita
  a mensagem antiga.

## Limites

- Duas operações com a mesma chave podem publicar o mesmo id duas vezes. A fila deduplica por `jobId`, e o worker
  serializa por consulta e canal.
- Uma conferência obsoleta (consulta ou template mudaram no meio) devolve o id criado como `pendente`, sem publicar.
  A próxima conferência parte dele.
- O resultado do Google gravado pela criação continua sendo o da criação. O achado trata só dos canais de aviso.

## Testes

`servico-agenda.spec.ts`, bloco "R4-691-42". RED na base, com a fixture corrigida, depois GREEN:
- criação que termina depois de um cancelamento preserva `cancelamentoEmail` e `cancelamentoWhatsapp`, e atualiza
  os próprios canais e o Google;
- duas operações que leem o canal vazio (reprocessamento, cancelamento repetido) pedem a mesma chave, uma por canal;
- a chave muda com horário, consulta e tipo de aviso, e não contém id da consulta nem o índice cego;
- a mensagem devolvida pela chave já enviada não é publicada de novo (`enviado`), e a pendente é publicada;
- a primeira criação é conferida no caminho automático, sem retomada explícita.

## Rollback

Reverter os commits da PR. Não há migration. Mensagens já criadas com a chave `aviso-inicial:` continuam válidas:
a chave só é lida pela idempotência.
