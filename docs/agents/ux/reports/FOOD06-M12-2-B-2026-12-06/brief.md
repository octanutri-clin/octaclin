# Brief — FOOD06 M12-2, etapa B: comparar cenários do rascunho no editor do plano

- **Etapa:** B. A interface está implementada na branch `claude/food06-m12-2-cenarios-web`, sobre `main` `904f727d`; o backend da
  M12-1 está na PR #645.
- Ninguém real usou. Os cenários são sintéticos e não há capturas: o texto abaixo descreve o que os testes de navegador
  comprovam na tela (desktop e celular, axe WCAG 2.2 AA, `id`s únicos).
- **Origem:** etapa A em `docs/agents/ux/reports/FOOD06-M12-A-2026-12-06/`, com as decisões do proprietário de 2026-12-06:
  - "Desatualizar";
  - 3 alternativas mais o original, com duas entradas;
  - três fatias.

## O que a tela mostra

Situação sintética: Ana edita o plano de Júlia, com o rascunho salvo. No "Almoço sintético", o "Alimento sintético" tem 100 g.

1. **Entradas:**
   - No diálogo "Simular alteração alimentar", ao lado de "Calcular prévia", há o botão "Adicionar como cenário". Ele usa os
     mesmos campos (porção em gramas ou troca por alimento do catálogo).
   - No diálogo "Conferir inserção da receita", ao lado de "Calcular impacto no rascunho", há o mesmo botão.
   - Ao adicionar: "Cenário adicionado: Alternativa 1. Compare no painel “Comparar cenários” do editor."
   - Os nomes são automáticos ("Alternativa N", reaproveitando o menor número livre).
   - Uma operação igual a outra já adicionada é recusada com "Este cenário já foi adicionado."
   - Com três cenários, o botão fica desabilitado com "Limite de três cenários atingido. Remova um cenário no painel “Comparar
     cenários” para adicionar outro."
2. **Painel "Comparar cenários"** (no topo do formulário do rascunho, só quando há cenário montado):
   - Texto: "Simulação não gravada. Compare até três alternativas com o rascunho salvo. Aplicar uma alternativa altera o rascunho e
     desatualiza as demais; a publicação continua separada."
   - Texto menor: "Os cenários são descartados ao sair do editor ou trocar de paciente. Comparações RDA, AI e UL indisponíveis. O
     percentual mostra a variação em relação ao rascunho salvo, não a adequação nutricional."
3. **Lista de cenários.** Cada item mostra:
   - nome e operação literal ("Alternativa 1 · Almoço sintético: Alimento sintético 100 g → 150 g"; na receita, "Almoço sintético:
     + Receita sintética M04, 1,5 porções"; na troca, "Almoço sintético: Alimento sintético → Arroz sintético · Cozido 120 g");
   - o estado: "Ainda não calculado.", "Calculado com o rascunho salvo atual.", "Desatualizado: recalcule antes de aplicar." ou "Não
     pôde ser calculado com o rascunho atual.";
   - os botões "Aplicar Alternativa N ao rascunho" (só habilitado quando calculado e atual), "Recalcular este cenário" (quando
     desatualizado ou em conflito) e "Remover".
4. **Botão principal:** "Comparar cenários" na primeira vez e, depois, "Recalcular todos".
5. **Tabela:** "Energia e macronutrientes dos cenários" com as colunas Nutriente, Rascunho salvo, Alternativa 1, 2 e 3.
   - O cabeçalho de cada alternativa tem a operação literal, e "(desatualizado)" quando for o caso.
   - Cada célula mostra o valor e, abaixo, a diferença com sinal ("+50 (+50%)").
   - Os 22 micronutrientes ficam numa seção recolhida "Micronutrientes (22)", com a mesma tabela.
   - Incompatibilidades aparecem como texto no item do cenário (ex.: "A cobertura de micronutrientes muda em relação ao rascunho
     salvo; compare com cautela.").
6. **Aplicar:**
   - Usa a mesma confirmação da prévia (servidor confere a versão).
   - Na tela: o cenário aplicado sai da lista e o editor mostra "Alternativa 2 aplicada ao rascunho. Os demais cenários ficaram
     desatualizados; recalcule antes de aplicar outro. A publicação permanece separada."
   - As demais alternativas ficam "Desatualizado" com "Aplicar" desabilitado até "Recalcular todos".
7. **Editar outro campo do plano** (NUX-A-01):
   - Enquanto há alteração não salva: "Salve e confira as alterações do rascunho antes de comparar. Os cenários calculados ficam
     desatualizados até recalcular." Aplicar e recalcular ficam desabilitados.
   - Depois do salvamento automático: "Um cenário está desatualizado: o rascunho mudou depois do cálculo. Recalcule antes de
     aplicar."
8. **Conflito** (NUX-A-02):
   - Se o servidor recusar a comparação (um item ou receita mudou): "O rascunho ou um dos itens mudou. Recalcule cada cenário
     para encontrar o que não pode mais ser calculado."
   - Cada cenário fica "Não pôde ser calculado…" com "Recalcular este cenário", que recalcula só ele.
   - Se aplicar falhar: "Não foi possível aplicar Alternativa N: o rascunho mudou. Recarregue o rascunho e recalcule este
     cenário."
9. **Celular:**
   - A tabela mostra "Rascunho salvo" e uma alternativa por vez, com o seletor "Alternativa exibida".
   - A lista de cenários mostra todas.
   - Sem rolagem horizontal da página.

## Fora desta fatia

- Alternativa composta (M12-3).
- Nome editável (NUX-A-05) e "aplicado via cenário" no histórico (NUX-A-06), ambos no BACKLOG.
- Referências dietéticas (B01/B02).
- Paciente: N/A. Nada é gravado nem publicado pelo painel. Aplicar altera só o rascunho, como a prévia que já existe.

## Perguntas

1. O fluxo resolve a comparação de 2 a 3 opções de troca na consulta? Onde trava?
2. Os textos de desatualizado e de conflito deixam claro o que fazer?
3. Falta algo para decidir entre alternativas (ex.: maiores diferenças destacadas)?
