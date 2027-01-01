# Licoes Sistemicas

Registre aqui somente incidente de producao, falso verde, seguranca, recorrencia,
falha sistemica, investigacao cara ou erro com alta chance de repetir. Cada nova
licao deve declarar problema, causa, correcao, como evitar, controle e status.

## 2026-09-09 - Precheck de idempotencia perdeu o commit concorrente

Problema: duas requisicoes simultaneas do mesmo provisionamento receberam `201`
e `409`, em vez de ambas convergirem no tenant vencedor. Causa: a consulta por
referencia ocorreu antes do commit concorrente e a consulta seguinte por slug
ocorreu depois; o precheck tratou o slug visivel como colisao sem comparar sua
referencia. Correcao: reutilizar o tenant encontrado por slug somente quando a
referencia tambem coincide. Como evitar: testes de idempotencia devem cobrir o
interleaving entre leituras, alem da violacao de unicidade no `INSERT`. Controle:
regressoes positiva e negativa de `ServicoCicloVidaTenant.provisionar`, mais a
jornada concorrente do staging descartavel. Status do controle: automated.

## 2026-09-08 - Exit code nativo oculto no preflight PowerShell

Problema: `git diff --check` e `git status` falharam por `safe.directory`, mas o
preflight imprimiu `OK` e terminou com exit code zero. Causa: `Stop` trata erros
do PowerShell, mas nao transforma automaticamente o exit code de processo nativo
em excecao. Correcao: todos os comandos nativos do preflight passam por um
wrapper que verifica `$LASTEXITCODE` e falha fechado. Como evitar: toda nova
chamada nativa nesse orquestrador deve usar o wrapper. Controle: regressao cria
um Git sintetico que retorna `42` e exige falha sem a mensagem final de sucesso.
Status do controle: automated.

## 2026-09-08 - Job AI auditava dependencias sem executar a suite

Problema: o job `AI FastAPI` instalava o lock, compilava e auditava o grafo,
mas nao executava `tests/test_main.py`, embora a matriz declarasse essa prova.
Causa: o comando de testes nao estava ligado ao workflow. Correcao: executar a
suite depois da instalacao verificada por hash. Como evitar: declaracao de gate
deve ser confrontada com o comando real do CI. Controle: o teste do lock tambem
exige `python -m unittest discover -s tests -v` dentro do job AI.
Status do controle: automated.

## 2026-09-08 - Patch de pacote nao garante artefato suportado corrigido

Problema: o scanner informa uma versao corrigida do pacote, mas a imagem-base
oficial fixada ainda nao a incorporou. Causa: disponibilidade foi avaliada no
nivel do pacote, sem distinguir a camada e o artefato realmente consumido.
Correcao: manter o alerta aberto em `aguardando_upstream` somente com
`bloqueioUpstream` explicito, digest observado e condicao de saida. Como evitar:
reconciliar pacote, camada, imagem oficial e arquiteturas antes de chamar um
achado de corrigivel. Controle: gate do inventario SQ-4. Status do controle:
automated.

## 2026-09-07 - Prazo de revisao invisivel ao gate do inventario

Problema: a suite validava o inventario com data fixa e ficava verde apos o
vencimento de uma revisao. Causa: o comando de CI executava somente specs.
Correcao: executar tambem a CLI do validador com o relogio corrente. Como evitar:
manter fixtures deterministicas e validar prazos ativos com a data real no gate.
Controle: regressao da CLI vinculada ao comando de CI, cobrindo o ultimo dia
vigente e o primeiro dia vencido em UTC. Status do controle: automated.

## 2026-08-22 - Migration com DDL no boot do runtime

Problema: deploy tentou DDL com a role runtime e entrou em falha por falta de
`CREATE` no schema. Causa: migration automatica era ligada por default e o painel
de ambiente divergia do documento. Correcao: migrations passaram a ser opt-in e
sao executadas fora de banda com role owner. Como nao repetir: identificar banco,
role e estado de migration antes do deploy. Controle: teste de configuracao,
runbook e staging mutavel. Status do controle: automated.

## 2026-08-18 - Migration presente, mas nao registrada

Problema: uma migration existia no repositorio e nunca seria aplicada. Causa: o
DataSource usa lista explicita e a assercao parcial nao detectava omissao.
Correcao: registrar a migration e comparar o conjunto de arquivos com o conjunto
configurado. Como nao repetir: procurar o registro de artefatos irmaos ao criar
migration, entidade, rota ou DTO. Controle: spec de `opcoes-typeorm.ts`. Status
do controle: automated.

## 2026-08-22 - Health novo medido fora do ambiente real

Problema: um check opcional degradou a saude global em producao. Causa: a regra
foi validada contra configuracao presumida, nao contra o ambiente real.
Correcao: reduzir severidade do check e conferir a configuracao produtiva antes
de declarar aceite. Como nao repetir: producao exige evidencia de producao;
integracao nao e prova substituta. Controle: runbook e regra de evidencia. Status
do controle: documented.

## 2026-08-22 - Ensaio de migration em staging desalinhado

Problema: staging tinha migrations pendentes alem da migration em avaliacao.
Causa: o ensaio nao comparou a altura do schema com producao. Correcao: parar,
reconciliar e repetir o ensaio. Como nao repetir: `migration:show` deve indicar
somente a pendencia planejada antes de rollout. Controle: runbook. Status do
controle: documented.

## 2026-08-20 - CI observado por listagem instavel

Problema: uma consulta paginada sugeriu conclusao antes do run correto terminar.
Causa: `gh run list` e uma janela, nao uma prova do run especifico. Correcao:
esperar e consultar pelo ID do run. Como nao repetir: nunca afirmar CI por nome
ou listagem parcial. Controle: instrucao de ambiente. Status do controle: tested.

## 2026-08-19 - Configuracao do compilador ocultou erros posteriores

Problema: uma falha de configuracao do TypeScript mascarou milhares de erros de
arquivo. Causa: o compilador interrompe analise antes dos arquivos. Correcao:
validar o compilador alvo contra `node_modules` real antes de declarar upgrade
pronto. Como nao repetir: resolver primeiro erros de configuracao e repetir a
checagem completa. Controle: playbook de ambiente. Status do controle: documented.

## 2026-08-19 - Lockfile alterado pela ferramenta errada

Problema: pnpm de versao diferente removeu metadados e um auto-merge deixou
lockfile potencialmente incoerente. Causa: lockfile foi tratado como texto comum.
Correcao: usar a versao fixada, revisar diff e pedir rebase quando dependencias
concorrem. Como nao repetir: validar instalacao congelada antes de merge. Controle:
playbook de ambiente. Status do controle: documented.

## 2026-08-01 - Teste verde pelo motivo errado

Problema: um teste de constraint foi aceito por erro de protocolo, nao pela
constraint. Causa: o teste verificava somente rejeicao. Correcao: conferir codigo
e constraint do erro, usando parametros para `bytea`. Como nao repetir: teste
negativo deve provar o motivo declarado. Controle: regra de evidencia. Status do
controle: documented.

## 2026-08-01 - Dado factual afirmado sem medicao

Problema: impacto de backfill foi descrito sem contar linhas reais. Causa:
inferencia substituiu medicao. Correcao: consultar a fonte antes da afirmacao.
Como nao repetir: numero em prosa vem de comando ou evidencia contemporanea.
Controle: regra de evidencia. Status do controle: documented.

## 2026-08-01 - Ambiente e shell distorceram comandos

Problema: CRLF, PowerShell, Git Bash, glob, PATH e PTY causaram comandos
enganosos ou falhas de execucao. Causa: supor que shell e filesystem sao
intercambiaveis. Correcao: normalizar antes de casar conteudo, usar paths e
comandos apropriados ao shell e confirmar o processo real. Como nao repetir:
consultar o playbook antes de improvisar. Controle: `ENVIRONMENT_PLAYBOOK.md`.
Status do controle: documented.

## 2026-09-21 - Inventario de seguranca venceu e travou main e 15 PRs

Problema: a causa `SQ-2026-004` chegou ao `revisarEm` (2026-09-20) e, na virada
do dia, o check "Governanca de repositorio" passou a falhar em `main` e em todos
os 15 PRs abertos, 13 deles do Dependabot. Nenhum diff causou a falha: ela e
disparada por data. Causa: `capturar-inventario-security-quality.mjs` so roda
onde existe `gh` com escopo `security_events`, ou seja, na maquina de alguem;
nenhum job avisa antes do vencimento. O inventario so envelhece em silencio ate
detonar. Correcao: a revisao foi feita de verdade -- consulta ao registry
mostrou que o digest da base do ia-service, fixado em 2026-09-01, estava
desatualizado; o PR `#293` reancorou no indice atual, o CI provou compatibilidade
e os 3 alertas critical sairam do Security tab, porque o upstream publicou
correcao (5.40.1-6+deb13u1). A causa passou a `mitigado` com a evidencia datada.
Como nao repetir: tratar `revisarEm` como prazo operacional com aviso previo, e
nao como alarme que so toca depois de vencido; renovar data sem revisao e falso
verde, e o SLA por severidade existe justamente para impedir isso. Controle:
workflow `Inventario Security & Quality` (2026-09-22), com dois jobs. O job
`alertar` roda semanalmente e reprova quando alguma causa entra na janela de 7
dias -- e um workflow proprio, fora dos required checks, entao o vermelho
notifica sem travar a fila, o oposto do que acontece quando a causa vence de
fato. O job `capturar` da a captura um lugar onde rodar: o runner tem `gh` e o
job pede `security-events: read`, o que remove a dependencia de alguem ter as
duas coisas na propria maquina. Medido no run 35725722178, nao suposto: com essa
permissao o GITHUB_TOKEN le `branches/main` e `code-scanning/alerts`, mas
devolve 403 em `dependabot/alerts` -- alertas do Dependabot ficam fora do
alcance do GITHUB_TOKEN, e a captura completa exige um token proprio em
`INVENTARIO_GITHUB_TOKEN`, com leitura de Dependabot alerts, Code scanning
alerts e Secret scanning alerts. A captura segue fail-closed nesse caso: snapshot
parcial que se apresenta como completo quebraria a cobertura bijetiva, porque
alerta invisivel nao entra em causa nenhuma e ninguem percebe a falta.
Nenhum dos dois jobs escreve no inventario --
`contents: read` sem excecao -- porque renovar `revisarEm` sozinho seria a
maquina de falso verde; triar alerta em causa continua sendo julgamento com
evidencia. Status do controle: implemented.

## 2026-09-29 - Build web dependia de resposta externa de fonte

Problema: o Demo Local Smoke do PR #346 falhou em `next/font/google` antes do
smoke visual, com `Cannot read properties of null (reading '1')`. O job Web do
mesmo PR passou; falha com a mesma assinatura ja havia ocorrido no PR #311.
Causa exata da resposta externa nao foi observada, mas o build dependia do CSS
fornecido pelo Google Fonts. Correcao: manter IBM Plex Sans e Mono em WOFF2
locais, obtidos de revisao fixa do repositorio oficial da IBM, com integridade
comparada aos Git blobs e licenca OFL incluida. Como nao repetir: nao depender
de download de fonte em tempo de build. Controle: `next/font/local` no layout
web; CI do PR #346 ainda precisa validar o controle. Status do controle:
implemented locally, pending CI.

## 2026-09-30 - Nova fila quebrou mocks e reflow do smoke visual

Problema: no PR #349, testes focados da Fase 295 passaram, mas o Demo Local
Smoke encontrou dez falhas Playwright em outras telas e viewports. Causa: mocks
do portal e de configurações não acompanharam o novo título/contrato; o mock
genérico `[]` da fila derrubava Comunicações, e os controles da fila excediam
320 px em zoom 400%. Correção: alinhar os mocks, validar o formato da resposta
antes de atualizar o estado e permitir quebra de linha dos controles. Como não
repetir: ao acrescentar API ou campo obrigatório em tela compartilhada, revisar
os mocks de smoke globais e o reflow antes do PR. Controle: regressão de resposta
inválida e 12 cenários Playwright desktop/mobile passaram localmente. O segundo
CI do PR #349 apontou três rótulos “Status” no filtro novo; `test:linguagem`
passou localmente após a correção. Como não repetir: rodar o gate de linguagem
antes de enviar mudanças de microcopy ou seletores. Novo CI pendente. Status do
controle: implemented locally, pending CI.

## 2026-10-14 — Fixtures de uma fase contaminaram a listagem de outra

Problema: novos testes PostgreSQL persistiam planos no paciente compartilhado
da suíte; a listagem de uma regressão adjacente recebeu itens extras. Os testes
novos isolados passavam, mas o CI integral revelou o acoplamento. Correção:
fixtures próprias de paciente/profissional/usuário para os novos casos, sem
alterar o runtime nem afrouxar as expectativas da regressão. Controle: o harness
local seleciona conjuntamente os casos novos e a regressão adjacente; RED
reproduzido e GREEN confirmado em PostgreSQL real. Como não repetir: em suítes
com estado persistente, separar a identidade dos fixtures por cenário e conferir
as leituras posteriores que dependem dos mesmos recursos. CI integral permanece
obrigatório; prova parcial não encerra esse gate.

## 2026-10-31 — Detalhe assíncrono não pode escapar da invalidação do painel

Na primeira integração factual FOOD06, o painel PA06 limpava o próprio resultado
ao conferir foco/online, mas o detalhe filho mantinha os números antigos. Uma
revogação confirmada não retirava a tabela. Controle: revisão monotônica de
leitura compartilhada, gate de apresentação e abort no detalhe, além da chave de
paciente/seleção/revisão. Testar tanto a resposta antiga liberada durante a
revalidação quanto a revogação posterior. Não basta comprovar o fluxo positivo
ou mudar somente o texto do erro; a prova deve observar que os dados saem da tela.
Revisão independente identificou/reproduziu e reavaliou a correção. Isso preserva
a autorização do backend, não a substitui por controle visual.
## 2026-11-06 — Lint focado inclui fixtures e testes novos

O lint local do incremento BFF FOOD06 cobriu rota e biblioteca, mas não a fixture
adicionada ao spec. O CI identificou `no-explicit-any` nesse teste e bloqueou Web
/ PR Gate. Correção: tipagem inferida da fixture e remoção de campos com Reflect
no cenário negativo, sem silenciar a regra ou reduzir asserts. Controle: executar
lint sobre todos os arquivos alterados, inclusive testes, e o lint integral antes
do checkpoint de interface. O PASS de um subconjunto continua limitado aos paths
executados; não substitui o CI do HEAD.

## 2026-11-06 — Submit de formulário em portal React

Ao integrar a consulta M11 em um modal do editor, o submit do formulário filho
propagou pela árvore React até o formulário do editor, apesar de o portal estar
fora dele no DOM. A consulta fechou durante a tentativa de submissão do pai;
a trace verificada não demonstrou gravação clínica. Correção delimitada:
preventDefault e stopPropagation no submit da consulta. Controle: testar Enter
com o componente dentro do modal real, exigir lookup utilizável e nenhuma
confirmação/save antes da ação explícita. A prova isolada do componente fora do
editor não cobre essa fronteira de interação.

## 2026-11-09 — Bump de base Python deixou o gate de limpeza do pip vacuamente verde

A #481 subiu a base da imagem do serviço de IA de Python 3.14 para 3.15. As rotas
de remoção do pip em `octaclin-ai-service/Dockerfile`, o `caminhos_ausentes` do
harness em `trivy.yml` e o teste de Dockerfile continuavam em `python3.14`. O
harness fazia `test ! -e` num caminho que não existia mais: passava sempre, e o pip
vendorizado (certifi, urllib3, msgpack, setuptools) voltou à imagem. A recaptura do
inventário da main revelou 9 alertas novos, um critical (SQ-2026-257), sem que
nenhum check de PR reprovasse. Controle: o teste de Dockerfile agora deriva a
versão menor do Python da tag do `FROM` e exige a mesma versão no `Dockerfile` e no
`trivy.yml`. Regra geral: um gate "ausente" que aponta para um caminho versionado
precisa derivar a versão da mesma fonte da imagem; prova negativa sobre um caminho
inexistente não prova nada. Confirmar o efeito real exige o build/harness do CI e a
próxima varredura da main (não verificado localmente: sem Docker daemon).

## 2026-11-13 — Inventário RLS deve preservar tabelas sem exclusão

A tabela de concessões foi criada com SELECT/INSERT/UPDATE por tenant e exclusão
proibida para preservar histórico. O inventário RLS agregado ainda exigia DELETE
por padrão, reprovando o backend nas duas PRs empilhadas apesar das provas dedicadas.
Controle: incluir a tabela na lista nominal de estado sem exclusão, que exige
exatamente as três políticas isoladas e recusa DELETE/ALL. Ao adicionar uma tabela
com retenção, executar também o inventário agregado; a prova dedicada da migration
não substitui esse gate. Nunca ampliar privilégios para satisfazer o verificador.

## 2026-11-13 — Sanitização de erro não protege parâmetros do logger SQL

Na revisão da P2, a configuração compartilhada habilitava o logger padrão do
TypeORM fora de `production`. Uma consulta ou falha poderia imprimir parâmetros
antes de o serviço sanitizar sua resposta; a reprodução usou apenas um canário
sintético e não demonstra vazamento em ambiente real. Controle: manter o logging
SQL do TypeORM desabilitado em todos os ambientes e testar a configuração e o
comportamento do logger com parâmetro sintético. Reativá-lo sem redação efetiva
reintroduz o risco; os testes não comprovam configuração ou logs de provedores.

## 2026-11-14 — Parâmetro SQL reutilizado em fixture PostgreSQL

Na prova sintética de ausência FOOD06, o mesmo parâmetro era usado como coluna
varchar e em comparações condicionais, e o PostgreSQL recusou a inferência de
tipos; o Backend falhou antes de percorrer as combinações. A fixture passou a
enviar autor e instante confirmados em parâmetros próprios. O controle é executar
as combinações no PostgreSQL do CI: typecheck e mocks não validam inferência SQL.

## 2026-11-16 — `UPDATE ... RETURNING` por `query()` devolve `[linhas, contagem]`

Na P2d-3a, o CI em PostgreSQL contou duas auditorias para uma única revogação de
vínculo. Causa: `EntityManager.query()` do TypeORM com PostgreSQL devolve o par
`[linhas, contagem]` para `UPDATE`/`DELETE` (só as linhas para `SELECT`/`INSERT`);
as cascatas de revogação de vínculos e de delegações (esta já mergeada na P2d-2)
iteravam o par e gravavam auditoria extra com `recurso_id` nulo. A revogação em si
estava certa. Os testes unitários simulavam o formato errado, e o teste de banco da
P2d-2 não contava a auditoria. Controle: `linhasDeUpdateReturning`
(`infraestrutura/banco-dados/linhas-update-returning.ts`) aceita só o formato real
e falha fechado; mocks de `UPDATE` usam `[linhas, contagem]`; provas em banco
contam a auditoria por linha. Mock não substitui o formato do driver.

## 2026-11-18 — Advisory sem correção publicada derruba o gate de audit de todas as PRs

Na #555 (só web), o job Mobile Expo reprovou em `pnpm audit:security` por um advisory publicado depois da última
mudança do lockfile: GHSA-fc5q-39xc-vjpf (`picomatch`, ReDoS, alta), dependência indireta de Expo/React Native
(metro, codegen, jest-util), com faixa `<=4.0.7` e nenhuma versão corrigida no npm. O `pnpm audit` consulta a base
na hora da execução, então o mesmo job reprova a `main` e qualquer PR, sem relação com o diff. Decisão do
proprietário: exceção temporária. Controle: `EXCECOES_TEMPORARIAS` em `octaclin-mobile/scripts/audit-seguranca-lib.mjs`
aceita só o advisory exato (pacote, faixa e gravidade), sem avisos silenciados e sem nenhum outro advisory, até
**2026-12-18**; o audit imprime `ATENCAO` com o prazo. Publicada a correção, a faixa muda e o gate volta a reprovar,
exigindo atualizar a dependência; vencido o prazo, também. Exceção nova exige decisão do proprietário, teste e prazo;
nunca usar `muted` nem afrouxar a regra geral. O app segue NO-GO para distribuição.

## 2026-12-03 — Merge com conflito commitado porque o gate não interrompia o comando

Problema: ao atualizar a branch da P3-11 com a `main`, o conflito em `MATRIZ_CONFIABILIDADE_TESTES.md` foi commitado e enviado
com os marcadores. `git diff --check` acusou, mas o commit e o push vieram no mesmo comando. Causa: (1) a saída do `git merge`
foi cortada com `tail`, e só o conflito do BACKLOG ficou visível; (2) os gates eram encadeados com `;`, sem `set -e` nem `&&`;
(3) `git diff --check` sem argumentos só olha o que não está no índice, e não a branch inteira (linhas em branco no fim de
arquivos já commitados passaram). Correção: commit seguinte resolvendo o conflito e as linhas em branco, sem reescrever
histórico. Como evitar: depois de um merge, conferir `git diff --name-only --diff-filter=U` (ou `git grep` dos marcadores)
antes de commitar; rodar os gates com `set -e` ou `&&` antes de `git commit` e `git push`; antes do push, rodar
`git diff --check origin/main HEAD`. Controle: só esta rotina manual e o item do template de PR; nenhum job de CI roda
`git diff --check` hoje (verificado em `.github/` em 2026-12-03). Status do controle: manual.

## 2026-12-08 — PR empilhada mergeada na base antiga não chega à `main`

Problema: a #672 (L5b, web) tinha como base a branch da #671 (L5a). As duas foram mergeadas com 18 s de diferença, a #671 primeiro.
O GitHub não muda a base de uma PR quando a branch base é mergeada sem ser apagada, então a #672 entrou em
`claude/food06-l5-referencias-cenarios`, já mergeada, e o código da L5b ficou fora da `main`, com a PR marcada como "merged".
Causa: o corpo da PR pedia "rebasear para `main` depois da #671", mas nada impedia o merge antes disso, e "merged" parece
entrega. Correção: a #673 leva os mesmos commits para a `main`, sem reescrever histórico. Como evitar: (1) depois do merge da
PR de base, trocar a base da PR empilhada para `main` (`gh api -X PATCH repos/{owner}/{repo}/pulls/N -f base=main`) antes de
pedir CI verde; (2) o agente, ao receber "mergeada", confirma com `git merge-base --is-ancestor <sha> origin/main` antes de
seguir; (3) preferir não empilhar quando a PR de base está perto do merge. Controle: só esta rotina manual e o aviso no corpo
da PR; apagar a branch da PR de base ao mergear faria o GitHub mudar a base da PR empilhada para `main` automaticamente (não
verificado nas configurações do repositório neste ciclo). Status do controle: manual.

## 2026-12-14 — Validador de documentação só local deixou a fase canônica quebrada

Problema: `validar-preflight.ps1 -DocsOnly` falhava desde que a Fase 320 foi
fechada sem abrir a Fase 321, e três documentos ativos citavam scripts pnpm na
raiz que só existem no pacote. Ninguém viu porque o validador só rodava no
preflight local em PowerShell, e o CI não o chamava. Causa: gate declarado no
template de PR sem execução automática. Correção: abrir a Fase 321 (FOOD06) no
checklist e no status, apontar os scripts para o pacote certo e rodar
`scripts/validar-documentacao.ps1` no job de governança do CI. Como evitar: todo
gate citado no template de PR precisa de um passo no CI ou de `SKIPPED` com
motivo. Controle: passo "Validar documentacao canonica" no job `governanca`.
Status do controle: automated.

## 2026-12-17 — PR R4 mergeada só com revisão provisória

Problema: a #712 (R4-711-06, ordem das checagens em `compartilhar` receitas) foi mergeada com CI verde, mas sem a
revisão independente do Codex, que estava sem tokens. A única revisão era provisória (subagente do mesmo modelo), e o
corpo da PR já a declarava não independente. A mudança é pequena e tem teste negativo, mas é R4 (authz e revelação de
existência de ficha de outra carteira). Causa: a PR saiu do Draft com CI verde, e nada distingue "CI verde" de "pronta
para merge" quando a revisão cruzada está pendente. Correção: revisão independente pós-merge do intervalo
`bb4e0a1b..0b2f5903` junto da próxima rodada do Codex; achado vira PR nova, sem reverter às cegas. Como evitar: PR R4
com revisão independente pendente fica em Draft mesmo com CI verde, e a mensagem de "pronta" ao proprietário diz
"aguardando revisão independente". Controle: manual (Draft e aviso no corpo da PR). Status do controle: manual.

## 2026-12-23 — Alertas de produção existiam e não avisavam

Problema: a cota do banco de produção acabou no fim de outubro, novembro e dezembro, e ninguém foi avisado. Causa: (1) o passo
que abre a issue de backup roda sem checkout; o `gh` não descobre o repositório e falha com `not a git repository`, então o
alerta falhava justamente quando o backup falhava; (2) o monitor de saúde exigia situação geral `ok`, impossível enquanto o
ClamAV não está configurado, e ficou vermelho em todas as execuções lidas desde 17/11, com a mesma issue aberta desde 12/09.
Correção: `GH_REPO` nos workflows de alerta e exceção nominal para a degradação aceita. Como evitar: provar o caminho de falha do
alerta, não só o de sucesso; tratar alerta aberto há dias como defeito do alerta. Controle: `test:monitor-producao` e
`test:verificar-seguranca-producao` no job `governanca`. Status do controle: automated.

## 2026-12-27 — CI verde com backend que não inicia

Problema: depois da #759, todo deploy do backend no staging terminou com exit 1; a versão anterior continuou no ar e cinco PRs
seguintes foram mergeadas com CI verde sem chegar ao staging. Causa: `ControladorExportacaoFicha` (`ModuloPacientes`) passou a usar
`GuardaReautenticacao`, exportada por `ModuloAuth` sem a dependência dela, `ServicoReautenticacao`; o Nest resolve a guarda no
injetor do módulo do controlador e aborta. Nenhum gate montava o grafo real: `main.spec.ts` simula o `ModuloAplicacao`, os testes
do controlador criam as peças à mão e o smoke de telas usa a API de demonstração. Correção: exportar `ServicoReautenticacao`. Como
evitar: módulo que exporta uma guarda exporta também o que ela injeta; depois de cada merge, conferir o deploy do staging antes de
seguir a fila. Controle: `octaclin-backend/src/modulo-aplicacao.spec.ts` resolve todas as dependências da aplicação nos papéis
`web`, `worker` e `all`, sem banco nem Redis. Status do controle: automated (a conferência do deploy é manual).

## 2026-12-30 — Rotinas automáticas rodando em dobro no mesmo processo

Problema: cada `@Cron` do backend disparava duas vezes por horário. No staging, o log dizia "ja esta sendo processado por outra
instancia" com uma instância só, e no primeiro minuto depois de dois deploys algumas rotinas falharam com `timeout exceeded when
trying to connect`. Que a duplicação cause esse erro, por dobrar as conexões pedidas ao mesmo tempo, é hipótese, não prova. Causa: `ScheduleModule.forRoot()` era importado em `ModuloProcessamento`
e em `ModuloQuestionarios`; o Nest identifica módulo dinâmico por referência, então cada chamada cria outro agendador, e cada
agendador registra todas as rotinas da aplicação. As travas por clínica escondiam o efeito. Correção: um `forRoot()` só, no
`ModuloProcessamento`. Como evitar: `forRoot()` de infraestrutura fica em um módulo; mensagem de concorrência com uma instância só
é sintoma, não ruído. Controle: `octaclin-backend/src/modulo-aplicacao.spec.ts` exige um agendador e nenhuma rotina declarada em dois
módulos. Status do controle: automated.

## 2027-01-01 — Exceção com prazo que o CI nunca cobrou

Problema: a divergência de `@types/node` valia até 2026-10-28, e o CI seguiu verde mais de dois meses depois. Causa: o teste que confere
o repositório real passava uma data fixa, anterior ao prazo; a regra do vencimento só era provada em repositório de mentira. Correção:
Node 26 nos quatro lugares e a exceção removida. Como evitar: exceção com prazo se confere contra o repositório real na data de hoje.
Controle: `scripts/validar-versao-node.spec.mjs`, sem data fixa. Status do controle: automated.
