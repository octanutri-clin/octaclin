## NUX — Etapa B: FOOD06 M12-2, comparar cenários do rascunho

**Contexto e limitações.** Li só o brief em texto. Não vi tela nem captura e não medi cliques. Rodei no mesmo modelo do coordenador, então esta revisão não é independente. A persona é fictícia e o texto não vale como validação clínica nem como revisão R4. Testei três cenários sintéticos:
- (a) uma profissional autônoma e experiente, em consulta online rápida;
- (b) uma profissional iniciante, que confere tudo antes de aplicar;
- (c) uma equipe de clínica, com interrupções no meio da consulta.

Não reabri as decisões da etapa A: desatualizar os cenários quando outro item é editado, o limite de 3 alternativas, as duas entradas e a alternativa composta ficar para depois.

### Pontos positivos
- Cada cenário mostra a operação por extenso, com refeição, alimento, de/para em gramas e estado de preparo ("Cozido 120 g"). Isso reduz confusão de base e de porção.
- Os estados são explícitos, e "Aplicar" só fica habilitado quando o cálculo está atual. A tela não promete o que não pode cumprir.
- A aplicação reaproveita a confirmação que já existe e o servidor confere a versão. A publicação continua separada.
- O aviso "não é adequação nutricional / RDA, AI, UL indisponíveis" evita ler a variação percentual como se fosse prescrição.
- O sistema recusa cenário duplicado e explica o limite de três com a saída ("Remova um cenário…").
- No celular, a lista mostra todos os cenários e não há rolagem horizontal na página.

### Dificuldades e riscos principais
1. **Conflito:** a profissional precisa caçar o cenário com problema, um por um. Isso custa tempo na frente do paciente.
2. **Falha ao aplicar:** a mensagem pede "Recarregue o rascunho", mas não diz se recarregar apaga os cenários ou a edição em andamento. Pode haver perda de trabalho.
3. **Saída do editor:** sair do editor descarta tudo. Na consulta é comum consultar histórico ou antropometria no meio do caminho. Não há indício de aviso antes de sair.
4. **Comparação só por variação:** a tabela compara contra o rascunho salvo. Sem a meta do plano (energia/proteína alvo), decidir entre alternativas exige conta de cabeça. Hipótese: talvez a meta já apareça em outro ponto do editor.
5. **Depois de aplicar:** a coluna "Rascunho salvo" passa a ser o novo rascunho e a referência original some. Não está claro como desfazer.

### Achados
| ID | Cenário | Objetivo | Observado (brief) | Tipo | Impacto | Sugestão | Aceite verificável | Prio |
|---|---|---|---|---|---|---|---|---|
| NUX-B-1 | c | Aplicar após outra pessoa ou aba alterar o rascunho | Erro "Recarregue o rascunho e recalcule"; o brief não diz o que acontece com os cenários | Risco plausível que exige teste | Perda de cenários ou de edição no meio da consulta | Botão "Recarregar rascunho" no próprio aviso, que preserve os cenários e os marque como desatualizados | Teste E2E: falha ao aplicar → recarregar → cenários continuam na lista, desatualizados, e recalcular funciona | P1 |
| NUX-B-2 | c | Consultar histórico e voltar | Cenários descartados ao sair ou trocar de paciente | Risco plausível que exige teste | Retrabalho de montar 2–3 opções de novo | Confirmação ao sair com cenários ativos ("Há N cenários não gravados. Sair e descartar?") | Navegar para fora com 1 ou mais cenários exibe a confirmação; cancelar mantém os cenários | P1 |
| NUX-B-3 | a | Resolver um conflito | "Recalcule cada cenário para encontrar…" | Hipótese de fricção | Até 3 cliques e leitura extra | "Recalcular todos" recalcula cada cenário de forma isolada e marca só os que falharem, com o motivo (item removido ou receita alterada) | Com um item removido, um clique deixa os outros cenários calculados e só o afetado com o motivo | P2 |
| NUX-B-4 | a, b | Escolher a melhor alternativa | Só valor e diferença contra o rascunho | Sugestão de melhoria | Decisão lenta, conta de cabeça | Linha ou coluna opcional "Meta do plano" (se já existir no plano), sem julgamento de adequação | Com meta cadastrada, a tabela mostra a diferença para a meta; sem meta, mostra "sem meta" | P2 |
| NUX-B-5 | b | Desfazer uma aplicação equivocada | O cenário aplicado sai da lista e não há original guardado | Hipótese de fricção | Insegurança, reconstrução manual | Manter "Rascunho antes da aplicação" como cenário reversível até sair do editor, ou oferecer "Desfazer" | Após aplicar, existe ação que restaura o rascunho anterior passando pela confirmação do servidor | P2 |
| NUX-B-6 | a (celular) | Comparar Alt 1 com Alt 2 | Uma alternativa por vez | Hipótese de fricção | Alternar o seletor e memorizar números | Resumo compacto com energia, proteína, carboidrato e gordura de todas as alternativas acima do seletor | Em viewport de 360 px, os 4 macros das 3 alternativas aparecem sem rolagem horizontal | P2 |
| NUX-B-7 | b | Conferir a receita | "+ Receita sintética M04, 1,5 porções" | Sugestão de melhoria | Ambiguidade entre porção de preparo e porção consumida | Mostrar os gramas consumidos equivalentes ("1,5 porções ≈ X g") | O texto da operação inclui os gramas quando a receita tem peso por porção | P2 |
| NUX-B-8 | a | Reconhecer alternativas | Nome reusa o menor número livre | Hipótese de fricção | Confundir uma "Alternativa 1" nova com a removida | Não reusar números na mesma sessão | Remover Alt 1 e adicionar outra gera Alt 4 | P3 |
| NUX-B-9 | b | Ver micronutrientes relevantes | Os 22 ficam recolhidos | Sugestão de melhoria | Varredura longa | Destacar ou ordenar os micronutrientes com maior variação, ou trazer fibra e sódio para a tabela principal se hoje estiverem entre os micros | Ao abrir a seção, os de maior variação percentual aparecem primeiro ou destacados | P3 |

### Oportunidades de produtividade
- Atalho "+ Nova alternativa deste item" no painel, que abre o diálogo já preenchido e evita voltar à lista de refeições.
- Destacar visualmente a maior diferença por linha (só realce, sem juízo clínico).
- Manter o foco no painel depois de "Cenário adicionado", para levar direto à comparação.

### Perguntas de produto
1. A meta de energia e macros do plano existe e pode ser mostrada no painel sem virar "adequação"?
2. "Recarregar rascunho" preserva os cenários no cliente? Se não, isso é aceitável?
3. Fibra e sódio estão entre os macros ou entre os 22 micronutrientes?
4. Desfazer após aplicar fica nesta fatia ou vai para o backlog?

### Respostas às perguntas do brief
1. **Comparar 2–3 trocas na consulta:** o fluxo resolve. Trava no conflito (NUX-B-3), na saída acidental do editor (NUX-B-2) e na falta de referência da meta (NUX-B-4).
2. **Textos de desatualizado e de conflito:** os de desatualizado são claros. Os de conflito e de falha ao aplicar dizem o que fazer, mas não a consequência de recarregar (NUX-B-1).
3. **O que falta para decidir:** meta do plano, gramas equivalentes da receita e um resumo comparável no celular.

### Conclusão
A primeira integração é coerente e segura quanto a aplicar e publicar. Não encontrei evidência de P0. Recomendo testar NUX-B-1 e NUX-B-2 antes de concluir a PR. Os demais achados (P2/P3) vão para decisão do proprietário ou para o backlog.
