# Consolidado: referências DRI, cenários no celular e relatório (A, B e C)

## Contexto e execução

- **Modalidade:** simulações sequenciais pelo agente principal, não independentes. A etapa A foi escrita junto com a implementação.
- **Limitações:** sem pessoas reais, sem leitor de tela real, sem validação clínica; não substitui revisão técnica.

## Consolidação

| ID | Prioridade | Estado | Solução e prova |
| --- | --- | --- | --- |
| NUX-01 | P1 | APROVAR (aplicado) | `octaclin-web/scripts/micronutrientes-factuais.spec.ts` |
| NUX-02 | P2 | APROVAR (aplicado) | `octaclin-web/tests/visual/food06-referencias-tabela.spec.mjs` |
| NUX-03 | P2 | APROVAR (aplicado) | "NUX-05 sem nascimento" em `octaclin-web/tests/visual/food06-cenarios-rascunho.spec.mjs` |
| NUX-B-01 | P2 | APROVAR (aplicado) | `octaclin-web/tests/visual/food06-referencias-tabela.spec.mjs` |
| NUX-B-02 | P2 | Já atendido | "NUX-B-01 no celular" em `octaclin-web/tests/visual/food06-cenarios-rascunho.spec.mjs` |
| PUX-01 e PUX-02 | P2 | APROVAR (aplicado) | `octaclin-web/tests/visual/food06-referencias-relatorio.spec.mjs` |

Sem P0 e sem P1 aberto.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `f639f5b022695803f715615f3e83a50844ac2c74ecbded7e13d00b45b27331f4` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `f7beac9ef221b9e85db7cd0673719812982272abef9e2bc588972f8207cc4250` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `99c9a486663c6547a3f64c71d48968b91ac05a76025d21c83e60076c62d987f0` |
| Execução | 2027-01-01, agente principal, uma passagem por papel (B e C com a tela executada) |
