# Brief sintético: ajustes do plano alimentar e dos cenários (etapas A, B e C)

Base: main em 2027-01-02. Branch `claude/plano-limites-e-cenarios`. Só dados sintéticos.

## Propósito e autorização

Itens 5 e 17 a 24 da lista aprovada pelo proprietário em 2027-01-02.

## Comportamento atual (lido no código)

- Aplicar um cenário no rascunho não tem volta, a não ser refazer a alteração à mão.
- No celular, a comparação é uma tabela com rolagem lateral.
- O cenário com receita mostra porções, sem gramas. O de alimento mostra gramas, sem a medida caseira escolhida.
- Quem passa do limite superior (UL) só aparece com a tabela de nutrientes aberta.
- Com alterações não salvas, os outros planos ficam desabilitados sem dizer por quê.
- Se a sessão termina, os cenários da tela se perdem ao recarregar, sem aviso.

## Proposta

- "Desfazer a aplicação", que devolve o rascunho e o cenário, e só grava no salvamento comum.
- Resumo dos cenários no celular e atalho do diálogo para a comparação.
- Gramas da receita e medida caseira no texto do cenário.
- Lista factual dos nutrientes acima do UL, sem texto de conduta.
- Motivo dos planos desabilitados, aviso de sessão terminada e textos de saída mais curtos.

## Cenários

1. Dra. Lia aplica o cenário errado e quer voltar.
2. Dra. Lia compara dois cenários no celular, durante a consulta.
3. Dra. Lia confere uma alteração com medida caseira antes de falar com a paciente.
4. A sessão termina com dois cenários montados.

## Limites

Sem pessoas reais, sem leitor de tela real, sem validação clínica. O texto do UL é factual e não indica conduta.
