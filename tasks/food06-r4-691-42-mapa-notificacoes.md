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
  legada sem chave conta como outro aviso). Desde o R4-703-09, uma única consulta traz o topo (ver abaixo).
- R4-703-07 (P3): um pendente atrasado do mesmo id não esconde a falha gravada por outra operação, na criação e
  no reprocessamento. Desde o R4-703-07 residual, decide o estado da mensagem relido sob o lock (ver abaixo).

## Reconferência Codex em `033740e3` (aprovada; P3 corrigidos nesta PR por decisão do proprietário)

- R4-703-07 residual: `falhasLidas` era indexado só pelo id, então F1 → retomada → F2 do mesmo id deixava o
  pendente antigo esconder F2. Agora, quando o resultado é `pendente` para o mesmo id que o resumo grava em
  `falhou`, a agenda relê `mensagens_notificacao` (id e tenant) sob o lock da consulta: se a mensagem continua
  `falhou` (ou sumiu), a falha fica; se voltou à fila (`pendente`, `processando`, `enviado`), o pendente é gravado.
  Vale na criação e no reprocessamento.
- R4-703-08: `recuperarEventoNotificacao` espera o Redis com a linha travada. A espera tem prazo
  (`PRAZO_RECUPERACAO_FILA_MS` = 5 s); no prazo, erro de texto fixo, rollback libera o lock e a conexão, e a
  agenda grava a falha reprocessável. A configuração global do Redis não muda (o worker usa comandos
  bloqueantes). Limite: um comando já enviado ao Redis pode concluir depois do rollback; ele só retoma o mesmo
  job do mesmo pendente, sem marca de reenvio, e o worker aplica a deduplicação do automático.
- R4-703-09: a âncora passa a ser uma única consulta no PostgreSQL (`SQL_ULTIMA_SAIDA_DE_OUTRO_AVISO`), ordenada
  por `coalesce(tentativa_externa_em, enviado_em)`, `criado_em` e `id`, sem comparar datas em memória (o
  `Date` do JavaScript perdia os microssegundos).

## Reconferência Codex em `5fb663ad` (R4-703-10 P2, R4-703-11 P3)

- R4-703-10: o `Promise.race` do prazo não interrompia a operação; uma leitura do Redis que voltasse depois do
  rollback ainda podia chamar `retry` de uma mensagem que o worker já tinha deixado em `falhou`. Correção em
  duas camadas:
  - `comPrazo` entrega à operação um `conferirPrazo`, chamado depois de cada `getJob`/`getState` e antes de
    `add`/`retry`. Depois da expiração nada novo é emitido.
  - o worker, na primeira execução do job (`attemptsMade` 0, inclusive depois de `retry` com as tentativas
    zeradas), só reivindica `falhou` com `reenvioExplicito`; o `pendente` continua reivindicado. Cada UPDATE é
    condicional no banco. As novas tentativas do próprio job (`attemptsMade` > 0) e o processamento direto pela
    outbox não mudam.
  - Limite: um comando `retry` já em voo no momento do prazo ainda pode concluir; o job volta à fila, mas o
    worker não reivindica `falhou` sem autorização. `reenvioExplicito` não é limpo depois do envio (pré-existente):
    uma mensagem já autorizada continua autorizada.
- R4-703-11: a releitura da agenda aceita o pendente só com estados que provam a retomada (`pendente`,
  `processando`, `enviado`). `cancelado` (supressão do worker), `falhou`, ausente ou outro estado mantêm o resumo
  gravado. A leitura continua sem lock na linha da mensagem, para não inverter a ordem de locks do worker.

## Reconferência Codex em `7e4f5c93` (aprovada; R4-703-12 P3 corrigido nesta PR)

- R4-703-12: a guarda do R4-703-10 também barrava o job novo da outbox depois de um fallback direto que falhou
  antes do provedor. O worker, na primeira execução do job, passa a reivindicar `falhou` em três casos, cada um
  por UPDATE condicional: `pendente`; `falhou` com `reenvioExplicito`; `falhou` com `tentativa_externa_em` nula
  (nenhuma tentativa chegou ao provedor). A falha com tentativa externa registrada continua exigindo autorização.
- R4-703-13 (reconferência em `182cd361`, aprovada): linha legada, anterior à marca, pode ter `falhou` com a marca
  nula e rastro do provedor (o webhook grava `falhou` sem tocar na marca). O terceiro UPDATE passa a exigir também
  `enviado_em` nulo, `status_entrega_whatsapp` nulo e `payload` sem `resultadoEnvio` e sem `idExterno`
  (`SEM_EVIDENCIA_DE_PROVEDOR`, em `evidencia-provedor.ts`). Com qualquer rastro, a falha exige reenvio explícito.
- R4-703-14 (reconferência em `613de59c`, aprovada): o DTO do disparo aceita payload aberto e o predicado trata
  `idExterno`/`resultadoEnvio` presentes até em JSON null como rastro. A criação (`persistirMensagem`, caminho comum
  de todos os disparos) passa a remover essas duas chaves da entrada (`semRastroDeProvedor`); só o envio e o webhook
  as gravam. Linha já gravada com a chave em JSON null continua conservadora (exige reenvio explícito). O mock do
  worker passou a distinguir chave ausente de JSON null, como o PostgreSQL.
- R4-703-15 (reconferência em `af107e4e`, aprovada): efeito colateral do R4-703-14. Um template configurado com
  `{{idExterno}}` ou `{{resultadoEnvio}}` como variável de negócio passa a renderizar vazio. Nenhum template versionado
  usa essas variáveis (busca no código). A restrição ficou explícita no contrato (`DispararMensagemDto.payload` e
  `CriarTemplateMensagemDto.conteudo`): são chaves reservadas ao rastro do provedor; referência de negócio usa outra
  chave, como `referencia`. Templates de tenants reais não foram verificados.
- R4-703-16 (reconferência em `883ad5bc`, aprovada): a limpeza vale para todo disparo assim que o backend é
  atualizado, independentemente da flag. **Antes do deploy do backend com esta PR**, conferir os templates e as
  integrações existentes que usem `{{idExterno}}`, `{{resultadoEnvio}}` ou essas chaves no payload, e trocá-los por
  uma chave de negócio (ex.: `referencia`). A reserva está documentada na seção Comunicacoes do
  `octaclin-backend/README.md`, junto aos endpoints de template e disparo.
- Limite pré-existente: `tentativa_externa_em` é gravada junto com o resultado, na mesma transação do envio. Se o
  processo morre durante a chamada ao provedor, a transação é desfeita e a marca não fica; esse caso já se
  comportava assim antes desta PR (R4-691-38). Linhas antigas sem a marca e sem nenhum desses rastros também contam como "antes do provedor".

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
- `saida-aviso-consulta.spec.ts` (histórico, 5 testes; hoje 3, ver R4-703-09): última saída de outro aviso lógico, ordem pela data efetiva e filtro
  por tenant, consulta e canal;
- R4-703-05..07 (RED antes, GREEN depois): recuperação sem marca explícita, linha travada, estados `falhou`,
  `enviado`, `cancelado` e `processando` sem mexer na fila, recuperação indisponível e em envio na agenda, falha
  gravada preservada contra pendente atrasado (criação e reprocessamento) e controle da retomada legítima;
- âncora (R4-703-09): `saida-aviso-consulta.spec.ts` fixa o contrato do SQL (3 testes); a migração
  `1720000001089` ganha, no PostgreSQL real com RLS, B âncora atrás de 450 saídas de A, desempate em
  microssegundos dentro do mesmo milissegundo, empate exato por criação e id, tentativa que vale mesmo com entrega
  posterior, linha legada, pendente sem tentativa, outro canal, o próprio aviso, outro tenant e plano com o índice;
- R4-703-07 residual: F1 → retomada → F2 do mesmo id mantém F2; retomada legítima depois de F2 grava o pendente
  e relê a mensagem por id e tenant;
- R4-703-08: Redis sem resposta termina em erro fixo no prazo (timers falsos) e o caminho normal não deixa timer;
- R4-703-10: `getState` e `getJob` que respondem depois do prazo não levam a `retry` nem `add` (timers falsos);
  com BullMQ e Redis reais (`test:abuso:redis-real`), o job retido em `failed` continua `failed`, com
  `attemptsMade` 1 e fila vazia (a mutação que ignora o prazo faz esse teste falhar); no worker, `falhou` sem
  reenvio explícito e `attemptsMade` 0 não sai, com autorização sai, `attemptsMade` 1 continua e `pendente` sai;
- R4-703-11: mensagem `cancelado` na releitura mantém a falha gravada;
- R4-703-13: `falhou` legado sem marca, mas com `enviado_em`, status de entrega, `resultadoEnvio` ou `idExterno`, não
  sai sem autorização (worker); o UPDATE real do ORM, no PostgreSQL com RLS (suíte `1089`), só reivindica a linha sem
  rastro e não atravessa tenant;
- R4-703-14: o disparo com `idExterno`/`resultadoEnvio` (em JSON null ou com valor) grava o payload sem essas chaves;
  no worker e no PostgreSQL (suíte `1089`), linha com a chave em JSON null não é reivindicada e outra chave em JSON
  null não bloqueia;
- R4-703-12: `falhou` sem tentativa externa e `attemptsMade` 0 sai; fallback direto da outbox que falha antes do
  provedor seguido de job novo sai; `falhou` com tentativa externa e sem autorização continua não saindo;
- os testes antigos que fixavam "pendente vigente não é republicado no explícito" passaram a esperar a
  recuperação do mesmo id sem autorização de reenvio (R4-703-03/05).

## Rollback

Reverter os commits da PR. Não há migration. Mensagens já criadas com a chave `aviso-inicial:` continuam válidas:
a chave só é lida pela idempotência.
