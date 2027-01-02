# Consolidado: agenda, prontuário e aparência (A, B e C)

| Item | Decisão |
| --- | --- |
| NUX-01 a NUX-07 | Aplicados |
| NUX-B-01 e NUX-B-02 | Aplicados |
| PUX-01 a PUX-05 | Aplicados |
| PUX-B-01 | Aplicado |

## Limites

- Arrastar funciona com mouse. No celular, o caminho continua sendo os detalhes da consulta.
- Só feriados nacionais. Carnaval, Corpus Christi, estaduais e municipais não aparecem.
- "Próxima ficha" vale para a página da lista que estava aberta e se perde ao recarregar.
- Letra maior e tela escura valem só no portal. As telas em `/conta` continuam claras, e um clarão breve pode aparecer ao recarregar.
- As calculadoras dependem da conferência de uma nutricionista para serem ligadas.
- Sem leitor de tela real e sem pessoas.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `14eba81fd570172dd289c60bc09a6c1090bf664e9f2fef36f39f97edfde64073` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `32c72d7e2b1b25dae1e448b4359ff34b944c4cc8cba572411f40ab9ae0b85572` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `2c7fc1da9f70ddd718b52626e46717bcde2ebf58a0e96eee5b94085ea0bd466b` |
| Execução | Simulações sequenciais pelo agente principal, não independentes |
