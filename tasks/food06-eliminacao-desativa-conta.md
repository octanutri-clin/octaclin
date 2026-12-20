# Eliminação desativa a conta do portal (FOOD06, ciclo de vida da ficha)

Risco **R4**. A mudança toca auth (conta, sessões e tokens), PHI/PII (e-mail da conta) e dado persistente. A migration
`1720000001091` inclui `acesso_alterado` nos motivos permitidos para revogação de sessões.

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

A eliminação usa uma única transação. Adquire a trava consultiva existente, lê o vínculo no escopo autorizado e trava
a conta `Patient` vinculada com `FOR NO KEY UPDATE` antes da ficha, na mesma ordem do portal. A trava permite o `FOR KEY SHARE`
da chave estrangeira de autoria de uma conversa em andamento. A releitura da ficha sob `FOR UPDATE` revalida o
escopo e o vínculo. Se o vínculo mudou durante a espera, o serviço retorna 409 e a eliminação pode ser solicitada
novamente.

| Resultado | Conta (`usuarios`) | Representações | Tokens e sessões |
| --- | --- | --- | --- |
| `RETENTION_HELD` | `ativo = false`; o e-mail continua cifrado | as que a conta exerce, e também as de quem representa o paciente (`eliminacao`), como na desativação manual | revogados (`acesso_alterado`) |
| `DELETED` | `ativo = false`; `email_hash` recebe o marcador `eliminado:<uuid>`; `email_criptografado` recebe um marcador fixo cifrado; `senha_hash` recebe um marcador que nenhuma senha confere | as que a conta exerce, e as de quem representa o paciente (já existia) | revogados |
| Sem conta vinculada | sem alteração | revoga quem representa a ficha (`eliminacao`) | sem alteração |

- **Só contas de paciente.** As duas atualizações filtram `role = 'Patient'`. Uma ficha ligada por engano a uma conta
  da equipe é eliminada, mas a conta da equipe não muda.
- **Acesso da conta só cai com a conta confirmada (R4-717-01).** Tokens, sessões e representações que a conta exerce
  só são revogados quando a atualização atingiu exatamente uma conta `Patient` do tenant (`affected` na retenção,
  contagem do `update` no `DELETED`). Com conta da equipe, nada da conta é revogado. As representações de quem
  representa o paciente são vínculo da ficha e continuam revogadas nos dois ramos.
- **Marcador de e-mail.** Usa `randomUUID()` para respeitar `unique (tenant_id, email_hash)`. O e-mail original fica
  livre para um novo cadastro.
- **Login.** Continua barrado por `ativo: true` na busca e pelo formato `pbkdf2$...` exigido por
  `ServicoSenhas.verificar`. Antes de criar a sessão e o refresh, a emissão relê sob `FOR SHARE` a conta ativa e
  confirma senha, e-mail e papel recebidos do fluxo de autenticação ou ativação.
- **Credenciais concorrentes.** A renovação e o logout travam conta, sessão e refresh nessa ordem. A redefinição
  trava a conta ativa, revalida o token de uso único e atualiza somente a senha. A eliminação preserva o horário
  gravado em sessões e refresh tokens que já estavam revogados.

## Testes

- **Unidade** (`servico-pacientes.spec.ts`, bloco "eliminação desativa a conta do portal"):
  - `DELETED`: SQL e parâmetros, marcador de senha recusado por `ServicoSenhas`, revogações.
  - Marcadores distintos entre duas eliminações.
  - `RETENTION_HELD`: desativa sem apagar o e-mail, revoga representações nos dois sentidos, ficha preservada.
  - Sem conta: revoga quem representa a ficha e preserva contas, sessões e tokens.
  - Ficha já `DELETED`: 409 sem tocar a conta.
  - As duas leituras da ficha usam o mesmo escopo. A primeira identifica a conta e a segunda confirma o vínculo depois
    dos locks. Vínculo alterado, removido ou criado entre leituras resulta em 409.
  - R4-717-01, nos dois ramos: conta que não é `Patient` (atualização com 0 linhas) não tem tokens, sessões nem
    representações revogados; quem representa o paciente perde o acesso. RED antes da correção (2 falhas).
- **Mutações:** 4 de 4 mortas na v1; na v2, mais 2 de 2 (guarda trocada por `true` em cada ramo).
  - sem o filtro `role` no SQL;
  - marcador fixo;
  - sem o filtro `role` na retenção;
  - sem revogar tokens e sessões.
- **PostgreSQL** (`rls-isolamento-tenant.integracao.spec.ts`):
  - `DELETED` e `RETENTION_HELD` encerram a sessão com `acesso_alterado` e revogam o refresh token da conta
    `Patient`. A conta `Collaborator` e seu acesso são preservados nos dois ramos.
  - Um representante perde acesso à ficha sem conta própria e conserva acesso à outra ficha que representa.
  - Enquanto espera pela conta, a eliminação mantém a ficha disponível para uma leitura do portal. Quando outra
    transação altera o vínculo antes da releitura, a eliminação retorna 409 e preserva as duas contas.
  - Uma conversa com a ficha travada completa a gravação da autoria enquanto a eliminação espera pela ficha.
- **PostgreSQL** (`sessoes-rotacao.integracao.spec.ts`): emissão, renovação, logout e redefinição convergem na trava
  da conta. O logout continua idempotente para conta desativada. A renovação continua detectando reuso.

## Rollback e limite de não reversão

- **Código:** reverter a PR volta ao comportamento anterior para as eliminações futuras.
- **Schema:** aplicar a migration 1091 fora de banda com a role owner, conforme o procedimento de migrations do
  [runbook de produção](../RUNBOOK_PRODUCAO.md), antes do merge. O `down()` restaura o CHECK anterior com um
  único `ALTER TABLE`. Se já houver uma sessão com `acesso_alterado`, o PostgreSQL recusa o rollback e mantém a
  restrição ampliada e o histórico. Nesse caso, revertam somente o código. A substituição da restrição exige lock
  exclusivo na tabela de sessões enquanto o PostgreSQL valida o CHECK.
- **Dados:** o rollback de código e de schema preserva as eliminações e revogações já registradas.
- **Retenção:** não há hoje um fluxo para reativar a conta (nenhum `update ... ativo: true` em `usuarios` foi
  encontrado em 2026-12-17). Reativar exige uma decisão e um procedimento à parte; o e-mail continua cifrado na conta.

## Limites declarados

- **Conta do titular:** o índice da migration 1086 limita cada conta a uma ficha por tenant. A eliminação desativa a
  conta vinculada e encerra as representações que ela exerce, conforme a decisão 2.
- **Fora desta PR:** Google, workers, webhooks, storage e consultas futuras (CV-04). Também ficam de fora o payload das
  consultas e as demais famílias de dados (CV-03).
- **Auditoria:** a revogação usa os tipos de evento já existentes, também para representantes de ficha sem conta
  própria. O tombstone de eliminação continua com o mesmo formato.
- **Revisão independente:** o Codex reprovou a v1 (`7aef7f43`) com R4-717-01 (P2), corrigido na v2. Reconferência
  pendente; até lá, a PR fica em Draft.
