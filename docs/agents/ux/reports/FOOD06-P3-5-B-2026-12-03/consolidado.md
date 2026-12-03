# Consolidado UX B — FOOD06 P3-5 (2026-12-03)

Seção "Solicitações do paciente" na aba "Restrições" (listar, iniciar análise, responder com prévia) e rótulo "Lista atual
correta" na reconfirmação. Sem P0 nem P1 nas duas perspectivas. **Paciente: aplicável** (a resposta registrada aparece no portal).

## Corrigido nesta PR

- **NUX-01 / PUX-01 (parte da tela do profissional):** o diálogo mostra "Situação atual na lista: {restrição} ({situação})." e
  "Confira se a situação atual corresponde ao que o paciente pediu antes de marcar \"Alterei a restrição\"."
- **PUX-02:** abaixo da prévia, "Confira se a resposta combina com o que foi feito: o paciente verá o título e o texto juntos."
- **NUX-02:** "Ir para a restrição" também dentro do diálogo; fecha, leva o foco ao item e o rascunho (escolha e textos) volta ao
  reabrir, só em memória.
- **NUX-03:** "Respondido com alteração", "Respondido com alteração parcial", "Respondido sem alteração".
- **NUX-07:** sem permissão de gerenciar: "Somente profissional com permissão clínica pode responder a estas solicitações."
- **PUX-03:** já coberto. A allowlist do portal não inclui a anotação, e há canário nos testes de projeção do backend
  (`projecao-portal-solicitacao.spec.ts`) e da web (`scripts/restricoes-portal.spec.ts`).

## Decisão do proprietário (textos do portal, aprovados antes; não alterados aqui)

- **PUX-01 (título):** trocar "Sua informação foi atualizada" por "Sua informação foi revisada e atualizada. Veja abaixo como ela
  ficou." e mostrar o estado atual do item junto da resposta no portal (mudança de portal).
- **PUX-04:** trocar "Sua solicitação foi analisada e não houve alteração" por "Sua solicitação foi analisada. Sua informação continua
  como estava."
- **NUX-06:** responder direto de "Novo", iniciando a análise implicitamente, ou manter o passo explícito (hoje o paciente vê
  "está sendo analisada" entre os dois).

## BACKLOG

- **NUX-04:** autor de "iniciou a análise" e "respondeu" (a API não devolve; junta-se a PUX-02 da P3-4b e NUX-10).
- **NUX-05:** contador de solicitações abertas fora da seção (junta-se ao NUX-08 da P3 e ao NUX-05 da P3-4c).
- **NUX-08:** anotação da equipe recolhida por padrão.
- **PUX-05:** resposta em parágrafo próprio no portal.
- **R4 BAIXA 1:** "Alterei" só é barrado na tela quando a restrição está na revisão 1 criada antes do pedido; nas demais, o backend
  responde 409 e a tela diz "ou a restrição não foi alterada depois do pedido". Resolver de vez exige a data da revisão atual na
  listagem (backend).
- Aviso ao paciente quando a resposta é registrada (pergunta do parecer; já em BACKLOG desde a etapa A).

## Limites

Dois subagentes distintos, cada um com o papel como prompt, só papel e brief, sem ver o parecer do outro; mesmo modelo do
coordenador, não independentes; sem pessoas reais nem leitor de tela (ATV-7). [Nutricionista](nutricionista.md) ·
[Paciente](paciente.md).
