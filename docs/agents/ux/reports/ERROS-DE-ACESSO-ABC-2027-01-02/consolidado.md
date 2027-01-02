# Consolidado: erros nas telas de acesso (A, B e C)

| Item | Decisão |
| --- | --- |
| NUX-01 a NUX-03 | Aplicados |
| PUX-01 e PUX-02 | Aplicados |
| NUX-C-01 | Backlog: muda comportamento, e não só texto |

## Limites

- Muda só a mensagem. Senha, sessão, MFA, tentativas e permissões continuam iguais.
- Sem leitor de tela real e sem pessoas.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `f243e12b4b299bce2129685dcef4bd51c3dee7fa39bf12b28a9b7a83dd53b728` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `9066a065a40c76431311ed7f64c35585a02c7bf4184baa7964a47ba10efd2f64` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `54df0a028174cdce95d55ddfcd7c3a2c2a8df77debb70d96e82d234a8bd36193` |
| Execução | Simulações sequenciais pelo agente principal, não independentes |
