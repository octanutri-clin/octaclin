# FOOD06 CV-04 3c: eventos do Google de fichas eliminadas, etapas A, B e C

## Contexto e execução

- Escopo: decisão do proprietário de 2026-12-23 (com o Google desconectado, a pendência fica visível) e pedido de 2026-12-27:
  data, botão "já conferi no Google" e nada do nome do paciente. Base: PR #779.
- Modalidade: **simulações sequenciais pelo agente principal, não independentes**, com os papéis `octaclin-nutricionista-ux` e
  `octaclin-paciente-ux`. Sem pessoas reais.
- Etapa A: plano e código da Central, antes de escrever a tela. Etapas B e C: tela executada em Chromium, no computador
  (1280 px) e no celular (390 px), com dados sintéticos.
- Limitações: Google real não usado; leitor de tela não testado (só axe e teclado).

## Nutricionista e administração da clínica

- **Positivo:** a data e a agenda bastam para achar o evento; cada linha diz o que fazer; no caso comum, reconectar resolve sem
  mais nada.
- **Dificuldade:** quem vê a lista é o administrador, mas quem abre a agenda é o profissional. A conversa entre eles é por fora.

## Paciente

- Não usa esta tela e não recebe aviso. É afetado porque o nome dele pode continuar na agenda: confirmar sem conferir deixa o
  dado lá para sempre.

## Achados

| ID | Etapa | Problema | Prioridade | Solução | Estado |
| --- | --- | --- | --- | --- | --- |
| NUX-01 | A | "Falha" sozinha não diz o que fazer | P1 | Orientação por motivo, em frase comum | Aplicado |
| PUX-01 | A | Confirmar sem conferir deixa o nome na agenda | P1 | Pergunta antes, com data e agenda, e diz que não se desfaz | Aplicado |
| NUX-02 | A | Lista vazia por falha pareceria "tudo certo" | P1 | Erro próprio, com "Atualizar" | Aplicado |
| NUX-03 | A | Evento sumiu da lista sem explicação ao voltar para a fila | P2 | Mensagem e contagem do que está na fila | Aplicado |
| NUX-04 | B | O texto da conta trocada não dizia para apagar, e "depois desta consulta" confundia | P2 | "Depois que esta consulta foi marcada"; conferir e apagar | Aplicado |
| NUX-05 | B | O foco do teclado se perdia quando a linha saía | P2 | Foco volta ao título da parte | Aplicado |
| NUX-09 | C | Clínica que nunca usou o Google vê consultas antigas na lista (R4-779-01) sem saber que não há o que apagar | P1 | Motivo próprio, na linha e na pergunta | Aplicado |
| NUX-11 | C | "Conta trocada" passou a ser um fato registrado, e a consulta antiga ficou sem conta conhecida (R4-779-04). O texto antigo misturava os dois casos | P1 | Um texto para "foi criado em outra conta" e outro para "não se sabe em qual conta", na linha e na pergunta | Aplicado em 2026-12-28 |
| NUX-12 | C | "Se a agenda sempre foi desta mesma conta, não falta apagar nada" podia encerrar com o evento em outra agenda da mesma conta (R4-780-01). "Foi criado em outra conta" afirmava o que não se sabe (R4-780-02) | P1 | Texto pede para procurar em todas as agendas já usadas; na dúvida, o item fica | Aplicado em 2026-12-28 |
| PUX-02 | C | A pergunta não dizia o que acontece com o nome do paciente se a conferência falhar | P1 | "Na dúvida, cancele: o nome do paciente pode continuar visível no Google" | Aplicado em 2026-12-28 |
| NUX-13 | C | A hora vinha no fuso de quem abre a tela, e podia não bater com a agenda do profissional (R4-780-05) | P1 | Hora no fuso da consulta, com o nome do fuso, na linha e na pergunta | Aplicado em 2026-12-28 |
| NUX-14 | C | A partir do 51º, o evento só aparecia depois de encerrar os primeiros (R4-780-04) | P2 | "Anterior" e "Próxima", como na lista de pedidos LGPD | Aplicado em 2026-12-28 |
| NUX-15 | C | Item que mudou de motivo com a pergunta aberta (R4-780-03) | P2 | Recusa, explica e mostra o motivo novo | Aplicado em 2026-12-28 |
| NUX-16 | C | Cada motivo pedia uma busca diferente, e "na época" deixava de fora uma tentativa posterior em outra agenda (R4-780-01) | P1 | A mesma frase em todos: todas as agendas, de qualquer época e de qualquer conta | Aplicado em 2026-12-28 |
| NUX-17 | C | O texto da falha culpava o Google, e o da conta desconhecida dava a criação como certa (R4-780-02) | P2 | "Ficou sem confirmação"; "não conseguiu confirmar se chegou a ser criado" | Aplicado em 2026-12-28 |
| NUX-18 | C | Encerrar itens podia pular outros na página seguinte, ou mostrar "nenhum evento" com pendências (R4-780-04) | P1 | A página segue do último item visto e volta ao começo quando o resto saiu | Aplicado em 2026-12-28 |
| PUX-03 | C | Dava para confirmar quando o evento ainda podia aparecer no Google (R4-780-06) | P1 | Mostra a partir de que hora conferir, e o botão só aparece depois | Aplicado em 2026-12-28 |
| NUX-10 | C | Nessa clínica, são muitas confirmações, uma por consulta | P2 | Confirmar de uma vez as consultas sem conexão ou sem conta conhecida | BACKLOG |
| NUX-06 | A | O profissional não fica sabendo pelo sistema | P2 | Aviso no sino do profissional, sem nome do paciente | BACKLOG |
| NUX-07 | A | Falha do Google que já passou só volta à fila com reconexão | P3 | Botão "Tentar de novo" | BACKLOG |
| NUX-08 | A | Consulta remarcada pode ter evento em outro horário | P3 | Orientar a procurar também a data anterior | BACKLOG |

Etapa C: sem P0 nem P1 aberto.
