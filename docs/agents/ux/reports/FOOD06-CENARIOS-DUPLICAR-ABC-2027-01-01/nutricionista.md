# Nutricionista: parecer separado

Simulação pelo agente principal com o papel `.codex/agents/octaclin-nutricionista-ux.toml`. Não é pesquisa com pessoas.

## Etapa A (proposta)

- **NUX-01 (P2, risco plausível).** Cenário 1: a cópia não pode parecer calculada nem mexer no original. Aceite: a cópia começa como "Ainda não
  calculado", e remover uma alteração dela não muda o outro cenário.
- **NUX-02 (P2, fricção).** Cenário 2: salvar o rascunho não guarda os cenários ao sair do paciente, e o texto antigo não dizia isso. Aceite: o
  diálogo diz "mesmo que você salve".
- **NUX-03 (P2, fricção).** O texto antigo avisava de uma perda que não acontece ao trocar de aba com outra alteração pendente. Aceite: nesse
  caso o diálogo não fala dos cenários.

## Etapa B (tela executada, computador e celular)

- **NUX-B-01 (P3, sugestão).** No celular cada cenário tem quatro botões em duas linhas. Legível, mas um menu de ações pode ser melhor.

## Etapa C (reavaliação)

Cenários 1 e 2 repetidos, sem P0 ou P1 aberto.
