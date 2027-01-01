# Brief sintético: janelas do sistema no lugar das caixas do navegador (etapas A, B e C)

Base: `main` com as PRs #801, #802 e #803. Branch `claude/dialogos-do-sistema`. Só dados sintéticos.

## Propósito e autorização

O proprietário aprovou em 2027-01-01 trocar as caixas de pergunta do navegador por janelas do sistema.

## Comportamento atual (lido no código)

Oito telas perguntam por uma caixa do navegador, com título do endereço do site, botões "OK" e "Cancelar" e texto em linha única:
convite pela lista de pacientes, conquistas e círculos (clínica, console e portal), alimentos e medidas personalizados e gestações
(console e portal).

## Proposta

1. A pergunta aparece em uma janela do sistema, com título, consequência e o botão dizendo o que faz.
2. O foco abre na saída segura; nas janelas com texto, abre no campo. Enter por reflexo não confirma.
3. Denunciar um conteúdo, no portal, pede o motivo na mesma janela: antes eram duas caixas seguidas.
4. Um teste do código impede que as caixas do navegador voltem.

## Cenários

1. Dra. Lia convida de novo, para o mesmo círculo, quem já participa.
2. Dra. Lia digita metade de um alimento personalizado e clica em "Cancelar" sem querer.
3. Ana, paciente, denuncia um comentário pelo celular e desiste.
4. Ana troca de aplicativo enquanto lê o termo do acompanhamento gestacional e volta.

## Limites

Sem pessoas reais, sem leitor de tela real, sem validação clínica. O que cada ação faz e quem pode fazer não mudam.
