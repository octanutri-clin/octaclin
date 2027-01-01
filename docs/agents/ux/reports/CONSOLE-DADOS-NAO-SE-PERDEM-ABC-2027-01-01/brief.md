# Brief sintético: expediente, data à noite e falha que parecia lista vazia (etapas A, B e C)

Base: main em 2027-01-01. Branch `claude/console-dados-nao-se-perdem`. Só dados sintéticos.

## Propósito e autorização

O proprietário aprovou em 2027-01-01 uma lista de 16 melhorias fora do R4. Esta PR traz os itens 1, 2 e 4.

## Comportamento atual (lido no código e reproduzido em teste)

1. Se a leitura do expediente falha, o formulário fica aberto em branco, ou com o horário do profissional anterior, e pode ser salvo.
2. Depois das 21h, antropometria, exames e outras telas sugerem a data de amanhã: a data vinha do relógio em UTC.
3. Quando a leitura falha, várias telas dizem "Nenhuma coleta registrada" ou equivalente.
4. No portal, as preferências de aviso de receitas aparecem desmarcadas quando a leitura falha. Marcar uma grava as três e desliga as outras.

## Proposta

1. O formulário do expediente só abre depois da leitura. Com falha, mostra o erro e "Tentar novamente".
2. A data sugerida é a do relógio de quem usa a tela.
3. Onde a leitura falhou, a tela diz que não foi possível carregar e oferece "Tentar novamente", sem afirmar que a lista está vazia.
4. As preferências do portal só aparecem depois de lidas.

## Cenários

1. Dra. Lia troca do expediente de uma colega para o seu quando a rede falha.
2. Dra. Lia registra uma avaliação às 22h.
3. Dra. Lia abre os exames de Ana e a leitura falha.
4. Ana abre as receitas no portal e a leitura falha.

## Limites

Sem pessoas reais, sem leitor de tela real, sem validação clínica. Nenhuma mudança no servidor.
