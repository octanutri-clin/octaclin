# Paciente: parecer separado

Simulação pelo agente principal com o papel `.codex/agents/octaclin-paciente-ux.toml`. Não é pesquisa com pessoas.

## Etapa A (proposta)

- **PUX-01 (P1, perda de escolha).** Cenário 4: Ana marca um aviso e perde os outros dois sem saber. Aceite: as opções só aparecem depois de
  lidas.
- **PUX-02 (P2, fricção).** "Nenhuma receita foi compartilhada com você" quando a leitura falhou faz Ana achar que a receita sumiu. Aceite: a tela
  diz que não conseguiu carregar.

## Etapa B (tela executada, computador e celular)

- **PUX-B-01 (P2, regressão encontrada no teste).** Com a sessão encerrada, a tela precisa manter o texto e o botão "Entrar", e não "Tentar
  novamente". Aceite: o teste de sessão encerrada em receitas continua passando.

## Etapa C (reavaliação)

Cenário 4 repetido, sem P0 ou P1 aberto.
