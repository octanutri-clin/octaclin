# Brief sintético: cenários do editor de plano (etapas A, B e C)

Branch `claude/editor-alternativas`, a partir da `main`. Só dados sintéticos.

## Propósito e autorização

O proprietário aprovou em 2026-12-28 dois itens do backlog da M12-3b: remover uma única alteração (NUX-B-04) e usar um só nome para
"cenário" e "alternativa" (NUX-B-02).

## Comportamento atual

- Um cenário junta até quatro alterações. Para desfazer uma, é preciso remover tudo e refazer até quatro diálogos.
- A mesma coisa aparece como "cenário" ("Comparar cenários", "Adicionar como cenário") e como "alternativa" ("Alternativa 1",
  "Adicionar à Alternativa 1"). No mesmo editor, "alternativa" também é o alimento de troca ("Aplicar grupo de alternativas",
  "Calcular alternativas").

## Proposta

1. Cada alteração de um cenário com duas ou mais ganha "Remover alteração". O cenário volta a "Ainda não calculado" e não pode ser
   aplicado até recalcular. Com uma alteração só, vale "Remover cenário".
2. O nome passa a ser **cenário** em todo o painel e nos dois diálogos: "Cenário 1", "Adicionar ao Cenário 1". "Alternativa" fica
   só para a troca de alimento.

## Cenários

1. Consulta em andamento: a nutricionista junta três alterações e percebe que a segunda estava errada.
2. Ela remove uma alteração enquanto o cálculo ainda está rodando.
3. Ela tenta remover uma alteração enquanto o cenário está sendo aplicado.
4. Uso no celular e só com teclado.

## Limites

Nenhuma regra de cálculo, rota, permissão ou gravação muda. Sem pessoas reais e sem leitor de tela real.
