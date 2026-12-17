# Eliminação desativa a conta do portal (FOOD06, ciclo de vida da ficha)

Risco: **R4**. A mudança toca auth (conta, sessões e tokens), PHI/PII (e-mail da conta) e dado persistente. Não há
migration.

## Problema

Antes desta PR, `solicitarEliminacaoDadosLgpd` deixava a conta do portal do titular intacta:

- a conta continuava ativa, com e-mail e senha;
- os refresh tokens e as sessões abertas continuavam válidos;
- a conta mantinha as representações que exercia sobre outros pacientes.

Isso valia tanto para `DELETED` quanto para `RETENTION_HELD`. A lacuna está no inventário da CV-03 (item 3 das
lacunas factuais).

## Decisões do proprietário (2026-12-17)

1. **"Desativar também (Recomendado)"**: em `RETENTION_HELD`, a conta também é desativada.
2. **"Desativar mesmo assim (Recomendado)"**: a conta é desativada mesmo quando representa outros pacientes, e essas
   representações caem junto.
3. **"Apagar e-mail e senha (Recomendado)"**: em `DELETED`, o e-mail (hash e cifrado) e a senha da conta são apagados.

## Comportamento

Tudo acontece na mesma transação, depois da ficha travada `FOR UPDATE`.

| Resultado | Conta (`usuarios`) | Representações | Tokens e sessões |
| --- | --- | --- | --- |
| `RETENTION_HELD` | `ativo = false`; o e-mail continua cifrado | as que a conta exerce, e também as de quem representa o paciente (`eliminacao`), como na desativação manual | revogados (`acesso_alterado`) |
| `DELETED` | `ativo = false`; `email_hash` recebe o marcador `eliminado:<uuid>`; `email_criptografado` recebe um marcador fixo cifrado; `senha_hash` recebe um marcador que nenhuma senha confere | as que a conta exerce, e as de quem representa o paciente (já existia) | revogados |
| Sem conta vinculada | sem alteração | sem alteração | sem alteração |

- **Só contas de paciente.** As duas atualizações filtram `role = 'Patient'`. Uma ficha ligada por engano a uma conta
  da equipe é eliminada, mas a conta da equipe não muda.
- **Marcador de e-mail.** Usa `randomUUID()` para respeitar `unique (tenant_id, email_hash)`. O e-mail original fica
  livre para um novo cadastro.
- **Login.** Continua barrado por `ativo: true` na busca e pelo formato `pbkdf2$...` exigido por
  `ServicoSenhas.verificar`.

## Testes

- **Unidade** (`servico-pacientes.spec.ts`, bloco "eliminação desativa a conta do portal"):
  - `DELETED`: SQL e parâmetros, marcador de senha recusado por `ServicoSenhas`, revogações.
  - Marcadores distintos entre duas eliminações.
  - `RETENTION_HELD`: desativa sem apagar o e-mail, revoga representações nos dois sentidos, ficha preservada.
  - Sem conta: nada muda.
  - Ficha já `DELETED`: 409 sem tocar a conta.
- **Mutações:** 4 de 4 mortas.
  - sem o filtro `role` no SQL;
  - marcador fixo;
  - sem o filtro `role` na retenção;
  - sem revogar tokens e sessões.
- **PostgreSQL** (`rls-isolamento-tenant.integracao.spec.ts`):
  - conta `Patient` relida no banco depois do `DELETED`;
  - conta `Collaborator` ligada à ficha não muda.
  - Roda no CI; localmente fica SKIPPED, porque não há Docker.

## Rollback e limite de não reversão

- **Código:** reverter a PR volta ao comportamento anterior para as eliminações futuras.
- **Dados:** nenhuma migration. O que já foi apagado **não volta**: e-mail e senha das contas de fichas `DELETED`. Esse
  é o objetivo da eliminação.
- **Retenção:** não há hoje um fluxo para reativar a conta (nenhum `update ... ativo: true` em `usuarios` foi
  encontrado em 2026-12-17). Reativar exige uma decisão e um procedimento à parte; o e-mail continua cifrado na conta.

## Limites declarados

- **Conta ligada a mais de uma ficha** (a mesma pessoa em duas carteiras do tenant): a eliminação de uma ficha desativa
  a conta para todas. Segue a decisão 2, porque a conta é do titular.
- **Fora desta PR:** Google, workers, webhooks, storage e consultas futuras (CV-04). Também ficam de fora o payload das
  consultas e as demais famílias de dados (CV-03).
- **Auditoria:** nenhum evento novo de auditoria é gravado por esta mudança; o tombstone da ficha continua igual.
- **Revisão independente:** pendente (Codex). Até lá, a PR fica em Draft.
