# Consolidado: nome, desfazer e contagem nos cenários (A, B e C)

## Contexto e execução

- **Modalidade:** simulações sequenciais pelo agente principal, não independentes. A etapa A foi escrita junto com a implementação.
- **Paciente:** N/A, porque nada chega ao portal.
- **Limitações:** sem pessoas reais, sem leitor de tela real, sem validação clínica; não substitui revisão técnica.

## Consolidação

| ID | Prioridade | Estado | Solução e prova |
| --- | --- | --- | --- |
| NUX-01 | P2 | APROVAR (aplicado) | "Cenário 1 (Mais proteína)"; botões e avisos mantêm o número |
| NUX-02 | P2 | APROVAR (aplicado) | Recusa sem diferenciar maiúsculas; o foco fica no campo |
| NUX-03 | P2 | APROVAR (aplicado) | O botão some depois de adicionar, remover ou recalcular |
| NUX-04 | P2 | APROVAR (aplicado) | Teste confere que nada é salvo no rascunho |
| NUX-05 | P3 | APROVAR (aplicado) | Ajuda do campo |
| NUX-B-01 | P1 | APROVAR (aplicado) | O nome volta com o cenário ao retornar à aba |

Prova: testes "CEN-C" de `octaclin-web/tests/visual/food06-cenarios-rascunho.spec.mjs`.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `43e468ca0e00983d50e29e6dd66fa4e12f0aa051d631ea25df06a07bc0816568` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `be3fa708976760e114ab9e86e5b2f83b7151f41a3df8e318f3c130717111a55f` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `05a3a0494a279a2d0f17aa7d9efbea80af2b6232b19464e174350ae96889bc5e` |
| Execução | 2027-01-01, agente principal, uma passagem por etapa (B e C com a tela executada) |
