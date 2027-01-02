# Brief sintético: falhas que dão para repetir e listas que não escondem itens (etapas A, B e C)

Base: main em 2027-01-02. Branch `claude/console-falhas-e-listas`. Só dados sintéticos.

## Propósito e autorização

Itens 2, 4, 6, 7, 9, 10, 11, 12 e 15 da lista aprovada pelo proprietário em 2027-01-02. O item 8 (ver a troca atual quando ela não foi
confirmada) já era atendido pelo botão "Atualizar plano" do portal, registrado em `PORTAL-ENTRAR-ACEITE-ABC-2027-01-01`; nada mudou.

## Comportamento atual (lido no código e reproduzido em teste)

- Rolar a página com o ponteiro sobre um campo numérico em foco troca o valor e a página não rola.
- Sem internet, várias telas mostram o texto do navegador, em inglês ("Failed to fetch", ou "Load failed" no iPhone).
- Listas que falharam só voltam recarregando a página.
- Algumas listas mostram só os primeiros itens sem dizer que há mais.
- A auditoria da clínica mostra e filtra em UTC; Operações volta sempre para "Saúde" ao recarregar.

- No portal, a mensagem que falhou fica no campo, sem dizer se chegou nem ajudar a guardar o texto.
- No portal, a receita retirada pela clínica dava um erro genérico e continuava na lista.

## Proposta

Corrigir cada ponto com os componentes que já existem ("Tentar novamente" dentro do alerta), sem tela nova.

## Cenários

1. Dra. Lia digita o intervalo de dias e rola a página.
2. Dra. Lia abre a fila de revisão sem internet, e a internet volta.
3. O gestor abre os acessos de integração da equipe e a leitura falha.
4. O gestor filtra a auditoria de 01/09, um evento das 22h.
5. Ana, no celular, tem oito notificações no portal.
6. Ana envia uma mensagem e a internet cai antes da resposta.
7. Ana abre uma receita que a clínica retirou enquanto a lista estava na tela.

## Limites

Sem pessoas reais, sem leitor de tela real, sem validação clínica. Login, MFA e sessões da conta ficaram de fora.
