# Consolidado: aviso de manutenção com dia e hora (A, B e C)

## Contexto e execução

- **Modalidade:** simulações sequenciais pelo agente principal, não independentes. A etapa A foi escrita junto com a implementação.
- **Limitações:** sem pessoas reais, sem leitor de tela real, sem validação clínica ou jurídica; não substitui revisão técnica.

## Consolidação

| ID | Prioridade | Estado | Solução e prova |
| --- | --- | --- | --- |
| NUX-01 | P2 | APROVAR (aplicado) | Texto da faixa; `octaclin-web/scripts/manutencao.spec.ts` |
| NUX-02 | P2 | APROVAR (aplicado) | `octaclin-web/tests/visual/aviso-manutencao.spec.mjs` |
| NUX-B-01 | P3 | APROVAR (aplicado) | Texto mais curto |
| NUX-B-02 | P3 | BACKLOG | Recolher a faixa |
| PUX-01 | P2 | APROVAR (aplicado) | Início e fim na mesma frase |

Cenário 4: valor errado não mostra nada e não derruba o site (`octaclin-web/scripts/manutencao.spec.ts`).

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `28492e091a3112a0c6cfa885c9183a22ad74255213374386a022ad4364194576` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `4c846a5aff3abb94571319b5dd16ce8984fcb176c9dbc6849dc9a73755d8297c` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `fdd69a2112a03cf2ade8be7a4cdcbbd0e0bb4c300bd4aceb5fcd1d51c2ba5797` |
| Execução | 2027-01-01, agente principal, uma passagem por papel (B e C com a tela executada) |
