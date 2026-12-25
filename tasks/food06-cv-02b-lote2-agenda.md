# CV-02b lote 2 — agenda sobre consultas já existentes (R4)

Parte da CV-02b (os demais módulos respeitam o ciclo de vida da ficha). O lote 1 (prontuário clínico) está na PR
#688. Este arquivo fica separado para não conflitar com ela e deve ser incorporado ao documento da CV-02b
(`tasks/food06-cv-02b-ciclo-vida-modulos.md`) depois do merge da #688.

## Regra (decisões do proprietário)

- 2026-12-10, a mesma da CV-02a: em `DELETION_PENDING`, toda escrita responde 409
  (`MENSAGEM_ESCRITA_FICHA_BLOQUEADA`); leitura continua. `DELETED` responde o mesmo 404 de consulta inexistente.
- **2026-12-11 (nova): cancelar uma consulta continua permitido em `DELETION_PENDING`.** Cancelar reduz o
  tratamento, como revogar o consentimento fotográfico. Vale para o profissional, para o paciente no portal e para o
  cancelamento vindo do Google. O evento no Google é cancelado; **nenhuma notificação vai ao paciente**. Em
  `DELETED` dá 404, como o resto.

## Fato observado antes da mudança

As escritas sobre consulta existente liam a consulta por id e escopo de profissional, sem olhar a ficha:

- remarcar, registrar desfecho, decidir reagendamento após falta, reprocessar integrações, pagamento, cancelar
  pacote e exceção de follow-up aceitavam ficha `DELETION_PENDING` e `DELETED`;
- o cancelamento só olhava a ficha para a carteira do Professional, e mesmo assim sem o ciclo de vida;
- criar pacote não filtrava `DELETED`;
- o reprocessamento e o aviso de cancelamento disparavam mensagens e eventos externos para ficha em eliminação.

## Regra aplicada

Novo helper `travarConsultaComFicha` (`octaclin-backend/src/modulos/agenda/aplicacao/ficha-da-consulta.ts`):

1. lê a consulta no escopo do chamador, sem lock, só para saber o paciente;
2. trava a ficha em `FOR SHARE` com `statusCicloVida <> 'DELETED'` (404 uniforme de consulta), o que serializa com
   a eliminação até o commit;
3. na finalidade `escrita`, `DELETION_PENDING` responde 409; na finalidade `cancelamento`, segue;
4. trava a consulta em `FOR UPDATE` com o mesmo escopo e o mesmo paciente.

Ordem de lock: **ficha → consulta**, a mesma de criar consulta (CV-02a) e do lote 1 (ficha → mídia). Antes, o
cancelamento do Professional travava consulta → ficha.

| Operação | `DELETION_PENDING` | `DELETED` |
| --- | --- | --- |
| Remarcar (console) | 409 | 404 |
| Remarcar vinda do Google | ignorada (sem erro, sem gravar) | ignorada |
| Registrar desfecho (realizada, falta etc.) | 409 | 404 |
| Desfecho `cancelada`, cancelar no console, desmarcar no portal | **permitido**, sem notificar o paciente | 404 |
| Cancelamento vindo do Google | **permitido** | ignorado |
| Decidir reagendamento após falta | 409 | 404 ("Falta nao encontrada.") |
| Reprocessar integrações | 409 | 404 |
| Duplicar consulta | 409 (via `criarConsulta`) | 404 da consulta de origem |
| Registrar pagamento | 409 | 404 |
| Criar pacote | 409 | 404 ("Paciente nao encontrado.") |
| Cancelar pacote | 409 | 404 ("Pacote nao encontrado.") |
| Salvar ou remover exceção de follow-up | 409 | 404 |
| Ver exceção de follow-up (leitura) | continua | 404 |

### Detalhes

- **Caminhos do Google ignoram em vez de falhar.** A sincronização trata erro de evento como falha e preserva o
  sync token. Um 404/409 permanente faria a mesma alteração ser reaplicada a cada sincronização e somaria falhas
  consecutivas. Por isso `remarcarConsultaComoSistema` e `cancelarConsultaComoSistema` devolvem `undefined`
  quando a ficha está bloqueada. A sincronização não usa o retorno.
- **Efeitos externos depois do commit (opção C).** A ficha é relida (`fichaAceitaEfeitosExternos`) antes de cada
  efeito, não uma vez por bloco:
  - a remarcação não propaga ao Google se a ficha entrou em eliminação depois do commit;
  - o aviso de cancelamento ao paciente não sai em ficha `DELETION_PENDING` ou `DELETED`; com a ficha ativa, a
    releitura acontece antes de criar e antes de publicar cada canal, inclusive na republicação (R4-691-05);
  - reprocessar integrações relê a ficha antes do Google, de novo antes dos canais e antes de criar ou republicar
    cada canal (R4-691-02). Se a eliminação começou durante a criação de um evento novo, ou se o resultado não pôde
    ser gravado, nada sai para os canais e o resultado não é gravado; a remoção do evento segue a regra de
    propriedade exclusiva abaixo (R4-691-10).
- **Compensação só com propriedade exclusiva provada (R4-691-07 e 10).** O Google usa id determinístico por
  consulta, e o adaptador recupera o evento existente quando o `POST` dá 409. O resultado marca `criadoAgora: true`
  só quando o `POST` desta chamada criou o evento. Ainda assim, outra tentativa pode recuperar o mesmo id e
  vinculá-lo depois, se a ficha voltar a aceitar escrita (por exemplo, `DELETION_PENDING` → `RETENTION_HELD`).
  Uma leitura da consulta sem vínculo não reserva a decisão até o `DELETE`, e não há lock durante o HTTP. Por
  isso a remoção síncrona (agenda, criação da CV-02a e central) exige, em `podeCompensarEventoCriado`:
  - `criadoAgora`;
  - ficha `DELETED` ou ausente, lida **antes** da consulta. É terminal, e toda escrita da agenda trava a ficha
    filtrando `DELETED`, então nenhuma tentativa consegue vincular o evento depois dessa leitura. Uma vinculação
    anterior já está gravada, porque a eliminação (`FOR UPDATE`) espera o `FOR SHARE` de quem vincula;
  - consulta ainda sem esse `googleEventId` (leitura em `FOR SHARE`, transação curta).

  Em `DELETION_PENDING` não há remoção síncrona: o evento fica sem vínculo no banco, para a reconciliação. Se a
  ficha voltar a aceitar escrita, o próximo reprocessamento de saída (reprocessar integrações no console ou
  reprocessar Google pela central) adota o mesmo id (409 + GET), e a sincronização de entrada também adota o
  próprio evento (R4-691-14, abaixo). Se a ficha for eliminada, a limpeza de eventos externos fica com a
  eliminação (CV-04).
- **Sincronização de entrada com evento sem vínculo (R4-691-13 e 14).** O evento sem vínculo continua marcado como
  da consulta no Google. Antes, a sincronização chamava a remarcação com o id externo, recebia 404 (o id não está
  gravado), contava falha e preservava o sync token, reaplicando o mesmo evento a cada rodada (13). Ignorar o
  evento e avançar o token, a primeira correção, perdia uma edição legítima feita no Google antes do commit do
  vínculo (14). Agora, quando a consulta existe no escopo do tenant e do profissional e não tem `googleEventId`:
  - id diferente do determinístico da consulta (`identificadorEventoGoogleDaConsulta`): o evento não é deste
    sistema para essa consulta; é ignorado e o token avança;
  - id determinístico: a sincronização **adota** o evento (`adotarEventoGoogleComoSistema`), travando ficha →
    consulta como toda escrita da agenda (`travarConsultaComFicha`, ficha `FOR SHARE` sem `DELETED`), grava o
    vínculo e aplica o evento na mesma rodada. Finalidade `escrita` para evento ativo, `cancelamento` para
    evento cancelado, então em `DELETION_PENDING` só o cancelamento é adotado;
  - ficha bloqueada para a finalidade (`DELETION_PENDING` em escrita, `DELETED` ou ausente): nada é adotado nem
    aplicado, e o token avança, como já acontece com evento vinculado de ficha bloqueada;
  - consulta que ganhou outro vínculo entre a leitura e o lock: só segue se o vínculo é o mesmo id.
  Ficha `DELETED` nunca adota, o que preserva a exclusividade da compensação (R4-691-10). Consulta fora do escopo
  continua na rejeição existente (falha, token preservado). Consulta com o vínculo segue aplicada como antes.
- **Cancelamento sem marcador (R4-691-16).** O Google pode devolver o evento excluído só com `id` e `status:
  cancelled`, sem `extendedProperties.private.octaclinConsultaId`. Antes, esse item ia para o fluxo de bloqueio
  externo, terminava sem erro e o token avançava com a consulta ainda agendada. Agora o cancelamento sem marcador
  procura, no mesmo tenant e profissional: a consulta já vinculada a esse id; senão, só para id no formato do
  OctaClin (`octaclin` + 64 hex), a consulta aberta e sem vínculo cujo id determinístico é esse. Achou: segue o
  fluxo de evento de consulta (adoção com finalidade `cancelamento`, quando sem vínculo, e cancelamento de sistema).
  Não achou: continua como bloqueio externo. As duas possibilidades (vinculada ao id; aberta sem vínculo, só para id
  no formato do OctaClin) são lidas numa única consulta (`where` em lista, um snapshot): com duas leituras, um
  vínculo confirmado entre elas fazia o evento escapar das duas (R4-691-19). Custo: a busca por consultas abertas
  sem vínculo do profissional só roda para cancelamento sem marcador com id no formato do OctaClin; não foi medida
  com volumetria real.
- **Consulta encerrada (R4-691-17).** Consulta cancelada localmente antes do vínculo deixa o evento ativo no
  Google. A adoção gravava o vínculo e a remarcação de sistema lançava 400, preservando o token a cada rodada.
  Agora:
  - evento ativo de consulta encerrada (cancelada, concluída, falta), vinculada ou não, é inaplicável: nada é
    adotado nem aplicado, e o token avança;
  - a adoção recusa consulta encerrada (verificado também sob o lock);
  - remarcação e cancelamento **vindos do Google** para consulta encerrada devolvem a consulta sem gravar, em vez de
    400. Quem remarca ou cancela pelo OctaClin continua recebendo 400.
  O evento ativo que sobra no Google para consulta cancelada é o mesmo resíduo da limpeza de eventos (CV-04).
- **Avisos com o estado atual (R4-691-15).** A sincronização pode adotar o evento e remarcar enquanto o `POST` da
  criação está em voo. A confirmação de agendamento usava o contexto montado antes do Google. Agora:
  - criação: a consulta é relida depois do Google; consulta ausente ou encerrada não recebe confirmação
    (`consulta_encerrada`); senão, horário e texto vêm do estado atual (contatos informados na criação mantidos);
  - reprocessamento: a consulta é relida depois do Google; o aviso só sai se a situação ainda é a tratada
    (cancelada para aviso de cancelamento; aberta para agendamento), com o horário atual; os resultados de
    notificação usados como base são os atuais, preservando os de quem mudou a consulta no meio.
  Resta a janela entre essa releitura e o disparo, sem lock durante o envio (mesma natureza da opção C).
- **Republicação de aviso que falhou (R4-691-18).** O reprocessamento republicava pelo mesmo id uma mensagem cuja
  publicação na fila falhou. O worker envia o payload gravado na mensagem, então um aviso montado para as 14h saía
  mesmo com a consulta já às 16h. Agora, antes de republicar, a agenda pede a `ServicoComunicacoes.
  conferirMensagemParaRepublicar` que compare o payload persistido (`consultaId`, `consultaInicioEm`,
  `consultaFimEm`, `assunto`) com o aviso atual:
  - confere: republica o mesmo id (idempotência mantida);
  - diverge, ilegível ou ausente: a mensagem ainda não enviada (`pendente` ou `falhou`) é cancelada com
    `conteudo_obsoleto`, por atualização condicional (não mexe em mensagem já reservada pelo worker), e uma nova
    mensagem sai com o conteúdo atual.
  A guarda da ficha continua antes da conferência: ficha que não aceita efeitos não confere nem republica.
  Os campos comparados passaram a ser a versão do aviso (R4-691-22, abaixo).
- **Versão do aviso (R4-691-22).** Conferir só horário e assunto aceitava um aviso com o link de sala antigo
  (remarcação que troca o link mantendo o horário). `agenda/dominio/aviso-consulta.ts` calcula a versão do aviso
  (sha256) sobre tudo o que a agenda usa para montar o conteúdo: tipo (agendamento ou cancelamento), consulta,
  paciente, início, fim, fuso, modalidade, link de sala com a mesma normalização do payload (só no agendamento;
  cancelamento não leva sala) e o link bruto do texto, local, nomes e contatos lidos da consulta. A agenda grava
  `avisoConsulta` e `versaoAviso` no payload (parte cifrada) e confere a versão antes de republicar.
- **Vigência na fronteira de envio (R4-691-20).** A outbox, o fallback direto e as tentativas automáticas da fila
  convergem no worker, que enviava o conteúdo gravado sem olhar a consulta. Agora, depois da guarda da ficha, o
  worker lê a consulta no mesmo tenant sob lock compartilhado (como o follow-up) e cancela com
  `conteudo_obsoleto`, sem chamar o provedor, o aviso que não vale mais: agendamento de consulta encerrada,
  cancelamento de consulta que não está cancelada, paciente diferente ou versão diferente. Mensagem gravada antes
  da marca de versão é reconhecida pelo assunto e não sai (R4-691-23, abaixo). O lock faz uma
  remarcação ou cancelamento concorrente esperar o envio em curso terminar. A remarcação não avisa o paciente
  (comportamento anterior). **Limite registrado:** o aviso suprimido fica com `conteudo_obsoleto` na mensagem;
  só sai de novo pelo reprocessamento quando o resultado gravado na consulta é `falhou` (com `pendente`, o
  reprocessamento mantém o resultado, como antes). Aviso de remarcação ao paciente é decisão de produto, fora
  desta PR.
- **Substituição única (R4-691-21).** A decisão de substituir ignorava quem venceu a transição da linha: duas
  conferências do mesmo id, ou o worker terminando antes do cancelamento, criavam dois avisos. Agora:
  - divergente e ainda `pendente`/`falhou`: cancelamento condicional; com a linha afetada, `substituir`;
  - sem linha afetada, o status é relido: `processando` responde `em_envio` (nada é cancelado nem criado; a agenda
    mantém o resultado `falhou` com o mesmo id para nova conferência); `cancelado` ou `enviado` respondem
    `substituir` (o worker só entrega conteúdo vigente no momento do envio, então `enviado` e divergente significa
    mudança posterior à entrega);
  - o substituto usa uma chave de idempotência única por mensagem substituída (formato atual em R4-691-24/25,
    abaixo); duas operações sobre o mesmo aviso obsoleto recebem a mesma mensagem nova (inclusive com a original
    ausente), e o job da fila deriva do id da mensagem.
- **Aviso legado não sai (R4-691-23).** Mensagem gravada antes da marca de versão não tem como provar sala, local,
  nomes e contatos (conferir só situação e horário aceitava sala trocada com horário igual). O worker cancela todo
  aviso de agenda sem marca com `aviso_sem_versao`, sem chamar o provedor. O reprocessamento da agenda gera um
  substituto versionado quando o resultado da consulta é `falhou`; conteúdo ilegível de mensagem ligada a consulta
  (fora de follow-up, reagendamento proativo e retorno, que se validam sozinhos) é cancelado com
  `conteudo_ilegivel`.
- **Cadeia de substitutos e status na conferência (R4-691-24).** Conteúdo igual não bastava para republicar: um
  aviso A → B → A cancelado pelo worker era republicado e ficava cancelado para sempre, e um substituto existente
  era ignorado. `conferirMensagemParaRepublicar` passa a devolver `{decisao, mensagemId}` e a seguir a cadeia (cada
  mensagem tem no máximo um substituto, limite de 20 elos):
  - conteúdo igual: `republicar` se `pendente`/`falhou`, `em_envio` se `processando`, `enviada` se `enviado`
    (a agenda grava `enviado` com esse id); `cancelado` segue para o substituto, ou pede um a partir dele;
  - conteúdo diferente: cancelamento condicional e `substituir`; se o worker reivindicou antes, `em_envio`; se já
    estava encerrado, segue a cadeia;
  - a agenda republica, substitui ou grava o resultado com o id do elo devolvido.
- **Chave opaca e campos internos fora da API (R4-691-25).** A chave anterior levava a versão (hash de nome,
  contatos e sala) em claro. O substituto agora usa `mensagem-substituta:<id da mensagem substituída>`, sem dado
  da consulta. `versaoAviso` e `revisaoTemplate` continuam só na parte cifrada e são removidos do payload que a
  listagem e a consulta de mensagens devolvem.
- **Template conferido (R4-691-26).** O worker renderiza com o template atual; trocar idioma, parâmetros, código
  externo ou HTML depois da gravação combinava configuração nova com parâmetros antigos. A agenda grava
  `revisaoTemplate` (sha256 de id, canal, código externo e conteúdo com chaves ordenadas; `aprovado` fica de fora,
  o worker já recusa template reprovado). O worker cancela com `template_alterado` quando a revisão não é a do
  template atual, e a conferência antes de republicar exige a revisão do template que a agenda escolheria agora.
- **Substituto reaproveitado é conferido (R4-691-27).** A chave única impede dois filhos do mesmo elo, mas a
  criação idempotente podia devolver um filho gravado por outra operação, com outra versão ou template, e a agenda
  o publicava e gravava `pendente`. Agora o substituto é criado sem publicar e volta à conferência: conteúdo atual
  e reivindicável é publicado; divergente é cancelado e substituído a partir dele; em envio fica `falhou` para nova
  conferência; já enviado com o conteúdo atual fica `enviado`. A agenda faz no máximo 5 voltas por
  reprocessamento. Com o original ausente, a conferência ainda procura o substituto dele pela chave. A outbox
  gravada com o filho continua levando-o ao worker, que suprime conteúdo que não vale mais.
- **Nome do template na revisão (R4-691-28).** Sem código externo, o WhatsApp usa o nome como identificador na
  Meta, e o e-mail usa o nome como assunto de reserva. A revisão (`template:v2`) passa a incluir o nome: renomear
  suprime avisos gravados com o nome anterior, com ou sem código externo.
- **Reprocessamento superado não mexe no aviso mais recente (R4-691-29).** Uma operação que montou o aviso
  para a versão B podia retomar depois de outra ter criado o aviso de C e, com o esperado B congelado, cancelar C
  e gravar `pendente` para um B que o worker suprime: C se perdia. Agora:
  - antes de mexer na cadeia, `conferirMensagemParaRepublicar` lê a consulta (e o template escolhido pela agenda)
    no mesmo tenant sob lock compartilhado, como o worker, e confere se o esperado ainda é o aviso vigente. Se
    não for, devolve `obsoleto` sem cancelar, seguir ou criar nada. Remarcação, cancelamento e edição do template
    esperam o fim dessa transação. Ordem de locks: consulta, template, mensagens; o worker usa lock compartilhado
    na consulta e não trava o template, então não há ciclo;
  - a agenda trata `obsoleto` como "sem resultado" para o canal;
  - o resultado do reprocessamento é aplicado sobre os resultados lidos sob o lock de escrita da gravação, não
    sobre a leitura anterior às chamadas externas. Canal sem resultado mantém o gravado. Se a versão do aviso da
    consulta travada já não é a desta operação, nenhum canal desta operação sobrescreve o resultado mais recente.
- **Template editado entre a conferência e a gravação (R4-691-30).** A versão da consulta não cobre o template:
  se ele era editado depois da conferência (ou da criação do aviso), a gravação aceitava o `pendente` de T1, que o
  worker cancela com `template_alterado`, e o canal ficava `pendente` para sempre (o reprocessamento retorna cedo
  em `pendente`), podendo ainda sobrescrever o resultado de T2 gravado por outra operação. Agora o id e a revisão
  do template usado por canal acompanham o resultado até a gravação; sob o lock de escrita da consulta, o template
  é relido sob FOR SHARE (ordem consulta → template, a mesma da conferência; a edição de template não trava a
  consulta depois). Revisão diferente ou template ausente: o canal não é gravado e mantém o resultado vigente,
  reprocessável. Vale para o agendamento e para os dois caminhos do aviso de cancelamento.
- **Resultado já gravado é reconciliado, não reaproveitado (R4-691-31).** Um `pendente` de T1 gravado enquanto T1
  valia era devolvido cedo pelo reprocessamento, com a revisão do template atual anexada; se o worker já o tinha
  suprimido, o canal nunca era recuperado e ainda podia sobrescrever um resultado mais novo. Agora:
  - `pendente` com `mensagemId` passa pela mesma conferência do `falhou`. Vigente: nada muda (sem republicar nem
    regravar; resultado null). Suprimido ou divergente: a cadeia de substitutos cria o aviso atual. Em envio: null;
  - `enviado`, `ignorado` definitivo e ficha sem efeitos devolvem null: o canal mantém o que estiver gravado sob o
    lock da gravação, e a revisão do template só é conferida para resultado novo ou conferido nesta operação;
  - o agendamento inicial (`atualizarResultadoIntegracoes`) também relê o template de cada canal sob FOR SHARE
    depois do lock da consulta; template editado ou removido: o canal não entra como pendente e fica
    reprocessável.
- **Mensagem em falha com o canal pendente na agenda (R4-691-32).** O worker grava `falhou` na mensagem sem mudar
  o resumo da consulta; a conferência devolvia `republicar` igual para pendente e falhou, e a agenda tratava o
  mesmo id como "ainda na fila" (null). Agora:
  - em `republicar`, a conferência informa `situacao` (`pendente` ou `falhou`). Pendente gravado com mensagem
    ainda pendente: null (como antes). Com mensagem em falha: publica de novo e grava `pendente`; erro ao
    publicar grava `falhou`, reprocessável;
  - `publicarEventoNotificacao` (comunicações, todos os chamadores): o jobId é estável e a fila retém jobs
    `failed`/`completed`, então um `add` com o mesmo id era ignorado. O job retido nesses estados volta para a
    fila com as tentativas zeradas (`retry` com `resetAttemptsMade`/`resetAttemptsStarted`); ativo, atrasado ou
    aguardando não é duplicado nem reiniciado; retomada concorrente que já tirou o job do estado final não falha.
    O worker só reivindica `pendente`/`falhou`, então retomar o job de uma mensagem enviada não reenvia. Isso
    também vale para a republicação do `falhou` e para o reprocessamento da central, que tinham a mesma lacuna.
- **Publicação automática e retomada explícita (R4-691-33 e R4-691-34).** A retomada do job retido da R4-691-32
  valia para todos os chamadores, inclusive a outbox: um provedor que falha rápido esgotava as três tentativas
  antes da rodada de outbox, e a outbox reiniciava o orçamento sem reprocessamento explícito. E a retenção podia
  remover o job durante a publicação, que retornava sucesso sem enfileirar. Agora:
  - `publicarEventoNotificacao` (outbox, criação de aviso, automações, lembretes, documentos, disparo manual) é
    idempotente: job em qualquer estado conhecido, inclusive retido em `failed`/`completed`, não é duplicado nem
    reiniciado, como o `add` anterior à R4-691-32;
  - `retomarEventoNotificacao` é a intenção explícita: só a republicação do reprocessamento da agenda e o
    reprocessamento da central a chamam. Ela retoma o job retido com as tentativas zeradas;
  - nos dois: estado `unknown` (job removido entre `getJob` e `getState`, ou entre `getState` e `retry`) conta
    como ausência e recebe `add` pelo mesmo id; o retorno só acontece quando um estado conhecido prova que o job
    está na fila ou foi retomado por outra chamada; até 3 voltas e depois erro, nunca sucesso falso. Erro no
    `retry` com o job ainda no mesmo estado final propaga, e a mensagem continua reprocessável;
  - prova com BullMQ 6.7.12 e Redis real (`servico-comunicacoes.fila.redis.integracao.spec.ts`, no
    `test:abuso:redis-real` do CI).
- **Intenção propagada na agenda (R4-691-35).** O laço de `reprocessarNotificacao` é compartilhado pelo
  reprocessamento explícito e pelo aviso de cancelamento (inclusive o cancelamento idempotente repetido). Agora
  ele recebe a intenção (`reprocessamento` ou `automatica`):
  - `reprocessarIntegracoes` passa `reprocessamento`: retoma o job retido (`retomarEventoNotificacao`);
  - o aviso de cancelamento passa `automatica`: publica de forma idempotente (`publicarEventoNotificacao`), e
    mensagem em falha final não volta à fila. O canal fica em `falhou` (preservado se já estava assim com o mesmo
    id), reprocessável pela ação explícita, e nunca aparece como `pendente` sem job.
- **Falha preservada no caminho automático (R4-691-36) e falha atrasada (R4-691-37).**
  - A conferência recebe `{ preservarFalha }`. A agenda passa `true` fora do reprocessamento explícito.
    Mensagem divergente em `falhou` não é cancelada nem substituída. A conferência devolve
    `falha_preservada`, e o canal fica (ou continua) em `falhou`, reprocessável.
  - O aviso divergente ainda `pendente` (nunca tentou) e o suprimido pelo worker (`cancelado`) continuam sendo
    substituídos automaticamente.
  - No reprocessamento explícito, a conferência cancela e substitui como antes.
  - Na gravação, sob o lock da consulta, um `falhou` não rebaixa um `enviado` já gravado para a mesma
    mensagem.
- **Tentativa externa preservada depois da supressão (R4-691-38).**
  - O worker grava `tentativa_externa_em` na mensagem antes de chamar o provedor nos avisos sem reserva
    própria. A coluna já existia e os fluxos com reserva (follow-up, retorno, acompanhamento) já a gravavam. Não
    há migration.
  - A marca é salva junto com o resultado, `enviado` ou `falhou`, e uma supressão posterior troca só status e
    erro. Por isso um retry cancelado por `template_alterado` mantém a evidência.
  - No caminho automático (`preservarFalha`), a conferência não cancela nem substitui um elo que tentou sair.
    Isso vale para qualquer elo da cadeia:
    - divergente `pendente` com a marca: `falha_preservada`;
    - `cancelado` com a marca e sem sucessor: `falha_preservada`;
    - com sucessor, segue a cadeia.
  - Só o reprocessamento explícito cria outro aviso.
  - Sem a marca, um aviso suprimido antes de qualquer envio continua sendo substituído automaticamente.
  - **Limites:**
    - Se o processo cai durante a chamada ao provedor, a transação desfaz a marca, como já acontecia com o
      status. Essa janela fica com a coordenação durável na CV-04.
    - Mensagens processadas antes desta versão não têm a marca. A flag segue desligada.
- **Varredura completa da #691 (2026-12-12): achados desta PR.**
  - **R4-691-39:** no caminho automático, o último elo da cadeia já `enviado` devolve `enviada`, mesmo com
    template divergente. É o aviso lógico entregue, e outro id seria um segundo aviso ao paciente. O
    reprocessamento explícito mantém a política anterior e substitui.
  - **R4-691-41:** a agenda relê a ficha depois da conferência, imediatamente antes de publicar ou retomar o
    job. Com a ficha bloqueada, mantém o resultado gravado e não mexe na fila. Vale para o caminho explícito e
    para o automático.
  - **R4-691-44 (parte desta PR):** no cancelamento, a escolha de `sendUpdates` é feita pelo adaptador do
    Google, por `decidirAvisoNoEnvio`, depois de obter o token OAuth e imediatamente antes do DELETE. Esta
    leitura final decide:
    - ficha ativa: aviso aos convidados;
    - ficha em eliminação: `sendUpdates=none`;
    - ficha eliminada ou ausente: o Google não é chamado e a resposta é o 404 uniforme.
    A leitura anterior ao OAuth continua e evita a chamada quando a ficha já estava eliminada.
  - **R4-691-39 (residual, re-revisão 19):** a conferência automática também consulta os antecessores do elo
    inicial (pela chave `mensagem-substituta:<id>`) e os elos vistos ao seguir a cadeia. Se algum elo do mesmo
    aviso lógico já foi entregue, a decisão é `enviada` com esse id: um sucessor explícito suprimido antes de
    sair (ex.: `template_alterado`) ou ainda pendente com conteúdo divergente não leva a outro id. Sem elo
    entregue, a substituição automática continua; o reprocessamento explícito mantém a política de reenviar.
  - **R4-691-39 (rodada 20, limite da cadeia):** a busca de antecessores distingue "nenhum entregue" de
    "inconclusiva" (limite atingido com elo que ainda aponta para antecessor, ou antecessor ilegível). No
    automático, busca inconclusiva não autoriza outro id (`falha_preservada`); o explícito continua substituindo.
  - **R4-691-39 (rodada 21, início ausente):** o elo gravado no resumo ausente do histórico torna a busca
    inconclusiva no automático. A conferência ainda segue os sucessores existentes (republica o que confere e
    reconhece o que já saiu), mas não cria outro id sem conclusão. O explícito mantém a recuperação da R4-691-27.
  - **R4-691-47:** o próprio elo atual já entregue prevalece sobre a entrega de um antecessor: a decisão é
    `enviada` com o elo atual, não `entrega_anterior`.
  - **R4-691-39 (rodada 22, lacuna adiante):** antes de autorizar outro id (ou de deixar de lado um pendente
    divergente), o automático procura a entrega do mesmo aviso lógico sem depender da cadeia: mesmo tenant,
    canal da mensagem do resumo e consulta (campos em claro), com tipo e versão do aviso conferidos no conteúdo
    decifrado. Achando, decide `entrega_anterior`. Entrega em outro canal ou de outra versão não conta; o
    explícito não faz essa busca. Sem migration: só consulta campos existentes.
  - **R4-691-47 (rodada 22):** o elo enviado divergente prevalece também quando a busca de antecessores é
    inconclusiva (início ausente ou cadeia acima do limite): `enviada`, sem falha no resumo.
  - **R4-691-39 (rodada 23, corrida) e R4-691-48 (índice), com migration `1720000001089` (decisão do
    proprietário, 2026-12-14: esta PR pode trazer migration):**
    - `mensagens_notificacao` ganha `aviso_consulta_id` (id da consulta, já em claro no payload),
      `chave_aviso_logico` (índice cego HMAC de consulta, tipo e versão do aviso; a versão é hash de PII e não fica
      em claro) e `reenvio_explicito`. Índice parcial `(tenant_id, aviso_consulta_id, canal_id)` (rodada 24: sem `criado_em`, a ordem é pela saída).
      Aditiva; rollback recusado depois de uso. Rotação da chave do índice cego deixa linhas antigas sem
      correspondência (o aviso pode sair de novo).
    - A busca do aviso lógico (conferência e worker) lê a **última** saída da consulta no canal pelas colunas
      indexadas, sem JSONB: entregue (`enviado`) ou com tentativa externa. Só a última conta, então o A → B → A
      continua enviando o A de novo. Sem seq scan (PG local: 0,064 ms com 560 mil linhas, como runtime e com RLS).
    - Conferência automática com conteúdo igual e status reivindicável: se a última saída é o mesmo aviso por
      outro id, `entrega_anterior` (entregue) ou `falha_preservada` (só tentativa); não republica.
    - Worker (caminho legado dos avisos): depois do lock da consulta, toma
      `pg_advisory_xact_lock('aviso-consulta:<tenant>:<consulta>:<canal>')` e relê a última saída antes do
      provedor. Automático com a mesma chave já saída por outro id: `cancelado`/`aviso_ja_entregue`, sem chamar o
      provedor. O substituto do reprocessamento explícito (`reenvio_explicito`) espera o lock e sai. O lock só é
      usado pelo worker, sempre depois do lock compartilhado da consulta: sem ciclo com remarcação/cancelamento.
  - **Rodada 24 (2026-12-14):**
    - **R4-691-39 (ordem inversa do lock):** o automático que pega o lock antes de uma solicitação explícita do
      mesmo aviso (mesma chave cega, `reenvio_explicito`, `pendente`/`processando`, outro id) cede: é cancelado como
      `aviso_ja_entregue` e a explícita sai. Explícito nunca é bloqueado (inclusive depois de entrega confirmada).
      Uma explícita `falhou` não cala o automático (não garante saída). Limite aceito: se a explícita pendente for
      suprimida depois pelo worker (consulta ou template mudaram), o automático cancelado é recuperado pela próxima
      conferência automática (`substituir`).
    - **R4-691-45 (espera do lock):** depois do advisory lock e das consultas de dedupe, a ficha é relida
      imediatamente antes do provedor (explícito e automático), sem lock na ficha durante o HTTP. Ficha fora da
      allowlist: `cancelado`/`ficha_indisponivel`.
    - **R4-691-49:** `retomarEventoNotificacao` (reprocessamento explícito da agenda e da central, inclusive o id
      devolvido pela idempotência ao criar substituto) grava `reenvio_explicito = true` em `pendente`/`falhou` antes
      de enfileirar. A central passa a própria transação (que já segura a linha) para não esperar o próprio lock.
    - **R4-691-50:** a última saída é ordenada por `tentativa_externa_em desc nulls last, enviado_em desc nulls
      last, criado_em desc, id desc`. Índice da 1089 sem `criado_em` (a migration não foi aplicada nem mergeada).
      PG16 local: a suíte de integração da 1089 passou 5/5 com a nova ordem (índice usado, sem seq scan, com RLS).
  - **Rodada 25 (2026-12-14):**
    - **R4-691-49 (marca que não pega):** `retomarEventoNotificacao` confere as linhas afetadas. Sem linha
      (o worker reivindicou e suprimiu ou enviou o id depois da conferência), não retoma o job e devolve
      `indisponivel` ou `em_envio` (mensagem `processando`). A agenda reconfere o mesmo elo no `indisponivel`
      (vira `substituir` ou `enviada`) e grava "Envio anterior ainda em andamento." no `em_envio`.
    - **R4-691-50 (data efetiva):** a última saída é escolhida pela tentativa externa ou, sem ela, pela confirmação
      de envio (desempate por criação e id), sobre um lote de até 200 saídas da consulta no canal (as mais
      recentemente criadas), lido pelo índice parcial.
    - **R4-691-51:** o automático só cede a uma explícita pendente que ainda sairia: mesmo template e mesma revisão
      de agora (a versão do conteúdo já é a mesma pela chave cega). O motivo passa a ser `aviso_explicito_pendente`
      (não diz que houve entrega). Explícita com template ultrapassado não cala o automático vigente.
    - **R4-691-52:** depois do advisory lock, o template é relido; editado ou removido durante a espera:
      `template_alterado`, sem provedor. O adaptador recebe o template relido.
    - **R4-691-53:** a suíte Redis real injeta um executor de teste que modela a marca explícita; 6/6 com Redis
      local (3/6 sem a correção, como no CI).
  - **Rodada 26 (2026-12-14):**
    - **R4-691-52 (aprovação):** depois do lock, além da revisão, o WhatsApp exige o template relido aprovado.
      Revogado durante a espera: a mesma falha operacional da checagem inicial ("Template WhatsApp nao aprovado
      para envio."), sem provedor e sem marcar tentativa externa.
    - **R4-691-54:** a elegibilidade da explícita pendente é conferida pelo próprio template dela (existe, tem a
      revisão gravada nela e, no WhatsApp, está aprovado), não pela igualdade com o template do automático. As
      candidatas são lidas em páginas de 20 em ordem estável (criação e id) até achar uma elegível ou acabar; a
      página pelo índice parcial foi provada no PostgreSQL 16 local (sem seq scan).
  - **Rodada 27 (2026-12-14):**
    - **R4-691-52 (busca):** o template do envio (revisão e aprovação) é relido só depois da deduplicação (última
      saída e explícitas), sem o cache dos candidatos, e a ficha continua sendo a última leitura. Assim a edição,
      remoção ou revogação feita durante a espera do lock ou durante a busca não chega ao adaptador.
    - **R4-691-54 (cursor):** as candidatas são paginadas por cursor de id (`id > último lido`, ordem por id), não
      por OFFSET. Uma linha já lida que sai da fila durante a busca (a conferência de outro reprocessamento não usa
      o advisory lock) não desloca as seguintes. O id é único e exato; `criado_em` tem microssegundos que um `Date`
      truncaria. Não há teto de páginas: a busca termina na primeira elegível ou quando acaba o conjunto, então não
      existe resultado "inconclusivo" que autorize envio. Uma explícita marcada ou criada depois do cursor durante
      a busca equivale a uma criada logo depois dela, e a explícita sai por desenho.
  - **R4-691-46:** a entrega anterior volta como `entrega_anterior`, com o elo atual em `mensagemId` e o
    entregue em `entregueId`. A agenda grava o elo atual em falha ("Aviso anterior já entregue; reprocesse para
    enviar de novo."), então a ação explícita confere esse id. Na gravação sob lock, a mescla não sobrescreve um
    canal cujo id mudou desde a leitura desta operação (sucessor gravado por reprocessamento concorrente).
  - **R4-691-45:** o worker relê a ficha depois de ler a consulta sob lock compartilhado e antes de chamar o
    provedor, só para avisos da agenda (payload com marca de aviso). A espera pelo lock pode cobrir a entrada em
    eliminação; nesse caso a mensagem é cancelada com `ficha_indisponivel`, sem lock na ficha durante o HTTP.
- **Chaves no formato anterior (ressalva da R4-691-25).** O formato `agenda-aviso-substituto:<id>:<versão>` só
  existiu nesta PR em Draft, nunca mergeada nem implantada; não há dado a migrar.
  **Janela residual:** evento com o nome do paciente
  pode permanecer no Google de ficha em eliminação até essa limpeza; a eliminação de hoje já não remove nem os
  eventos vinculados. **Coordenação durável entre adoção e compensação fica para a CV-04 (decisão do
  proprietário, 2026-12-11, "Coordenação na cv 4").** Sem migration nesta PR. A CV-04 também remove os eventos
  Google (vinculados ou não) na eliminação; os dois itens bloqueiam a ativação da eliminação com dados de agenda
  integrados ao Google.
- **Resposta sem gravar (R4-691-11).** Quando a ficha deixa de aceitar escrita entre o commit e o fim das chamadas
  externas, a saída distingue o estado:
  - `DELETION_PENDING`: devolve a consulta como está (leitura sem efeitos), sem gravar;
  - `DELETED` ou ausente: **404 uniforme**, sem devolver o DTO anterior (nome, contato, título), depois de tentar a
    compensação acima.
  Vale para as saídas antes e depois do Google e para a gravação final (`aplicarResultadoGoogle`,
  `persistirResultadoIntegracoes`, via `lerConsultaSemGravar`) na remarcação, no cancelamento (inclusive depois do
  aviso ao paciente), no reprocessamento da agenda e na central ("Falha de Google Calendar nao encontrada.").
  No cancelamento, o aviso ao paciente lê o estado da ficha antes de qualquer retorno antecipado (R4-691-12): ficha
  eliminada depois de gravar o resultado do Google e antes do aviso também responde 404, sem publicar.
- **Aviso do próprio Google (R4-691-01).** O `DELETE` do evento usava sempre `sendUpdates=all`, e o Google avisava
  os convidados, inclusive o paciente. Agora o adaptador aceita `notificarConvidados: false` (`sendUpdates=none`).
  O cancelamento relê o estado da ficha depois do commit, na fronteira da chamada (`lerEstadoFichaParaEfeitos`,
  R4-691-09):
  - ficha que aceita escrita: aviso normal;
  - `DELETION_PENDING`: remove o evento sem aviso;
  - `DELETED` ou ausente: **não chama o Google**, não notifica e responde o 404 uniforme ("Consulta nao
    encontrada."), sem devolver dados da ficha eliminada. O cancelamento local já gravado permanece.
  A remoção compensatória usa sempre a opção sem aviso.
- **Resultado de integrações (R4-691-03).** `persistirResultadoIntegracoes` e `aplicarResultadoGoogle` travam
  ficha → consulta, como já fazia `atualizarResultadoIntegracoes` desde a R4-684-06. Na remarcação e no
  reprocessamento (finalidade `escrita`), nada é gravado se a ficha entrou em eliminação durante as chamadas
  externas. No cancelamento (finalidade protetiva), o resultado do Google é gravado em `DELETION_PENDING` e não é
  gravado em `DELETED`.
- **Central operacional (R4-691-04).** O reprocessamento de falha de Google Calendar em
  `servico-operacoes.ts` usa o mesmo helper: `DELETED` responde o 404 da central ("Falha de Google Calendar nao
  encontrada."), `DELETION_PENDING` responde 409; a ficha é relida antes do Google; a gravação trava ficha →
  consulta e, se a eliminação começou durante a chamada, nada é gravado; o evento recém-criado só é removido (sem
  aviso) com a ficha `DELETED` (R4-691-10), e a resposta segue a R4-691-11.
  Consulta cancelada nunca cria nem atualiza evento pela central: sem os ids do Google, o resultado é
  `evento_google_ausente`, sem chamar o provedor (R4-691-08), como no reprocessamento da agenda.
- **Webhook `consulta.cancelada` (R4-691-06).** Continua sendo registrado na mesma transação do cancelamento,
  também em `DELETION_PENDING`, para avisar integrações de que a consulta deixou de valer. O payload real é
  `consultaId`, `pacienteId`, `profissionalId`, `referenciaExterna`, `inicioEm` e `status`, sem nome ou contato.
  `referenciaExterna` é a chave de idempotência enviada pelo sistema externo que criou a consulta (texto livre de
  até 180 caracteres, não gerado pelo OctaClin). Mantida no payload: é o que permite à integração casar o
  cancelamento com o registro dela. **Mantida por decisão do proprietário (2026-12-11, "mantém referência").**

## Fora do escopo (registrado)

- **Achados da varredura completa que já existiam antes desta PR.** Decisão do proprietário, 2026-12-12: corrigir
  em uma PR independente, depois da #691. R4-691-40 e o resto do 44: `tasks/food06-r4-691-ficha-antes-dos-efeitos.md`.
  - **R4-691-40:** `dispararMensagemSistema` usa o escopo padrão, sem lock na ficha nem validação de escrita.
    Uma mensagem e a outbox podem ser gravadas logo depois de a ficha entrar em eliminação. O worker suprime
    o envio.
  - **R4-691-42:** a gravação tardia do agendamento sobrescreve o mapa `notificacoes` e apaga o canal de
    cancelamento. Além disso, a primeira criação do aviso não tem chave estável.
    Corrigido em PR própria: `tasks/food06-r4-691-42-mapa-notificacoes.md`.
  - **R4-691-43:** um PATCH do Google atrasado, sem controle de revisão, desfaz a remarcação mais recente, e
    a importação reaplica o horário antigo. Corrigido em PR própria: `tasks/food06-r4-691-43-ordem-google.md`.
  - **R4-691-44 (parte anterior):** a espera pelo token OAuth antes do POST e do PATCH. Nos casos abaixo, a
    ficha não é relida depois de obter o token:
    - criação, em que a leitura acontece antes da busca da conexão;
    - remarcação;
    - reprocessamento, inclusive o DELETE da central.

- **Leituras e listagens da agenda** (lista, feed, CSV, financeiro, pacotes) ainda mostram consultas de ficha
  `DELETED`. O `payload` da consulta guarda nome e contato do paciente no momento do agendamento, e a eliminação
  não limpa esse payload. Fica para a PR "eliminação desativa a conta" / CV-04, que trata o que a eliminação
  apaga.
- **Workers** (follow-ups, lembretes, reagendamento após falta, renovação do Google): CV-04.
- **Reenvio de mensagem falha pela central operacional** (`reprocessarMensagemFalha`): republica a mensagem sem
  reler a ficha; o worker de notificações a cancela com `ficha_indisponivel`. Não apontado na revisão; fica com os
  workers na CV-04.
- **Criação de consulta (CV-02a) com a ficha eliminada durante a chamada ao Google:** segue devolvendo o DTO
  montado com os dados que o próprio chamador acabou de enviar; não é payload anterior de outra operação. A
  compensação passou a seguir a R4-691-10 (só com a ficha `DELETED`).
- **Reprocessar um cancelamento em `DELETION_PENDING`** responde 409, como as demais escritas. Se a remoção do
  evento no Google falhou no cancelamento, ela fica para a eliminação (CV-04).
- **Teste PostgreSQL da ordem de lock e da corrida com a eliminação:** não incluído. Não há daemon Docker neste
  ambiente, e a eliminação de hoje não trava consultas. Incluído no lote 4
  (`portal-ciclo-vida.postgres.integracao.spec.ts`).

## Validações

### Correções da vigésima segunda re-revisão R4 da #691 (2026-12-13, R4-691-39 lacuna e R4-691-47 inconclusivo)

- Testes vistos falhando antes da correção (3): T1 cancelado no resumo, T2 ausente e T3 entregue →
  `entrega_anterior` (T3); início ausente com T3 enviado divergente → `enviada` (T3); cadeia de 23 elos com o
  último enviado divergente → `enviada`.
- Controles: entrega em outro canal ou de outra versão não conta (`substituir`); o explícito substitui.
- Agenda, operações e comunicações: 663/663 (6 skipped).
- Backend completo: 6277 PASS, 0 FAIL, 458 skipped.
- PASS: `tsc`, `build`, Redis real local 8/8, `test:redacao-auditoria` 24/24, `audit:migracoes-fora-de-banda`
  (sem migration nova), `git diff --check`, `pnpm security:secrets`.
- SKIPPED: PostgreSQL local (sem Docker; a consulta `JsonContains` do aviso lógico fica provada só no CI de
  backend, se coberta) e HawkScan (sem `HAWK_API_KEY`).

### Correções da vigésima primeira re-revisão R4 da #691 (2026-12-13, R4-691-39 início ausente e R4-691-47)

- Testes vistos falhando antes da correção (3): início ausente com sucessor suprimido → `falha_preservada` no
  sucessor; início ausente sem sucessor → `falha_preservada`; T1 e T2 entregues com T2 divergente, começando no
  T2 e no T1 → `enviada` (T2).
- Controles: início presente sem antecessor e sem saída → `substituir`; explícito com original ausente →
  `substituir` (R4-691-27).
- Agenda, operações e comunicações: 657/657 (6 skipped).
- Backend completo: 6271 PASS, 0 FAIL, 458 skipped.
- PASS: `tsc`, `build`, Redis real local 8/8, `test:redacao-auditoria` 24/24, `audit:migracoes-fora-de-banda`
  (sem migration nova), `git diff --check`, `pnpm security:secrets`.
- SKIPPED: PostgreSQL local (sem Docker) e HawkScan (sem `HAWK_API_KEY`).

### Correções da vigésima re-revisão R4 da #691 (2026-12-13, R4-691-39 limite e R4-691-46)

- Testes vistos falhando antes da correção (7):
  - conferência automática: cadeia com 23 elos e T1 entregue fora do alcance → `falha_preservada`, sem novo id;
    os três cenários curtos passam a devolver `entrega_anterior` com o elo atual; dentro do limite, idem;
  - agenda: cancelamento repetido mantém o T2 no resumo em falha, sem novo aviso; sucessor T3 gravado por
    reprocessamento concorrente durante a conferência não é sobrescrito (visto falhando com a guarda desligada).
- Controles: o explícito substitui na cadeia longa; depois do cancelamento repetido, a ação explícita confere o
  T2 com `preservarFalha: false` e cria o substituto.
- Agenda, operações e comunicações: 652/652 (6 skipped).
- Backend completo: 6266 PASS, 0 FAIL, 458 skipped.
- PASS: `tsc`, `build`, Redis real local 8/8, `test:redacao-auditoria` 24/24, `audit:migracoes-fora-de-banda`
  (sem migration nova), `git diff --check`, `pnpm security:secrets`.
- SKIPPED: PostgreSQL local (sem Docker) e HawkScan (sem `HAWK_API_KEY`).

### Correções da décima nona re-revisão R4 da #691 (2026-12-13, R4-691-39 residual e R4-691-45)

- Testes vistos falhando antes da correção (5):
  - worker: ficha passa a `DELETION_PENDING` ou `DELETED` durante a leitura da consulta sob lock → sem envio,
    `ficha_indisponivel`;
  - conferência automática com T1 entregue e T2 explícito: começando no T2 cancelado, começando no T1 e com T2
    divergente pendente → `enviada` com o T1, sem novo id.
- Os controles já passavam: nenhum elo saiu → substituição automática continua; reprocessamento explícito
  substitui; envio com ficha ativa.
- Comunicações e agenda: 567/567 (6 skipped).
- Backend completo: 6260 PASS, 0 FAIL, 458 skipped.
- PASS: `tsc`, `build`, Redis real local 8/8, `test:redacao-auditoria` 24/24, `audit:migracoes-fora-de-banda`
  (sem migration nova), `git diff --check`, `pnpm security:secrets`.
- SKIPPED: PostgreSQL local (sem Docker) e HawkScan (sem `HAWK_API_KEY`).

### Correções da varredura completa da #691 (2026-12-12, R4-691-39, 41 e 44)

- Testes vistos falhando antes da correção (9):
  - adaptador do Google: a decisão vem depois do token; ficha em eliminação → DELETE `none`; ficha eliminada →
    sem DELETE;
  - cancelamento na agenda: transição para `DELETION_PENDING` durante o OAuth → silencioso; transição para
    `DELETED` → abortar e 404; controles de ficha ativa e de ficha já em eliminação;
  - releitura da ficha depois da conferência, no reprocessamento explícito e no automático com sucessor;
  - conferência automática: divergente `enviado` sem sucessor → `enviada`; o mesmo no fim de cadeia.
- Os controles já passavam:
  - adaptador com `notificar`;
  - política do explícito para `enviado` divergente (substitui);
  - ficha ativa publica o sucessor.
- 3 asserções antigas de `cancelarEvento` passaram a incluir `decidirAvisoNoEnvio`.
- Agenda, operações e comunicações: 639/639 (6 skipped).
- Backend completo: 6253 PASS, 0 FAIL, 458 skipped.
- PASS:
  - `tsc` e `build`;
  - Redis real local (`test:abuso:redis-real`): 8/8;
  - `test:redacao-auditoria`: 24/24;
  - `audit:migracoes-fora-de-banda`: sem migration nova.
- SKIPPED: PostgreSQL local (sem Docker) e HawkScan (sem `HAWK_API_KEY`).

### Correções da décima sétima re-revisão R4 da #691 (2026-12-12, R4-691-38)

- Testes vistos falhando antes da correção (6):
  - worker:
    - uma falha do provedor registra a tentativa, e o retry suprimido pelo template mantém a marca;
    - o envio com sucesso também registra a tentativa;
  - conferência automática:
    - divergente cancelado depois de uma tentativa;
    - conteúdo igual cancelado depois de uma tentativa (A → B → A);
    - divergente pendente que já tentou;
    - substituto intermediário suprimido depois de tentar.
- Os controles já passavam:
  - supressão antes de qualquer envio não marca tentativa;
  - elo que tentou e já tem substituto segue a cadeia;
  - o reprocessamento explícito substitui o elo que tentou.
- Agenda, operações e comunicações: 627/627 (6 skipped).
- Backend completo: 6241 PASS, 0 FAIL, 458 skipped.
- PASS:
  - `tsc` e `build`;
  - Redis real local (`test:abuso:redis-real`): 8/8;
  - `test:redacao-auditoria`: 24/24;
  - `audit:migracoes-fora-de-banda`: sem migration nova.
- SKIPPED: PostgreSQL local (sem Docker) e HawkScan (sem `HAWK_API_KEY`).

### Correções da décima sexta re-revisão R4 da #691 (2026-12-12, R4-691-36 e 37)

- Testes vistos falhando antes da correção (8):
  - conferência automática com a mensagem divergente em falha devolve `falha_preservada` sem cancelar;
  - cancelamento repetido com template alterado e falha anterior não cria substituto, com o aviso gravado em
    `falhou` e em `pendente`;
  - o cancelamento passa `preservarFalha: true` e o reprocessamento passa `false` (3 asserções antigas foram
    atualizadas para o novo argumento);
  - um `falhou` atrasado não rebaixa `enviado`.
- Os controles já passavam: divergente `pendente` e divergente `cancelado` continuam substituídos no
  automático.
- Agenda, operações e comunicações: 618/618.
- Backend completo: 6232 PASS, 0 FAIL, 458 skipped.
- `tsc`, `build`, Redis real local (`test:abuso:redis-real` 8/8), `test:redacao-auditoria` 24/24 e
  `audit:migracoes-fora-de-banda`: PASS.
- PostgreSQL local: SKIPPED (sem Docker).

### Correções da décima quinta re-revisão R4 da #691 (2026-12-12, R4-691-35)

- Testes vistos falhando antes da correção (3): cancelamento repetido de consulta já cancelada com aviso
  `falhou` e com aviso `pendente`, mensagem em falha final, não retoma o job e mantém o canal em `falhou`;
  cancelamento repetido com mensagem ainda pendente usa a publicação idempotente. O controle
  (`reprocessarIntegracoes` do cancelamento retoma o job em falha) já passava.
- Agenda, operações e comunicações: 611/611 (6 de Redis real skipped sem a variável). `tsc --noEmit` PASS.
- Backend completo: 6225 PASS, 0 FAIL, 458 skipped. `build` PASS. `test:redacao-auditoria` 24/24.
  `audit:migracoes-fora-de-banda` PASS (sem migration). PostgreSQL local: SKIPPED (sem Docker). Comunicações sem
  mudança nesta rodada; a suíte de Redis real roda no CI.

### Correções da décima quarta re-revisão R4 da #691 (2026-12-12, R4-691-33 e 34)

- Testes vistos falhando antes da correção, com fila simulada (5): publicação automática com job retido em
  `failed` e em `completed` não retoma; `unknown` entre `getJob` e `getState` recebe `add`; remoção entre
  `getState` e `retry` volta ao `add`; corrida persistente termina em erro. Chamadores (3): agenda e central
  usam a retomada explícita.
- Redis real local (redis-server 7, BullMQ 6.7.12, `REDIS_PROVA_REAL=true`): a suíte nova falhou em 3 de 6 casos
  com o código anterior (publicação automática retomando o job esgotado; remoção entre `getJob` e `getState`;
  remoção entre `getState` e `retry`) e passa 6/6 com a correção. `test:abuso:redis-real`: 8/8.
- Agenda, operações e comunicações: 607/607. `tsc --noEmit` PASS.
- Backend completo: 6221 PASS, 0 FAIL, 458 skipped (inclui os 6 de Redis real, que só rodam com a variável).
  `build` PASS. `test:redacao-auditoria` 24/24. `audit:migracoes-fora-de-banda` PASS (sem migration).
  PostgreSQL local: SKIPPED (sem Docker).

### Correções da décima terceira re-revisão R4 da #691 (2026-12-12, R4-691-32)

- Testes vistos falhando antes da correção (10): comunicações (conferência distingue pendente de falhou, em 4
  expectativas; job retido em `failed` e em `completed` volta à fila sem `add`; job ativo, atrasado ou aguardando
  não é duplicado; erro na retomada com o job ainda em `failed` propaga) e agenda (pendente com mensagem em
  falha final republica e mantém pendente; erro ao republicar grava `falhou`). O caso de retomada concorrente já
  passava antes (só ganhou cobertura).
- Agenda, operações e comunicações: 602/602. `tsc --noEmit` PASS.
- Backend completo: 6216 PASS, 0 FAIL, 452 skipped. `build` PASS. `test:redacao-auditoria` 24/24.
  `audit:migracoes-fora-de-banda` PASS (sem migration). PostgreSQL local: SKIPPED (sem Docker). Redis real local:
  SKIPPED (sem Redis); a retomada do job retido foi coberta com a fila simulada.

### Correções da décima segunda re-revisão R4 da #691 (2026-12-12, R4-691-31)

- Testes vistos falhando antes da correção (agenda, 5 casos): agendamento inicial com template editado antes da
  gravação não grava o pendente de T1 (lock compartilhado no template); pendente de T1 suprimido pelo worker é
  recuperado pela cadeia de substitutos; pendente vigente não é republicado nem regravado; pendente vigente não
  sobrescreve um resultado gravado depois; `enviado` e `ignorado` devolvidos cedo não sobrescrevem um resultado
  gravado depois. Dois testes anteriores ajustados: o pendente do WhatsApp agora também é conferido (sem
  republicar).
- Agenda, operações e comunicações: 594/594. `tsc --noEmit` PASS.
- Backend completo: 6208 PASS, 0 FAIL, 452 skipped. `build` PASS. `test:redacao-auditoria` 24/24.
  `audit:migracoes-fora-de-banda` PASS (sem migration). PostgreSQL local: SKIPPED (sem Docker).

### Correções da décima primeira re-revisão R4 da #691 (2026-12-12, R4-691-30)

- Testes vistos falhando antes da correção (agenda, 6 casos; os 2 controles passavam): para agendamento e
  cancelamento, template editado depois da conferência não grava o `pendente` de T1 e mantém o canal
  reprocessável, com o template relido sob lock compartilhado; resultado de T2 gravado por outra operação não é
  sobrescrito; aviso novo do cancelamento com template editado depois da criação; template removido antes da
  gravação.
- Agenda, operações e comunicações: 589/589. `tsc --noEmit` PASS.
- Backend completo: 6203 PASS, 0 FAIL, 452 skipped. `build` PASS. `test:redacao-auditoria` 24/24.
  `audit:migracoes-fora-de-banda` PASS (sem migration). PostgreSQL local: SKIPPED (sem Docker); a ordem de locks
  com o template relido na gravação não foi executada em banco.

### Correções da décima re-revisão R4 da #691 (2026-12-12, R4-691-29)

- Testes vistos falhando antes da correção: comunicações (a suíte não compilava sem o parâmetro do template; 3
  casos: esperado de versão superada não cancela o aviso vigente nem segue a cadeia, com lock compartilhado na
  consulta; consulta ausente ou encerrada; revisão de template superada, com controle da vigente) e agenda (3
  casos: conferência obsoleta preserva o resultado gravado por outra operação; consulta mudou depois da
  conferência e o resultado desta operação não sobrescreve o mais novo; controle sem concorrência).
- Agenda, operações e comunicações: 581/581. `tsc --noEmit` PASS.
- Backend completo: 6195 PASS, 0 FAIL, 452 skipped. `build` PASS. `test:redacao-auditoria` 24/24.
  `audit:migracoes-fora-de-banda` PASS (sem migration). PostgreSQL local: SKIPPED (sem Docker); o interleaving
  com locks reais não foi executado em banco.

### Correções da nona re-revisão R4 da #691 (2026-12-12, R4-691-27 e 28)

- Testes vistos falhando antes da correção (5): domínio (renomear muda a revisão, com e sem código externo),
  comunicações (original ausente com substituto existente segue o substituto) e agenda (substituto recém-criado
  conferido antes de virar pendente; reaproveitado com outro conteúdo substituído a partir dele com a chave do
  filho; reaproveitado em envio fica `falhou`, sem publicar).
- Agenda, operações e comunicações: 575/575. `tsc --noEmit` PASS.
- Backend completo: 6189 PASS, 0 FAIL, 452 skipped. `build` PASS. `test:redacao-auditoria` 24/24.
  `audit:migracoes-fora-de-banda` PASS (sem migration). PostgreSQL local: SKIPPED (sem Docker).

### Correções da oitava re-revisão R4 da #691 (2026-12-12, R4-691-23 a 26)

- Testes vistos falhando antes da correção: as quatro suítes afetadas não compilavam (módulo
  `comunicacoes/dominio/revisao-mensagem` inexistente). Casos novos: domínio (revisão muda com idioma, ordem dos
  parâmetros e código externo; estável à ordem das chaves; chave do substituto sem hash), worker (legado com sala
  trocada e horário igual não sai; template alterado; conteúdo ilegível), comunicações (A → B → A cancelado pede
  substituto a partir do id; igual em `processando` e `enviado`; substituto existente seguido; substituto obsoleto
  cancelado e substituído a partir dele; listagem sem `versaoAviso` e `revisaoTemplate`) e agenda (chave
  `mensagem-substituta:<id>` sem hash; republica o elo devolvido; substitui a partir do último elo; `enviada` sem
  reenvio; revisão do template no payload e na conferência).
- Agenda, operações e comunicações: 570/570. `tsc --noEmit` PASS.
- Backend completo: 6184 PASS, 0 FAIL, 452 skipped. `build` PASS. `test:redacao-auditoria` 24/24.
  `audit:migracoes-fora-de-banda` PASS (sem migration). PostgreSQL local: SKIPPED (sem Docker).

### Correções da sétima re-revisão R4 da #691 (2026-12-12, R4-691-20 a 22)

- Testes vistos falhando antes da correção: domínio (a suíte de `aviso-consulta` não compilava), worker (a suíte
  não compilava; 6 casos: primeiro envio via outbox depois de remarcação, nova tentativa com link trocado,
  confirmação de consulta cancelada, controles de agendamento e cancelamento vigentes com lock compartilhado,
  guarda da ficha antes da vigência, mensagem legada), agenda (a suíte não compilava; troca de link com horários
  iguais, versão de cancelamento sem sala, mesma chave em duas substituições, `em_envio` sem criar outra) e
  comunicações (2 casos falhando: worker com a mensagem em `processando`; `affected=0` relido como `enviado`).
- Caso que já passava com o código anterior: segunda conferência do mesmo id devolve `substituir`. A proteção
  contra o segundo aviso está na chave idempotente do substituto (teste da agenda, que falhava).
- Agenda, operações e comunicações: 558/558. `tsc --noEmit` PASS.
- Backend completo: 6172 PASS, 0 FAIL, 452 skipped. `build` PASS. `test:redacao-auditoria` 24/24.
  `audit:migracoes-fora-de-banda` PASS (sem migration). PostgreSQL local: SKIPPED (sem Docker).

### Correções da sexta re-revisão R4 da #691 (2026-12-11, R4-691-18 e 19)

- Testes vistos falhando antes da correção: agenda (aviso persistido com outro horário não é republicado e sai o
  conteúdo atual; controle de aviso válido republicando o mesmo id), comunicações (a suíte não compilava sem
  `conferirMensagemParaRepublicar`; 3 casos: válido, horário mudou cancela a obsoleta, ausente ou ilegível) e
  sincronização (vínculo confirmado entre as leituras: o cancelamento é aplicado antes do avanço do token).
- Controle que já passava: ficha em eliminação durante o reprocessamento não confere nem republica.
- Agenda, operações e comunicações: 537/537.
- Backend completo: 6151 PASS, 0 FAIL, 452 skipped. `build` PASS. `test:redacao-auditoria` 24/24.
  `audit:migracoes-fora-de-banda` PASS (sem migration). PostgreSQL local: SKIPPED (sem Docker).

### Correções da quinta re-revisão R4 da #691 (2026-12-11, R4-691-15 a 17)

- 11 testes vistos falhando antes da correção: 4 de aviso com estado atual (criação remarcada e cancelada durante o
  `POST`; reprocessamento remarcado e cancelado durante o Google), 3 de consulta encerrada na agenda (adoção,
  remarcação e cancelamento vindos do Google) e 4 na sincronização (cancelamento sem marcador vinculado e sem
  vínculo; evento ativo de consulta cancelada sem vínculo em duas rodadas e vinculada).
- Controles que já passavam: reprocessamento sem mudança concorrente mantém o aviso; chamadores humanos seguem com
  400 para consulta encerrada; cancelamento sem marcador de outro profissional não é correlacionado; bloqueio
  externo cancelado continua no fluxo de bloqueio.
- Agenda e operações: 379/379.
- Backend completo: 6144 PASS, 0 FAIL, 452 skipped. `build` PASS. `test:redacao-auditoria` 24/24.
  `audit:migracoes-fora-de-banda` PASS (sem migration). PostgreSQL local: SKIPPED (sem Docker).

### Correções da quarta re-revisão R4 da #691 (2026-12-11, R4-691-14)

- Testes escritos antes da implementação; falharam na compilação (método de adoção e id determinístico ausentes).
- Agenda (4): ficha ativa grava o vínculo com a ordem de lock ficha → consulta; `DELETION_PENDING` recusa em
  escrita e aceita em cancelamento; `DELETED` recusa; consulta já vinculada devolve `true` só para o mesmo id,
  sem gravar.
- Sincronização: id não determinístico ignorado com token avançando; evento próprio adotado e aplicado na mesma
  rodada (`escrita`); evento próprio cancelado adotado com `cancelamento`; adoção recusada não aplica e o token
  avança; controles de evento vinculado e consulta fora do escopo inalterados.
- Backend completo: 6129 PASS, 0 FAIL, 452 skipped. `build` PASS. `test:redacao-auditoria` 24/24.
  `audit:migracoes-fora-de-banda` PASS (sem migration). PostgreSQL local: SKIPPED (sem Docker).

### Correções da terceira re-revisão R4 da #691 (2026-12-11, R4-691-12 e 13)

- 2 testes vistos falhando antes da correção: cancelamento com a ficha `DELETED` entre a gravação do resultado do
  Google e o aviso responde 404 sem publicar (12); sincronização com evento da consulta sem vínculo local não
  remarca e avança o token (13).
- Controles: `DELETION_PENDING` antes do aviso devolve a consulta cancelada sem publicar; evento vinculado continua
  aplicado; consulta fora do escopo segue falhando e preservando o token.
- Dois testes antigos da sincronização usavam um mock único de repositório que devolvia o registro da conexão
  também para a consulta (sem `googleEventId`); passaram a devolver a consulta vinculada ao evento de teste.
- CI do head anterior (`ca59767a`): o job de RLS em Testcontainers falhou por HTTP 500 do Docker Hub ao obter a
  imagem `testcontainers/ryuk` (infraestrutura); a suíte com PostgreSQL de serviço passou (parecer do Codex).

### Correções da segunda re-revisão R4 da #691 (2026-12-11, R4-691-10 e 11)

- 12 testes vistos falhando antes da correção: 9 na agenda (10: sem remoção síncrona em `DELETION_PENDING` no
  reprocessamento e na criação, inclusive quando outra tentativa adota o evento depois; 10/11: ficha `DELETED`
  durante o Google remove o evento novo sem aviso e responde 404; 11: remarcação e reprocessamento com ficha
  `DELETED` antes ou durante o Google, cancelamento com ficha eliminada durante a chamada e reprocessamento com
  ficha eliminada durante as notificações respondem 404 sem gravar nem devolver DTO) e 3 na central (10 em
  `DELETION_PENDING`; 10/11 em `DELETED` durante a chamada; 11 `DELETED` antes do Google).
- Controles que já passavam: remarcação em `DELETION_PENDING` durante a chamada devolve a consulta sem gravar; a
  compensação da CV-02a com a ficha `DELETED` continua removendo o evento sem aviso (os dois testes antigos da
  CV-02a passaram a usar `DELETED`).

### Correções da re-revisão R4 da #691 (2026-12-11, R4-691-07 a 09)

- 6 testes novos, todos vistos falhando antes da correção: 4 na agenda (07: evento recuperado por 409 e evento
  já vinculado por outra tentativa não são compensados; 09: cancelamento no console e no portal com ficha
  `DELETED` depois do commit respondem 404 sem chamar o Google) e 2 na central (07: recuperado por 409; 08:
  cancelada sem ids não chama o provedor).
- Três asserções antigas passaram a esperar `criadoAgora: true` no resultado da criação efetiva (dois testes do
  adaptador e o mock do CV-02a que testa a compensação). O teste de recuperação por 409 continua esperando o
  resultado sem a marca.

### Correções da revisão R4 da #691 (2026-12-11)

- 14 testes novos, todos vistos falhando antes da correção, exceto os dois de controle (ficha ACTIVE mantém o aviso
  do Google; cancelamento em `DELETION_PENDING` grava o resultado), que já passavam e seguem como guarda:
  10 na agenda (01, 02, 03 e 05), 1 no adaptador do Google (`sendUpdates=none`, falhava na compilação) e 3 na
  central operacional (04).
- Uma asserção antiga atualizada: o cancelamento em `DELETION_PENDING` agora chama o Google com
  `notificarConvidados: false`.
- Resultados da rodada estão no corpo da PR.

### Primeira versão

- Agenda: 250/250. Os 22 testes novos (14 de agenda, 5 de financeiro e 3 de follow-up) falharam antes da implementação; o de leitura em `DELETION_PENDING` dos
  follow-ups falhou primeiro por falta de um método no mock.
- Sete asserções antigas de formato exato da busca travada foram atualizadas: agora a leitura travada fixa também
  o `pacienteId`, e nos casos sem consulta só a leitura prévia, sem lock, acontece.
- Backend completo: 5984 passaram, 451 skipped.
- `tsc` e `build` passaram.
- `test:redacao-auditoria`: 24/24.
- `audit:migracoes-fora-de-banda` passou (sem migration).
- PostgreSQL local: SKIPPED, sem daemon Docker.
