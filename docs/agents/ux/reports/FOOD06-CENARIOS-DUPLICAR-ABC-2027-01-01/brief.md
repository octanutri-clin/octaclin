# Brief sintético: duplicar cenário, colunas no celular e diálogos de saída (etapas A, B e C)

Base: a PR dos títulos. Branch `claude/cenarios-duplicar-celular`. Só dados sintéticos.

## Propósito e autorização

O proprietário aprovou em 2027-01-01 quatro melhorias dos cenários: texto desatualizado, colunas no celular, diálogo de saída mais curto e
duplicar cenário.

## Comportamento atual (lido no código)

O painel dizia que os cenários somem ao sair do editor, mas eles ficam ao trocar de aba. No celular, o cabeçalho da coluna trazia todas as
alterações e ocupava cinco linhas. O diálogo de saída tinha quatro frases, com a perda no meio. Variar um cenário exigia montar tudo de novo.

## Proposta

1. "Duplicar" cria outro cenário com as mesmas alterações, sem nome nem resultado, até o limite de três.
2. No celular, as alterações ficam acima da tabela e o cabeçalho traz só o nome.
3. O diálogo diz quantos cenários serão descartados e se salvar os mantém.

## Cenários

1. Dra. Lia quer comparar a mesma receita com e sem uma segunda troca.
2. Dra. Lia tem um rascunho alterado e dois cenários, e clica em "Voltar".

## Limites

Sem pessoas reais, sem leitor de tela real, sem validação clínica. Nenhum dado novo é enviado ou gravado. Só o console da nutricionista muda.
