# Consolidado UX B — FOOD06 P3-5c (2026-12-03)

Linha "Hoje na sua lista" nos pedidos já respondidos do portal. Sem P0 nem P1. **Nutricionista: N/A** (a tela do profissional não
muda; a prévia da resposta só perde a frase "Veja na lista acima", que virou apoio no portal).

## Corrigido nesta PR

- **PUX-02:** "Veja na lista acima como ela ficou." virou apoio do título e some quando o cartão já mostra a situação de hoje.
  Título: "Sua informação foi revisada e atualizada".
- **PUX-03 (parte):** "Hoje na sua lista: {item}" / "Hoje na lista de {nome}: {item}" no lugar de "Como está agora".
- **PUX-04:** "Esta informação não aparece mais na sua lista. A resposta acima explica o que foi feito."
- **PUX-05:** item sem nome vira "um item da lista".
- **PUX-06:** item e selo em linhas separadas.

## Decisão do proprietário

- **PUX-01:** o selo "ainda será conferido" (conferência clínica do item) ao lado de "Conferimos…" (resposta ao pedido) pode parecer
  contraditório. Opções: manter (são coisas diferentes e a resposta é texto livre), ou acrescentar ao selo uma distinção aprovada.
- **PUX-03 (resto):** mostrar a linha só no pedido mais recente sobre o item, ou em todos (hoje: em todos, com "Hoje").

## BACKLOG

- Frase padrão quando um pedido de correção termina em remoção (hoje: só a resposta livre).

## Limites

Um subagente (paciente), com o papel como prompt, só papel e brief; mesmo modelo do coordenador, não independente; sem pessoas nem
leitor de tela (ATV-7). [Paciente](paciente.md).
