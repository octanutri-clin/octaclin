# Brief sintético: avisar também no Voltar e no Sair, e recolher a faixa de manutenção (etapas A, B e C)

Base: main em 2027-01-02. Branch `claude/aviso-voltar-e-sair`. Só dados sintéticos.

## Propósito e autorização

Itens 3 e 25 da lista aprovada pelo proprietário em 2027-01-02.

## Comportamento atual (lido no código e reproduzido em teste)

- O aviso "Sair sem salvar" aparece nos links do sistema e na busca, mas não no botão Voltar do navegador nem em "Sair" da conta.
- A faixa de manutenção programada ocupa até quatro linhas no celular, em todas as telas, até a manutenção acabar.

## Proposta

- O mesmo aviso, com o mesmo texto, antes de o Voltar ou o "Sair" descartarem o que foi digitado.
- A faixa ganha um botão para recolher. Recolhida, mostra dia e hora em uma linha; na última hora volta aberta.

## Cenários

1. Dra. Lia preenche um exame e usa o gesto de voltar do celular.
2. Dra. Lia preenche um exame e toca em "Sair".
3. Ana usa o portal nos dias anteriores a uma manutenção.

## Limites

Sem pessoas reais, sem leitor de tela real, sem validação clínica. Voltar para uma página carregada por inteiro usa o aviso do navegador.
