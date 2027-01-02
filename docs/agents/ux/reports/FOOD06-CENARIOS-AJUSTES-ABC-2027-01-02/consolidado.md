# Consolidado: ajustes do plano alimentar e dos cenários (A, B e C)

## Contexto e execução

- **Modalidade:** simulações sequenciais pelo agente principal, não independentes. A etapa A foi escrita junto com a implementação.
- **Paciente:** N/A. Só muda o editor da nutricionista; o plano que o paciente lê não muda.
- **Limitações:** sem pessoas reais, sem leitor de tela real, sem validação clínica; não substitui revisão técnica.

## Consolidação

| ID | Prioridade | Estado | Solução e prova |
| --- | --- | --- | --- |
| NUX-01 | P1 | APROVAR (aplicado) | três testes `NUX-B-5` em `octaclin-web/tests/visual/food06-cenarios-rascunho.spec.mjs` |
| NUX-02 | P2 | APROVAR (aplicado) | teste `NUX-B-6` no mesmo arquivo |
| NUX-03 | P2 | APROVAR (aplicado) | `octaclin-web/lib/textos-referencias-dieteticas.ts`, sem texto de conduta |
| NUX-04 | P2 | APROVAR (aplicado) | teste `NUX-06` no mesmo arquivo |

Sem P0 e sem P1 aberto.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `e78673b300cc6d18c7cc4b795ba0e6e2573a9d4692b472d214ba084014185fa1` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `22bbfdd9e2fa7fb721ef290b092cfb3c397f5922cec1b9a898047d8516a0dd22` |
| Execução | 2027-01-02, agente principal, uma passagem por papel (B e C com a tela executada) |
