# Brief — FOOD06 M12-3, etapa B: alternativa composta implementada

- **Etapa:** B, primeira interface utilizável.
- **Dados:** os dados são sintéticos e ninguém real usou a interface.
- **Decisões que não se reabrem:**
  - desatualizar;
  - até 3 alternativas e o original;
  - aplicar explícito, com a publicação separada;
  - montagem pela opção "Adicionar à Alternativa N" nos diálogos (decisão do proprietário depois da etapa A, NUX-01).

## O que foi implementado

1. **Nos diálogos "Simular alteração alimentar" e "Conferir inserção da receita":**
   - Além de "Adicionar como cenário", aparece um botão "Adicionar à Alternativa N" para cada alternativa com menos de 4
     alterações.
   - Com o painel cheio (3 alternativas), "Adicionar como cenário" fica desabilitado. O texto diz: "Limite de três cenários
     atingido. Remova um cenário ou junte esta alteração a uma alternativa existente." Os botões "Adicionar à…" continuam ativos.
   - Ao adicionar, o diálogo mostra: "Alteração adicionada à Alternativa 1. Recalcule no painel “Comparar cenários” do editor."
   - Recusas aparecem como alerta no diálogo:
     - "Esta alternativa já altera o mesmo alimento. Monte outra alternativa para comparar."
     - "Esta alternativa já insere a mesma receita nesta refeição."
     - "Esta alternativa já tem quatro alterações. Monte outra alternativa ou remova esta."
2. **Painel "Comparar cenários":**
   - Uma alternativa composta aparece assim: "**Alternativa 1** · Combinação de 2 alterações, aplicadas nesta ordem e gravadas
     juntas:", seguida de uma lista numerada:
     1. "Almoço sintético: + Receita sintética M04, 1,5 porções"
     2. "Almoço sintético: Alimento sintético 100 g → 150 g"
   - Adicionar uma alteração volta a alternativa a "Ainda não calculado".
   - O cabeçalho da coluna da tabela mostra "Alternativa 1" e, abaixo, as alterações numeradas. No celular continua uma
     alternativa por vez, com o seletor "Alternativa exibida".
   - O texto de apoio diz: "Compare até três alternativas com o rascunho salvo; cada uma pode juntar até quatro alterações.
     Aplicar uma alternativa grava todas as alterações dela de uma vez, ou nenhuma, e desatualiza as demais; a publicação continua
     separada."
   - O botão é "Aplicar Alternativa 1 ao rascunho (2 alterações)". Depois de aplicar, a mensagem diz: "Alternativa 1 aplicada ao
     rascunho (2 alterações gravadas juntas). Os demais cenários ficaram desatualizados; recalcule antes de aplicar outro. A
     publicação permanece separada."
   - Num conflito ao calcular uma composta, a mensagem diz: "O rascunho ou um dos itens mudou: pelo menos uma das 2 alterações
     de Alternativa 1 não pode mais ser calculada. Confira os itens listados, remova a alternativa e monte outra."
   - Se a aplicação falhar, nada é gravado e vale a mesma mensagem da M12-2, que aponta "Reconciliar".
3. **O que não existe:**
   - remover uma alteração isolada de dentro da alternativa: hoje é preciso remover a alternativa inteira;
   - nomes editáveis;
   - indicação de qual alteração falhou.

## Perguntas

1. O caminho "Adicionar à Alternativa N" ficou claro nos diálogos, com o painel cheio ou não?
2. A lista numerada e o rótulo do botão bastam para saber o que será gravado?
3. Faltar "remover uma alteração" da alternativa atrapalha a ponto de ser P1, ou pode ficar no backlog?
