# Nutricionista: parecer separado

Simulação pelo agente principal com o papel `.codex/agents/octaclin-nutricionista-ux.toml`. Não é pesquisa com pessoas.

## Etapa A (proposta)

- **NUX-01 (P2, risco plausível).** Cenário 1: trocar o número pelo nome deixaria as mensagens e o botão "Aplicar Cenário 2" sem
  correspondência na tela. Aceite: o número continua visível junto do nome.
- **NUX-02 (P2, risco plausível).** Cenário 1: dois cenários com o mesmo nome confundem na hora de aplicar. Aceite: nome repetido é
  recusado, com a razão, sem perder o texto digitado.
- **NUX-03 (P2, risco plausível).** Cenário 2: "Desfazer" depois de outra mudança apagaria a mudança mais nova. Aceite: o botão só
  existe enquanto o cenário é exatamente o que a remoção deixou.
- **NUX-04 (P2, risco plausível).** O campo fica dentro do editor do plano. Aceite: Enter salva o nome, e não o rascunho.
- **NUX-05 (P3, sugestão).** Quem dá nome pode achar que ele fica guardado. Aceite: o campo diz que não é gravado.

## Etapa B (tela executada, computador e celular)

- **NUX-B-01 (P1, defeito comprovado).** O nome sumia ao trocar de aba e voltar: o editor recriava o cenário sem ele. Achado pelo
  teste automático. Aceite: o nome volta com o cenário.

## Etapa C (reavaliação)

Cenários 1 a 4 repetidos no navegador, sem P0 ou P1 aberto.
