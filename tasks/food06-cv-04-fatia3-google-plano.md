# FOOD06 CV-04 fatia 3: apagar os eventos do Google da ficha eliminada

- Situação: fatias **3a** (migration 1097 e gravação das tarefas), **3b** (migration 1098 e rotina que apaga) e **3c** (tela dos bloqueados) em revisão. Risco **R4** (PHI, eliminação, provedor externo).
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
2. **3b:** rotina que apaga e novas tentativas.
3. **3c:** tarefa bloqueada visível na central operacional, sem dado do paciente, com a ação de encerrar à mão.
4. **3d (se necessário):** fichas `DELETED` antes da 1097 cuja agenda a rotina não alcança (só concluídas, ou chave desligada). Primeiro contar quantas existem com evento, sem dados.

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

## O que a 3b entregou

`ProcessadorRemocoesGoogle`, de hora em hora. Não depende de variável nova: só age sobre tarefa gravada por uma eliminação.

| Situação | O que faz |
| --- | --- |
| Envio feito só para a agenda de hoje | Procura pelo evento vinculado ou, sem vínculo, pelo id fixo da consulta. Só apaga com o marcador dela, sem avisar. Apagado, já cancelado, 410 ou ausente na lista completa: feito |
| Envio feito para outra agenda | Não procura nem apaga na de hoje: `conexao_trocada` |
| Envio feito para mais de uma agenda | Apaga na de hoje, se ela for uma delas, e bloqueia: `conexao_trocada` |
| Não se sabe para onde foi (consulta anterior à 1098, ou agenda não identificada no envio) | Apaga o que achar na de hoje e bloqueia: `conta_desconhecida` |
| Profissional sem conexão | `sem_conexao`, sem chamar o Google. Com a agenda compartilhada antiga (`GOOGLE_CALENDAR_REFRESH_TOKEN`), valem as linhas acima |
| Google desconectado | `google_desconectado`. Volta sozinha quando o profissional reconecta |
| Falha (rede, 403, lista ilegível, marcador de outra consulta, acesso revogado) | Novas tentativas em 1, 4, 16 e 24 h (quatro vezes); a oitava falha bloqueia |

- **Migration 1098 (`agenda_consultas.google_destinos`).** Sob a mesma trava que autoriza a criação do evento, e antes do envio,
  a consulta guarda qual agenda vai recebê-lo. O valor é um hash da consulta com o id da agenda: serve para comparar envios da
  mesma consulta, não identifica a conta nem liga consultas entre si. Nulo quer dizer "não se sabe"; vazio, "nada enviado"
  (R4-779-01 e 04). Se o Google não informar o id da agenda, o evento é criado e o destino fica desconhecido.
- A mesma prova vale para a limpeza da agenda e para decidir se a eliminação grava a tarefa: "não achei" só libera a consulta que
  nunca teve envio, e a resposta de uma agenda não fala pelas outras.
- Só começa 10 minutos depois da eliminação: uma criação em voo ainda pode chegar ao Google. O tempo conta desde a ficha já
  travada, não desde o início da transação. Se um envio nunca teve resposta, "não achei" só vale 24 horas depois; até lá a tarefa
  tenta de novo (R4-779-06).
- Reserva, espera e novas tentativas usam o relógio do banco, lido em cada passo. A reserva vale 30 minutos a partir dela, e não do
  início da rodada (R4-779-05).
- Confirmada a exclusão, o vínculo, o link e as cópias antigas saem da consulta junto com a tarefa. A consulta fica com o resumo
  "excluído no Google", que já a libera para a limpeza da agenda.
- **Sem prova, a tarefa não sai da fila (R4-779-01).** A falta de credencial hoje não prova que ela nunca foi usada. O custo: em
  clínica que nunca usou o Google, cada consulta anterior à 1098 de uma ficha eliminada pede uma conferência à mão.
- A agenda identificada e a do DELETE vêm da mesma leitura da conexão (R4-779-02).
- Cada reserva tem um identificador próprio. Só quem ainda está com ela grava e conta o resultado (R4-779-03).

**Limites conhecidos:**

- Consulta anterior à 1098, com vínculo, cancelada aqui e com a exclusão confirmada pelo Google: conta como sem evento, como na
  R4-756-01, e não ganha tarefa. Se antes desse evento houve um envio sem resposta para outra conta, o banco não tem como saber.
- A criação do evento avisa o paciente (`sendUpdates=all`). Uma criação enviada segundos antes da eliminação ainda pode gerar o
  convite; a rotina apaga o evento, não o e-mail.
- Durante a troca de versão no deploy, a versão anterior ainda pode criar um evento sem gravar o destino. Se a consulta já tinha
  destino gravado pela nova, só a troca de conta nesse mesmo intervalo deixaria um evento sem registro.
- **Voltar o código para antes da 1098:** a versão anterior envia sem gravar o destino. Antes de publicar de novo a versão nova,
  com a role owner e `row_security = off`, `update agenda_consultas set google_destinos = null where atualizado_em >= '<início da
  volta>' or google_escrita_seq <> google_resumo_seq`.

## O que a 3c entregou

Em Operações > LGPD, a parte "Eventos do Google de fichas eliminadas":

- Mostra só as tarefas bloqueadas (até 50 por vez, com o total) e quantas ainda estão na fila.
- Cada linha tem a data da consulta, a agenda do profissional e o que fazer. Nada do paciente, da consulta ou do evento.
- "Já conferi no Google" pergunta antes. Confirmado, limpa o vínculo, tira a tarefa e grava quem confirmou, tudo na mesma
  transação. Usa a permissão `operacoes.outbox.reprocessar`.
- Recusa tarefa de outra clínica (404), tarefa que voltou para a fila e ficha que não está em `DELETED` (409).

**Limites:** a data é a da consulta no OctaClin; se ela foi remarcada e o Google não acompanhou, o evento está em outro horário. O
aviso ao próprio profissional ficou no backlog de UX.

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
