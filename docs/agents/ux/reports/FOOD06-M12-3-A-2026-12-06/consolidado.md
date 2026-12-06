# Consolidado — FOOD06 M12-3, etapa A (alternativa composta)

- **Etapa:** A, antes da web (M12-3b).
- **Modalidade:** um subagente do runtime com o papel `octaclin-nutricionista-ux` como prompt. Recebeu só o brief sintético e
  não chamou ferramentas.
- **Independência:** o subagente usa o mesmo modelo do coordenador, então a revisão **não é independente**.
- **Paciente:** N/A. O painel "Comparar cenários" é só do profissional e não muda nada no portal. O plano publicado continua
  passando pela publicação separada.
- **Limitações:**
  - sem tela, sem pessoas reais e sem leitor de tela (ATV-7);
  - todo achado de fricção é hipótese, exceto o NUX-01, que decorre das regras do brief.

## Decisão do proprietário (2026-12-06)

**NUX-01 (P1).** A proposta original combinava cenários prontos e mantinha os cenários de origem. Com o limite de 3, uma
combinação de 2 alterações já enchia o painel, e combinações de 3 ou 4 alterações não tinham como ser criadas.

**Decisão:** "Adicionar à alternativa".

- Nos diálogos "Simular alteração alimentar" e "Conferir inserção da receita", junto de "Adicionar como cenário", aparece
  "Adicionar à Alternativa N" para cada alternativa com menos de 4 alterações.
- A alternativa composta ocupa 1 vaga. O botão continua disponível com o painel cheio.
- Não há caixas de seleção nem "Combinar selecionados" no painel.
- A decisão amplia as duas entradas já aprovadas na M12-2 e não reabre o limite de 3 nem o desatualizar.

## Destino dos achados

| ID | Prior. | Destino |
| --- | --- | --- |
| NUX-01 | P1 | Resolvido pela decisão acima. Playwright: com o painel cheio, "Adicionar à Alternativa N" continua disponível |
| NUX-02 | P1 | Implementado: é a decisão |
| NUX-03 | P2 | Parcial. O cabeçalho da coluna lista as alterações numeradas abaixo de "Alternativa N", também no celular. Nome editável continua no BACKLOG (NUX-A-05) |
| NUX-04 | P2 | Parcial. A mensagem de conflito de uma composta diz que pelo menos uma das N alterações falhou e pede conferir os itens listados. Destacar qual falhou depende de o backend informar o índice: BACKLOG |
| NUX-05 | P2 | N/A com a decisão: não há combinação de origens desatualizadas. Toda alteração adicionada volta a alternativa a "Ainda não calculado" |
| NUX-06 | P2 | Coberto. Aplicar exige resultado fresco (`rascunhoId:revisão:ativação`) e envia o fingerprint calculado. O backend recalcula sob lock e recusa com 409 se mudou. A lista exibida e a enviada vêm do mesmo `alteracoes[]`; o Playwright confere a ordem |
| NUX-07 | P2 | BACKLOG. O literal mantém o formato da M12-2 (peso em gramas). Base, estado e medida caseira no literal valem também para cenários de uma alteração |
| NUX-08 | P3 | Parcial. A mensagem de sucesso diz quantas alterações foram gravadas juntas e que as demais ficaram desatualizadas |
| NUX-09 | P3 | N/A com a decisão: não há seleção no painel |

Perguntas do parecer:

- **Desfazer aplicação:** não existe. Aplicar é explícito, com o número de alterações no rótulo, e a publicação continua
  separada.
- **Refeições diferentes:** podem entrar na mesma alternativa. O literal sempre começa pela refeição.
