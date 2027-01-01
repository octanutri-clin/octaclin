# Brief sintético: cancelar documento emitido (etapas A, B e C)

Base: `main` em `a89856d4`. Branch `claude/documentos-dialogo-cancelar`. Só dados sintéticos.

## Propósito e autorização

O proprietário aprovou em 2027-01-01 a correção deste defeito.

## Comportamento atual (lido no código)

"Cancelar", na lista de documentos emitidos, abre uma caixa do navegador que pede o motivo. "Cancelar" nessa caixa não desiste: o
documento é cancelado, sem motivo. Não há como desfazer.

## Proposta

Uma janela do sistema, com o nome do documento, o motivo opcional e dois botões: "Voltar" e "Cancelar documento". Fechar por qualquer outro
caminho também não muda nada. Se o pedido falha, a janela fica aberta com o motivo.

## Cenários

1. Dra. Lia clica em "Cancelar" no documento errado e quer desistir.
2. Dra. Lia cancela um encaminhamento com motivo, e a conexão cai.

## Limites

Sem pessoas reais, sem leitor de tela real, sem validação clínica. O servidor e as permissões não mudam.
