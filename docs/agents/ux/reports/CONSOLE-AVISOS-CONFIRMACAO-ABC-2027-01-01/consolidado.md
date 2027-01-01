# Consolidado: avisos de sucesso, confirmações e nome do arquivo da ficha (A, B e C)

## Contexto e execução

- **Modalidade:** simulações sequenciais pelo agente principal, não independentes. A etapa A foi escrita junto com a implementação.
- **Limitações:** sem pessoas reais, sem leitor de tela real, sem validação clínica; não substitui revisão técnica. O aviso entra na
  tela junto com o texto: alguns leitores de tela podem não anunciar nesse caso, o que só um teste com leitor real confirma.

## Consolidação

| ID | Prioridade | Estado | Solução e prova |
| --- | --- | --- | --- |
| NUX-01 | P2 | APROVAR (aplicado) | O papel de aviso fica só na frase quando há "Desfazer" ao lado |
| NUX-02 | P2 | APROVAR (aplicado) | Foco em "Cancelar"; teste aperta Enter e confere que nada mudou |
| NUX-03 | P2 | APROVAR (aplicado) | A mensagem traz o paciente e o nome do arquivo |
| PUX-01 | P2 | APROVAR (aplicado) | O foco vai ao botão de saída, qualquer que seja o rótulo |

Prova: `octaclin-web/tests/visual/acessibilidade.spec.mjs`, `food06-exportar-ficha.spec.mjs`, `console-regression.spec.mjs` e
`food06-cenarios-rascunho.spec.mjs`.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `81026f97b85012239c6bae5d69c1b3b988226c01080071182cb29860a352fca9` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `d67fb89712777a74f0bdb6ad71fc20c6022b8aa3e14639f661879c3d3deb47eb` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `fb7ed01545ecd46fda0224ddc998a00123b33b3338de1f6b968ba024ff40edfb` |
| Execução | 2027-01-01, agente principal, três passagens por papel (B e C com a tela executada) |
