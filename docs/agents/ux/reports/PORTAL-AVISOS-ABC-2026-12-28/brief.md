# Brief sintético: avisos do portal do paciente (etapas A, B e C)

Base: `main` em `99c8863f`. Branch `claude/portal-avisos-e-contador`. Só dados sintéticos.

## Propósito e autorização

O proprietário aprovou em 2026-12-28 três melhorias do backlog: botão "Entrar" quando a sessão termina, com volta à mesma tela;
contador de caracteres na conversa; botão para atualizar o plano quando uma troca de alimento falha.

## Comportamento atual (lido no código e visto no navegador)

- Sessão terminada: o texto "Sua sessão terminou. Entre novamente." aparece no topo, sem botão nem foco. O paciente precisa
  descobrir que "Atualizar" ou "Sair" leva ao login e volta sempre ao início.
- Conversa: o campo aceita 5.000 caracteres. O que passa disso é cortado sem aviso, inclusive ao colar.
- Troca que falha: o aviso pede para recarregar a página. A janela "Confirmar troca" continua aberta por cima dele.

## Proposta

1. "Entrar" no aviso de sessão terminada de cada área do portal. O login devolve à mesma tela. Nada do que foi digitado vai
   para o endereço nem para o armazenamento do navegador; o aviso diz para copiar o texto antes.
2. "N de 5.000 caracteres" abaixo do campo e uma frase quando o limite é atingido.
3. "Atualizar plano" abaixo do aviso da troca. Lê o plano de novo sem sair do lugar e diz se a troca está registrada, se não
   está, se a opção saiu ou se o plano mudou.

## Cenários

1. Bia, no celular, escreve uma mensagem longa durante o trabalho; a sessão termina antes do envio.
2. Seu Antônio, 74 anos, leitor de tela, troca um alimento e a internet cai.
3. Responsável por um adolescente cola um texto maior que o limite.
4. A nutricionista publica outra versão do plano enquanto o paciente está com a tela aberta.

## Limites

Sem pessoas reais, sem leitor de tela real, sem validação clínica. Não muda regra de troca, sessão nem permissão.
