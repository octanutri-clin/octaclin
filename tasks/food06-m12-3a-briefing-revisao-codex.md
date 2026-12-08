# Briefing — revisão R4 independente da FOOD06 M12-3a (Codex)

PR de origem: #647 (já na `main`), web na #648. Risco R4 (escrita clínica no rascunho, authz, tenancy, concorrência).
Só dados sintéticos. Revisão somente leitura sobre a `main`; registre achados como P0–P3 com arquivo:linha.

Motivo: a reauditoria M12 de 2026-12-08 (`tasks/food06-reauditoria-2026-12-06.md`) recomenda M12-C1, C2 e C3 como candidatas a
PASS, mas todas as revisões R4 da M12 foram do mesmo modelo. O briefing da L5 (`tasks/food06-l5-briefing-revisao-codex.md`)
cobre só a comparação com referências. Este cobre o **escritor** da alternativa composta, a única rota nova de gravação da M12.

## O que faz

`POST .../planos-alimentares/:planoId/rascunho/cenarios/aplicar` aplica de 1 a 4 operações M04 (porção, troca do catálogo,
inserção de receita), em ordem, ao rascunho salvo, tudo ou nada, se o fingerprint calculado for o mesmo da comparação. Uma
alternativa de uma operação continua usando a confirmação M04 (`previa-micronutrientes/confirmar`).

## Arquivos

- `octaclin-backend/src/modulos/planos-alimentares/aplicacao/servico-planos-alimentares.ts`: `aplicarCenarioRascunho`,
  `prepararPreviaMicronutrientes` (com `confirmar = true`, lock de escrita), `persistirEdicaoPreparada` (com
  `exigirMaterializacao`).
- `.../aplicacao/dtos-cenarios-rascunho.ts`: `validarAplicacaoCenario`, `validarOperacoesCenario`, `AplicarCenarioRascunhoDto`.
- `.../apresentacao/controlador-planos-alimentares.ts`: rota `:planoId/rascunho/cenarios/aplicar`.
- BFF: `octaclin-web/app/api/pacientes/[id]/planos-alimentares/[planoId]/rascunho/cenarios/aplicar/route.ts` (proxy
  `executarProxyPlanoAlimentar`, corpo fixo nos erros desde a L2).
- Testes: `servico-planos-alimentares.spec.ts` (testes de `aplicarCenarioRascunho` dentro do describe "FOOD06 M12-1 cenários do
  rascunho"), `dtos-cenarios-rascunho.spec.ts` (describe "FOOD06 M12-3 contrato estrito de aplicar cenário"),
  `src/infraestrutura/banco-dados/rls-isolamento-tenant.integracao.spec.ts` (testes "FOOD06 M12", em especial "aplicar cenário
  materializa uma vez…", "duas aplicações concorrentes…", "transferência concorrente…", "falha intermediária…" e "alternativa
  composta (porção + receita)…").

## Propriedades a confirmar ou refutar

1. Papel (só Professional) e permissão `planos_alimentares.gerenciar` são verificados antes de validar e de abrir a transação;
   tenant, carteira, plano e rascunho são provados **sob lock de escrita**, na mesma transação da gravação.
2. CAS: `rascunhoIdEsperado`, `rascunhoRevisaoEsperada` e `ativacaoRevisaoEsperada` velhos dão 409 sem gravar; replay da mesma
   aplicação dá 409.
3. O fingerprint é recalculado no servidor sobre todas as operações, na ordem recebida; divergente, 409 sem gravar. Nada do
   navegador substitui o cálculo.
4. Tudo ou nada: falha em qualquer operação (item inexistente, receita arquivada ou com versão velha, alvo repetido) ou na
   materialização (`exigirMaterializacao`) reverte versões, identidades e snapshots.
5. A versão publicada não muda; a revisão do rascunho avança uma vez; a materialização fica coerente com a revisão.
6. Entrada estrita: chaves extras, array esparso, 0 ou mais de 4 operações, `__proto__`: 400 sem eco.
7. Ordem de locks compatível com autosave, confirmação M04, ativação (OFF) e transferência de carteira (sem deadlock nas disputas).
8. Erros não ecoam dados do backend no BFF nem no navegador.

## Já apontado pela revisão do mesmo modelo (não independente)

Sem P0/P1 (detalhes em `tasks/food06-m12-3.md`, "Revisão R4 (M12-3a)"). P2 e P3.1/3.3/3.4(b)/3.5 aplicados. Registrados:
P3.2 (lock de escrita sem asserção; depois coberto pela disputa do teste PostgreSQL da L1, que só termina se aplicar esperar o
lock), P3.4(a)/(c) (duas receitas e troca do catálogo na mesma refeição) e P3.6 (ordem faz parte do pedido; limite 3×4).

## Evidência do autor

Unidade e pipe PASS nas PRs #647 e #648; suíte RLS com os testes "FOOD06 M12" na #670, job "Backend NestJS" (roda
`pnpm test:rls:testcontainers`) `success` no head da PR, conferido em 2026-12-08.
