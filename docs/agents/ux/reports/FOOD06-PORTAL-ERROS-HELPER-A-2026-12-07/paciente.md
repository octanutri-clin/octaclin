# Parecer paciente — etapa A (resumo fiel)

Modalidade: subagente do runtime com o papel `octaclin-paciente-ux` como prompt, só com o brief (`brief.md`), 0 chamadas de
ferramenta. Mesmo modelo do coordenador: **não independente**. Sem tela, leitor de tela nem pessoas. Commit base 105ed0a9.

**Positivos:** acabam o inglês, os textos sem acento, "Falha HTTP 500" e HTML; tom neutro, sem culpa, quase sempre com próximo
passo; mensagens de negócio mais claras ("desmarcada", "Escreva uma mensagem antes de enviar").

| ID | Achado | Tipo | Prioridade |
| --- | --- | --- | --- |
| PUX-01 | Falha de conexão ao desmarcar consulta: "Não foi possível concluir agora" pode ser falso; sugerido "Não conseguimos confirmar se a ação foi concluída. Recarregue a página para ver a situação atual antes de tentar de novo." em ações que alteram dados | Risco plausível | P1 |
| PUX-02 | Mensagem longa demais na conversa: não diz quanto reduzir; aviso no topo longe do foco | Risco plausível | P2 |
| PUX-03 | Sessão terminou sem ação visível; sugerido botão "Entrar" e retorno à mesma área | Hipótese de fricção | P2 |
| PUX-04 | Consentimento LGPD sem aceite: texto deve casar com o rótulo; foco/rolagem até a caixa; anúncio | Risco plausível | P2 |
| PUX-05 | "Confira as informações" não indica o campo em formulários longos | Hipótese de fricção | P2 |
| PUX-06 | "Recarregue" pode ser desconhecido no app instalado; sugerido botão ou "Atualize a página" | Hipótese de fricção | P2 |
| PUX-07 | 403 na entrada do portal é beco sem saída; sugerido indicar a quem recorrer | Hipótese de fricção | P2 |
| PUX-08 | "Este acompanhamento está encerrado" pode soar alarmante na gestação; sugerido "Não é possível registrar neste acompanhamento no momento. Se precisar, fale com quem acompanha você." | Hipótese de fricção | P2 |
| PUX-09 | Mensagem de negócio não mapeada vira genérica e perde informação; aceite: teste de cada mensagem e da desconhecida | Risco plausível | P2 |
| PUX-10 | Misturar "tente novamente"/"tente de novo"; "Aguarde um pouco" sem prazo | Sugestão | P3 |

Perguntas: o aviso pode ter botão de ação? "Não conseguimos confirmar" é aceitável? Qual termo padrão para quem atende?
Conclusão do revisor: a mudança melhora clareza e segurança e deve seguir; resolver PUX-01 antes de concluir.
