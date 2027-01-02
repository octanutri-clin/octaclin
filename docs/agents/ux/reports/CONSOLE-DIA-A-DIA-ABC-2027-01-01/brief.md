# Brief sintético: cinco ajustes do dia a dia do console (etapas A, B e C)

Base: main em 2027-01-01. Branch `claude/console-dia-a-dia`. Só dados sintéticos.

## Propósito e autorização

O proprietário aprovou em 2027-01-01 uma lista de 16 melhorias fora do R4. Esta PR traz os itens 5 a 9.

## Comportamento atual (lido no código e reproduzido em teste)

1. A lixeira de pacientes mostra os 100 primeiros e não diz que há mais.
2. No celular, o cartão do paciente não tem o botão de convidar para o portal, que existe na tabela do computador.
3. Ao remarcar uma consulta que já passou, o paciente não recebe aviso automático, e a tela não diz isso.
4. Ao exportar a ficha, a clínica recebe um ZIP com PDF e dados técnicos e pode entregar tudo sem precisar.
5. Os pedidos LGPD mostram data e hora em UTC, três horas à frente.

## Proposta

1. Mostrar quantos há, "Carregar mais" e busca por nome, feita na tela, sem enviar o nome ao servidor.
2. O mesmo convite no cartão do celular.
3. Um aviso antes de remarcar e outro depois.
4. Uma frase: se o paciente só quer ler ou imprimir, entregue apenas o PDF.
5. Horário de Brasília, escrito na tela.

## Cenários

1. Dra. Lia procura na lixeira uma ficha entre 130.
2. Dra. Lia convida Ana para o portal pelo celular.
3. Dra. Lia remarca para amanhã a consulta de ontem de Ana.
4. Ana pede a ficha para levar a outra profissional.
5. A gestora confere quando chegou um pedido LGPD.

## Limites

Sem pessoas reais, sem leitor de tela real, sem validação clínica ou jurídica. Nenhuma mudança no servidor.
