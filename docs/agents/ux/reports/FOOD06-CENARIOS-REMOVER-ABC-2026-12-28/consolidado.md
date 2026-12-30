# Consolidado: cenários do editor de plano (A, B e C)

## Contexto e execução

- **Modalidade:** simulações sequenciais pelo agente principal, não independentes.
- **Paciente: N/A.** Só o editor do profissional muda. Cenários não são gravados nem chegam ao portal.
- **Limitações:** sem pessoas reais, sem leitor de tela real, sem validação clínica; não substitui revisão técnica.

## Consolidação

| ID | Prioridade | Estado | Solução e prova |
| --- | --- | --- | --- |
| NUX-01 | P1 | APROVAR (aplicado) | O cenário volta a "Ainda não calculado"; resultado que chega depois da remoção é descartado |
| NUX-02 | P2 | APROVAR (aplicado) | "Cenário" no painel e nos diálogos; "alternativa" fica para a troca de alimento |
| NUX-03 | P2 | APROVAR (aplicado) | Foco no aviso, dentro do cenário |
| NUX-04 | P3 | APROVAR (aplicado) | "Remover alteração" e "Remover cenário" |
| NUX-B-01 | P2 | APROVAR (aplicado) | Botão com borda |
| Desfazer a remoção com um toque | P3 | BACKLOG | A alteração pode ser juntada de novo pelo diálogo |
| Nome editável do cenário | P3 | BACKLOG | Já registrado como NUX-A-05 |

Prova: `octaclin-web/tests/visual/food06-cenarios-rascunho.spec.mjs`, em computador e celular.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `b303041ad14beba22664f7ee7930c8edcd63efa0f84cbe9b7305fee7d01f640e` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `ac93ab44cbeb2ce568d89fd29f1175ffb8e5c8d6445e48b892f1a2a9c977a6c2` |
| Execução | 2026-12-28, agente principal, três passagens (A antes do código, B e C com a tela executada) |
