# Brief — FOOD06 P4-1, etapa B: primeira interface utilizável das restrições no editor do plano

- **Etapa:** B (interface implementada na branch `claude/food06-p4-painel-editor`, sobre `main` `b4876b7a`). Flags desligadas;
  ninguém real usou. Cenários sintéticos. Sem capturas: o texto abaixo descreve o que os testes de navegador (desktop e celular,
  axe WCAG 2.2 AA) comprovam na tela.
- **Origem:** NUX-C6; etapa A em `docs/agents/ux/reports/FOOD06-P4-1-A-2026-12-04/`.

## O que a tela mostra

No topo da aba "Plano alimentar", acima do editor, um bloco com o título "Restrições alimentares" e, na mesma linha, o botão com
aparência de link "Abrir restrições". Logo abaixo, sempre, o aviso fixo em caixa neutra: "Estes registros ainda não geram alerta
automático no plano alimentar. Confira antes de prescrever." Sem ícones, sem cor de sucesso.

1. **Com restrições (Ana, com a permissão; paciente Júlia):** uma linha por restrição confirmada ou em reavaliação, no formato
   "Amendoim — Alergia alimentar · Gravidade: Grave · Confirmada". Escolha alimentar não mostra gravidade ("Carne vermelha —
   Escolha alimentar · Confirmada"). Ordem: confirmadas antes de em reavaliação; dentro, grave, moderada, leve, não informada.
   Até 5 linhas; depois, "E mais 2 restrições.". Sem observação interna, sem botões por linha.
2. **Para conferir:** em negrito, abaixo da lista: "2 informações para conferir. Elas não aparecem nesta lista." (singular: "1
   informação para conferir. Ela não aparece nesta lista."). O número é o mesmo do grupo "Para conferir (2)" da aba.
3. **Só para conferir:** "Nenhuma restrição confirmada ou em reavaliação." + a contagem. Nunca o texto de ausência.
4. **Nada registrado:** "Nenhuma restrição registrada. Ausência de registro não significa ausência de restrição." (o mesmo da aba).
5. **Sem a permissão clínica (Bruno):** sempre "Você vê só os registros que fez. Confirmar ou rejeitar restrições exige
   profissional com permissão clínica."; sem registros dele: "Você não registrou restrições para este paciente. Pode haver
   registros de outros profissionais que você não vê." Nunca "Nenhuma restrição registrada".
6. **Falha de leitura:** aviso fixo + "Não foi possível carregar as restrições agora. Confira a aba Restrições antes de
   prescrever." + botão "Tentar novamente" + "Abrir restrições". O editor continua utilizável.
7. **Abrir restrições:** troca para a aba "Restrições" (um clique), onde "Para conferir" é o primeiro grupo. Com o plano alterado e
   não salvo, passa pelo mesmo diálogo de saída das abas ("Salvar e sair" quando só o plano mudou).
8. **Ida e volta:** confirmar um item na aba e voltar ao plano mostra a lista e a contagem novas, sem recarregar a página.
9. **Impressão e celular:** o bloco não sai na impressão do plano; no celular não há rolagem horizontal.

## Mudanças em relação à etapa A

NUX-A1, A2, A4, A5, A7, A8 e A9 aplicados; A3 com texto aplicado e link direto ao grupo no BACKLOG; A6 coberto pelo diálogo
existente ("Voltar ao plano" no BACKLOG); A11 no BACKLOG.

## Perguntas aos revisores

1. Algum estado ainda pode ser lido como "sem restrições" ou como "o sistema conferiu"?
2. A linha de cada restrição e a contagem são claras e rápidas de ler antes de prescrever?
3. O limite de 5 linhas e "E mais N restrições." atrapalham?
4. Algo que impeça seguir para a etapa C?
