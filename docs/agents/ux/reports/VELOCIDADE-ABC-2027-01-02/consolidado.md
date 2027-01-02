# Consolidado: velocidade (A, B e C)

| Item | Decisão |
| --- | --- |
| NUX-01 e NUX-02 | Aplicados |
| NUX-B-01 | Aplicado |
| PUX-01 e PUX-02 | Aplicados |

## Limites

- O ganho é pequeno: cerca de 6% no portal (210 para 197 KB) e 10% no maior arquivo do editor (122,6 para 109,7 KB).
- Agenda e Comunicações ficaram como estavam. Os painéis delas aparecem todos ao abrir, então carregar por partes só atrasaria a tela.
- O limite de peso mede o código baixado, não o tempo em um celular real.
- Sem leitor de tela real e sem pessoas.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `3c73bce9af8070a2b9bfbfc5874db68a13c0f0f435b640ee7e4e1e8fc9b8f7d7` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `2cd764249012dab61c4e43f4ed558dc9b232ea35a643206658561a743719368e` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `62116ce2318ce24b6018c7c0cc24d70bc5db418904f49212964f35211be00d63` |
| Execução | Simulações sequenciais pelo agente principal, não independentes |
