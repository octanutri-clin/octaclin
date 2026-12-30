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
4. **3d:** não é mais necessária. A rotina da 3b põe na fila as consultas de fichas `DELETED` antes da 1097, em qualquer situação (R4-779-07).

## O que a 3a entregou

- Tabela `agenda_remocoes_google` (migration **1097**): clínica, consulta, estado (`pendente` ou `bloqueada`),
  tentativas, próxima tentativa, reserva (quem está com a tarefa) e código do erro. O erro só aceita `[a-z_]`, para nunca guardar texto do provedor.
- **Diferença do plano:** profissional, calendário e evento não são copiados. A consulta não sai enquanto a tarefa existir (o
  banco recusa), então uma cópia só poderia ficar velha.
- "Pode ter evento" é a mesma regra que impede a limpeza da agenda de apagar a consulta (`SQL_SEM_EVENTO_NO_GOOGLE`). Toda consulta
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
| Nenhum envio autorizado e sem vínculo (a eliminação chegou antes da decisão) | Encerra sem chamar o Google (R4-779-09) |
| Só falta conferir a agenda de hoje | Procura pelo evento vinculado ou, sem vínculo, pelo id fixo da consulta. Só apaga com o marcador dela, sem avisar. Apagado, já cancelado, 410 ou ausente na lista completa: feito |
| Envio feito para outra agenda | Não procura nem apaga na de hoje: `conexao_trocada` |
| Faltam a de hoje e outras | Confere e apaga na de hoje, tira só ela da lista e bloqueia: `conexao_trocada`. Conectada a outra conta, a rotina confere a que falta. Quando não falta nenhuma, encerra, mesmo que cada uma tenha sido conferida em uma rodada |
| Não se sabe para onde foi (consulta anterior à 1098, agenda não identificada no envio ou na adoção, ou escrita ou vínculo de versão que não registra) | Apaga o que achar na de hoje e bloqueia: `conta_desconhecida` |
| Profissional sem conexão | `sem_conexao`, sem chamar o Google. Com a agenda compartilhada antiga (`GOOGLE_CALENDAR_REFRESH_TOKEN`), valem as linhas acima |
| Google desconectado | `google_desconectado`. Volta sozinha quando o profissional reconecta, inclusive se foi durante a rodada (R4-779-05). Não usa a agenda compartilhada |
| Falha (rede, 403, lista ilegível, marcador de outra consulta, acesso revogado, evento mudou depois da conferência) | Novas tentativas em 1, 4, 16 e 24 h (quatro vezes); a oitava falha bloqueia |

- **Migration 1098, `agenda_consultas.google_destinos`.** Sob a mesma trava que autoriza a criação do evento, e antes do envio,
  a consulta guarda qual agenda vai recebê-lo. O valor é um hash da consulta com o id da agenda: serve para comparar envios da
  mesma consulta, não identifica a conta nem liga consultas entre si. Se o Google não informar o id da agenda, o evento é criado
  e a lista ganha o item `desconhecida`, que não sai mais (R4-779-01 e 04).
- **A agenda sai da lista quando o próprio Google confirma ali a exclusão** (R4-779-01): DELETE aceito, 410, evento lido como
  cancelado, ou o aviso de exclusão que a sincronização recebeu daquela agenda. A agenda é identificada de novo, com a mesma
  credencial; se não der, continua na lista. Vazia quer dizer "o evento não está em nenhuma agenda", e é a
  única prova que libera a consulta. O resumo `sincronizado` e a situação `cancelada` não provam nada sozinhos: o primeiro pode
  ser o da criação, e a segunda pode ter vindo de outra agenda.
- **"Não achei" só tira a agenda da lista na rotina da ficha eliminada** (R4-779-01). Ali a prova é a listagem completa daquela
  agenda desde a criação da consulta, com os excluídos, sem nenhum evento dela. Vale porque a ficha está em `DELETED`, nenhum envio
  novo é autorizado, e a rotina já esperou 10 minutos ou, com envio sem resposta, 24 horas. Em qualquer outro lugar (cancelamento,
  central, sincronização) "não achei" não tira nada. A retirada e o encerramento acontecem juntos, com a consulta e a tarefa
  travadas e a reserva conferida.
- **Evento visto ativo recoloca a agenda na lista (R4-779-11).** Vale para a resposta da criação, para o evento que a sincronização
  recebe com o id fixo da consulta (adotado ou não, em qualquer situação da consulta e da ficha, com o marcador do OctaClin apagado
  ou trocado) e para toda leitura que mostrou o evento ativo, mesmo que a operação tenha falhado depois: DELETE recusado ou sem
  resposta, evento sem versão, marcador que não confere, remarcação confirmada ou recusada. Sem identificar a agenda, entra
  `desconhecida`, mesmo que já haja outra. A sincronização lê o id da agenda uma vez por rodada.
- **A sincronização grava o visto ativo página a página, antes de pedir a seguinte (R4-779-11).** Se uma página falhar, o que as
  anteriores mostraram já está na consulta. Os avisos de exclusão, a adoção, os bloqueios e o avanço do token esperam a lista
  inteira. Se o banco falhar ao gravar uma observação, o token não avança e a lista é pedida de novo.
- **Resposta que não identifica o evento não apaga o que já foi visto (R4-779-11).** No PATCH condicional, só outra resposta com o
  id do evento muda a observação: uma releitura incompleta, de outro evento ou com erro deixa valer a anterior. Nas listas, um
  item quebrado não esconde o evento ativo que está na mesma página.
- **Na sincronização, observar é tolerante e agir é estrito (R4-779-11 e R4-779-13).** Para registrar que o evento está lá, basta o
  id: um marcador de outro tipo conta como ausente. Para cancelar, adotar, mexer em bloqueios ou avançar o token, todas as páginas
  precisam seguir o contrato documentado pelo Google: itens em lista, cada um com id, situação conhecida e, se não estiver
  excluído, início e fim legíveis: os dois com hora, ou os dois de dia inteiro, e o fim não antes do início. O fuso da hora vem no
  próprio horário ou no campo `timeZone` (R4-779-15). Cada página traz exatamente um token: o da
  página seguinte ou, só na última, o de sincronização (R4-779-14). Se uma página não seguir isso, nada da lista é aplicado e ela
  é pedida de novo com o mesmo token.
- **O que foi visto é gravado mesmo quando o resultado é descartado (R4-779-11).** Se a ficha parou de aceitar escrita durante a
  chamada, ou se outra tentativa já pegou a tarefa da rotina, a consulta guarda só que o evento foi visto. Isso só acrescenta prova
  de que ele existe; nunca libera a consulta.
- **A observação mais nova vence (R4-779-11). Migration 1098, `agenda_consultas.google_visto_ativo`.** Cada vez que o Google mostra o
  evento ativo, a consulta guarda um número novo da sequência `google_observacoes_seq`, mesmo que a agenda já esteja na lista. Quem
  pergunta ao Google (a rotina, um envio, um cancelamento ou a sincronização) guarda o número que conhecia **antes** da chamada. A
  confirmação de exclusão só tira a agenda se, com a consulta travada, ninguém viu o evento ativo depois disso. Se alguém viu, não se
  sabe qual resposta é a mais nova: a agenda fica, e a rotina confere de novo em uma hora, mesmo que fosse a última tentativa. É um
  contador, não um relógio. A sequência não guarda dado, e o uso dela é liberado a qualquer role do banco, para não depender do nome
  da role da aplicação.
- **Tarefa bloqueada com a prova completa volta sozinha (R4-779-12).** Se a sincronização vê a exclusão na última agenda depois do
  bloqueio, a rodada seguinte reabre a tarefa e a encerra sem chamar o Google, com a consulta e a tarefa travadas e só com a ficha em
  `DELETED`.
- **Migration 1098, `agenda_consultas.google_vinculo_registrado`.** Verdadeiro quando o vínculo atual foi gravado por uma versão que
  põe a agenda dele na lista. Uma versão anterior adota o evento sem mexer na lista nem no número da escrita; a coluna fica nula
  e a lista não prova nada, vazia ou não, qualquer que seja o resumo (R4-779-11).
- **Migration 1098, `agenda_consultas.google_destinos_seq`.** Número da última escrita feita por uma versão que registra
  destinos. A lista só vale quando ele é igual a `google_escrita_seq`: uma versão anterior soma a escrita e não mexe nele, e a
  diferença aparece sozinha (R4-779-07).
- **Migration 1098, `agenda_remocoes_google.conexao_vista`.** O sha256 da credencial cifrada que a tentativa leu, ou nula se não
  havia nenhuma. Sem conexão própria, é o sha256 da configuração da agenda compartilhada (cliente, credencial e agenda): configurar
  ou trocar qualquer uma reabre as tarefas desses profissionais. Configuração incompleta conta como nenhuma. Cada reconexão grava uma cifra nova, então é ela a geração da conexão, em qualquer versão do código e sem relógio:
  credencial ativa diferente reabre a tarefa bloqueada (R4-779-05).
- **Migration 1098, `agenda_remocoes_google.bloqueio`.** Um identificador novo a cada bloqueio, nulo fora dele. A fatia 3c usa para
  a conferência à mão valer só para o bloqueio que a pessoa leu.
- **A migration 1098 só acrescenta colunas que aceitam nulo e a sequência.** Nenhuma linha é reescrita: uma leitura que já estava aberta (exportação
  da ficha, relatório) continua vendo as consultas (R4-779-10).
- **A fila se recompõe sozinha (R4-779-07).** A cada rodada, toda consulta de ficha `DELETED` que ainda pode ter evento e não tem
  tarefa ganha uma, em qualquer situação, inclusive concluída, com a limpeza da agenda ligada ou não. Vale para fichas eliminadas por
  uma versão anterior e para as de antes da 1097. A rodada passa por todas as fichas da clínica, em lotes de 200, e a que falha não
  impede as seguintes. O log conta quantas entraram (`recompostas`) e quantas fichas falharam (`com erro`).
- O DELETE leva a versão do evento em que o marcador foi conferido (`If-Match`). Se o evento mudou, o Google recusa e a próxima
  tentativa confere tudo de novo. Sem a versão, não apaga (R4-779-08).
- A mesma prova (`SQL_SEM_EVENTO_NO_GOOGLE`) vale para a limpeza da agenda, para a eliminação e para a recomposição da fila.
- Só começa 10 minutos depois da eliminação: uma criação em voo ainda pode chegar ao Google. O tempo conta desde a ficha já
  travada, não desde o início da transação. Se algum envio, mesmo que não o último, ficou sem resposta, "não achei" só vale 24 horas depois; até lá a tarefa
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

- **Consulta anterior à 1098 não tem mais exceção (R4-779-01).** A cancelada com vínculo e exclusão confirmada antes da 1098 também
  espera: a limpeza de 12 meses a mantém, e na eliminação da ficha ela ganha tarefa. O banco não separa, para essas linhas, a
  confirmação da criação da confirmação do cancelamento, nem diz em qual agenda foi.
- Se o servidor cair entre a resposta do Google e a gravação, o que aquela resposta mostrou se perde. Se foi uma restauração, a
  sincronização ainda a entrega.
- Remarcar faz uma leitura a mais no Google, para saber em qual agenda o evento está. Se só ela falhar, entra `desconhecida`, e na
  eliminação a consulta pede uma conferência à mão.
- Se o Google confirmar a exclusão e a agenda não puder ser identificada logo depois, a consulta fica como se o evento ainda pudesse
  existir. Cancelar de novo pela tela não é necessário: na eliminação, a rotina confere e encerra.
- Evento excluído pelo OctaClin e restaurado à mão na lixeira do Google volta para a lista quando a sincronização desta versão o
  vê. Se ela não o vê (conta desconectada ou trocada, ou restauração enquanto uma versão anterior sincronizava), o OctaClin não o
  acompanha.
- Evento restaurado no Google depois que a tarefa já encerrou: se a consulta ainda existe e a sincronização vê o evento, ela volta
  para a fila. Se a limpeza já apagou a consulta, não há mais o que ligar ao evento.
- A criação do evento avisa o paciente (`sendUpdates=all`). Uma criação enviada segundos antes da eliminação ainda pode gerar o
  convite; a rotina apaga o evento, não o e-mail.

### Troca de versão e volta (R4-779-07)

O risco é uma versão que não registra destinos escrever no Google. O banco mostra isso sozinho (`google_destinos_seq` diferente de
`google_escrita_seq`, ou nulo, ou vínculo com `google_vinculo_registrado` nulo): a versão nova trata o destino como desconhecido, não encerra a tarefa e não apaga a consulta. Não há
`UPDATE` de ajuste a rodar. O que resta é a versão anterior apagar a consulta, porque a limpeza dela não olha os destinos. Por isso:

**Na ida**

1. Aplicar 1097 e 1098, nessa ordem, antes do deploy.
2. `OCTACLIN_LIMPEZA_AGENDA_HABILITADA` desligada (é o padrão) até o último processo da versão anterior terminar.

**Na volta para uma versão anterior à 1098**

1. Desligar `OCTACLIN_LIMPEZA_AGENDA_HABILITADA` **antes** de publicar a versão anterior e manter assim. Desligada, nenhuma versão
   apaga a consulta: nem a limpeza diária, nem a eliminação da ficha.
2. Manter as migrations 1097 e 1098. O `down` da 1098 recusa se já houver destino registrado: apagá-los perderia onde os eventos
   estão.
3. A fila para: a versão anterior não tem a rotina. As tarefas ficam guardadas.

**Ao publicar de novo a versão nova**

1. Esperar o último processo da versão anterior terminar.
2. Esperar uma rodada da rotina (de hora em hora) terminar sem `com erro` no log. Ela grava a tarefa de cada consulta que ainda
   pode ter evento nas fichas eliminadas durante a volta. Com erro, esperar a próxima.
3. Conferir, por clínica (`select set_config('app.tenant_id', '<clínica>', true)` dentro de uma transação), quantas consultas
   ficaram sem tarefa. Só siga com zero:
   `select count(*) from agenda_consultas c join pacientes p on p.tenant_id = c.tenant_id and p.id = c.paciente_id where
   p.status_ciclo_vida = 'DELETED' and not coalesce(c.google_destinos = '{}' and c.google_destinos_seq = c.google_escrita_seq and
   (c.google_event_id is null or c.google_vinculo_registrado), false) and not exists
   (select 1 from agenda_remocoes_google t where t.tenant_id = c.tenant_id and t.consulta_id = c.id)`.
4. Religar a limpeza, se ela estava ligada antes.

## O que a 3c entregou

Em Operações > LGPD, a parte "Eventos do Google de fichas eliminadas":

- Mostra só as tarefas bloqueadas, 50 por página, e quantas ainda estão na fila. A página seguinte começa depois do último item
  visto, e não de uma contagem: encerrar um item não faz outro ser pulado. Total e itens saem da mesma visão do banco. Se o resto da
  lista já saiu, volta ao começo; "nenhum evento" só aparece com o total em zero. Atualizar recomeça a lista, porque um bloqueio novo
  pode estar antes da página aberta; depois de encerrar um item, a página continua a mesma (R4-780-04).
- A posição da página vai cifrada na URL, presa à clínica e à pessoa: registros de acesso não ficam com profissional, horário nem
  tarefa (R4-780-07).
- Cada linha tem a data da consulta no fuso dela, com o nome do fuso (R4-780-05), a agenda do profissional e o que fazer. Nada do paciente, da consulta ou do evento.
- Em todo motivo, a condição para confirmar é a mesma: procurar em todas as agendas que o OctaClin possa ter usado, de qualquer
  época e de qualquer conta, porque uma nova tentativa pode ter ido para outra agenda depois da consulta. Só quem nunca usou o
  Google Agenda com o OctaClin pode confirmar sem procurar. O texto não afirma que o evento foi criado nem que a falha é do Google.
  Na dúvida, o item fica (R4-780-01 e 02).
- "Já conferi no Google" pergunta antes e leva o identificador do bloqueio que a pessoa leu (`bloqueio`, novo a cada bloqueio). Se a rotina tentou de novo nesse meio-tempo,
  a confirmação é recusada (409) e a lista mostra o motivo atual (R4-780-03). Confirmado, limpa o vínculo, tira a tarefa e grava quem confirmou, tudo na mesma
  transação. Usa a permissão `operacoes.outbox.reprocessar`.
- **Envio sem resposta (R4-780-06):** o evento ainda pode aparecer. Até 24 horas depois da tarefa, a mesma espera da rotina, a linha
  mostra a hora e não tem o botão, e o servidor recusa (409). O prazo vai até o minuto cheio seguinte, na tela e no servidor: a hora
  mostrada nunca vem antes do prazo real. Depois, a pergunta diz que só vale a busca feita após aquela hora.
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
