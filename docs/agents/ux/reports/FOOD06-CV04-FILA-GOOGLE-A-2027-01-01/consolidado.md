# FOOD06 CV-04 4b: fila de envio ao Google, etapa A

## Contexto e execução

- Escopo: a consulta criada, remarcada ou cancelada guarda o pedido de envio ao Google junto com ela. A tentativa na hora continua, e
  uma rotina repete o que falhou. A 4b não muda nenhuma tela; os textos do painel são da 4c.
- Modalidade: **simulações sequenciais pelo agente principal, não independentes**, com os papéis `octaclin-nutricionista-ux` e
  `octaclin-paciente-ux`. Sem pessoas reais.
- Etapa A: plano aprovado em 2026-12-28, código do servidor e do cartão da agenda. Etapas B e C: N/A na 4b, que não tem interface; rodam
  na 4c com a tela executada.

## Nutricionista e equipe

- **Positivo:** marcar, remarcar e cancelar continuam iguais. Uma falha curta do Google se resolve sem ninguém clicar.
- **Dificuldade:** entre uma falha e a tentativa seguinte, o cartão ainda mostra "Falha" e oferece o botão, como hoje.

## Paciente

- Recebe um convite por evento, com o último horário. Com o Google fora do ar, o convite pode chegar depois, nunca após o início da
  consulta. E-mail e WhatsApp do OctaClin não esperam o Google.

## Achados

| ID | Etapa | Problema | Prioridade | Solução | Estado |
| --- | --- | --- | --- | --- | --- |
| NUX-01 | A | "Falha" aparece mesmo com nova tentativa marcada; parece que alguém precisa agir | P2 | Textos "Enviando ao Google", "Nova tentativa às" e "Precisa de atenção" | 4c |
| NUX-02 | A | Na consulta que já começou, o botão não cria nem atualiza o evento (decisão 2), e o cartão continua com "Falha" | P2 | Não pedir ação pelo Google depois do início | 4c |
| NUX-03 | A | Remarcar uma consulta marcada antes de conectar o Google passa a criar o evento; antes era preciso clicar no botão | P2 | Aceito: a remarcação é um pedido novo, e o paciente recebe só o horário certo | Aplicado |
| PUX-01 | A | Repetir o envio poderia mandar dois convites | P1 | Um pedido por consulta e um evento de identificador fixo; o que já foi sincronizado não é reenviado | Aplicado |

Nenhum P0.
