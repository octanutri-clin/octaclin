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
- Esta versão (v4): colunas próprias para o estado Google da consulta (migration 1090) e contador crescente por
  consulta no lugar do relógio.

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
- Os escritores deixaram de gravar `googleCalendar` em `notificacoes`/`payload`. Leitores (resposta da Agenda e
  Central) usam a coluna quando `google_resumo_seq > 0`; antes disso, o JSON legado sem metadados internos.

### Resultado: só o da escrita vigente e mais nova (R4-709-02/07/11/12/13)

Toda operação Google (criação, remarcação, cancelamento, reprocessamento da Agenda e da Central) aloca, na transação e
sob o lock da origem, um número da consulta: `UPDATE ... SET google_escrita_seq = google_escrita_seq + 1 ... RETURNING`.
O lock de linha serializa as alocações; o número é estritamente crescente por consulta, sem relógio. Sem linha ou
valor inválido, falha fechada.

Ao registrar o resultado, sob o lock ficha → consulta (`registrarResultadoGoogle`):
1. `remarcacao_superada` nunca grava.
2. Resultado sincronizado e consulta sem vínculo: adota o evento devolvido (só o vínculo).
3. O vínculo confere (o congelado no início da escrita, ou, para quem partiu sem vínculo, o do resultado) e o conteúdo
   ainda vale: grava o resumo se o número da escrita é **maior** que o do resumo (empate não substitui).
4. Senão, escrita que partiu com vínculo, ou sem vínculo algum, não grava nada.
5. Escrita sem vínculo cujo evento já não vale: grava falha reprocessável "Evento do Google desatualizado; reprocesse
   para atualizar." com `max(número, número do resumo)`, salvo se o resumo atual for um sucesso mais novo (R4-709-11).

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
  `atualizado_em` em todo SQL.
- `1720000001090-EstadoGoogleConsulta.spec.ts` (registro, aditiva, `down` recusa, metadados `update:false`) e
  `.integracao.spec.ts` (PostgreSQL/RLS com role runtime: 12 alocações concorrentes dão 1..12; a segunda espera o
  commit da primeira; outro tenant não aloca nem grava; `save` velho não apaga vínculo, resumo nem contadores; `down`
  recusa depois do uso). Local: SKIPPED (sem Docker); prova no CI (`test:rls:testcontainers`).
- Prova de mutação no ciclo v4: 28 mutantes (Central sem `confirmarVigencia`/sem registro, decisão sempre vigente, sem
  `If-Match`, ficha ignorada, número não estrito, sem checagem de número, encerrada superada, sem repetição em 412,
  parse sem proteção, superada no adaptador, `remarcacao_superada` aceita, sem adoção, sem desatualizado,
  desatualizado rebaixando sucesso, POST sem conferir vínculo, vínculo inicial não conferido, leitura sempre legado,
  Central lendo JSON, resposta sem coluna, alocador aceitando 0, cancelamento sempre vigente, criação sem escrita,
  `criadoAgora` persistido, sem `atualizado_em`, adoção via `save`, resultado não registrado, JSON legado regravado):
  28 mortos (dois sobreviventes da primeira passada ganharam teste).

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

## Rollback

Antes do uso: reverter a PR e, se preciso, `migration:revert` da 1090 (o `down` exige transação READ COMMITTED e só
remove as colunas se nenhuma linha tiver resumo ou contador usado). Depois do uso: **só reverter o código**; o `down`
recusa e as colunas ficam (aditivas, ignoradas pela versão anterior). Limite de não reversão: o código anterior lê só o
JSON legado, então resumos gravados pela v4 deixam de aparecer até a próxima escrita Google; vínculos continuam nas
colunas de sempre.
