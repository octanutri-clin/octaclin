# Brief sintético: "Entrar" na gestação e nas conquistas, e caminho até o aceite (etapas A, B e C)

Base: `main` em `9ad0843a`. Branch `claude/portal-entrar-aceite`. Só dados sintéticos.

## Propósito e autorização

O proprietário aprovou em 2027-01-01 dois itens do backlog do portal: botão "Entrar" nos avisos da gestação e das conquistas
(restante do PUX-03 de 2026-12-07) e levar o paciente até a caixa de aceite dos documentos (PUX-04 de 2026-12-07).

## Comportamento atual (lido no código)

- Gestação e conquistas: com a sessão terminada, aparece um aviso genérico de indisponível, sem "Entrar". Conquistas ainda diz
  "Nenhuma conquista compartilhada", embora nada tenha sido lido.
- Gestação: o aviso de erro continua na tela depois de uma leitura que deu certo.
- Aceite: documento obrigatório sem aceite só aparece para quem abre Privacidade. O início não diz nada.

## Proposta

1. Os dois avisos dizem "Sua sessão terminou. Entre novamente." com "Entrar", que volta à mesma tela.
2. O início mostra "Falta o seu aceite em N documentos do portal." com "Ver documentos", que abre Privacidade já na caixa.
   "Registrar aceite" fica dentro da caixa. Nada é bloqueado e o aceite continua sendo um toque da pessoa.

## Cenários

1. Bia volta para a aba do portal depois do almoço, com a sessão terminada.
2. Seu Antônio, 74 anos, leitor de tela e teclado, abre o portal depois de uma versão nova dos termos.
3. Rafael escreve uma publicação no círculo e a sessão termina antes do envio.
4. Carla já aceitou tudo.

## Limites

Sem pessoas reais, sem leitor de tela real, sem validação jurídica ou clínica. Não muda sessão, permissão nem o registro do aceite.
