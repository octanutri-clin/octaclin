# Parecer paciente — FOOD06 portal: mensagens de erro do plano alimentar (etapa A)

Síntese editorial do coordenador a partir da saída do subagente (modalidade: runtime com papel fornecido como prompt; 0
chamadas de ferramenta). Os IDs, tipos, prioridades e sugestões são os da saída; o texto foi condensado.

## Contexto e limitações declarados

Etapa A, somente plano (brief `6e51888b…7b05`, base `main` 105ed0a9). Sem tela, screenshot, interação, leitor de tela real ou
pessoas. Não é validação clínica nem R4. Listar e abrir plano: N/A, porque a tela já usa textos próprios. FOOD07: N/A.

## Pontos positivos

Fim do inglês e do jargão técnico na troca; acentos corrigidos (melhor leitura e pronúncia no leitor de tela); mensagens com
ação e tom neutro; resposta sem cache ajuda em celular compartilhado; coerência com os textos de lista e plano.

## Achados

| ID | Cenário | Problema | Tipo | Sugestão | Prioridade |
| --- | --- | --- | --- | --- | --- |
| PUX-01 | Bia (400), também 403/404/5xx | O texto não diz que a troca não foi registrada; o aviso pode ser fechado | Hipótese de fricção | Começar com "Sua troca não foi registrada." | P2 |
| PUX-02 | Conta sem vínculo (403) | "Recarregue" não resolve; "liberada para você" soa pessoal | Risco plausível | Texto neutro centrado na opção; não mandar recarregar quando não resolve | P2 |
| PUX-03 | Seu Antônio (404) | "Este alimento não está mais disponível" pode soar como mudança na prescrição | Hipótese de fricção | "Esta opção não está mais disponível no seu plano." | P2 |
| PUX-04 | Baixa familiaridade, app na tela inicial | Não sabe recarregar | Sugestão de melhoria | Botão "Atualizar plano" no aviso, ou backlog | P3 |
| PUX-05 | Leitor de tela | Aviso pode não ser anunciado | Risco plausível | `role="status"`/`aria-live` e "Fechar aviso" | P2 |
| PUX-06 | Responsável, sessão expirada (401) | Pode parecer que a troca será registrada após o login | Hipótese de fricção | "...a troca não foi registrada. Entre novamente e escolha a troca outra vez." | P3 |
| PUX-07 | 409 | Convite a repetir pode confundir se 409 for "já registrada" | Risco plausível | Confirmar o significado do 409 | P3 |
| PUX-08 | 400 por id malformado | Texto impreciso, mas recarregar resolve | Preferência | Sem ação | P3 |

Perguntas de produto: conta sem vínculo chega à tela de trocas? O que o 409 significa nesta rota? O botão "Atualizar plano"
cabe neste item?

Conclusão da persona: sem P0 nem P1; melhora clara; ajustes pequenos de texto recomendados (PUX-01, -02, -03) e verificação do
anúncio (PUX-05).
