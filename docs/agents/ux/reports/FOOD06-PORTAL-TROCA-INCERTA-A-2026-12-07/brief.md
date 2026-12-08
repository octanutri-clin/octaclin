# Brief sintético — FOOD06 portal: troca com resultado incerto (etapa A)

Base: branch `claude/food06-portal-planos-usa-helper` (commit 86ad2b4b). Só dados sintéticos. Nada desta proposta implementado.

## Propósito

A revisão R4 apontou (P2) que, quando registrar uma troca de alimento falha por erro do servidor ou da conexão, o paciente lê
"Sua troca não foi registrada…", mas a troca pode ter sido gravada: o pedido pode ter chegado e a resposta se perdido. O
proprietário aprovou trocar o texto desses casos por um que diga que o resultado não foi confirmado.

## Comportamento atual (lido no código)

- Tela "Trocas liberadas" do plano no portal: o paciente escolhe uma alternativa liberada e confirma. Em erro, a tela mostra a
  mensagem recebida num aviso com botão de fechar (`role="status"`, `aria-live="polite"`), logo abaixo das trocas.
- Ao recarregar a página, a tela mostra qual alternativa está escolhida agora para cada item.
- Repetir a mesma escolha não causa dano: a trilha guarda cada escolha e vale a última; escolher de novo a mesma opção deixa o
  plano igual.
- Mensagens atuais, aprovadas na etapa A de 2026-12-06 (todas dizem que nada foi registrado):

| Situação | Texto atual |
| --- | --- |
| Plano mudou (400) | "Sua troca não foi registrada. Seu plano foi atualizado: recarregue a página para ver as trocas disponíveis." |
| Sessão terminou (401) | "Sua sessão terminou e a troca não foi registrada. Entre novamente e escolha a troca outra vez." |
| Opção recolhida (403) | "Sua troca não foi registrada. Esta opção não está mais liberada no seu plano. Recarregue a página para ver as trocas disponíveis." |
| Opção não existe mais (404) | "Sua troca não foi registrada. Esta opção não está mais disponível no seu plano. Recarregue a página para ver o plano atualizado." |
| Pedido grande demais (413) | "Sua troca não foi registrada. Recarregue a página e escolha a troca outra vez." |
| Muitas tentativas (429) | "Sua troca não foi registrada. Muitas tentativas seguidas: aguarde um pouco e tente de novo." |
| Outro erro, **inclusive servidor (5xx) e falha de conexão do servidor do portal com o backend (502/503)** | "Sua troca não foi registrada. Tente novamente em instantes." |
| Falha de rede no aparelho do paciente (a tela não recebeu resposta) | "Sua troca não foi registrada. Tente novamente." (texto da própria tela) |

Os casos 4xx são recusas reais: nada foi gravado, e o texto atual está correto.

## Proposta (texto para avaliar)

Para 5xx, 502/503 e falha de rede no aparelho, um texto único:

> "Não conseguimos confirmar se sua troca foi registrada. Recarregue a página para ver a troca que está valendo antes de escolher de novo."

Os textos 4xx não mudam. O texto genérico de "outro erro" 4xx (por exemplo 409 ou 422) continua "Sua troca não foi registrada.
Tente novamente em instantes."

## Cenários sintéticos

1. Bia, celular no ônibus, confirma a troca de "pão francês" por "tapioca"; o sinal cai antes da resposta → falha de rede.
2. Seu Antônio, 74 anos, leitor de tela, confirma a troca; o servidor responde erro 500 depois de gravar.
3. Responsável por um adolescente confirma a troca durante uma instabilidade; o portal não alcança o servidor (503) e nada foi
   gravado.

## Limites

- Não muda a lógica da troca nem a tela, só o texto. Sem pessoas reais, sem leitor de tela real, sem validação clínica.
- No cenário 3 nada foi gravado, mas o portal não consegue distinguir isso de um erro depois de gravar; o texto cobre os dois.
