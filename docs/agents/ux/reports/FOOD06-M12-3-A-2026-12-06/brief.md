# Brief — FOOD06 M12-3, etapa A: alternativa composta no painel "Comparar cenários"

- **Etapa:** A (antes de implementar a web). O backend está na PR #647 (M12-3a). O painel da M12-2 já está na `main`.
- Ninguém real usou. Os cenários são sintéticos e não há tela nova; descrevo o painel atual e a proposta.
- Decisões que não se reabrem:
  - desatualizar quando o rascunho muda;
  - até 3 alternativas mais o original;
  - duas entradas ("Adicionar como cenário" nos diálogos de simulação e de receita);
  - aplicar é explícito e a publicação continua separada.

## Situação sintética

Ana edita o plano de Júlia. O rascunho salvo tem, no "Almoço sintético", "Arroz sintético 150 g" e "Óleo sintético 10 g". Ana quer
comparar um "almoço mais leve", que reduz o arroz para 100 g **e** o óleo para 5 g ao mesmo tempo, com outras opções isoladas.

## O que já existe (M12-2)

- Cada cenário é **uma** alteração: porção, troca por alimento do catálogo ou inserção de receita. Os nomes são automáticos
  ("Alternativa N").
- O painel lista os cenários com a operação por extenso, o estado e os botões "Aplicar Alternativa N ao rascunho", "Recalcular
  este cenário" e "Remover". Há também "Comparar cenários"/"Recalcular todos".
- A tabela mostra macros e diferenças; os micronutrientes ficam recolhidos. No celular aparecem o original e uma alternativa
  por vez.

## O que o backend passa a permitir (M12-3a)

- Uma alternativa pode ter de 1 a 4 alterações, aplicadas em ordem. O mesmo item não pode ser alterado duas vezes, nem a mesma
  receita inserida duas vezes.
- Aplicar grava todas as alterações de uma vez, ou nada.

## Proposta de interface (para avaliar)

1. **Combinar cenários existentes.**
   - No painel, cada cenário de **uma** alteração ganha uma caixa de seleção "Incluir na combinação".
   - Com 2 a 4 selecionados, aparece o botão "Combinar selecionados".
   - Ele cria uma nova "Alternativa N" com a lista das alterações, e os cenários de origem **continuam** na lista.
   - O limite continua de 3 cenários no total. Para combinar com o painel cheio, é preciso remover um cenário antes; o motivo
     aparece na tela.
2. **Na lista**, a alternativa combinada mostra cada alteração numa linha, em ordem:
   - "Almoço sintético: Arroz sintético 150 g → 100 g"
   - "Almoço sintético: Óleo sintético 10 g → 5 g"
   - e um rótulo "Combinação de 2 alterações".
3. **Recusas com motivo:**
   - "Duas alterações no mesmo alimento não podem ser combinadas."
   - "Selecione de 2 a 4 cenários de uma alteração."
4. **Aplicar** a combinação: "Aplicar Alternativa 3 ao rascunho (2 alterações)". Grava tudo ou nada. A mensagem de sucesso lista
   quantas alterações entraram no rascunho.
5. **Desatualizar e conflito** funcionam como hoje. Um conflito numa combinação diz que "alguma das alterações" não pôde ser
   calculada.
6. **Celular:** o mesmo, com as caixas de seleção na lista.

## Perguntas

1. Combinar cenários já montados é o jeito certo de montar a alternativa composta? A outra opção é um botão "Adicionar a uma
   combinação" nos diálogos.
2. Manter os cenários de origem depois de combinar ajuda (comparar isolado e combinado) ou atrapalha, por ocupar o limite de 3?
3. O texto e a ordem das alterações na lista bastam para entender o que será aplicado?
4. Algum risco de aplicar algo diferente do que se viu?
