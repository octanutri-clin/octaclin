# Briefing: auditoria R4 independente das fases iniciais do FOOD06, M01 a M11 (Codex)

Preparado em 2026-12-08 por Claude Code. Revisão **somente leitura** sobre a `main`, só com dados sintéticos. Registre os achados
como P0 a P3, com arquivo:linha, e entregue `.md` + `.json`, no mesmo formato das auditorias anteriores. Não altere produto, não
faça commit nem comentário no GitHub, não faça deploy e não acesse banco externo.

## Por que

As revisões independentes de hoje cobriram restrições, P4, cenários (M12) e BFF:

- `tasks/food06-m12-3a-revisao-codex-2026-12-08.md`
- `tasks/food06-auditoria-r4-codex-restante-2026-12-08.md`

As superfícies R4 das fases anteriores tiveram só revisão do mesmo modelo que as implementou. Elas gravam ou mostram dados
clínicos derivados, como análises factuais, prévias, relatório e histórico.

## Fontes de contrato

| Superfície | Documentos em `tasks/` |
| --- | --- |
| Registros factuais | `food06-api-registros-factuais.md`, `food06-persistencia-factual.md`, `food06-construtor-registro-factual.md`, `food06-handoff-registro-factual.md` |
| Contexto confirmado | `food06-contexto-confirmado.md` |
| Relatório e histórico | `food06-contexto-historico-relatorio.md`, `food06-m08-relatorio.md`, `food06-m10-historico.md` |
| Prévias M04 | `food06-api-previa-micronutrientes.md`, `food06-api-previa-receitas.md` |
| Contribuições | `food06-api-contribuicoes.md` |
| Catálogo M11 | `food06-m11-api-catalogo.md`, `food06-m11-bff-catalogo.md`, `food06-m11-consulta-catalogo.md` |
| Rastreabilidade | `food06-m01-rastreabilidade-fontes.md`, `food06-m01-revisao-r4.md` |
| Portal sem eco | `food06-portal-planos-sem-eco.md`, `food06-portal-erros-helper.md` |
| Visão geral | `food06-auditoria-consolidada.md`, `food06-matriz-maturidade.md` |

## Áreas e propriedades

Nos caminhos abaixo, `PA` é `octaclin-backend/src/modulos/planos-alimentares`.

### A. Registros factuais (append-only)

Arquivos:
- migrations `1720000001081-RegistrosAnalisesFactuais` e `1720000001082-RegistrosFactuaisAppendOnly`, mais os specs delas;
- `PA/aplicacao/servico-registros-analise-factual.ts`, `PA/aplicacao/contexto-confirmado-registro.ts`;
- `PA/apresentacao/controlador-registros-factuais.ts`, `PA/apresentacao/filtro-registros-factuais.ts`.

Propriedades:
1. A tabela é de fato append-only para a role runtime, sem UPDATE e sem DELETE. Ela tem ENABLE/FORCE RLS por tenant, e o `down`
   é seguro.
2. Papel, permissão, carteira e paciente são provados no servidor, sob lock, antes de gravar. Nascimento, idade e data de
   referência vêm do servidor, nunca do cliente.
3. O registro guarda o conteúdo cifrado e o fingerprint, sem PHI em claro em índice, log ou auditoria. A idempotência e o replay
   não duplicam nada.
4. O filtro de erros não repassa detalhe interno.

### B. Prévia e confirmação M04 (escritor de porção, troca e receita)

Arquivos: `servico-planos-alimentares.ts` (`prepararPreviaMicronutrientes`, confirmação e `persistirEdicaoPreparada`) e as rotas
`rascunho/previa-micronutrientes` e `rascunho/previa-micronutrientes/confirmar`.

Propriedades:
1. As mesmas da M12-3a para o caminho de uma operação: autorização antes da transação, CAS, fingerprint no servidor, tudo ou
   nada, publicada intacta e ordem de locks.
2. A prévia não grava nada.

A M12-3a já cobriu o escritor composto. Aqui o foco é o caminho de uma operação.

### C. Relatório e histórico factuais

Arquivos: as rotas `analises-factuais/relatorio` e `analises-factuais/historico` e os serviços delas.

Propriedades:
1. Só leem registros do paciente autorizado, com paginação e limites no servidor.
2. O formato negociado do relatório não expõe campos internos.
3. Nenhum texto do relatório afirma adequação clínica (ATV-1).

### D. Contribuições e catálogo M11

Arquivos: `analise-micronutrientes/contribuicoes`, `catalogo/teor-micronutriente/consulta`, `PA/aplicacao/dto-consulta-teor-catalogo.ts`
e `PA/apresentacao/controlador-consulta-teor-catalogo.ts`.

Propriedades:
1. A consulta ao catálogo não vaza dados de outro tenant (catálogo local × global).
2. Os limites de entrada são validados no servidor.

### E. Portal de planos e prévia de receitas

Arquivos: as rotas do portal de planos e `receitas/[receitaId]/previa-porcionamento`.

Propriedades:
1. O portal não repassa o corpo de erro do backend.
2. O paciente só vê o plano publicado dele, sem rascunho, sem análise interna e sem campo de equipe.

## Já conhecido (não reportar de novo)

R4-01 e R4-F06-02: chaves `__proto__` e `constructor` descartadas pelo pipe global. O proprietário decidiu **recusá-las com 400**
nas rotas FOOD06, e a correção está em andamento. Reporte apenas se encontrar rota M01–M11 em que a recusa importe mais.

## Fora do escopo

Restrições, P4, M12 e L5 (já auditados), produção, deploy, banco externo e a validação clínica dos textos (ATV-1).

## Gates

- Backend: Jest das suítes tocadas, `pnpm typecheck` e `pnpm build`.
- PostgreSQL: local, ou a CI do SHA auditado com o log consultado direto.
- Web: `pnpm test:planos-alimentares:bff` e `pnpm test:authz`.

Informe PASS, FAIL, NA ou SKIPPED, com o motivo. Se o tempo não der para tudo, priorize A, B, E, C e D, nesta ordem. As áreas
não revisadas nunca contam como PASS.
