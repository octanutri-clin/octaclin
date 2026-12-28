# Consolidado: avisos do portal do paciente (A, B e C)

## Contexto e execução

- **Modalidade:** simulações sequenciais pelo agente principal, não independentes.
- **Nutricionista: N/A.** Só mudam avisos e botões do portal do paciente. Nenhuma tela, dado ou regra do console muda; a prévia
  do plano no editor usa o mesmo componente em modo somente leitura, sem os botões novos.
- **Limitações:** sem pessoas reais, sem leitor de tela real, sem validação clínica; não substitui revisão técnica.

## Consolidação

| ID | Prioridade | Estado | Solução e prova |
| --- | --- | --- | --- |
| PUX-01 | P1 | APROVAR (aplicado) | O aviso pede para copiar o texto; o texto continua no campo |
| PUX-02 | P2 | APROVAR (aplicado) | Foco no aviso quando a sessão termina |
| PUX-03 | P2 | APROVAR (aplicado) | Contador é descrição do campo; só o limite é anunciado |
| PUX-04 | P2 | APROVAR (aplicado) | Plano atualizado no lugar, com o resultado da troca em texto |
| PUX-05 | P2 | APROVAR (aplicado) | "Seu plano mudou desde que você abriu esta tela" ou "Este plano deixou de estar disponível", com foco |
| PUX-B-01 | P1 | APROVAR (aplicado) | A janela fecha quando a troca falha |
| PUX-B-02 | P3 | APROVAR (aplicado) | Papel neutro nos itens; verificação automática sem apontamentos |
| PUX-C-01 | P2 | APROVAR (aplicado) | O foco só vai ao aviso depois de uma ação da pessoa |
| Guardar o rascunho da mensagem durante o login | P3 | REJEITAR | Exigiria gravar texto possivelmente clínico no navegador |
| "Entrar" nos avisos da gestação e das conquistas | P3 | BACKLOG | As telas mostram texto próprio, sem distinguir sessão terminada |

Prova: `octaclin-web/tests/visual/portal-avisos.spec.mjs`, em computador e celular.

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `5347b9f98cea7bc554871960f59f661ca0d33d2befa23570b8fc84dfc5cccda7` |
| Papel | `.codex/agents/octaclin-paciente-ux.toml`, sha256 `a40b1ded5e47739a2710caa5ec9a9a7871b57be7efc11deefaae0515028ff7d7` |
| Saída | `paciente.md`, sha256 `f9ad4c0bb02f33fcf77b20c2558f149ca242ce0f0d93ed9c59ed4de0a31dc8df` |
| Execução | 2026-12-28, agente principal, três passagens (A antes do código, B e C com a tela executada) |
