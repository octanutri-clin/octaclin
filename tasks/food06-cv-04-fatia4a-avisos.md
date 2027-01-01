# CV-04 fatia 4a: avisos da consulta sem perda

Plano: `food06-cv-04-fatia4-envio-duravel-plano.md`, seção "Avisos: sem fila nova". Risco R4 (PHI/PII, eliminação da
ficha, avisos ao paciente). Sem migration, sem rota e sem configuração nova; na tela, só o reenvio da consulta passada e o aviso parado. Data da
evidência local: 2026-12-30.

## Problema

A consulta era gravada primeiro. Os avisos de e-mail e WhatsApp só entravam no banco depois da resposta do Google, que
pode levar até 15 segundos. Se o servidor caísse nesse intervalo, a consulta existia e nada registrava que faltava avisar o paciente.

Separado disso, o reprocessamento da Central (`reprocessarMensagemFalha`) devolvia à fila a mensagem de uma ficha em
eliminação, e travava a mensagem antes da ficha, na ordem contrária à da eliminação. Os dois juntos davam deadlock.

## Regra

1. Se a consulta foi gravada, o **pedido** de avisá-la também foi. A mensagem só nasce depois do Google, com o que a consulta
   disser naquele momento. O cancelamento pela clínica grava a mensagem e a outbox na própria transação, porque a consulta
   cancelada não muda mais.
2. Falha ao gravar um aviso não desfaz a consulta nem o outro canal. Cada canal roda em um savepoint; o resumo fica
   `falhou`, com texto fixo, sem o erro do banco. O pedido continua aberto só com o canal que faltou.
3. Canal, modelo ou contato ausente continua `ignorado`.
4. Nada externo é chamado na transação. A publicação na fila vem no fim; se falhar, a rodada da outbox publica.
5. Antes de o aviso de agendamento nascer não existe mensagem nem entrega, então nada pode sair cedo ou com horário velho. Se a
   requisição não terminar, a rodada atende o pedido.
6. Consulta que já começou não recebe aviso de agendamento: nem ao gerar, nem quando a mensagem já está na fila. Remarcada para o
   futuro, o reenvio pela tela volta a valer (R4-788-07).
7. Criar, reprocessar e cancelar respondem com o que está no banco no fim. Ficha eliminada ou consulta apagada no meio dá o 404
   uniforme, sem nome, contato ou outro dado montado antes. O evento que a própria criação fez no Google é removido.
8. A Central só devolve à fila mensagem de ficha que aceita escrita: `DELETION_PENDING` responde 409; `DELETED`, ausente
   ou de outra clínica, 404. Mensagem sem ficha segue como antes. Se a associação manual do WhatsApp trocar a ficha no meio,
   ela relê em outra transação (até 3 vezes; depois, 409).

## O que mudou

| Ponto | Antes | Agora |
| --- | --- | --- |
| `criarRegistroInterno` | gravava só a consulta | grava também o pedido `agenda.avisos.conferir`, na mesma transação |
| `executarCancelamento` (origem profissional) | aviso depois do Google | aviso na transação do cancelamento, se a ficha aceita efeitos |
| depois do Google, na criação | criava os avisos, sem nada que os retomasse | atende o pedido: mensagem, outbox, resumo e fim do pedido em uma transação |
| falha ao atender o pedido | derrubava a criação ou marcava o canal em falha | a criação responde; o pedido volta para a rodada |
| consulta criada com horário já passado | recebia aviso de agendamento | resumo `ignorado/consulta_passada` |
| worker, aviso de agendamento | enviava depois do início da consulta | suprime com `consulta_passada` |
| reenvio pela tela com `consulta_passada` no resumo | sem efeito | confere o horário atual; a agenda oferece o botão se a consulta é futura |
| `dispararAvisoAgenda` e leituras de canal, modelo e âncora | abriam a própria transação | aceitam a de quem chama |
| ficha eliminada no meio da criação, do cancelamento ou do reprocessamento | sucesso, com o retrato anterior | 404 |
| `reprocessarMensagemFalha` | mensagem travada, ficha não lida | ficha `FOR SHARE`, depois mensagem |

Chave de idempotência, versão do aviso e dedupe não mudaram.

## O pedido de avisos

- Evento da outbox `agenda.avisos.conferir`, com o id da consulta e os canais que faltam. Sem nome, contato, horário ou texto.
- Nasce `processando`, com `reivindicado_em` de agora: pertence à requisição que criou a consulta.
- Quem o atende (`emitirAvisosPedidos`, na requisição ou na rodada) trava ficha, consulta e pedido, nesta ordem, na mesma
  transação em que grava mensagem, outbox e resumo e encerra o pedido. O pedido só é atendido se ainda estiver `processando` com o
  mesmo `reivindicado_em`: quem perdeu a vez não grava nada.
- Canal cuja mensagem não pôde ser gravada continua no pedido. Canal já resolvido sai dele e não é refeito, nem se a consulta mudar
  depois.
- `ProcessadorConferenciaAvisos` roda a cada minuto e pega os pedidos `pendente` e os reivindicados há mais de 5 minutos. Após 5
  tentativas o pedido fica `falhou`, com texto fixo, e pode ser reaberto na central de falhas.
- Consulta encerrada, passada ou de ficha que não aceita efeitos encerra o pedido sem mensagem.
- Um reenvio manual pode ter gravado avisos com o pedido aberto. Cada aviso encontrado é conferido antes de valer (R4-788-06):
  precisa ter o conteúdo da consulta e o modelo de agora. O que não serve é deixado para o worker suprimir, e a busca segue para o
  substituto dele, até achar um que valha ou criar um. Depois de 20 avisos sem resposta, o canal continua no pedido.
- "Serve" acompanha o que o worker recusa: além do conteúdo e da revisão do modelo, o modelo de WhatsApp precisa continuar aprovado
  (R4-788-10), e a consulta não pode ter começado nem sido encerrada (R4-788-15: o canal fica `ignorado`, `consulta_encerrada`).
- Se um reenvio gravar um aviso entre a busca e a gravação da rodada, o índice único acusa o conflito; a rodada procura a chave de
  novo e confere esse aviso como qualquer outro (R4-788-09). `dispararAvisoAgenda`, dentro de uma transação, só devolve mensagem nova.
- O aviso atual que já saiu, ou pode ter saído, vale enquanto for o último que o paciente recebeu no canal. Tentativa sem resposta
  do provedor aparece como falha e espera novo pedido da clínica (R4-788-08).
- O resumo recebe a situação da mensagem lida na transação. Depois do commit, só vai direto para a fila a mensagem que nasceu ali; a
  que já existia tem a própria outbox.
- Falha sem mensagem não apaga do resumo o último aviso conhecido: é dele que o reenvio pela tela continua.

A versão anterior desta fatia gravava a mensagem com a consulta e retinha a entrega. O parecer mostrou que a retenção podia
vencer e que a mensagem podia sair velha (R4-788-01). Agora não há o que reter.

## Aviso que a fila perdeu (R4-788-11)

A outbox encerra quando a fila aceita o job. Se o Redis perder o job antes de o worker pegar a mensagem, ninguém mais a entregaria.
`ProcessadorOutboxComunicacoes.recuperarAvisosParados` roda a cada 5 minutos e retoma, pelo mesmo id, o aviso da agenda que:

- segue `pendente`, sem tentativa externa, com a entrega publicada há mais de 10 minutos e nenhuma outra aberta;
- tem até 7 dias e, se for de agendamento, é de uma consulta que ainda não começou. O de cancelamento vale também depois do horário
  dela (R4-788-13).

Vale com ou sem pedido aberto e não autoriza reenvio: o worker confere ficha, conteúdo, modelo e repetição como sempre. Entrega em
`falhou` fica de fora, porque já aparece na central. Na primeira execução depois do deploy, avisos parados que cumprem essas condições
também saem.

- **Um caminho de envio só (R4-788-12).** Com fila configurada, a recuperação só devolve o job; se a fila não responder, a próxima
  rodada tenta. Sem fila configurada, a entrega é direta e só reivindica, no próprio `UPDATE`, mensagem `pendente` sem tentativa externa.
  A autorização de um reenvio que já foi usada não vale para a recuperação.
- **Lote que gira (R4-788-14).** Cada rodada examina até 20 avisos por clínica e continua do último examinado, então avisos que ainda têm
  job não ocupam sempre as mesmas vagas. A posição fica na memória de cada instância; reiniciar apenas recomeça a volta.

## Falha do provedor: um pedido, uma tentativa (R4-788-16)

O provedor pode aceitar a mensagem e a resposta se perder. Repetir sozinho avisaria o paciente duas vezes.

- Para aviso da agenda, nenhuma repetição automática (nova tentativa do mesmo job, outbox direta ou recuperação) reenvia o que
  pode ter saído. A mensagem fica `falhou`, e só um pedido da clínica, na agenda ou na Central, tenta de novo.
- O pedido da clínica vale para uma tentativa: a autorização é consumida, e gravada, antes de chamar o provedor.
- `FalhaSemEnvio` marca o que prova que nada saiu: configuração ausente, falha ao obter o token do Gmail e recusa 4xx do Gmail
  ou da Meta (menos 408). Só nesses casos, e nas falhas antes do provedor, as novas tentativas do job continuam.
- Erro de SMTP é tratado como resposta perdida, porque a biblioteca não separa os dois casos com segurança.
- As outras mensagens (lembretes, acompanhamento, plano) seguem como antes.

**Consequência:** queda do provedor (5xx ou tempo esgotado) antes resolvia sozinha em até três tentativas. Agora o aviso da agenda
aparece como não confirmado e espera a clínica.

### O banco cai no meio do envio (R4-788-19)

Se a marca da tentativa só entrasse no banco junto com o resultado, uma queda depois da chamada apagaria as duas, e a nova tentativa do
job avisaria o paciente outra vez. O envio do aviso da agenda usa duas transações:

1. **Reserva.** Confere tudo e grava a mensagem como `processando`, com a hora da tentativa e a autorização consumida.
2. **Envio.** Trava a linha, confirma que a reserva ainda é a sua, confere tudo de novo (ficha, consulta, modelo, contato) e chama o
   provedor. O resultado entra nesta transação.

Se a segunda transação cair, o que se sabe vai para a linha em outra, só se ela ainda estiver com aquela reserva:

| O que se sabe | A mensagem fica |
| --- | --- |
| o provedor nem foi chamado, ou recusou | como antes da reserva; o job tenta de novo |
| o provedor aceitou | `enviado` |
| o provedor foi chamado e não respondeu | `falhou`, como não confirmado, com aviso na central |

Se nem isso puder ser gravado, ou se o servidor parar no meio, a linha continua `processando`, que nenhuma repetição automática pega.
A rodada de 5 minutos a encerra como não confirmada quando a reserva passa de 10 minutos e ninguém está com a linha travada. Isso vale
também para a queda entre a reserva e a chamada: o aviso não saiu, mas não há como provar, então a clínica decide.

## Situação do aviso na agenda (R4-788-17)

O resumo gravado na consulta só muda em uma conferência. Nas respostas da agenda, o canal que ele mostra em aberto (`pendente` ou
`falhou`) passa a acompanhar a mensagem (`situacao-avisos.ts`). É só leitura, em uma consulta ao banco por resposta.

| Mensagem | A agenda mostra |
| --- | --- |
| enviada | enviado |
| falhou | falha; se o provedor foi chamado, diz que pode ter chegado, mesmo que o resumo guarde uma falha anterior, como a da fila (R4-788-20) |
| em envio | pendente; depois de 10 minutos sem resultado, diz que pode ter chegado |
| suprimida porque a consulta, o contato ou o modelo mudou | falha, com reenvio |
| suprimida, ou parada, com o horário já passado | não enviado: a consulta já tinha começado |
| pendente há mais de 10 minutos, sem entrega criada nem publicada nesse tempo | `envio_parado`, com reenvio |

- `envio_parado` cobre a fila fora do ar: a clínica vê antes do horário da consulta que precisa avisar por outro meio.
- A rodada de recuperação também encerra como `consulta_passada` o aviso de agendamento que ficou parado até a consulta começar.
  Não envia nada e não depende da fila. O de cancelamento não entra.

## WhatsApp associado a outra ficha (R4-788-18)

A associação manual de um contato passa as mensagens dele para a ficha escolhida, e o worker recusa um aviso cuja ficha não é a da
consulta. O aviso não enviado que mudou de ficha deixa de valer para o pedido aberto e para o reenvio:

- se o contato guardado na consulta ainda é o da ficha dela (famílias dividem número), nasce um substituto, em nome da ficha da consulta;
- se não é, ou se a ficha não tem contato, nada sai sozinho. O canal fica em falha e pede para conferir o contato;
- no reenvio pela tela, o contato atual da ficha passa a valer para a consulta. Fica em `payload.whatsappContatoConfirmado`, fora da
  versão do aviso: trocar o contato original faria o e-mail já enviado sair de novo;
- o aviso que já saiu continua valendo e não se repete.

### O contato muda durante o reenvio (R4-788-21)

- O contato é conferido na mesma transação que trava a ficha e grava o substituto. Se ele mudou desde a leitura, nada é gravado.
- O aviso criado assim guarda, no conteúdo cifrado, que o destino é o contato da ficha (`destinoDaFicha`). Os seguintes da mesma consulta
  também. Antes de chamar o provedor, o worker relê a ficha: contato trocado ou removido (`contato_alterado`) ou canal recusado pelo
  paciente (`preferencia_desativada`) encerra o aviso sem sair, e o próximo reenvio usa o contato novo.
- A associação de um contato espera quem estiver gravando mensagem na outra ficha e leva essa mensagem junto.
- O destino digitado no agendamento, que ninguém associou a outra ficha, continua valendo como foi informado, mesmo diferente do da ficha.
- O aviso já enviado não entra nessa conferência.

### A consulta sabe que o contato é o da ficha (R4-788-22)

- A origem fica na consulta, por canal, em `payload.emailContatoConfirmado` e `payload.whatsappContatoConfirmado`. É gravada ao criar a
  consulta, quando o campo ficou vazio ou foi preenchido com o mesmo contato da ficha, e também na emissão, no cancelamento e no reenvio,
  quando o contato guardado é o da ficha. Os campos originais não mudam, porque entram na versão do aviso.
- Antes de cada aviso novo, com a ficha travada, a consulta com essa origem acompanha o contato atual da ficha. O aviso nasce para ele, com
  `destinoDaFicha`, e o worker confere de novo. O que já saiu não se repete.
- Se a ficha ficou sem contato, nada sai: a agenda mostra falha e pede para conferir a ficha.
- O contato digitado à parte não acompanha a ficha. A consulta guarda isso por canal, em `payload.emailContatoDigitado` e
  `payload.whatsappContatoDigitado`: se a ficha vier a ter o mesmo contato por um tempo, a origem não muda (R4-788-23). A igualdade só decide
  em consulta sem nenhuma das duas marcas, anterior a elas. Continua valendo a troca pedida pela clínica no reenvio, quando o contato
  digitado foi associado a outra ficha (R4-788-18).
- As duas marcas não ficam juntas: confirmar o contato da ficha apaga a de digitado, na mesma gravação (R4-788-30).
- O aviso que nasceu antes de a consulta conhecer a origem não tem `destinoDaFicha`. O worker, o pedido aberto e o reenvio usam então a
  origem da consulta (R4-788-25): com o contato removido, não sai; com o contato trocado, um reenvio só já cria o substituto.
- O contrário também acontece: só o aviso tem a origem, e a consulta não tem marca nenhuma (R4-788-39). Antes de cada aviso novo, no
  pedido aberto, no reenvio e no cancelamento, a origem passa do aviso para a consulta, nos dois canais, e ela acompanha a ficha. Só vale o
  aviso da mesma consulta, da mesma ficha, do mesmo canal e gravado para o contato que a consulta guarda. Com a ficha sem contato, nada sai.
- Essa pergunta também é feita na gravação de qualquer aviso da consulta, com a ficha travada (R4-788-41). Assim nenhum caminho trata como
  digitado um contato que veio da ficha. Repetir o cancelamento, que ainda pode criar o primeiro aviso dele, também segue a ficha.

### O paciente recusa o canal (R4-788-28)

- O formulário da agenda preenche o contato da ficha mesmo com o canal recusado. A origem é decidida pelo contato gravado na ficha, sem
  olhar a preferência: igual ao dela, é da ficha, e acompanha as trocas.
- A preferência é outra pergunta, feita na gravação de cada aviso e de novo pelo worker. Com o canal recusado, nenhum aviso nasce nem sai.
  A agenda mostra "Não enviado: o paciente não aceita este canal". Não é uma falha e não aparece como pendência na Central.
- Se o paciente voltar a aceitar, o reenvio pela tela vai para o contato que a ficha tiver.
- Campo deixado vazio também é o contato da ficha, mesmo que na hora ela não tenha um ou o paciente recuse o canal (R4-788-31). A consulta
  fica sem contato naquele canal, e o convite do Google também. Antes de cada aviso novo, se a ficha já tem o contato e o paciente aceita,
  ele passa a ser o da consulta: vale para o pedido aberto, o reenvio e o cancelamento. A regra não precisa de marca, porque o contato
  digitado sempre fica guardado, e por isso vale para consulta anterior também. Enquanto falta só o aceite, a agenda diz que é a recusa.
- Vazio é não ter nada escrito (R4-788-35). O WhatsApp preenchido sem número nenhum, como `--`, é recusado ao agendar, também na série,
  com pedido de correção. Consulta antiga que guarda um valor assim não passa a usar o número da ficha, nem no reenvio: o canal fica em
  falha, a agenda explica, e o provedor não é chamado, mesmo com o aviso já na fila.
- Se o contato da ficha muda ou o paciente volta a aceitar o canal durante o próprio reenvio, a consulta e a ficha são relidas sob trava, e
  o canal é refeito uma vez com o contato novo (R4-788-38). Vale também para o aviso do cancelamento. Se o aceite chega depois de o
  reenvio já ter lido a recusa, o canal é refeito mesmo com o contato igual (R4-788-40). Continua sendo o mesmo aviso, e sai uma vez.
  O mesmo vale se o contato tinha saído da ficha e volta igual durante o reenvio (R4-788-42).
- Aviso que uma versão anterior deixou na fila, sem origem nele nem na consulta (R4-788-32): se o destino é o contato que a ficha tem, a
  recusa o alcança. Se é outro, sai como antes, porque pode ter sido digitado à parte.
- O contato digitado à parte continua valendo como a clínica informou, mesmo com o canal da ficha recusado, como antes desta fatia.

### Aviso reservado durante a conferência (R4-788-24)

- Entre a reserva e o desfecho, ninguém sabe se o aviso saiu. O canal continua no pedido, e a rodada seguinte o confere de novo.
- Se ele saiu, falhou no provedor ou ficou sem resposta, o pedido se encerra e nada se repete. Se o worker provou que nada saiu, como na
  troca de contato, nasce o substituto.
- Esperar não gasta tentativa do pedido. A espera acaba: a rodada das reservas vencidas encerra em 10 minutos a que ficou abandonada.
- O limite é de cinco falhas de gravação por canal, contando a da própria criação, e não do pedido (R4-788-27). O canal que esgotou as
  dele não encerra o pedido enquanto o outro espera ou ainda pode tentar; até lá, ele segue sendo tentado. O pedido fica em falha, na
  Central, só com os canais que faltaram e quando nenhum pode mais. Reaberto por lá, a contagem recomeça.
- Quando a rodada inteira falha, antes de decidir por canal, as reservas são lidas de novo no tratamento da falha (R4-788-33). O canal
  reservado espera sem gastar as tentativas dele, e os outros contam. A reserva deixa de segurar o pedido aos 15 minutos, mesmo que
  ninguém a tenha encerrado.
- Aviso do reenvio ainda na fila cujo contato saiu da ficha (R4-788-34): o worker vai cancelá-lo, então o canal continua no pedido como
  falha e chega à Central. Se o contato voltar antes, a mesma mensagem serve; depois de cancelada, nasce outra.
- A origem desse aviso é procurada na consulta e também na própria mensagem, que em uma versão anterior podia ser o único lugar dela
  (R4-788-36).
- Pedido em falha cuja mensagem saiu depois, porque o contato voltou a tempo: a cada rodada, o canal que já tem o aviso de agora entregue
  sai do pedido, e a Central deixa de pedir providência (R4-788-37). O canal que ainda precisa de tratamento continua lá. Aviso entregue
  com outro horário não conta.

### O lembrete de 24 horas (R4-788-26)

- Usa o contato da ficha e, quando ela não tem nenhum, o da consulta que não a segue. A mensagem guarda `destinoDaFicha` quando o
  contato veio de lá.
- Logo antes do provedor, o worker trava a consulta como no follow-up e relê a ficha. O lembrete não sai se a consulta mudou de horário, foi
  encerrada ou já começou, se a ficha não aceita envio, se o paciente recusou o canal ou prefere outro, ou se o contato da ficha mudou.
- O lembrete guarda o horário, a modalidade e a sala que informa. Se qualquer um deixou de ser o da consulta, ele não sai
  (`consulta_alterada`), mesmo com o mesmo início (R4-788-29). A etapa do calendário de follow-up tem a mesma conferência, menos a do fim, que
  ela não informa. A troca só do local não o segura: o texto não o cita.
- O lembrete retido não é refeito, nem para o contato novo nem para a sala nova, como já acontece no follow-up. A consulta remarcada já não
  recebia o lembrete de 24 horas antigo.

## Não se aplica

- **Remarcação:** o OctaClin não envia aviso próprio ao remarcar. Criar um seria mudança de produto.
- **Desmarcação pelo paciente e cancelamento vindo do Google:** não avisam o paciente, como antes.
- **Revisão de experiência da fatia 4:** a etapa A do procedimento roda no início da 4b, como no plano. O ajuste do reenvio da
  consulta passada tem registro próprio em `docs/agents/ux/reports/FOOD06-CV04-REENVIO-CONSULTA-PASSADA-2026-12-30/`.

## Limites conhecidos

- O resumo gravado na consulta continua mudando só em uma conferência; a resposta da agenda é que acompanha a mensagem. Quem lê
  direto no banco vê o gravado.
- `enviado` quer dizer que o aviso saiu, não que ele traz o horário atual: a remarcação não envia aviso.
- Consulta criada antes desta versão, cuja ficha já trocou de contato, não tem como mostrar de onde veio o contato guardado: ele vale
  como digitado à parte, como antes. Se ainda for o da ficha, o próximo aviso ou reenvio registra a origem.
- Lembrete que uma versão anterior deixou na fila para o contato guardado em consulta sem origem conhecida sai como antes, mesmo que a
  ficha tenha perdido esse contato: não há como saber se foi digitado.
- O canal recusado vale para os avisos do OctaClin. O convite do Google continua indo ao e-mail da consulta, como antes desta fatia.
- Depois que o paciente volta a aceitar o canal, a agenda não destaca sozinha os avisos que não saíram nem mostra, só por isso, o botão de
  tentar de novo. O pedido ainda aberto e o cancelamento já usam o aceite.
- Sem pedido aberto, o contato que sai da ficha com o aviso na fila aparece como falha só na agenda, e não na Central.
- O convite do Google só passa ao e-mail novo da ficha na próxima escrita do evento, depois de um aviso ou reenvio.
- Ao reprocessar pela Central, o texto do erro anterior continua na linha da mensagem (`erro = undefined` não limpa a
  coluna). É anterior a esta fatia.
- Remarcar a consulta, ou editar o modelo, depois que o aviso nasceu e antes de o worker enviar (segundos) suprime o aviso, e o
  OctaClin não manda outro sozinho. É anterior a esta fatia; mudar isso é criar aviso de remarcação. A agenda mostra que não foi enviado
  e oferece o reenvio.
- No reprocessamento, se a consulta for apagada entre a leitura da ficha e a da consulta, o 404 pode sair antes da remoção imediata
  do evento do Google. A remoção durável da eliminação (fatia 3a) cobre esse evento.
- O aviso que já teve tentativa externa, foi reaberto pela Central e perdeu o job na fila não é recuperado sozinho: a rodada não
  distingue esse caso de uma tentativa com resposta perdida.
- Enquanto a fila configurada não responder, os avisos parados esperam por ela. A agenda mostra que estão parados, mas o OctaClin não
  avisa a clínica por outro meio: é preciso olhar a agenda.
- A eliminação que termina entre a última leitura e o envio da resposta HTTP não tem como ser vista.
- Se o servidor cair, o aviso sai cerca de 5 minutos depois, e não na rodada seguinte.
- As outras mensagens (lembretes, acompanhamento, plano, avisos manuais) ainda chamam o provedor antes de gravar o resultado, como antes
  desta fatia. O acompanhamento e o retorno já têm reserva própria.
- Se o contato da ficha mudar durante a chamada ao provedor, o aviso sai para o contato lido imediatamente antes dela.
- Perder o evento do Google em uma queda continua possível: é a fatia 4b.

## Voltar para a versão anterior

Os avisos já gravados seguem pela outbox nas duas versões. A anterior não conhece `agenda.avisos.conferir`: um pedido aberto no
momento da volta fica parado, sem aviso ao paciente, e pode contar no alerta de outbox atrasado. A versão nova o atende quando
voltar, se a consulta ainda não tiver começado. Ela também não encerra uma reserva vencida: espere não haver aviso da agenda em
`processando` antes de voltar.

## Testes

`avisos-na-transacao.integracao.spec.ts` (PostgreSQL real, papel sem `BYPASSRLS`, uma única conexão no pool: qualquer
leitura fora da transação trava o teste), `servico-agenda.spec.ts`, `servico-lembretes-agenda.spec.ts`, `servico-comunicacoes.spec.ts`, `limpeza-agenda.integracao.spec.ts`,
`processador-notificacoes.spec.ts`, os testes dos adaptadores de e-mail e WhatsApp e, na tela, `console-regression.spec.mjs` (R4-788-07, R4-788-17 e R4-788-28).
