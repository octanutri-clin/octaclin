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
- O `falhou` sai **90 dias** depois de criado (decisão de 2026-12-24). Até lá, aparece no painel para reprocessar.
- Auditoria que falhou (`auditoria.pendente`) **fica**: é a única cópia daquele registro, cujo prazo é o da auditoria.
- `pendente` e `processando` **ficam**: ainda são trabalho.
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

## Limites

- Evento que falhou, foi reprocessado depois de 90 dias e falhou de novo sai na rodada seguinte.
- Gatilho de automação que nunca executou pode executar se o mesmo gatilho se repetir depois da limpeza. É a primeira
  execução, não uma repetição.

## Validação

`purga-outbox.integracao.spec.ts`, em PostgreSQL com role runtime sob RLS: limite exato dos 30 dias, cada status, clínica
suspensa, vários lotes, linha em uso e gatilho repetido depois da limpeza.

UX: sem mudança de tela. Paciente N/A; para o nutricionista, só o número do painel descrito acima.
