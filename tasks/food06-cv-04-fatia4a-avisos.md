# CV-04 fatia 4a: avisos da consulta sem perda

Plano: `food06-cv-04-fatia4-envio-duravel-plano.md`, seção "Avisos: sem fila nova". Risco R4 (PHI/PII, eliminação da
ficha, avisos ao paciente). Sem migration, sem rota, sem tela e sem configuração nova. Data da evidência local: 2026-12-29.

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
6. Consulta que já começou não recebe aviso de agendamento: nem ao gerar, nem quando a mensagem já está na fila.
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
- Se um reenvio manual já gravou o aviso atual do canal, ele é reconhecido e não se repete.

A versão anterior desta fatia gravava a mensagem com a consulta e retinha a entrega. O parecer mostrou que a retenção podia
vencer e que a mensagem podia sair velha (R4-788-01). Agora não há o que reter.

## Não se aplica

- **Remarcação:** o OctaClin não envia aviso próprio ao remarcar. Criar um seria mudança de produto.
- **Desmarcação pelo paciente e cancelamento vindo do Google:** não avisam o paciente, como antes.
- **Revisão de experiência:** nenhuma tela ou texto muda. A etapa A do procedimento roda no início da 4b, como no plano.

## Limites conhecidos

- O resumo da consulta só muda em uma conferência. O worker que envia ou suprime a mensagem não o atualiza, então ele pode
  mostrar `pendente` depois disso, como já acontecia.
- Ao reprocessar pela Central, o texto do erro anterior continua na linha da mensagem (`erro = undefined` não limpa a
  coluna). É anterior a esta fatia.
- Remarcar depois que o aviso nasceu e antes de o worker enviar (segundos) suprime o aviso, e o OctaClin não manda outro. É anterior
  a esta fatia; mudar isso é criar aviso de remarcação. O botão de reenviar continua disponível.
- A eliminação que termina entre a última leitura e o envio da resposta HTTP não tem como ser vista.
- Se o servidor cair, o aviso sai cerca de 5 minutos depois, e não na rodada seguinte.
- Perder o evento do Google em uma queda continua possível: é a fatia 4b.

## Voltar para a versão anterior

Os avisos já gravados seguem pela outbox nas duas versões. A anterior não conhece `agenda.avisos.conferir`: um pedido aberto no
momento da volta fica parado, sem aviso ao paciente, e pode contar no alerta de outbox atrasado. A versão nova o atende quando
voltar, se a consulta ainda não tiver começado.

## Testes

`avisos-na-transacao.integracao.spec.ts` (PostgreSQL real, papel sem `BYPASSRLS`, uma única conexão no pool: qualquer
leitura fora da transação trava o teste), `servico-agenda.spec.ts` e `limpeza-agenda.integracao.spec.ts`.
