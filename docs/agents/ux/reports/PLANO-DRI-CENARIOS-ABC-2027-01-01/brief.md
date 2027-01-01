# Brief sintético: referências DRI, cenários no celular e relatório (etapas A, B e C)

Base: main em 2027-01-01. Branch `claude/dri-e-cenarios-no-celular`. Só dados sintéticos.

## Propósito e autorização

Itens 10 a 13 da lista aprovada pelo proprietário em 2027-01-01.

## Comportamento atual (lido no código e reproduzido em teste)

1. Com as referências aplicadas, a tabela mistura nutrientes com e sem percentual, e não ordena por ele.
2. Sem data de nascimento, a tela diz o motivo, mas não leva ao cadastro.
3. No celular, cada cenário mostra quatro botões de uma vez.
4. No relatório impresso, "Limitações" usa termos técnicos.

## Proposta

1. Filtro "Só os que têm % da RDA ou AI" e ordem pelo percentual. Só aparecem quando há comparação.
2. Link para o cadastro em outra aba e um botão para conferir de novo, sem perder os cenários.
3. No celular, a ação principal e "Mais ações".
4. As mesmas limitações em linguagem comum.

## Cenários

1. Dra. Lia quer ver primeiro o que está mais longe da referência.
2. Dra. Lia descobre no meio da comparação que falta o nascimento de Ana.
3. Dra. Lia usa o celular e quer duplicar um cenário.
4. Ana lê o relatório impresso em casa.

## Limites

Sem pessoas reais, sem leitor de tela real, sem validação clínica. Nenhum cálculo, valor de referência ou regra de elegibilidade muda.
