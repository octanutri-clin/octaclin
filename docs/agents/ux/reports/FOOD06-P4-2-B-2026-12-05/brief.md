# Brief — FOOD06 P4-2b, etapa B: conferência das restrições ao publicar o plano

- **Etapa:** B (interface implementada na branch `claude/food06-p4-2b-conferencia-web`, sobre `main` `c5ee57ed`, que já tem o
  backend da P4-2a). Flags desligadas; ninguém real usou. Cenários sintéticos. Sem capturas: o texto abaixo descreve o que os
  testes de navegador (desktop e celular, axe WCAG 2.2 AA) comprovam na tela.
- **Origem:** decisões do proprietário de 2026-12-04 ("na publicação", "bloquear publicação" sem a permissão clínica, escolhas como
  linha informativa); etapa A em `docs/agents/ux/reports/FOOD06-P4-2-A-2026-12-04/`.

## O que a tela mostra

Com a área de restrições ligada, o botão "Publicar" do editor do plano (que só habilita com o rascunho salvo e revisado) abre um
diálogo "Conferir restrições antes de publicar", com a descrição fixa: "O sistema não comparou este plano com as restrições abaixo.
A conferência é sua." Com a área desligada, publicar continua como antes, sem diálogo.

1. **Com restrições clínicas (Ana, com a permissão; paciente Júlia):** seção "Restrições clínicas confirmadas", uma linha por
   restrição clínica confirmada ativa ou em reavaliação, graves primeiro: "Amendoim — Alergia alimentar · Gravidade: Grave ·
   Confirmada"; quando o paciente não soube classificar: "Leite — Tipo não informado pelo paciente · Em reavaliação" (sem gravidade).
   Sem limite de linhas, sem observação.
2. **Escolhas:** seção "Escolhas alimentares registradas (informativo)": "Carne vermelha — Escolha alimentar · Confirmada". Não
   exigem marcação.
3. **Para conferir:** "2 informações aguardam conferência na aba Restrições. Elas não aparecem nesta lista e não entram nesta
   marcação."
4. **Marcação:** caixa "Conferi este plano em relação às restrições acima". Enquanto desmarcada, o botão "Publicar plano" fica
   desabilitado e, acima dele, aparece "Marque a conferência para publicar." (também ligado ao botão como descrição acessível).
   Botão secundário "Voltar ao plano" (e Esc) fecha sem publicar.
5. **Sem restrição clínica:** "Não há restrições clínicas confirmadas para conferir. Confira também a aba Restrições se tiver
   dúvida." Escolhas, se houver, aparecem; sem caixa; "Publicar plano" habilitado.
6. **Lista mudou entre abrir e publicar (outra pessoa confirmou algo):** o servidor recusa; o diálogo continua aberto com "As
   restrições do paciente mudaram desde a sua conferência. Confira a lista atual; os itens novos ou alterados estão destacados.";
   cada item novo ou alterado tem fundo de alerta e a etiqueta "Nova desde a última conferência" ou "Alterada desde a última
   conferência"; a caixa volta desmarcada. O rascunho não é perdido nem marcado como conflito.
7. **Sem a permissão clínica e com restrição clínica de outra pessoa (Bruno):** "Há restrições registradas que você não vê. Peça a
   quem tem a permissão clínica para conferir e publicar." Sem lista, sem caixa, sem botão de publicar; só "Voltar ao plano".
8. **Falha de leitura:** "Não foi possível carregar as restrições agora. O plano não foi publicado." + "Tentar de novo", que relê
   só as restrições.
9. **Celular:** sem rolagem horizontal; mesmo conteúdo.

## Mudanças em relação à etapa A

NUX-A1 (bloquear sem a permissão), A2 (conferência na publicação, não no simulador), A3 (destaque do que mudou), A5 (situação em
texto), A6 (falha com "Tentar de novo" só das restrições), A7 (para conferir explicado), A8 (texto "não comparou"), A9 (escolhas
informativas), A10 (motivo do botão desabilitado). A4 (ingredientes da receita) fica para a P4-2c.

## Perguntas aos revisores

1. Algum estado pode ser lido como "o sistema conferiu" ou "o plano está seguro"?
2. A marcação única para toda a lista é suficiente, ou induz a marcar sem ler? O texto da caixa é claro?
3. O destaque do que mudou e a mensagem depois da recusa são claros?
4. O bloqueio sem a permissão diz o que fazer?
5. Algo que impeça seguir para a etapa C?
