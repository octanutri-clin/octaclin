# Paciente: parecer separado

Simulação pelo agente principal com o papel `.codex/agents/octaclin-paciente-ux.toml`. Não é pesquisa com pessoas.

## Etapa A (proposta)

- **PUX-01 (P2, risco plausível).** Cenário 3: o aviso fica no topo, longe do botão de publicar. Aceite: numa ação, o foco vai ao
  aviso; o texto continua no campo e o aviso orienta a copiá-lo.
- **PUX-02 (P2, defeito comprovado).** Cenário 1: "Nenhuma conquista compartilhada" junto do aviso de sessão é falso. Aceite: sem
  sessão, a tela mostra só o aviso e "Entrar".
- **PUX-03 (P2, risco plausível).** Cenário 2: chegar a Privacidade no topo da página obriga a procurar a caixa. Aceite: o foco cai
  na caixa dos documentos, também quando os dados demoram a chegar.
- **PUX-04 (P2, risco plausível).** Cenário 4: aviso para quem já aceitou vira ruído. Aceite: só documento obrigatório sem aceite
  conta, e o aviso some depois do aceite.
- **PUX-05 (P2, risco plausível).** A caixa mostra só um resumo de uma linha por documento. Não há como ler o texto completo antes
  de aceitar. Aceite: um link para o texto de cada documento. Depende dos textos finais.

## Etapa B (tela executada, computador e celular)

- **PUX-B-01 (P3, defeito comprovado).** O aviso de erro da gestação ficava na tela depois de uma leitura que deu certo. Já existia.
  Aceite: a leitura seguinte tira o aviso.

## Etapa C (reavaliação)

Cenários 1 a 4 repetidos no navegador, sem P0 ou P1 aberto. PUX-05 segue aberto, fora desta mudança.
