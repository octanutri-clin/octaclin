# FOOD06 CV-04 4a: reenviar o aviso da consulta passada que foi remarcada, etapas A, B e C

## Contexto e execução

- Escopo: correção do achado R4-788-07 da revisão da PR #788. A consulta criada com horário já passado não gera aviso. Remarcada
  para o futuro, ela precisa aceitar o reenvio pela tela. Nada mais muda na agenda.
- Modalidade: **simulações sequenciais pelo agente principal, não independentes**, com os papéis `octaclin-nutricionista-ux` e
  `octaclin-paciente-ux`. Sem pessoas reais.
- Etapa A: código da agenda e regra do servidor, antes de mudar a tela. Etapas B e C: tela executada em Chromium, no computador e no
  celular, com dados sintéticos.
- Limitações: envio real não usado; leitor de tela não testado (só axe na agenda).

## Nutricionista e equipe

- **Positivo:** o botão é o mesmo que já aparece quando um aviso falha; não há caminho novo para aprender.
- **Dificuldade:** o cartão mostrava o código `consulta_passada`, sem dizer o que houve.

## Paciente

- Não usa esta tela. O efeito é receber o aviso do horário novo quando a clínica pede, e não receber aviso de consulta que já
  começou.

## Achados

| ID | Etapa | Problema | Prioridade | Solução | Estado |
| --- | --- | --- | --- | --- | --- |
| NUX-01 | A | Sem outra pendência, a consulta remarcada não mostrava o botão de reenviar; o servidor aceitaria um pedido que a tela não oferece | P1 | Botão aparece quando a consulta é futura | Aplicado |
| NUX-02 | A | "Ignorado: consulta_passada" é código interno | P2 | "Não enviado: a consulta já tinha começado" | Aplicado |
| PUX-01 | A | Oferecer o botão na consulta que já passou convidaria a um clique sem efeito | P2 | Botão não aparece enquanto o horário já passou | Aplicado |
| NUX-04 | A | Com o canal recusado pelo paciente, a agenda mostraria o código `preferencia_desativada` (R4-788-28) | P2 | "Não enviado: o paciente não aceita este canal", sem botão de tentar de novo | Aplicado |
| NUX-03 | C | Ao remarcar, a tela não lembra que o paciente não foi avisado do horário novo | P2 | Aviso de remarcação é mudança de produto; fica para decisão do proprietário | BACKLOG |

Nenhum P0. Evidência: `console-regression.spec.mjs` (R4-788-07 e R4-788-28) e `acessibilidade.spec.mjs` (agenda), nos dois tamanhos de tela.
