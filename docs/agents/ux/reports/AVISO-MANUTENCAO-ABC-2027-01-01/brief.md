# Brief sintético: aviso de manutenção com dia e hora (etapas A, B e C)

Base: main em 2027-01-01. Branch `claude/aviso-de-manutencao`. Só dados sintéticos.

## Propósito e autorização

Item 15 da lista aprovada pelo proprietário em 2027-01-01. Atende ao NUX-02 da página de manutenção.

## Comportamento atual (lido no código)

Quem está usando o sistema só descobre a manutenção quando ele fecha.

## Proposta

Uma faixa no topo de todas as telas, com dia e hora no horário de Brasília. O conteúdo vem da configuração do servidor e some sozinho no fim
da janela.

## Cenários

1. Dra. Lia abre o console na sexta e a manutenção é no domingo à noite.
2. Dra. Lia está preenchendo uma ficha no celular perto do horário.
3. Ana vai responder um formulário pelo link da clínica.
4. Quem configura digita o horário errado.

## Limites

Sem pessoas reais, sem leitor de tela real, sem validação clínica ou jurídica. O aviso não fecha o sistema.
