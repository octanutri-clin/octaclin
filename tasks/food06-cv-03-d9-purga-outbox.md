# CV-03 D9: limpeza da fila de eventos (R4)

Decisão do proprietário de 2026-12-17: evento da `outbox_eventos` sai 30 dias depois de processado, para todas as
clínicas. Risco: **R4**, porque apaga dado persistente sem volta. Sem migration.

## Fato observado antes da mudança

Nenhuma rotina apagava a fila. O conteúdo de cada evento pode citar a ficha, e continuava no banco mesmo depois da
eliminação dela. A lista de retenção de Operações dizia 180 dias, mas era só contagem.

## Regra aplicada

- Uma vez por dia (06:23 no horário do servidor), `ProcessadorPurgaOutbox` apaga os eventos `processado` com 30 dias ou
  mais, em lotes de 1000 por transação.
- Evento sem data de processamento usa a data de criação.
- `pendente`, `processando` e `falhou` **ficam**: ainda são trabalho ou aparecem no painel para reprocessar.
- Clínica suspensa também entra. Falha em uma clínica não para as outras; a rodada seguinte retoma.
- A rotina só roda no processo que executa os processadores, e cada lote passa pela RLS da clínica.
- A lista de retenção de Operações passa a dizer 30 dias, contados do processamento.

## Apagar o evento não repete o envio

- Automação: a repetição do gatilho encontra `execucoes_regra` já concluída e não executa nada (provado em teste).
- Avisos e lembretes: quem barra a repetição é `mensagens_notificacao.chave_idempotencia`, não a fila.
- Rotina nova que dependa da própria linha da fila para não repetir precisa considerar este prazo.

## Efeito no primeiro dia e rollback

A primeira rodada apaga todo o acumulado com mais de 30 dias. Reverter o código para a limpeza; **o que foi apagado não
volta**, exceto por backup anterior.

O painel de Operações passa a contar como "processados" só os últimos 30 dias, aproximadamente.

## Limite

Evento `falhou` não tem prazo. Ele pode citar uma ficha já eliminada até alguém reprocessar. Dar prazo a ele é decisão nova.

## Validação

`purga-outbox.integracao.spec.ts`, em PostgreSQL com role runtime sob RLS: limite exato dos 30 dias, cada status, clínica
suspensa, vários lotes, linha em uso e gatilho repetido depois da limpeza.

UX: sem mudança de tela. Paciente N/A; para o nutricionista, só o número do painel descrito acima.
