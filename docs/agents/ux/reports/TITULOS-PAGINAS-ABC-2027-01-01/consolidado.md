# Consolidado: título das abas e página não encontrada (A, B e C)

## Contexto e execução

- **Modalidade:** simulações sequenciais pelo agente principal, não independentes. A etapa A foi escrita junto com a implementação.
- **Limitações:** sem pessoas reais, sem leitor de tela real, sem validação clínica; não substitui revisão técnica.

## Consolidação

| ID | Prioridade | Estado | Solução e prova |
| --- | --- | --- | --- |
| NUX-01 | P2 | APROVAR (aplicado) | `octaclin-web/scripts/titulos-paginas.spec.mjs`, em `pnpm test:linguagem` |
| NUX-02 | P1 | APROVAR (aplicado) | Títulos fixos; regra escrita no guia de microcopy |
| PUX-01 | P2 | APROVAR (aplicado) | `octaclin-web/tests/visual/titulos-nao-encontrada.spec.mjs`, com axe |

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `20ec1f981cde1d672af92539575b7d3e7d1edae4cc63c53b181726edf77c395b` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `2ba690c7a574b1a55e8b6ba5aee3a6314eb07b0953687e1bf54851925b29e938` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `1be615f28bf4ee120b99963c5270b024f6795d4364e3d0da6b06acd63e9d5c92` |
| Execução | 2027-01-01, agente principal, três passagens por papel (B e C com a tela executada) |
