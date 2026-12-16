# FOOD06 ATV-8: plano por ambiente para as migrations 1083 a 1086 e as flags

> **Estado: NÃO EXECUTADO.** Este é um plano para o proprietário, preparado em 2026-12-08. O agente não se conectou a nenhum
> banco, não rodou migration, não fez deploy e não mudou flags. Nenhuma credencial aparece aqui. Em toda PR o ATV-8 continua
> **AGUARDA AUTORIZAÇÃO OPERACIONAL**.

O plano completa o roteiro `tasks/food06-migracoes-fora-de-banda.md`, que traz a ordem, a checagem de duplicatas antes da 1086 e
o rollback. Ele segue `RUNBOOK_PRODUCAO.md` (seção `BANCO_EXECUTAR_MIGRACOES em producao`) e o `AGENTS.md`:

- confirmar ambiente, banco, branch e role;
- aplicar com a role owner, fora do runtime;
- fazer staging primeiro;
- produção só com evidência e autorização próprias.

## Escopo

| Item | Situação conhecida (sem reconsulta neste ciclo) | Ação do plano |
| --- | --- | --- |
| 1083 `RestricoesAlimentares` | Nunca aplicada em staging nem em produção (handoff da P3) | Aplicar |
| 1084 `ConcessoesPermissaoUsuario` | Segundo o proprietário, já aplicada | Só conferir no ledger |
| 1085 `DelegacoesCarteiraEVinculosRepresentacao` | Nunca aplicada | Aplicar |
| 1086 `ContaUnicaPaciente` | Não aplicada | Aplicar só com 0 duplicatas |
| Flag de tenant `restricoes.clinicas` | Desligada | **Continua desligada.** Só conferir |
| `OCTACLIN_WEB_RESTRICOES_CLINICAS` (web) | Ausente (desligada) | **Continua desligada.** Só conferir |

Aplicar as migrations **não** ativa a funcionalidade. A ativação segue bloqueada por ATV-1 a ATV-9 e é uma decisão separada.

## Decisão prévia: 1087 e 1088 (fora do FOOD06)

A `main` também tem `1720000001087-IndicesConsultaRespostasQuestionario` e `1720000001088-ControleAgendamentosQuestionario`.
Ambas são do trilho de questionários e marcadas `@aplicacao fora-de-banda`.
Se a #691 for mergeada antes da janela, `1720000001089-AvisoLogicoMensagensNotificacao` (agenda/comunicações, também
fora de banda) entra na mesma regra: pendente no `migration:show` exige a mesma decisão (a) ou (b) abaixo.
O mesmo vale para `1720000001090-EstadoGoogleConsulta` (agenda, aditiva) se a #709 for mergeada: ela precisa estar
aplicada **antes** do deploy desse código, porque o ORM passa a selecionar as colunas novas. O `down` da 1090 só é
confiável com papel de manutenção que enxergue todos os tenants (superusuário ou `BYPASSRLS`); sem ele, manter as
colunas e reverter só o código. Rollback de código depois do uso: na ida, com os escritores parados,
`octaclin-backend/scripts/sql/capturar-resumo-google-pre-rollback.sql`; na volta, com os escritores da versão anterior
parados, `octaclin-backend/scripts/sql/reconciliar-resumo-google-pos-rollback.sql` antes do deploy (fora de banda,
mesmo papel, `COMMIT;` manual; registrar a lista de pendências antes do `COMMIT;` e tratá-la antes do `DROP TABLE`). Roteiro em `tasks/food06-r4-691-43-ordem-google.md`, seção Rollback.

O `migration:run` do TypeORM aplica **todas** as pendentes em ordem e não para numa versão escolhida. Antes de começar:

1. Rodar `migration:show` no ambiente alvo e anotar quais versões constam como pendentes (só os nomes).
2. Se 1087, 1088, 1089 ou 1090 estiverem pendentes, decidir com quem é dono desse trilho:
   - **(a)** aplicá-las na mesma janela, com o roteiro e o ensaio delas; ou
   - **(b)** aplicar as do FOOD06 por outro meio controlado que pare na 1086. Esse meio não existe pronto e exigiria um
     procedimento próprio, revisado.
3. Se nada disso estiver decidido, **não rodar**. O plano não autoriza aplicar migration de outro trilho por tabela.

## Pré-condições (cada ambiente)

1. CI verde no SHA da `main` que será publicado, incluindo o job `Backend NestJS` com `pnpm test:rls:testcontainers`.
2. Autorização operacional escrita para **este** ambiente. A de staging não vale para produção.
3. Branch de backup do banco criada no provedor antes de qualquer DDL (passo 1 do runbook).
4. Identificar e anotar, sem copiar valores protegidos:
   - projeto, branch e banco;
   - role owner usada para a migration;
   - role runtime do serviço, que deve estar sem DDL e sem `BYPASSRLS`;
   - `BANCO_EXECUTAR_MIGRACOES=false` no serviço.
5. Janela de baixo uso para a 1086, que trava escritas em `pacientes` enquanto cria o índice.
6. `DATABASE_URL` definida só na sessão local e removida no fim. Nunca em arquivo, histórico, chat, issue ou PR.

## Sequência

### Staging

1. `migration:show` (somente leitura). Anotar as pendentes e resolver a decisão sobre 1087 e 1088.
2. Ledger: conferir que a 1084 consta uma única vez. Se não constar, parar e falar com o proprietário, porque o histórico
   dele diz que foi aplicada.
3. Rodar a checagem de duplicatas da 1086 (consulta em `tasks/food06-migracoes-fora-de-banda.md`) e anotar **só a contagem**.
   Se for maior que 0, não aplicar a 1086 e seguir o caminho descrito naquele roteiro.
4. `migration:run` com a role owner. Depois, `migration:show`.
5. Verificar, por leitura:
   - Ledger: 1083, 1085 e 1086 constam uma vez cada.
   - RLS: `relrowsecurity` e `relforcerowsecurity` verdadeiros em `restricoes_pacientes`, `restricoes_pacientes_revisoes`,
     `avaliacoes_restricoes_pacientes`, `avaliacoes_restricoes_revisoes`, `reconfirmacoes_restricoes`,
     `solicitacoes_restricoes_pacientes`, `mapeamentos_alimento_alvo_locais`, `delegacoes_carteira_profissional` e
     `vinculos_representacao_paciente`. Também as políticas de cada uma em `pg_policies`.
   - Índices: `ux_delegacoes_carteira_ativa`, `ux_vinculos_representacao_ativo` e `ux_pacientes_conta_unica` existem.
   - Tabelas novas vazias: só a contagem.
   - Role runtime: sem `rolbypassrls` e sem dono das tabelas novas.
6. Publicar o backend da `main` e conferir o health check sem "migrations pendentes".
7. Fumaça com conta e paciente **sintéticos**, com as flags desligadas:
   - desativar uma conta de teste;
   - trocar o papel de um usuário de teste;
   - arquivar um profissional de teste;
   - arquivar e eliminar um paciente de teste.

   Essas cascatas leem as tabelas da 1085 mesmo com a flag desligada. As rotas de restrições devem responder 403 (backend, flag
   do tenant) e 404 (BFF da web, flag da web).
8. Registrar o resultado (abaixo) e só então pedir a autorização de produção.

### Produção

Repetir os passos 1 a 7 com autorização, backup e identificação próprios. Duas restrições:

- A fumaça de produção usa só o tenant e as contas sintéticas de verificação já previstos no runbook. Nunca paciente real.
- Não copiar conclusões de staging: cada verificação é refeita e anotada.

## Rollback

| Situação | Ação |
| --- | --- |
| Falha no `migration:run` | O data source não define `migrationsTransactionMode`, então vale o padrão do TypeORM (uma transação para a execução inteira). Uma falha deve desfazer todas as pendentes daquela execução. Conferir com `migration:show` e com a lista de tabelas, sem presumir. Parar, anotar o erro sem dados e não tentar de novo sem análise |
| Backend novo com erro depois das migrations | Reimplantar o commit anterior. As migrations são aditivas e podem ficar |
| Precisa desfazer a 1086 | O `down` remove só o índice. Nenhum dado muda |
| Precisa desfazer 1083 ou 1085 | O `down` só roda com as tabelas vazias. Com a flag desligada, elas continuam vazias; se houver dado, recusa |
| Problema grave de banco | Restaurar a branch de backup, pelo `RUNBOOK_BACKUP_RESTORE.md`, com autorização própria |

Nunca rodar `migration:revert` automaticamente nem com a role runtime.

## Registro do resultado

Uma linha por ambiente em `tasks/food06-atv8-resultado-<ambiente>-<data>.md`, sem segredo e sem identificador de dado:

- data;
- SHA publicado;
- quem autorizou (papel, não contato);
- pendentes antes e depois;
- contagem de duplicatas;
- resultado de cada verificação (PASS ou FAIL);
- fumaça (PASS ou FAIL);
- flags confirmadas desligadas.

Só com esse registro o ATV-8 do ambiente vira PASS. A ativação da flag continua dependendo de ATV-1 a ATV-9.
