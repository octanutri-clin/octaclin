# Briefing — revisão R4 independente da FOOD06 L5a (Codex)

PR: #671, branch `claude/food06-l5-referencias-cenarios`. Risco R4 (PHI: data de nascimento; authz; tenancy).
Só dados sintéticos. Revisão somente leitura; registre achados na PR como P0–P3 com arquivo:linha.

## O que mudou

Opt-in `incluirReferencias: true` + 7 `confirmacoes` na comparação de cenários do rascunho. Com ele, o servidor lê o nascimento
do paciente e a data no fuso clínico do tenant e compara cada cenário com as DRI adultas. Sem ele, a resposta é a de antes.

## Arquivos

- `octaclin-backend/src/modulos/planos-alimentares/aplicacao/servico-planos-alimentares.ts`: `compararCenariosRascunho` e
  `referenciasCenarios`.
- `.../aplicacao/dtos-cenarios-rascunho.ts`: `validarOptInReferencias`, `validarCenariosRascunho`, `CenariosRascunhoDto`.
- `.../aplicacao/contexto-confirmado-registro.ts` (inalterado; usado): `carregarContextoConfirmado`.
- Testes: `servico-planos-alimentares.spec.ts` (describe "FOOD06 L5"), `dtos-cenarios-rascunho.spec.ts`,
  `src/infraestrutura/banco-dados/rls-isolamento-tenant.integracao.spec.ts` (teste "FOOD06 L5").

## Propriedades a confirmar ou refutar

1. O nascimento só é lido depois de autorizar papel (só Professional), permissão `planos_alimentares.gerenciar`, tenant,
   carteira, plano e rascunho/revisão, na mesma transação do executor de tenant.
2. Nada do navegador vira nascimento, data, idade ou elegibilidade (validador manual e pipe HTTP real).
3. A resposta não expõe nascimento, idade nem data; erros não ecoam entrada; defeito do comparador vira 500, precisão segue 422.
4. Cálculo, diferenças, fingerprint e aplicar não mudam com a flag; aplicar recusa o opt-in.
5. Ordem de locks compatível com os writers (paciente → plano → rascunho → `tenant_configuracoes` FOR SHARE).

## Já apontado pela revisão do mesmo modelo (não independente)

Sem P0/P1. P2 (prova RLS) resolvido. Informativo: o `valorReferencia` por faixa etária permite inferir a faixa de idade (igual
à T3a).

## Evidência do autor

Unidade e pipe PASS; módulo de planos PASS; suíte RLS local 116/116 (PG16 descartável, substituto local do TimescaleDB, não
prova PG15). Prova oficial: CI `test:rls:testcontainers`.
