# Consolidado — FOOD06 NUX-01: cenários entre abas (etapa B)

## Contexto e execução

- **Origem:** NUX-01 da revisão A da L3 (`../FOOD06-L3-SAIDA-CENARIOS-A-2026-12-07/consolidado.md`). O proprietário aprovou em
  2026-12-08 a recomendação: manter os cenários ao trocar de aba do mesmo paciente e do mesmo rascunho, sem o resultado antigo.
  Isso muda em parte a decisão da M12 etapa A (descartar ao sair): sair do paciente, trocar de plano ou fechar a página continuam
  descartando, com confirmação.
- **Branch:** `claude/food06-nux01-cenarios-entre-abas`, empilhada na L3 (#667) e na L4 (#666).
- **Modalidade:** um subagente do runtime com o papel `.codex/agents/octaclin-nutricionista-ux.toml`, só com o brief. Usa o
  mesmo modelo do coordenador, então **não é independente**. Avaliou o comportamento descrito, que já estava implementado e testado.
- **Paciente: N/A.** Cenários existem só no editor do profissional. Nada é gravado e nada muda no portal.
- **Limitações:** sem pessoas reais, sem leitor de tela real e sem validação clínica.

## Consolidação

| ID | Prioridade | Estado | Motivo |
| --- | --- | --- | --- |
| NUX-01 | P2 | APROVAR (aplicado e testado) | Na troca de aba, "Salvar rascunho e sair" mantém os cenários, e só "Sair sem salvar" os descarta. O texto passou a ser "Se sair sem salvar, os cenários não aplicados também serão descartados." Ao sair do paciente, os dois caminhos continuam descartando, com o texto da L3. Há Playwright para os dois caminhos, e a mutação que descarta ao salvar derruba o teste |
| NUX-02 | P2 | JÁ COBERTO em parte | O painel já tem uma ação única, "Comparar cenários", que calcula todos de uma vez. Uma nota explicando por que o resultado sumiu fica no BACKLOG |
| NUX-03 | P2 | SEM AÇÃO nesta PR | A comparação é calculada pelo backend a partir do rascunho salvo a cada pedido, e não há cache no navegador. A conferência de restrições fica no fluxo de publicação (P4-2), fora da comparação |
| NUX-04 | P2 | BACKLOG | Selo de cenários guardados na aba "Plano alimentar" |
| NUX-05 | P3 | BACKLOG | Texto do diálogo mais curto e quantificado |
| NUX-06 | P3 | BACKLOG | Sessão expirada: os cenários estão só em memória e se perdem ao entrar de novo. Comunicar isso ainda não foi definido |

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `b3942d197ad7ca2ed89297c3c08134e52678b263cdc3ca9bd0a701eacb31aa16` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Execução | 2026-12-08, uma instância, 2 leituras, saída condensada em `nutricionista.md` |
| Paciente | N/A, justificado acima |
