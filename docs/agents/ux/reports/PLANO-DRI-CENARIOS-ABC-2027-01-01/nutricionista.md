# Nutricionista: parecer separado

Simulação pelo agente principal com o papel `.codex/agents/octaclin-nutricionista-ux.toml`. Não é pesquisa com pessoas.

## Etapa A (proposta)

- **NUX-01 (P1, decisão sobre informação incompleta).** Ao ordenar pelo percentual, nutriente sem percentual não pode aparecer como zero.
  Aceite: ele fica sempre no fim, nas duas ordens.
- **NUX-02 (P2, interpretação).** O filtro não pode sugerir julgamento. Aceite: o texto fala em "% da RDA ou AI", sem "baixo" ou "adequado".
- **NUX-03 (P2, perda de trabalho).** Cenário 2: abrir o cadastro na mesma aba apagaria os cenários. Aceite: outra aba, e os cenários ficam.

## Etapa B (tela executada, computador e celular)

- **NUX-B-01 (P2, risco plausível).** Se a comparação deixa de valer com o filtro ligado, a tabela pode ficar vazia. Aceite: sem comparação, o
  filtro não age e o seletor some.
- **NUX-B-02 (P2, acessibilidade).** "Mais ações" precisa dizer de qual cenário é e se está aberto. Aceite: nome com o cenário e estado
  expandido; foco permanece no botão.

## Etapa C (reavaliação)

Cenários 1 a 3 repetidos, sem P0 ou P1 aberto.
