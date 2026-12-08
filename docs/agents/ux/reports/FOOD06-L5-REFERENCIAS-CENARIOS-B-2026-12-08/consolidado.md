# Consolidado — FOOD06 L5b: referências DRI na comparação de cenários (etapa B)

## Contexto e execução

- **Tela:** primeira versão utilizável do bloco "Comparar com referências DRI" dentro de "Comparar cenários" (editor do rascunho).
- **Modalidade:** um subagente do runtime com o papel `octaclin-nutricionista-ux`, capturas sintéticas (Playwright desktop e
  mobile, valores de referência fictícios) e código. Mesmo modelo do coordenador: **não independente**.
- **Paciente: N/A.** Cenários e referências existem só no editor do profissional; nada vai ao portal nem é gravado.
- **Limitações:** sem pessoas, leitor de tela real ou validação clínica do conteúdo das referências.

## Consolidação

| ID | Prioridade | Estado | Evidência / motivo |
| --- | --- | --- | --- |
| NUX-B-01 | P2 | **APLICADO** | Linha sem dados nas duas referências não repete o motivo; o resumo conta ("Faltam dados de alguns alimentos do plano em 21"). Playwright confere |
| NUX-B-02 | P2 | BACKLOG | Layout das colunas no celular é do painel M12-2, não da L5b; tratar junto do painel |
| NUX-B-03 | P2 | NÃO VERIFICADO | Provável indicador do `next dev` e link de salto em foco; não confirmado em build de produção nesta fatia. O axe do painel passou |
| NUX-B-04 | P2 | APLICADO (já existia) | Mudar resposta mostra "Percentuais de RDA/AI e posição no UL não exibidos: aplique a comparação."; Playwright confere |
| NUX-B-05 | P3 | BACKLOG | Os dois textos vêm de componentes compartilhados (ajuda M06 e T4a) |
| NUX-B-06 | P3 | NA | Os cenários são descartados ao trocar de paciente e de plano; as respostas DRI, ao trocar de plano. Os textos dizem o que vale para cada coisa |
| NUX-B-07 | P3 | BACKLOG | Texto da coluna é da M12-2 |

## Manifesto

| Item | Valor |
| --- | --- |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Evidência | Capturas do teste "L5b com o dia confirmado mostra % e UL por coluna…" (desktop e mobile), não versionadas |
| Execução | 2026-12-08, uma instância, 5 leituras, saída condensada em `nutricionista.md` |
| Paciente | N/A, justificado acima |
