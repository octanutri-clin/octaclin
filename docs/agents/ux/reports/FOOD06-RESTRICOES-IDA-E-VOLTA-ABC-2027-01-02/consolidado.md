# Consolidado: restrições, ida e volta (A, B e C)

| Item | Decisão |
| --- | --- |
| NUX-01 | Já garantido e mantido: graves sempre na lista |
| NUX-02 | Aplicado: o botão de volta só aparece para quem veio do plano |
| NUX-B-01 | Aplicado: título, volta e grupo visíveis ao chegar |
| PUX-01, PUX-02 | Aplicados |

## Limites

Nenhum texto sob validação clínica mudou. A ativação da área segue bloqueada pelas condições próprias. Sem leitor de tela real e sem pessoas.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `a241170e5c2caf09286c321d7f000856cf0d4d2c4fd5f0bcd2bda566fa82203a` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `2832a33fe7f051d776ffb0f012ee6f54b16b7bdc6c025fae23110b2ef272d899` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `1767fc1b19cfcb27afac63449d6d72bff989083a09b7fd24297a16ca405da4d3` |
| Execução | Simulações sequenciais pelo agente principal, não independentes |
