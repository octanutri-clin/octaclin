# Consolidado: erro ao lado do campo e modelos prontos com acento (A, B e C)

## Contexto e execução

- **Modalidade:** simulações sequenciais pelo agente principal, não independentes. A etapa A foi escrita junto com a implementação.
- **Limitações:** sem pessoas reais, sem leitor de tela real, sem validação clínica; não substitui revisão técnica.

## Consolidação

| ID | Prioridade | Estado | Solução e prova |
| --- | --- | --- | --- |
| NUX-01 e NUX-02 | P1 | APROVAR (aplicado) | `octaclin-web/components/ui/erro-campo.tsx`; `octaclin-web/tests/visual/erro-no-campo.spec.mjs` |
| PUX-01 | P2 | APROVAR (aplicado) | `octaclin-web/tests/visual/agendamento-publico.spec.mjs` |
| NUX-03 e PUX-02 | P2 | APROVAR (aplicado) | `octaclin-backend/src/modulos/questionarios/dominio/modelos-questionario.spec.ts`; `octaclin-web/tests/visual/questionarios-editor.spec.mjs` |

Sem P0 e sem P1 aberto.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `bac78e086f5975fd85e5d3e8bcd9ce85b7f264eea8bccf785317c28a346fd1a0` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `359295b3b2c159a340c7481fc844d50356f00c38310c69dffe576702642236be` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `6ea57564f4af353c5d162de24b2a302352ca63a2bbd6f29c6ffcdd737a25f52c` |
| Execução | 2027-01-02, agente principal, uma passagem por papel (B e C com a tela executada) |
