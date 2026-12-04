# Relatório NUX — FOOD06 P4-1, etapa A (restrições no editor do plano)

## 1. Contexto e limitações

- **Persona:** `octaclin-nutricionista-ux` (nutricionista fictício, revisor de produto). Não substitui validação clínica, jurídica, normativa nem revisão R4.
- **Etapa:** A (planejamento). Base declarada no brief: `main` em `b4876b7a`. Nada implementado; flags desligadas.
- **Entradas recebidas:** apenas o arquivo do papel e o `brief.md` desta rodada. Não li código, outros documentos nem o parecer da persona paciente.
- **Modalidade:** revisão somente do plano, por simulação sequencial dos cenários sintéticos do brief. Executado como subagente separado do coordenador; não há como eu comprovar independência além disso.
- **Sem:** tela executável, captura, interação real, teste de teclado/leitor de tela. Todas as contagens de passos/cliques abaixo são **estimativas**. Todos os achados são **riscos plausíveis, hipóteses de fricção ou sugestões** — nenhum é defeito comprovado.
- **Dados:** nenhum PII/PHI/segredo no brief; uso apenas nomes sintéticos (Ana, Bruno, Júlia, Pedro, Helena).

## 2. Pontos positivos

- Resolve o NUX-C6 no lugar certo: quem monta o plano passa a ver restrições sem trocar de aba (estimativa: elimina 2–3 cliques e uma troca de contexto por consulta).
- O aviso fixo ("ainda não geram alerta automático… Confira antes de prescrever") acompanha o bloco — evita que o bloco seja lido como checagem do sistema (pergunta 1 bem endereçada).
- Não marca, não alerta, não bloqueia, não declara compatibilidade: escopo mínimo e honesto para esta fase, preserva a decisão profissional.
- Estado vazio com "Ausência de registro não significa ausência de restrição" — texto existente e adequado.
- Falha não trava o editor: a consulta não para por causa de rede.
- Mesma leitura/permissões da aba, sem permissão nova; reuso do diálogo de saída protege trabalho não salvo.
- Observação interna fora do bloco: reduz exposição desnecessária na tela de montagem.

## 3. Principais dificuldades e riscos

1. **Falsa sensação de completude** em três situações: falha de leitura, profissional sem permissão (vê só os próprios registros) e só itens "para conferir" — o bloco pode parecer "sem nada relevante".
2. **Item não conferido invisível:** a contagem "para conferir" sem conteúdo pode esconder um relato relevante do paciente (ex.: alergia grave enviada pelo portal).
3. **Lista longa empurrando o editor** para fora da primeira dobra.
4. **Ida e volta durante edição:** diálogo de saída pode forçar escolha entre perder trabalho ou não conferir.
5. **Dado desatualizado** após confirmar algo na aba e voltar ao plano.

## 4. Achados estruturados

### NUX-A1 — Estado vazio/falha não pode parecer "sem restrições"
- **Cenário:** 5 (falha de rede) e variação do 4 (Helena sem registros confirmados, mas com itens para conferir ou só inativos/rejeitados).
- **Objetivo:** Ana saber se pode confiar no que o bloco mostra antes de prescrever.
- **Comportamento proposto:** falha mostra "Não foi possível carregar as restrições agora." + "Tentar novamente"; sem registros mostra texto de ausência.
- **Dificuldade:** se a falha ocultar o aviso fixo, ou se o texto de vazio aparecer quando há itens para conferir, o profissional lê "sem restrições" e segue.
- **Tipo:** risco plausível que exige teste.
- **Evidência:** hipótese a partir do brief (o brief não detalha o conteúdo do bloco na falha nem o caso "só para conferir").
- **Impacto:** prescrição sem conferência de restrição existente.
- **Sugestão:** (a) na falha, manter visíveis o aviso fixo e o link "Abrir restrições", acrescentando "Confira a aba Restrições antes de prescrever."; (b) exibir "Nenhuma restrição registrada…" **somente** quando confirmadas + em reavaliação + para conferir = 0; (c) com lista vazia e N>0 para conferir, mostrar "Nenhuma restrição confirmada ou em reavaliação" + a contagem.
- **Aceite verificável:** testes de componente para 3 estados — falha (aviso + mensagem + "Tentar novamente" + link presentes; nenhum texto de ausência); 0 listados e 2 para conferir (texto de ausência ausente, contagem "2" presente); tudo zero (texto de ausência presente).
- **Prioridade:** P1. **Recomendação:** APROVAR.

### NUX-A2 — Profissional sem permissão pode achar que a lista é completa
- **Cenário:** 3 (Bruno, titular sem permissão, plano de Pedro).
- **Objetivo:** Bruno montar o plano sabendo que pode existir restrição registrada por outro profissional.
- **Comportamento proposto:** vê só o que registrou, com o texto "Você vê só os registros que fez…".
- **Dificuldade:** se Bruno não registrou nada, o bloco pode mostrar "Nenhuma restrição registrada" — enganoso para ele. A contagem "para conferir" também fica ambígua (dele ou de todos?).
- **Tipo:** risco plausível que exige teste.
- **Evidência:** brief define o texto, mas não o estado vazio nem a contagem para esse perfil.
- **Impacto:** Bruno prescreve sem saber de alergia confirmada por colega.
- **Sugestão:** para esse perfil, substituir o vazio por algo como "Você não registrou restrições para este paciente. Pode haver registros de outros profissionais que você não vê."; deixar explícito se a contagem cobre só os registros dele; manter o texto de permissão sempre visível (não só no vazio).
- **Aceite verificável:** teste com perfil sem permissão e zero registros próprios: não aparece "Nenhuma restrição registrada"; aparece o texto de escopo limitado; contagem coerente com a que a aba mostra para o mesmo perfil. Teste negativo de backend: registros de outros não vêm no payload (a confirmar pela engenharia).
- **Prioridade:** P1. **Recomendação:** APROVAR (texto final é decisão do proprietário).

### NUX-A3 — Contagem "para conferir" precisa dizer o que é e por que importa
- **Cenário:** 1 (Júlia, 2 informações do portal para conferir).
- **Objetivo:** Ana perceber que há relato do paciente ainda não revisado que pode mudar o plano.
- **Comportamento proposto:** apenas a contagem, com o mesmo número da aba.
- **Dificuldade:** número solto ("2 para conferir") tende a ser ignorado na correria; pode ser algo grave enviado pelo portal.
- **Tipo:** hipótese de fricção / risco plausível.
- **Evidência:** brief, cenário 1.
- **Impacto:** item relevante não conferido antes de prescrever.
- **Sugestão:** manter o recorte (não listar não conferidos, para não confundir com confirmados), mas rotular explicitamente — ex.: "2 informações para conferir (enviadas pelo portal ou ainda não revisadas). Elas não aparecem nesta lista." — com destaque textual (não só cor) e link da contagem levando direto ao grupo "Para conferir" da aba.
- **Aceite verificável:** com N>0, o texto da contagem contém a explicação de que não estão listados; o link abre a aba Restrições com o grupo "Para conferir" visível/focado; com N=0 a linha some (ou mostra "0", conforme decisão registrada).
- **Prioridade:** P2. **Recomendação:** APROVAR (recorte) / AVALIAR (texto e destino do link).

### NUX-A4 — Lista longa e posição do editor
- **Cenário:** variação do 1 (paciente com 8+ restrições confirmadas/em reavaliação).
- **Objetivo:** ver o essencial sem perder o editor da primeira dobra.
- **Comportamento proposto:** uma por linha, no topo, sem limite definido.
- **Dificuldade:** editor desce; em notebook, a nutricionista rola toda vez que abre o plano.
- **Tipo:** hipótese de fricção.
- **Evidência:** brief (pergunta 3 não define limite).
- **Impacto:** eficiência; não compromete a jornada.
- **Sugestão:** manter no topo (posição correta para quem prescreve); ordenar confirmadas antes de em reavaliação e, dentro, por gravidade decrescente; mostrar até ~5 linhas e "e mais X restrições — Abrir restrições". Não recolher o bloco por padrão (recolhido esconde justamente o que deveria ser visto).
- **Aceite verificável:** com 8 itens, aparecem 5 linhas ordenadas e a indicação "mais 3"; total exibido (5+3) igual ao da aba; bloco não inicia recolhido.
- **Prioridade:** P2. **Recomendação:** AVALIAR (limite exato é decisão do proprietário).

### NUX-A5 — Status e gravidade legíveis por linha, sem depender de cor
- **Cenário:** 1 (amendoim confirmada/grave; lactose em reavaliação).
- **Objetivo:** distinguir de relance confirmada × em reavaliação.
- **Comportamento proposto:** tipo, alimento e gravidade "como na aba".
- **Dificuldade:** o brief não diz se o status (confirmada/em reavaliação) aparece em cada linha; se for só por agrupamento ou cor, há confusão e falha de acessibilidade.
- **Tipo:** sugestão de melhoria.
- **Evidência:** hipótese.
- **Impacto:** clareza/acessibilidade.
- **Sugestão:** cada linha traz status em texto ("Confirmada" / "Em reavaliação") e gravidade em texto ("grave"); ícone/cor apenas como reforço.
- **Aceite verificável:** cada linha renderizada contém status e gravidade como texto; leitor de tela anuncia a linha completa (verificação por teclado/leitor fica para etapa B/C; não substituída por esta sugestão).
- **Prioridade:** P2. **Recomendação:** APROVAR.

### NUX-A6 — Ida às restrições durante alteração não salva
- **Cenário:** 2 (Ana editando sem salvar clica "Abrir restrições").
- **Objetivo:** conferir um detalhe sem perder trabalho e voltar rápido ao ponto onde estava.
- **Comportamento proposto:** aparece o diálogo de saída existente.
- **Dificuldade:** se o diálogo só oferece "descartar" ou "cancelar", Ana desiste de conferir ou perde a edição; na volta, não está claro se o editor reabre no mesmo ponto.
- **Tipo:** hipótese de fricção / risco de perda de trabalho.
- **Evidência:** brief não descreve opções do diálogo nem o retorno.
- **Impacto:** perda de trabalho ou consulta interrompida.
- **Sugestão:** confirmar que o diálogo oferece "Salvar e abrir" (se não oferecer, avaliar); na aba Restrições, atalho "Voltar ao plano". Alternativa futura: detalhe sem sair do plano (backlog, não nesta P4-1).
- **Aceite verificável:** teste E2E com plano alterado e não salvo → clique em "Abrir restrições" → diálogo aparece; "Cancelar" mantém alteração intacta; "Salvar e abrir" (se aprovado) salva e navega; nenhum caminho descarta edição sem confirmação explícita.
- **Prioridade:** P2. **Recomendação:** AVALIAR.

### NUX-A7 — Bloco desatualizado após agir na aba Restrições
- **Cenário:** variação do 1/2 (Ana confirma um item "para conferir" na aba e volta ao plano).
- **Objetivo:** bloco refletir o que ela acabou de confirmar.
- **Comportamento proposto:** não especificado.
- **Dificuldade:** se o bloco usar leitura em cache, contagem e lista ficam velhas e contradizem a aba.
- **Tipo:** risco plausível que exige teste.
- **Evidência:** hipótese.
- **Impacto:** confiança no bloco; conferência baseada em dado antigo.
- **Sugestão:** recarregar a leitura ao voltar à aba do plano (ou invalidar após confirmar/rejeitar).
- **Aceite verificável:** teste E2E: confirmar 1 de 2 itens para conferir, voltar ao plano → contagem "1" e nova linha confirmada, sem recarregar a página.
- **Prioridade:** P2. **Recomendação:** APROVAR.

### NUX-A8 — Nenhum sinal visual de "plano OK"
- **Cenário:** 4 (Helena sem registros) e 1.
- **Objetivo:** o bloco não sugerir conferência automática (pergunta 1).
- **Comportamento proposto:** aviso fixo, sem compatibilidade.
- **Dificuldade:** risco de, na implementação, surgir ícone verde, check ou estilo de "sucesso" no estado vazio — comunica "tudo certo".
- **Tipo:** risco plausível.
- **Evidência:** hipótese preventiva.
- **Impacto:** falsa segurança.
- **Sugestão:** estilo neutro/informativo em todos os estados; nenhum ícone de sucesso nem palavras como "compatível", "ok", "verificado".
- **Aceite verificável:** revisão do componente sem ícone de sucesso e sem esses termos; aviso fixo presente em todos os estados (carregando, vazio, lista, falha, sem permissão).
- **Prioridade:** P2. **Recomendação:** APROVAR.

### NUX-A9 — Bloco não pode vazar para saídas do plano
- **Cenário:** 1 (Ana gera/envia o plano de Júlia).
- **Objetivo:** bloco ser exclusivo da tela do profissional.
- **Comportamento proposto:** "não muda nada no portal".
- **Dificuldade:** o brief não cita impressão/PDF/exportação do plano.
- **Tipo:** risco plausível que exige teste.
- **Evidência:** hipótese.
- **Impacto:** exposição/confusão no documento entregue ao paciente.
- **Sugestão:** garantir que o bloco fica fora de impressão, PDF, exportação e envio.
- **Aceite verificável:** teste de snapshot/conteúdo do PDF/exportação sem o texto "Restrições alimentares" do bloco; teste de portal inalterado.
- **Prioridade:** P2. **Recomendação:** APROVAR.

### NUX-A10 — Textos do link, contagem e falha
- **Cenário:** 1 e 5.
- **Objetivo:** textos curtos e acionáveis (pergunta 4).
- **Observação:** "Abrir restrições" é adequado; "Ver todas as restrições" comunicaria melhor que a lista é parcial (preferência). Contagem: ver NUX-A3. Falha: o texto proposto é bom se acompanhado do complemento do NUX-A1.
- **Tipo:** preferência/sugestão.
- **Aceite verificável:** textos finais registrados no PR e iguais aos da tela.
- **Prioridade:** P3. **Recomendação:** AVALIAR.

### NUX-A11 — Preferências/aversões fora do bloco
- **Cenário:** variação do 1.
- **Observação:** excluir preferências está correto para esta fase (foco em segurança); ver aversões/preferências no editor ajudaria adesão, mas é escopo novo.
- **Tipo:** sugestão de melhoria.
- **Prioridade:** P3. **Recomendação:** BACKLOG (não implementar sem aprovação do proprietário).

## 5. Respostas às perguntas do brief

1. **Ajuda sem sugerir conferência automática?** Sim, desde que o aviso fixo esteja em **todos** os estados e não haja sinal visual de sucesso (NUX-A1, NUX-A8). O maior risco não é parecer checagem, e sim parecer **completo** quando não é (NUX-A1, NUX-A2).
2. **Confirmadas e em reavaliação na lista, só contagem de "para conferir"?** Recorte correto — separa validado de relato. Mas a contagem precisa de rótulo explícito e link direto ao grupo (NUX-A3), e cada linha precisa do status em texto (NUX-A5).
3. **Posição/tamanho/lista longa:** topo é a posição certa; limitar a ~5 linhas ordenadas por status e gravidade com "e mais X"; não recolher por padrão (NUX-A4).
4. **Textos:** link adequado; contagem precisa explicar que os itens não estão listados (NUX-A3); falha precisa do complemento "Confira a aba Restrições antes de prescrever." (NUX-A1/A10).
5. **O que falta nos cenários 2, 3 e 5:** cenário 2 — opções do diálogo, caminho de volta e atualização ao retornar (NUX-A6, NUX-A7); cenário 3 — estado vazio próprio e escopo da contagem para quem não tem permissão (NUX-A2); cenário 5 — aviso e link mantidos e nenhum texto de ausência na falha (NUX-A1).

## 6. Oportunidades de produtividade

- Estimativa: −2 a 3 cliques e −1 troca de aba por plano montado.
- Link da contagem direto ao grupo "Para conferir": −1 passo para revisar relatos do portal.
- Ordenação por gravidade: o mais crítico na primeira linha lida.
- Futuro (backlog): detalhe sem sair do plano, eliminando o diálogo de saída nesse caminho.

## 7. Perguntas de produto realmente necessárias

1. O diálogo de saída existente oferece "Salvar e sair"? Se não, entra na P4-1 ou vai para backlog?
2. Para quem não tem permissão, a contagem "para conferir" cobre só os registros dele, ou ele não vê esse grupo?
3. Paciente com apenas registros inativos/rejeitados: qual texto a aba mostra hoje? O bloco deve seguir o mesmo.
4. O plano tem impressão/PDF/exportação em que o bloco precise ser explicitamente excluído?

## 8. Conclusão

Proposta proporcional, honesta sobre o que não faz e que resolve o NUX-C6 no ponto em que a prescrição acontece. Recomendo seguir para a etapa B com as condições P1 **NUX-A1** (falha/vazio não podem parecer "sem restrições") e **NUX-A2** (estado e texto próprios para quem não tem permissão), mais os P2 aprovados (A5, A7, A8, A9) incorporados aos critérios de aceite. A3, A4, A6 e A10 dependem de decisão do proprietário; A11 vai para backlog.

Não aprovo merge, flags nem gates; este parecer não substitui revisão R4, de segurança ou clínica. Conclusões válidas apenas para o plano; necessário verificar com tela executável na etapa B.
