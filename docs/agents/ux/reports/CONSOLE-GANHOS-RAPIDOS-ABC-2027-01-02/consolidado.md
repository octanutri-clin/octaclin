# Consolidado: correções e ganhos rápidos no console (A, B e C)

| Item | Decisão |
| --- | --- |
| NUX-01 | Aplicado na agenda, em Operações, na lista de pacientes e no cadastro |
| NUX-02 | Aplicado e testado: o aparelho guarda só a visão escolhida |
| NUX-03 | Aplicado; data ausente, inválida ou futura não mostra idade |
| NUX-B-01, NUX-B-02 | Aplicados |

## Paciente

N/A: nenhuma tela do portal muda. Os itens do portal deste bloco já existiam.

## Limites

Cópia recusada simulada no teste, não provocada em aparelho real. Sem leitor de tela real e sem pessoas.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `0ad144b483493ef93e03236b95a6f102728359e20c7210fe5e51781ffc21a863` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `c9df9206a317e3ae9bb3e3ddebe93f06a8c0b5de47fdd4dd94db755016221188` |
| Execução | Simulações sequenciais pelo agente principal, não independentes |
