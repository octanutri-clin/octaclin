# Consolidado: cinco ajustes do dia a dia do console (A, B e C)

## Contexto e execução

- **Modalidade:** simulações sequenciais pelo agente principal, não independentes. A etapa A foi escrita junto com a implementação.
- **Limitações:** sem pessoas reais, sem leitor de tela real, sem validação clínica ou jurídica; não substitui revisão técnica.

## Consolidação

| ID | Prioridade | Estado | Solução e prova |
| --- | --- | --- | --- |
| NUX-01 | P1 | APROVAR (aplicado) | `octaclin-web/tests/visual/lixeira-pacientes.spec.mjs` |
| NUX-02 | P2 | APROVAR (aplicado) | A busca é feita na tela; mesmo arquivo |
| NUX-03 | P2 | APROVAR (aplicado) | R4-788-07 em `octaclin-web/tests/visual/console-regression.spec.mjs` |
| NUX-04 | P3 | APROVAR (aplicado) | "convite de acesso pela lista de pacientes", agora também no celular |
| NUX-B-01 | P2 | Já atendido | "restaurar antes de carregar mais não pula ninguém" |
| NUX-B-02 | P2 | Já atendido | "falha no meio da busca" |
| NUX-B-03 | P3 | BACKLOG | Horário de Brasília na área de auditoria |
| PUX-01 e PUX-02 | P2 | APROVAR (aplicado) | `octaclin-web/tests/visual/food06-exportar-ficha.spec.mjs` |
| PUX-03 | P2 | APROVAR (aplicado) | Ver NUX-03 |

O horário dos pedidos LGPD é provado na Fase 302 de `octaclin-web/tests/visual/portal-cliente.spec.mjs`.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `f5f5eed8451be0b1c26a5d64d840ce6e5de7b5d86b47fa58f3a4bf3a4515ff7b` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `1a449fb76e3420e0586c968e5604cc344dcbfb08eddc414a7496a7e706085599` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `e488ae6518541b599ba1d3266c8ae60b4e8563e1616db365bbb7697fb4134285` |
| Execução | 2027-01-01, agente principal, uma passagem por papel (B e C com a tela executada) |
