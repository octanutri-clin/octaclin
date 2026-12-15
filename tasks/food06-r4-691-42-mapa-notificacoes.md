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
- Uma conferência obsoleta (consulta ou template mudaram no meio) ou ficha bloqueada não grava nada no canal
  (R4-703-01): o resultado gravado, inclusive de uma operação mais recente, fica como está. A mensagem criada
  fica com a outbox, e o worker a confere antes de enviar.
- Corrida residual na âncora da ocorrência (R4-703-04): se outro aviso lógico sair entre a leitura da âncora e a
  criação, duas operações da mesma volta podem pedir chaves diferentes. O worker continua suprimindo o aviso cuja
  última saída no canal já é o mesmo aviso lógico.
- O resultado do Google gravado pela criação continua sendo o da criação. O achado trata só dos canais de aviso.

## Reconferência Codex (R4-703-01..04)

- R4-703-01: a gravação da criação passou a conferir, por canal (e-mail e WhatsApp), sob o lock da consulta:
  - conferência obsoleta (`null`) e template superado mantêm o canal;
  - a criação partiu do canal vazio: id diferente já gravado é de outra operação e fica;
  - resultado com id de uma versão do aviso que já não vale (remarcação no meio) não é gravado;
  - pendente ou falha não rebaixam um `enviado` gravado para a mesma mensagem (também na mescla do
    reprocessamento, que antes só protegia contra a falha).
- R4-703-02: falha da conferência depois de gravar a mensagem e a outbox não derruba a criação nem o
  cancelamento: o canal fica em falha com o mesmo id e texto fixo, e o outro canal e o resumo seguem. Falha ao
  ler a âncora da chave deixa o canal em falha sem id.
- R4-703-03: o atalho do pendente gravado e vigente vale só no caminho automático. O reprocessamento explícito
  retoma o mesmo id (`retomarEventoNotificacao`), cobrindo a outbox que esgotou as tentativas; a retomada não
  duplica job na fila e respeita o envio em andamento.
- R4-703-04: a chave do primeiro aviso inclui a âncora da ocorrência, a última saída no canal de outro aviso
  lógico da mesma consulta (`ancoraOcorrenciaAvisoConsulta`, só id interno, dentro do hash). No A → B → A, a volta
  a A ganha mensagem nova em vez de reaproveitar o A1 já enviado. Formato: `aviso-inicial:` + sha256 hex.

## Reconferência Codex em `04c335d3` (R4-703-05..07)

- R4-703-05 (P2): no reprocessamento explícito, o pendente vigente gravado deixa de ser promovido a reenvio
  explícito. `ServicoComunicacoes.recuperarEventoNotificacao` lê a mensagem com a linha travada e, só se ela
  continua `pendente`, retoma o job pelo mesmo id na mesma transação, sem gravar `reenvioExplicito`. O worker
  continua aplicando a deduplicação lógica do automático: se outro id do mesmo aviso já saiu, a mensagem é
  suprimida. A retomada com autorização (`retomarEventoNotificacao`) continua só para falha e substituto.
- R4-703-06 (P3): a âncora deixa de ler um lote de 200 por criação. O aviso atual é excluído no banco (linha
  legada sem chave conta como outro aviso), e duas consultas com `take: 1` trazem o topo exato pela tentativa
  externa e pela entrega sem tentativa. O mesmo comparador do R4-691-50 escolhe entre as duas.
- R4-703-07 (P3): um pendente atrasado do mesmo id não esconde a falha gravada por outra operação, na criação e
  no reprocessamento. A exceção é a retomada da falha que a própria operação leu (`falhasLidas`).

## Testes

`servico-agenda.spec.ts`, bloco "R4-691-42". RED na base, com a fixture corrigida, depois GREEN:
- criação que termina depois de um cancelamento preserva `cancelamentoEmail` e `cancelamentoWhatsapp`, e atualiza
  os próprios canais e o Google;
- duas operações que leem o canal vazio (reprocessamento, cancelamento repetido) pedem a mesma chave, uma por canal;
- a chave muda com horário, consulta e tipo de aviso, e não contém id da consulta nem o índice cego;
- a mensagem devolvida pela chave já enviada não é publicada de novo (`enviado`), e a pendente é publicada;
- a primeira criação é conferida no caminho automático, sem retomada explícita;
- R4-703-01..04 (9 testes, RED antes da correção): obsoleto preserva o mais recente, id de outra operação não é
  sobrescrito, versão que mudou não é gravada, pendente atrasado não rebaixa `enviado`, falha da conferência na
  criação e no cancelamento, retomada explícita do pendente, âncora na chave e falha ao ler a âncora;
- `saida-aviso-consulta.spec.ts` (5 testes): última saída de outro aviso lógico, ordem pela data efetiva e filtro
  por tenant, consulta e canal;
- R4-703-05..07 (RED antes, GREEN depois): recuperação sem marca explícita, linha travada, estados `falhou`,
  `enviado`, `cancelado` e `processando` sem mexer na fila, recuperação indisponível e em envio na agenda, falha
  gravada preservada contra pendente atrasado (criação e reprocessamento) e controle da retomada legítima;
- âncora com repositório sintético que aplica where, ordem e limite: B continua âncora com 199, 200, 201 e 450
  saídas de A, desempate por criação e id, linha legada e isolamento por canal, consulta e tenant;
- os testes antigos que fixavam "pendente vigente não é republicado no explícito" passaram a esperar a
  recuperação do mesmo id sem autorização de reenvio (R4-703-03/05).

## Rollback

Reverter os commits da PR. Não há migration. Mensagens já criadas com a chave `aviso-inicial:` continuam válidas:
a chave só é lida pela idempotência.
