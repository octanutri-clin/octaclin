# Brief sintético: prontuário carrega cada aba quando ela é aberta (etapas A, B e C)

Só dados sintéticos. Item 30 da lista aprovada pelo proprietário em 2027-01-02.

## Comportamento atual (medido)

O prontuário baixava o código de todas as abas antes de responder ao toque: 808.507 bytes, 195 KB comprimidos.

## Proposta

As sete abas mais pesadas chegam quando são abertas. Um segundo e meio depois de o prontuário aparecer, elas são adiantadas em segundo plano, menos quando o aparelho pede economia
de dados.

## Cenários

1. Dra. Lia abre a ficha no celular entre duas consultas e só quer ver o resumo.
2. A internet oscila quando ela toca em "Exames".
3. O sistema foi atualizado enquanto a ficha estava aberta.
