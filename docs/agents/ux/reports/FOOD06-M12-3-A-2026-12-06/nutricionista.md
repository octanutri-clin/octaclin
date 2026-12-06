<!-- Parecer transcrito do subagente (papel octaclin-nutricionista-ux), sem edição de conteúdo. -->

# NUX: FOOD06 M12-3, etapa A (alternativa composta no "Comparar cenários")

## Contexto e limitações
- **Etapa:** A, antes de implementar a web.
- **Entrada recebida:** só o brief sintético. Não li arquivos, não vi telas nem rodei ferramentas.
- **Modalidade:** avaliei só o plano. Uso o mesmo modelo do coordenador, então esta revisão não é independente.
- **Limitação:** sem tela, não há contagem real de cliques. Todo achado de fricção é hipótese, exceto o NUX-01, que sai direto das regras do brief.
- **Natureza:** avaliação de produto feita por uma persona fictícia. Não é validação clínica, R4 ou pesquisa com pessoas.
- **Dados:** o brief não traz PII, PHI nem segredos.
- **Cenários que usei:**
  - (a) Ana, autônoma e experiente, ajustando o plano entre consultas.
  - (b) Profissional iniciante numa clínica com equipe, que confere tudo antes de aplicar.
  - (c) Atendimento online, com o profissional só no celular.

## Pontos positivos
- Gravar tudo ou nada protege o rascunho contra um "almoço meio leve".
- Mostrar cada alteração numa linha, com antes → depois e a refeição, é a forma certa. O rótulo "Combinação de 2 alterações" ajuda a ler a lista rápido.
- O botão de aplicar diz quantas alterações entram, e a mensagem de sucesso repete o número. Isso dá confiança.
- As recusas explicam o motivo, e o limite cheio é dito na tela.
- Reaproveita o painel, a tabela e o fluxo de desatualizar e de conflito da M12-2, sem tela nova.
- Não poder alterar o mesmo item duas vezes evita a dúvida "qual valor ficou valendo".

## Principais dificuldades e riscos
1. **O limite de 3 inviabiliza a proposta (defeito).** Combinar pede cenários de origem já no painel, e eles continuam ocupando vagas.
   - Uma combinação de 2 alterações usa 2 + 1 = 3 vagas. O painel enche e a situação do brief ("frente a outras opções isoladas") não cabe mais.
   - Uma combinação de 3 alterações exigiria 4 vagas, e uma de 4 exigiria 5. Pela interface, nunca daria para criá-las, embora o backend aceite até 4.
2. **Muitos passos para uma intenção simples.** Ana pensa "almoço mais leve: arroz 100 g e óleo 5 g". O fluxo pede:
   - abrir o diálogo, alterar o arroz e salvar como cenário;
   - repetir tudo para o óleo;
   - marcar as duas caixas e clicar em "Combinar";
   - se quiser vaga para outra opção, remover os cenários de origem.
3. **Cabeçalho genérico na tabela.** "Alternativa 3" na coluna obriga a lembrar o que é cada uma. No celular, onde se vê uma alternativa por vez, isso piora.
4. **Mensagem de conflito vaga.** "Alguma das alterações" não diz qual corrigir, então a retomada fica no escuro.
5. **Sem regra para origens desatualizadas ou em conflito.** O brief não diz se dá para combinar cenários nesse estado, nem o que a combinação herda deles.
6. **Base da porção pode ficar ambígua.** "Arroz 150 g → 100 g" sem dizer se é cozido ou cru, nem a medida caseira, deixa margem a erro de base.

## Achados

| ID | Cenário sintético | Objetivo | Comportamento proposto | Dificuldade | Tipo | Impacto | Sugestão | Aceite verificável | Prior. |
|---|---|---|---|---|---|---|---|---|---|
| NUX-01 | (a) Ana quer comparar "almoço mais leve" com uma troca isolada de outro alimento | Comparar a combinação com opções isoladas | As origens continuam no painel e contam no limite de 3 | A combinação de 2 enche o painel. Combinações de 3 ou 4 alterações não têm como ser criadas pela interface | Defeito comprovado pela regra do brief | Jornada essencial bloqueada. Capacidade do backend fica inacessível | Dar um caminho de montagem que não exija origens ocupando vagas (ver NUX-02). Ou oferecer ao combinar a opção "Substituir os cenários de origem pela combinação", com o padrão decidido pelo proprietário | Com o painel vazio, montar uma alternativa de 4 alterações e ainda ter 2 vagas livres. Com o painel em 2/3, montar uma combinação de 2 sem remover nada | P1 |
| NUX-02 | (a) A intenção já nasce composta | Montar a combinação direto | Só dá para combinar a partir do painel | Passos repetidos e a ordem do fluxo é inversa à intenção | Hipótese de fricção | Lentidão em consulta | Nos diálogos, junto de "Adicionar como cenário", pôr "Adicionar à Alternativa N…", só para alternativas com menos de 4 alterações. Na lista, cada alternativa ganha "Adicionar alteração", que abre o mesmo diálogo. Isso amplia as entradas aprovadas sem reabrir a decisão; precisa de aprovação do proprietário | Criar a combinação arroz + óleo usando só os diálogos, ocupando 1 vaga | P1 |
| NUX-03 | (c) No celular, alternando entre colunas | Saber o que é cada coluna sem voltar à lista | O cabeçalho mostra só "Alternativa N" | Exige memória e aumenta o risco de confundir alternativas | Hipótese de fricção | Clareza e confiança | Pôr um resumo curto no cabeçalho, por exemplo "Alt. 3 · Arroz 150→100 g + Óleo 10→5 g", ou "+1 alteração" se não couber. Opcional: permitir renomear ("almoço mais leve") | O cabeçalho da coluna identifica as alterações sem abrir a lista, também em 360 px | P2 |
| NUX-04 | (b) Conflito: o óleo foi removido do rascunho | Corrigir e retomar | A mensagem diz "alguma das alterações" | Não diz qual falhou | Sugestão de melhoria | Retrabalho | Marcar a linha que falhou, por exemplo "Óleo sintético: item não está mais no rascunho", e oferecer "Remover esta alteração" para manter as demais. Depende de o backend informar o índice da falha (ver perguntas) | Num conflito, a linha que falhou fica destacada e a correção não exige recriar a alternativa | P2 |
| NUX-05 | (b) Combinar origens desatualizadas ou em conflito | Evitar uma combinação calculada sobre base velha | Não definido | Estado ambíguo | Risco plausível que exige teste | Comparar com números errados | Bloquear a caixa nessas origens, com o motivo na tela ("Recalcule antes de combinar"), ou criar a combinação já como "precisa recalcular" | Teste: uma origem desatualizada não gera combinação calculada | P2 |
| NUX-06 | (a) Aplicar a Alternativa 3 depois de editar o rascunho em outra aba | Aplicar exatamente o que foi visto | O fluxo de desatualizar existe | Risco de aplicar sobre outra versão ou com números velhos | Risco plausível que exige teste | Rascunho diferente do comparado | Amarrar a aplicação à versão do rascunho e ao cálculo exibidos. Se a versão divergir, recusar com "Recalcule antes de aplicar". O texto do botão deve vir da mesma lista que será gravada | Teste e2e: com rascunho alterado entre a comparação e a aplicação, nada é gravado e o motivo aparece. Teste: as linhas exibidas são iguais às gravadas, na mesma ordem | P2 |
| NUX-07 | (b) Porções em gramas | Não confundir preparo com consumo nem cru com cozido | A linha mostra "150 g → 100 g" | Base ou estado omitidos | Risco plausível que exige teste | Erro de porção | Repetir na linha a mesma base, estado e medida caseira do editor, por exemplo "Arroz sintético cozido 150 g (3 col.) → 100 g (2 col.)" | Texto da linha igual ao do editor para o mesmo item | P2 |
| NUX-08 | (a) Depois de aplicar a combinação | Entender o que aconteceu com os outros cenários | Desatualizar "como hoje" | Origens e alternativas restantes ficam desatualizadas sem explicação | Sugestão de melhoria | Clareza | A mensagem de sucesso diz "2 alterações aplicadas; os demais cenários foram marcados para recalcular" e oferece "Recalcular todos" | A mensagem pós-aplicação cita os cenários afetados | P3 |
| NUX-09 | (c) Seleção no celular | Achar "Combinar selecionados" | O botão aparece com 2 a 4 caixas marcadas | O botão pode ficar fora da tela, e a seleção pode sumir ao recalcular | Hipótese de fricção | Eficiência e acessibilidade | Barra fixa "2 selecionados · Combinar". Manter a seleção ao recalcular. Mostrar o motivo quando o botão estiver indisponível, não só desabilitá-lo | Em 360 px, o botão fica visível sem rolar. A seleção sobrevive a "Recalcular" | P3 |

## Oportunidades de produtividade
- Montagem direta pelos diálogos (NUX-02) é o maior ganho: uma vaga ocupada e menos passos.
- "Duplicar alternativa e ajustar", por exemplo arroz 100 g + óleo 5 g contra arroz 120 g + óleo 5 g. Fica para o backlog, não para esta entrega.
- Um resumo curto no cabeçalho (NUX-03) elimina idas e voltas à lista.
- Não sugiro reordenar alterações. O backend já impede repetir o mesmo item, então a ordem quase não muda o resultado.

## Perguntas de produto
1. As origens devem mesmo contar no limite depois de combinar? Se sim, como se chega a 3 ou 4 alterações?
2. O backend informa qual alteração falhou num conflito (índice ou item)?
3. Pode combinar alterações de refeições diferentes? Se pode, a linha deve sempre mostrar a refeição, como no exemplo.
4. Existe como desfazer uma aplicação no rascunho? Isso define quanto a confirmação de aplicar precisa pesar.
5. Renomear a alternativa entra no escopo ou vai para o backlog?

## Respostas às perguntas do brief
1. **Combinar cenários prontos ou "Adicionar a uma combinação" nos diálogos?** Combinar é útil para quem já testou opções isoladas e quer juntá-las. Como caminho único, falha pelo limite (NUX-01). Recomendo os dois caminhos, com o principal sendo adicionar a uma alternativa existente pelos diálogos (NUX-02).
2. **Manter as origens ajuda ou atrapalha?** Ajuda comparar isolado com combinado, mas com limite de 3 atrapalha mais do que ajuda. Sugestão: perguntar ao combinar ("Manter origens" ou "Substituir pela combinação") ou criar direto, sem origens.
3. **O texto e a ordem bastam?** Na lista, quase. Faltam base e estado da porção (NUX-07). Na tabela e no celular, não bastam (NUX-03).
4. **Risco de aplicar algo diferente do visto?** Sim, em três situações:
   - rascunho alterado entre comparar e aplicar (NUX-06);
   - combinação feita a partir de origens desatualizadas (NUX-05);
   - texto exibido gerado por uma fonte diferente do que é gravado (NUX-06).
   O tudo ou nada cobre a aplicação parcial, mas não esses casos.

## Conclusão
A direção é boa: lista explícita, tudo ou nada e motivos na tela. Mas, do jeito que está, a proposta tem uma inconsistência que bloqueia a jornada. O limite de 3, somado às origens que continuam no painel, deixa combinações de 3 ou 4 alterações inalcançáveis e esgota o painel já na primeira combinação de 2 (NUX-01, P1). Antes de implementar, recomendo que o proprietário decida entre montagem direta pelos diálogos e substituição das origens ao combinar. O resto (P2/P3) cabe em textos e testes. Não aprovo merge, deploy nem flags. Mudanças de produto ficam com o proprietário.
