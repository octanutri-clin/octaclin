# Brief sintético: acentos nas mensagens do servidor (etapas A, B e C)

Base: main em 2027-01-01. Branch `claude/mensagens-servidor-acentos`. Só dados sintéticos.

## Propósito e autorização

Item 14 da lista aprovada pelo proprietário em 2027-01-01.

## Comportamento atual (lido no código)

Mensagens de erro, lembretes de consulta, e-mails de convite, respostas a pedidos LGPD e documentos emitidos (declaração, relatório de alta e
recibo) saem do servidor sem acento, no meio de telas com acento.

## Proposta

Corrigir só a ortografia, sem mudar o sentido. Ficam de fora login e segurança (R4), agenda (há uma revisão R4 aberta no mesmo arquivo),
marcadores gravados no banco, nomes usados como chave e o termo de consentimento gestacional, que tem versão.

## Cenários

1. Dra. Lia erra um campo do plano alimentar e lê a mensagem.
2. Ana recebe o lembrete da consulta on-line pelo WhatsApp.
3. Ana recebe uma declaração de comparecimento.
4. Ana recebe a resposta do pedido LGPD.

## Limites

Sem pessoas reais, sem envio real de mensagem, sem validação clínica ou jurídica.
