# CV-04 fatia 4a: avisos gravados junto com a consulta

Plano: `food06-cv-04-fatia4-envio-duravel-plano.md`, seção "Avisos: sem fila nova". Risco R4 (PHI/PII, eliminação da
ficha, avisos ao paciente). Sem migration, sem rota, sem tela e sem configuração nova. Data da evidência local: 2026-12-29.

## Problema

A consulta era gravada primeiro. Os avisos de e-mail e WhatsApp só entravam no banco depois da resposta do Google, que
pode levar até 15 segundos. Se o servidor caísse nesse intervalo, a consulta existia e nada registrava que faltava avisar o paciente.

Separado disso, o reprocessamento da Central (`reprocessarMensagemFalha`) devolvia à fila a mensagem de uma ficha em
eliminação, e travava a mensagem antes da ficha, na ordem contrária à da eliminação. Os dois juntos davam deadlock.

## Regra

1. Se a consulta (ou o cancelamento pela clínica) foi gravada, a mensagem e a outbox de cada canal também foram. Se a
   gravação falhar, não sobra aviso.
2. Falha ao gravar um aviso não desfaz a consulta nem o outro canal. Cada canal roda em um savepoint; o resumo fica
   `falhou`, com texto fixo, sem o erro do banco. A conferência da mesma requisição tenta de novo.
3. Canal, modelo ou contato ausente continua `ignorado`.
4. Nada externo é chamado na transação. A publicação na fila vem no fim, depois do Google; se falhar, a rodada da
   outbox publica.
5. O aviso de agendamento **só sai depois da conferência** que segue o Google, com o horário que valer então. A entrega nasce
   retida e, junto dela, fica gravado um pedido de conferência. Se a requisição não terminar, a rodada relê a consulta,
   gera o aviso atual e encerra o pedido.
6. Ficha eliminada durante a criação responde o 404 uniforme, sem nome, contato ou outro dado montado antes, e o evento que a
   própria criação fez no Google é removido.
7. A Central só devolve à fila mensagem de ficha que aceita escrita: `DELETION_PENDING` responde 409; `DELETED`, ausente
   ou de outra clínica, 404. Mensagem sem ficha segue como antes. Se a associação manual do WhatsApp trocar a ficha no meio,
   ela relê em outra transação (até 3 vezes; depois, 409).

## O que mudou

| Ponto | Antes | Agora |
| --- | --- | --- |
| `criarRegistroInterno` | gravava só a consulta | grava também os avisos e o resumo, na mesma transação |
| `executarCancelamento` (origem profissional) | aviso depois do Google | aviso na transação do cancelamento, se a ficha aceita efeitos |
| depois do Google | criava os avisos | só confere: troca o aviso de um horário que mudou no meio e tenta de novo o que falhou ao gravar |
| falha na conferência | derrubava a criação ou marcava o canal em falha | não muda o resumo; o worker confere cada mensagem antes de enviar |
| consulta cancelada durante a criação | resumo `ignorado/consulta_encerrada` | resumo `pendente`; o worker suprime a mensagem |
| `dispararAvisoAgenda` e leituras de canal, modelo e âncora | abriam a própria transação | aceitam a de quem chama |
| entrega do aviso de agendamento | pela outbox, depois do Google | retida até a conferência; retomada em 5 a 6 minutos se o servidor cair |
| criação com a ficha eliminada no meio | sucesso, com o retrato anterior | 404 |
| `reprocessarMensagemFalha` | mensagem travada, ficha não lida | ficha `FOR SHARE`, depois mensagem |

Chave de idempotência, versão do aviso e dedupe não mudaram: a conferência encontra a mesma mensagem que a transação gravou.

## Retenção e retomada (R4-788-01)

- Na transação da consulta, o evento `notificacao.enviar` de cada aviso nasce `processando`, com `reivindicado_em` de agora: é
  uma reivindicação da requisição. A rodada de entrega já respeita esse prazo (5 minutos) e já retoma o que passou dele, nas
  duas versões do código.
- Junto entra um evento `agenda.avisos.conferir`, só com o id da consulta. A requisição o encerra depois de conferir, se nenhum
  aviso ficou com conteúdo velho. Senão, ele fica `pendente` para a rodada seguinte.
- `ProcessadorConferenciaAvisos` roda a cada minuto. Pega os pedidos pendentes e os retidos há mais de 5 minutos. Consulta encerrada,
  passada ou de ficha que não aceita efeitos encerra o pedido sem criar nada. Após 5 tentativas, vai para a central de falhas,
  onde pode ser reaberto.
- A ordem entre as duas rodadas não importa: se a entrega vier antes, o worker suprime o aviso velho e a conferência o troca.
- O cancelamento não é retido: a consulta cancelada não muda mais de horário.

## Não se aplica

- **Remarcação:** o OctaClin não envia aviso próprio ao remarcar. Criar um seria mudança de produto.
- **Desmarcação pelo paciente e cancelamento vindo do Google:** não avisam o paciente, como antes.
- **Revisão de experiência:** nenhuma tela ou texto muda. A etapa A do procedimento roda no início da 4b, como no plano.

## Limites conhecidos

- O resumo da consulta só muda em uma conferência. O worker que envia ou suprime a mensagem não o atualiza, então ele pode
  mostrar `pendente` depois disso, como já acontecia.
- Ao reprocessar pela Central, o texto do erro anterior continua na linha da mensagem (`erro = undefined` não limpa a
  coluna). É anterior a esta fatia.
- A gravação dos avisos alonga um pouco a transação da consulta (leituras e duas inserções no mesmo banco).
- Remarcar depois que a conferência liberou o aviso e antes de o worker enviar (segundos) suprime o aviso, e o OctaClin não manda
  outro. É anterior a esta fatia; mudar isso é criar aviso de remarcação.
- Se o servidor cair, o aviso sai cerca de 5 minutos depois, e não na rodada seguinte.
- Perder o evento do Google em uma queda continua possível: é a fatia 4b.

## Voltar para a versão anterior

Os avisos já gravados seguem pela outbox nas duas versões. A anterior não conhece `agenda.avisos.conferir`: um pedido aberto no
momento da volta fica parado, sem efeito, e pode contar no alerta de outbox atrasado. A versão nova o conclui quando voltar.

## Testes

`avisos-na-transacao.integracao.spec.ts` (PostgreSQL real, papel sem `BYPASSRLS`, uma única conexão no pool: qualquer
leitura fora da transação trava o teste), `servico-agenda.spec.ts` e `limpeza-agenda.integracao.spec.ts`.
