# CV-04 fatia 1: lacunas P2 de efeitos externos para ficha em eliminação

Risco: **R4** (PHI/PII saindo para destinos externos, workers e ciclo de vida). A migration 1092 mantém a
deduplicação dos webhooks quando o descarte remove a referência direta ao recurso.

O plano da CV-04 está em `tasks/food06-cv-04-entregas-assincronas.md`, na PR #715. Esta é a primeira fatia: as três
lacunas confirmadas por leitura de código.

## Decisões do proprietário (2026-12-17)

1. Evento de webhook de ficha eliminada é **registrado como descartado, sem dado da ficha** (recomendação aceita).
2. WhatsApp recebido que só casaria com ficha eliminada **fica sem paciente**, na caixa geral (recomendação aceita).

A regra de base é a da CV-02 (2026-12-10). Só aceitam efeito os estados da allowlist `fichaAceitaEscrita`: `ACTIVE`,
`ARCHIVED` e `RETENTION_HELD`. `DELETION_PENDING`, `DELETED` e ficha ausente falham fechado.

## O que muda

### 1. Webhooks de integração

Arquivos: `integracoes/aplicacao/escopo-webhook-profissional.ts`, `registrar-evento-webhook.ts`,
`processador-webhooks.ts` e `servico-gestao-integracoes.ts`.

- **Nova função `decidirEntregaWebhook`.** Devolve `permitida`, `negada` ou `ficha_indisponivel`. `podeEntregarWebhook`
  continua existindo e devolve `true` só para `permitida`.
- **Assinatura da clínica** (sem profissional). Antes, entregava qualquer evento sem olhar a ficha. Agora relê a ficha
  do `pacienteId` do evento. Evento sem paciente continua permitido.
- **Assinatura do profissional.** A autorização vem primeiro:
  - usuário, concessão, profissional e carteira; o que falhar aqui é `negada`, sem revelar o estado da ficha de outra
    carteira;
  - depois, o ciclo de vida da ficha.
- **Ao enfileirar.** Para `ficha_indisponivel`, a entrega é gravada com:
  - `status = 'falhou'`;
  - `ultimo_erro = 'Descartada: ...'`;
  - um payload só com o envelope (`versao`, `evento`, `ocorridoEm`, `descartada: true`), sem `dados`;
  - `recurso_id = null` e uma chave derivada de deduplicação, protegida e usada somente no índice interno.
- **No envio** (processador). A mesma decisão é relida. Se der `ficha_indisponivel`, a entrega é descartada como
  acima, o payload perde os `dados`, e nada sai por HTTP.
- **Histórico do profissional.** Mostra "Entrega descartada: a ficha do paciente está em eliminação ou foi eliminada."
- **Reprocessar entrega descartada** responde 409. Ela não tem mais dados para reenviar.
  Titularidade e concessão são verificadas primeiro. A releitura sob trava precede a transição da entrega normal.
- **Conclusão do worker.** A gravação parcial exige a mesma reivindicação que iniciou o envio. Uma conclusão atrasada
  não altera uma entrega já descartada ou reivindicada novamente.

### 2. Aviso de receita compartilhada

Arquivo: `planos-alimentares/aplicacao/processador-compartilhamento-receitas.ts`.

- Logo depois de validar o compartilhamento, e antes de ativá-lo, o worker relê a ficha.
- Se ela não aceita escrita, a entrega fica `suprimido` com `erro_codigo = 'ficha_indisponivel'`, em qualquer canal
  (portal, push, e-mail, WhatsApp). O compartilhamento agendado não é ativado.
- A ficha é travada em `FOR SHARE` antes da entrega e do compartilhamento (R4-718-01). É a mesma ordem de
  `compartilhar` e da transição de ciclo de vida: ficha antes de compartilhamento. O worker primeiro lê, sem lock, a
  entrega e o compartilhamento para saber qual ficha travar. Depois trava entrega e compartilhamento e confere que a
  ficha travada é a do compartilhamento travado. Se divergir, nada é escrito e a entrega fica pendente.
- Com a ficha travada até o commit, ela não entra em eliminação enquanto o worker espera o advisory lock, ativa o
  compartilhamento ou marca o aviso do portal como enviado.

### 3. WhatsApp recebido

Arquivo: `comunicacoes/aplicacao/servico-webhook-whatsapp.ts`.

- **Associação por contato.** Retém a primeira ficha apta cujo telefone ainda corresponde após a releitura sob trava.
  Se a primeira não corresponde ou não aceita mais escrita, tenta as demais candidatas.
- **Associação por envio anterior.** Exige data de envio comprovada por um canal ativo da mesma linha WhatsApp,
  até o segundo informado pela Meta. Sem ID da linha, só o canal principal é considerado. A releitura das fichas
  em ordem crescente de ID usa `FOR SHARE` e serializa com a eliminação.
  Depois da trava, a associação volta a conferir o vínculo e o destino do envio. Sem ficha apta, a mensagem e a
  notificação ao console ficam sem `pacienteId`.
- **Confirmação de consulta por resposta** ("Confirmo"). Exige uma consulta da mesma ficha apta do envio anterior.
  O envio é reconferido com a consulta travada antes de confirmar. O recebimento é gravado mesmo quando a prova
  não permite a confirmação.

## Testes

- **Unidade:** 25 casos novos.
  - escopo de webhook: 8;
  - processador de webhooks: 2;
  - registrar evento: 1;
  - gestão de integrações: 2 (+2 na v2);
  - worker de receitas: 8 (spec nova; +2 na v2);
  - WhatsApp recebido: 4.
- **Fixtures:** os antigos ganharam `statusCicloVida: 'ACTIVE'` e asserções de `status = 'pendente'`. Isso evita que
  um descarte passe por entrega.
- **Mutações:** 7 de 7 mortas.
  - sem ciclo de vida na assinatura da clínica;
  - sem ciclo de vida na do profissional;
  - sem limpar o payload;
  - sem a trava do reprocessamento;
  - sem a checagem no worker de receitas;
  - sem a releitura no WhatsApp;
  - confirmação com envio anterior não aceito.

## Revisão independente v1 (Codex, REPROVADA) e correções v2

- **R4-718-01 (P2).** O worker lia a ficha sem lock e podia ativar um compartilhamento agendado depois de a ficha entrar
  em eliminação durante a espera do advisory lock. Corrigido como descrito na seção 2. Testes: ordem dos locks (ficha
  antes de entrega e compartilhamento) e revalidação do paciente do compartilhamento. RED 2 falhas, depois GREEN.
  Mutações: 2 de 2 mortas (sem o lock da ficha; sem a revalidação).
- **R4-718-02 (P2).** A fixture da integração `1720000001080` criava `status_ciclo_vida` anulável. Agora é
  `not null default 'ACTIVE'`, igual ao schema real. PostgreSQL 16 local descartável: 1 falha antes, 19 de 19 depois.
- **R4-718-03 (P3).** O reprocessamento devolvia o conflito de descarte antes de provar titularidade e concessão.
  Agora valida o webhook, o titular e a concessão primeiro; fora do escopo a resposta é 404, sem revelar o estado da
  ficha. Testes: outro profissional e evento sem concessão. RED 2 falhas, depois GREEN.

## Revisão de experiência (fallback sequencial, não independente)

- **Nutricionista.** O histórico de integrações passa a dizer por que a entrega não saiu, em linguagem simples e sem
  dado da ficha. O botão de reprocessar responde 409 com o mesmo motivo. Sem fricção nova relevante.
- **P3, backlog:** esconder o botão de reprocessar para entregas descartadas. É mudança de interface web e fica fora
  desta PR.
- **Paciente.** O processamento verifica a ficha antes de liberar os efeitos externos. A janela residual do envio
  externo segue a decisão abaixo. A fatia usa as telas atuais.

## Migration 1092

Aplique fora de banda com a role owner antes do merge, conforme o [runbook](../RUNBOOK_PRODUCAO.md).
A migration substitui o índice parcial por um índice de expressão. A unicidade continua valendo por tenant,
assinatura, evento e recurso. O mesmo índice aceita registros legados e novos, sem backfill. A chave derivada
permanece protegida por tenant e fica fora do payload e do histórico de gestão.

O rollback de schema verifica todas as linhas sob trava. Se já houver descarte com chave nova, o rollback é recusado
e a deduplicação e o descarte permanecem preservados. Nesse caso, o schema fica aplicado. Reverter o código para uma
versão anterior retoma o comportamento anterior para descartes futuros.

## Limites declarados

- **Janela residual (CV-02a, opção C).** Entre a última releitura e a chamada externa (HTTP do webhook, push, e-mail)
  ainda existe uma janela. Ela vai até a fatia de envio durável da CV-04.
- **Entregas antigas.** Entregas `falhou` gravadas antes desta PR para fichas hoje eliminadas mantêm o payload. Se forem
  reprocessadas, a decisão no envio as descarta e limpa o payload. Não há limpeza retroativa em lote: isso fica para a
  CV-03.
- **Contato duplicado.** Quando duas fichas têm o mesmo telefone e uma delas está em eliminação, a associação vai para a
  ficha ativa. Esse caso não tem teste de tela; a proteção final é a releitura em `FOR SHARE`.
- **Fora desta fatia:** workers de criação (fatia 2), Google (fatia 3), envio durável (fatia 4) e storage (fatia 5).
- **Revisão independente:** pendente (Codex). A PR fica em Draft até o parecer.
