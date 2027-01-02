# Brief sintético: avisar antes de sair sem salvar (etapas A, B e C)

Base: main em 2027-01-01. Branch `claude/console-aviso-sair-sem-salvar`. Só dados sintéticos.

## Propósito e autorização

Item 3 da lista aprovada pelo proprietário em 2027-01-01.

## Comportamento atual (lido no código e reproduzido em teste)

Cadastro, plano alimentar e questionário avisam antes de descartar o que foi digitado. As outras telas do console e do portal não avisam ao
clicar em outro item do menu, e algumas não avisam nem ao fechar a aba.

## Proposta

Um aviso único, "Sair sem salvar", com "Continuar editando" e "Sair sem salvar". Vale para os links da página e para a busca rápida. Fechar ou
recarregar a aba usa o aviso do navegador. Só aparece quando há algo digitado e ainda não salvo.

## Cenários

1. Dra. Lia escreve uma mensagem para Ana e clica em "Agenda" sem querer.
2. Dra. Lia muda o expediente, salva e sai.
3. Ana muda o telefone no portal e toca em outro item.
4. Dra. Lia usa só o teclado.

## Limites

Sem pessoas reais, sem leitor de tela real, sem validação clínica. O botão Voltar do navegador e "Sair" da conta não são cobertos.
