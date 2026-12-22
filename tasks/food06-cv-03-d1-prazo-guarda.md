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
| Condutas | criação da conduta e última alteração de cada versão |
| Planos | criação do plano, última alteração de cada versão, troca escolhida pelo paciente e análises registradas |
| Restrições | restrição, avaliação, revisões, reconfirmações e solicitações do paciente |
| Gestação | gestação, referências e aceite do termo |
| Questionários e check-in | resposta (criação ou finalização, a mais nova) |

**Registro antigo lançado hoje (decisão do proprietário de 2026-12-22):** avaliação, exame, foto, documento e consulta
concluída contam pela data mais nova entre o evento e o lançamento. Digitar hoje um exame de 2001 segura a ficha por
mais 20 anos. A Lei nº 13.787/2018 e a política contam a partir do último registro; esta leitura não é parecer jurídico.

A política v1 diz que alteração administrativa não reinicia o prazo. Por isso:

- arquivar, ativar ou desativar plano e arquivar conduta **não** contam;
- revogar o termo de gestação **não** conta;
- questionário enviado e não respondido **não** conta;
- encerrar, reabrir ou compartilhar a gestação conta: a tabela não separa os atos. Só pode estender a guarda;
- arquivar um plano que tinha rascunho aberto descarta o rascunho, e isso conta. Também só estende a guarda.

## Acesso novo às tabelas de restrições

`guarda-escrita-restricoes.spec.ts` só aceita leitores nominais, aprovados em revisão. `ultimo-registro-prontuario.ts`
entra na categoria "sem conteúdo": lê só `criado_em` e `atualizado_em`, e o teste falha se citar coluna cifrada. A
data não sai do serviço de eliminação, que já devolvia o fim do prazo. **Este item precisa de aceite na revisão R4.**

## Efeito em fichas existentes

O prazo é recalculado a cada nova solicitação; nada roda sozinho. Uma ficha `RETENTION_HELD` pode passar a ter
prazo maior na próxima solicitação. Fichas já `DELETED` não mudam.

## Ordem de deploy

A consulta lê as tabelas de restrições (migration 1083), que o [plano por ambiente](food06-atv8-plano-por-ambiente.md)
lista como não aplicada. Sem ela, a solicitação de eliminação dá erro e **nada é apagado** (a transação volta).
Aplicar a 1083 antes do deploy deste código.

## Testes

- **PostgreSQL (`ultimo-registro-prontuario.postgres.integracao.spec.ts`, 35 casos):** cada fonte, sozinha, segura a
  ficha; nenhuma vaza para outra ficha ou outro tenant; mudança administrativa não reinicia o prazo. As tabelas vêm
  das entidades e a conexão é a do dono, então não prova RLS.
- **RLS (`rls-isolamento-tenant.integracao.spec.ts`):** no esquema real e com a role de runtime, conduta recente leva a
  `RETENTION_HELD` e preserva a ficha. O caso CV-01 existente segue provando `DELETED` sem registro. Só roda no CI.
- **Mutações:** retirar qualquer um dos 21 trechos `union all` derruba algum teste.

## Fora do escopo

- Rótulo da base legal (P1) entra depois da #717 e da #718, com migration própria.

## Rollback

Reverter o commit volta ao cálculo anterior. Eliminação feita no intervalo não é reversível, mas esta mudança só
reduz o conjunto de fichas elegíveis.
