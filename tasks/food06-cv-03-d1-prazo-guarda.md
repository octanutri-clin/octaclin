# CV-03 D1: o prazo de 20 anos conta todo o prontuário (R4)

Decisão do proprietário de 2026-12-17 (D1): o cálculo dos 20 anos passa a considerar também condutas, planos
alimentares, restrições, gestação e respostas de questionário. Risco: R4 (PHI, eliminação irreversível). Sem migration.

## Fato observado antes da mudança

`solicitarEliminacaoDadosLgpd` só olhava evoluções, antropometria, documentos, consultas concluídas, exames, fotos e
mensagens do portal. Uma ficha cujo único registro recente fosse um plano, uma conduta, uma restrição, uma gestação ou
uma resposta de questionário ia para `DELETED` em vez de `RETENTION_HELD`.

## Regra aplicada

A consulta saiu de `servico-pacientes.ts` para `ultimo-registro-prontuario.ts`. As sete fontes antigas continuam.

| Família nova | Data que conta |
| --- | --- |
| Condutas | criação da conduta; em cada versão, a publicação ou a última edição do rascunho |
| Planos | criação do plano; em cada versão, a publicação, a revisão humana ou a última edição do rascunho; troca escolhida pelo paciente e análises registradas |
| Restrições | restrição, avaliação, revisões e reconfirmações; pedido do paciente, pela criação e pela decisão |
| Gestação | registro da gestação, referências e aceite do termo |
| Questionários e check-in | resposta (criação ou finalização, a mais nova) |
| Diário rápido | data do registro |
| Anexos | confirmação de exame, documento, foto ou diário, mesmo que o anexo tenha sido excluído depois |

**Registro antigo lançado hoje (decisão do proprietário de 2026-12-22):** avaliação, exame, foto, documento e consulta
concluída contam pela data mais nova entre o evento e o lançamento. Digitar hoje um exame de 2001 segura a ficha por
mais 20 anos. A Lei nº 13.787/2018 e a política contam a partir do último registro; esta leitura não é parecer jurídico.

**Consulta concluída depois:** conta também a data em que o desfecho foi lançado (`payload.historico`). Conclusão antiga
sem data válida usa um limite fixo, 2026-12-24: o código que data todo desfecho é anterior a ele. Registrar pagamento não
muda esse limite.

A política v1 diz que alteração administrativa não reinicia o prazo. Por isso:

- arquivar, ativar ou desativar plano e arquivar conduta **não** contam;
- revogar o termo de gestação **não** conta;
- questionário enviado e não respondido **não** conta;
- compartilhar, encerrar ou reabrir a gestação **não** conta: a tabela não guarda data própria desses atos. Contar o
  encerramento como ato assistencial exigiria coluna nova (migration), fora deste escopo;
- colocar em análise ou cancelar um pedido de restrição **não** conta;
- marcar um registro do diário como revisado **não** conta;
- criar rascunho a partir da versão publicada, sem editar, **não** conta;
- arquivar um plano descarta o rascunho e **não** conta. O descarte passou a preservar a data da última edição. Rascunho
  descartado antes desta mudança já perdeu essa data e conta pelo descarte.

## Acesso novo às tabelas de restrições

`guarda-escrita-restricoes.spec.ts` só aceita leitores nominais, aprovados em revisão. `ultimo-registro-prontuario.ts`
entra na categoria "sem conteúdo": lê só datas, e o teste falha se citar coluna cifrada. A data não sai do
serviço de eliminação, que já devolvia o fim do prazo. Aceito na revisão independente de 2026-12-23.

## Dependência: CV-02b lote 4 (#742)

A conclusão do formulário público só trava a ficha antes de gravar a resposta a partir da #742. Sem isso, uma resposta
gravada durante a eliminação ficaria fora do cálculo. Esta branch está empilhada sobre a #742 e só entra depois dela.

## Revisão independente de 2026-12-23 (Codex, `b461d20a`: reprovado, 4 P2)

| Achado | Correção |
| --- | --- |
| R4-744-01 | Diário rápido e anexos assistenciais confirmados entram no cálculo. |
| R4-744-02 | Dependência da #742 declarada e provada com a eliminação chegando antes de a resposta ser gravada. |
| R4-744-03 | O desfecho lançado conta pela própria data, com alternativa explícita para consultas antigas. |
| R4-744-04 | Gestação, pedido de restrição, rascunho clonado e descarte de rascunho não estendem mais a guarda. |

## Revisão independente de 2026-12-24 (Codex, `bafeb801`: reprovado, 2 P2)

R4-744-01 a 03 encerrados pelo revisor.

| Achado | Correção |
| --- | --- |
| R4-744-04 (parte restante) | Consulta legada usa limite fixo no lugar de `atualizado_em`. Revisar o rascunho do plano é tratado como ato clínico, porque a nutricionista atesta o conteúdo, e conta pela data explícita `revisada_em`. |
| R4-744-05 | Mês, dia do mês (com ano bissexto) e horário são conferidos antes da conversão. Evento inválido é ignorado e não esconde outro válido. A validação usa só funções presentes desde antes do PostgreSQL 15 (CI). |

## Efeito em fichas existentes

O prazo é recalculado a cada nova solicitação; nada roda sozinho. Uma ficha `RETENTION_HELD` pode passar a ter
prazo maior na próxima solicitação. Fichas já `DELETED` não mudam.

## Ordem de deploy

A consulta lê as tabelas de restrições (migration 1083), que o [plano por ambiente](food06-atv8-plano-por-ambiente.md)
lista como não aplicada. Sem ela, a solicitação de eliminação dá erro e **nada é apagado** (a transação volta).
Aplicar a 1083 antes do deploy deste código.

## Testes

- **PostgreSQL (`ultimo-registro-prontuario.postgres.integracao.spec.ts`, 70 casos):** cada fonte, sozinha, segura a
  ficha; nenhuma vaza para outra ficha ou outro tenant; mudança administrativa não reinicia o prazo;
  desfecho, pagamento e arquivamento passam pelos serviços reais. As tabelas vêm
  das entidades e a conexão é a do dono, então não prova RLS.
- **RLS (`rls-isolamento-tenant.integracao.spec.ts`):** no esquema real e com a role de runtime, conduta,
  diário, anexo e consulta concluída agora levam a `RETENTION_HELD` e preservam a ficha. O caso CV-01 existente segue provando `DELETED` sem registro. A suíte completa
  roda no CI.
- **Mutações:** desfazer cada correção da revisão, inclusive a trava da ficha na resposta, derruba algum teste.

## Fora do escopo

- Rótulo da base legal (P1) entra depois da #717 e da #718, com migration própria.

## Rollback

Reverter o commit volta ao cálculo anterior. Eliminação feita no intervalo não é reversível, mas esta mudança só
reduz o conjunto de fichas elegíveis.
