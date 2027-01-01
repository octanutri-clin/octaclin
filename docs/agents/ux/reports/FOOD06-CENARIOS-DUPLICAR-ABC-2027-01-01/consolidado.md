# Consolidado: duplicar cenário, colunas no celular e diálogos de saída (A, B e C)

## Contexto e execução

- **Modalidade:** simulações sequenciais pelo agente principal, não independentes. A etapa A foi escrita junto com a implementação.
- **Limitações:** sem pessoas reais, sem leitor de tela real, sem validação clínica; não substitui revisão técnica.

## Consolidação

| ID | Prioridade | Estado | Solução e prova |
| --- | --- | --- | --- |
| NUX-01 | P2 | APROVAR (aplicado) | Testes "CEN-D" em `octaclin-web/tests/visual/food06-cenarios-rascunho.spec.mjs` |
| NUX-02 | P2 | APROVAR (aplicado) | Teste "CEN-D sair do paciente com rascunho alterado" |
| NUX-03 | P2 | APROVAR (aplicado) | Lido no código: trocar de aba só descarta os cenários com o rascunho do plano sem salvar |
| NUX-B-01 | P3 | BACKLOG | Menu de ações por cenário no celular |

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `7efced5fa6985cad508873a60bd0febaadfcfa3379d0968348de9893b687d4aa` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `4222eb46ae7708de7de811fad98cbe40c368edbddde6a4dbfd10a73e7247c527` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `eeb97f39aba9db0090bacc0ddd50e678f8bd64511a5f68d4aab46c5b67177be6` |
| Execução | 2027-01-01, agente principal, uma passagem por papel (B e C com a tela executada) |
