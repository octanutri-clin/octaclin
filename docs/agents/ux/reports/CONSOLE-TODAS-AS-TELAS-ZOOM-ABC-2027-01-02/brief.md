# Brief sintético: zoom e acessibilidade em todas as telas (etapas A, B e C)

Base: main em 2027-01-02. Branch `claude/telas-acessibilidade-e-zoom`. Só dados sintéticos.

## Propósito e autorização

Itens 26 a 29 da lista aprovada pelo proprietário em 2027-01-02.

## Comportamento atual (lido no código e medido)

- A checagem de acessibilidade e zoom cobria parte das rotas, escolhidas à mão.
- Na aba Anexos, em 320 pontos de largura (zoom de 400%), o formulário de envio saía da tela.

## Proposta

- Um teste que percorre todas as páginas e falha quando uma página nova fica de fora.
- Formulário de envio de anexo em uma coluna que acompanha a largura da tela.

## Cenários

1. Dra. Lia envia um exame pelo celular pequeno, ou com zoom de 400% no computador.

## Limites

Sem pessoas reais e sem leitor de tela real.
