# Brief sintético: acentos nos textos da tela (etapas A, B e C)

Base: a PR #804. Branch `claude/textos-acentos`. Só dados sintéticos.

## Propósito e autorização

O proprietário aprovou em 2027-01-01 corrigir textos sem acento e fazer o teste de linguagem encontrá-los. A lista aprovada citava cerca de
29 textos; o levantamento completo achou mais de 300, do mesmo tipo.

## Comportamento atual (lido no código)

O verificador só olhava textos escritos direto na tela. Não via mapas de rótulos, avisos lançados nem textos com variáveis, e várias telas
mostravam "Relatorio de alta", "Nao entregue" ou "Duracao".

## Proposta

1. Corrigir os textos do console, do portal e das páginas públicas. O sentido não muda.
2. O verificador passa a ver mapas, avisos e textos com variáveis, e ignora chaves e comparações com a mensagem do servidor.

## Cenários

1. Dra. Lia lê por que um documento não foi enviado e um aviso de antropometria.
2. Ana, paciente, marca o aceite de tratamento de dados de saúde no primeiro acesso.

## Limites

Sem pessoas reais, sem leitor de tela real, sem validação clínica. Mensagens que vêm prontas do servidor e das rotas internas não mudam nesta PR.
