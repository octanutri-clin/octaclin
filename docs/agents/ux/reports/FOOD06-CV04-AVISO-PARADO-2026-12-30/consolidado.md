# FOOD06 CV-04 4a: aviso parado e aviso não confirmado na agenda, etapas A, B e C

## Contexto e execução

- Escopo: correção dos achados R4-788-16, R4-788-17 e R4-788-18 da revisão da PR #788. O cartão da agenda passa a mostrar a situação atual do
  aviso, com o botão de reenvio que já existia.
- Modalidade: **simulações sequenciais pelo agente principal, não independentes**, com os papéis `octaclin-nutricionista-ux` e
  `octaclin-paciente-ux`. Sem pessoas reais.
- Etapa A: código da agenda e regra do servidor, antes de mudar a tela. Etapas B e C: tela executada em Chromium, no computador e no
  celular, com dados sintéticos.
- Limitações: envio real não usado; leitor de tela não testado (só axe na agenda).

## Nutricionista e equipe

- **Positivo:** o cartão deixa de dizer "Pendente" para sempre; o botão é o mesmo das outras falhas.
- **Dificuldade:** quem não abre a agenda não fica sabendo que o aviso parou.

## Paciente

- Não usa esta tela. Ganha por não receber o mesmo aviso duas vezes, e porque a clínica sabe a tempo que precisa falar com ele.

## Achados

| ID | Etapa | Problema | Prioridade | Solução | Estado |
| --- | --- | --- | --- | --- | --- |
| NUX-01 | A | Com a fila fora do ar, o cartão mostrava "Pendente", sem botão, até a consulta começar | P1 | "Envio parado há mais de 10 minutos: avise o paciente ou tente de novo", com o botão | Aplicado |
| NUX-02 | A | Falha sem confirmação parecia "não enviado"; reenviar sem conferir pode avisar duas vezes | P1 | O texto diz que pode ter chegado e pede para confirmar com o paciente | Aplicado |
| NUX-03 | A | Contato associado a outro paciente não tinha explicação nem saída | P1 | O texto pede para conferir o contato na ficha; o reenvio usa o contato da ficha | Aplicado |
| NUX-04 | B | Logo depois do clique, o cartão continuaria dizendo "parado" | P2 | A resposta do reenvio mostra "Pendente" | Aplicado |
| NUX-05 | C | O aviso parado só aparece para quem abre a agenda | P2 | Avisar por outro meio é mudança de produto; fica para decisão do proprietário | BACKLOG |

Nenhum P0. Evidência: `console-regression.spec.mjs` (R4-788-07 e R4-788-17) e `acessibilidade.spec.mjs` (agenda), nos dois tamanhos de tela.
