# Nutricionista: remover uma alteração e um só nome

Simulações sequenciais pelo agente principal, não independentes. Papel `octaclin-nutricionista-ux`. Sem pessoas reais.

## Etapa A (proposta)

- **NUX-01 (P1, risco plausível).** Depois de remover, os números antigos na tela poderiam ser lidos como os do cenário novo.
  Aceite: o cenário perde o resultado e "Aplicar" fica bloqueado até recalcular.
- **NUX-02 (P2, risco plausível).** A sugestão antiga era unificar em "alternativa", mas o editor já usa essa palavra para a troca
  de alimento. Aceite: a palavra escolhida não tem outro sentido na mesma tela.
- **NUX-03 (P2, risco plausível).** O botão some junto com a linha; quem usa teclado perde o lugar. Aceite: o foco vai para um aviso
  no próprio cenário, que diz o que saiu.
- **NUX-04 (P3, sugestão).** Dois botões "Remover" perto um do outro confundem. Aceite: "Remover alteração" e "Remover cenário".

## Etapa B (tela executada, computador e celular)

- **NUX-B-01 (P2, defeito comprovado, desta mudança).** Sem borda, "Remover alteração" não parecia um botão no celular. Aceite: a
  mesma borda dos outros botões do cenário.

## Etapa C (reavaliação)

Cenários 1 a 4 repetidos no navegador, sem P0, P1 ou P2 aberto. Continua no backlog: desfazer uma remoção com um toque (hoje é
preciso juntar a alteração de novo pelo diálogo) e nome editável para o cenário.
