# Ciclo de vida B — FOOD06 nega escrita clínica em ficha `DELETION_PENDING` (R4)

Origem: decisão do proprietário de 2026-12-08: `DELETION_PENDING` nega novas escritas clínicas e mantém a leitura da
equipe. `DELETED` bloqueia tudo; isso já foi entregue no Ciclo de vida A (`tasks/food06-ciclo-vida-a-deleted.md`).
Esta PR fecha a pendência antes do CV-02.

## Fato observado

Hoje nenhum código grava `DELETION_PENDING`: a rotina de eliminação vai direto a `RETENTION_HELD` ou `DELETED`. O
bloqueio é preventivo. Ele também cobre fichas que um procedimento manual ou futuro deixe nesse estado.

## Regra

`exigirFichaAceitaEscritaClinica(status)` (`pacientes/aplicacao/ciclo-vida-escrita-clinica.ts`) usa uma allowlist:

- `ACTIVE`, `ARCHIVED` e `RETENTION_HELD` aceitam escrita.
- `DELETION_PENDING`, `DELETED`, ausente, vazio ou desconhecido respondem 409 (`ConflictException`) e falham fechado.

A leitura não passa por essa regra. A recusa acontece depois da prova de autorização e antes de qualquer gravação, na
mesma transação e com os mesmos locks.

As respostas seguem os padrões existentes:

- Planos e factual devolvem a mensagem fixa do helper.
- Os filtros de restrições já transformam todo 409 na mensagem genérica.

## Escopo

| Ponto | Arquivo | Como distingue leitura de escrita |
| --- | --- | --- |
| Restrições, profissional com concessão | `autorizacao-restricao-clinica.ts` | Parâmetro obrigatório `finalidade: 'leitura' \| 'escrita_clinica'` |
| Restrições, equipe ou portal | `autorizacao-pendencia-restricao.ts` | Mesmo parâmetro, repassado ao portal e à delegação |
| Portal (prova do vínculo) | `autorizacao-paciente-portal.ts` | Mesmo parâmetro |
| Colaborador delegado | `profissionais/aplicacao/servico-delegacoes-carteira.ts` | Mesmo parâmetro. O select passa a trazer `statusCicloVida` |
| Planos | `servico-planos-alimentares.ts` (`garantirPacienteNoEscopo`) | O lock de escrita (`true`) marca escrita clínica. Leituras e origem de cópia usam `pessimistic_read` ou nenhum lock |
| Registros factuais | `servico-registros-analise-factual.ts` (`carteira`) | `escrita=true` só em `registrar`, que também atende `registrarVersao` |
| Portal legado | `servico-portal-paciente.ts` (`registrarEscolhaSubstituicao`) | Recusa depois da busca da ficha |

### Classificação dos chamadores de restrições

- **Escrita clínica:**
  - `confirmar`, `rejeitar`, `inativar` e `alterarReavaliacao`;
  - `iniciarAnalise` e `decidir` das solicitações;
  - avaliação inicial e reconfirmação;
  - registro de pendência ou declaração;
  - `criarPedido` e `cancelarPedido` do portal.
- **Leitura:**
  - `consultar`, `consultarAutoria`, `listar` e `consultarAvaliacao`;
  - `listar` das solicitações;
  - conferência na publicação;
  - `resumo` e `listarPedidos` do portal.

### Ponto aberto para o proprietário

A administração de vínculos de representação (`servico-vinculos-representacao.ts`: registrar, revogar e listar)
ficou como **leitura**. Ela não é escrita clínica. Se o proprietário quiser bloquear novos vínculos em
`DELETION_PENDING`, isso exige uma decisão e é uma troca de uma linha.

## Fora do escopo

- CV-02: as demais famílias, incluindo compartilhamento de receitas e os demais serviços de `pacientes`.
- Workers (CV-04).
- Questionários: o comportamento atual já trata `DELETION_PENDING` como `DELETED`.

## Testes

- **Unidade (RED → GREEN).**
  - O helper cobre todos os estados.
  - As quatro provas de autorização testam `DELETION_PENDING` em leitura (resolve) e em escrita (409), e
    `RETENTION_HELD` em escrita (resolve).
  - Planos: `listar` resolve; `criar` responde 409 e a contagem não muda.
  - Portal legado: lista resolve; escolha responde 409.
  - Sem a implementação, os dois testes de serviço falham e as suítes de autorização não compilam.
  - Fixtures sem estado passaram a usar `ACTIVE`, como no banco (coluna `NOT NULL`, default `ACTIVE`).
- **PostgreSQL** (`rls-isolamento-tenant.integracao.spec.ts`, "Ciclo de vida B"). A ficha fica não arquivada, com o
  mesmo responsável e sem `deleted_at`.
  - Leituras de planos, factual, restrição, portal legado e resumo do portal resolvem.
  - Respondem 409: `criar`, `arquivar`, factual `registrar` (o carregador não é chamado), pendência da equipe,
    declaração do paciente e escolha no portal.
  - O retrato do banco não muda: planos, versões, escolhas, factuais, restrições, auditoria e ficha.

## Rollback

Reverter o commit. Não há migration, dado persistente nem mudança de contrato HTTP além do 409 no estado
`DELETION_PENDING`, que nenhum código grava hoje.
