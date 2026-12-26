# FOOD06 — a conversa do portal segue o responsável atual da ficha

- Risco: **R4** (PHI e autorização por carteira).
- Origem: achado da revisão do CV-02b lote 4. Decisão do proprietário em 2026-12-22: corrigir em PR própria.

## Problema

A conversa guarda uma cópia do profissional responsável, atualizada só quando o paciente escreve. A fila, a leitura, a
resposta e o encerramento filtravam por essa cópia. Depois de trocar o responsável da ficha, o profissional anterior
continuava lendo e respondendo, e o novo não via a conversa, até o paciente escrever de novo.

## Correção

- O filtro do papel Professional passa a perguntar à ficha (`pacientes.profissional_responsavel_id`), no banco.
- Conversa fora da carteira responde o mesmo 404 de conversa inexistente.
- Na resposta e no encerramento, a ficha é travada antes e a carteira é conferida de novo depois da trava. Uma resposta
  do profissional anterior que disputa com a troca espera e é recusada.
- O responsável devolvido à equipe é o atual da ficha.
- Fila e detalhe da equipe leem carteira, ficha e mensagens de um instante só (`REPEATABLE READ`). Achado R4-745-01 da
  revisão independente de 2026-12-23: sem isso, uma troca no meio da leitura entregava ao profissional anterior a
  mensagem escrita ao novo.
- A leitura do paciente usa a mesma visão única. Achado R4-745-02 da revisão independente de 2026-12-24: um arquivamento
  no meio da leitura entregava mensagem escrita depois dele. A exportação LGPD já trava a ficha antes de ler.
- SuperAdmin e Collaborator continuam com a visão da clínica inteira.

A coluna copiada continua gravada, mas não decide mais acesso. Não há migration nem correção de dados: conversas antigas
passam a valer pela regra nova no deploy.

## Limites

- Mensagens já lidas pelo profissional anterior não são afetadas.
- A tela aberta dele mostra o que já carregou até a próxima consulta, que responde 404.

## Perspectivas de UX (simulações sequenciais pelo agente principal, não independentes)

- **Nutricionista:** quem assume a ficha encontra a conversa e o histórico na fila, com o mesmo prazo de resposta. Quem
  deixou a ficha não vê mais a conversa. Nenhum texto ou tela muda.
- **Paciente:** não percebe diferença; a dúvida pendente chega ao novo responsável sem precisar ser reenviada.

## Rollback

Reverter o commit. Nenhum dado muda de forma.
