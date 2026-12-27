# FOOD06 CV-04 fatia 3: apagar os eventos do Google da ficha eliminada

- Situação: fatia **3a** em revisão (migration 1097 e gravação das tarefas); 3b e 3c não começaram. Nenhum evento é apagado
  ainda. Risco **R4** (PHI, eliminação, provedor externo).
- Decisão do proprietário (2026-12-23): na eliminação, os eventos são **apagados**, não anonimizados. As demais decisões
  estão no fim do documento.
- Depende de: #717 (mergeada), #718, #741 e #742. Trabalho base: `food06-cv-04-entregas-assincronas.md`.

## Problema

A eliminação limpa a ficha no OctaClin, mas não toca no Google Agenda do profissional. O evento pode manter nome do paciente no
título, descrição e e-mail do convidado. Isso bloqueia a ativação da eliminação para quem integra a agenda ao Google.

## Comportamento proposto

1. Só o `DELETED` apaga eventos nesta fatia. Em `RETENTION_HELD` os eventos passados ficam, porque a consulta faz parte do
   prontuário; os futuros saem quando as consultas forem canceladas (fatia 5).
2. São apagados eventos passados e futuros, vinculados ou não. O evento sem vínculo é encontrado pelo id determinístico da
   consulta e só é apagado se o marcador `octaclinConsultaId` conferir.
3. A exclusão é **silenciosa** (`sendUpdates=none`): o paciente eliminado não recebe e-mail do Google.
4. A chamada ao Google nunca acontece dentro da transação da eliminação.

## Desenho

- Na mesma transação que grava `DELETED`, criar **uma tarefa por consulta** da ficha que possa ter evento. A eliminação só
  confirma se as tarefas foram gravadas.
- A tarefa guarda só a clínica e a consulta. Nenhum nome, contato ou título. Profissional, calendário e evento são lidos na
  consulta na hora de apagar (ver "O que a 3a entregou").
- Um worker reivindica a tarefa, relê a ficha (`DELETED`) e chama `cancelarEvento` ou `cancelarEventoDaConsultaSemVinculo`, que
  já existem. 410 e evento já cancelado contam como concluído.
- O 404 só conta como ausência pela regra atual das R4-709-54 a 63, porque o Google também o usa para calendário sem acesso.
- Falha temporária: novas tentativas com espera crescente. Falha definitiva (conexão revogada, conta desconectada): a tarefa
  fica **visível na central operacional**, sem dado do paciente, para o profissional apagar à mão ou reconectar.
- Depois de confirmada a exclusão, limpar o vínculo e o resumo do Google na consulta.

## Coordenação com a adoção de eventos

A importação pode adotar um evento enquanto a ficha é eliminada. As duas travam a ficha: se a adoção vier antes, a eliminação lê
o vínculo novo; se vier depois, encontra `DELETED` e não adota. O worker lê o vínculo no momento de apagar, não uma cópia antiga.

## Tabela própria ou outbox

`outbox_eventos` não tem data da próxima tentativa nem unicidade por consulta. **Recomendação: tabela própria**, com RLS forçada,
chave única por tenant e consulta, estado, tentativas e próxima tentativa. Exige migration nova, aplicada fora de banda, e linha
na matriz de retenção (gate da #723).

## Testes previstos (falhando antes)

- Eliminação grava uma tarefa por consulta com evento; se a gravação falhar, nada é eliminado.
- `RETENTION_HELD` não cria tarefa.
- Evento vinculado, sem vínculo, já apagado, de outra consulta e em calendário sem acesso.
- Nenhuma chamada notifica convidados.
- Dois workers não apagam em duplicidade; queda no meio é retomada.
- Adoção e eliminação disputando, em PostgreSQL real, nas duas ordens.
- Tarefa, log e erro sem nome, e-mail, título ou token.
- Isolamento entre clínicas com a role de runtime.

## Fatiamento

1. **3a:** migration, gravação das tarefas na eliminação e testes de concorrência. Sem chamada ao Google.
2. **3b:** worker, tentativas e central operacional.
3. **3c (se necessário):** fichas `DELETED` antes da 1097 cuja agenda a rotina não alcança (só concluídas, ou chave desligada). Primeiro contar quantas existem com evento, sem dados.

## O que a 3a entregou

- Tabela `agenda_remocoes_google` (migration **1097**): clínica, consulta, estado (`pendente` ou `bloqueada`),
  tentativas, próxima tentativa, reserva (quem está com a tarefa) e código do erro. O erro só aceita `[a-z_]`, para nunca guardar texto do provedor.
- **Diferença do plano:** profissional, calendário e evento não são copiados. A consulta não sai enquanto a tarefa existir (o
  banco recusa), então uma cópia só poderia ficar velha.
- "Pode ter evento" é a mesma regra que impede a limpeza da agenda de apagar a consulta (`semEventoNoGoogle`). Toda consulta
  criada antes da 1096 entra, mesmo em clínica que nunca usou o Google: o banco não tem como provar que não houve evento, e
  a 3b decide o que fazer com elas (R4-779-01).
- Toda gravação do vínculo trava a ficha e depois a consulta, a ordem da eliminação. A criação fazia o inverso e podia terminar
  em deadlock com ela (R4-778-01).
- Vale com `OCTACLIN_LIMPEZA_AGENDA_HABILITADA` ligada ou não: a tarefa não envolve pagamento. Quando a rotina termina uma ficha
  eliminada antes da 1097, também registra as tarefas dela.

## O que a 3b precisa tratar

- Confirmada a exclusão, limpar o vínculo na consulta e apagar a tarefa na mesma transação. Enquanto ela existir, a chave
  `restrict` segura a consulta.
- Criação que ainda estava em voo quando a ficha foi eliminada: o evento pode surgir depois da primeira conferência. Vale a espera
  das R4-709-54 a 63 antes de aceitar a ausência.
- Conexão desfeita ou trocada: `bloqueada`, visível na central, e de volta a `pendente` quando o profissional reconectar.

## Limites

- Cópia do evento na agenda pessoal do paciente ou em outro calendário fica fora do alcance do sistema. O Google mantém eventos
  excluídos na lixeira por um período próprio.
- Com a conta desconectada, a exclusão depende de ação do profissional.
- Fora do escopo: eventos em `RETENTION_HELD`, cancelamento das consultas futuras (fatia 5) e envio durável (fatia 4).
- A ativação segue bloqueada por ATV-1..9.

## Perspectivas de UX (simulações sequenciais pelo agente principal, não independentes)

- **Nutricionista:** o horário some da agenda. Se a exclusão falhar, precisa de um aviso com a data e o que fazer, sem nome.
- **Paciente:** não recebe e-mail de cancelamento depois de pedir a eliminação.

## Decisões do proprietário (2026-12-23)

1. Em `RETENTION_HELD`, manter os eventos passados e apagar só os **futuros**, quando as consultas forem canceladas (fatia 5).
2. Com o Google desconectado, a eliminação conclui e a pendência fica visível.
