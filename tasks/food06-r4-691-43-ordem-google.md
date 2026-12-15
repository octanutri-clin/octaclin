# R4-691-43: PATCH do Google atrasado não desfaz remarcação mais nova (R4)

PR independente da #691, por decisão do proprietário de 2026-12-12 ("o que já estava, fazer em uma PR
independente depois"). O achado veio da varredura completa do Codex sobre a #691 (`febb3bd4`, P2) e já existia
antes dela. R4: agenda clínica e efeito externo (Google Calendar). Sem migration.

A primeira versão (`4813313b`) foi reprovada pelo Codex (R4-709-01..05). Esta versão troca o desenho: o eco da
importação passa a ser identificado pela versão (`etag`) que o OctaClin escreveu, e não pelo horário.

## Fato

A remarcação grava o horário novo, faz commit e depois envia o PATCH ao Google, sem controle de versão.

Cenário:
1. A remarcação A grava 16h e faz commit. O PATCH de A atrasa.
2. A remarcação B grava 18h e faz commit. O PATCH de B chega antes.
3. O PATCH de A chega depois e escreve 16h no Google.
4. A importação recebe o evento em 16h e reaplica 16h na consulta: a remarcação B se perde.

Há ainda dois caminhos sem PATCH fora de ordem:
- depois do commit de B e antes do PATCH de B, a importação recebe o evento em 16h (gravado legitimamente por A)
  e reverte a consulta;
- a Central Operacional reprocessa o evento com um PATCH incondicional (R4-709-01).

## Correção

### Escrita coordenada (`agenda/aplicacao/escrita-google.ts`)

Todo escritor de um evento já vinculado (remarcação, reprocessamento da Agenda, reprocessamento da Central) cria
uma **escrita**: um id e uma chave com o vínculo (`calendarId`, `eventId`) e a projeção que ele vai transmitir,
congelada antes da chamada. Cada escritor usa a própria projeção (a Central não envia o e-mail do convidado; a
Agenda envia).

Estado em `payload.escritaGoogle` (metadado de coordenação, sem dado clínico):
- `emVoo`: escritas iniciadas e ainda sem resultado gravado (id → início), com validade de 2 minutos;
- `versoes`: até 20 etags que o OctaClin escreveu ou substituiu com sucesso.

### PATCH condicional (`ServicoGoogleCalendar.atualizarEvento` com `confirmarVigencia`)

1. Lê a versão do evento (`etag`) com GET.
2. **Decisão única sob o lock ficha → consulta** (R4-709-03), em `decidirEscritaGoogle`: ficha que não aceita
   escrita devolve `ficha_indisponivel`; consulta terminal, sem o vínculo ou com outra projeção devolve
   `superada`; senão marca a escrita em voo, grava e devolve `vigente`.
3. Relê a ficha (`confirmarNoEnvio`) por último, imediatamente antes do PATCH.
4. Envia o PATCH com `If-Match: <etag>`.
5. Em 412, repete a sequência inteira (1 a 4), até 3 tentativas. Esgotadas, devolve `falha_google_calendar`.
6. Em sucesso, devolve `versoesGoogle = [etag lido, etag escrito]`.

Respostas não-JSON: o status é conferido antes do parse, e a falha tem mensagem fixa com o status HTTP; o corpo
remoto nunca entra na mensagem (R4-709-05).

Por que basta: se B escreveu no Google antes de A ler a versão, o commit de B também veio antes da decisão de A,
e A desiste. Se B escreveu depois da leitura de A, a versão mudou e o PATCH de A recebe 412; a nova decisão vê o
commit de B e A desiste. Um PATCH superado nunca sobrescreve um mais novo.

### Resultado só da escrita vigente (R4-709-02)

Ao gravar o resultado, sob lock, o escritor confere se a consulta ainda produz a chave da escrita. Se não
(ou se o adaptador devolveu `remarcacao_superada`), o resultado (sucesso ou falha) não sobrescreve
`notificacoes.googleCalendar` nem os ids do evento. Em qualquer caso as versões são registradas e a marca em voo
é encerrada. `versoesGoogle` nunca é persistido no resultado.

### Importação (R4-709-04)

A listagem devolve o `etag` de cada evento. Ao aplicar horário vindo do Google, sob o lock ficha → consulta:
- versão registrada em `versoes`: eco de escrita do OctaClin (ou retrato anterior a ela); não aplica;
- escrita em voo dentro da validade: lança conflito; a rodada falha, o sync token é preservado e a notificação
  seguinte (o próprio PATCH gera uma) repete a importação;
- caso contrário, é uma edição no Google e é aplicada, inclusive A → C → A feita por uma pessoa (versão nova).

A remarcação marca a escrita em voo já no commit local, antes do PATCH, para cobrir a janela entre o commit e a
decisão.

## Testes (TDD; RED antes do GREEN)

- `servico-google-calendar.spec.ts`: ordem GET → decisão → ficha → PATCH com `If-Match`; `versoesGoogle`; ficha
  muda durante a decisão e depois de um 412; decisão `ficha_indisponivel`; 412 repete; 412 com estado superado
  desiste; 412 persistente desiste em 3; GET e PATCH com corpo não-JSON (502, 200 e 412 final) sem o canário do
  corpo na mensagem; listagem devolve `etag`.
- `servico-agenda.spec.ts`: o cenário do achado com os métodos reais; sucesso tardio de A contra falha de B e
  falha tardia de A contra sucesso de B; controle; ficha `DELETION_PENDING` na decisão; reprocessamento superado
  e sucesso tardio do reprocessamento; importação: versão conhecida ignorada, edição humana com versão nova
  aplicada, escrita em voo adia sem gravar, marca expirada não adia, a remarcação marca no commit e encerra no
  resultado.
- `servico-sincronizacao-google-calendar.spec.ts`: o `etag` chega ao serviço; o conflito da escrita em voo não
  grava o sync token e conta a falha.
- `servico-operacoes.spec.ts` (Central): remarcação B antes do PATCH da Central decide `superada` e mantém o
  resultado de B; controle `vigente` com marca em voo e versões registradas; sucesso e falha tardios da Central
  não sobrescrevem B; ficha em eliminação na decisão.
- Prova de mutação no ciclo: Central sem `confirmarVigencia`, Central gravando resultado superado, decisão sempre
  vigente, sem `If-Match`, ficha antes da decisão, sem eco por versão, sem espera em voo, sem marca no commit,
  Agenda gravando resultado superado, versões não registradas e sem repetição em 412 — os testes falham em cada
  uma (resultado na PR).

## Limites

- O GET da versão é uma chamada a mais por PATCH (dentro da cota).
- Uma edição feita no Google enquanto uma escrita do OctaClin está em voo é adiada e depois sobrescrita pela
  escrita local (a remarcação local mais nova vence), como antes.
- A marca em voo expira em 2 minutos: se o processo cair entre a decisão e a gravação do resultado, a importação
  volta a aplicar edições depois disso.
- Ficha que bloqueia entre o PATCH e a gravação do resultado deixa a marca em voo até expirar.
- Cancelamento (DELETE) e criação (POST) continuam fora do PATCH condicional; a importação de cancelamento não é
  adiada pela marca em voo.
- O suporte a `If-Match`/412 em `events.patch` foi conferido na documentação do Google Calendar (guias "Get
  specific versions of resources", "Errors: 412" e "Performance: patch"); não há prova contra o Google real neste
  ciclo (sem credenciais; smoke de staging continua como gate de deploy da matriz).

## Rollback

Reverter a PR. Sem migration. `payload.escritaGoogle` é ignorado por versões anteriores.
