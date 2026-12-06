<!-- Parecer transcrito do subagente (papel octaclin-nutricionista-ux), sem edição de conteúdo. O primeiro envio saiu sem o brief (falha do coordenador: placeholder não expandido) e foi descartado como SKIPPED; este é o parecer com o brief completo. -->

## Relatório NUX: FOOD06 M12-3, etapa B (alternativa composta), perspectiva do nutricionista

Este relatório substitui o anterior. A avaliação marcada como SKIPPED por brief vazio foi feita agora, com o brief que você enviou.

### Contexto e limitações
- Sou o mesmo modelo do coordenador. Esta revisão não é independente.
- Avaliei só o texto do brief. Não vi telas, não usei ferramentas, não li código e nenhuma pessoa real participou. Os cenários abaixo são sintéticos.
- Não reabro decisões já fechadas: desatualizar, limite de 3 alternativas mais o original, aplicar explícito com publicação separada, e "Adicionar à Alternativa N".
- Não aprovo merge, deploy nem flag.

### Simulação: consulta de retorno, paciente sintético
1. **Propósito.** No almoço sintético, quero comparar "inserir a receita M04 com 1,5 porção e aumentar o alimento de 100 g para 150 g" contra outras duas opções.
2. **Montagem.**
   - Abro "Conferir inserção da receita" e uso "Adicionar como cenário". A Alternativa 1 é criada.
   - Abro "Simular alteração alimentar" e uso "Adicionar à Alternativa 1".
   - A confirmação diz para recalcular no painel. Vou ao painel, recalculo e confiro a lista numerada.
   - Aplico pelo botão "Aplicar Alternativa 1 ao rascunho (2 alterações)" e leio a mensagem de sucesso.
3. **Onde a consulta trava.**
   - Se eu adicionar algo à alternativa errada, não consigo desfazer só aquele item. Preciso apagar a alternativa e refazer até 4 diálogos.
   - Num conflito, não sei qual das alterações falhou, então refaço todas.

### Pontos positivos
- A aplicação é atômica, com "todas ou nenhuma", e isso está escrito no texto de apoio, no botão e na mensagem de sucesso. Isso dá confiança.
- O botão mostra a contagem ("2 alterações"). Isso ajuda a perceber se entrou alteração a mais ou a menos.
- A lista numerada mostra a refeição, o item e a quantidade de antes e depois (100 g → 150 g; 1,5 porção). É conferível na hora.
- Quando a alternativa recebe uma alteração nova, ela volta a "Ainda não calculado". Isso evita aplicar um cálculo velho.
- Com o painel cheio, a mensagem diz o que fazer: remover ou juntar a uma alternativa existente. Os botões "Adicionar à…" continuam ativos.
- As recusas explicam o motivo: mesmo alimento, mesma receita, limite de 4.
- A publicação continua separada, e isso está escrito. Reduz o medo de publicar sem querer.

### Dificuldades e riscos
- No diálogo, "Alternativa 1/2/3" não diz o que cada uma já contém. Com três alternativas abertas, a chance de errar o destino é real, e cada erro custa refazer a alternativa inteira.
- Os termos se misturam: "cenário" aparece no botão, no limite e na mensagem pós-aplicar; "alternativa" aparece no texto de apoio e nos botões. Fico sem saber se são a mesma coisa.
- "Aplicadas nesta ordem" sugere que a ordem muda o resultado, mas o brief não diz se muda. Se não muda, a frase gera dúvida à toa. Se muda, falta poder reordenar.
- Juntas, a falta de "remover uma alteração" e a falta de indicação de qual falhou deixam a correção cara no meio da consulta. Não vejo risco clínico direto, porque nada é gravado sem aplicar e a falha não grava nada.

### Tabela de achados

| ID | Cenário sintético | Comportamento | Dificuldade | Tipo | Impacto | Sugestão | Aceite verificável | Prioridade |
|---|---|---|---|---|---|---|---|---|
| NUX-B-01 | Painel com 3 alternativas; abro "Simular alteração alimentar" para o jantar sintético | Botões "Adicionar à Alternativa 1/2/3" sem conteúdo visível | Não lembro o que tem em cada alternativa e preciso fechar o diálogo para ver | sugestão | Erro de destino; retrabalho de até 4 diálogos (sem remoção por item) | Mostrar ao lado de cada botão um resumo curto ("2 alterações: + Receita M04…; Alimento 100→150 g") ou um "ver itens" expansível | No diálogo, cada botão "Adicionar à Alternativa N" mostra a quantidade e a primeira alteração da alternativa | P2 |
| NUX-B-02 | Leio "Adicionar como cenário", "Limite de três cenários" e "Compare até três alternativas" | Termos "cenário" e "alternativa" misturados | Ambiguidade: cenário e alternativa são a mesma coisa? O original conta? | sugestão | Confusão sobre o limite e sobre o que "os demais cenários" desatualiza | Usar um só termo voltado ao usuário (sugiro "alternativa") ou definir os dois uma vez | Os textos do diálogo e do painel usam a mesma palavra para a mesma entidade, verificável por inspeção das strings | P2 |
| NUX-B-03 | Alternativa com receita M04 e ajuste de alimento no mesmo almoço | Texto "aplicadas nesta ordem" | Não sei se a ordem muda o cálculo, nem se posso mudá-la | hipótese | Desconfiança no resultado; dúvida clínica sobre a interação entre itens | Se a ordem não muda o resultado, trocar por "gravadas juntas". Se muda, explicar o efeito | Texto ajustado conforme a regra real, com um teste mostrando se a ordem altera ou não os totais | P2 |
| NUX-B-04 | Adiciono por engano o ajuste de jantar à Alternativa 2 em vez da 3 | Só dá para remover a alternativa inteira | Refazer até 4 diálogos durante a consulta | sugestão (lacuna conhecida) | Produtividade; não há perda de dado gravado nem risco clínico direto | Ação "Remover esta alteração" em cada item numerado, que volte a alternativa a "Ainda não calculado" | Remover o item 2 de uma alternativa com 3 deixa 2 itens, estado "Ainda não calculado" e o botão com a contagem atualizada | P2 (backlog prioritário) |
| NUX-B-05 | Conflito ao calcular uma composta com 3 alterações | A mensagem não diz qual alteração falhou e manda remontar tudo | Refaço tudo às cegas e posso repetir o item problemático | sugestão (lacuna conhecida) | Retrabalho e possível ciclo de conflito | Marcar na lista numerada o item que não pôde ser calculado | No conflito, o item afetado aparece sinalizado na lista e os demais aparecem válidos | P2 |
| NUX-B-06 | Lista numerada no cabeçalho de uma tabela longa; o botão aplicar fica embaixo, ou no celular com o seletor | A distância entre a lista e o botão não está descrita | Posso aplicar sem rever os itens se eles ficarem fora da vista | hipótese | Risco operacional de aplicar a combinação errada | Repetir a lista resumida junto ao botão ou na confirmação. No celular, o seletor "Alternativa exibida" deve mostrar a contagem | No celular (360 px) e no desktop, a lista de itens fica visível junto ao botão "Aplicar…" sem rolar para cima | P2 |
| NUX-B-07 | 3 alternativas, todas com 4 alterações; abro um diálogo | Todos os botões ficam desabilitados ou ausentes | Não fica claro por que não há saída nem o que fazer | hipótese | Beco sem saída momentâneo | Mensagem própria: "Todas as alternativas estão completas. Remova uma alternativa para continuar." | Com esse estado montado, o diálogo mostra a mensagem específica | P3 |
| NUX-B-08 | Conflito na Alternativa 1 | O texto diz "…alterações de Alternativa 1…" | Erro de concordância | defeito (texto) | Pequeno; afeta a percepção de qualidade | Corrigir para "da Alternativa 1" | A string corrigida aparece no teste ou no snapshot | P3 |
| NUX-B-09 | Após "Adicionar à Alternativa 1", quero recalcular já | A mensagem manda ir ao painel, sem atalho | Clique e navegação extras; não está claro se o diálogo fecha | sugestão | Produtividade | Botão "Ir para Comparar cenários" na confirmação, sem perder o diálogo se eu quiser adicionar mais | A confirmação tem uma ação que leva ao painel com a Alternativa 1 em foco | P3 |

### Respostas às perguntas
1. **"Adicionar à Alternativa N" ficou claro?** Em boa parte, sim. O botão é direto e, com o painel cheio, a mensagem orienta bem e deixa o caminho aberto. Duas coisas atrapalham:
   - o diálogo não mostra o que cada alternativa já contém (NUX-B-01);
   - "cenário" e "alternativa" se misturam (NUX-B-02).

   Com uma ou duas alternativas o caminho é claro. Com três, o risco de errar o destino cresce.
2. **A lista numerada e o rótulo do botão bastam?** Para saber o que será gravado, quase sempre bastam. A lista é específica e o botão confirma a contagem. Isso vale com duas condições: a lista precisa estar visível junto ao botão, inclusive no celular (NUX-B-06), e o "nesta ordem" precisa ser esclarecido (NUX-B-03).
3. **A falta de "remover uma alteração" é P1?** Na minha leitura, é P2 e pode ir para o backlog como item prioritário.
   - Não causa erro clínico nem perda de dado gravado. A alternativa não aplicada não altera o rascunho, e existe contorno.
   - O custo é de produtividade, e ele piora junto com a NUX-B-05 (não saber qual item falhou).
   - Sugiro subir para P1 se os primeiros usos mostrarem remontagens frequentes, ou se o limite de itens aumentar.
   - A decisão de prioridade é do proprietário.

### Conclusão
- A etapa B entrega um fluxo compreensível e seguro quanto à gravação: aplicação atômica, cálculo desatualizado sinalizado, publicação separada e recusas explicadas.
- Não encontrei P0 nem P1.
- Os principais ajustes são:
  - identificar o conteúdo das alternativas no diálogo;
  - unificar a terminologia;
  - esclarecer o "nesta ordem";
  - garantir a lista visível junto ao botão de aplicar no celular.
- Remover um item isolado e indicar qual item falhou ficam como backlog prioritário (P2).
- Para as reavaliações, peço evidência visual sanitizada, como screenshots com dados sintéticos, de desktop e celular.
- Não aprovo merge, deploy nem flag.
