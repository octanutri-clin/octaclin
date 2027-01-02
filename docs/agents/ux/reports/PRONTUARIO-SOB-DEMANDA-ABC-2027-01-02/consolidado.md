# Consolidado: prontuário por aba (A, B e C)

| Item | Decisão |
| --- | --- |
| NUX-01 | Aplicado: aviso com o nome da aba e "Tentar novamente" |
| NUX-02 | Aplicado: abas adiantadas depois de 1,5 segundo, menos com economia de dados |

## Medida

O código inicial do prontuário caiu de 195 KB para 41,5 KB comprimidos (808.507 para 166.384 bytes). Medido na montagem de produção local, não em aparelho real.

## Paciente

N/A: o prontuário é só do profissional.

## Limites

O ganho em segundos depende do aparelho e da rede, e não foi medido com pessoas.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `dd6c8291fe436a056cd89b863904e5ea95c7622767625d874efb339c87d0413b` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `d8059617d05057b156f8bfab7279ea352e0c8b87865cc82635b10c3482d9b0a0` |
| Execução | Simulações sequenciais pelo agente principal, não independentes |
