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

## L5b (web), branch `claude/food06-l5b-referencias-cenarios-web`, empilhada na L5a

Arquivos: `octaclin-web/lib/cenarios-rascunho.ts` (`lerCenariosRascunho` com `comReferencias`, `compararCenariosRascunhoPlano`
com `confirmacoes`, `cenariosParaGuardar`), `lib/referencias-dieteticas-factuais.ts` (`LinhaReferenciaFactual`),
`lib/textos-referencias-dieteticas.ts`, `components/pacientes/comparacao-cenarios-rascunho.tsx`,
`comparacao-referencias-factuais.tsx` e `plano-alimentar-profissional.tsx`. Testes: `scripts/cenarios-rascunho.spec.ts` e
`tests/visual/food06-cenarios-rascunho.spec.mjs` ("L5b").

Propriedades a confirmar ou refutar:

6. Sem o opt-in o corpo não traz `incluirReferencias`/`confirmacoes`; com ele, só as 7 chaves (chave extra recusada antes do BFF).
7. O leitor falha fechado: referência de uma alternativa conferida contra os totais `depois` da própria alternativa, a do
   original contra os `antes`; índice, quantidade e posição do UL coerentes.
8. % e UL só aparecem calculados com as respostas atuais, a base atual e o mesmo plano; resposta tardia não pinta.
9. As respostas ficam só no estado React do editor, por plano; o estado guardado do prontuário entre abas não leva resultado,
   referências nem a chave das respostas (achado P2 da revisão do mesmo modelo, corrigido); nada em Web Storage, IndexedDB ou
   Cache Storage.
10. O dia completo nunca começa marcado; sem ele nada é pedido e nenhum % aparece.
