# Nutricionista: parecer separado

Simulação pelo agente principal com o papel `.codex/agents/octaclin-nutricionista-ux.toml`. Não é pesquisa com pessoas.

## Etapa A (proposta)

- **NUX-01 (P1, erro).** Cenário 1: soltar no lugar errado não pode remarcar. Aceite: nada muda sem confirmação, e ela mostra o horário de antes e o novo.
- **NUX-02 (P1, erro).** Consulta que já começou não se move, e horário que já passou não recebe consulta.
- **NUX-03 (P2, clareza).** Cenário 2: o feriado avisa, mas não bloqueia, porque há clínica que atende.
- **NUX-04 (P1, segurança do paciente).** Cenário 3: o nome fica à vista em qualquer altura da ficha.
- **NUX-05 (P1, perda de dado).** Cenário 4: a tela pergunta antes de sair de um texto por salvar.
- **NUX-06 (P1, cópia indevida).** Partir da última evolução não pode apagar o que já foi escrito. A tela diz de que dia é o texto.
- **NUX-07 (P1, técnica).** As calculadoras mostram a conta e não classificam. Ficam desligadas até uma nutricionista conferir.

## Etapa B (tela executada)

- **NUX-B-01 (P2, celular).** O menu preso cobria parte da tela pequena. Aceite: só fica preso no computador.
- **NUX-B-02 (P2, teclado).** O campo em foco podia parar atrás da faixa com o nome. Aceite: a página reserva esse espaço.

## Etapa C (reavaliação)

Os dois foram corrigidos e repetidos no computador e no celular. Sem P0 ou P1 aberto.
