# R4-691-43: PATCH do Google atrasado não desfaz remarcação mais nova (R4)

PR independente da #691, por decisão do proprietário de 2026-12-12 ("o que já estava, fazer em uma PR
independente depois"). O achado veio da varredura completa do Codex sobre a #691 (`febb3bd4`, P2) e já existia
antes dela. R4: agenda clínica, efeito externo (Google Calendar) e migration aditiva (`1720000001090`, decisão do
proprietário de 2026-12-15: "Migration (Recomendado)").

Histórico desta PR:
- `4813313b`: reprovada pelo Codex (R4-709-01..05).
- `9f900b18`: eco identificado pela versão (`etag`) escrita pelo OctaClin e marca de escrita em voo no payload.
  Reprovada (R4-709-06..09): o estado de coordenação no payload era apagado por escritores com retrato velho, a
  ordem dos resultados de mesma projeção não era garantida e a importação ainda adivinhava a autoria.
- `04b22fce` (v3): **decisão do proprietário de 2026-12-15 ("OctaClin manda")**. O OctaClin é a única fonte do
  horário do evento de uma consulta; a importação deixa de aplicar alteração de horário nesses eventos. Reprovada
  (R4-709-10..14): o resumo e o vínculo ainda moravam no JSON que qualquer `save` com retrato velho regrava; criação
  sem vínculo e consulta encerrada ficavam fora do controle; a ordem pelo relógio admitia empate e recuo.
- `180d833d` (v4): colunas próprias para o estado Google da consulta (migration 1090) e contador crescente por
  consulta no lugar do relógio. Reprovada (R4-709-15..20): a recuperação do 409 publicava sucesso sem conferir o
  horário; a adoção pela importação deixava "evento ausente" com vínculo; o link não era preenchido; o ramo
  desatualizado podia sobrescrever uma falha mais nova; um novo deploy depois de rollback de código escondia falhas
  gravadas pela versão anterior; o `down` exige papel que enxergue todos os tenants.
- `92128e3b` (v5): recuperação 409 conferida, correção do "evento ausente" na adoção, link atualizado, precedência
  no ramo desatualizado e espelho numerado no JSON legado. Reprovada (R4-709-21..25): saves com retrato velho
  (lembrete, WhatsApp) restauravam o JSON com o mesmo número e o leitor passava a preferi-lo; o rollback podia perder o
  marcador; link mais antigo podia substituir o mais novo; evento cancelado recuperado no 409 virava sucesso; o código
  anterior devolveria o número na API.
- `49d8e533` (v6): **decisão do proprietário de 2026-12-16, "Coluna + reconciliação (Recomendado)"**. Com número
  gravado, só a coluna vale; o JSON recebe só a cópia, sem número, para o código anterior; a volta depois de um
  rollback passa por um SQL de reconciliação fora de banda. Link com precedência; cancelado no 409 é falha.
  Reprovada (R4-709-26..31): a reconciliação usava `atualizado_em` e promovia JSON antigo; escrita legada entre o SQL e
  o deploy ficava fora; o SQL concluía com parte dos tenants e o exemplo confirmava sozinho; o cancelado aparecia como
  reprocessável; o marcador da v5 voltava à API; a adoção de consulta legada ficava com número zero.
- Esta versão (v7), dentro da mesma decisão: captura do resumo legado na entrada do rollback e reconciliação só do
  que mudou desde a captura, com ponto de corte (escritores parados), falha fechada sem visibilidade global e
  confirmação manual; número novo na correção da adoção de consulta legada; evento cancelado com resultado próprio e
  não reprocessável; marcador da v5 removido do JSON e da resposta.

## Fato

A remarcação grava o horário novo, faz commit e depois envia o PATCH ao Google, sem controle de versão.

Cenário:
1. A remarcação A grava 16h e faz commit. O PATCH de A atrasa.
2. A remarcação B grava 18h e faz commit. O PATCH de B chega antes.
3. O PATCH de A chega depois e escreve 16h no Google.
4. A importação recebe o evento em 16h e reaplica 16h na consulta: a remarcação B se perde.

Há ainda outros caminhos para o mesmo efeito: a importação de um retrato anterior a B (eco, resposta perdida de um
PATCH aplicado, criação ainda em curso) e a Central Operacional reprocessando com um PATCH incondicional
(R4-709-01).

## Correção

### Importação (`servico-sincronizacao-google-calendar.ts`)

Num evento de consulta (com `octaclinConsultaId`):
- **cancelamento**: aplicado como antes (com adoção do vínculo do evento próprio ainda não gravado);
- **alteração de horário**: não é importada. A adoção do vínculo do evento próprio (R4-691-14) continua; só o
  vínculo é gravado. A alteração feita no Google fica divergente até a próxima escrita do OctaClin no evento.

Assim nenhum retrato do Google volta para a consulta, seja eco, resposta perdida ou criação em curso
(R4-709-04/08), e não há estado de coordenação para outros escritores apagarem (R4-709-06).

### PATCH condicional (`ServicoGoogleCalendar.atualizarEvento` com `confirmarVigencia`)

Todo escritor de um evento já vinculado (remarcação, reprocessamento da Agenda, reprocessamento da Central) congela
o vínculo e a projeção que vai transmitir (`escrita-google.ts`; cada escritor usa a própria projeção).

1. Lê a versão do evento (`etag`) com GET.
2. **Decisão única sob o lock ficha → consulta** (R4-709-03), em `decidirEscritaGoogle`, sem gravar nada: ficha
   que não aceita escrita devolve `ficha_indisponivel`; consulta terminal, sem o vínculo ou com outra projeção
   devolve `superada`; senão `vigente`.
3. Relê a ficha (`confirmarNoEnvio`) por último, imediatamente antes do PATCH.
4. Envia o PATCH com `If-Match: <etag>`.
5. Em 412, repete a sequência inteira (1 a 4), até 3 tentativas. Esgotadas, devolve `falha_google_calendar`.

Respostas não-JSON: o status é conferido antes do parse, e a falha tem mensagem fixa com o status HTTP; o corpo
remoto nunca entra na mensagem (R4-709-05).

Por que basta: se B escreveu no Google antes de A ler a versão, o commit de B também veio antes da decisão de A, e A
desiste. Se B escreveu depois da leitura de A, a versão mudou e o PATCH de A recebe 412; a nova decisão vê o commit
de B e A desiste. Um PATCH superado nunca sobrescreve um mais novo.

### Estado Google em colunas próprias (R4-709-10, migration 1090)

`1720000001090-EstadoGoogleConsulta` (aditiva, `@aplicacao fora-de-banda`) acrescenta a `agenda_consultas`:
`google_resumo jsonb`, `google_resumo_seq bigint default 0` e `google_escrita_seq bigint default 0`.

- O ORM marca `update: false` no vínculo (`google_calendar_id`, `google_event_id`, `google_event_html_link`) e nas três
  colunas novas (estas também `insert: false`). Nenhum `save`/`update` do TypeORM as grava, nem com retrato velho.
- Só os escritores do Google gravam, por SQL explícito com `id` e `tenant_id` (`escrita-google.ts`): vínculo, resumo e
  alocação do contador; todos atualizam `atualizado_em`.
- O mesmo `UPDATE` do resumo copia o resumo em `notificacoes`/`payload` (`googleCalendar`, sem número), preservando
  as demais chaves (R4-709-19/25). A cópia existe só para que a versão anterior do código continue vendo o estado
  durante um rollback; nada novo vai para a API.
- Leitores (resposta da Agenda e Central) usam **só** a coluna quando `google_resumo_seq > 0`; antes disso, o JSON
  legado sem metadados internos (R4-709-21/22). Um save com retrato velho (lembrete, confirmação pelo WhatsApp) pode
  regravar a cópia, mas não muda o que esta versão mostra.
- R4-709-30: a mesma gravação remove do JSON a chave `googleCalendarSeq` que a v5 gravava, e a resposta da API nunca a
  devolve (linhas antigas). A v5 não foi mergeada nem publicada; o filtro cobre bancos de teste que a tenham rodado.

### Resultado: só o da escrita vigente e mais nova (R4-709-02/07/11/12/13)

Toda operação Google (criação, remarcação, cancelamento, reprocessamento da Agenda e da Central) aloca, na transação e
sob o lock da origem, um número da consulta: `UPDATE ... SET google_escrita_seq = google_escrita_seq + 1 ... RETURNING`.
O lock de linha serializa as alocações; o número é estritamente crescente por consulta, sem relógio. Sem linha ou
valor inválido, falha fechada.

Ao registrar o resultado, sob o lock ficha → consulta (`registrarResultadoGoogle`):
1. `remarcacao_superada` nunca grava.
2. Resultado sincronizado e consulta sem vínculo: adota o evento devolvido (só o vínculo).
3. O vínculo confere (o congelado no início da escrita, ou, para quem partiu sem vínculo, o do resultado), o conteúdo
   foi de fato escrito por esta chamada e ainda vale: link novo do mesmo evento atualiza o vínculo (R4-709-17; sem
   link, o conhecido fica) e o resumo é gravado se o número da escrita é **maior** que o do resumo (empate não
   substitui).
4. Senão, escrita que partiu com vínculo, ou sem vínculo algum, não grava nada.
5. Escrita sem vínculo cujo evento não foi confirmado: mais nova que o resumo, grava a falha reprocessável "Evento do
   Google desatualizado; reprocesse para atualizar." com o número dela. Mais antiga: só corrige um "evento ausente"
   desmentido pelo vínculo, no número dele; sucesso ou falha mais novos ficam (R4-709-11/18).

Recuperação do POST (409, R4-709-15): o evento com o id determinístico já existe. O adaptador devolve o vínculo e
`conteudoDivergente` quando início ou fim do evento não são exatamente o intervalo pedido (ou não são legíveis). O
registro trata esse resultado como "não escrito": adota o vínculo e segue o passo 5. `conteudoDivergente` é interno e
não é gravado.

Recuperação do POST com evento cancelado no Google (R4-709-24/29): mesmo com o intervalo pedido, não é sucesso nem
vínculo. O adaptador devolve o resultado próprio `evento_google_cancelado`, **não reprocessável**: repetir o POST com o
mesmo id só repetiria o 409. A Central mostra a orientação fixa ("O evento desta consulta foi excluído no Google Agenda
e não é recriado automaticamente. Se precisar dele, crie o evento direto no Google Agenda.") com o botão desabilitado;
a Agenda mostra "Evento excluído no Google (não é recriado)" e não oferece "Tentar integrações novamente" por causa do
Google (falhas de e-mail/WhatsApp continuam oferecendo). O OctaClin não restaura o evento por conta própria. Para
consulta ativa, a regra existente da importação (evento cancelado no Google cancela a consulta) continua sendo o
caminho; consulta encerrada não é alterada (R4-691-17).

Link (R4-709-17/23): link novo do mesmo evento segue a precedência do resumo (número maior); link vazio é preenchido
por qualquer resultado aceito do mesmo evento.

Adoção pela importação (R4-709-16/17): a importação que adota o evento próprio grava também o `htmlLink` e, sob o mesmo
lock, transforma um resumo "evento ausente" (resposta perdida da criação) na falha reprocessável, no mesmo número.
Sucesso, falha já reprocessável e resumo vazio ficam. Consulta legada (anterior à 1090, número zero, R4-709-31): a
correção aloca um número novo sob o mesmo lock e grava na coluna, para que um save com retrato anterior ao vínculo
(lembrete) não a desfaça. Uma escrita já em voo fica mais antiga que a correção e não a substitui; a falha continua
reprocessável.

Vigência do conteúdo: evento vale se a consulta não está cancelada e produz a mesma projeção; consulta encerrada
(concluída, falta) continua vigente (R4-709-12). Cancelamento vale só enquanto a consulta está cancelada.

### Resposta da API (R4-709-09)

`ordemEscrita` e `criadoAgora` são metadados internos e nunca saem: o resumo gravado não os leva e o leitor legado os
remove. Não há mais `escritaGoogle` no payload.

## Testes (TDD; RED antes do GREEN)

- `servico-google-calendar.spec.ts`: ordem GET → decisão → ficha → PATCH com `If-Match`; ficha muda durante a
  decisão e depois de um 412; decisão `ficha_indisponivel`; 412 repete; 412 com estado superado desiste; 412
  persistente desiste em 3; GET e PATCH com corpo não-JSON (502, 200 e 412 final) sem o canário do corpo na
  mensagem.
- `servico-agenda.spec.ts`: o cenário do achado com os métodos reais; sucesso tardio de A contra falha de B e falha
  tardia de A contra sucesso de B; mesma projeção (falha tardia do reprocessamento antigo não apaga o sucesso do
  novo); controle de ordem; resultado superado sem resumo anterior deixa o resumo ausente; controle; resposta sem
  `ordemEscrita` nem `escritaGoogle`; ficha `DELETION_PENDING` na decisão; reprocessamento superado e sucesso tardio
  do reprocessamento.
- `servico-sincronizacao-google-calendar.spec.ts`: alteração de horário de consulta vinculada não é importada e o
  token avança; evento próprio sem vínculo é adotado sem importar o horário; consulta fora do escopo é ignorada na
  alteração de horário e rejeitada no cancelamento (token preservado); cancelamento continua aplicado.
- `servico-operacoes.spec.ts` (Central): remarcação B antes do PATCH da Central decide `superada` e mantém o
  resultado de B; controle `vigente` com a ordem gravada; sucesso e falha tardios da Central não sobrescrevem B;
  mesma projeção: falha tardia da Central não apaga o sucesso mais novo; ficha em eliminação na decisão; nenhum
  `escritaGoogle` no payload.
- `escrita-google.spec.ts` (v4): alocador crescente e falha fechada; empate não substitui; mais nova/mais antiga em
  qualquer ordem; POST vigente, POST contra remarcação nas duas ordens, adoção por fora, falha antiga sem vínculo,
  cancelada durante o POST, sucesso mais novo não rebaixado; encerrada vigente; vínculo trocado; `criadoAgora` fora;
  `atualizado_em` em todo SQL. v5: 409 divergente vira desatualizado e um sucesso mais antigo não o desfaz;
  adoção corrige "evento ausente" no mesmo número e não mexe em sucesso, falha, resumo vazio ou consulta sem vínculo;
  link preenchido, mantido sem link e intocado por outro evento; resultado antigo não vigente mantém falha mais nova;
  SQL e memória do espelho sem número; v6: com número, qualquer JSON é ignorado; link mais antigo não substitui o
  mais novo e link vazio é preenchido.
- v5/v6 nos demais: `servico-google-calendar.spec.ts` (409 com horário diferente, fim diferente ou ilegível →
  `conteudoDivergente`; 409 com evento cancelado → falha sem vínculo; lista de eventos com `htmlLink`),
  `servico-agenda.spec.ts` (adoção depois de "evento ausente"; cópia sem número na criação; nem JSON nem resposta com
  número; JSON de save velho não substitui a coluna), `servico-sincronizacao-google-calendar.spec.ts` (link repassado na
  adoção).
- `1720000001090-EstadoGoogleConsulta.spec.ts` (registro, aditiva, `down` recusa, metadados `update:false`) e
  `.integracao.spec.ts` (PostgreSQL/RLS com role runtime: 12 alocações concorrentes dão 1..12; a segunda espera o
  commit da primeira; outro tenant não aloca nem grava; `save` velho não apaga vínculo, resumo nem contadores; `down`
  recusa depois do uso; v6: cópia sem número preservando as demais chaves; save com retrato velho e gravação do
  código anterior não mudam a leitura; a reconciliação da v6, por `atualizado_em`, foi substituída na v7 pela captura
  + reconciliação descritas abaixo). Local: SKIPPED (sem Docker); prova no CI (`test:rls:testcontainers`).
- Prova de mutação no ciclo v4: 28 mutantes (Central sem `confirmarVigencia`/sem registro, decisão sempre vigente, sem
  `If-Match`, ficha ignorada, número não estrito, sem checagem de número, encerrada superada, sem repetição em 412,
  parse sem proteção, superada no adaptador, `remarcacao_superada` aceita, sem adoção, sem desatualizado,
  desatualizado rebaixando sucesso, POST sem conferir vínculo, vínculo inicial não conferido, leitura sempre legado,
  Central lendo JSON, resposta sem coluna, alocador aceitando 0, cancelamento sempre vigente, criação sem escrita,
  `criadoAgora` persistido, sem `atualizado_em`, adoção via `save`, resultado não registrado, JSON legado regravado):
  28 mortos (dois sobreviventes da primeira passada ganharam teste).
- Prova de mutação no ciclo v5: os 28 da v4 (âncoras atualizadas) mais 17 (divergente aceito, adaptador sem conferir
  intervalo ou fim, adoção sem correção nas duas pontas, correção com outro número ou de qualquer falha, link não
  atualizado ou de outro evento, importação e lista sem link, desatualizado sem guarda de número, leitor sem espelho
  ou sem marcador, SQL e memória sem espelho, resposta com marcador): 45 mortos. Na primeira passada sobreviveram
  resposta sem coluna (o espelho igualava o JSON), adaptador sem conferir o fim e memória sem espelho; ganharam teste.
- Prova de mutação no ciclo v6: resultado no corpo da PR (os do marcador saíram; entram leitor voltando ao JSON, SQL
  com número, cancelado aceito no 409, link sem precedência e link vazio não preenchido).
- v7: `escrita-google.spec.ts` (SQL e memória tiram o marcador da v5; consulta legada ganha número maior que as
  escritas alocadas e um save velho não desfaz a correção; consulta numerada conserva o número),
  `servico-agenda.spec.ts` (linha da v5 não expõe o marcador), `servico-google-calendar.spec.ts` (409 + cancelado →
  `evento_google_cancelado`), `servico-operacoes.spec.ts` (Central: não reprocessável, orientação fixa, sem vínculo),
  Playwright `console-regression.spec.mjs` (Agenda desktop e mobile: texto do excluído, sem nova tentativa; falha
  comum mantém o botão). Integração PostgreSQL/RLS (`.integracao.spec.ts`): espelho sem marcador da v5; consulta
  legada adotada com save velho; captura + rollback + reconciliação (só a linha regravada pelo código anterior muda,
  inclusive a última escrita da janela; mudança alheia ao Google e JSON antigo da entrada não são promovidos;
  "ausente" com vínculo fica para conferir; papel runtime recebe erro de RLS e nada muda; idempotente; captura não é
  sobrescrita). Rodada local em PostgreSQL 16 descartável (cópia local da suíte apontando para `127.0.0.1`, não
  versionada) e prova no CI com Testcontainers.

## Limites

- **Mudança de produto**: alteração de horário feita no Google num evento de consulta não chega mais ao OctaClin. A
  divergência dura até a próxima escrita do OctaClin no evento. Não há sobrescrita automática: ela dispararia
  avisos de "evento alterado" ao paciente (`sendUpdates=all`) e reabriria o problema de eco. Um alerta de
  divergência para a nutricionista é PR separada (precisa de UX).
- Consulta fora do escopo do profissional com evento alterado no Google: antes falhava e prendia o sync token;
  agora a alteração de horário é ignorada (o cancelamento continua rejeitado como antes).
- **Ordem de deploy**: a 1090 precisa estar aplicada (fora de banda, role owner) em staging e produção **antes** do
  deploy deste código, porque o ORM seleciona as colunas novas.
- Consultas anteriores mostram o resumo do JSON legado até a primeira escrita Google depois do deploy.
- O GET da versão é uma chamada a mais por PATCH (dentro da cota).
- Cancelamento (DELETE) e criação (POST) continuam fora do PATCH condicional; o resultado deles passa pelo mesmo
  registro numerado.
- O suporte a `If-Match`/412 em `events.patch` foi conferido na documentação do Google Calendar (guias "Get
  specific versions of resources", "Errors: 412" e "Performance: patch"); não há prova contra o Google real neste
  ciclo (sem credenciais; smoke de staging continua como gate de deploy da matriz).

## UX

Mudança com impacto na nutricionista (edição no Google deixa de valer). Etapa A registrada como limitação nesta
PR: não houve revisão `octaclin-nutricionista-ux` (subagente nem simulação) neste ciclo; a decisão foi tomada
pelo proprietário com o texto da opção. Paciente: N/A, o paciente não edita o evento do profissional e não recebe
aviso novo. O alerta de divergência, se aprovado, passa pelo procedimento completo.

v4: texto novo visível à nutricionista na falha reprocessável da Central/Agenda ("Evento do Google desatualizado;
reprocesse para atualizar."). Mesma limitação: sem revisão `octaclin-nutricionista-ux` neste ciclo; registrar na
próxima rodada de UX da agenda. Paciente: N/A pelo mesmo motivo.

v6: a falha do 409 com evento cancelado usava a mensagem técnica do adaptador. v7 (R4-709-29) troca por texto fixo
em linguagem de uso: Agenda "Evento excluído no Google (não é recriado)" e Central com a orientação "O evento desta
consulta foi excluído no Google Agenda e não é recriado automaticamente. Se precisar dele, crie o evento direto no
Google Agenda.", sem botão de nova tentativa para o Google. Perspectiva `octaclin-nutricionista-ux` aplicada por
simulação sequencial do agente principal (não independente): o estado diz o que aconteceu e o que fazer, sem código
técnico, e não oferece ação que só repete o erro; restaurar o evento pelo OctaClin fica fora (mudança de produto).
Paciente N/A: o paciente não vê o estado da integração.

## Rollback

Antes do uso: reverter a PR e, se preciso, `migration:revert` da 1090 (o `down` exige transação READ COMMITTED e só
remove as colunas se nenhuma linha tiver resumo ou contador usado). Depois do uso: **só reverter o código**; o `down`
recusa e as colunas ficam (aditivas, ignoradas pela versão anterior). Limite de não reversão: o código anterior lê só o
JSON legado; com a cópia (R4-709-19) os resumos gravados por esta versão continuam visíveis a ela, salvo se um save
com retrato velho tiver regravado a cópia (mesmo comportamento de antes desta PR).

**Rollback de código depois do uso e volta a esta versão (R4-709-22/26/27/28, decisão de 2026-12-16):** dois scripts
fora de banda, com o papel de manutenção que enxerga todos os tenants (superusuário ou `BYPASSRLS`), em sessão
interativa do `psql` (cada script abre a transação, mostra a contagem e **não** confirma: o operador digita `COMMIT;`
ou `ROLLBACK;`). Os dois usam `SET LOCAL row_security = off`: com papel sem visibilidade global o PostgreSQL recusa a
leitura em vez de rodar só num tenant.

1. Ida (rollback): parar requisições e workers desta versão; rodar
   `octaclin-backend/scripts/sql/capturar-resumo-google-pre-rollback.sql` (cria
   `manutencao_r4_709_resumo_google_pre_rollback` com o resumo legado de cada consulta numerada; RLS forçado sem
   política; não sobrescreve uma captura existente); conferir e `COMMIT;`; fazer o deploy da versão anterior.
2. Volta: parar requisições e workers da versão anterior (ponto de corte: escrita legada depois daqui não entra);
   rodar `octaclin-backend/scripts/sql/reconciliar-resumo-google-pos-rollback.sql`; conferir
   `consultas_reconciliadas` e `mantidas_para_conferir` e `COMMIT;`; fazer o deploy desta versão; conferir a Agenda;
   `DROP TABLE manutencao_r4_709_resumo_google_pre_rollback;`.

A reconciliação só troca a coluna nas consultas cujo resumo legado **mudou desde a captura** (a versão anterior gravou
um resultado Google no período): mudança alheia ao Google (confirmação, lembrete) e JSON antigo que já divergia na
entrada do rollback não são promovidos. "Evento ausente" em consulta com vínculo não é copiado e fica em
`mantidas_para_conferir` (reprocessar pela Agenda depois do deploy). Não mexe no número nem no contador; idempotente.
Limites: sem a captura o script falha (não há volta automática); uma escrita do código anterior que repita exatamente
o resumo capturado não é distinguida; um save com retrato velho durante o rollback que restaure o resumo da captura
apaga o resultado do período (mesmo defeito do código anterior). Sem rollback, não rodar nenhum dos dois.

`down` antes do uso (R4-709-20): a conferência de "nenhuma linha usada" lê `agenda_consultas`, que tem FORCE RLS. Só
vale com papel de manutenção que enxergue todos os tenants (superusuário ou `BYPASSRLS`); com o owner comum sob FORCE
RLS a contagem pode ver zero linhas. Sem esse papel, **não** rodar o `down`: manter as colunas e reverter só o código.
