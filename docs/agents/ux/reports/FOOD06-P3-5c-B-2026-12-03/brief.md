# Brief UX B — FOOD06 P3-5c (2026-12-03)

Caso sintético. Sem dados reais. Portal do paciente, seção "Seus pedidos" (abaixo da lista de restrições).

## O que mudou

Depois que quem faz o acompanhamento responde a um pedido de correção ou remoção, o pedido no portal passa a mostrar, abaixo da
resposta, como a restrição pedida está agora na lista:

- Se ela ainda aparece: "Como está agora: Lactose (Anotado por quem faz seu acompanhamento; ainda será conferido)."
  O texto entre parênteses é o mesmo selo que aparece no item da lista.
- Se ela não aparece mais (por exemplo, foi removida a pedido): "Esta informação não aparece mais na sua lista."
  Para quem acompanha outra pessoa: "Esta informação não aparece mais na lista de Ana Sintética."
- Item sem nome no resumo: "Como está agora: item sem nome (…)".
- Pedido ainda aberto (enviado ou em análise) não mostra essa linha.

## Exemplo de cartão (pedido atendido)

> **Sua informação foi revisada e atualizada. Veja na lista acima como ela ficou.**
> Enviado em 01/09/2026 · analisado em 02/09/2026
> **Resposta de quem faz seu acompanhamento:** Removemos o registro.
> Esta informação não aparece mais na sua lista.

## Exemplo de cartão (pedido sem alteração)

> **Sua solicitação foi analisada. Sua informação continua como estava.**
> Enviado em 01/10/2026 · analisado em 03/10/2026
> **Resposta de quem faz seu acompanhamento:** Conferimos e o registro continua correto.
> Como está agora: Lactose (Anotado por quem faz seu acompanhamento; ainda será conferido).

## Perguntas

1. A linha "Como está agora" ajuda a entender o resultado sem procurar na lista?
2. "Não aparece mais na sua lista" pode assustar (ex.: parecer que perdeu a informação)?
3. Algum caso em que a linha confunde (ex.: pedido antigo cuja restrição mudou de novo depois)?
