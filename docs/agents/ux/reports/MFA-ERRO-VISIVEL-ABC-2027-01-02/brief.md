# Brief sintético: erro visível no MFA da conta (etapas A, B e C)

Só dados sintéticos. Correção aprovada pelo proprietário em 2027-01-02.

## Comportamento atual (lido no código e repetido em teste)

Em Segurança da conta, trocar o aplicativo, gerar códigos ou remover o MFA pede a senha. Com a senha certa, a janela fecha e só então a ação é pedida. Se ela falha, o erro é escrito na janela fechada, e a tela não mostra nada.

## Cenário

Dra. Lia remove o MFA do celular antigo, a internet cai e a tela não diz nada. Ela acha que deu certo.
