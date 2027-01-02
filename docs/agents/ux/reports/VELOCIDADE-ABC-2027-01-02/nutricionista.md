# Nutricionista: parecer separado

Simulação pelo agente principal com o papel `.codex/agents/octaclin-nutricionista-ux.toml`. Não é pesquisa com pessoas.

## Etapa A (proposta)

- **NUX-01 (P1, confiança).** Cenário 2: parte que ainda está chegando não pode parecer vazia. Aceite: mostra que está abrindo; se falhar, oferece tentar de novo.
- **NUX-02 (P1, continuidade).** Dividir arquivos não pode mudar texto, ordem nem campo. Aceite: os testes de tela de antes passam sem alteração de conteúdo.

## Etapa B (tela executada)

- **NUX-B-01 (P2, segurança do que foi digitado).** Cenário 3: havia um instante muito curto entre digitar e o aviso de "sair sem salvar" valer. O defeito já existia e é improvável no uso comum. Aceite: a proteção vale assim que o texto aparece.

## Etapa C (reavaliação)

Corrigido. O teste do botão Voltar, que oscilava, passou 16 vezes seguidas. Sem P0 ou P1 aberto.
