# Brief sintético — mensagens de erro do portal do paciente (etapa A)

Somente dados sintéticos. Sem PII, PHI, secrets ou providers operacionais.

## Contexto

O portal do paciente (web responsiva, uso principal no celular) mostra, num aviso no topo da área, o texto de erro que o
servidor intermediário (BFF) devolve. Hoje esse texto vem direto do backend: às vezes técnico, em inglês, sem acentos ou com
detalhes internos. A mudança faz o BFF responder sempre um texto próprio. A tela não muda; só o texto do aviso.

Ações afetadas: abrir o portal, atualizar perfil, registrar hábitos (check-in), abrir e enviar mensagem na conversa, abrir
formulário respondido, acompanhamento gestacional, desmarcar consulta, marcar material como lido, concluir tarefa, receitas
compartilhadas e preferências de aviso, consentimento LGPD, solicitação LGPD e exportação de dados.

## Textos propostos por situação (qualquer ação)

| Situação | Texto |
| --- | --- |
| Dados inválidos (400/422) | Confira as informações e tente novamente. |
| Sessão terminou (401) | Sua sessão terminou. Entre novamente. |
| Sem acesso (403) | Esta informação não está disponível para a sua conta. |
| Não encontrado (404) | Este conteúdo não está mais disponível. Recarregue a página. |
| Conflito (409) | As informações mudaram enquanto você usava a página. Recarregue e tente de novo. |
| Envio grande demais (413) | O conteúdo enviado é grande demais. Reduza e tente de novo. |
| Muitas tentativas (429) | Muitas tentativas seguidas. Aguarde um pouco e tente de novo. |
| Falha do servidor ou da conexão | Não foi possível concluir agora. Tente novamente em instantes. |

## Mensagens de negócio conhecidas (texto do backend → texto ao paciente)

| Hoje (backend) | Proposto |
| --- | --- |
| Informe ao menos um dado para atualizar. | Altere ao menos um dado antes de salvar. |
| Aceite dos termos, politica de privacidade e LGPD e obrigatorio para registrar consentimento. | Para registrar o consentimento, marque o aceite dos termos e da política de privacidade. |
| Este item do plano nao pode ser concluido pelo portal. | Este item não pode ser marcado como concluído pelo portal. |
| Esta tarefa ja foi concluida. | Esta tarefa já foi concluída. |
| Tarefa cancelada nao pode ser concluida. | Esta tarefa foi cancelada e não pode ser concluída. |
| Esta conversa foi encerrada. | Esta conversa foi encerrada. Recarregue a página para ver a situação atual. |
| Informe uma mensagem. | Escreva uma mensagem antes de enviar. |
| Consulta encerrada nao pode ser cancelada. | Esta consulta já foi encerrada e não pode ser desmarcada. |
| Confirmacao obrigatoria. | Confirme a opção antes de continuar. |
| Confira o termo de consentimento. | Confira o termo de consentimento antes de continuar. |
| Gestacao mudou. Atualize e confira novamente. | As informações da gestação mudaram. Recarregue e confira de novo. |
| Reabra a gestacao antes de registrar. | Este acompanhamento está encerrado. Fale com quem faz seu acompanhamento. |

Exemplos do que hoje pode aparecer e deixa de aparecer: "Usuario nao possui paciente vinculado.", "texto must be shorter
than or equal to 5000 characters", "Falha HTTP 500", texto em HTML.

## Cenários sintéticos para avaliar

1. Júlia tenta concluir uma tarefa que já concluiu em outro aparelho.
2. Marcos (leitor de tela) envia mensagem longa demais na conversa.
3. Ana desmarca uma consulta e a conexão cai no meio.
4. Paulo volta ao portal depois de horas e a sessão expirou.
5. Rita registra o consentimento LGPD sem marcar o aceite.
