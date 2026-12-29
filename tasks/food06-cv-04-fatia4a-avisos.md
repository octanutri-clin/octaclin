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
5. A Central só devolve à fila mensagem de ficha que aceita escrita: `DELETION_PENDING` responde 409; `DELETED`, ausente
   ou de outra clínica, 404. Mensagem sem ficha segue como antes.

## O que mudou

| Ponto | Antes | Agora |
| --- | --- | --- |
| `criarRegistroInterno` | gravava só a consulta | grava também os avisos e o resumo, na mesma transação |
| `executarCancelamento` (origem profissional) | aviso depois do Google | aviso na transação do cancelamento, se a ficha aceita efeitos |
| depois do Google | criava os avisos | só confere: troca o aviso de um horário que mudou no meio e tenta de novo o que falhou ao gravar |
| falha na conferência | derrubava a criação ou marcava o canal em falha | não muda o resumo; o worker confere cada mensagem antes de enviar |
| consulta cancelada durante a criação | resumo `ignorado/consulta_encerrada` | resumo `pendente`; o worker suprime a mensagem |
| `dispararAvisoAgenda` e leituras de canal, modelo e âncora | abriam a própria transação | aceitam a de quem chama |
| `reprocessarMensagemFalha` | mensagem travada, ficha não lida | ficha `FOR SHARE`, depois mensagem |

Chave de idempotência, versão do aviso e dedupe não mudaram: a conferência encontra a mesma mensagem que a transação gravou.
O aviso pode sair enquanto o Google ainda responde; o texto não depende dele.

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
- Perder o evento do Google em uma queda continua possível: é a fatia 4b.

## Voltar para a versão anterior

Sem dado novo nem formato novo. Os avisos já gravados seguem pela outbox nas duas versões.

## Testes

`avisos-na-transacao.integracao.spec.ts` (PostgreSQL real, papel sem `BYPASSRLS`, uma única conexão no pool: qualquer
leitura fora da transação trava o teste), `servico-agenda.spec.ts` e `limpeza-agenda.integracao.spec.ts`.
