# Ciclo de vida A — FOOD06 exclui ficha `DELETED` (R4)

Origem: auditorias Codex de 2026-12-08 (ciclo de vida da ficha e M01–M11) e achado P2 da revisão de #677
(`garantirPacienteNoEscopo` ainda não excluía `DELETED`). Decisão do proprietário (2026-12-08): `DELETED` bloqueia tudo
(leitura, escrita e exportação), inclusive para o próprio paciente. `RETENTION_HELD` continua acessível.

## Por que um filtro explícito

A eliminação LGPD (`servico-pacientes.ts`) muda `status_ciclo_vida` para `DELETED` e preenche `deleted_at`, mas não
arquiva a ficha nem limpa o responsável ou a conta do portal. Por isso, `arquivadoEm: IsNull()` e
`profissionalResponsavelId` não bastam: sem o filtro, a ficha eliminada continua alcançável por id.

## Escopo (menor correção)

| Ponto | Arquivo | Efeito |
| --- | --- | --- |
| Escopo de planos | `planos-alimentares/aplicacao/servico-planos-alimentares.ts` (`garantirPacienteNoEscopo`) | `statusCicloVida: Not('DELETED')`. Cobre leitura, criação, edição, M04, M12 (comparar e aplicar cenários), publicação com conferência e contribuições, que dependem desse helper ou de `obterPlanoNoEscopo` |
| Registros factuais | `servico-registros-analise-factual.ts` (`carteira`) | Leitura, histórico, comparação, relatório e registro |
| Equivalências | `servico-equivalencias-plano.ts` (`autorizar`) | Prévia de equivalências |
| Contexto confirmado | `contexto-confirmado-registro.ts` | Defesa em profundidade (chamado depois da autorização) |
| Portal (planos antigos) | `pacientes/aplicacao/servico-portal-paciente.ts` | `obterResumoPortal`, `registrarEscolhaSubstituicao`, `listarPlanosAlimentares` e `obterPlanoAlimentar` recusam com a mesma resposta de "sem paciente vinculado" |

As mensagens e os status não mudam: 404 na equipe e 403 no portal, iguais aos de ficha inexistente ou alheia. Não há
migration nem mudança de contrato HTTP.

## Fora deste escopo (próximas PRs aprovadas)

- `DELETION_PENDING` (negar novas escritas clínicas e manter a leitura da equipe): exige separar leitura e escrita em
  cada writer. Vai numa PR própria.
- CV-01 (`servico-pacientes.ts`, `undefined` em vez de `null` no `save`).
- CV-02, as demais famílias de rotas. Isso inclui o compartilhamento de receitas (`servico-compartilhamento-receitas.ts`,
  `processador-compartilhamento-receitas.ts`), que busca o paciente só por `arquivadoEm`.
- CV-04 (recheck no dispatch de workers e webhooks) e CV-03 (matriz de retenção, só documento).

## Testes

- **Unidade (RED → GREEN).** Planos (`listar` e `criar`), equivalências (`prever`) e portal (lista, detalhe, escolha e
  resumo) falham com a correção revertida e passam com ela. Em cada caso, `RETENTION_HELD` continua acessível. Os
  repositórios falsos dos três specs passaram a entender o operador `Not`.
- **PostgreSQL** (`rls-isolamento-tenant.integracao.spec.ts`, "Ciclo de vida A").
  - Fixture: plano publicado, vínculo do portal e ficha não arquivada, com o mesmo responsável e a mesma conta.
  - Com a ficha em `RETENTION_HELD`, tudo continua acessível. A prévia de equivalências passa pelo escopo e para no
    rascunho (409).
  - Com a ficha em `DELETED`, planos, factual, equivalências e portal recusam.
  - Um retrato do banco (planos, versões, escolhas, registros factuais e contagem de auditoria) fica igual antes e
    depois das recusas.

## Rollback

Revert da PR. A mudança só adiciona predicados de leitura e não grava dados, então o rollback não deixa estado
persistente para trás.

## Revisão Codex R4 (2026-12-09): achado P2 da prova

O primeiro HEAD (`bcdd995c`) foi reprovado só pela prova PostgreSQL. A inspeção estática do delta de produção passou nas
propriedades 1 a 6, 8 e 9.

- **R4-679-01.** A fonte runtime da suíte de RLS não registrava `RegistroAnaliseFactualOrm`, e `factual.listar` falhava
  com `EntityMetadataNotFoundError` antes das recusas. A entidade foi registrada.
- **Resumo do portal.** O caso positivo do resumo lê famílias de CV-02 (agenda, envio de questionários, tarefas,
  materiais e diário rápido) que não estão na fonte runtime. Por isso, o resumo positivo fica no teste de unidade.
  No PostgreSQL fica só a recusa em `DELETED`, que para na consulta da ficha e depende apenas de `PacienteOrm`. O controle
  positivo do portal no banco continua sendo feito por lista e detalhe em `RETENTION_HELD`.

## Re-revisão Codex R4 (2026-12-09): achado P2 da fixture 1081

No HEAD `a7afc3ce`, o R4-679-01 foi encerrado: a suíte de RLS passou nos dois modos de PostgreSQL do CI. A etapa dedicada
de Testcontainers chegou então a uma segunda suíte e falhou.

- **R4-679-02.** A suíte da migração 1081 cria uma tabela `pacientes` reduzida sem `status_ciclo_vida`. O predicado de
  carteira do serviço factual exige essa coluna, e 43 testes falharam com `column PacienteOrm.status_ciclo_vida does
  not exist`. A fixture ganhou `status_ciclo_vida varchar(30) not null default 'ACTIVE'`, igual à migração 1043. A role
  de prova e o filtro de carteira não mudaram.
- As fixtures reduzidas das migrações 1083, 1085 e 1086 também não têm a coluna, mas não usam serviços alterados nesta PR.
