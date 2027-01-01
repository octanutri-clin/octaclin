# Consolidado: acentos nos textos da tela (A, B e C)

## Contexto e execução

- **Modalidade:** simulações sequenciais pelo agente principal, não independentes. A etapa A foi escrita junto com a implementação.
- **Limitações:** sem pessoas reais, sem leitor de tela real, sem validação clínica; não substitui revisão técnica.

## Consolidação

| ID | Prioridade | Estado | Solução e prova |
| --- | --- | --- | --- |
| NUX-01 | P2 | APROVAR (aplicado) | `pnpm test:linguagem`, com três testes novos do verificador |
| NUX-02 | P2 | APROVAR (aplicado) | Corrigidos à mão e relidos no diff |
| NUX-B-01 | P3 | BACKLOG | Acentos nas mensagens do servidor |
| PUX-01 | P2 | APROVAR (aplicado) | Diff restrito a acento |

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `704a851a1586d65bc8ae6ac6c319b18dfeffe4be3050c2e7a3824f17db99d10f` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `a62dd4c22c088ad6092e944cee8d5ed42bf946b11dd80a333ca100b433f6d278` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `6263965613d288eba3cc0290f668395b550d33b74eb3cdb1e312c5acc0a99603` |
| Execução | 2027-01-01, agente principal, três passagens por papel (B e C com a tela executada) |
