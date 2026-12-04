# Relatório NUX — FOOD06 P4-1, etapa B (restrições no editor do plano)

## 1. Contexto e limitações

- **Persona:** `octaclin-nutricionista-ux`, perspectiva simulada de nutricionista clínico brasileiro fictício. Não é validação clínica, jurídica, normativa nem revisão R4.
- **Etapa:** B (primeira interface utilizável).
- **Versão avaliada:** branch `claude/food06-p4-painel-editor` sobre `main` `b4876b7a` (commit exato da branch não informado no brief).
- **Entradas recebidas:** somente o `brief.md` sintético e as instruções do papel. Não li código, relatórios da etapa A nem parecer da outra persona.
- **Modalidade:** simulação sequencial a partir da descrição textual; **sem screenshot e sem interação real**. As afirmações do brief sobre testes de navegador e axe WCAG 2.2 AA são declarações do coordenador, não verificadas por mim; axe não prova uso por teclado/leitor de tela.
- **Execução:** subagente separado, com acesso apenas ao brief; não usei ferramentas além da leitura dos dois arquivos indicados.
- **Paciente:** N/A para esta persona (bloco interno do profissional; não sai na impressão). Efeito indireto no paciente (erro de prescrição) é considerado abaixo.
- **Cenários de atendimento simulados:** Ana (experiente, clínica com equipe, com permissão clínica) atendendo Júlia; Bruno (iniciante, sem permissão clínica); atendimento online com plano em edição.

## 2. Pontos positivos

- Aviso fixo neutro ("ainda não geram alerta automático… Confira antes de prescrever") presente em todos os estados, sem ícone nem cor de sucesso — evita leitura de "o sistema conferiu".
- Tratamento honesto da ausência: "Ausência de registro não significa ausência de restrição." e, para Bruno, nunca "Nenhuma restrição registrada", com explicação de que podem existir registros de outros profissionais. Muito bom para clínicas com equipe.
- Falha de leitura não bloqueia o editor e dá orientação de ação concreta ("Confira a aba Restrições", "Tentar novamente").
- Linha da restrição com ordem previsível (alimento — tipo · gravidade · status) e gravidade oculta em escolha alimentar, evitando ruído.
- Contagem "Para conferir" idêntica à da aba e explícita de que esses itens não aparecem na lista.
- Ida e volta atualiza sem recarregar; "Abrir restrições" reaproveita o diálogo de saída existente, sem perda silenciosa do plano.
- Não sai na impressão; sem rolagem horizontal no celular.

## 3. Principais dificuldades e riscos

1. O limite de 5 linhas combinado com a ordenação "status primeiro" pode esconder uma alergia grave em reavaliação atrás de restrições confirmadas de menor risco (NUX-B1).
2. "E mais N restrições." informa que há mais, mas não diz o quê nem dá acesso direto (NUX-B2).
3. No estado "só para conferir", a frase começa com "Nenhuma restrição…", que em leitura rápida pode ser lida como ausência (NUX-B3).
4. Estado de carregamento não descrito; se houver um instante com texto de ausência antes dos dados, o risco é análogo (NUX-B4).

## 4. Achados estruturados

### NUX-B1 — Restrição grave em reavaliação pode ficar oculta pelo limite de 5
- **Cenário sintético:** Ana abre o plano de Júlia, que tem 5 restrições confirmadas (3 escolhas alimentares, 1 intolerância leve, 1 alergia moderada) e "Camarão — Alergia alimentar · Gravidade: Grave · Em reavaliação".
- **Objetivo:** ver de relance os itens de maior risco antes de prescrever.
- **Comportamento proposto:** confirmadas antes de em reavaliação; dentro, por gravidade; até 5 linhas + "E mais 1 restrição.".
- **Dificuldade:** a alergia grave em reavaliação vai para a 6ª posição e não aparece; escolhas alimentares confirmadas ocupam espaço à frente dela.
- **Tipo:** risco plausível que exige teste.
- **Evidência:** dedução direta das regras de ordenação e limite descritas no brief (itens 1); não observei tela.
- **Impacto:** compromete a jornada essencial de conferir restrições antes de prescrever; somado ao "sem alerta automático", aumenta chance de omissão.
- **Sugestão (decisão do proprietário):** priorizar risco antes do status — ex.: (1) gravidade grave em qualquer status, (2) alergia/intolerância, (3) demais, (4) escolha alimentar por último; ou nunca truncar itens graves (limite de 5 aplica-se só aos demais / sempre exibir todos os graves).
- **Aceite verificável:** teste de navegador com ≥6 restrições, sendo uma "Grave · Em reavaliação" e cinco confirmadas não graves: a linha grave aparece visível no bloco sem nenhuma ação.
- **Prioridade:** P1. **Recomendação:** AVALIAR (resolver ou justificar antes da etapa C).

### NUX-B2 — "E mais N restrições." não diz o que foi omitido nem leva a ele
- **Cenário sintético:** Bruno (iniciante) atende Júlia, com 7 restrições; lê "E mais 2 restrições.".
- **Objetivo:** saber se os itens ocultos importam para o plano atual.
- **Comportamento proposto:** texto simples; único caminho é "Abrir restrições" no topo do bloco.
- **Dificuldade:** precisa sair do editor (possivelmente passando pelo diálogo de salvar) só para ver 2 itens; em atendimento rápido, provavelmente não vai.
- **Tipo:** hipótese de fricção.
- **Evidência:** brief, itens 1 e 7.
- **Impacto:** profissional deixa de olhar itens ocultos; conferência incompleta.
- **Sugestão:** pelo menos um destes: expandir no lugar ("Mostrar todas") sem sair do editor; ou qualificar o texto ("E mais 2 restrições (nenhuma grave)." / "(1 grave)").
- **Aceite verificável:** com 7 restrições, o profissional vê as 7 sem trocar de aba, ou o texto do excedente informa quantas das ocultas são graves.
- **Prioridade:** P2. **Recomendação:** AVALIAR (a versão "qualificar o texto" é barata; expansão pode ir para BACKLOG se NUX-B1 for resolvido).

### NUX-B3 — Estado "só para conferir" começa com "Nenhuma restrição"
- **Cenário sintético:** Ana, agenda cheia, abre plano de paciente com 1 informação para conferir e nenhuma restrição confirmada.
- **Objetivo:** perceber em menos de 2 segundos que existe algo a verificar.
- **Comportamento proposto:** "Nenhuma restrição confirmada ou em reavaliação." + "1 informação para conferir. Ela não aparece nesta lista." (negrito).
- **Dificuldade:** leitura rápida pode parar em "Nenhuma restrição…"; o texto não é o de ausência, mas começa igual.
- **Tipo:** hipótese de fricção / risco de leitura errada.
- **Evidência:** brief, itens 2 e 3.
- **Impacto:** risco de leitura "sem restrições" — exatamente o risco da pergunta 1.
- **Sugestão:** neste estado, mostrar a contagem primeiro — ex.: "1 informação para conferir (não aparece nesta lista). Nenhuma restrição confirmada ou em reavaliação ainda." — ou trocar por "Ainda não há restrições confirmadas ou em reavaliação.".
- **Aceite verificável:** neste estado, a primeira linha visível do bloco, depois do aviso fixo, é a contagem "para conferir"; nenhuma linha começa com "Nenhuma restrição".
- **Prioridade:** P2. **Recomendação:** APROVAR (mudança só de texto/ordem).

### NUX-B4 — Estado de carregamento não descrito
- **Cenário sintético:** atendimento online com conexão lenta no celular.
- **Objetivo:** não ver um estado transitório que pareça "sem restrições".
- **Comportamento proposto:** não descrito no brief.
- **Dificuldade:** se o bloco exibir o texto de ausência (ou lista vazia) antes da resposta, ou após "Tentar novamente", o profissional pode decidir com base num estado falso.
- **Tipo:** risco plausível que exige teste.
- **Evidência:** lacuna do brief; não afirmo que existe defeito.
- **Impacto:** leitura errada de ausência em situação transitória.
- **Sugestão:** estado de carregamento explícito ("Carregando restrições…"), nunca usando texto de ausência/"nenhuma".
- **Aceite verificável:** teste com resposta atrasada (carga inicial e "Tentar novamente") confirma que nenhum texto de ausência ou "Nenhuma restrição…" aparece antes da resposta.
- **Prioridade:** P2. **Recomendação:** APROVAR (teste e, se necessário, ajuste).

### NUX-B5 — "Confirmada" pode ser lida como verificação do sistema
- **Cenário sintético:** Bruno (iniciante) lê "Amendoim — Alergia alimentar · Gravidade: Grave · Confirmada".
- **Objetivo:** entender quem confirmou.
- **Comportamento proposto:** status sem autoria.
- **Dificuldade:** o aviso fixo ajuda, mas "Confirmada" isolada pode soar como validação automática.
- **Tipo:** hipótese de fricção.
- **Evidência:** brief, item 1.
- **Impacto:** baixo, mitigado pelo aviso fixo.
- **Sugestão:** manter, ou usar "Confirmada por profissional" se couber sem quebrar a linha no celular. Não sugiro mostrar nome de quem confirmou neste bloco.
- **Aceite verificável:** se adotado, o texto do status contém "por profissional" e a linha segue sem rolagem horizontal em 360 px.
- **Prioridade:** P3. **Recomendação:** BACKLOG.

### NUX-B6 — Atualização da contagem ao voltar: anúncio para tecnologias assistivas não garantido
- **Cenário sintético:** profissional com leitor de tela confirma item na aba e volta ao plano.
- **Comportamento proposto:** lista e contagem mudam sem recarregar (item 8).
- **Tipo:** risco plausível que exige teste (axe não cobre).
- **Sugestão:** verificar se foco/anúncio fazem sentido ao voltar (não é preciso criar alerta sonoro; basta que o foco caia em lugar previsível e o conteúdo novo seja lido).
- **Aceite verificável:** roteiro manual com teclado e leitor de tela confirma que, ao voltar, a contagem atualizada é alcançável e lida sem procurar pela página.
- **Prioridade:** P3. **Recomendação:** BACKLOG (ou registrar como limitação na etapa C).

## 5. Oportunidades de produtividade (sem escopo novo)

- Resolver NUX-B1/B2 com priorização por risco e qualificação do excedente reduz a necessidade de sair do editor na maioria das consultas, diminuindo também o uso do diálogo "Salvar e sair" (cujo "Voltar ao plano" já está no BACKLOG).
- O "link direto ao grupo Para conferir" (BACKLOG desde A3) continua sendo o atalho de maior retorno quando há contagem > 0; como "Para conferir" já é o primeiro grupo da aba, o custo atual é aceitável.

## 6. Respostas às perguntas do brief

1. **Algum estado pode ser lido como "sem restrições" ou "o sistema conferiu"?** Majoritariamente não — aviso fixo e textos de ausência/Bruno estão bem resolvidos. Restam: estado "só para conferir" começando com "Nenhuma restrição…" (NUX-B3, P2); estado de carregamento não descrito (NUX-B4, P2); e o truncamento pode esconder um item grave, o que não é ler "sem restrições", mas é deixar de ver uma restrição (NUX-B1, P1). "Confirmada" tem risco baixo de leitura como verificação do sistema (NUX-B5, P3).
2. **A linha e a contagem são claras e rápidas?** Sim. O formato "Alimento — Tipo · Gravidade · Status" é escaneável e a contagem em negrito com "não aparecem nesta lista" é clara. O ponto fraco é a ordem, não o formato.
3. **O limite de 5 e "E mais N restrições." atrapalham?** O limite em si é razoável para não empurrar o editor; o problema é o que ele pode esconder (NUX-B1) e o excedente sem qualificação nem acesso direto (NUX-B2).
4. **Algo impede seguir para a etapa C?** Nenhum defeito comprovado pela minha perspectiva. Recomendo que NUX-B1 seja resolvido ou explicitamente aceito pelo proprietário com justificativa antes de fechar a C, e que o teste de NUX-B4 seja feito. NUX-B3 é ajuste barato de texto. Os demais podem seguir em paralelo ou para BACKLOG.

## 7. Conclusão

A interface atende bem ao objetivo central: deixa claro que os registros não geram alerta e não confunde ausência de registro com ausência de restrição. Pode seguir para a etapa C com as condições: **P1 — NUX-B1** (ordenação/truncamento podem ocultar item grave em reavaliação); **P2 — NUX-B3, NUX-B4, NUX-B2**; **P3 — NUX-B5, NUX-B6** (BACKLOG). Conclusões limitadas à descrição textual; sem observação de tela nem interação real.
