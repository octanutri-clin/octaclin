# Brief sintético: avisos de sucesso, confirmações e nome do arquivo da ficha (etapas A, B e C)

Base: `main` em `9ad0843a`. Branch `claude/console-avisos-confirmacao`. Só dados sintéticos.

## Propósito e autorização

O proprietário aprovou em 2027-01-01 três itens: aviso verde de sucesso lido pelo leitor de tela, confirmação que abre na opção
segura e data e hora no nome do arquivo da ficha exportada.

## Comportamento atual (lido no código)

- Em doze telas o aviso verde de sucesso é só visual.
- A confirmação compartilhada abre com o foco em "Fechar" e se apresenta como janela comum.
- A ficha exportada se chama sempre `ficha-paciente.zip`. Duas exportações viram `ficha-paciente (1).zip`.

## Proposta

1. O aviso verde é anunciado, sem mudar de lugar nem de aparência.
2. A confirmação abre com o foco em "Cancelar" (ou no rótulo equivalente) e se apresenta como alerta: título e pergunta são lidos
   ao abrir. Vale também para as confirmações do portal do paciente, que usam o mesmo componente.
3. O arquivo se chama `ficha-paciente-AAAA-MM-DD-HHhMM.zip`, com a hora do aparelho. O nome do paciente fica fora.

## Cenários

1. Dra. Lia usa leitor de tela, arquiva um profissional e precisa saber que deu certo.
2. Rui, recepção, aperta Enter por reflexo quando a janela "Arquivar paciente" abre.
3. Dra. Lia exporta a ficha de duas pessoas no mesmo dia e procura os arquivos na pasta de downloads.
4. Seu Antônio, 74 anos, desmarca uma consulta no portal pelo teclado.

## Limites

Sem pessoas reais, sem leitor de tela real, sem validação clínica. Não muda o que cada ação faz, nem quem pode fazer.
