# Brief sintético — FOOD06 L5: referências DRI na comparação de cenários (etapa A)

Base: `main` 066a7ba1 + L5a (backend, não mergeado). Só dados sintéticos. Web ainda não implementada.

## Propósito

No editor do plano alimentar, a nutricionista monta até três cenários ("Alternativa 1"…) e compara com o rascunho salvo, sem
gravar. Hoje a tabela mostra só valores e diferenças (ex.: "Cálcio (mg): 640 → 820, +180 (+28%)"). Falta comparar com as
referências DRI para adultos (RDA ou AI e UL), como a análise de micronutrientes do plano publicado já faz por opt-in.

## O que já existe (lido no código)

- **Análise do plano publicado:** bloco "Comparar com referências DRI", opcional. Texto: "Compara o total planejado do dia com
  valores de referência (DRI, adultos de 19 anos ou mais). As respostas valem só nesta tela e não alteram o cadastro do paciente."
  Botão "Comparar com referências" abre respostas: gestação, lactação, população de referência (+ "Conferi a população de
  referência para esta análise"), aplicabilidade, tabagismo e a confirmação de que as refeições formam o dia completo. Com tudo
  respondido, a tabela ganha colunas "% da RDA/AI" e "UL: abaixo/igual/acima", sem cor, semáforo, "adequado", "deficiente" ou
  "tóxico". Sem nascimento cadastrado, gestação, lactação ou menos de 19 anos: comparação indisponível, com o motivo.
- **Backend L5a:** a comparação de cenários aceita as mesmas respostas. O servidor usa o nascimento cadastrado e a data da clínica,
  e devolve, para o rascunho salvo e para cada alternativa, a comparação de cada um dos 22 micronutrientes. Cada cenário é
  comparado sozinho. Cálculo, diferenças e aplicar não mudam.
- **Diferença importante:** na análise a nutricionista escolhe as refeições que formam o dia. No cenário, o escopo é o
  **rascunho inteiro (todas as refeições ativas)**. A confirmação de "dia completo" vale para esse conjunto.

## Proposta (para avaliar)

1. Acima da tabela de cenários, o mesmo bloco "Comparar com referências DRI" (mesmas respostas e textos), com a confirmação de dia
   reescrita: **"Todas as refeições ativas deste rascunho formam um dia planejado"**. Respostas só em memória, enquanto os cenários
   existirem; nunca salvas.
2. Com a comparação ativa, cada coluna (rascunho salvo e cada alternativa) mostra, abaixo do valor: "62% da RDA" (ou "da AI") e,
   quando houver UL, "UL: abaixo" / "igual" / "acima". Sem cor nem ícone de alerta; o texto "acima" aparece por escrito.
3. Quando uma alternativa muda a posição em relação ao UL (ex.: rascunho "abaixo", alternativa "acima"), a célula diz
   "UL: acima (no rascunho salvo: abaixo)". Nada mais (sem "risco").
4. Mudar uma resposta deixa os resultados desatualizados (como hoje ao mudar o rascunho) e pede "Comparar cenários" de novo.
5. Indisponível: uma linha acima da tabela com o motivo ("Sem data de nascimento cadastrada", "Fora da população prevista:
   gestação"…), e as colunas de % mostram "—".
6. Fora do escopo: prévia M04 isolada, filtros por referência (M06), comparação de versões (M07), salvar as respostas.

## Cenários sintéticos

1. Nutricionista autônoma compara "leite 200 ml" × "iogurte 170 g" no lanche para uma paciente sintética de 34 anos; quer ver
   se o cálcio passa de 62% para 80% da RDA.
2. Clínica: nutricionista monta alternativa composta com "suplemento sintético de vitamina D" e vê "UL: acima (no rascunho
   salvo: abaixo)".
3. Plano com duas opções de café da manhã ativas (opção A e opção B) no mesmo rascunho: somar as duas não é um dia real.
4. Paciente sintético de 17 anos ou gestante: comparação indisponível.
5. Nutricionista com pressa só quer as diferenças e ignora as referências.

## Limites

- Só planejamento. Sem tela, sem pessoas, sem leitor de tela real. Não é validação clínica.
- Os textos de % e UL são os da análise atual (já revisados na T4a).
