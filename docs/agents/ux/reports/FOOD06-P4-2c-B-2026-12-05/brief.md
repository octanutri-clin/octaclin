# Brief sintético — FOOD06 P4-2c, etapa B

Base: `main` 0f2727bd + branch `claude/food06-p4-2c-ingredientes-receita` (não commitada no momento do brief). Dados sintéticos.

## Contexto

Na biblioteca de receitas do editor do plano, "Inserir" abre o diálogo **"Conferir inserção da receita"** com: receita e versão,
porções, base cadastrada, refeição de destino, totais (energia, proteínas, carboidratos, gorduras) e a seção **"Ingredientes
ajustados"** (já existia: nome, quantidade, unidade e gramas de cada ingrediente). Abaixo, o profissional pode calcular o impacto
no rascunho e confirmar a inserção. A publicação do plano tem, em outra PR, uma conferência humana das restrições clínicas.

A etapa A (NUX-A4) pediu "listar os ingredientes cadastrados como texto, sem cruzar com as restrições". Verificou-se que a lista já
existia; o proprietário aprovou a P4-2c reduzida.

## O que muda (provado no Playwright, desktop e mobile)

1. Logo abaixo do título "Ingredientes ajustados": texto fixo **"O sistema não comparou estes ingredientes com as restrições do
   paciente."** (provisório).
2. Em cada ingrediente com alternativas, uma linha **"Alternativas: Alternativa sintética liberada (liberada ao paciente);
   Alternativa sintética interna."**. Ingrediente sem alternativa não mostra a linha.
3. Ingrediente do catálogo sem descrição usa o nome resolvido do catálogo com o preparo ("Alimento sintético do catálogo ·
   cozido"), em vez de "Ingrediente 1".
4. Acessibilidade: a lista é nomeada pelo título (antes título e lista tinham o mesmo `id`); axe WCAG 2.2 AA sem violações.

Nada muda no que é gravado, no portal nem no cálculo. Não há comparação automática com alergias ou restrições (ATV-1).
