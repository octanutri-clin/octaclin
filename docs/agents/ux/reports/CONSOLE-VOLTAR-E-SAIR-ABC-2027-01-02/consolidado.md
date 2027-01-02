# Consolidado: Voltar, Sair e faixa de manutenção (A, B e C)

## Contexto e execução

- **Modalidade:** simulações sequenciais pelo agente principal, não independentes. A etapa A foi escrita junto com a implementação.
- **Limitações:** sem pessoas reais, sem leitor de tela real, sem validação clínica; não substitui revisão técnica.

## Consolidação

| ID | Prioridade | Estado | Solução e prova |
| --- | --- | --- | --- |
| NUX-01, NUX-03 e NUX-B-01 | P1 | APROVAR (aplicado) | `octaclin-web/lib/proteger-alteracoes-nao-salvas.mjs`; `octaclin-web/tests/visual/console-sair-sem-salvar.spec.mjs` |
| NUX-02 | P1 | APROVAR (aplicado) | `octaclin-web/components/app/portal-shell.tsx`; `octaclin-web/tests/visual/console-sair-sem-salvar.spec.mjs` |
| PUX-01 e PUX-02 | P2 | APROVAR (aplicado) | `octaclin-web/components/app/aviso-manutencao.tsx`; `octaclin-web/tests/visual/aviso-manutencao.spec.mjs` |

Sem P0 e sem P1 aberto.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `1752d6dfa794a11977b30d886646cfd29197e8a9428d430cb6e18571c2db80df` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Saída | `nutricionista.md`, sha256 `cbe77fa2ae94d9abecea838ffb18b14cb4d7b6520b8aa5374dbb4c56c0507dec` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `d8c366cd6e8ad15aeb8a8d1ef73467684778f02fda6aa31e212347c828646bbd` |
| Execução | 2027-01-02, agente principal, uma passagem por papel (B e C com a tela executada) |
