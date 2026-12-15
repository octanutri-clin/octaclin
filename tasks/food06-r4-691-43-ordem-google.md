# R4-691-43: PATCH do Google atrasado não desfaz remarcação mais nova (R4)

PR independente da #691, por decisão do proprietário de 2026-12-12 ("o que já estava, fazer em uma PR
independente depois"). O achado veio da varredura completa do Codex sobre a #691 (`febb3bd4`, P2) e já existia
antes dela. R4: agenda clínica e efeito externo (Google Calendar). Sem migration.

## Fato

A remarcação grava o horário novo, faz commit e depois envia o PATCH ao Google, sem controle de versão.

Cenário:
1. A remarcação A grava 16h e faz commit. O PATCH de A atrasa.
2. A remarcação B grava 18h e faz commit. O PATCH de B chega antes.
3. O PATCH de A chega depois e escreve 16h no Google.
4. A importação recebe o evento em 16h e reaplica 16h na consulta: a remarcação B se perde.

Existe ainda um segundo caminho, mesmo com os PATCHs na ordem certa. Depois do commit de B e antes do PATCH de
B, a importação pode receber o evento em 16h (gravado legitimamente por A) e reverter a consulta. Por isso a
importação também precisa distinguir o eco de uma escrita do OctaClin de uma edição feita no Google.

## Correção

**PATCH condicional** (`ServicoGoogleCalendar.atualizarEvento` com `confirmarVigencia`):
1. Lê a versão do evento (`etag`) com GET.
2. Confere a ficha (R4-691-44) e, depois da leitura da versão, a vigência: a consulta, relida já comprometida,
   ainda aberta, ainda produz o mesmo evento que esta operação vai enviar.
3. Envia o PATCH com `If-Match: <etag>`.
4. Em 412, volta ao passo 1, até 3 tentativas. Esgotadas, devolve `falha_google_calendar` (sanitizada).
5. Vigência `false` não escreve e devolve `remarcacao_superada`.

Por que basta: se B escreveu no Google antes de A ler a versão, o commit de B também veio antes da conferência
de A, e A desiste. Se B escreveu depois da leitura de A, a versão mudou e o PATCH de A recebe 412; a reconferência
vê o commit de B e A desiste. O PATCH de B, ao receber 412 de uma escrita de A, reconfere (ainda vigente) e
repete. Um PATCH superado nunca sobrescreve um mais novo.

Os dois chamadores usam o PATCH condicional: a remarcação e o reprocessamento (que lê a consulta antes do
Google). O conteúdo enviado é congelado antes da chamada (`conteudoEventoGoogle`), e a vigência compara a mesma
projeção da consulta relida.

**Resultado superado não é gravado.** Na remarcação, `remarcacao_superada` não grava resultado e a resposta traz
o estado atual (o horário de B). No reprocessamento, o resultado do Google gravado pela escrita mais nova é
mantido.

**Eco na importação.** POST e PATCH gravam em `extendedProperties.private` o horário escrito pelo OctaClin
(`octaclinInicioEm`, `octaclinFimEm`), junto do `octaclinConsultaId` que já existia. A importação devolve esse
marcador e o serviço, sob o lock ficha → consulta:
- evento com o horário igual ao marcador é eco de uma escrita do OctaClin;
- se a última remarcação do histórico da consulta veio do OctaClin, ela é mais nova que esse eco, e o eco não é
  aplicado;
- se a última remarcação veio do Google, o mesmo horário é uma edição legítima (volta ao horário anterior) e é
  aplicado;
- evento sem marcador (gravado antes desta versão) ou com horário diferente do marcador segue como hoje.

## Testes (TDD; RED antes do GREEN)

- `servico-google-calendar.spec.ts`: ordem GET → ficha → vigência → PATCH com `If-Match`; 412 relê e repete;
  412 com estado superado desiste; vigência falsa antes do primeiro PATCH não escreve; 412 persistente desiste
  em 3 tentativas; marcador no corpo do POST e do PATCH; `listarEventosAlterados` devolve o marcador.
- `servico-agenda.spec.ts`: o cenário do achado com os métodos reais (B commita e propaga durante o PATCH de A):
  A não é vigente, B é, o resultado gravado é o de B e a resposta traz 18h; controle sem concorrência;
  reprocessamento superado por remarcação concorrente; importação ignora o eco anterior à última remarcação
  local e aplica edição no Google, volta ao horário depois de edição no Google e evento sem marcador.
- `servico-sincronizacao-google-calendar.spec.ts`: o marcador chega ao serviço.
- Prova de mutação: sem `If-Match`, sem a comparação de vigência ou sem a guarda do eco, os testes falham.

## Limites

- O GET da versão é uma chamada a mais por PATCH (dentro da cota).
- Uma edição feita no Google entre a leitura da versão e o PATCH de uma remarcação local vigente é sobrescrita
  (412 → reconfere → repete). É o comportamento de antes: a remarcação local mais nova vence.
- A importação continua sem controle de versão contra edições simultâneas no Google e no OctaClin além do eco;
  fora do escopo.
- O suporte a `If-Match`/412 em `events.patch` foi conferido na documentação do Google Calendar (guias "Get
  specific versions of resources", "Errors: 412" e "Performance: patch"); não há prova contra o Google real neste
  ciclo (sem credenciais; smoke de staging continua como gate de deploy da matriz).

## Rollback

Reverter a PR. Sem migration e sem dado novo além das duas chaves privadas no evento do Google, que versões
anteriores ignoram.
