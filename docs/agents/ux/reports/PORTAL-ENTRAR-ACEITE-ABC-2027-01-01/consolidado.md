# Consolidado: "Entrar" na gestação e nas conquistas, e caminho até o aceite (A, B e C)

## Contexto e execução

- **Modalidade:** simulações sequenciais pelo agente principal, não independentes. A etapa A foi escrita junto com a implementação.
- **Nutricionista: N/A.** Só mudam avisos e um atalho do portal do paciente. Nenhuma tela, dado ou regra do console muda.
- **Limitações:** sem pessoas reais, sem leitor de tela real, sem validação jurídica ou clínica; não substitui revisão técnica.

## Consolidação

| ID | Prioridade | Estado | Solução e prova |
| --- | --- | --- | --- |
| PUX-01 | P2 | APROVAR (aplicado) | Foco no aviso depois de uma ação; texto preservado |
| PUX-02 | P2 | APROVAR (aplicado) | Sem sessão, só o aviso e "Entrar" |
| PUX-03 | P2 | APROVAR (aplicado) | Foco e rolagem até a caixa, também no endereço aberto direto |
| PUX-04 | P2 | APROVAR (aplicado) | Conta só obrigatório sem aceite; some depois do aceite |
| PUX-05 | P2 | BACKLOG | Link para o texto completo: os textos finais dependem do proprietário e da revisão jurídica |
| PUX-B-01 | P3 | APROVAR (aplicado) | A leitura seguinte tira o aviso |
| "Ver troca atual" no aviso da troca | P3 | JÁ COBERTO | "Atualizar plano", de 2026-12-28, já diz se a troca está registrada |

Prova: `octaclin-web/tests/visual/portal-avisos.spec.mjs`, em computador e celular.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `f4b7f583b0557a2b3a885944cd75bb38f106959c9ddecc59363285f0ae88e358` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `5e38aea264d1565a0bfa173d343f7e4f36261336581fe2d4a62ce2be74223476` |
| Execução | 2027-01-01, agente principal, três passagens (B e C com a tela executada) |
