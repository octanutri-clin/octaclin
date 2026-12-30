# Paciente: parecer separado

Simulação pelo agente principal com o papel `.codex/agents/octaclin-paciente-ux.toml`. Não é pesquisa com pessoas.

## Etapa A (proposta)

- **PUX-01 (P1, risco plausível).** Cenário 1: ao tocar em "Entrar", a mensagem longa se perde. Sugestão: dizer isso antes do
  botão. Aceite: o aviso orienta a copiar e o texto continua no campo.
- **PUX-02 (P2, risco plausível).** O aviso fica no topo e o botão de enviar fica embaixo; no celular o aviso pode nascer fora
  da tela. Aceite: o foco vai até o aviso quando a sessão termina.
- **PUX-03 (P2, hipótese).** Cenário 2: um contador lido a cada letra atrapalha quem usa leitor de tela. Aceite: o contador é a
  descrição do campo e só o limite é anunciado.
- **PUX-04 (P2, risco plausível).** Depois de "Atualizar plano", a pessoa precisa procurar a troca para saber o resultado.
  Aceite: a tela diz o resultado e não sai do lugar.
- **PUX-05 (P2, risco plausível).** Cenário 4: se o alimento ou o plano sair, o aviso some junto e parece que nada aconteceu.
  Aceite: um aviso diz que o plano mudou.

## Etapa B (tela executada, computador e celular)

- **PUX-B-01 (P1, defeito comprovado).** Depois da falha, a janela "Confirmar troca" continuava aberta e encobria o aviso. O
  defeito já existia. Aceite: a janela fecha e o aviso fica visível.
- **PUX-B-02 (P3, defeito comprovado).** O verificador automático de acessibilidade aponta itens de lista soltos no grupo de
  opções de troca. Já existia.

## Etapa C (reavaliação)

- **PUX-C-01 (P2, defeito comprovado, desta mudança).** Quando a sessão terminava ao carregar a conversa, o foco pulava para o
  aviso no meio da navegação por teclado. O teste de acessibilidade que já existia encontrou. Aceite: o foco só muda depois de
  uma ação da pessoa; no carregamento automático o aviso é anunciado sem mover o foco.

Cenários 1 a 4 repetidos no navegador, sem P0, P1 ou P2 aberto. Continua como hipótese a testar com pessoas: se "copie o texto
antes de entrar" é fácil de seguir no celular.
