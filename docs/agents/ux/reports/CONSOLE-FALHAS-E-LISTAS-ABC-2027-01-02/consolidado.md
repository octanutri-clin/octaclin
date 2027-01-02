# Consolidado: falhas que dão para repetir e listas que não escondem itens (A, B e C)

## Contexto e execução

- **Modalidade:** simulações sequenciais pelo agente principal, não independentes. A etapa A foi escrita junto com a implementação.
- **Limitações:** sem pessoas reais, sem leitor de tela real, sem validação clínica; não substitui revisão técnica.

## Consolidação

| ID | Prioridade | Estado | Solução e prova |
| --- | --- | --- | --- |
| NUX-01 | P1 | APROVAR (aplicado) | `octaclin-web/lib/roda-do-mouse-em-numeros.ts`; `octaclin-web/tests/visual/falhas-e-listas.spec.mjs` |
| NUX-02 | P1 | APROVAR (aplicado) | `octaclin-web/components/cliente/permissoes-integracao-equipe.tsx`; `octaclin-web/tests/visual/portal-cliente.spec.mjs` |
| NUX-03 e PUX-02 | P2 | APROVAR (aplicado) | `octaclin-web/lib/erros-interface.ts`; `octaclin-web/scripts/erros-interface.spec.mjs` |
| NUX-04 | P2 | APROVAR (aplicado) | `mensagemErroAcao`; `octaclin-web/scripts/erros-interface.spec.mjs` |
| NUX-05 | P2 | APROVAR (aplicado) | `octaclin-backend/src/modulos/clientes/aplicacao/servico-auditoria-cliente.spec.ts` |
| NUX-B-01 | P2 | APROVAR (aplicado) | `octaclin-web/tests/visual/falhas-e-listas.spec.mjs` |
| NUX-B-02 | P3 | BACKLOG | Conta da clínica volta à primeira aba ao recarregar |
| PUX-01 | P2 | APROVAR (aplicado) | `octaclin-web/tests/visual/falhas-e-listas.spec.mjs` |
| PUX-03 e PUX-B-01 | P1 | APROVAR (aplicado) | `octaclin-web/components/portal/portal-paciente.tsx`; `octaclin-web/tests/visual/portal-avisos.spec.mjs` |
| PUX-04 | P2 | APROVAR (aplicado) | `octaclin-web/components/portal/receitas-compartilhadas-portal.tsx`; `octaclin-web/tests/visual/portal-avisos.spec.mjs` |

Sem P0 e sem P1 aberto.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `165881dc3bfc9435bf03e280695cc6801e56307e70617ea111b139dd2d25b475` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `68f2422c5557d9ffbbd79fe0df2c587de7c4d164a58ace1351b4ad463f941c49` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `35a5f43f5fc97fb4aa024dcf1259a90b2864612df3dd68235abb1d59c2dffb0d` |
| Execução | 2027-01-02, agente principal, uma passagem por papel (B e C com a tela executada) |
