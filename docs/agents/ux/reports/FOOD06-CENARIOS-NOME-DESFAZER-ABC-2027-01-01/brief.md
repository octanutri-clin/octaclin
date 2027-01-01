# Brief sintético: nome, desfazer e contagem nos cenários do plano alimentar (etapas A, B e C)

Base: `main` em `9ad0843a` mais a PR de avisos e confirmações (#801). Branch `claude/cenarios-nome-desfazer`. Só dados sintéticos.

## Propósito e autorização

O proprietário aprovou em 2027-01-01 três itens do backlog: dar nome ao cenário, desfazer a remoção de uma alteração com um toque e
mostrar na aba quantos cenários existem.

## Comportamento atual (lido no código)

- Os cenários se chamam sempre "Cenário 1", "Cenário 2" e "Cenário 3".
- "Remover alteração" não tem volta: é preciso montar a alteração de novo no diálogo.
- De outra aba do prontuário, nada mostra que há cenários montados.

## Proposta

1. Botão "Dar nome" em cada cenário, com até 40 caracteres. O nome aparece entre parênteses depois do número, na lista, na tabela e
   nos diálogos de simulação. Fica só na memória da tela: não é gravado nem enviado.
2. Botão "Desfazer" ao lado do aviso de remoção. Devolve a alteração na mesma posição. Some quando o cenário muda de novo ou é
   recalculado.
3. A aba mostra "Plano alimentar · 2 cenários". Sem cenário, o rótulo é o de sempre.

## Cenários

1. Dra. Lia compara três opções de jantar e volta a elas depois de atender um telefonema.
2. Dra. Lia remove a alteração errada de um cenário com quatro, pelo teclado.
3. Dra. Lia vai à aba de condutas e quer saber se deixou algo pendente no plano.
4. Dra. Lia usa o celular, com a tabela mostrando um cenário por vez.

## Limites

Sem pessoas reais, sem leitor de tela real, sem validação clínica. Não muda cálculo, gravação nem quem pode aplicar.
