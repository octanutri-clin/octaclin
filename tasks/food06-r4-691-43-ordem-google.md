# R4-691-43: PATCH do Google atrasado não desfaz remarcação mais nova (R4)

PR independente da #691, por decisão do proprietário de 2026-12-12 ("o que já estava, fazer em uma PR
independente depois"). O achado veio da varredura completa do Codex sobre a #691 (`febb3bd4`, P2) e já existia
antes dela. R4: agenda clínica e efeito externo (Google Calendar). Sem migration.

Histórico desta PR:
- `4813313b`: reprovada pelo Codex (R4-709-01..05).
- `9f900b18`: eco identificado pela versão (`etag`) escrita pelo OctaClin e marca de escrita em voo no payload.
  Reprovada (R4-709-06..09): o estado de coordenação no payload era apagado por escritores com retrato velho, a
  ordem dos resultados de mesma projeção não era garantida e a importação ainda adivinhava a autoria.
- Esta versão: **decisão do proprietário de 2026-12-15 ("OctaClin manda")**. O OctaClin é a única fonte do horário
  do evento de uma consulta. A importação deixa de aplicar alteração de horário nesses eventos, o que elimina a
  adivinhação e todo estado de coordenação gravado na consulta.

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

### Resultado: só o da escrita vigente e mais nova (R4-709-02/07)

Cada escrita lê, no início e na transação que a origina, uma **ordem**: microssegundos de `clock_timestamp()` do
banco (fonte única para todas as instâncias). O resumo `googleCalendar` gravado guarda a ordem da escrita que o
produziu (`ordemEscrita`).

Ao gravar o resultado, sob lock, ele só substitui o resumo quando:
- o adaptador não devolveu `remarcacao_superada`;
- a consulta relida ainda produz exatamente o conteúdo daquela escrita; e
- a ordem da escrita não é menor que a `ordemEscrita` do resumo atual.

Senão o resumo e os ids do evento ficam intactos, **inclusive quando o resumo ainda não existe** (R4-709-07). Isso
cobre a falha tardia de um reprocessamento antigo depois do sucesso de um mais novo, com a mesma projeção.

### Resposta da API (R4-709-09)

`ordemEscrita` é metadado interno: `mapearResposta` o remove de `payload.googleCalendar` e
`notificacoes.googleCalendar`. A Central já devolve só campos específicos. Não há mais `escritaGoogle` no payload.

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
- Prova de mutação no ciclo (resultado na PR): Central sem `confirmarVigencia`, Central gravando resultado
  superado, decisão sempre vigente, sem `If-Match`, ficha ignorada na decisão, sem checagem de ordem, ordem
  invertida, resultado superado sem resumo anterior aceito, resposta com `ordemEscrita`, sem repetição em 412,
  parse sem proteção, superada passando no adaptador e `remarcacao_superada` aceita como resultado.

## Limites

- **Mudança de produto**: alteração de horário feita no Google num evento de consulta não chega mais ao OctaClin. A
  divergência dura até a próxima escrita do OctaClin no evento. Não há sobrescrita automática: ela dispararia
  avisos de "evento alterado" ao paciente (`sendUpdates=all`) e reabriria o problema de eco. Um alerta de
  divergência para a nutricionista é PR separada (precisa de UX).
- Consulta fora do escopo do profissional com evento alterado no Google: antes falhava e prendia o sync token;
  agora a alteração de horário é ignorada (o cancelamento continua rejeitado como antes).
- `clock_timestamp()` não é estritamente monotônico se o relógio do servidor do banco recuar (NTP); empates são
  aceitos (`>=`). O efeito possível é um resumo mostrar o resultado de uma escrita de mesma projeção e ordem
  próxima, nunca o de conteúdo superado.
- O GET da versão é uma chamada a mais por PATCH (dentro da cota).
- Cancelamento (DELETE) e criação (POST) continuam fora do PATCH condicional.
- O suporte a `If-Match`/412 em `events.patch` foi conferido na documentação do Google Calendar (guias "Get
  specific versions of resources", "Errors: 412" e "Performance: patch"); não há prova contra o Google real neste
  ciclo (sem credenciais; smoke de staging continua como gate de deploy da matriz).

## UX

Mudança com impacto na nutricionista (edição no Google deixa de valer). Etapa A registrada como limitação nesta
PR: não houve revisão `octaclin-nutricionista-ux` (subagente nem simulação) neste ciclo; a decisão foi tomada
pelo proprietário com o texto da opção. Paciente: N/A, o paciente não edita o evento do profissional e não recebe
aviso novo. O alerta de divergência, se aprovado, passa pelo procedimento completo.

## Rollback

Reverter a PR. Sem migration. `ordemEscrita` no resumo e `escritaGoogle` de versões anteriores no payload são
ignorados.
