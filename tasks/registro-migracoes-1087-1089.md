# Registro de aplicação: migrations 1087, 1088 e 1089

Registro de estado observado. Não é regra durável. O agente não executou nenhuma migration. Quem aplicou foi o
proprietário, fora de banda, em staging e em produção, e comunicou em 2026-12-15.

| Migration | O que faz |
| --- | --- |
| `1720000001087-IndicesConsultaRespostasQuestionario` | Índices `idx_qst_respostas_pagina` e `idx_qst_envios_respondidos` |
| `1720000001088-ControleAgendamentosQuestionario` | Colunas `revisao`, `pausado_em` e `autorizado_por_usuario_id` em `agendamentos_questionario` |
| `1720000001089-AvisoLogicoMensagensNotificacao` | Colunas `aviso_consulta_id`, `chave_aviso_logico` e `reenvio_explicito` e índice `ix_mensagens_notificacao_aviso_consulta` em `mensagens_notificacao` (R4-691-39/48, PR #700) |

## Verificação (2026-12-15)

O proprietário rodou uma consulta só de leitura no SQL Editor do Neon, uma vez em cada ambiente, e enviou o resultado.
A consulta lê só o catálogo, sem dados de paciente.

| Verificação | Esperado | Staging | Produção |
| --- | --- | --- | --- |
| Linhas das três migrations em `migrations` | 3 | 3 | 3 |
| Índices da 1087 | t / t | t / t | t / t |
| Colunas da 1088 | 3 | 3 | 3 |
| Colunas da 1089 | 3 | 3 | 3 |
| Índice da 1089 | t | t | t |
| `mensagens_notificacao` com RLS habilitada e forçada | t | t | t |

A primeira tentativa em produção apontou para outro database do projeto e deu erro, porque a tabela não existia ali.
A consulta foi repetida no database correto, com o resultado acima.

## Limites

- A evidência é o resultado enviado pelo proprietário. O agente não acessou os bancos.
- Este registro não prova deploy do backend nem ativação de flag. A flag continua desligada e a ativação segue bloqueada
  por ATV-1..9.
- Antes do deploy do backend com a #703, conferir os templates e integrações que usem `idExterno` ou `resultadoEnvio`
  (R4-703-16, `tasks/food06-r4-691-42-mapa-notificacoes.md`).
