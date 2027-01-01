# Consolidado: janelas do sistema no lugar das caixas do navegador (A, B e C)

## Contexto e execução

- **Modalidade:** simulações sequenciais pelo agente principal, não independentes. A etapa A foi escrita junto com a implementação.
- **Limitações:** sem pessoas reais, sem leitor de tela real, sem validação clínica; não substitui revisão técnica.

## Consolidação

| ID | Prioridade | Estado | Solução e prova |
| --- | --- | --- | --- |
| NUX-01 | P1 | APROVAR (aplicado) | "O novo convite encerra o atual e oculta o que ela publicou" |
| NUX-02 | P2 | APROVAR (aplicado) | "Continuar editando" mantém o que foi digitado |
| NUX-03 | P2 | APROVAR (aplicado) | Campo de e-mail conferido antes do envio |
| NUX-B-01 | P3 | BACKLOG | Convidar pela lista no celular |
| PUX-01 | P2 | APROVAR (aplicado) | Uma janela só, com o motivo |
| PUX-02 | P2 | APROVAR (aplicado) | O teste simula a volta ao aplicativo com a janela aberta |
| PUX-03 | P2 | APROVAR (aplicado) | "Agora não" |

Prova: `octaclin-web/tests/visual/fase-317-gamificacao.spec.mjs`, `fase-313-gestacoes.spec.mjs`, `pa07-coordenacao-abas.spec.mjs` e
`console-regression.spec.mjs`; regra `no-alert` em `octaclin-web/eslint.config.mjs`.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `ae27c3fc524e67eeb4886f06fcab7054b155384a728722d0fe59224af90a96cf` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `ee8c151a7c84e14304f0180601253cb25d7a2b49357f458da205990cc6fd6fc7` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `0f4d49eee76e0c4dc1e0034c7ae18686049edc8d0672d3e8de4e38b4d60ca023` |
| Execução | 2027-01-01, agente principal, três passagens por papel (B e C com a tela executada) |
