# FOOD06 CV-04 fatia 4: envio garantido dos avisos e do Google na agenda

- Situação em 2027-01-01: 4a na `main` (#788); **4b implementada, com a migration `1720000001100`**; 4c por fazer. As cinco perguntas
  do fim foram respondidas pelo proprietário em 2026-12-28.
- Risco da implementação: **R4** (PHI, eliminação da ficha, provedor externo, migration).
- Depende de: #778, #779 e #780, nessa ordem. Base: `food06-cv-04-entregas-assincronas.md` e
  `food06-cv-04-fatia3-google-plano.md`.
- As referências ao código foram lidas na ponta da #780 (`8c400a41`), que ainda não está na `main`. Conferir de novo ao começar.

## Problema

Hoje a consulta é gravada primeiro. Só depois do commit o servidor chama o Google e, em seguida, grava os avisos de e-mail e
WhatsApp (`ServicoAgenda.criarConsulta`, `executarRemarcacao`, `executarCancelamento`).

1. **Trabalho perdido.** Se o servidor cair ou for reiniciado nesse intervalo, a consulta existe, mas nada registra que
   falta criar o evento ou avisar o paciente. O painel mostra "Pendente" e alguém precisa perceber e clicar em reprocessar.
2. **Falha do Google sem nova tentativa.** Uma falha de alguns segundos vira "Falha" até alguém reprocessar à mão.
3. **Janela residual da opção C** (`food06-cv-02a-escopo-paciente-ciclo-vida.md`, aceita até esta fatia). A eliminação não tem
   como cancelar um envio que ainda não foi gravado em lugar nenhum.
4. **Remoção compensatória de melhor esforço.** Se a ficha é eliminada com a criação do evento em andamento,
   `compensarEventoGoogleCriado` tenta apagar uma vez e ignora a falha.
5. **Série lenta.** A série cria as ocorrências uma a uma, e cada uma espera o Google (até 15 segundos
   por chamada) antes da próxima.

O que já está protegido e **não** muda: a mensagem gravada tem outbox e worker com novas tentativas; o worker relê a ficha antes
do provedor; a eliminação cancela mensagens pendentes; e a fila da fatia 3 apaga do Google os eventos da ficha eliminada.

## Comportamento proposto

1. Se a consulta foi gravada, o pedido de sincronizar com o Google e os avisos também foram. Se a gravação falhar, nada fica.
2. Ao criar, remarcar ou cancelar **uma** consulta, o servidor continua tentando o Google na hora, como hoje. Se não der certo, a
   resposta informa que será tentado de novo, e a fila assume.
3. Em série, a resposta não espera o Google: a fila envia cada ocorrência.
4. **Vale o último estado.** Uma consulta tem no máximo um pedido pendente no Google. Remarcar três vezes antes do envio gera um
   evento, com o último horário.
5. Ficha `DELETION_PENDING`: criação e atualização não saem e o pedido espera. Cancelamento continua saindo, sem avisar
   convidados (regra atual). Se a eliminação for cancelada, a fila retoma.
6. Ficha `DELETED`: na mesma transação, o pedido pendente sai da fila e a fila de remoção da fatia 3 assume.
7. O botão de reprocessar continua e passa a significar "tentar agora".
8. Criação e atualização param no horário de início da consulta (decisão 2). Cancelamento não tem esse limite.
9. Nada do passado entra na fila: nem consulta antiga pendente (decisão 3), nem consulta marcada sem conexão com o Google
   (decisão 4).

## Desenho

### Avisos: sem fila nova

`mensagens_notificacao` e `outbox_eventos` já são duráveis. Falta gravá-las **na transação da consulta**.

- `dispararAvisoAgenda` passa a aceitar a transação de quem chama. Hoje abre a própria. A trava da ficha é a que a consulta já tem.
- Canal, modelo e contato são lidos antes ou dentro da transação, sem chamada externa. Canal, modelo ou contato ausente continua
  resultando em "ignorado" e **nunca** desfaz a consulta.
- A gravação dos avisos roda em um `savepoint`. Erro inesperado desfaz só o aviso e deixa `falhou` na consulta, reprocessável.
- Publicar na fila continua depois do commit. Se falhar, a rodada da outbox (30 segundos) publica.
- Chave de idempotência, versão do aviso e dedupe atuais ficam como estão. O aviso não depende do resultado do Google: o texto usa o
  horário e o link gravados na consulta.

### Google: tabela própria

`outbox_eventos` não tem próxima tentativa nem unicidade por consulta, e guarda conteúdo em `payload`. Pelos mesmos motivos da
fatia 3, a recomendação é uma tabela própria, `agenda_envios_google`, com:

| Coluna | Uso |
| --- | --- |
| `tenant_id`, `consulta_id` | chave única: um pedido por consulta. FK composta com `on delete restrict` |
| `pedido` | número que aumenta a cada mudança da consulta |
| `estado` | `pendente` ou `bloqueado` |
| `tentativas`, `proxima_tentativa_em`, `reserva`, `ultimo_erro` | iguais às da `agenda_remocoes_google`; `ultimo_erro` só aceita código |
| `conexao_vista` | sha256 da credencial cifrada lida na última tentativa: uma credencial diferente reabre o pedido bloqueado |
| `sem_evento_em`, `sem_evento_visto` | no cancelamento, agendas já conferidas sem o evento (hashes de `google_destinos`) e o número de observação em que isso valia |
| `criado_em`, `atualizado_em` | relógio do banco |

Sem nome, contato, horário ou título: o conteúdo é lido da consulta na hora do envio. RLS forçada e papel de runtime sem
privilégio novo. Não reutilizar `agenda_remocoes_google`: lá a existência da linha significa "ficha eliminada, apagar", e misturar os
dois sentidos poderia apagar o evento de uma ficha ativa.

### Envio

1. **Gravar o pedido.** Na transação da consulta, com as travas ficha → consulta → pedido, `insert ... on conflict` soma 1 ao
   `pedido`, zera tentativas e volta a `pendente`. Sem conexão com o Google, não há pedido.
2. **Reservar.** Uma transação curta grava a reserva com id próprio.
3. **Decidir sob trava.** Reler ficha e consulta. A ação sai do estado atual: consulta aberta sem vínculo cria, com vínculo
   atualiza, cancelada apaga; cancelada que nunca teve envio não chama o Google.
4. **Numerar só agora.** `alocarSeqEscritaGoogle` passa a rodar no passo 3, e **não** na transação da consulta. Um número alocado e
   nunca enviado apaga a marca `google_escritas_respondidas`, e a fatia 3 leria isso como "envio sem resposta": espera de 24 horas e
   limpeza de 12 meses travada sem motivo.
5. **Chamar o Google fora de transação**, com as proteções atuais: destino registrado antes da criação, id determinístico, conferência
   depois do OAuth e `If-Match`.
6. **Registrar.** O resultado passa pela precedência atual. A linha só sai se a `reserva` e o `pedido` ainda forem os lidos. Se a consulta
   mudou durante o envio, a linha fica e é enviada de novo, já com o estado novo.
7. **Falhar.** Esperas de 1 minuto, 5 minutos, 30 minutos, 2 horas, 6 horas e 24 horas. Depois da última, `bloqueado`. Conexão desligada
   ou revogada bloqueia sem gastar tentativas e volta a `pendente` na reconexão.

A tentativa imediata usa os mesmos passos 2 a 6, então ela e a rotina não disputam a mesma consulta: quem reservou envia.

### Eliminação, adoção e compensação

- A transação que grava `DELETED` apaga o pedido e, para a consulta que pode ter evento, cria a tarefa de remoção da fatia 3.
- Envio em andamento nesse instante: o destino já foi registrado sob a trava, então a tarefa de remoção existe. Ela espera 10 minutos e
  apaga, ou espera 24 horas quando não houve resposta (regras da #779).
- Por isso `compensarEventoGoogleCriado` **deixa de existir**. A decisão "Coordenação na cv 4" (2026-12-11) fica atendida por um dono só
  em cada estado: ficha ativa, a fila de envio e a adoção, sob a mesma trava; ficha `DELETED`, só a fila de remoção.
- A adoção pela importação continua igual. Se ela gravar o vínculo antes, o envio encontra o evento e atualiza em vez de criar outro.
- Quando a transição para `DELETION_PENDING` existir, ela precisa travar a ficha com `FOR UPDATE` (contrato já registrado na CV-04).

### Outros caminhos que chamam o Google ou reenviam avisos

- **Central operacional** (`reprocessarGoogleCalendar`): deixa de chamar o Google por conta própria e aciona a mesma fila.
- **`reprocessarMensagemFalha`**: passa a reler a ficha sob trava e recusa a que não aceita escrita. Hoje quem barra é o worker.
- **Agenda pública e API de integração**: usam `criarConsulta` e herdam a garantia. `desfazerConsultaCriada` cancela o pedido se
  nada saiu.
- **Cancelamento vindo do próprio Google**: não gera pedido, como hoje.
- **Follow-ups, lembretes e reagendamento após falta** são da fatia 2. Fora daqui.
- **Limpeza de 12 meses**: consulta com pedido na fila não é apagada.

## Efeito para quem usa

Simulação sequencial do agente principal, **não independente**. A etapa A formal do `docs/agents/ux/PROCEDIMENTO.md` roda no início da 4b.

- **Nutricionista.** Hoje "Pendente" não diz se alguém precisa agir. Textos propostos: "Enviando ao Google", "Nova tentativa às
  14:30" e "Precisa de atenção: reconecte o Google". O alerta de integração só aparece no terceiro caso.
- **Paciente.** Pode receber o convite do Google alguns minutos ou horas depois, se o Google estiver fora do ar. A decisão 2 limita
  isso. E-mail e WhatsApp do OctaClin não esperam o Google.

## Migration (1100)

- Aditiva: cria a tabela, o índice da fila e a RLS. `@aplicacao fora-de-banda`, aplicada **antes** do deploy, porque a consulta passa a
  gravar nela.
- Não preenche nada do passado (decisão 3).
- `down` recusa se houver pedido na fila, como na 1097.
- Linha nova em `food06-cv-03-matriz-retencao.md`, exigida pelo gate de retenção.

## Voltar para a versão anterior

- A versão anterior ignora a tabela e volta ao comportamento de hoje. Pedidos na fila param; o painel os mostra como pendentes e o
  botão de reprocessar funciona.
- Ao subir de novo, o pedido é antigo mas o conteúdo não: ele lê o estado atual. Se a versão anterior já sincronizou, o
  evento lido no Google está igual, e a linha sai sem escrever nele: o convidado não recebe outro aviso.
- Aviso já gravado segue o caminho da outbox, igual nas duas versões.

## Testes previstos (falhando antes)

- Consulta que já começou: criação e atualização saem da fila sem chamar o Google; cancelamento ainda sai.
- Conectar o Google não envia consultas marcadas antes; reconectar retoma só o que já estava na fila.
- Queda simulada logo depois do commit: a rotina envia o evento e os avisos, uma vez cada.
- Falha ao gravar o pedido desfaz a consulta. Falha ao gravar o aviso não desfaz.
- Três remarcações antes do envio geram um evento, com o último horário.
- Remarcação e cancelamento **durante** o envio: a linha fica e o Google termina com o estado final.
- Criada e cancelada antes do envio: nenhuma chamada ao Google, e `google_escritas_respondidas` continua verdadeira.
- Tentativa imediata e rotina ao mesmo tempo, e duas rotinas ao mesmo tempo: uma chamada só.
- Eliminação contra envio, nas duas ordens, em PostgreSQL real: pendente sai da fila; em andamento vira tarefa de remoção.
- `DELETION_PENDING`: criação e atualização esperam, cancelamento sai sem avisar, e a volta para ativa retoma.
- Adoção contra envio, nas duas ordens: um evento só.
- Conexão revogada bloqueia; reconexão libera. Depois da última espera, bloqueia.
- Volta de versão: pedido antigo já sincronizado sai sem outra escrita no Google.
- Série de 12 ocorrências com o Google fora do ar: resposta sem esperar o Google e 12 pedidos na fila (4c).
- Isolamento entre clínicas com a role de runtime. Tabela, log e erro sem dado do paciente.

## Como ficou na 4b

Código: `envios-google.ts`, `processador-envios-google.ts` (a cada minuto, até 20 envios por clínica) e a migration 1100. Testes:
`envios-google.integracao.spec.ts`.

- **Reserva de 15 minutos.** Quem reservou e caiu devolve o pedido depois disso. Uma mudança durante o envio não toma a reserva: soma 1 ao
  `pedido`, e quem está enviando repete ao terminar, até três vezes na requisição; o resto fica para a rotina. Dois envios da mesma
  consulta nunca andam juntos.
- **Última conferência antes de cada POST, PATCH e DELETE**, sob as travas ficha → consulta → pedido: o conteúdo ainda vale, a consulta não
  começou (o cancelamento sai mesmo depois) e a reserva ainda é de quem envia. Ela recomeça os 15 minutos. A chamada desiste em 15
  segundos, então outro envio só pode começar com a anterior encerrada e passada a janela de 10 minutos de um POST sem resposta.
  O horário é conferido depois da última espera por trava e de novo depois do commit (R4-798-09). Se o envio desiste depois do commit, a
  agenda que só ele preparou sai da lista, desde que ninguém mais a tenha preparado nem visto o evento nela (R4-798-14).
- **Trocar ou desligar a conta do Google durante o envio (R4-798-12/17).** Criar e atualizar só saem se a conexão em uso ainda é a lida no
  começo, mesmo que a anterior ainda funcione no Google; senão, a tentativa seguinte decide pela de agora. Apagar sai pela conta lida, porque só
  remove. Se a troca acontece depois de o evento criado sair, ele fica vinculado e registrado na conta usada, a consulta passa a mostrar que o
  evento pode estar em outra conta, e a tentativa seguinte confere: se é a mesma conta reconectada, volta a mostrar sincronizado; se é outra, o
  pedido bloqueia com `conexao_trocada`. Se a consulta começa antes dessa conferência, o pedido sai e a dúvida continua na consulta (R4-798-18).
  Remarcar com outra conta conectada bloqueia do mesmo modo, na hora.
- **Nenhum cancelamento apaga direto pelo vínculo (R4-798-20).** Ele pode dizer só `primary`, que muda com a conta. A agenda real é identificada
  antes; fora da lista das que receberam envio e ainda faltam, nada é lido nem apagado nela. Dentro, o evento é lido, e só sai a versão que tem
  o marcador da consulta. Sem lista completa não há com que comparar: vale o vínculo, com a mesma leitura e o mesmo marcador.
- **Lista completa sem nada a conferir não é lista desconhecida (R4-798-24).** Quando cada agenda já tem prova, porque saiu da lista (por exemplo
  na sincronização) ou porque o próprio pedido a conferiu, o cancelamento termina sob as travas, sem chamar o Google e com qualquer conta
  conectada, ou nenhuma. O pedido que estava bloqueado volta à fila para isso.
- **Uma credencial, duas agendas possíveis (R4-798-16/21).** O vínculo guarda uma agenda só. No cancelamento, se a do vínculo já está resolvida,
  fora do alcance da credencial ou falha, a tentativa segue para a agenda configurada, pela mesma regra. O evento visto ativo na que falhou é
  registrado antes, e ela continua na lista. Resolvida uma agenda, a repetição procura outra ao alcance da mesma conta, e só depois bloqueia. A
  fila de remoção da ficha eliminada usa a mesma função.
- **Falta de permissão não é falha passageira (R4-798-21).** Um 403 com motivo `forbidden`, `requiredAccessLevel` ou `forbiddenForNonOrganizer`
  pede outra conta (`conexao_trocada`), também na atualização. Limite de uso, 403 sem motivo legível e o resto continuam sendo repetidos, e
  valem mais que a falta de permissão quando as duas agendas falham. A mesma regra vale quando a conta é recusada até para dizer qual é a agenda
  configurada, nas duas filas e na atualização (R4-798-25). Agenda configurada que não existe (404) continua sendo repetida.
- **O que o Google não confirmou até o início da consulta fica registrado (R4-798-22/26).** O sucesso guarda, em `google_resumo.conteudo`, a marca
  (sha256 com a consulta) do conteúdo enviado. Depois do início nada é enviado: se o conteúdo de agora é outro, o "sincronizado" vira
  "desatualizado", também quando a consulta foi remarcada para um horário que já passou. Se é o mesmo, era só um reenvio, e o sucesso fica.
  Sucesso gravado por uma versão sem a marca: o primeiro pedido guarda a do conteúdo anterior à mudança. Se ela falta na hora de dispensar, quem
  confirmou foi uma versão anterior, depois do último pedido. Sem evento, a consulta mostra "pendente" só se houve um pedido antes do início
  (`resumo_visto` preenchido). Vínculo e agendas não mudam, e uma falha já mostrada fica. A marca não sai pela API nem na exportação da ficha.
- **A dispensa nunca passa na frente de uma escrita em curso (R4-798-27).** O diagnóstico é gravado no número do resumo atual, mesmo que seja zero:
  a primeira confirmação da Central que chegar depois o substitui. Número novo, só se nenhuma escrita existe.
- **A dúvida de um envio antigo não cobre um resultado mais novo (R4-798-23).** Ela é gravada no número da própria escrita, e só se o resultado
  mostrado ainda é dela. A agenda antiga continua na lista.
- **Ordem das travas:** ficha, consulta e pedido, também quando a ficha foi eliminada por uma versão que conserva o pedido (R4-798-15).
- **O número da escrita só existe a partir dessa conferência.** Envio abortado antes dela não deixa escrita sem resposta. Abortado depois de o
  Google recusar a versão (412), o número é dado por respondido, e o resumo passa a dizer que o evento está desatualizado: o sucesso gravado
  era do conteúdo anterior (R4-798-07).
- **Nenhum pedido de criação ou atualização sai só por comparação de números.** O envio lê o evento. Sem chamar o Google, só sai o cancelamento
  já confirmado, com a lista de agendas completa e vazia.
- **Evento que já está como o PATCH o deixaria não é escrito de novo:** uma atualização aceita cuja resposta se perdeu termina sem outro aviso.
  Vale também para a Central. Os fusos de início e fim também são comparados; ausentes na resposta, o PATCH sai (R4-798-10).
- **Pedido renovado durante o envio** é dado por atendido se o que o Google confirmou é o estado de agora. Senão, repete.
- **Cancelamento só termina com todas as agendas possíveis resolvidas.** A agenda da conexão de hoje é identificada antes. Se ela não está
  na lista, nada é conferido nela, e o pedido bloqueia com `conexao_trocada`. "Não achei" vale só para a agenda conferida e fica guardado no
  pedido, para somar com as outras (R4-798-08). Deixa de valer se depois o evento for visto ativo ou se uma criação mais antiga terminar sem
  resposta. A lista da consulta não muda: a eliminação da ficha confere de novo, com a espera dela. Lista
  que não conta a história inteira: tenta, e termina em `conta_desconhecida`, para conferência por uma pessoa.
- **Um caminho só para criar, remarcar, cancelar e reprocessar** pela agenda. `compensarEventoGoogleCriado` deixou de existir na agenda.
- **Pedido bloqueado volta sozinho** com uma credencial diferente da que falhou, própria ou compartilhada. Também sai, sem chamar o Google,
  quando a consulta começa ou é cancelada sem nunca ter ido ao Google.
- **Título do evento:** a criação usava `Consulta OctaClin - <nome>` e a atualização `Consulta - <nome>`. Agora é sempre o segundo, que já
  era o que ficava depois de remarcar.
- **Remarcar uma consulta marcada antes de conectar o Google** passa a criar o evento: é um pedido novo, com o horário certo.

Limites conhecidos:

- **Criação sem resposta seguida de troca de conta:** a tentativa seguinte cria na conta nova. Se a primeira tinha chegado, fica um evento em
  cada conta até a consulta ser cancelada; o cancelamento confere as duas. Enquanto isso, só a cópia vinculada recebe remarcações, e o paciente
  pode receber dois convites e lembretes com horários diferentes. Não recriar deixaria sem evento quem saiu da conta antiga. **Aceito pelo
  proprietário em 2027-01-01.**
- **Evento sem o marcador da consulta** (os do código de 20 a 25/07/2026) não é apagado pela fila: o pedido termina em `falha_google_calendar`, e a
  exclusão é à mão. Apagar sem o marcador poderia remover o evento de outra pessoa.
- **A tela não diz que o horário ficou diferente no Google depois de a consulta começar:** mostra a falha, e o ajuste do evento é à mão.
- **Consulta com a lista de agendas incompleta** (vínculo ou consulta anterior à migration 1098, escrita de uma versão que não a preenche, ou
  agenda que o Google não identificou), cancelada, termina em `conta_desconhecida` mesmo com a exclusão confirmada.
- **Reprocessar uma consulta já cancelada e resolvida** abre um pedido novo e confere as agendas da lista de novo.
- **Processo congelado entre a última conferência e a chamada** por mais de 15 minutos ainda poderia enviar depois de perder a reserva. Nenhuma
  conferência no nosso lado fecha isso; no PATCH, o `If-Match` recusa se o evento já mudou.
- **Os motivos `conexao_trocada` e `conta_desconhecida` ainda não têm texto na tela**, até a 4c.
- **Mudança com o Google desconectado não entra na fila** (decisão 4). Se a consulta já tinha evento, ele fica com o estado antigo até
  alguém reprocessar depois de reconectar, como antes. Se ela já tinha pedido na fila, o pedido vale pelo estado novo.
- **A Central ainda chama o Google por conta própria**, com a precedência atual e o DELETE direto pelo vínculo, como já é na `main`, até a 4c. O pedido que ela tornou desnecessário lê
  o evento e sai da fila sem escrever no Google.
- **A série ainda espera o Google** em cada ocorrência, até a 4c.
- **Os textos do painel não mudam:** um pedido com nova tentativa marcada ainda aparece como "Falha", até a 4c.

## Fatiamento

| Fatia | Conteúdo | Migration | Revisão |
| --- | --- | --- | --- |
| **4a** | Avisos na transação da consulta e `reprocessarMensagemFalha` relendo a ficha | não | Codex (R4) |
| **4b** | Tabela, gravação do pedido, rotina de envio, tentativa imediata, eliminação e fim da compensação | 1100 | Codex (R4) |
| **4c** | Central operacional pela fila, série sem espera e textos do painel | não | Codex (R4) |

A 4a não depende da tabela nova e já fecha a perda de avisos. A 4b não pode ser dividida: gravar pedidos sem quem os envie, ou enviar sem
a eliminação cancelar, deixaria a `main` pior do que hoje.

## O que continua sem garantia

- Entre a última releitura da ficha e a resposta do provedor existe um intervalo de segundos. Fechá-lo exigiria prender a ficha durante
  uma chamada de internet, o que foi recusado por risco de travamento. O evento é apagado depois pela fatia 3; convite, e-mail ou WhatsApp já
  entregue não volta.
- "Uma vez" vale para o OctaClin. Se o Google criar o evento e a resposta se perder, a nova tentativa encontra o mesmo id e não cria
  outro. Os provedores de e-mail e WhatsApp continuam com a regra atual da outbox.
- A fila não cobre evento criado direto no Google pelo profissional.

## Decisões do proprietário (2026-12-28)

Aceitas as cinco recomendações: "Aceito as cinco sugestões do plano".

| # | Pergunta | Decisão |
| --- | --- | --- |
| 1 | Ao marcar uma consulta, a tela deve continuar esperando o Google responder? | **Sim, para uma consulta**: o profissional vê o resultado na hora. Em série, não esperar |
| 2 | Se o Google ficar fora do ar e a consulta já tiver começado, ainda criar o evento? | **Não.** Parar no horário de início. Apagar evento de consulta cancelada continua valendo depois |
| 3 | Consultas antigas que estão "Pendente" ou "Falha" devem ser enviadas sozinhas quando isso entrar? | **Não.** O convite chegaria do nada a pacientes. Continuam com o botão |
| 4 | Se o Google estiver desconectado quando a consulta for marcada, enviar tudo ao conectar? | **Não**, pelo mesmo motivo. Só retomar o que já estava na fila quando a conexão caiu |
| 5 | Depois de quanto tempo de falha avisar o profissional? | **Quando a fila desistir (cerca de um dia e meio)** ou na hora, se for preciso reconectar o Google |
