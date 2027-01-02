# Nutricionista: parecer separado

Simulação pelo agente principal com o papel `.codex/agents/octaclin-nutricionista-ux.toml`. Não é pesquisa com pessoas.

## Etapa A (proposta)

- **NUX-01 (P1, confiança).** Cenário 2: uma aba que não abre não pode derrubar a ficha nem parecer vazia. Aceite: aviso com o nome da aba e "Tentar novamente", com o resto da ficha
  em uso.
- **NUX-02 (P2, ritmo).** Cenário 1: trocar de aba não pode ficar mais lento que hoje. Aceite: adiantar as abas depois que a ficha aparece.

## Etapa B (tela executada)

Com a parte da aba bloqueada, aparece o aviso e a ficha continua. Com a parte liberada, "Tentar novamente" abre a aba. Em uso normal a aba abre sem espera perceptível.

## Etapa C (reavaliação)

Cenários 1 e 2 repetidos, sem P0 ou P1 aberto. O cenário 3 não foi reproduzido com duas versões publicadas.
