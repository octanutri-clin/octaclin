# Consolidado: avisar antes de sair sem salvar (A, B e C)

## Contexto e execução

- **Modalidade:** simulações sequenciais pelo agente principal, não independentes. A etapa A foi escrita junto com a implementação.
- **Limitações:** sem pessoas reais, sem leitor de tela real, sem validação clínica; não substitui revisão técnica.

## Consolidação

| ID | Prioridade | Estado | Solução e prova |
| --- | --- | --- | --- |
| NUX-01 | P1 | APROVAR (aplicado) | `octaclin-web/components/app/guarda-saida.tsx`; `octaclin-web/tests/visual/console-sair-sem-salvar.spec.mjs` |
| NUX-02 e NUX-03 | P2 | APROVAR (aplicado) | `octaclin-web/tests/visual/console-sair-sem-salvar.spec.mjs` |
| NUX-B-01 | P2 | APROVAR (aplicado) | Busca rápida usa o mesmo aviso |
| NUX-B-03 | P1 | APROVAR (aplicado) | `octaclin-web/tests/visual/console-regression.spec.mjs` e `octaclin-web/tests/visual/food06-cenarios-rascunho.spec.mjs` |
| NUX-B-02 | P3 | BACKLOG | Botão Voltar do navegador e saída da conta |
| PUX-01 | P1 | APROVAR (aplicado) | Perfil e configurações do portal não salvam quando a carga falhou |
| PUX-02 | P2 | APROVAR (aplicado) | Texto do aviso |

Sem P0 e sem P1 aberto.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `4a3817bf7f82867749cabfeac595e4b2e14bbb3411eb78d5587d295d7052bbcb` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `b2aecb097845e78d0c41d49d56c26db8be9e96a15066f078b20d7557a8e4cb02` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `868f66d1e948e033df9417a37039bc7f324df30a1fce5d5c275fa6d930ba91d3` |
| Execução | 2027-01-01, agente principal, uma passagem por papel (B e C com a tela executada) |
