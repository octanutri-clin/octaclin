# Consolidado: cancelar documento emitido (A, B e C)

## Contexto e execução

- **Modalidade:** simulações sequenciais pelo agente principal, não independentes. A etapa A foi escrita junto com a implementação.
- **Limitações:** sem pessoas reais, sem leitor de tela real, sem validação clínica; não substitui revisão técnica.

## Consolidação

| ID | Prioridade | Estado | Solução e prova |
| --- | --- | --- | --- |
| NUX-01 | P1 | APROVAR (aplicado) | O teste desiste por "Voltar", "Fechar" e Esc e conta zero pedidos |
| NUX-02 | P2 | APROVAR (aplicado) | "Voltar" e "Cancelar documento" |
| NUX-03 | P2 | APROVAR (aplicado) | O teste derruba o primeiro pedido e confere o motivo |

Prova: `octaclin-web/tests/visual/console-regression.spec.mjs`.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `e984726bc0a8c29e68ae2c31a16b9ddf3599a45856759e9e613b9e3f06a686b5` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `d73679080e3001aa3de1f3a6dd9f4e3fcaeab9a2183837b6222ed915bebc9805` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `6342c4d06bfb2dfd214e1df0200730aecc336d1b5c693450893ed1988dec20ac` |
| Execução | 2027-01-01, agente principal, três passagens por papel (B e C com a tela executada) |
