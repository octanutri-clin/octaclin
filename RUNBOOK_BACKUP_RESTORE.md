# OctaClin - Runbook de backup e restore

Este runbook define como gerar backup PostgreSQL/Neon e validar restore em banco dedicado. Nunca cole `DATABASE_URL`, dump, senha ou connection string real em commits, issues, docs ou chats.

## Politica operacional

- Backup logico: `pg_dump` em formato custom (`--format=custom`) com `--no-owner` e `--no-acl`.
- Periodicidade minima para producao: diario automatizado, antes de migrations sensiveis e antes de alteracoes de billing/LGPD.
- A decisao CV-03 estabelece retencao de ate 30 dias entre a gravacao e a exclusao de cada versao recuperavel. O workflow grava copias diarias e semanais. A politica oculta as copias correntes apos 8 e 27 dias, respectivamente, e o inventario confere o estado das versoes. [Regras versionadas do B2](.github/backblaze-backup-lifecycle.json)
- Restore testado: pelo menos semanal em banco dedicado, e sempre antes do go-live.
- Separacao obrigatoria: `RESTORE_DATABASE_URL` nunca pode apontar para o mesmo banco de `DATABASE_URL`.
- Local de arquivo: `backups/`, ignorado pelo Git.

## Automacao de producao - Fase 219

O workflow `.github/workflows/backup-producao.yml` executa o backup fora do
runtime do produto. O agendamento fica inativo ate a configuracao externa ser
validada e a variable `OCTACLIN_BACKUP_AUTOMATICO_HABILITADO` receber `true`.

### Recursos exclusivos

1. Role Neon `octaclin_backup_producao`: `LOGIN`, `BYPASSRLS`, sem
   `SUPERUSER`, `CREATEDB`, `CREATEROLE` ou escrita em tabelas.
2. Banco Neon `octaclin_restore_fase219`, separado da producao, acessado por
   `neondb_owner` somente durante o teste de restore.
3. Bucket Backblaze B2 privado e exclusivo para backups, diferente do bucket
   de anexos clinicos.
4. Application Key B2 operacional limitada ao bucket de backup, sem limitacao
   de prefixo. Ela precisa de leitura, escrita e listagem de arquivos
   (`readFiles`, `writeFiles`, `listFiles`), leitura de configuracao e retencao
   do bucket (`readBuckets`, `readBucketRetentions`) e leitura por versao
   (`readFileRetentions`, `readFileLegalHolds`). Reserve `writeBuckets` para a
   chave administrativa.
5. GitHub Environment privado `production-backup`.

Depois de criar a role pelo Neon, execute como owner, substituindo apenas o
nome do banco quando necessario:

```sql
ALTER ROLE octaclin_backup_producao BYPASSRLS
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT CONNECT ON DATABASE "Octaclin-db-producao" TO octaclin_backup_producao;
GRANT USAGE ON SCHEMA public TO octaclin_backup_producao;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO octaclin_backup_producao;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO octaclin_backup_producao;
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public
  GRANT SELECT ON TABLES TO octaclin_backup_producao;
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public
  GRANT SELECT ON SEQUENCES TO octaclin_backup_producao;
```

O `BYPASSRLS` e necessario para que o dump contenha todos os tenants; ele nao
autoriza escrita. Nao use `neondb_owner` na URL cotidiana do backup.

### Retencao B2

Teto: nenhuma versao de backup recuperavel alem de 30 dias, contados da
gravacao. O B2 aplica o lifecycle uma vez por dia, e cada prazo pode atrasar
ate uma rodada. Por isso cada regra respeita
`Expiration.Days + NoncurrentDays + 2 <= 30`: `daily/` 8 + 1 + 2 = 11 dias;
`weekly/` 27 + 1 + 2 = 30 dias; `monthly/` 27 + 1 + 2 = 30 dias. A regra
`monthly/` existe so para expirar as copias mensais gravadas antes da politica
v1; o workflow nao grava mais nesse prefixo.

`scripts/backup-retencao-b2.sh` concentra a verificacao:

- `verificar` (workflow, so leitura): ACL privada; Object Lock dentro do teto
  (prazo padrao de ate 27 dias em modo COMPLIANCE ou GOVERNANCE) e lifecycle
  efetivo com as mesmas acoes e prazos por prefixo, incluindo `NoncurrentDays`, exclusao de
  marcadores e cancelamento de multipart. O B2 pode devolver acoes separadas
  em mais regras. Erro ou resposta invalida ao ler o Object Lock falha o
  backup, porque o teto nao foi comprovado. So o erro
  `ObjectLockConfigurationNotFoundError` (bucket sem Object Lock) e aceito.
  A API Native do B2 lista todas as versoes do bucket para verificar prazo de
  bloqueio e legal hold por versao recuperavel.
- `aplicar` (via administrativa, unico caminho autorizado para gravar):
  preflight completo, leitura da politica anterior e inventario, gravacao do JSON
  versionado e conferencia da regra efetiva. Somente a ausencia explicitamente
  confirmada como `NoSuchLifecycleConfiguration` permite aplicar sem politica anterior.
  Se o preflight falhar, nada e gravado.
- `verificar-pos-upload` (workflow, so leitura): repete o inventario e confere as
  novas versoes do dump e dos checksums. Se a configuracao padrao comprovou
  COMPLIANCE, exige o bloqueio em cada nova versao.

O limite de Object Lock considera que a ocultacao pode esperar o fim do
bloqueio. Por prefixo, a prova exige
`max(Expiration.Days, prazo do Object Lock) + NoncurrentDays + 2 <= 30`.
Legal hold ativo, retencao ativa acima do teto ou metadados de versao
ilegiveis bloqueiam a operacao. Versoes antigas desbloqueadas podem aguardar
expiracao sem impedir a aplicacao do lifecycle e o backup. Enquanto houver
versoes com idade superior ao teto, o inventario informa
`retencao=pendencia_expiracao_legada` e a quantidade, sem confirmar o teto.

Aplicacao, por operador autorizado e fora do workflow, com uma Application Key
administrativa temporaria de escopo de conta com `readBuckets`, `writeBuckets`,
`readBucketRetentions`, `listBuckets`, `listFiles`, `readFileRetentions` e
`readFileLegalHolds`. O B2 exige escopo de conta para `writeBuckets`. Confira no
painel a conta, o nome do bucket exclusivo e privado de backup e seu endpoint
regional. A AWS CLI e o inventario Native usam o mesmo par
`AWS_ACCESS_KEY_ID` e `AWS_SECRET_ACCESS_KEY` no ambiente da sessao administrativa.
Revogue essa chave ao final e mantenha a chave operacional restrita ao bucket.

Com o alvo conferido:

```bash
export B2_BACKUP_BUCKET='<bucket-privado>'
export B2_BACKUP_ENDPOINT='https://s3.<regiao>.backblazeb2.com'
bash scripts/backup-retencao-b2.sh aplicar
```

Nao altere as mesmas regras pelo console B2 depois de passar a administra-las
pela API S3. Registre separadamente, sem identificadores:

1. resultado da mutacao (`Lifecycle gravado.` e `Lifecycle efetivo conferido.`);
2. resultado da rodada de backup seguinte (`workflow_dispatch` com
   `restore_test=false`), que repete `verificar` com a chave operacional.
   O disparo manual respeita a opcao mesmo no domingo. O restore semanal
   automatico roda no agendamento de domingo.
3. resultado do inventario pos-upload. Aguarde as rodadas diarias do B2 se
   houver pendencias e somente registre o teto quando o inventario mostrar
   `retencao=comprovado_no_inventario` e zero versoes pendentes.

Mudanca para 30 dias (CV-03, decisao P2): depois do merge, a verificacao exige
as regras de 27 dias e bloqueia o backup ate a aplicacao. Confirme as
capacidades da chave operacional, execute `aplicar` pela via administrativa
e dispare a rodada de backup. Registre os tres resultados acima.

A retencao de historico (PITR) do PostgreSQL no provedor tambem segue o limite
de 30 dias. Ela e configurada no painel do provedor, fora do repositorio; o
valor aplicado deve ser registrado com evidencia do provedor, sem copiar
identificadores ou connection strings.

### Modo economico (backup leve)

O provedor cobra a transferencia do dump em texto. O catalogo publico de
alimentos (`public.alimentos_composicao`) e quase todo o volume e so muda em
importacao. `OCTACLIN_BACKUP_MODO` controla o que vai em cada rodada:

- `completo` (padrao): tudo, todos os dias.
- `economico`: completo no domingo, no dia 1, na rodada manual com
  `restore_test=true` e sempre que faltar uma base confiavel. Nos demais dias,
  parcial: tudo, menos as linhas do catalogo. Dados de clinicas e pacientes vao
  em todas as rodadas.

Base confiavel e o completo corrente mais recente em `weekly/` que cumpra tudo:

- os bytes da versao exata, baixados na propria rodada, tem o SHA-256 registrado;
- a impressao do catalogo (hash das linhas inteiras e das colunas) e a atual;
- tem ate 7 dias e expira depois do parcial no pior caso: maior prazo entre a
  regra de `daily/` e o Object Lock padrao, mais a versao nao corrente e a
  cadencia. Se nao couber, o plano e `completo (completo_expira_antes)`.

O checksum do parcial sobe antes dele, como sonda: recebe do bucket o mesmo prazo que
o parcial receberia. Se o prazo nao couber no da base, ou nao puder ser lido, o
parcial nao e enviado e a rodada publica um completo. O resumo informa a troca.

O prazo do parcial gravado e conferido de novo. Se o bucket mudar entre a sonda e o
envio, o completo do dia sai na mesma chave, mas a versao parcial continua por baixo
ate expirar. Toda rodada economica inventaria todas as versoes, inclusive as
ocultas, e a ultima etapa falha quando um parcial pode durar mais que a base. A base
so conta com os 27 dias enquanto for a versao corrente da chave em `weekly/`. Se a chave
for regravada ou excluida, vale so o Object Lock daquela versao. Nesse
alerta: use o completo do dia; se nao houver, rode `Backup producao` com
`restore_test=true` para gravar um. Nao estenda o bloqueio da base, que passaria do teto de 30
dias. O alerta se repete ate a versao parcial expirar.

Object Lock longo elimina a economia: com o bloqueio padrao de 27 dias, toda
rodada seria completa. Reveja a cota de transferencia antes de aumentar o prazo.

A impressao, o manifesto (migrations, tabelas, RLS e contagens criticas) e o dump
leem o mesmo snapshot do PostgreSQL. Se o catalogo mudar ou o snapshot falhar, a
rodada e completa. Um completo sem snapshot comprovado nunca serve de base.

No modo economico, todo completo tambem vai para `weekly/`. O parcial registra nos
metadados a chave, a versao e o SHA-256 do completo de que depende, alem do
catalogo e do manifesto. Cada copia enviada e conferida por metadados completos e
pelos bytes.

**Um parcial sozinho nao restaura**: falha por chave estrangeira. O script junta
os dois arquivos em uma unica transacao, compara catalogo e manifesto e so entao
confirma. Se algo falhar, o banco dedicado fica como estava.

**Vale para os dois modos:** todo restore do workflow prova, na mesma conexao que
apaga dados, o banco, a role, que nao e a origem e a marca abaixo. Sem a marca, o
restore de domingo falha e abre alerta; o backup do dia ja esta gravado. O
proprietario marca o banco **dedicado** antes do merge desta mudanca, conectado a
ele com o role owner. Nunca grave esta marca no banco de producao:

```sql
select current_database(); -- precisa ser o banco dedicado de restore
comment on database octaclin_restore_fase219 is 'octaclin:restore-dedicado';
```

```bash
# Cliente PostgreSQL 18. APAGA o conteudo do banco dedicado antes de restaurar.
# RESTORE_DATABASE_URL e definida na sessao, sem ir para historico ou chat.
export RESTORE_DATABASE_EXPECTED='<banco-dedicado>'
export RESTORE_ROLE_EXPECTED='neondb_owner'
export OCTACLIN_BACKUP_DATABASE_EXPECTED='Octaclin-db-producao'
bash scripts/backup-banco.sh restaurar-parcial parcial.dump completo.dump '<catalogo>' '<manifesto>'
```

Para restaurar um completo sozinho, com as mesmas variaveis:
`bash scripts/backup-banco.sh restaurar-completo completo.dump`. Um parcial e
recusado antes de o banco ser tocado.

`<catalogo>` e `<manifesto>` estao nos metadados do parcial. Baixe o completo pela
versao registrada em `completoversao` e confira antes o SHA-256 dos dois arquivos.
O script exige as quatro variaveis e recusa a operacao se o banco conectado nao
for o esperado, for o de origem, usar outra role ou nao tiver a marca.

Os scripts nao mostram o erro nativo do PostgreSQL, que pode conter valores de
linha. A saida traz a etapa e o SQLSTATE. `OC000` e identidade do banco, `OC001` e
catalogo divergente e `OC002` e estrutura divergente.

O domingo e contado pelo instante do inicio da rodada, no plano e no restore. Ele
ensaia o parcial mais recente e, em seguida, o completo do dia. A falha
do parcial nao impede a prova do completo. A ultima etapa falha, depois de o backup
estar gravado, se o ensaio do parcial falhou, se houver parcial sem o seu completo,
se um parcial puder durar mais que o seu completo, se houver copia com metadados
incompletos ou se um parcial passar de 50 MB em
texto. A falha abre o alerta de backup do monitor de producao.

Ativacao, com o banco de producao no ar e a retencao de 30 dias ja aplicada:

1. Confira que a marca do banco dedicado foi gravada, como acima.
2. Defina `OCTACLIN_BACKUP_MODO=economico` no Environment `production-backup`.
3. Rode `Backup producao` com `restore_test=false`. O resumo deve dizer
   `completo (plano: sem_completo_valido)`, salvo domingo ou dia 1.
4. Rode de novo com `restore_test=false`, fora de domingo e do dia 1. O resumo
   deve dizer `parcial` e uma transferencia pequena.
5. Rode com `restore_test=true`. O resumo deve dizer `Restore de parcial:
   restaurado` e `Restore dedicado executado: true`. Confira tambem o tamanho do
   banco dedicado: a transacao unica guarda por alguns minutos o conteudo antigo e
   o novo, e o limite do plano precisa comportar os dois.
6. Registre as tres execucoes. Se alguma falhar, volte a variavel para `completo`.

Volta: `OCTACLIN_BACKUP_MODO=completo`. Os parciais ja gravados continuam
restauraveis enquanto o completo correspondente estiver em `weekly/`.

### Secrets e variables do GitHub

Secrets no Environment `production-backup`:

- `OCTACLIN_BACKUP_DATABASE_URL`
- `OCTACLIN_RESTORE_DATABASE_URL`
- `B2_BACKUP_KEY_ID`
- `B2_BACKUP_APPLICATION_KEY`

Variables no mesmo Environment:

- `OCTACLIN_RESTORE_DATABASE_EXPECTED=octaclin_restore_fase219`
- `B2_BACKUP_ENDPOINT`
- `B2_BACKUP_REGION`
- `B2_BACKUP_BUCKET`
- `OCTACLIN_BACKUP_AUTOMATICO_HABILITADO=false`
- `OCTACLIN_BACKUP_MODO=completo` (opcional; ver Modo economico)

Aplique a retencao pela via administrativa (secao Retencao B2) e execute
primeiro `workflow_dispatch` com `restore_test=true`. Confirme o resumo, o objeto remoto e o
restore antes de mudar a ultima variable para `true`. A primeira rodada do cron
tambem deve ser acompanhada.

Aceite inicial concluido em 2026-08-09 nas execucoes `31346127174` (restore
completo) e `31346290507` (caminho operacional com cron habilitado). Acompanhe
as proximas rodadas em GitHub Actions > `Backup producao`.

## Pre-requisitos locais

- `node`.
- `pg_dump` e `pg_restore` no `PATH`.
- `DATABASE_URL` do banco origem.
- Para restore de teste: `RESTORE_DATABASE_URL` apontando para banco vazio/dedicado e `CONFIRMAR_RESTORE_TESTE=SIM`.

## Gerar plano seguro

O plano nao imprime senha real:

```powershell
$env:DATABASE_URL='postgresql://usuario:senha@host/neondb?sslmode=require'
pnpm backup:plan
```

## Gerar backup

```powershell
$env:DATABASE_URL='postgresql://usuario:senha@host/neondb?sslmode=require'
powershell -ExecutionPolicy Bypass -File .\validar-backup-restore.ps1
```

Saida esperada:

- arquivo `.dump` criado em `backups/`;
- `pg_restore --list` executado com sucesso;
- nenhuma credencial impressa no resumo.

## Restore de teste

Use somente banco dedicado para teste de restore:

```powershell
$env:DATABASE_URL='postgresql://usuario:senha@host-origem/neondb?sslmode=require'
$env:RESTORE_DATABASE_URL='postgresql://usuario:senha@host-restore/neondb?sslmode=require'
$env:CONFIRMAR_RESTORE_TESTE='SIM'
powershell -ExecutionPolicy Bypass -File .\validar-backup-restore.ps1 -RestoreTeste
```

### Neon com TimescaleDB gerenciado

Quando o banco dedicado Neon gerenciar `timescaledb`, use
`scripts/executar-restore-dedicado.ps1`. Copie a connection string do banco
dedicado para a area de transferencia local, sem colar a credencial em chat ou
terminal, e execute as etapas abaixo. O utilitario exclui somente a extensao
gerenciada, compara os dados criticos e remove o dump ao final.

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\executar-restore-dedicado.ps1 -BancoOrigem 'banco-producao' -BancoDestino 'banco-restore' -Etapa backup
powershell -ExecutionPolicy Bypass -File .\scripts\executar-restore-dedicado.ps1 -BancoOrigem 'banco-producao' -BancoDestino 'banco-restore' -Etapa restore
powershell -ExecutionPolicy Bypass -File .\scripts\executar-restore-dedicado.ps1 -BancoOrigem 'banco-producao' -BancoDestino 'banco-restore' -Etapa validar
powershell -ExecutionPolicy Bypass -File .\scripts\executar-restore-dedicado.ps1 -BancoOrigem 'banco-producao' -BancoDestino 'banco-restore' -Etapa limpar
```

Depois do restore:

1. Executar `SELECT count(*)` em tabelas criticas.
2. Apontar backend temporariamente para o banco de restore, se necessario.
3. Validar `/health/detalhado`.
4. Validar login e uma leitura por dominio critico.
5. **Reaplicar exclusoes LGPD tombstoned** (ver secao abaixo) antes de
   promover o restore como fonte de producao.
6. Descartar o banco de restore depois da verificacao.

### Reaplicar exclusoes LGPD apos restore (Fase 261)

Um backup e uma fotografia de um instante no passado: uma solicitacao de
eliminacao LGPD (`ServicoPacientes.solicitarEliminacaoDadosLgpd`) atendida
**depois** do ponto no tempo do backup nao esta refletida nele. Restaurar
esse backup sem tratamento traria de volta um dado que ja foi legitimamente
eliminado -- exatamente o que a tabela `tombstones_exclusao_lgpd` existe
para impedir.

Antes de promover qualquer banco restaurado como fonte de producao:

1. Identificar o ponto no tempo do backup restaurado (`pg_backup_start_time`
   do dump, ou o timestamp registrado no plano de backup).
2. No banco de origem (producao, ainda intacto) ou em uma copia do ledger de
   tombstones preservada fora do backup, listar todo tombstone posterior a
   esse ponto com o script versionado, usando a role owner:
   ```bash
   psql "<url-owner-origem>" -v desde='<ponto-no-tempo-do-backup>' \
     -f scripts/lgpd/listar-tombstones-desde.sql
   ```
   `tombstones_exclusao_lgpd` tem RLS forcada, inclusive para o owner sem
   `BYPASSRLS`: um `SELECT` direto sem `app.tenant_id` devolve zero linhas e
   pareceria "nada a reaplicar". O script percorre `tenants`, fixa
   `app.tenant_id` de cada um, aborta com inventario vazio ou divergente e
   emite `tombstones_listagem tenants_existentes=N tenants_verificados=N
   tombstones_pendentes=M`. Conferir `tenants_existentes` com o inventario de
   tenants esperado na origem e registrar `M`; a lista (identificadores, nunca
   dado clinico) fica so no registro protegido da operacao.
3. Para cada linha retornada, confirmar no banco restaurado que o registro
   (`tabela`/`registro_id`) ainda esta no estado anterior a eliminacao (ex.:
   `pacientes.status_ciclo_vida <> 'DELETED'`).
4. Reaplicar a eliminacao **pela aplicacao**, nunca por `UPDATE` manual: uma
   sessao de backend apontada para o banco restaurado chama de novo
   `ServicoPacientes.solicitarEliminacaoDadosLgpd` para cada
   `registro_id` listado. Isso garante que a mesma lógica de negocio (cifra
   do marcador de eliminacao, limpeza de campos, novo tombstone) seja usada
   -- nunca reescreva a coluna cifrada a mao.
5. Limpar residuos de fichas ja `DELETED` no banco restaurado (CV-01). O passo 4
   nao alcanca essas fichas: a aplicacao recusa eliminar de novo uma ficha
   `DELETED`. Um backup anterior ao backfill do CV-01 (secao abaixo) pode trazer
   fichas `DELETED` ainda com contato, nascimento, referencia externa ou
   retencao. Rodar, com a role owner apontada para o banco restaurado:
   ```bash
   psql "<url-owner-do-restore>" -f scripts/lgpd/cv01-contar-residuos-eliminacao.sql
   # se fichas_com_residuo > 0:
   psql "<url-owner-do-restore>" -f scripts/lgpd/cv01-limpar-residuos-eliminacao.sql
   psql "<url-owner-do-restore>" -f scripts/lgpd/cv01-contar-residuos-eliminacao.sql
   ```
   Este e o unico `UPDATE` direto aceito neste procedimento: script versionado,
   revisado e testado, que so grava `NULL` em fichas ja eliminadas. Nao use SQL
   manual no lugar dele.
6. Condicoes de promocao, todas obrigatorias:
   - inventario da reaplicacao fechado: cada um dos `tombstones_pendentes` do
     passo 2 reaplicado no passo 4 ou confirmado ja eliminado no passo 3, com
     a contagem registrada batendo com `M`;
   - ultima contagem do passo 5 com `fichas_com_residuo=0`;
   - nas tres saidas (`tombstones_listagem`, `cv01_contagem` e, se houve,
     `cv01_limpeza`), `tenants_verificados` (na limpeza, `tenants_percorridos`)
     igual a `tenants_existentes` **e maior que zero**, conferido com o inventario de
     tenants esperado no alvo (por exemplo, o do manifesto do backup). Um
     alvo sem tenants nao prova nada: os scripts abortam nesse caso, e um
     `0` registrado a mao nunca promove.
   So entao o banco restaurado pode ser promovido como fonte de producao.

Isto ainda nao tem automacao dedicada (script ou etapa do
`executar-restore-dedicado.ps1`); e um procedimento manual documentado,
registrado aqui como pendente explicito enquanto a Fase 261 nao tiver uma
restauracao real para validar a automacao contra dado de verdade.

### CV-01: residuos em fichas eliminadas antes da correcao

Ate a PR #680, a eliminacao LGPD marcava a ficha `DELETED` mas nao gravava
`NULL` em `contato_criptografado`, `data_nascimento`, `referencia_externa`,
`retention_reason` e `retention_until`. Fichas eliminadas antes dessa correcao
podem manter esses valores. A eliminacao nova ja grava `NULL`.

Scripts versionados (`scripts/lgpd/`):

- `cv01-contar-residuos-eliminacao.sql`: somente leitura, transacao `read only`,
  devolve uma linha `NOTICE` com numeros (nunca valores).
- `cv01-limpar-residuos-eliminacao.sql`: escrita irreversivel e idempotente;
  grava `NULL` so em fichas `DELETED` com residuo e aborta tudo se sobrar residuo.

`pacientes` tem RLS forcada, inclusive para o owner sem `BYPASSRLS`. Os dois
scripts percorrem a tabela `tenants` e fixam `app.tenant_id` de cada tenant
dentro da propria transacao. Os dois abortam (erro, sem linha de sucesso) se o
alvo nao tiver tenants ou se o numero de tenants percorridos divergir de
`tenants_existentes`.

Procedimento de backfill (uma vez por ambiente, fora de banda):

1. Confirmar banco, branch do provider e role owner. Nunca a role runtime.
2. Rodar a contagem. Resultado valido so com `tenants_verificados` igual a
   `tenants_existentes`, maior que zero e igual ao numero de tenants esperado
   no alvo (conferido fora do script). Registrar os numeros.
3. `fichas_com_residuo=0`: nada a fazer; registrar a evidencia e encerrar.
4. `fichas_com_residuo>0`: rodar primeiro em ambiente de ensaio (copia ou
   staging), depois em producao, a limpeza seguida de nova contagem. Esperado:
   `fichas_limpas` igual ao `fichas_com_residuo` anterior e nova contagem com
   `fichas_com_residuo=0`.
5. Nao ha rollback: desfazer recriaria dado eliminado. Copiar para o registro da
   operacao somente as linhas `cv01_contagem`/`cv01_limpeza`.

Backups anteriores ao backfill continuam com os residuos; por isso o passo 5 da
reaplicacao de exclusoes apos restore roda os mesmos scripts.

## Tabelas criticas para conferencias manuais

- `tenants`
- `usuarios`
- `pacientes`
- `profissionais`
- `questionarios`
- `envios_questionario`
- `respostas_checkin`
- `resposta_valores`
- `agenda_consultas`
- `mensagens_notificacao`
- `outbox_eventos`
- `user_action_logs`
- `consentimentos_lgpd`
- `tombstones_exclusao_lgpd`
- `tenant_configuracoes`

## Incidente de perda de dados

1. Congelar deploys e pausar automacoes que escrevem dados.
2. Identificar horario do incidente e ultimo backup valido.
3. Criar banco de restore separado.
4. Restaurar o backup nesse banco.
5. Comparar dados criticos com producao atual.
6. Decidir entre restore completo, restore parcial ou correcao manual auditada.
7. Registrar decisao, horario, responsavel, backup usado e impacto.

## Validacao automatizada

```powershell
pnpm test:backup
node scripts\scan-secrets.mjs
powershell -ExecutionPolicy Bypass -File .\validar-preflight.ps1 -DocsOnly
```
