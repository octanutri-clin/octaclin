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
- Conferência de cópia de anexo que falhou (`midia.copia.conferir`, da #742, e `midia.copia.ficha_eliminada`, da #781) também **fica**: o evento é a única referência à
  cópia que ainda está no armazenamento. Sai quando a conferência terminar, pelo prazo do `processado`.
- Reprocessar trava o evento: a purga o pula; se ela chegou antes, a resposta é 404 e nada volta.
- `pendente` e `processando` **ficam**: ainda são trabalho.
- Clínica suspensa também entra. Falha em uma clínica não para as outras; a rodada seguinte retoma.
- A rotina só roda no processo que executa os processadores, e cada lote passa pela RLS da clínica.
- A lista de retenção de Operações passa a dizer 30 dias, contados do processamento, com o mesmo critério da limpeza
  (R4-752-01 e 02): um teste compara a contagem com o que a rotina apaga.
- Cada rodada registra no log só contadores: clínicas, clínicas com erro e eventos apagados. Rodada incompleta sai como
  erro, com o número de rodadas incompletas seguidas neste processo (R4-752-04). Nada identifica clínica ou evento.

## Apagar o evento não repete o envio

- Automação: o evento só entra na fila junto com uma execução **nova** em `execucoes_regra` (R4-752-03). A repetição do
  gatilho encontra a execução e não cria evento, seja qual for o estado dela, inclusive `pendente` (provado em teste).
- Avisos e lembretes: quem barra a repetição é `mensagens_notificacao.chave_idempotencia`, não a fila.
- Rotina nova que dependa da própria linha da fila para não repetir precisa considerar este prazo.

## Efeito no primeiro dia e rollback

A primeira rodada apaga todo o acumulado com mais de 30 dias. Reverter o código para a limpeza; **o que foi apagado não
volta**, exceto por backup anterior.

O painel de Operações passa a contar como "processados" só os últimos 30 dias, aproximadamente.

## Custo da consulta

O critério do `processado` usa só a data efetiva (`coalesce(processado_em, criado_em)`). Medido em tabela sintética de 300 mil eventos, 15
mil na clínica: usa o índice existente `(tenant_id, status, criado_em)`, 12 ms por lote de 1000 e 36 ms quando nada
venceu. Como a rotina mantém só 30 dias, não foi criado índice novo.

## Limites

Execução que ficou `pendente` por falha antiga não é mais retomada por acaso quando o gatilho se repete. Retomá-la exige
rotina própria, que não existe hoje e não está nesta PR.

Evento que falhou, foi reprocessado depois de 90 dias e falhou de novo sai na rodada seguinte.

Automação cujo evento falhou e saiu aos 90 dias não executa mais, nem se o mesmo gatilho se repetir: a execução dela
continua registrada como `pendente`.

## Validação

`purga-outbox.integracao.spec.ts`, em PostgreSQL com role runtime sob RLS: limite exato dos 30 dias, cada status, clínica
suspensa, vários lotes, linha em uso e gatilho repetido depois da limpeza.

UX: sem mudança de tela. Paciente N/A; para o nutricionista, só o número do painel descrito acima.
