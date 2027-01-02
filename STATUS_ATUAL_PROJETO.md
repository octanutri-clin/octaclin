# OctaClin - Status atual do projeto

**FOOD06 — vigente (2027-01-01): ciclo de vida e eliminação da ficha.**

Observado em 2027-01-01 em `main` (`9ad0843a`), nas PRs, no banco do staging e nos deploys do Render. Merge não prova deploy.

- **Regra do ciclo de vida:** ficha em `DELETION_PENDING` recusa novas escritas (409) e mantém leitura; ficha `DELETED` responde
  como registro inexistente. Hoje nenhum fluxo põe a ficha em `DELETION_PENDING`.
- **Restrições clínicas:** a flag `restricoes.clinicas` continua desligada e a ativação segue bloqueada por ATV-1..9.
- **Mobile:** segue NO-GO para distribuição.

| Frente | Em `main` | Em PR aberta (Draft) |
| --- | --- | --- |
| CV-01 eliminação limpa a ficha | #680, #681, conta do portal desativada (#717), resíduos (#750), pedidos à IA (#755) | |
| CV-02 módulos síncronos | CV-02a (#684); lotes 1 a 4 (#688, #691, #711, #735, #742); conversa do responsável atual (#745) | |
| CV-03 retenção | Política (#722), gate da matriz (#723), 20 anos (#744), base legal (#751), purga da fila (#752, #754), provedores (#753), registro financeiro (#756), agenda (#758), exportar a ficha (#759, #760) | Backups em até 30 dias (#724) e backup econômico (#749) |
| CV-04 entregas assíncronas | Fatias 1 (#718), 2 (#741) e 3, Google (#778, #779, #780); anexos no storage (#781); plano da fatia 4 (#785, #787) e 4a, avisos na transação (#788) | Fatia 4b, fila de envio ao Google |

- **Revisão independente:** #778 a #781, #788, #794, #749 e #724 com parecer favorável. A 4b (#798) recebeu vinte e três achados em cinco pareceres, corrigidos, e aguarda novo parecer.
- **Staging:** backend e web no ar em `9ad0843a`. Migrations 1083 a 1094 e 1096 a 1099 aplicadas. Não existe 1095. A 1100 (4b) não foi
  aplicada: entra com autorização, antes do merge da 4b.
- **Rotinas automáticas em dobro:** corrigido na #792; cada `@Cron` roda uma vez por horário.
- **Produção:** web em `9decbe67` e backend em `a8d36eb7`, versões diferentes, porque os deploys do backend falharam quando a cota do
  banco acabou. Auto-Deploy desligado nos dois. A cota devia voltar em 2027-01-01; o banco não foi consultado.
- **Migrations pendentes em produção:** 1093, 1094, 1096, 1097, 1098 e 1099. Entram juntas, com o sistema fechado ao público, pela
  [sequência única do runbook](RUNBOOK_PRODUCAO.md#producao-parada-antes-da-1093-sequencia-unica).
- **Merge na `main` não publica em produção** enquanto o Auto-Deploy estiver desligado. A sequência usa um commit anterior à migration
  1100: depois do merge da 4b, não serve a ponta da `main`.
- **Próximo:** parecer da 4b; sequência única em produção, com autorização no dia; depois do deploy de produção, #724 e #749, nesta ordem.
- **Desligado, à espera de conferência e autorização:** limpeza da agenda de fichas arquivadas (`OCTACLIN_LIMPEZA_AGENDA_HABILITADA`)
  e exclusão no storage dos anexos de fichas eliminadas (`OCTACLIN_EXCLUSAO_ANEXOS_HABILITADA`).

Referências: [critérios](tasks/food06-pendencias-por-criterio.md), [ciclo de vida por módulo](tasks/food06-cv-02b-ciclo-vida-modulos.md),
[retenção](tasks/food06-cv-03-matriz-retencao.md), [decisões do proprietário](tasks/food06-cv-03-p5-p6-decisoes.md),
[entregas assíncronas](tasks/food06-cv-04-entregas-assincronas.md).

Fases canônicas (conferidas por `scripts/validar-fase-atual.ps1`):

- Fase 320 concluida: NO-GO para ingestão/uso da TBCA; catálogo TACO/USDA/IBGE.
- Fase 321 em andamento: frente FOOD06 descrita acima (ciclo de vida e eliminação
  da ficha).

**FOOD06 — histórico (2026-12-06): M12 cenários e lacunas.**

- **Restrições clínicas:** P1 a P4 integradas atrás da flag `restricoes.clinicas`, que está desligada. Inclui o painel no
  editor e a conferência humana obrigatória ao publicar (#636, #640, #641, #644). O sistema não compara alimentos com restrições
  (ATV-1).
- **M12:** comparação de cenários do rascunho (#645, #646) e alternativa composta com aplicação atômica (#647 no backend; #648
  na web, em PR).
- **Próximo:** lacunas da [reauditoria de 2026-12-06](tasks/food06-reauditoria-2026-12-06.md). Primeiro L2 (o proxy de planos
  repassa o corpo de erro do backend), depois L1 (prova em PostgreSQL de comparar e aplicar).
- **Ativação:** bloqueada por ATV-1..9. Sem migration, deploy ou ativação.

Referências: [critérios](tasks/food06-pendencias-por-criterio.md).

**FOOD06 — histórico: seleção M11 integrada à prévia M04, PR #455 Draft.**
Consulta preenche proposta em gramas, sem alterar plano antes da confirmação.
46browser/180serviço/150BFF PASS; lint/typecheck/linguagem/buildNode22 PASS.
R4 estática e UX delimitadas favoráveis. M11 PARCIAL,50%administrativos.
CI da basef9c35427:22SUCCESS/1SBOMSKIPPED; novo CI pendente.
Direitos/DRI/G06 BLOCKED e M12 pendente. Sem operações externas.
[Contrato, limites e próximo passo](tasks/food06-m11-previa-editor.md).
Checkpoints abaixo são históricos.

**FOOD06 — histórico: consulta factual M11, PR #455 Draft.** Interface profissional
integrada à API/BFF, sem individualização ou escrita no plano. Browser74PASS/
6PDFSKIPPED,20cenários novos PASS;150BFFPASS e lint integral0erros/71avisos.
M11 PARCIAL,50% administrativos, sem nova melhoria integralmente encerrada.
Build/typecheck isolados Node22 PASS; authz em execução e CI do delta pendente.
Direitos/DRI e G06 BLOCKED; prévia/aplicação e M12 ainda pendentes.
[Evidências, limites e próximo passo](tasks/food06-m11-interface-catalogo.md).
Sem merge/deploy/migrations externas. Checkpoints abaixo são históricos.

**FOOD06 — histórico: retomada M10-C2 em 2026-11-05, PR #455 Draft.** O incremento local
estende a comparação factual do histórico a planejamento, composição/fonte,
referência, contexto e cobertura por nutriente, projetando apenas estados e sem
hashes/causalidade. Unitários backend 4/4, PostgreSQL descartável/RLS 41/41,
contratos Web 69/69, Playwright desktop/mobile 2/2, typechecks e ESLint afetado
PASS com Node 22.21.1. O delta ainda não foi enviado. Builds backend/Web, scanner
local e diff-check passaram; CI/scanners do novo HEAD e revisão R4 independente
final estão pendentes. M10 permanece PARCIAL; direitos DRI/G06 BLOCKED.
Sem merge, deploy ou migrations externas. Evidências em
[`tasks/food06-m10-historico.md`](tasks/food06-m10-historico.md).

**FOOD06 — histórico: API/BFF de registros factuais M05/M07.**
[Contrato/handoff](tasks/food06-api-registros-factuais.md): quatro POSTs protegidos,
projeções allowlist e paginação; P2 caixa corrigido com RED/GREEN.42HTTP/projeções,
101BFF e61PG PASS; R4 delimitada sem achados pendentes. Builds/typechecks Node22 PASS; authz completa e CI próprio em
validação. M05/M07 parciais;37,5%,1concluída/7parciais/4pendentes.
Contexto clínico/UI pendentes; direitos/DRI/G06 BLOCKED. Sem operações externas.

**FOOD06 — histórico: carregamento DB de versão salva M05/M07.**
[Contrato/handoff](tasks/food06-fonte-versao.md): origem/revisão exatas sob lock,
materialização atual, seleção/ON-OFF explícitos e confirmação cifrada v2.
170focados/60PG PASS;4.064backendPASS/217SKIPPED, R4 independente delimitada favorável.
API/BFF/UI e contexto clínico integrados ainda pendentes;37,5% administrativos,
1concluída/7parciais/4pendentes. Novo CI pendente. Direitos/G06 BLOCKED.
Downgrade de código anterior não lê v2; gate operacional separado. Sem operações externas.

**FOOD06 — histórico: construtor M05/M07 de envelope factual em memória.**
[Contrato/handoff](tasks/food06-construtor-registro-factual.md): marcadores derivados,
projeção mínima e fatos congelados preservados;2P2 corrigidos com TDD e re-revisão
independente favorável.115focados/4.002backend PASS,180SKIPPED; build/typecheck
Node22PASS. Novo CI pendente. Base d8d63d62 com22SUCCESS/ProvenanceSKIPPED.
Não é registro durável: persistência cifrada, serviço transacional, PG/RLS/API/UI
pendentes.37,5% administrativos;1/12encerrada,7parciais/4pendentes. Direitos/G06
BLOCKED; sem merge/deploy/migrations externas. Checkpoints abaixo são históricos.

**FOOD06 — histórico: fundamento M07, comparação de versões.**
[Contrato, execução e limites](tasks/food06-comparacao-versoes-dominio.md):39novos
unitários/83focados e3.970backend PASS,180SKIPPED; Node22/build/typecheck e R4
delimitada favoráveis. Sem API/UI/registro novo; novo CI pendente. Baseb9ed65bc
concluiu23checks:22SUCCESS e Provenance do SBOM SKIPPED. M09 técnica encerrada;
[progresso](tasks/progresso-food06.md)37,5%,1/12encerrada,7parciais/4pendentes.
Direitos/DRI/G06 BLOCKED; sem merge/deploy/migrations externas. Histórico abaixo
não representa os gates atuais.

**FOOD06 — histórico PA07:** [handoff](tasks/food06-pa07-release.md).
Fragilidade reproduzida: ACK podia preceder release efetivo. Corrigida com
72unitários/4browser controlados/build Node22PASS e revisão independente delimitada.
Matriz final162/162PASS, zero skipped; CI do novo delta pendente.29,2%
administrativos,0/12 encerradas.
Sem merge/deploy/migrations externas; direitos/G06 BLOCKED. Checkpoints abaixo
preservam o histórico e não são o estado vigente da regressão.

**FOOD06 — checkpoint M09 (ajuda explicativa):**
[Execução/handoff](tasks/food06-interface-ajuda.md): conteúdo próprio versionado,
fonte NIH identificada, sete tópicos recolhíveis na tabela e nas prévias, sem
habilitar referências clínicas. Backend3.931PASS/180SKIPPED, Web61PASS;
8browser M09PASS; matriz157PASS/1FAIL PA07, isolado6PASS, suíte PA07 posterior
61PASS/1FAIL. Regressão intermitente em investigação; CI do delta pendente. CI completo da basec949821b PASS,
incluindo Demo e PRGate.29,2% administrativos,0/12 encerradas; direitos/G06
BLOCKED. Sem merge/deploy/migrations externas. Blocos anteriores são históricos.

**Checkpoint histórico FOOD06/M02:** interface de contribuições M02 em validação na #455,
base992fee05 com CI aprovado. [Progresso](tasks/progresso-food06.md):25% estimados,
0/12 melhorias encerradas; [execução da interface](tasks/food06-interface-contribuicoes.md).
Os checkpoints anteriores abaixo preservam a história e não encerram M01–M12.

**FOOD06 — checkpoint histórico de consolidação:** PR #455 reuniu os incrementos
#456–#459, sem merge na main. Auditoria Mobile e CI consolidado foram resolvidos
antes da API M02; [evidências e limites](tasks/food06-consolidacao.md).
As descrições de PRs separadas abaixo são o histórico da construção incremental.

Atualizado em 2026-10-31 durante o desenvolvimento isolado da FOOD06; histórico preservado.

## Estado atual

- **FOOD07 — integrada pela PR #452** em `87df565f1aa504328c8032c069cc6d4746499a59`.
  O HEAD validado `7a963b16` teve os checks aplicáveis aprovados; Provenance do
  SBOM ficou `SKIPPED`. A correção Mobile #453 já estava em `main` no commit
  `9697bc18`; Mobile Expo passou no CI da FOOD07 após sincronização da base.
  Evidências e limites: `tasks/execucao-pos-320-food07.md` e
  `tasks/todo-pos-320-food07.md`. Isso não comprova implantação nem aplicação
  externa da migration 1080.
- **G06 permanece BLOCKED operacional** para FOOD04/FOOD05 e alterações de
  produção. Neon, schema/ledger 1078/1079, Render, backup/rollback e deploy
  continuam reservados à etapa operacional após o retorno do proprietário e
  autorização específica. Nenhuma migration externa é inferida do merge.
- **FOOD06 — desenvolvimento técnico autorizado na PR #455:** CL01–CL08 e quadro
  adulto DRI ratificados pelo proprietário/equipe clínica em 2026-10-31. Núcleo
  matemático T03-A isolado; M01–M12 obrigatórias aprovadas e planejadas em ondas.
  PR #456 Draft, dependente da #455: cobertura, explicações e fundamento puro de
  contexto, sem tabela clínica, rota ou interface. Execução e revisão delimitadas
  em `tasks/execucao-pos-320-food06-a1.md` e
  `tasks/execucao-pos-320-food06-contexto.md`. UX A independente registrada;
  UX B/C e R4 integral de todas as ondas ainda pendentes. Incremento factual
  R4 separado na PR #457, dependente da #456: serviço/BFF reutilizam PA06;
  Backend/Web/PostgreSQL/RLS de código80763589 aprovados no CI; Demo smoke
  em execução e auditoria Mobile FAIL.
  Sem referências científicas habilitadas. Registro: `tasks/food06-integracao-factual.md`.
  Interface factual em branch `feat/food06-tabela-factual`, base6317a0c0/#457:
  tabela sob demanda, UX B/C e revisão independente delimitadas;32 Playwright,
  24 testes de seleção/modelo/cliente e27 scripts authz locais aprovados.
  CI b4ccc2dd: Backend/Web/scanners PASS; Mobile FAIL; Demo em execução na última consulta.
  Execução em `tasks/food06-interface-factual.md`. Fundamento M02 em branch própria
  `feat/food06-contribuicoes-dominio`: decomposição interna PA06, sem API/UI;
  `tasks/food06-contribuicoes-dominio.md` registra provas e pendências de integração.
  Direitos
  continuam bloqueando T03-B/integração assistencial. Evidências e limitações de
  ferramentas em `tasks/execucao-pos-320-food06.md`; plano em
  `tasks/plan-pos-320-food06.md`. FOOD08 permanece planejamento separado, sujeito
  a decisões de publicação, conteúdo, privacidade e moderação; sem implementação.
- Fase 316 continua em stand-by. O NO-GO da TBCA não muda; manter TACO, USDA e
  IBGE conforme decisão registrada.

## Checkpoint histórico FOOD04 (2026-10-24; substituído para fase ativa)

- **FOOD04 — implementada na PR #441, em validacao final**, base `origin/main` `9e1984a2`, merge
  documental #440 confirmado por fetch em 2026-10-22. Biblioteca de grupos
  reutilizáveis; D01–D03 aprovadas e ampliadas em D01–D08. Especificação inclui
  administração de compartilhados, duplicação, favoritos, aplicação seletiva,
  dedup e arquivo/restauração. Desenvolvimento autorizado em “Pode seguir”;
  domínio, biblioteca, migration1078, save/snapshots, BFF e UI implementados.
  Revisao cruzada encontrou dois P2 em snapshots de catalogo e cancelamento de
  aplicacao durante save; ambos corrigidos e reavaliados por outro agente
  sem novos Critical/P1/P2 confirmados. Regressoes locais PASS (backend3244; visual20); CI final pendente.
  A PR permanece Draft. Evidências e limitações em
  `tasks/execucao-pos-320-food04.md`. Plano/checkpoints em `tasks/plan-pos-320-food04.md` e
  `tasks/todo-pos-320-food04.md`; handoff ativo em `tasks/plan.md`.
  Referências específicas recomendam código interno, sem biblioteca externa.
  Sol medio conduz revisao e fechamento de seguranca. Alertas estruturados/lote/undo persistente
  registrados como FOOD04-C01/C02/C03, sem antecipar implementação.
- **FOOD03 — integrada #438 e fechamento #440**. Evidências históricas de
  migration1077/RLS/deploy em `tasks/plan-pos-320-food03.md` e checklist vivo;
  ambientes externos não foram reconsultados nesta rodada documental.

### Checkpoints históricos anteriores (não são a fase ativa)

- **FOOD02 — T01–T08 implementados; Draft PR #425 e CI pendentes**, base `95e9f33d`.
  D01–D03 confirmadas; desenvolvimento autorizado em “Pode seguir, sol médio”.
  Biblioteca própria cifrada, pesquisa HMAC, CAS/idempotência, composição
  aplicada preservada e medidas FOOD01 generalizadas. Migration1076 apenas
  no PostgreSQL descartável:34 PASS/29 filtrados;494 focados PASS e
  typecheck/build/artefato PASS. Suíte integral e limites nas evidências:
  `docs/governance/EVIDENCIAS_FOOD02_BACKEND_2026-10-17.md`.
  Web/BFF52/52, formulário/unit67/67, `test:authz` integral (27 scripts), build/
  typecheck e Playwright PA07 desktop19/19 passaram localmente. Revisão R4
  independente encontrou três achados Important;
  todos foram reproduzidos e corrigidos com RED/GREEN; os quatro testes finais
  passaram em desktop e mobile. Checks/scanners da PR #425 estavam QUEUED e o
  estado externo da migration1076 não foi verificado. Evidências:
  `docs/governance/EVIDENCIAS_FOOD02_WEB_2026-10-17.md` e
  `docs/governance/REVISAO_R4_FOOD02_2026-10-18.md`.
  Gates locais fechados; PR Draft #425 aberta e aguardando CI/scanners. Não
  inferir confirmação independente do patch nem estado de migration/deploy externo.
  Sem novas fontes, dependências ou carga TBCA; planos/checklist em
  `tasks/plan-pos-320-food02.md`/`tasks/todo-pos-320-food02.md`.
- **FOOD01 — integrada pela PR #424**, merge `95e9f33d` confirmado em
  2026-10-17. CI39029460553 do HEAD `faeb603b` SUCCESS, inclusive Backend,
  Web, Demo e PR Gate; CodeQL, Semgrep, Trivy e Dependency Review SUCCESS.
  Medidas pessoais/clínica, peso em gramas explícito e preservação histórica.
  Migration1075 ensaiada em PostgreSQL descartável; aplicação externa/deploy
  não verificados nesta rodada. Migration deve preceder o backend; rollback
  mantém leitor compatível e dados. Relatório/local/gates não executados:
  `docs/governance/RELATORIO_FOOD01_2026-10-17.md`. Revisão própria não é
  independente. Sem inferir produção do merge/CI.
- **PA07 — integrada pela PR #423**, merge `d36b12e7` confirmado em
  2026-10-17. CI38975905269 do HEAD `2b9a8074` SUCCESS, incluindo Backend,
  Web, Demo e PR Gate. Scanners SUCCESS; SBOM provenance SKIPPED conforme
  workflow. Revisão independente não executada; não inferir aprovação dela
  nem deploy. Evidências locais/limites preservados em
  `docs/governance/RELATORIO_PA07_2026-10-16.md` e checklist PA07.
- **PA06 — três entregas integradas**, #420 autosave/rascunho parcial,
  #421 ativação/portal plural e #422 cálculo combinado/micros, merge `62a50104`.
  CI final run38934810307 do HEAD `5eac6eab` SUCCESS, reconferido nesta rodada;
  CodeQL, Semgrep, Dependency Review e Trivy SUCCESS. SBOM provenance SKIPPED.
  Revisão por outro agente fechou cinco achados e uma borda adicional com
  RED/GREEN; não equivale a revisão humana/clínica. D01–D13 preservadas.
  TACO v2 preparada/provada em banco descartável; carga externa permanece
  separada. IBGE vitamina D continua sem mapping habilitado por falta de prova.
  Sem IDR/UL/TBCA; snapshots legados preservados. Migrations/deploy externos
  não consultados nem inferidos do merge. Histórico, testes e limites em
  `docs/governance/EVIDENCIAS_PA06_CALCULO_2026-10-16.md`,
  `tasks/plan-pos-320-pa06-calculo.md` e `tasks/todo-pos-320-pa06.md`.
- **PA05 — integrada pela PR #419**, merge `eae74b1e`, árvore idêntica ao HEAD
  `9e12271b`. CI `38656591697` e checks aplicáveis PASS em 2026-10-15, inclusive
  Backend, Web, Demo e PR Gate; scanners SUCCESS. SBOM provenance SKIPPED.
  Estado externo da1072/deploy não consultado nem inferido pelo merge.
  Registro da implementação e evidências anteriores:
  `feat/pos320-pa05-preferencias`, base `64f54b88`. D01–D03 confirmadas.
  PR #419 inicialmente Draft. CI inicial detectou contaminação de fixtures
  PA05/PA04; casos PA05 isolados e prova conjunta PostgreSQL real 3/3 PASS.
  Cifra/CAS, clone/hash, projeção paciente e BFF/tipos validados; provas reais
  PostgreSQL15 específicas com RLS/concorrência PASS. Fixture omite extensões
  Timescale/pgvector não utilizadas pela PA05; gate integral CI do HEAD `4eafd661`
  PASS, 66/66 casos. Backend 2.923 testes, Redis 2/2 e Web/Governança PASS.
  UI T07/T08 implementada; Sol médio corrigiu quatro achados com testes RED.
  Revisão estática independente final PASS; suíte visual 50/50 + a11y/teclado 4/4
  PASS; regressões PA02/PA03 38/38 PASS; gates finais T09 fechados pelo CI acima.
  Migration1072 aditiva somente em banco descartável no ciclo de desenvolvimento.
  Evidências `docs/governance/REVISAO_R4_PA05_2026-10-14.md` e
  `docs/governance/EVIDENCIAS_PA05_BACKEND_2026-10-14.md`,
  handoff `tasks/plan-pos-320-pa05.md` e checklist `tasks/todo-pos-320-pa05.md`.
- **PA04 — integrada pela PR #418**, main `64f54b88`, árvore idêntica ao HEAD
  aprovado `37d7979`. CI `38625821164` e checks aplicáveis PASS: Backend,
  PostgreSQL/RLS descartável, Web, Demo e PR Gate; scanners PASS. SBOM
  provenance SKIPPED conforme workflow. PostgreSQL local não executou os 64
  casos por ENOSPC; a prova CI encerrou o gate sem converter a falha local em
  PASS. Revisão R4 estática em `docs/governance/REVISAO_R4_PA04_2026-10-14.md`.
  Sem migration nova; merge/CI não comprovam publicação produtiva.
- **PA03 — integrada pela PR #417**, main `6f0be7d`, idêntica ao HEAD aprovado
  `a013555`. Cinco workflows SUCCESS e dez jobs do CI `38608333870` SUCCESS,
  inclusive Backend, Web, Demo e PR Gate. Revisão cruzada R4 fechou overflow
  com RED/GREEN; relatório `docs/governance/REVISAO_R4_PA03_2026-10-14.md`.
  Não há migration nova; merge/CI não comprovam publicação produtiva.
- **PA02 — integrada pelas PRs #415/#416**, main `5b47fb1`. Correções de
  falso sucesso e corrida colagem/save revisadas com RED/GREEN. Os cinco
  workflows do HEAD corretivo `38c3596` passaram, incluindo todos os jobs do
  CI `38583138559`. Relatório
  `docs/governance/REVISAO_R4_PA02_PR415_2026-10-14.md`. Nenhum novo backend/schema
  ou migration; integração/CI não comprovam publicação em produção.

- **Transição pós-Fase 320:** NO-GO nesta rodada para ingestão/uso da TBCA, pois
  a autorização de direitos não está disponível. O catálogo continua com TACO,
  USDA e IBGE; nenhum dado TBCA foi importado. O handoff formal e o início da
  Onda 0/FND02 estão nesta PR. FND02 consolida a proteção de saída não salva já
  existente em três editores; próximas funcionalidades permanecem sujeitas a
  auditoria da main e ao escopo individual por PR.

- **Fase 319 encerrada como pesquisa técnica NO-GO** para busca semântica com
  E5/MiniLM. V4: BM25/E5 NDCG@10 0,945 (ganho 0,000), MiniLM 0,905 (−0,040),
  com regressão E5 em q-021/data; critério sem resposta não avaliado por falta de
  regra de abstenção prévia. G01/G02/G03 BLOCKED, G04 SKIPPED, G05
  BLOCKED/não executado; T05–T10 não iniciadas. Artefatos v3/v4 preservados.
  Sem runtime, banco, paciente, migration ou dependência do produto. Plano e
  relatório v4 em `docs/history/phases/PLANO_FASE_319.md` e
  `docs/history/phases/reviews/fase-319/RELATORIO_POC_SINTETICA_V4.md`.

- **Fase318 integrada pela PR408**, merge4aeb5297; CI do código84a42b5a
  PASS (Backend/Web/Smoke/PRGate), revisão técnica por agente declarada.
  Migration1071 confirmada por leitura em staging/produção: registro, quatro
  gerações e três tabelas FORCE RLS/policies NULLIF. Role runtime efetivamente
  usada pelos processos ainda exige conferência; consulta usou role administrativa.
  Pré-consulta/rascunho no console, OpenAI BYOK individual, revisão humana e
  catálogo permitido preservados. G01/G02/G05 continuam BLOCKED; não houve
  chamada paga, alteração operacional ou uso de pacientes reais pelo agente.
  Piloto somente sintético autorizado pelo proprietário; IDs do alvo recebidos
  por canal da sessão, sem versionamento. Condições contratuais/operacionais
  ainda pendentes; grant específico e flag sintética não aplicados. Estudo ChatGPT/MCP
  separado, sem substituir BYOK. Sol6.1 médio; aviso/pausa antes de Luna alto.
  Followup409 mergeado; baseb9535170 conferida nesta rodada. Correções de SQL,
  mensagens e identificação integradas. Continuidade: piloto sintético isolado
  com corpus30casos, baseline, UI, comparação OpenAI e cadastro bloqueados
  por direitos próprios false; catálogo clínico vazio. CI novo ainda pendente
  no checkpoint documental; evidências no ledger PILOTO_SINTETICO_EXECUCAO.md.
  Perfil profissional completo registrado como pendência de produto em
  `docs/product/PENDENCIA_PERFIL_PROFISSIONAL.md`, sem implementação do módulo.
  Contrato do piloto: `docs/product/PILOTO_SINTETICO_BYOK_FASE_318.md`.
- Fase317 integrada pelas PRs405/407. Merge407 `8ea67a08` e CI main
  `38324741937` SUCCESS reconfirmados no GitHub neste ciclo. Correções de
  revogação persistente/contexto e timezone por tenant integradas; aceites e
  autorização global do proprietário preservados, sem nova revisão independente
  solicitada. Evidências da correção em
  `docs/history/phases/reviews/fase-317/ACEITE_E_PREFLIGHT_ATIVACAO.md` e corpo407.
  Ativação global não executada pelo agente; confirmação operacional do processo
  e providers continua em trilha separada, sem bloquear o planejamento318.
  Migration1070/aplicação/FORCE RLS foram conferidos na rodada anterior de
  preflight, não reconsultados nesta análise318; não inferir operação do CI.
- Fase316 em **stand-by** por decisão do proprietário em2026-10-12. Pesquisa/evidências preservadas em worktree própria `research/fase-316-motores`, commit de pausa `9b638613`; não incluídas nesta branch. Nenhuma retomada automática.
- Registro histórico da implementação da Fase315 (já integrada no merge `a84921fb` conferido por fetch; CI externo não consultado nesta rodada): implementação local da retirada compatível de `score_risco` concluída na branch `feature/fase-315-score-risco`, baseada em `c77c4520`. D01: PATCH legado é validado, ignorado e não persistido; respostas internas/CSV omitem o campo; coluna e histórico preservados. Backend completo, typecheck/build, RLS descartável, smoke BFF e Playwright focado passaram. A suíte Web `test:authz` foi parcial/cancelada; CI da PR e revisão R4 independente pendentes. Nenhuma migration ou ambiente externo alterado. Handoff `tasks/plan-fase-315.md`, plano `docs/history/phases/PLANO_FASE_315.md`.
- Fase 314 factual integrada pela PR #394 (`c77c4520`, merge confirmado em 2026-10-11); CI pós-merge `38179801575` SUCCESS, SBOM provenance da PR SKIPPED. G02/CL01–10 ratificados REV9; seis métodos adultos desde18 integrados. Classificadores bloqueados por G01/direitos. R4 independente, vínculo/teste dos ambientes e autorização de liberação continuam exigidos; não inferir aplicação de migrations ou deploy do merge. Contrato `docs/product/LIBERACAO_FACTUAL_FASE_314_REV14.md`.
- Monitor produção `38183397104` FAIL em saúde externa, etapa “Verificar backend, dependencias e web”, registro histórico de rodada anterior; causa não investigada aqui. Liberação operacional exige evidência atual; status desse monitor não foi consultado nesta rodada.
- Fase 298 concluida e integrada pelo PR #356 (merge `b00151ae`, confirmado no GitHub em
  2026-10-01); o proprietário informou que aplicou a migration 1060. Esta
  reconciliação não consultou banco externo.
- Fase 299 concluida e integrada pelo PR #357 (merge `9052b8ba`, confirmado no GitHub em
  2026-10-01): catálogo multifonte com TACO, USDA FoodData Central offline e
  IBGE POF 2008–2009 por importadores independentes. O proprietário informou
  que a migration 1061 e as cargas foram aplicadas em staging e produção; este
  ciclo não consultou os bancos. Plano em `docs/history/phases/PLANO_FASE_299.md`.
- Fase 300 concluida e integrada pelo PR #358 (merge `c60c82ed`, confirmado no GitHub
  em 2026-10-01): lista, filtros, dashboard e painel usam prioridade operacional
  calculada; API pública sem prioridade. O campo manual segue legado.
  Plano em `docs/history/phases/PLANO_FASE_300.md`.
- Fase 301 concluida e integrada pelo PR #359 (merge `bd0f1d6b`, confirmado
  no GitHub em 2026-10-01): indicadores factuais por profissional, taxa de
  conclusão e ocupação sem dupla contagem no painel da clínica. Plano em
  `docs/history/phases/PLANO_FASE_301.md`.
- Fase 302 concluida e integrada pelo PR #360 (merge commit `2aec88f2`, confirmado no
  GitHub em 2026-10-03): autosserviço LGPD da clínica para triagem e rascunho,
  com decisões finais exclusivas do SuperAdmin e descrição cifrada. O
  proprietário informou que a migration 1062 foi aplicada e validada em
  staging e produção; este ciclo não consultou os bancos. Plano em
  `docs/history/phases/PLANO_FASE_302.md`.
- Fase 303 concluida e integrada pelo PR #361 (merge commit `02acd66c`, confirmado no
  GitHub em 2026-10-04): concessões diretas do gestor para escopos API e
  eventos webhook, autorização backend por operação, credenciais vinculadas à
  carteira e interface do profissional. O proprietário informou que a
  migration 1063 foi aplicada e validada em staging e produção; este ciclo não
  consultou os bancos. Plano e revisão de gaps em
  `docs/history/phases/PLANO_FASE_303.md`.
- Fase 304 concluida e integrada pelo PR #362 (merge commit `13a250c8`, confirmado no
  GitHub em 2026-10-04): leitura factual de check-ins declarados, questionários
  sem resposta e trocas por janela de versão publicada, além da consulta do
  conteúdo histórico no fluxo profissional. Sem migration nova nem alteração
  do contrato `/v1`. Plano em `docs/history/phases/PLANO_FASE_304.md`.
- Fase 305 concluida e integrada pelo PR #379 (merge `32c2aa5b`, confirmado no GitHub em
  2026-10-06): leitura conjunta de respostas históricas e antropometria, com
  permissões de pacientes/questionários, tenant/carteira, unidades e lacunas
  explícitas. Checks obrigatórios passaram; `Provenance do SBOM` ficou
  `SKIPPED`. Sem migration. Plano em
  `docs/history/phases/PLANO_FASE_305.md`.
- Fase 306 integrada pelo PR #383 (merge `104a1546`, confirmado no GitHub em
  2026-10-09): indicadores agregados de retorno e evasão factual no Painel de
  Operação. Código incluído no CI principal aprovado da integração 307;
  isso não altera o resultado do run histórico da 306. Plano em
  `docs/history/phases/PLANO_FASE_306.md`.
- Fase 307 integrada pelo PR #384 (merge `04e66efc`, confirmado no GitHub
  em 2026-10-09): métricas e metas compartilhadas explicitamente no portal.
  CI principal da main aprovado, run `37971450248`, incluindo Governança e
  Demo local smoke. Aplicação da migration aditiva 1064 não verificada neste
  ciclo; merge/CI não comprovam produção. Plano em
  `docs/history/phases/PLANO_FASE_307.md`.
- Fase 308 integrada pelo PR #385 (merge `1dec202f`, confirmado no GitHub
  em 2026-10-09): resumo factual de exames por último resultado, incluindo
  nomes livres e limites explícitos. Sem migration nova. CI pós-merge
  `37987983251` concluído com sucesso; Semgrep `37987983322`, Trivy
  `37987983323` e CodeQL `37987983326` também concluídos com sucesso. Sem
  aceite de produção. Histórico em
  `docs/history/phases/PLANO_FASE_308.md`.
- Fase 309 integrada pelo PR #386 (`34d186ec`), confirmado no GitHub neste
  ciclo. CI principal pós-merge `38000687212` concluído com sucesso.
  Migration 1065 integrada; aplicação operacional não consultada.
  Plano histórico em `docs/history/phases/PLANO_FASE_309.md`.
- Fase 310 integrada pelo PR #388 (`eb7f2aad`), merge confirmado em
  2026-10-10. CI da PR `38014957842` aprovado, incluindo Governança, Backend,
  Web, Demo local smoke e PR Gate; PostgreSQL/Testcontainers aprovado no Backend.
  `Provenance do SBOM` ficou `SKIPPED`. Scanners e CI principal pós-merge
  `38016413569` concluídos com sucesso em 2026-10-10.
  Migration 1066 integrada; aplicação operacional, configuração de canais,
  envio real e produção não consultados. Plano histórico em
  `docs/history/phases/PLANO_FASE_310.md`.
- Fase 311 integrada pelo PR #389 (merge `f5f9ba84`, 2026-10-10).
  CI final da PR `38022212900` e principal pós-merge `38042089805` SUCCESS,
  incluindo Backend, Web, Governança e Demo local smoke. Sem migration nova.
  Kit selecionável/incremental Client/SuperAdmin e catálogos somente leitura.
  Plano histórico em `docs/history/phases/PLANO_FASE_311.md`; handoff preservado
  em `tasks/plan-fase-311.md`. Revisão formal independente não comprovada;
  Provenance do SBOM SKIPPED. Integração não representa aceite de produção.
- Fase 312 integrada pelo PR #390, merge `774cf34f`, confirmado neste ciclo.
  CI final `38049949959` e pós-merge `38052856367` SUCCESS, scanners pós-merge
  SUCCESS. Proprietário informou migration 1067 aplicada/validada em staging
  e produção; não houve consulta direta aos bancos. Atestados seguem pendentes.
  Limites históricos preservados em `tasks/todo-fase-312.md`; handoff arquivado
  em `tasks/plan-fase-312.md`. Provenance do SBOM permanece SKIPPED.
- Fase 313 concluida no código e integrada pelo PR #391 (merge `f8c5ab66`, 2026-10-10).
  CI final da PR `38082785780` e principal pós-merge `38084523466` SUCCESS;
  scanners pós-merge SUCCESS. Migration 1068 integrada; aplicação operacional
  não confirmada neste ciclo. Revisão independente não comprovada.
  Ficha ratificada e limites históricos em `tasks/plan.md`/`tasks/todo-fase-313.md`.

- Pendência operacional observada: Monitor de produção `38065380981` FAIL,
  HTTP 503 após três tentativas em 2026-10-10. Causa/endpoint não identificados;
  não atribuir ao PR #390 nem declarar saúde de produção a partir de CI.
- Sequência das Fases 302–320 em
  `docs/product/ROADMAP_POS_AUDITORIA_FASES_302_320.md`. O PB-30 está planejado na Fase 316, condicionado a privacidade,
  jurídico e operação.

- Fase 295 / PB-28 integrada pelo PR #349 (merge `a54e52c9`, confirmado no GitHub em 2026-09-30).
  Conversa segura no portal e fila interna com SLA por clínica. O proprietário informou que as
  migrations anteriores foram aplicadas; este ciclo não verificou produção diretamente.
- Fase 296 concluida no codigo e integrada pelo PR #353 (merge `ccd1c0bb`, confirmado no GitHub em
  2026-09-30 no fuso clínico): revisão humana dos registros de hábitos e lembretes
  de plano/tarefa configuráveis, desligados por padrão. O proprietário informou
  que aplicou a migration 1059; esta reconciliação não identificou o ambiente
  da aplicação nem consultou o banco. Ver `docs/history/phases/PLANO_FASE_296.md`.
- Fase 297 concluida no codigo e integrada pelo PR #355 (merge `4f51b0ac`, confirmado no GitHub):
  estruturas de refeições sem alimentos no editor e materiais genéricos instalados
  automaticamente apenas ao provisionar clínicas novas. O profissional completa
  e revisa as refeições antes de salvar. Sem catálogo alimentar novo, envio
  automático ou migration. Plano em `docs/history/phases/PLANO_FASE_297.md`.
- Fase 298: edição estruturada de modelos, histórico cifrado imutável, consulta e
  restauração como nova revisão. Migration 1060 integrada no PR #356 e aplicação
  relatada pelo proprietário; RLS PostgreSQL depende dos gates integrados. Plano
  em `docs/history/phases/PLANO_FASE_298.md`.

## Remediacao ativa de supply chain

- `fast-uri` 3.1.7 e `multer` 2.4.0 estao sendo travados nos overrides e
  lockfiles dos workspaces afetados para resolver os alertas Dependabot.
- O registry oficial publicou a imagem multi-arch Node 22.23.2 Alpine 3.24;
  a verificacao dos manifests `linux/amd64` e `linux/arm64` confirmou
  `libcrypto3` e `libssl3` 3.5.8-r0. O digest novo esta em validacao nos builds
  backend e web, com rollback pelo digest anterior.
- SQ-1A voltou a ser corrigivel. O gate de encerramento SQ-4 fica sem declaracao
  ate a integracao e a nova captura da `main` comprovarem a remocao dos 40
  alertas; nenhum alerta foi dispensado ou suprimido.

## Reconciliacao da Onda 4 e inicio da Onda 5

- Onda 4 concluida em `main`: PB-24, PB-18, PB-19, PB-17 e PB-10 foram
  integrados pelos PRs `#305`, `#307`, `#309`, `#313` e `#314`. O merge de
  PB-10 foi confirmado no Git em 2026-09-25 (`93ac0a8`). Migration e
  backfill de PB-10 continuam procedimentos fora de banda; este registro nao
  afirma sua aplicacao em staging ou producao.
- Onda 5 segue PB-26 -> PB-27 -> PB-21 -> PB-29. PB-26 (Fase 280) foi
  integrado pelo PR `#315` (merge `704adb0`, confirmado no GitHub).
  PB-27 (Fase 281) foi integrado pelo PR `#316` (merge `01817ae`,
  confirmado no GitHub em 2026-09-26). PB-21 (Fase 282) foi integrado pelo
  PR `#317` (merge `a7274be`, confirmado no GitHub em 2026-09-26): selecao na
  lista e registro em lote de formulario ou material, com verificacao de tenant
  e profissional. CI teve 19 checks `SUCCESS` e `Provenance do SBOM`
  `SKIPPED`. Fase 283 (PB-29) foi integrada pelo PR `#319` (merge `19ade15`,
  confirmado no GitHub em 2026-09-27). PB-22 (Fase 284) foi integrado pelo
  PR `#320` (merge `af839c5`, confirmado no GitHub em 2026-09-27): 19 checks
  `SUCCESS`; `Provenance do SBOM` ficou `SKIPPED`. PB-20 (Fase 285) foi
  integrado pelo PR `#321` (merge `01d6bf1`, confirmado no GitHub em 2026-09-27).
  A Fase 286 foi integrada pelo PR `#322` (merge `c92f246`): modelos para
  observações antropométricas e alta, IMC derivado e contexto da mesma
  consulta. A Fase 287 foi integrada pelo PR #323 (merge `511ec37`): tarefa automática na revisão do perfil e
  reconciliação opt-in das datas preexistentes; ver
  `docs/history/phases/PLANO_FASE_287.md`.
  Planos em `docs/history/phases/PLANO_FASE_284.md` e
  `docs/history/phases/PLANO_FASE_285.md`.
- Entradas historicas abaixo descrevem o estado na data em que foram escritas;
  a reconciliacao acima prevalece para o proximo passo atual.

- Fase 279 concluida no codigo em `main` pelo PR `#314` (merge `93ac0a8`);
  migration e backfill fora de banda sem evidencia de aplicacao neste ciclo.
- Fase 280 concluida no codigo e integrada em `main` pelo PR #315.
- Fase 281 integrada em `main` pelo PR #316; checks de CI concluidos, com
  `Provenance do SBOM` como `SKIPPED` na PR.
- Fase 282 concluida no codigo e integrada em `main` pelo PR #317. Nenhuma
  aplicacao em staging/producao foi realizada ou verificada nesta fase.
- Fase 283 (PB-29) concluida no codigo e integrada em `main` pelo PR #319.
  O guia profissional e nao bloqueante e usa os fluxos de edicao existentes.
  Evidencias em `docs/history/phases/PLANO_FASE_283.md`.
- Fase 284 (PB-22) concluida no codigo e integrada em `main` pelo PR #320:
  modelos iniciais de e-mail, instalacao idempotente, edicao e previa ficticia.
  `Provenance do SBOM` ficou `SKIPPED`; ver
  `docs/history/phases/PLANO_FASE_284.md`.
- Fase 285 (PB-20) concluida no codigo e integrada em `main` pelo PR #321: comparacao manual de
  fotos do mesmo protocolo e reforco do acesso clinico; ver
  `docs/history/phases/PLANO_FASE_285.md`.
- Fase 286 concluída no código e integrada pelo PR #322 (merge `c92f246`).
  Escopo e limites em `docs/history/phases/PLANO_FASE_286.md`.
- Fase 287 integrada pelo PR #323 (merge `511ec37`). Reconciliação histórica sem evidência de execução em ambiente
  externo. Plano em `docs/history/phases/PLANO_FASE_287.md`.
- Fase 288 concluida no codigo e integrada pelo PR #324 (merge `8fc2ffe`): fila paginada,
  leitura individual e síntese factual sem IA para revisão de respostas.
  `Provenance do SBOM` ficou `SKIPPED`; os demais checks do PR passaram.
  Plano em `docs/history/phases/PLANO_FASE_288.md`.
- Fase 289 concluida no codigo e integrada pelo PR #343 (merge `81247c7`): aviso cifrado no portal na
  transação de publicação e despacho externo idempotente via outbox, sujeito a
  preferências, janela e aprovação de template WhatsApp. Os checks aplicáveis
  terminaram em `SUCCESS`; `Provenance do SBOM` ficou `SKIPPED`. Nenhuma
  execução em ambiente externo foi realizada. Plano em
  `docs/history/phases/PLANO_FASE_289.md`.
- Fase 290 concluida no codigo e integrada pelo PR #344 (merge `dd70ca2`, confirmado no GitHub em
  2026-09-29): lembrete de material após 72 horas, recorrente até a
  visualização, sem retroatividade. Checks aplicáveis `SUCCESS` e `Provenance do
  SBOM` `SKIPPED`. O proprietário relatou aplicação das migrations em staging
  e produção; não houve prova direta nesta reconciliação. Plano em
  `docs/history/phases/PLANO_FASE_290.md`.
- Fase 291 integrada pelo PR #345 (merge `78da9188` em 2026-09-29): calendário
  de até 30 avisos por consulta, padrão da clínica e exceção por consulta.
  Checks aplicáveis do PR passaram; `Provenance do SBOM` ficou `SKIPPED`.
  O proprietário informou que as migrations foram aplicadas em staging e produção
  e que o sistema funcionou após rebuild no Render; esta reconciliação não
  executou prova direta nesses ambientes. Plano em
  `docs/history/phases/PLANO_FASE_291.md`.
- Fase 292 integrada pelo PR #346 (merge `9ce6b4e4`): decisão humana em layer
  para contato após falta, envio condicionado a preferências, janela e template
  específico, sem retroatividade; indicador de faltas dos últimos 90 dias
  separado do score manual. No PR, 19 checks `SUCCESS` e três `SKIPPED`
  (`Provenance do SBOM`, `Mobile Expo`, `AI FastAPI`). Nenhuma migration nova.
  Deploy e envio externo não foram verificados neste ciclo. Plano em
  `docs/history/phases/PLANO_FASE_292.md`.
- Fase 293 integrada pelo PR #347 (merge `464b281b`):
  aviso interno no dashboard para conduta publicada com validade entre hoje e
  sete dias civis no fuso clínico. Reaproveita o escopo tenant/profissional e a
  ocultação de 24h; sem migration ou envio externo. 19 checks `SUCCESS` e três
  `SKIPPED`; não há verificação direta de produção. Plano em
  `docs/history/phases/PLANO_FASE_293.md`.
- Fase 294 integrada pelo PR #348 (merge `41873fe6`, 2026-09-30):
  simulação e aprovação humana de contatos de retorno para pacientes sem consulta
  futura, mediana factual de até três intervalos e data apenas interna. A trava
  de 30 dias entre lote e recall, a ausência de consulta futura e as preferências
  do paciente são reavaliadas no envio. Modelo inicial de e-mail neutro,
  instalado sob demanda pela clínica; sem migration. Não há prova de execução
  operacional externa nesta reconciliação. Plano em
  `docs/history/phases/PLANO_FASE_294.md`.
- Fase 295 / PB-28 integrada pelo PR #349 (merge `a54e52c9`): resposta
  bidirecional no portal seguro, SLA configurável por clínica e destaque interno
  de atraso. Este ciclo não verificou operação externa nem aplicou migrations.
  Plano em `docs/history/phases/PLANO_FASE_295.md`.
- Fase 296 integrada pelo PR #353 (merge `ccd1c0bb`). A aplicação da migration
  1059 foi informada pelo proprietário, sem verificação direta de ambiente.
  Fase 297 integrada pelo PR #355; testes locais não provam produção.
- A reconciliação integral da auditoria e a sequência proposta para todas as
  recomendações ainda pendentes estão em
  `docs/product/OCTACLIN_PRODUCT_FEATURE_AUDIT.md`, seção 15. Estados de PB
  foram cruzados com PRs; PB-10 segue concluído no código, sem comprovação neste
  ciclo de aplicação da migration/backfill em ambientes externos.

## Snapshot

- Produto: OctaClin.
- Repositorio: `octanutri-clin/octaclin`.
- Branch principal: `main`.
- Reconciliacao de 2026-09-19: os Incrementos 266.1 e 266.2 foram integrados
  pelos PRs `#269` (merge `143353f`) e `#270` (merge `b4276cd`), com todos os
  checks verdes. A migration `1048` foi aplicada fora de banda primeiro em
  staging e depois em producao; readiness respondeu HTTP 200 nos dois
  ambientes, com banco e 61 migrations em estado `ok`. O Incremento 266.3 foi
  integrado pelo PR `#271` (merge `70e343d`), com contrato fechado de
  titulo/prioridade/prazo, escrita cifrada tenant-aware e deduplicacao por UUID
  deterministico. O Incremento 266.4 foi integrado pelo PR `#272` (merge
  `716e38e` em `main`, 20/20 checks verdes, merge humano confirmado via
  GitHub): canal e template explicitos, opt-out e janela obrigatorios, limite
  de frequencia, idempotencia e outbox, sem nova migration. Com isso a Fase
  266 (PB-02) esta concluida. Plano e limites em
  `docs/history/phases/PLANO_FASE_266.md`.
- Reconciliacao de 2026-09-20: Fase 267 (PB-03, gatilhos reais) iniciada. O
  Incremento 267.1 fecha o contrato de `gatilho` das regras numa uniao
  discriminada (preservando o especializado de `paciente.inativo`), cria a
  fundacao duravel de disparo (execucao e outbox na mesma transacao do fato
  de origem, identidade deterministica, publicacao exclusiva pelo outbox via
  `ProcessadorOutboxGatilhosAutomacao`) e conecta `questionario.respondido` ao
  termino idempotente de `finalizarFormularioPaciente`, com condicoes vazias
  e contexto somente com IDs opacos. O Incremento 267.2 liga o recalculo
  diario de prioridade de acompanhamento (Fase 265) a essa mesma fundacao,
  sem altera-la: dispara `paciente.risco_alto` quando a faixa calculada
  deterministicamente entra em `alta` (baixa/media -> alta, ou primeiro
  calculo ja em alta), nunca dispara de novo em `alta -> alta` nem por
  override manual do profissional, e o contexto duravel carrega somente o
  tipo do evento. O Incremento 267.3 liga `checkin.atrasado` numa rodada
  periodica propria (`@Cron` diario via `executarPorTenantAtivo`), com
  contrato fechado de tres parametros
  (`diasSemCheckin`/`intervaloMinimoDias`/`limitePorExecucao`, defaults de
  produto 7/7/100), simulacao nominal com motivos fechados de exclusao e a
  Web substituindo o campo livre `checkinsPerdidos` pelos parametros reais.
  Uma correcao pos-267.3 removeu uma condicao generica morta que a Web ainda
  anexava aos gatilhos `questionario.respondido`/`paciente.risco_alto`
  (contexto real de disparo e opaco, condicao nunca casaria). Integrado no
  `main` pelo PR GitHub `#273` (merge `9e78f31`, todos os checks de CI
  verdes, merge humano confirmado via GitHub). Com isso o PB-03 (gatilhos
  reais das automacoes) esta concluido; o proximo item obrigatorio da Onda 2
  e o PB-05 (alerta de check-in com adesao baixa). Plano e limites em
  `docs/history/phases/PLANO_FASE_267.md`.
- Reconciliacao de 2026-09-20: Fase 270 entrega o **PB-14 (caminho manual
  para paciente com condicao especial)**, segundo item da Onda 3. O bloqueio
  do calculo automatico continua -- aplicar equacao populacional nesse
  paciente produz numero que ninguem deveria usar. O que passa a existir e a
  saida: antes marcar a condicao especial impedia ate salvar o rascunho e a
  interface mandava usar "uma conduta individual fora deste fluxo". Agora o
  profissional informa a meta manualmente e escolhe, por paciente, expressar
  os macros em percentual da meta energetica ou em g/kg de peso (decisao do
  proprietario); em g/kg a energia e derivada dos gramas prescritos, para nao
  existir uma segunda fonte de verdade. O servico exige a invariante nos dois
  sentidos: condicao especial <-> meta manual, checada tambem em
  `revisar`/`publicar`. O plano manual publica normalmente, com justificativa
  clinica obrigatoria e registro explicito da origem manual no snapshot.
  Durante a fase foi encontrado e corrigido um defeito **pre-existente e mais
  grave**: `atualizarRascunho` invalidava a revisao com `undefined`, que o
  TypeORM ignora no `save()`, entao a coluna `revisada_em` mantinha o valor
  antigo e era possivel revisar, editar e publicar sem nova revisao. Passou a
  usar `null`. Sem migration. **Concluida**: PR `#278` mergeada em `main` no
  commit `4c896b0` em 2026-09-20, com os 20 check runs verdes sobre `5f1899d`
  -- incluindo "Demo local smoke", que desta vez passou na primeira tentativa
  porque o fixture Playwright foi montado ja no formato real dos tipos.
  Proximo item da Onda 3: PB-15. Plano e limites em
  `docs/history/phases/PLANO_FASE_270.md`.
- Reconciliacao de 2026-09-21: Fase 271 entrega o **PB-15 (template de
  evolucao clinica com pre-preenchimento)**, terceiro item da Onda 3. Mesmo
  padrao arquitetural dos modelos de plano alimentar (Fase 269): tabela nova
  `modelos_evolucao_clinica` (RLS, origem pessoal/clinica),
  `ServicoModelosEvolucaoClinica` (criar/listar/obter/arquivar) e rota
  `evolucoes/modelos` fora de `/pacientes/:id`, sem endpoint de "aplicar" --
  o cliente le o modelo e o formulario de nova evolucao pre-preenche
  localmente, e o salvamento continua passando pela validacao normal de
  criar evolucao. Leitura do codigo antes de implementar encontrou um gap
  nao adivinhado: a formulacao literal do audit ("peso/IMC da mesma
  consulta") nao e implementavel hoje sem migration adicional, porque nem
  evolucao clinica nem avaliacao antropometrica tem vinculo com consulta.
  Decisao de escopo: o pre-preenchimento correlaciona por data civil (usa a
  avaliacao antropometrica mais recente datada de hoje), reaproveitando a
  rota `GET /pacientes/:id/avaliacoes-antropometricas` ja existente e ja
  autorizada -- **sem nenhuma mudanca de backend** nessa parte; vincular
  formalmente evolucao/avaliacao a consulta de origem fica registrado como
  gap de produto separado, fora do escopo desta fase. Unica migration:
  `1720000001049-CriarModelosEvolucaoClinica`, aditiva. Integrado pelo PR
  `#303` (branch `claude/jolly-turing-1eup7k`, merge `65459c8` em `main`
  em 2026-09-22, 21/21 check runs verdes). Plano e limites em
  `docs/history/phases/PLANO_FASE_271.md`.
- Reconciliacao de 2026-09-21: Fase 272 entrega o **PB-23 (biblioteca de
  condutas/orientacoes reutilizaveis)**, quarto item da Onda 3, na mesma
  branch da Fase 271. O audit pede para replicar a biblioteca de perguntas
  de `questionarios` ("nao e preciso inventar padrao novo"); a leitura do
  codigo antes de implementar mostrou tres pontos desse padrao que nao se
  aplicam a condutas sem custo real -- pergunta reaproveita a propria
  tabela via flag porque ja precisa de um `questionarioId`, conduta sempre
  precisa de um `pacienteId` -- entao a biblioteca usa tabela dedicada
  (`biblioteca_condutas`), mesmo desenho ja validado no PB-13/PB-15; sem
  rota de "aplicar" (mesmo principio de nao duplicar a validacao clinica);
  e sem categoria livre nova, reaproveitando o enum `TipoCondutaTerapeutica`
  ja existente em vez de uma segunda classificacao paralela. Diferente do
  PB-13/PB-15, a biblioteca e sempre do tenant inteiro (sem separacao
  pessoal/clinica), mesma decisao ja usada na biblioteca de perguntas.
  `titulo`/`conteudo` sao cifrados em repouso como a conduta real -- por
  isso, diferente da biblioteca de perguntas (que busca por texto em
  claro), esta nao tem busca textual server-side, so filtro por `tipo`; a
  UI lista ate 100 itens, mesma UX ja usada nos modelos de plano
  alimentar/evolucao clinica. Unica migration:
  `1720000001050-CriarBibliotecaCondutas`, aditiva. Integrado pelo PR
  `#303` (branch `claude/jolly-turing-1eup7k`, merge `65459c8` em `main`
  em 2026-09-22, 21/21 check runs verdes). Plano e limites em
  `docs/history/phases/PLANO_FASE_272.md`.
- Reconciliacao de 2026-09-21: Fase 273 entrega o **PB-16 (resumo clinico
  do paciente)**, quinto item da Onda 3, na mesma branch das Fases 271/272.
  Sem migration -- primeira fase da Onda 3 sem uma. Leitura do codigo antes
  de implementar mostrou que quatro das cinco leituras pedidas pelo audit
  ja tinham todo o dado buscado ou facilmente buscavel: delta desde a
  ultima avaliacao e desde o inicio reaproveitam `compararAvaliacoes`, ja
  usada por `listarAvaliacoesAntropometricas`; objetivo do plano vigente
  ja era buscado para `planoAtual`, so faltava decifrar; adesao declarada
  recente ja aparece em `indicadoresRecentes`. A quinta ("exames fora da
  faixa") depende do catalogo de marcadores (PB-17, ainda nao
  implementado) e ficou fora de escopo. Condutas vencendo (citado na
  "Melhoria" do audit) reaproveita a mesma decisao clinica ja usada no
  alerta do dashboard (Fase 264.4), extraida para dois modulos
  compartilhados (`infraestrutura/tempo/timezone-clinico.ts`,
  `modulos/pacientes/dominio/condutas-vencidas.ts`) em vez de duplicar o
  codigo -- `ServicoDashboardClinico` refatorado para usar os modulos
  extraidos, sem mudar comportamento (suite do dashboard 23/23 antes e
  depois). Nenhuma fronteira de autorizacao nova: tudo dentro do
  `obterProntuario` existente, mesmo guard `pacientes.ler`, com
  `objetivoPlanoVigente` gated pela mesma permissao
  `planos_alimentares.ler` ja usada em `planoAtual`. O gate de
  acessibilidade encontrou uma violacao real (axe-core, regra
  `definition-list`) na primeira versao do bloco novo no frontend -- `<dl>`
  com `<div>` direto contendo `<p>` em vez de grupos `<dt>`/`<dd>` --
  corrigida antes do fechamento. Integrado pelo PR `#303` (branch
  `claude/jolly-turing-1eup7k`, merge `65459c8` em `main` em 2026-09-22,
  21/21 check runs verdes). Plano e limites em
  `docs/history/phases/PLANO_FASE_273.md`.
- Reconciliacao de 2026-09-22: Fase 274 entrega o **PB-25 (preparacao
  pre-consulta deterministica)**, sexto e ultimo item da Onda 3, na mesma
  branch das Fases 271-273. Sem migration. O audit descreve o estado final
  do produto como um disparo automatico "30 minutos antes" da consulta,
  mas recomenda explicitamente construir primeiro a versao deterministica
  antes de qualquer IA -- essa versao deterministica e o que esta fase
  entrega; automatizar o disparo fica fora de escopo, registrado como
  extensao futura natural (existe um padrao reaproveitavel no codigo,
  `ProcessadorLembretesAgenda`, para quando essa decisao de produto for
  tomada). "Ultimo atendimento concluido" ja era resolvido em memoria por
  `obterProntuario`; a partir dessa data, quatro dos cinco sinais do audit
  (avaliacao antropometrica nova, check-ins, formularios respondidos,
  mensagens recebidas) sao contados a partir de arrays ja buscados na
  mesma funcao, sem nenhuma query nova. O quinto (trocas de substituicao no
  plano vigente) precisou de uma unica query nova
  (`PlanoAlimentarEscolhaPacienteOrm.count`), condicional a permissao,
  plano publicado e atendimento concluido -- mesmo gate ja usado em
  `objetivoPlanoVigente` (PB-16). Sem vinculo `consulta_id` real (PB-24,
  Onda 4, ainda nao implementado), "desde o ultimo encontro" continua
  aproximado por janela de data, mesma classe de limitacao ja documentada
  no PB-15/PB-16. Nenhuma fronteira de autorizacao nova: tudo dentro do
  `obterProntuario` existente, mesmo guard `pacientes.ler`. Com esta fase,
  a Onda 3 do audit (PB-13 -> PB-14 -> PB-15 -> PB-23 -> PB-16 -> PB-25)
  esta **completa**. Integrado, junto com as Fases 271-273, pelo PR `#303`
  (branch `claude/jolly-turing-1eup7k`, merge `65459c8` em `main` em
  2026-09-22, 21/21 check runs verdes incluindo "Demo local smoke" na
  primeira tentativa, merge humano confirmado via GitHub). Plano e limites
  em `docs/history/phases/PLANO_FASE_274.md`.
- Reconciliacao de 2026-09-22: a Onda 4 do audit (estrutura -- PB-10,
  PB-17, PB-18, PB-19, PB-24) comecou, com a ordem confirmada pelo
  proprietario: PB-24 -> PB-18 -> PB-19 -> PB-17 -> PB-10. PB-24 primeiro
  por ser o mais mecanico (sem decisao de produto pendente) e por fechar o
  gap ja registrado tres vezes nas Fases 271/273/274 ("desde o ultimo
  encontro" aproximado por data civil, sem vinculo formal de consulta).
  Toda a onda exige migration: cada fase entrega a migration aditiva na
  propria PR, mas a aplicacao fora de banda em staging/producao com role
  owner fica com o proprietario. Escopo confirmado do PB-24: vinculo
  `consulta_id` opcional (nullable) em `evolucoes_clinicas`,
  `avaliacoes_antropometricas`, `condutas_terapeuticas_versoes` e
  `exames_laboratoriais`, com seletor opcional "Vincular a consulta" nas
  quatro telas de criacao, listando consultas recentes do paciente. Sem
  selecao, o registro fica sem vinculo, como hoje -- sem introduzir
  conceito novo de "consulta em andamento".
- Reconciliacao de 2026-09-22 (2): Fase 275 (PB-24) **concluida** -- migration aditiva reversivel
  (`1720000001051-AdicionarConsultaIdEntidadesClinicas`), coluna
  `consulta_id` (uuid, nullable, `references agenda_consultas(id)`) nas
  quatro entidades, validacao "mesmo tenant, mesmo paciente" isolada em
  `resolverConsultaOpcional` (404, nao 403, mesmo padrao ja usado em
  `ServicoDocumentosClinicos.resolverConsultaDeOrigem`), wiring nos quatro
  pontos de criacao (`ServicoPacientes.criarEvolucaoClinica`,
  `ServicoPacientes.registrarAvaliacaoAntropometrica`,
  `ServicoCondutasTerapeuticas.criar`/`criarNovaVersao`,
  `ServicoExamesLaboratoriais.criar`), rota nova
  `GET /pacientes/:id/consultas-recentes` e o componente
  `SeletorConsultaRecente` reutilizado nas quatro telas. Validado:
  specs de backend (migration, `vinculo-consulta`, os 3 servicos tocados)
  verdes, `pnpm --dir octaclin-backend typecheck` limpo,
  `pnpm --dir octaclin-web typecheck`/`lint`/`build` limpos, suite
  Playwright "prontuario do paciente" (37 cenarios, desktop) sem
  regressao. Integrado pelo PR `#305` (branch `feat/fase275-vinculo-consulta-id`,
  merge `e92c0ec` em `main` em 2026-09-22, checks verdes: OctaClin CI,
  Semgrep, CodeQL, Trivy e Dependency Review; merge humano confirmado via
  GitHub). Aplicacao fora de banda da migration em staging/producao com
  role owner continua pendente com o proprietario -- nao executada nesta
  fase. Plano em
  `docs/history/phases/PLANO_FASE_275.md`. Proximo item: Fase 276 (PB-18),
  apos merge da Fase 275.
- Reconciliacao de 2026-09-23: Fase 276 (PB-18) implementada na branch
  `feat/fase276-expediente-tipos-atendimento` -- migration aditiva
  reversivel (`1720000001052-CriarExpedientesETiposAtendimento`), duas
  tabelas novas (`tipos_atendimento`, catalogo por tenant no molde de
  `biblioteca_condutas`; `expedientes_profissionais`, jornada semanal sem
  coluna `ativo` porque salvar substitui todas as faixas do profissional
  numa transacao) e coluna opcional
  `agenda_links_publicos.tipo_atendimento_id`. Duas decisoes do
  proprietario via pergunta direta: tipo de atendimento com duracao
  propria entrou nesta fase (opcao nao recomendada por mim, escolhida por
  ele); a restricao de expediente vale so para o agendamento publico, sem
  mudanca na criacao manual de consulta pela equipe interna. Backend:
  `ServicoTiposAtendimento` e `ServicoExpedientes` novos,
  `ServicoAgendamentoPublico.validarDisponibilidade` com parametro
  opcional `contextoExpediente` usado so pelo fluxo publico, 5 rotas novas
  sob `/agenda` (mesmo guard stack de `ControladorAgenda`). Frontend:
  componente `ConfiguracaoExpediente` (resolve sozinho profissional
  proprio vs. selecao de profissional por papel, replicando no cliente a
  logica de `resolverProfissionalIdDoUsuario`), integrado a
  `PainelAgenda`, com selecao opcional de tipo de atendimento ao
  rotacionar o link publico. Validado: specs de backend (migration,
  `ServicoTiposAtendimento`, `ServicoExpedientes`,
  `ServicoAgendamentoPublico`, `ControladorAgenda`) e modulo `agenda`
  completo (16 suites, 189 testes) verdes,
  `pnpm --dir octaclin-backend typecheck`/`build` limpos,
  `pnpm --dir octaclin-web typecheck`/`lint`/`build` limpos,
  `pnpm --dir octaclin-web test:authz` verde (15 scripts), Playwright
  `race-condition-agenda`, `console-regression -g agenda` e
  `agendamento-publico` (desktop) sem regressao. Migration entra na PR;
  aplicacao fora de banda em staging/producao continua com o
  proprietario -- nao executada nesta fase. PR ainda nao aberta. Plano em
  `docs/history/phases/PLANO_FASE_276.md`. Proximo item: Fase 277 (PB-19),
  apos merge da Fase 276.
- Reconciliacao de 2026-09-23: Fase 277 (PB-19, recorrencia e duplicacao
  de consulta) implementada na branch
  `feat/fase277-recorrencia-duplicacao-consulta` -- migration aditiva
  reversivel (`1720000001053-CriarRecorrenciaConsulta`), tabela nova
  `agenda_recorrencias` (frequencia diaria/semanal, criterio de termino
  por contagem 2-52 ou por data-fim, exatamente um dos dois via check
  constraint) e coluna opcional `agenda_consultas.recorrencia_id`.
  Quatro decisoes do proprietario via pergunta direta: frequencia
  semanal ou diaria, terminando por contagem ou por data (escopo mais
  amplo que o recomendado por mim, que era so semanal por contagem);
  conflito parcial tratado como best-effort (cria as ocorrencias sem
  conflito, reporta as puladas, nao aborta a serie inteira); incluido
  tambem um botao avulso "Duplicar consulta" (nao recomendado por mim
  para esta fase, escolhido por ele); ocorrencias da serie sem checagem
  de expediente, mesmo comportamento da criacao manual hoje. Desenho
  reaproveita `ServicoAgenda.criarConsulta` como primitiva por
  ocorrencia (loop sequencial, mesmo advisory lock por profissional ja
  existente) em vez de duplicar validacao/integracoes; isso tambem
  satisfaz a decisao de nao checar expediente, ja que `criarConsulta`
  nunca fez essa checagem. Backend: `ServicoAgenda.criarConsultasRecorrentes`
  e `duplicarConsulta` novos, 2 rotas novas sob `/agenda/consultas`
  (mesmo guard stack de `ControladorAgenda`). Frontend: checkbox
  "Repetir esta consulta" com frequencia e criterio de termino no modal
  "Nova consulta", botao "Duplicar" no modal de detalhes da consulta.
  Durante a implementacao foi descoberto e corrigido um bug
  pre-existente da Fase 276 (nao reportado pelo usuario): `ExpedienteProfissionalOrm`
  e `TipoAtendimentoOrm` estavam registrados no modulo Nest
  (`TypeOrmModule.forFeature`) mas ausentes do `entities[]` usado pelo
  `DataSource` real em `opcoes-typeorm.ts` -- o app sobe normalmente e
  os testes unitarios passam (mockam `getRepository`), mas uma
  requisicao real a `/agenda/tipos-atendimento` ou `/agenda/expediente`
  contra Postgres quebraria com `EntityMetadataNotFoundError`. Corrigido
  registrando as 3 entidades (as 2 pre-existentes mais
  `AgendaRecorrenciaOrm`, nova) e adicionado teste de regressao generico
  (`opcoes-typeorm.entidades.spec.ts`, varre `**/*.orm.ts` e confirma
  presenca de cada `*Orm` exportado em `entities[]`) para essa classe de
  falha nao se repetir. Validado: suite completa de backend (2083
  testes, 217 suites) verde, `test:redacao-auditoria` (24/24) e
  `test:migracoes-fora-de-banda` (13/13) verdes,
  `pnpm --dir octaclin-backend typecheck`/`build` limpos,
  `pnpm --dir octaclin-web typecheck`/`lint`/`build` limpos, Playwright
  `jornadas-criticas` completo (16/16, desktop e mobile, incluindo os 2
  cenarios novos de recorrencia e duplicacao) sem regressao. Migration
  entra na PR; aplicacao fora de banda em staging/producao continua com
  o proprietario -- nao executada nesta fase. Integrada pelo PR `#309`
  (branch `feat/fase277-recorrencia-duplicacao-consulta`, merge
  `792fe400` em `main` em 2026-09-23). Checks do PR: backend, web, mobile,
  IA, builds das imagens, CodeQL, Semgrep, Trivy, Dependency Review,
  Rollout seguro, Operacao de lancamento e Demo local smoke passaram;
  o check agregado `OctaClin CI` falhou pelo job `Governanca de repositorio`,
  que falhou em
  `pnpm test:inventario-security-quality` por `SQ-2026-004` com
  `revisarEm` vencido; `Provenance do SBOM` ficou `SKIPPED`. Merge humano
  confirmado via GitHub. A aplicacao fora de banda das migrations `1051` a
  `1053` pendia na data do merge; o proprietario informou em 2026-09-24 que
  as tres foram aplicadas em staging e producao (sem consulta direta aos
  bancos nesta reconciliacao). Plano em
  `docs/history/phases/PLANO_FASE_277.md`. Proximo item da Onda 4:
  Fase 278 (PB-17).
- Reconciliacao de 2026-09-25: PB-17 (Fase 278, catalogo de marcadores)
  integrado em `main` pelo PR `#313` (merge `cb7c7bd`), conforme Git.
  PB-10 (Fase 279) e o ultimo item da Onda 4 e esta em implementacao na
  branch `feat/fase279-busca-protegida-perfil`; filtros exatos para tag,
  origem e categoria foram confirmados pelo proprietario. Migration e
  backfill seguem fora de banda, sem aplicacao em staging/producao nesta fase.
  Contrato e procedimento em `docs/history/phases/PLANO_FASE_279.md`.
- Reconciliacao de governanca (captura `2026-09-25T00:20:06.782Z` UTC, run
  [36077037819](https://github.com/octanutri-clin/octaclin/actions/runs/36077037819)):
  snapshot completo da `main` no commit `c5ebb7b` com 196 alertas Code
  Scanning, zero Dependabot e zero Secret Scanning. SQ-2026-004 agora cobre
  156 alertas da imagem IA; 27 referencias antigas foram confirmadas como
  `fixed` e 10 alertas novos foram triados na mesma causa. SQ-2026-139 manteve
  40 alertas abertos; SQ-2026-239 ficou sem alertas abertos apos a API confirmar
  #35 e #36 como `withdrawn`. A reconciliacao atualiza tambem `revisarEm` para
  2026-10-08, dentro do SLA critical de 14 dias. O job separado de aviso
  falhou ao sinalizar SQ-2026-004 vencida no estado antigo da `main`; isso nao
  invalida a captura, e a nova data so entra em vigor apos o merge da
  reconciliacao do inventario.
- Reconciliacao de 2026-09-23 (2): Fase 276 (PB-18) integrada pelo PR
  `#307` (branch `feat/fase276-expediente-tipos-atendimento`, merge
  `59a1cf6` em `main` em 2026-09-23). Checks do PR: Semgrep, CodeQL,
  Trivy e Dependency Review verdes; o check agregado "OctaClin CI" ficou
  vermelho so pelo job "Governanca de repositorio" (causa `SQ-2026-004`
  do inventario de seguranca, `revisarEm` vencido por data civil --
  reproduzido identicamente na `main` sem nenhuma mudanca desta PR, falha
  pre-existente nao coberta por esta fase), merge humano confirmado via
  GitHub aceitando essa falha pre-existente e sem relacao. Durante o
  ciclo do PR, dois defeitos reais foram encontrados pelo proprio CI e
  corrigidos antes do merge: (1) duas chaves novas de metadados de
  auditoria (`tipoAtendimentoId`, `totalFaixas`) sem cobertura no gate de
  redacao (`pnpm test:redacao-auditoria`); (2) `ConfiguracaoExpediente`
  quebrava a arvore React inteira quando uma resposta de API chegava em
  formato inesperado (`tipos.filter` sem guarda de `Array.isArray` num
  `useMemo`), achado pelo job "Demo local smoke"
  (`fase-252-navegacao-descoberta.spec.mjs`). Aplicacao fora de banda da
  migration em staging/producao com role owner continua pendente com o
  proprietario. Proximo item: Fase 277 (PB-19), terceiro item da Onda 4.
- Reconciliacao de 2026-09-20: a Onda 3 do audit (devolver tempo ao
  profissional) comecou, com a ordem aprovada pelo proprietario:
  PB-13 -> PB-14 -> PB-15 -> PB-23 -> PB-16 -> PB-25 (este ultimo depende do
  PB-16). A Fase 269 entrega o PB-13. A leitura do codigo antes de
  implementar mostrou que a metade "salvar como modelo" do PB-13 ja estava
  entregue (`ServicoModelosPlanoAlimentar` e o componente
  `ModelosPlanoAlimentar` no editor de plano); faltava apenas duplicar a
  partir do plano de outro paciente. A origem e escolhida buscando por nome
  entre os proprios pacientes e depois escolhendo o plano; a versao
  publicada e preferida, com o rascunho como alternativa. Nao houve backend
  novo: os tres passos (buscar paciente, listar planos dele, ler o plano) ja
  tinham rota existente, cada uma autorizada por paciente
  (`garantirPacienteNoEscopo`/`obterPlanoNoEscopo`), entao nenhuma consulta
  nova atravessando pacientes foi criada. Copia somente refeicoes, itens,
  substituicoes, horarios e orientacoes -- avaliacao antropometrica,
  formula, macros, objetivo clinico e confirmacoes continuam sendo do
  paciente de destino, e a interface diz isso antes da acao. Integrado pelo
  PR `#277` (merge `4e36bda`). Plano e limites em
  `docs/history/phases/PLANO_FASE_269.md`.
- Reconciliacao de 2026-09-20: Fase 268 (PB-05, alerta de check-in com
  adesao baixa, ultimo item da Onda 2) implementada. Contrato fechado
  `{ tipo: 'checkin.adesao_baixa', limiarAdesao: inteiro de 1 a 100 }`,
  default de produto 50 -- o mesmo corte que a formula de prioridade de
  acompanhamento da Fase 265 ja usa para o fator `adesao_declarada_baixa`,
  para manter os dois sinais de "adesao baixa" do produto consistentes
  entre si. Dispara por check-in individual (nao por rodada): quando a
  adesao declarada em `registrarCheckinRapido` (portal do paciente) fica
  estritamente abaixo do limiar de uma regra ativa do profissional
  responsavel, reutilizando `dispararParaRegra` (nucleo por-regra extraido
  na 267.3) porque a elegibilidade depende do limiar proprio de cada regra
  -- o mesmo motivo que ja levou a essa extracao em `checkin.atrasado`. A
  origem da chave de idempotencia e o proprio registro de check-in, entao
  retry da mesma requisicao nunca duplica; o contexto duravel carrega
  somente o tipo do evento, nunca a adesao declarada, humor ou qualquer
  outro conteudo do check-in. A Web ganhou a opcao "Check-in com adesao
  baixa" no formulario de criacao de regras, com o campo "Limiar de adesao
  (%)" (default 50); reusa o simulador generico de regras sem endpoint
  dedicado, mesma decisao ja tomada para
  `questionario.respondido`/`paciente.risco_alto`. Integrado no `main` pelo
  PR GitHub `#275` (merge `306d2ed`, todos os 8 checks de CI verdes,
  incluindo "Demo local smoke", merge humano confirmado via GitHub). Com
  isso a Onda 2 do audit de produto (PB-01 -> PB-02 -> PB-03 -> PB-05) fica
  completa. Plano e limites em `docs/history/phases/PLANO_FASE_268.md`.
- Reconciliacao de 2026-09-18 (decisoes de produto para destravar a Fase
  265): o dono do produto aprovou o vocabulario fechado de `codigoMotivo`
  (`evento_recente_nao_capturado`, `informacao_externa_relevante`,
  `acompanhamento_intensificado`, `acompanhamento_reduzido`,
  `correcao_de_dado`, `outro`) e decidiu remover `formulario_vencido` da
  formula em vez de criar um campo "obrigatorio" artificial em
  questionarios, alem de aprovar a UI de gerenciamento de override e
  autorizar o preflight de leitura da migration 265.2 em producao. O
  Incremento 265.5 (enum fechado + formula v1.1.0) foi integrado no
  `main` pelo PR GitHub `#262`; `codigoMotivo` agora e `@IsIn` contra o
  enum (nunca aceita codigo arbitrario) e passou a entrar na trilha
  generica de auditoria, ja que deixou de ser texto livre; a formula de
  prioridade avancou para a versao `1.1.0` (faltas recentes, sem retorno
  programado, adesao declarada baixa -- sem `formulario_vencido`), sem
  nenhuma migration nova. Detalhe completo em
  `docs/history/phases/PLANO_FASE_265.md`, secao 12.
- Reconciliacao de 2026-09-18 (UI de gerenciamento de override, Incremento
  265.6): integrada no `main` pelo PR GitHub `#263`
  (`feat/fase265-ui-override-prioridade-acompanhamento`): nova secao
  "Prioridade de acompanhamento" na aba Resumo mostra calculado e efetivo
  sempre separados, com acao "Ajustar prioridade" (so
  `pacientes.gerenciar`) restrita ao enum fechado de motivo da 265.5; sem
  mudanca de backend, so BFF POST/DELETE novo consumindo as rotas ja
  existentes da 265.4. Detalhe completo em
  `docs/history/phases/PLANO_FASE_265.md`, secao 13.
- Reconciliacao de 2026-09-18 (fechamento operacional da Fase 265): o
  preflight inicialmente parou antes de DDL, como exigido, e o operador depois
  confirmou o alvo de producao `Octaclin-db-producao`, a role owner
  `neondb_owner`, o backup aprovado na execucao GitHub Actions `35323621203` e
  a ultima prova de restore dedicado aprovada na execucao `34766699715`. As
  migrations `1046` e `1047` foram aplicadas fora de banda primeiro em staging
  e depois em producao; `migration:show`, RLS/FORCE RLS, as duas policies por
  tenant e a constraint completa do override foram verificados. O readiness
  voltou a HTTP 200 com 60 migrations registradas. A correcao de robustez foi
  integrada no PR GitHub `#265`, a consulta de policies do runbook foi
  corrigida no PR `#266` e a persistencia da remocao do override e o bloqueio
  da UI foram corrigidos no PR `#267`. O smoke autenticado com conta e paciente
  sinteticos confirmou criar e remover o ajuste, manter a tela responsiva e
  preservar a remocao apos reload. O health detalhado permanece degradado
  somente pelo ClamAV nao provisionado; a issue `#234` continua aberta, sem
  falso `PASS`. Detalhe em `docs/history/phases/PLANO_FASE_265.md`, secoes
  14-16.
- Reconciliacao de 2026-09-18: os PRs GitHub `#257` (Incremento 265.1,
  calculador de dominio puro), `#258` (Incremento 265.2, persistencia e
  RLS) e `#259` (Incremento 265.3, recalculo idempotente) foram integrados
  no `main` pelos merges `38f5a30`, `bf1976a` e `8de87f9`; todos os checks
  aplicaveis passaram antes de cada merge humano, incluindo o job "Backend
  NestJS" da PR `#258` que rodou a migration nova contra um Postgres real
  de CI e confirmou RLS/FORCE RLS com `pnpm test:rls:testcontainers`. O
  Incremento 265.3 reaproveitou o claim/lock por advisory lock ja existente
  (`executarPorTenantAtivo`) sem mecanismo novo, e documentou um gap real
  (nao adivinhado): o sinal `formulario_vencido` exige um campo
  "obrigatorio" que nao existe em nenhuma entidade de questionarios hoje,
  entao o job wireia os outros tres sinais e omite esse de proposito, ate
  existir decisao de produto explicita. Na sequencia, o Incremento 265.4
  (leitura e override auditado, **so backend**) foi integrado pelo PR GitHub
  `#260`: rota de leitura do valor
  efetivo (calculado ou override), criacao/alteracao/remocao de override
  com expiracao obrigatoria (ate 90 dias) e expiracao lazy na propria
  leitura. O gate `validar-redacao-auditoria.mjs` pegou um erro real antes
  do merge (a trilha generica ia gravar `codigoMotivo`, texto livre sem
  enum fechado) e foi corrigido removendo esse campo da trilha generica --
  fica so no historico de dominio, que tem RLS proprio. **Pendencia
  explicita**: a troca do rotulo "Risco" na UI nao foi feita, porque uma
  troca literal sem buscar o DTO novo deixaria a tela mostrando o campo
  legado sob um nome mais autoritativo, o oposto do que a fase pretende;
  fica como trabalho de frontend a parte. Detalhe completo em
  `docs/history/phases/PLANO_FASE_265.md`, secoes 8-10, e em
  `CHECKLIST_FASES_FUTURAS_PRODUCAO.md`, entrada da Fase 265.
- Reconciliacao de 2026-09-17: os PRs GitHub `#254` e `#255` foram integrados no
  `main`, o ultimo pelo merge `2b1e3641d73bccaea03092f418d64b346b0d2414`;
  todos os checks aplicaveis passaram e nao restou PR aberta. O pacote interno
  do PR 55 define engajamento, cadeia de custodia, remediacao, reteste e decisao
  humana fail-closed, mas nenhuma execucao, contratacao, autorizacao de alvo ou
  evidencia correspondente ocorreu. O proprietario decidiu adiar o pentest
  para evitar custo externo neste momento; o gate continua pendente e isso nao
  concede GO de seguranca. A Fase 262 continua em `NO-GO temporario` por
  ClamAV, juridico, dominio/identidade e selecao do piloto. Trabalho de produto
  independente foi retomado na Fase 265. A definicao da prioridade de
  acompanhamento explicavel foi integrada pelo PR `#256`; o proprietario
  aceitou a semantica e a formula e autorizou o Incremento 265.1, limitado ao
  calculador de dominio puro, sem migration, persistencia, job, UI ou efeitos.
- Reconciliacao de 2026-09-15: as migrations pendentes `1039` a `1045` foram
  aplicadas fora de banda em staging e producao, e os deploys de backend e web
  ficaram `Live`. Nova verificacao publica confirmou `/health/pronto` `200`,
  `/login` `200`, banco e migrations `ok`, com 58 migrations registradas. O
  health detalhado permanece `degradado` somente pelo ClamAV ainda ausente; a
  infraestrutura gratuita Oracle estava sem capacidade para a shape A1 e
  nenhum recurso pago foi contratado. A Fase 261 fica tecnicamente entregue e
  em observacao pelas excecoes declaradas; a Fase 262 foi iniciada com baseline
  automatizado dos quatro papeis em desktop e web movel. O primeiro incremento
  transformou erros de navegador em falha de jornada e aprovou 16/16 cenarios
  apos corrigir um falso verde do mock de pacientes. O GitHub tem zero PRs
  abertos, zero alertas Dependabot, zero Secret Scanning e 217 alertas Trivy de
  imagens ainda abertos e governados por revisao de upstream.
- Incidente operacional em 2026-09-13: a issue GitHub `#234` permanece aberta.
  `GET /health/pronto` do backend de producao respondeu HTTP 503: banco `ok`,
  migrations `falha`. Consulta somente-leitura ao Neon (branch `production`,
  banco `Octaclin-db-producao`) mostrou 51 migrations aplicadas, ate `1038`.
  O backend ativo anuncia 54 migrations configuradas, quantidade equivalente
  a lista versionada ate `1041`; confirmar o SHA implantado no Render antes
  de agir. O `main` atual registra 58 migrations, ate `1045`, portanto
  `1039` a `1045` estao ausentes do banco. A web `/login` respondeu 200.
  `/health/detalhado` mostrou `antimalware=degradado` por ClamAV nao
  configurado; os demais checks, exceto migrations, estavam `ok`. O backup
  agendado `34747454997` passou, inclusive restore em banco dedicado, mas
  nao substitui snapshot, ensaio, janela e autorizacao para DDL. Nenhuma
  migration ou alteracao de producao foi executada nesta verificacao.
- Reconciliacao de 2026-09-10: o PR GitHub `#222` (PR 54 de governanca,
  `fix(ci): concluir MFA nos ensaios DAST descartaveis`) foi integrado no
  `main` com merge `804e0bb7c714d7fc835db812229c6ffcb90c626a`, base `f6f90ef`.
  Os checks da PR (`CodeQL`, `Semgrep`, `Trivy`, `Dependency Review`,
  `OctaClin CI`) ficaram verdes sobre o head `d8beba8` antes do merge humano,
  confirmado via API do GitHub. `git fetch --prune origin` e
  `list_pull_requests state=open` nao retornaram nenhuma pull request aberta
  imediatamente apos o merge. SQ-4 (fechamento factual do inventario de
  seguranca) foi integrada anteriormente pelo PR GitHub `#215`
  (`98b6e5f` -> `dc8334f`), com checks verdes e merge humano confirmado nesta
  sessao; o `CHECKLIST_FASES_FUTURAS_PRODUCAO.md` estava desatualizado
  marcando SQ-4 como ativa e foi corrigido. Isso desbloqueia a Fase 256
  (Formularios/check-ins ponta a ponta), que passa a ser a fase funcional
  ativa. A PR 55 (pentest independente e decisao humana de GO/NO-GO) e a PR 56
  (Mobile MASVS/MASTG) permanecem como pendencias externas: a PR 55 exige
  execucao profissional independente fora desta sessao e a PR 56/app Expo
  nativo continuam em NO-GO, sem alteracao de escopo, gate de distribuicao ou
  `mobile.sync`.
- Limitacao registrada nesta reconciliacao: as ferramentas de GitHub
  disponiveis nesta sessao (MCP `github`) nao expoem os endpoints
  `code-scanning/alerts`, `dependabot/alerts` ou `secret-scanning/alerts`; so
  cobrem Actions, pull requests, arquivos e commits. Portanto, a contagem de
  215 alertas (213 Code Scanning, 2 Dependabot, 0 Secret Scanning) registrada
  no PR `#215` e uma fotografia historica daquele merge, nao uma recaptura
  atual. Nao foi executada nova captura (`pnpm security:capturar-inventario`,
  que exige `gh` autenticado, indisponivel neste ambiente) nesta sessao; ela
  permanece pendente antes de qualquer decisao que dependa da contagem
  corrente de alertas Dependabot/Code Scanning, incluindo a revalidacao
  solicitada do `image-size`. Evidencia parcial obtida nesta sessao: o
  `git push` desta branch reportou 2 alertas Dependabot high no `main` atual
  (consistente com os dois alertas conhecidos de `image-size`), e o registro
  npm confirma `image-size` ainda em `2.0.2` (`latest`), sem versao corrigida.
- Fase 256 (Formularios e check-ins ponta a ponta) **concluida em 2026-09-10**.
  Auditoria confirmou que o fluxo pedido ja existia quase por completo no
  modulo `questionarios`; o trabalho real foi validacao e fechamento de tres
  lacunas pontuais: (1) indisponibilidade sem recuperacao no carregamento,
  envio e rascunho do formulario publico, corrigida preservando as mensagens
  de negocio legitimas do backend; (2) historico de versoes navegavel do
  questionario, reaproveitando o snapshot ja congelado por envio sem nova
  tabela/migration; (3) decisao do dono do produto de renomear "check-in
  rapido" para "Registro de habitos" e "check-in via questionario" para
  "Retorno de avaliacao" em todo o texto visivel dos dois conceitos, mantendo
  deliberadamente fora do escopo um terceiro conceito ambiguo e usos
  genericos em modulos nao relacionados. Integrada pelos PRs GitHub `#223`,
  `#224` e `#225`, merges `d5e511b`, `c7b2700` e `7e9ec76`, todos com checks
  verdes incluindo o gate "Linguagem e microcopy" do Demo Local Smoke.
  Nenhuma migration em nenhum incremento. A proxima fase oficial e a Fase
  257 (Portal do paciente orientado por tarefas). Detalhes e evidencias
  completas em `docs/history/phases/fase-256-formularios-checkins-ponta-a-ponta.md`
  e em `CHECKLIST_FASES_FUTURAS_PRODUCAO.md`.
- Fase 257 - Portal do paciente orientado por tarefas, **concluida em
  2026-09-10**. Auditoria inicial confirmou que a priorizacao proxima-
  acao/proxima-consulta/plano e a navegacao por tarefas ja existiam desde
  as Fases 162/181; quatro incrementos fecharam as lacunas reais:
  confirmacao explicita ao desmarcar consulta, ranking cruzado de "proxima
  acao" (formularios + tarefas pelo prazo mais proximo), conclusao de
  tarefa/meta pelo paciente com notificacao ao profissional responsavel
  (decisao definitiva, so o profissional reabre pelo prontuario), e
  remocao de codigo morto. Unica migration da fase: `1720000001039`,
  aditiva (amplia o CHECK de tipos do centro de notificacoes para aceitar
  `tarefa_concluida`). Nenhuma mudanca de contrato de leitura do portal. A
  proxima fase oficial e a Fase 258 (Central de comunicacoes confiavel).
  Detalhes e evidencias completas em
  `docs/history/phases/fase-257-portal-paciente-orientado-tarefas.md`.
- Fase 258 - Central de comunicações confiável, **concluida em
  2026-09-10**. Auditoria inicial confirmou infraestrutura solida no
  modulo `comunicacoes` (webhook WhatsApp endurecido, retry automatico
  via fila/outbox, conteudo cifrado); quatro incrementos fecharam as
  lacunas reais: chave de idempotencia opcional no disparo (retry/duplo
  clique retorna a mensagem ja criada); opt-out do paciente respeitado
  tambem no disparo manual, com aviso e override explicito (antes so as
  automacoes checavam); status de entrega do WhatsApp promovido de JSON
  aninhado para colunas de primeira classe; e visao unificada cruzando
  canal (WhatsApp+email, antes so WhatsApp) e responsavel (filtro por
  profissional na inbox). Duas migrations aditivas: `1720000001040`
  (chave de idempotencia) e `1720000001041` (colunas de status de
  entrega). Taxonomia de origem da mensagem e gate de aprovacao de
  template para email seguem como candidatos de fase futura (gaps
  identificados na auditoria, fora do plano de 4 incrementos desta
  fase). A proxima fase oficial e a Fase 259 (Acesso, convite e
  ativacao sem suporte manual). Detalhes e evidencias completas em
  `docs/history/phases/fase-258-central-comunicacoes-confiavel.md`.
- Fase 259 - Acesso, convite e ativação sem suporte manual, **concluida
  em 2026-09-11**. Auditoria inicial confirmou modulo `auth` maduro
  (login, MFA por capability, recuperacao de senha, sessoes com
  rotacao/deteccao de reuso, convite de paciente com aceite LGPD); tres
  incrementos fecharam as lacunas reais: primeiro acesso de staff deixou
  de ser indistinguivel de recuperacao de senha comum; convite de staff
  passou a exigir aceite de Termos de uso e Politica de privacidade na
  ativacao (antes so o convite de paciente exigia aceite legal); e
  acessar rota fora do proprio papel passou a mostrar um aviso
  explicando o redirecionamento, em vez de uma pagina dedicada de "sem
  permissao" (403) que trocaria o redirect direto por um clique extra
  sem ganho real. Decisao final: nao unificar os dois mecanismos de
  convite (paciente vs. staff), que codificam ciclos de vida diferentes
  — fundir exigiria migration real por ganho so arquitetural. Nenhuma
  migration em nenhum incremento. A proxima fase oficial e a Fase 260
  (Desempenho, resiliencia e diagnostico operacional). Detalhes e
  evidencias completas em
  `docs/history/phases/fase-259-acesso-convite-ativacao.md`.
- Fase 262 - Aceite de usabilidade e prontidao para piloto, **em andamento
  desde 2026-09-15**. O Incremento 1 criou o comando `pnpm test:fase262`,
  consolidando 16 cenarios Playwright para SuperAdmin, cliente, profissional e
  paciente em desktop e web movel. O baseline fechou um falso verde: jornadas
  funcionais passavam mesmo com excecao e erros React no navegador, causados
  por um mock amplo de pacientes. O gate agora reprova `pageerror` e
  `console.error`; apos restringir o mock ao contrato correto, 16/16 cenarios
  passaram. O Incremento 2 executou o candidato no staging mutavel com branch
  Neon descartavel, dados sinteticos e DAST/fuzz autorizado. A primeira prova
  (`35102212700`) encontrou um desvio real no onboarding: o runner nao enviava
  os aceites legais obrigatorios no primeiro acesso de staff. O PR `#246`
  corrigiu o contrato sintetico sem relaxar a API; apos o merge `64da9be`, o CI
  pos-merge `35105349112` e a repeticao completa `35108404379` passaram,
  incluindo migrations, dois tenants/RLS, jornadas mutaveis, ZAP,
  proprietario/profissional/paciente, evidencias sanitizadas e teardown Neon.
  Nao restou P0/P1 no candidato exercitado. A fase continua aberta para
  reconciliacao final e decisao humana; ClamAV/issue `#234`, juridico,
  dominio/identidade e selecao do piloto nao foram convertidos em verde.
  O Incremento 3 reconciliou operacao em 2026-09-16: readiness/banco/migrations
  e login publicos ficaram saudaveis; o health detalhado permaneceu degradado
  somente pelo antimalware, fazendo o monitor `35116115427` reprovar de forma
  fail-closed e deduplicada na `#234`. O backup diario `35074836592` passou e o
  restore dedicado mais recente devido (`34747454997`, 2026-09-13) tambem.
  Contratos de backup, monitor, smoke somente leitura, suporte, lancamento e
  rollout foram renovados localmente com sucesso. Decisao atual: **NO-GO
  temporario para o piloto**, pelos gates externos; desenvolvimento de produto
  independente pode continuar sem fechar a Fase 262.
- Fase 263 - Relatorios financeiros e de performance por cliente, **concluida
  em 2026-09-16, com quatro incrementos integrados pelos PRs `#249` a `#252`**.
  O primeiro incremento reutiliza o fechamento
  financeiro seguro da agenda, sem migration, e acrescenta concluidas, faltas,
  canceladas, taxas de comparecimento/falta/cancelamento e ticket medio de
  consultas pagas nao canceladas. RLS, permissao financeira e escopo por
  profissional/paciente foram preservados; pacotes continuam fora do ticket
  medio para evitar dupla contagem. A tela de recebimentos mostra o novo bloco
  com as formulas explicitadas. O Incremento 2 acrescenta a janela anterior de
  mesma duracao, sem sobreposicao, e compara receita recebida, concluidas,
  comparecimento e ticket medio por diferenca absoluta ou pontos percentuais;
  a interface tolera a ordem do rollout entre web e backend. O Incremento 3
  (PR `#251`) levou os mesmos indicadores de performance para a quebra por
  profissional, calculados isoladamente por profissional com a formula do
  consolidado. O Incremento 4 (PR `#252`) entregou a exportacao auditada em
  `GET /agenda/financeiro/recebimentos/exportar.csv`, reaproveitando
  `resumoRecebimentos` por inteiro e registrando na auditoria apenas o volume
  exportado, nunca o conteudo. Os dois candidatos documentados apos o
  Incremento 2 estao entregues; nenhum candidato pendente na fase no momento.
  Detalhes em
  `docs/history/phases/fase-263-relatorios-financeiros-performance.md`.
- Fase 264 - Ativacao: dado que ja existe vira acao visivel, **planejada em
  2026-09-17 e concluida na mesma data (7 de 7 incrementos da Onda 1
  entregues)**.
  Nasce da auditoria ampla de produto e
  funcionalidades registrada em
  `docs/product/OCTACLIN_PRODUCT_FEATURE_AUDIT.md`, que mapeou o produto real a
  partir do codigo (20 modulos backend, 33 controladores, 85 entidades, 209
  rotas BFF, 31 paginas, 9 jobs) e concluiu que o gargalo nao e falta de
  funcionalidade, e sim ativacao. Tres achados sustentam a fase: `score_risco` e
  `statusAdesao` sao digitados a mao e nascem zerados, mas comandam dashboard,
  filtros, recall e API publica, sem nenhuma rotina que os calcule; o motor de
  automacoes oferece quatro gatilhos e tres acoes na interface, executa um
  gatilho e **nenhuma acao**; e ao menos oito eventos de dominio sao emitidos
  contra uma unica automacao que reage. A Fase 264 cobre so a primeira onda —
  sete incrementos sem migration, que tornam visivel dado ja calculado ou ja
  gravado. Score calculado, executor de acoes, expediente do profissional,
  catalogo de marcadores e painel de operacao da clinica ficam para as ondas
  seguintes, por dependerem de migration ou de decisao de produto ainda aberta.
  O plano operacional por incremento — evidencia, arquivos, contrato, teste que
  deve falhar primeiro, validacoes e aceite — esta na secao 17 do documento de
  auditoria.
  **Incremento 264.1 entregue em 2026-09-17** (`octaclin-web`, somente
  frontend): o painel clinico passou a exibir concluidas/faltas/canceladas/
  reagendadas no cartao "Desfechos do periodo", reaproveitando o componente
  `Metrica` e o DTO que ja calculava os quatro campos
  (`dtos-dashboard-clinico.ts:41-44`) sem nenhuma chamada de rede nova.
  Validado com `pnpm --dir octaclin-web typecheck` (limpo) e o cenario
  Playwright `painel clinico profissional` em `console-regression.spec.mjs`
  (desktop e mobile) apos tornar o teste RED primeiro — passou a exigir
  valores nao-zero e distintos para os quatro indicadores e falhou antes da
  implementacao por falta do cartao. `git diff --check` e
  `pnpm security:secrets` limpos. Sem migration, sem mudanca de contrato de
  autorizacao.
  **Incremento 264.4 entregue em 2026-09-17** (backend + frontend): o
  dashboard clinico passou a alertar conduta terapeutica vencida.
  `ServicoDashboardClinico` busca `condutas_terapeuticas` e
  `condutas_terapeuticas_versoes` do escopo do profissional (pacientes
  ativos, conduta nao arquivada) e gera o alerta `conduta_vencida` quando a
  versao publicada e nao descartada tem `validade_fim` anterior a hoje no
  timezone clinico -- zero dias de tolerancia, a decisao registrada na
  secao 17 da auditoria. Reaproveita `TIPOS_ALERTA_OCULTAVEIS` (ocultavel
  por 24h como os demais alertas) e a fila "Fila de prioridade" que ja
  existia; nenhum campo novo em `IndicadoresDashboardClinicoDto`. TDD: tres
  testes novos em `servico-dashboard-clinico.spec.ts` (conduta vencida gera
  alerta; conduta arquivada ou ainda valida nao gera; conduta de outro
  profissional nao aparece para escopo restrito) -- o primeiro falhou antes
  da implementacao por ausencia do alerta e os 16 testes do arquivo passam
  depois. Rotulo "Conduta terapeutica vencida" acrescentado ao painel, com
  o mesmo cenario Playwright do incremento 1 estendido para cobrir o novo
  alerta (desktop e mobile). Sem migration, sem mudanca de contrato de
  autorizacao ou de RLS. Validado com `pnpm --dir octaclin-backend
  typecheck`, a suite `servico-dashboard-clinico.spec.ts` (16/16),
  `pnpm --dir octaclin-web typecheck`, Playwright,
  `node --test scripts/validar-guardas-controladores.spec.mjs`,
  `git diff --check` e `pnpm security:secrets`.
  **Incremento 264.5 entregue em 2026-09-17** (backend + BFF + frontend):
  comparacao antropometrica entre quaisquer duas avaliacoes, nao so as duas
  ultimas. `listarAvaliacoesAntropometricas` aceita `avaliacaoAnteriorId`/
  `avaliacaoAtualId` opcionais e devolve `deltaSelecionado` resolvendo os
  dois identificadores dentro da mesma lista ja carregada e escopada por
  tenant/paciente, sem query extra; sem parametros o comportamento e
  identico ao anterior (compatibilidade obrigatoria preservada). BFF
  encaminha os dois parametros por allowlist (padrao ja usado em
  `exportar.csv`). Frontend: cartao "Comparar avaliações" na aba de
  Antropometria com dois seletores de data e botao "Comparar". TDD: tres
  testes novos no backend (comparacao 1a x atual; sem parametros nao muda
  nada; avaliacao de outro paciente rejeitada com 404) e um cenario
  Playwright novo, que falhou com a implementacao de frontend
  temporariamente revertida (timeout no seletor) e passou restaurada, em
  desktop e mobile, sem regredir os outros 26 cenarios de "prontuario do
  paciente". Sem migration, sem mudanca de contrato de autorizacao.
  Validado com `pnpm --dir octaclin-backend typecheck`,
  `servico-pacientes.spec.ts` (52/52), `pnpm --dir octaclin-web typecheck`,
  `pnpm --dir octaclin-web test:authz`, Playwright (grupo completo),
  `node --test scripts/validar-guardas-controladores.spec.mjs`,
  `git diff --check` e `pnpm security:secrets`.
  **Incremento 264.3 entregue em 2026-09-17** (backend + BFF + frontend):
  marcar material educativo como visualizado.
  `envio_material_paciente.visualizado_em` existia desde a migration 600 e
  nunca era gravado. Nova rota `PATCH /portal/paciente/materiais/:envioId/visualizacao`,
  chamada pelo proprio paciente: idempotente (so grava na primeira chamada e
  promove `status` de `enviado` para `visualizado`), e rejeita com 404 (nao
  403) o envio que pertence a outro paciente, seguindo o padrao ja usado em
  `registrarEscolhaSubstituicao`. Frontend: botao "Marcar como lido" no
  cartao de cada material do portal, substituido por "Lido em <data>" apos
  a confirmacao. TDD: tres testes de servico e dois de controlador (a
  trilha de auditoria guarda so `materialId`, nunca o titulo do material),
  todos falhando antes da implementacao. Cenario Playwright novo, verificado
  RED com o frontend/BFF temporariamente revertido e GREEN restaurado, em
  desktop e mobile, sem regredir os outros cenarios de
  `portal-paciente.spec.mjs` nem os 140 cenarios combinados de
  `acessibilidade.spec.mjs` e `jornadas-criticas.spec.mjs`. Sem migration,
  sem mudanca de contrato de autorizacao. Validado com
  `pnpm --dir octaclin-backend typecheck`, `servico-portal-paciente.spec.ts`
  (37/37), `controlador-portal-paciente.spec.ts` (7/7),
  `pnpm --dir octaclin-web typecheck`, `pnpm --dir octaclin-web test:authz`,
  Playwright, `node --test scripts/validar-guardas-controladores.spec.mjs`,
  `git diff --check` e `pnpm security:secrets`.
  **Incremento 264.6 entregue em 2026-09-17** (somente frontend): fila de
  consultas nao confirmadas. `notificacoes.confirmacaoPaciente` ja era
  devolvido por inteiro em `GET /agenda/consultas` e ja aparecia por
  consulta no painel; faltava um filtro sobre o que ja chegava ao cliente,
  nao dado nem rota nova. `painel-agenda.tsx` ganhou o botao "Não
  confirmadas (N)", que filtra para consultas futuras, com status ativo,
  dentro de 48h a partir de agora e sem confirmacao do paciente (janela
  alinhada ao lembrete de 24h ja existente). TDD: um cenario Playwright
  cobrindo os cinco casos da regra, falhando antes da implementacao e
  passando depois, em desktop e mobile, sem regredir os demais cenarios de
  agenda em quatro arquivos de teste diferentes nem o gate de
  acessibilidade. Sem migration, sem mudanca de contrato de autorizacao,
  nenhum arquivo de backend tocado. Validado com `pnpm --dir octaclin-web
  typecheck`, Playwright, `git diff --check` e `pnpm security:secrets`.
  **Incremento 264.7 entregue em 2026-09-17** (backend + frontend), decisao
  A da auditoria: remover o canal push em vez de implementar envio real.
  `AdaptadorPushPlaceholder` devolvia sucesso sem enviar nada e era o ramo
  default de `ProcessadorNotificacoes.obterAdaptador` para qualquer tipo de
  canal fora de `whatsapp`/`email`. `obterAdaptador` passa a lancar erro
  explicito nesse caso, reaproveitando o `catch` que ja existia em
  `processarMensagem` (mesmo tratamento de falha de SMTP/WhatsApp, sem
  mudanca de fluxo). Frontend: removida a opcao "Push" dos dois seletores
  de criacao (novo canal, novo template); canais push ja cadastrados
  continuam visiveis, so passam a falhar de verdade ao enviar.
  **Nao verificado neste ciclo**: se algum tenant de producao ja tem canal
  push ativo -- se a checagem em producao confirmar uso real, isso deve ser
  comunicado antes do rollout, pois mensagens que hoje aparentam sucesso
  passarao a aparecer como falha (o objetivo do incremento). TDD: dois
  testes novos (canal push e canal com tipo desconhecido) confirmando falha
  explicita, falhando antes da mudanca e passando depois (5/5 no arquivo).
  Cenario Playwright estendido confirmando a ausencia da opcao "Push",
  falhando antes e passando depois, em desktop e mobile, sem regredir os
  11 cenarios do gate de acessibilidade de comunicacoes. Sem migration, sem
  mudanca de contrato de autorizacao. Validado com `pnpm --dir
  octaclin-backend typecheck`, `processador-notificacoes.spec.ts` (5/5),
  `pnpm --dir octaclin-web typecheck`, Playwright,
  `node --test scripts/validar-redacao-auditoria.spec.mjs` (24/24),
  `node --test scripts/validar-guardas-controladores.spec.mjs` (11/11),
  `git diff --check` e `pnpm security:secrets`.
  **264.2 investigado em 2026-09-17 e implementado no mesmo dia, apos
  decisao de produto aprovada.** A investigacao original (nao implementada
  no primeiro ciclo) encontrou um achado que mudava a complexidade real do
  item frente ao que a auditoria supunha: o SQL bruto de
  `listarLinhaDoTempoPaginada` nunca preenche `descricao` para nenhum dos
  14 tipos de evento, mas o resumo (`obterProntuario`) preenche `descricao`
  para tres deles em JS -- `mensagem`, `resposta_formulario` e
  `checkin_rapido`, este ultimo exigindo decifragem de
  `LogDiarioRapidoOrm.valorCriptografado` que so pode ocorrer na aplicacao,
  nunca dentro do SQL. Uma troca ingenua de fonte regrediria essa
  pre-visualizacao (exibida hoje na aba "Mensagens" do prontuario).
  Decisao de produto aprovada: unificar a fonte dos eventos do prontuario,
  mantendo projecoes diferentes por superficie. **Arquitetura implementada:
  a timeline possui uma fonte canonica de eventos, mas as superficies
  aplicam projecoes distintas. Historico permanece como indice
  longitudinal enxuto; Resumo e Mensagens podem enriquecer eventos quando
  necessario. Conteudo sensivel nao e automaticamente promovido para a
  timeline historica.** A SQL bruta de 14 fontes (inalterada) foi extraida
  para o metodo privado `selecionarEventosProntuarioCanonicos`, agora
  compartilhado por `listarLinhaDoTempoPaginada` (Historico, comportamento
  e paginacao identicos a antes) e por `obterProntuario` (Resumo), que
  enriquece os eventos retornados via `projetarEventosParaResumo` usando
  as entidades que ja buscava (sem consulta nova ao banco): `consulta`,
  `formulario`, `resposta_formulario`, `checkin_rapido` (decifragem so na
  aplicacao) e `mensagem` ganham o mesmo detalhe de antes;
  `evolucao_clinica` e `tarefa_acompanhamento` continuam sem `descricao`
  nas duas superficies, por decisao de privacidade ja tomada antes desta
  fase. Os sete mapeadores duplicados antigos foram removidos -- nao
  existe mais uma segunda enumeracao manual de tipos. Escopo por
  tenant/profissional e as tres flags de permissao permanecem identicos
  (mesma chamada, mesmo `usuario`, revisado com o agente
  `tenant-security-reviewer`, que sugeriu dois testes negativos adicionais
  de paciente-em-outro-tenant, incluidos nesta entrega). TDD: 11 testes
  novos em `servico-pacientes.spec.ts` (9 com RED confirmado antes da
  implementacao, mais 2 de cross-tenant) e os 5 blocos de teste
  pre-existentes de `obterProntuario` foram adaptados para tambem simular
  `gerenciador.query(...)`. Validado com `pnpm --dir octaclin-backend
  typecheck` (limpo), suite completa do backend (186 suites, 1746 testes),
  `benchmark-prontuario.spec.ts` (2/2,
  confirma zero consultas novas alem da unica consulta canonica),
  `pnpm --dir octaclin-web typecheck` (limpo), `pnpm --dir octaclin-web
  test:authz` (inclui `test-prontuario-timeline-bff.mjs`), `git diff
  --check` e `pnpm security:secrets`. Playwright de UI **nao executado
  neste ciclo** -- sem daemon Docker/banco disponivel no ambiente de
  execucao para subir a aplicacao completa; `SKIPPED` por limitacao de
  ambiente, registrado como proximo passo, nao como aceite. Detalhe
  completo em `CHECKLIST_FASES_FUTURAS_PRODUCAO.md`, entrada da Fase 264.
  A Fase 264 fecha com os sete incrementos da Onda 1 entregues pelo PR `#253`,
  merge `1f69cc9`. A revisao pos-merge corrigiu neste follow-up dois falsos
  aceites: o alerta `conduta_vencida` agora pode ser ocultado por 24h somente
  enquanto a conduta publicada continuar vencida e no escopo; e a comparacao
  antropometrica limpa o delta anterior quando qualquer seletor muda. Os dois
  comportamentos receberam regressao automatizada. Nenhuma migration ou
  mudanca de autorizacao. A recomendacao de retomar primeiro o PR 55 foi
  cumprida com o pacote interno do PR `#255`; a execucao externa foi adiada pelo
  proprietario, preservando o gate pendente.
- Fase 265 - Fundacao da inteligencia: prioridade de acompanhamento calculada
  com override auditado, **concluida**.
  Corresponde ao PB-01 da Onda 2 em
  `docs/product/OCTACLIN_PRODUCT_FEATURE_AUDIT.md`. A proposta separa prioridade
  operacional de risco clinico, usa apenas sinais estruturados de engajamento,
  mantem IA e efeitos automaticos fora do calculo e exige override humano
  auditado e temporario. Por envolver dado clinico, migration e job, o risco
  minimo e R4: persistencia futura exige TDD de isolamento, rollback e migration
  fora de banda com role owner. A semantica e a formula foram aceitas depois do
  PR `#256`. O Incremento 265.1 (calculador de dominio puro, versionado e
  fail-closed, 7/7 testes focados) foi integrado em 2026-09-17 pelo PR GitHub
  `#257`, merge `38f5a30`. O Incremento 265.2 (persistencia e RLS) foi
  integrado em 2026-09-18 pelo PR GitHub `#258`, merge `bf1976a`: migration
  aditiva `1720000001046-AdicionarPrioridadeAcompanhamento` cria
  `prioridades_acompanhamento_paciente` (estado atual, override "tudo ou
  nada" com expiracao obrigatoria por check constraint) e
  `prioridades_acompanhamento_historico` (append-only, protegida por trigger
  que rejeita update/delete/truncate mesmo para o dono da tabela, mesmo
  mecanismo de `user_action_logs`), ambas com RLS/FORCE RLS e policy de
  isolamento por tenant -- as duas entram automaticamente no gate exaustivo
  de RLS (`rls-isolamento-tenant.integracao.spec.ts`, inventario via catalogo
  do Postgres). O job "Backend NestJS" da PR `#258` rodou a migration contra
  um Postgres real de CI e confirmou RLS/FORCE RLS com `pnpm
  test:rls:testcontainers`, os 20 checks passaram e o merge humano seguiu.
  A aplicacao em producao foi executada fora de banda com role owner, depois de
  backup e preflight, e verificada conforme o `RUNBOOK_PRODUCAO.md`.
  O Incremento 265.3 (recalculo idempotente) foi integrado em 2026-09-18
  pelo PR GitHub `#259`, merge `8de87f9`:
  `ServicoRecalculoPrioridadeAcompanhamento` le faltas/consultas/registro de
  habitos de cada paciente ativo do tenant, chama o calculador de 265.1 e
  persiste nas tabelas de 265.2; `ProcessadorRecalculoPrioridadeAcompanhamento`
  agenda isso uma vez por dia, so no processo worker, reaproveitando o
  claim/lock por advisory lock ja existente
  (`executarPorTenantAtivo`/`rodada-por-tenant.ts`), sem mecanismo novo.
  Idempotente por paciente, versao da formula e janela (dia UTC): so grava
  um evento novo no historico se o ultimo para essa combinacao nao for de
  hoje; falha por paciente e isolada e preserva o ultimo valor valido, sem
  interromper os demais. **Gap real documentado, nao adivinhado**: o sinal
  `formulario_vencido` da formula exige um campo "obrigatorio" que nao
  existe em nenhuma entidade de questionarios hoje -- o job wireia os
  outros tres sinais e omite esse de proposito, ate existir decisao de
  produto explicita (mesmo cuidado ja registrado para
  `override_codigo_motivo` na migration 265.2).
  O Incremento 265.4 (leitura e override auditado, **so backend**) foi
  implementado em 2026-09-18 em branch dedicada
  (`feat/fase265-leitura-override`): `GET /pacientes/:id/prioridade-acompanhamento`
  le o que 265.3 ja calculou (nunca recalcula) e devolve o valor efetivo
  (override quando ha um em vigor, senao o calculado); `POST`/`DELETE
  .../override` (`pacientes.gerenciar`) criam, alteram (`override_alterado`
  vs `override_criado`, conforme ja havia override ativo) e removem o
  override, com expiracao obrigatoria ate 90 dias e justificativa cifrada.
  A leitura tambem expira o override sozinha quando vencido (evento
  `override_expirado` no historico), sem precisar de job dedicado.
  **Achado do gate de auditoria antes do merge**: a primeira versao gravava
  `codigoMotivo` (texto livre sem enum fechado) na trilha generica
  (`user_action_logs`) e `validar-redacao-auditoria.mjs` reprovou --
  corrigido removendo esse campo da trilha generica (fica so no historico
  de dominio, que tem RLS proprio). **Pendencia explicita**: a troca do
  rotulo "Risco" na UI nao foi feita nesta branch -- o texto hoje mostra o
  campo legado `score_risco`, e uma troca literal do rotulo sem buscar o
  DTO novo deixaria a tela mais enganosa, nao menos; fica como trabalho de
  frontend a parte. TDD: 9/9 e 1/1 testes do 265.3, 10/10 e 4/4 do 265.4.
  Sem migration nova em nenhum dos dois incrementos. Validado com
  typecheck, build, suite completa do backend (190 suites, 1.821 testes),
  `pnpm test:redacao-auditoria`, `node --test
  scripts/validar-guardas-controladores.spec.mjs`, `git diff --check` e
  `pnpm security:secrets`. Plano e evidencia completa:
  `docs/history/phases/PLANO_FASE_265.md`, secoes 8-10.
  A pendencia de UI do 265.4 foi integrada pelo PR GitHub `#261`: o prontuario
  do paciente busca
  `GET /pacientes/:id/prioridade-acompanhamento` (novo BFF em
  `app/api/pacientes/[id]/prioridade-acompanhamento/route.ts`, mesmo padrao
  de `requisitarBackendAutenticado`) e troca o rotulo "Risco {score} pontos"
  por "Prioridade de acompanhamento: {faixa}", incluindo o sufixo "(ajustada
  manualmente)" quando o valor efetivo vem de um override ativo. A busca
  roda como recurso independente (`carregarPrioridadeAcompanhamento`, com o
  proprio estado e sem bloquear o carregamento do prontuario), seguindo o
  padrao ja usado para materiais/anexos/evolucoes nesta tela -- uma falha ou
  ausencia de mock nessa chamada mostra "-" no lugar da faixa, em vez de
  derrubar a tela inteira; o render tambem tolera uma resposta sem
  `valorEfetivo` sem lancar excecao. Nao ha UI de criacao de override nesta
  branch (fora do escopo minimo do plano). TDD: novo par
  `test-prioridade-acompanhamento-bff.mjs`/`prioridade-acompanhamento-bff.spec.ts`
  (sessao ausente recusada antes do backend; paciente codificado
  corretamente na URL) somado ao `test:authz`; suite Playwright existente
  ajustada (`console-regression.spec.mjs` e
  `fase-249-densidade-responsividade.spec.mjs`) para mockar o endpoint novo
  e validado com `pnpm typecheck`, `pnpm lint`, `pnpm test:authz` completo e
  as suites Playwright afetadas (268 testes de acessibilidade, 54 do
  prontuario em `console-regression.spec.mjs`, mais
  `jornadas-criticas.spec.mjs`, `fase-248`, `fase-249`, `fase-252`,
  `reflow-visual.spec.mjs`, `fase-254-pacientes.spec.mjs` e
  `aviso-acesso-negado.spec.mjs`).
- Fase 266 - Execucao real das automacoes (PB-02), **concluida em
  2026-09-19**. O proprietario aprovou a ordem 266.1 fundacao confiavel, 266.2
  notificacao ao profissional, 266.3 criacao de tarefa e 266.4 envio de
  template. A 266.1 foi integrada pelo PR `#269`; a 266.2 foi integrada pelo
  PR `#270`, e a migration aditiva `1048` foi aplicada e verificada em staging
  e producao. A 266.3 foi integrada pelo PR `#271` (merge `70e343d`). A 266.4
  foi integrada pelo PR `#272` (merge `716e38e`, branch
  `feat/fase266-4-enviar-template`, sem nova migration, 20/20 checks verdes e
  merge humano). Com o PB-02 concluido, a sequencia da Onda 2 do audit segue
  obrigatoriamente para o PB-03 (ligar `checkin.atrasado`,
  `questionario.respondido` e `paciente.risco_alto`) e depois o PB-05 (alerta
  de adesao baixa). O PR 55 permanece adiado e o PR 56 continua condicionado a
  uma decisao explicita de distribuir o Mobile.
- Fase 267 - Gatilhos reais das automacoes (PB-03), **concluida em
  2026-09-20**. O Incremento 267.1 fecha o contrato de `gatilho` numa uniao
  discriminada (preserva o especializado de `paciente.inativo`), cria a
  fundacao duravel de disparo reutilizavel pelos proximos incrementos
  (execucao e outbox na mesma transacao do evento de origem, identidade
  deterministica por `(regra, origem)`, publicacao exclusiva pelo outbox) e
  conecta `questionario.respondido` ao termino idempotente de
  `finalizarFormularioPaciente`. O Incremento 267.2 liga `paciente.risco_alto`
  ao recalculo diario de prioridade da Fase 265, reutilizando a mesma
  fundacao sem altera-la: dispara na entrada em faixa alta (baixa/media ->
  alta, ou primeiro calculo ja em alta), nunca em `alta -> alta` nem por
  override manual, e o contexto duravel carrega somente o tipo do evento. O
  Incremento 267.3 liga `checkin.atrasado` numa rodada periodica propria
  (`@Cron` diario), com contrato fechado de tres parametros (defaults
  7/7/100) e simulacao nominal com motivos fechados de exclusao; a fundacao
  ganhou `dispararParaRegra` (nucleo por-regra, sem alterar o comportamento
  usado pela 267.1/267.2) porque a elegibilidade deste gatilho depende de
  parametro proprio de cada regra. Uma correcao pos-267.3 removeu uma
  condicao generica morta que a Web ainda anexava aos gatilhos
  `questionario.respondido`/`paciente.risco_alto`. Integrado no `main` pelo
  PR `#273` (merge `9e78f31`, branch `claude/fase-266-proximas-etapas-ofxeek`,
  todos os checks de CI verdes, merge humano confirmado via GitHub). Com
  isso o PB-03 esta concluido; proximo item obrigatorio da Onda 2: PB-05
  (alerta de check-in com adesao baixa).
- Fase 268 - Alerta de check-in com adesao baixa (PB-05, ultimo item da
  Onda 2), **concluida em 2026-09-20**. Contrato fechado
  `{ tipo: 'checkin.adesao_baixa', limiarAdesao: inteiro de 1 a 100 }`,
  default 50 (mesmo corte do fator `adesao_declarada_baixa` da formula de
  prioridade de acompanhamento da Fase 265). Dispara por check-in individual
  em `registrarCheckinRapido` quando a adesao declarada fica estritamente
  abaixo do limiar de uma regra ativa do profissional responsavel,
  reutilizando `dispararParaRegra` (nucleo por-regra da 267.3) pelo mesmo
  motivo de `checkin.atrasado`. Chave de idempotencia pelo proprio registro
  de check-in; contexto duravel carrega somente o tipo do evento. Web ganhou
  a opcao "Check-in com adesao baixa" com o campo "Limiar de adesao (%)",
  reusando o simulador generico de regras. Integrado no `main` pelo PR
  `#275` (merge `306d2ed`, branch `feat/fase268-alerta-checkin-adesao-baixa`,
  todos os 8 checks de CI verdes, merge humano confirmado via GitHub). Com
  isso a Onda 2 (PB-01 -> PB-02 -> PB-03 -> PB-05) esta completa.
- Fase 269 - Duplicar plano alimentar de outro paciente (PB-13, primeiro
  item da Onda 3). "Salvar como modelo" ja existia e nao foi tocado; a fase
  entrega duplicar a partir do plano de outro paciente, com a origem
  escolhida por busca de nome entre os proprios pacientes. Sem backend novo:
  reusa `GET /pacientes?busca=`, `GET /pacientes/:id/planos-alimentares` e
  `GET /pacientes/:id/planos-alimentares/:planoId`, todas ja autorizadas por
  paciente. Copia so a estrutura de refeicoes; o calculo energetico, a
  avaliacao antropometrica, o objetivo clinico e as confirmacoes continuam
  do paciente de destino. Integrado pelo PR `#277` (merge `4e36bda`).
- Fase 261 (escopo de trabalho: gaps de seguranca e privacidade
  identificados no audit da fase) **concluida tecnicamente em 2026-09-15,
  com excecoes operacionais abertas; incrementos 1 a 4 integrados**.
  PR GitHub `#232`, merge `85f5c4a` em `main`, base `1ef9ce7`, 2026-09-11.
  CI verde (20/20 checks) e `mergeable_state: clean` confirmados antes do
  merge humano. Naquele merge a fase ainda permanecia aberta: o escopo
  aprovado no checklist (`CHECKLIST_FASES_FUTURAS_PRODUCAO.md`) era bem mais
  amplo que o primeiro incremento -- revalidacao completa de autenticacao, autorizacao por
  papel, RLS forcada, isolamento entre tenants, OAuth, webhooks, rate
  limit, auditoria e LGPD; SBOM, revisao de workflows, gates de secrets,
  SAST e auditoria de producao; e a execucao real da migration desenhada
  abaixo -- nada disso foi coberto nesta rodada. Escopo deste incremento
  decidido pelo dono do produto via duas perguntas explicitas: (1)
  integrar ClamAV real, nao so documentar o risco aceito; (2) desenhar sem
  executar a migration de criptografia dos alvos identificados. Entregas:
  - **Concluido:** `ServicoAntimalware` agora seleciona `MecanismoClamAv`
    (cliente nativo do protocolo INSTREAM/PING do clamd, `net.Socket` puro,
    sem dependencia nova) quando `CLAMAV_HOST` esta definido; sem a
    variavel, mantem a referencia EICAR como fallback (dev local/CI). Novo
    check `checks.antimalware` em `/health/detalhado` (`degradado` sem
    ClamAV configurado, `falha` quando configurado mas o daemon nao
    responde -- contrato fail-closed existente se estende a essa falha).
    `docker-compose.yml`/`.prod.yml`, `VARIAVEIS_AMBIENTE.md`,
    `RUNBOOK_PRODUCAO.md` e `RUNBOOK_SUPORTE.md` atualizados. Producao
    ainda precisa do daemon provisionado separadamente (fora do escopo
    desta sessao) -- ver "Ambientes" em `RUNBOOK_PRODUCAO.md`.
  - **Concluido:** SLA de revisao por severidade para
    `docs/governance/inventario-security-quality.json` (causas raiz do
    inventario de seguranca). Ate esta fase `revisarEm` era uma data futura
    qualquer sem teto por severidade. `scripts/validar-inventario-security-quality.mjs`
    agora reprova `revisarEm` alem do teto (critical 14d, high 30d, medium
    90d, low/informational/none 180d) na ausencia de excecao rastreavel em
    `causa.excecao`. O inventario real (3 causas, 215 alertas) passa sem
    ajuste. Documentado em
    `docs/governance/POLITICA_SUPPLY_CHAIN_DEPENDENCIAS.md`, secao 10.
  - **Concluido (desenho, sem execucao):** plano de migration/rollback para
    os cinco alvos PHI identificados no audit
    (`logs_diario_rapido.valor`, `evolucoes_clinicas.titulo`,
    `acompanhamento_tarefas.titulo`, `documentos_emitidos.motivo_cancelamento`
    e o motivo de cancelamento em `agenda_consultas.payload`), em tres
    fases (aditiva -> troca de escrita/leitura -> backfill e remocao da
    coluna antiga), incluindo a solucao para o unico ponto realmente
    complicado (as duas colunas `titulo` que sao selecionadas direto na
    query `UNION ALL` da timeline do prontuario: substituir por literal na
    query e hidratar o titulo real por pos-processamento apos a paginacao).
    Nenhum DDL foi aplicado; nenhuma fase foi executada. Documento completo
    em `docs/governance/DESENHO_CRIPTOGRAFIA_TITULOS_PHI_FASE261.md`,
    aguardando decisao do dono do produto sobre quando/se executar.
  - **Incremento 2 (2026-09-11):** duas auditorias completas cobrindo o
    restante do escopo da fase (agentes de exploracao dedicados, com
    citacao exata de arquivo/linha), mais dois fechamentos concretos:
    - Autenticacao, RLS forcada, isolamento entre tenants, webhooks e rate
      limit: **auditados e confirmados solidos**, com teste negativo
      existente para cada propriedade (reuso de refresh token revoga
      familia inteira; as 41 tabelas com tenant tem RLS forcada; escopo por
      profissional usa sentinela vazio em vez de "sem filtro" quando o
      profissional nao tem vinculo; HMAC do webhook WhatsApp e canal do
      Google Calendar rejeitam adulteracao; protecao Redis-backed cobre
      login/recuperacao/MFA/booking publico).
    - Autorizacao por papel: correta hoje, mas sem `APP_GUARD` global a
      protecao de cada controlador e opt-in por decorator; nada no CI
      provava que um controlador novo nasceria protegido. Fechado por um
      gate novo, `scripts/validar-guardas-controladores.mjs` (varre todo
      `@Controller` do backend, exige `@UseGuards` ou uma entrada
      justificada em `CONTROLADORES_PUBLICOS`), rodando no job de
      governanca do CI.
    - OAuth Google: PKCE/state/binding de navegador ja eram solidos, mas
      `ServicoConexaoGoogleCalendar.desconectar()` nunca revogava o token
      no Google -- so apagava o vinculo local, deixando o refresh token
      valido indefinidamente do lado do Google. Corrigido: `desconectar()`
      agora chama `https://oauth2.googleapis.com/revoke`, tolerante a
      falha (mesmo padrao do encerramento do canal de watch): o Google
      estar fora do ar nao pode bloquear a desconexao local pedida pelo
      usuario.
    - Auditoria: cobertura ampla (~102 call sites de `ServicoAuditoria.registrar`)
      mas so por convencao, sem gate; o piloto de retry via outbox da Fase
      260 cobre 5 desses 102, decisao ja documentada naquela fase.
    - **LGPD e o achado mais serio das duas auditorias**: consentimento e
      exportacao de dados sao reais e testados
      (`ServicoPortalPaciente`, hash de integridade), mas a solicitacao de
      exclusao/anonimizacao em `ServicoOperacoes.atualizarSolicitacaoLgpd`
      so registra mudanca de status, e a politica de retencao so
      **conta** registros vencidos para um painel -- nenhuma das duas rotas
      exclui ou anonimiza dado nenhum. Isso e uma decisao de produto antes
      de ser uma tarefa de engenharia (o que "excluir" significa por tipo
      de dado, prazo de retencao legal por categoria) e fica registrado
      aqui como o proximo item que precisa de decisao do dono do produto,
      nao de mais auditoria.
    - SBOM, revisao de workflows (SHA-pinning), gates de secrets e o
      criterio "dono/prazo/justificativa" de todo alerta critico/alto:
      **auditados e confirmados solidos e ja bloqueantes no CI hoje**.
    - **Dois gaps reais nesta frente, por decisao documentada e nao por
      descuido**: SAST (CodeQL/Semgrep/Trivy) e deliberadamente
      nao-bloqueante (`POLITICA_SUPPLY_CHAIN_DEPENDENCIAS.md` ja
      documentava a troca: nao transformar divida historica ja triada em
      bloqueio cego); e "auditoria de producao" hoje e so o monitor de
      saude/uptime (`scripts/monitor-producao.mjs`, cron a cada 30 min),
      sem nenhuma checagem de seguranca contra o ambiente ao vivo (TLS,
      headers, auth probing). Fechar os dois honestamente exige decisao de
      escopo do dono do produto.
    - Validacoes desta rodada: `pnpm --dir octaclin-backend typecheck` e
      suite completa (1676 testes, 3 suites puladas pre-existente),
      `pnpm test:guardas-controladores` (11 testes, incluindo varredura
      real dos 33 controladores) e `pnpm security:secrets`.
  - Limitacao ainda vigente: a recaptura de Dependabot/Code Scanning
    continua bloqueada pela mesma ausencia de `gh` autenticado ja registrada
    na reconciliacao de 2026-09-10 acima. Evidencia adicional obtida nesta
    sessao: o `git push` desta branch tambem reportou 2 alertas Dependabot
    high no `main` atual -- mesma contagem ja conhecida, sem mudanca liquida
    detectavel por esta via.
  - **Incremento 3 (2026-09-11):** o dono do produto tomou as quatro
    decisoes que faltavam (LGPD/retencao, SAST bloqueante, escopo da
    auditoria de producao, execucao da migration de criptografia) e pediu
    para avancar a fase ate onde pudesse fechar de verdade. Entregas:
    - **LGPD** (o achado mais serio do Incremento 2): schema aditivo em
      `pacientes` com o modelo de status exigido (`ACTIVE`/`ARCHIVED`/
      `RETENTION_HELD`/`DELETION_PENDING`/`DELETED`) e os campos de
      rastreio da solicitacao; tabela `tombstones_exclusao_lgpd` nova.
      `ServicoPacientes.solicitarEliminacaoDadosLgpd` decide de verdade:
      com registro assistencial dentro dos 20 anos fica `RETENTION_HELD`
      (nada e apagado); sem registro (ou fora do prazo) elimina de
      verdade agora. `desativarContaAcesso` e a segunda acao, distinta e
      independente. Duas rotas novas, nunca um "excluir paciente"
      generico. Pendente e documentado: categorizacao clinico/
      administrativo em mensagens/arquivos, consumo real do tombstone no
      restore de backup, "acesso restrito" alem do que ja existe, e as
      tres acoes na interface web. Detalhe completo em
      `CHECKLIST_FASES_FUTURAS_PRODUCAO.md`.
    - **SAST**: Semgrep vira ratchet bloqueante (`--baseline-commit` do PR +
      `--severity ERROR --error`, so em `pull_request`); CodeQL/Trivy
      ficam em shadow, documentados, com plano de expansao concreto —
      nenhum dos dois tem diff base-vs-head nativo, e nao daria para
      provar o comportamento fim a fim nesta sessao. Politica completa em
      `docs/governance/POLITICA_SUPPLY_CHAIN_DEPENDENCIAS.md`.
    - **Auditoria de producao**: script novo
      `scripts/verificar-seguranca-producao.mjs`, deliberadamente separado
      do monitor de saude, so passivo/nao-destrutivo (TLS, redirecionamento
      HTTPS, HSTS, CSP, headers, cookies, CORS). Cron proprio com toggle
      independente.
    - **Migration de criptografia**: Fase A + Fase B completas e testadas
      para os cinco alvos (`documentos_emitidos.motivo_cancelamento`,
      `agenda_consultas` motivo de cancelamento, `logs_diario_rapido.valor`,
      `evolucoes_clinicas.titulo`, `acompanhamento_tarefas.titulo`),
      incluindo a correcao da query `UNION ALL` da timeline. Fase C
      (backfill/drop) e qualquer execucao real em banco continuam
      impossiveis a partir desta sessao (sem `DATABASE_URL`, sem Docker) —
      aguardam sessao com credenciais reais de Neon/Render para cumprir o
      preflight exigido (backup, restore real, staging, lote, telemetria,
      integridade, rollback).
    - Validacoes desta rodada: `pnpm --dir octaclin-backend typecheck` e
      suite completa (1708 testes, 3 suites puladas pre-existente),
      `pnpm test:guardas-controladores`, `pnpm test:redacao-auditoria`,
      `pnpm test:actions-imutaveis`, `pnpm test:confiabilidade`,
      `pnpm test:verificar-seguranca-producao` e `pnpm security:secrets`.
    - Nenhum dos gaps pendentes listados acima e um risco novo de
      confidencialidade, integridade, isolamento de tenant,
      autenticacao/autorizacao ou disponibilidade de producao — sao
      extensao de um desenho ja correto na base, nao correcao de falha.
  - **PR GitHub `#235` mergeado em `main` (`c14c51f`) em 2026-09-12**, base
    `1fe2119`. O merge fechou o Incremento 3 (LGPD/SAST/auditoria de
    producao/migration de criptografia) e o Incremento 4 (categorizacao
    clinico/administrativo, interface web das tres acoes distintas e o
    procedimento de reconciliacao de tombstones no `RUNBOOK_BACKUP_RESTORE.md`).
    A primeira execucao real do CI deste PR expos
    dois defeitos reais, os dois corrigidos e confirmados por evidencia de
    CI antes do merge (commit `0244c8a`):
    - `--baseline-ref` nao e opcao valida de `semgrep scan` (so existe em
      `semgrep ci`); a opcao certa e `--baseline-commit`, confirmada no
      codigo fonte oficial do Semgrep (`cli/src/semgrep/commands/scan.py`,
      tag `v1.176.0`, a mesma versao da imagem `semgrep/semgrep` usada no
      workflow). O passo bloqueante executou e passou em CI real num PR sem
      achado ERROR novo. Uma prova negativa de que ele reprova um achado
      ERROR introduzido ainda requer teste dedicado.
    - A tabela nova `tombstones_exclusao_lgpd` (Incremento 3) tinha
      `tenant_id` mas nunca recebeu `ENABLE`/`FORCE ROW LEVEL SECURITY` nem
      policy — a prova real de isolamento por tenant contra Postgres
      (`rls-isolamento-tenant.integracao.spec.ts`, so roda em CI, nunca
      neste sandbox local) pegou a lacuna na primeira execucao. Corrigido na
      propria migration `1720000001043` seguindo o padrao ja usado em
      `sessoes_usuario` (`1720000001036`): enable + force + policy `ALL`
      com `using`/`with check` por `app.tenant_id`. Evidencia concreta de
      que o gate de isolamento multi-tenant deste projeto funciona: pegou
      uma lacuna real antes do merge, nao so em teoria.
    CI final antes do merge: 19 checks `SUCCESS` e 1 `SKIPPED`
    (`Provenance do SBOM`, nao aplicavel a PR), `mergeable_state: clean`,
    zero review pendente.
- Fase 260 - Desempenho, resiliencia e diagnostico operacional, **concluida
  em 2026-09-11**. Auditoria inicial confirmou lazy-load
  parcial ja existente (materiais/anexos/profissionais) e endpoints
  dedicados de evolucoes/tarefas ja prontos mas nao usados pelo frontend;
  identificou tambem uma lacuna real de autorizacao (nao so performance):
  mensagens entravam decifradas na linha do tempo do prontuario
  independentemente da permissao `comunicacoes.mensagens.ler`, ao contrario
  do resto do sistema. Incremento 1 entregue: evolucoes e tarefas saíram da
  `linhaDoTempo` decifradas (agora sob demanda, ao abrir a aba, via os
  endpoints dedicados que ja existiam) e mensagens passaram a respeitar a
  permissao correta nos dois endpoints do prontuario (eager e paginado).
  Decisao de escopo para a sub-meta de auditoria transacional: piloto nos
  pontos de leitura de PHI, nao extensao completa dos ~101 pontos de
  chamada de `ServicoAuditoria.registrar()` nesta fase. Incremento 2
  entregue: `requestId` (ja propagado ate a trilha de auditoria) passou a
  ser exibido ao usuario como "Codigo para suporte" nas falhas do
  prontuario e da agenda, fechando uma lacuna que o proprio
  `RUNBOOK_SUPORTE.md` ja pressupunha. Fato novo verificado nesta rodada:
  a auditoria inicial apontara os runbooks de e-mail/WhatsApp/Calendar
  como rasos frente ao incidente de auditoria, mas a comparacao era entre
  documentos de risco diferente — `RUNBOOK_SUPORTE.md` ja cobre os tres
  canais com profundidade equivalente entre si (sintomas, checklist,
  evidencia, escalonamento, severidade); corrigido apenas um detalhe real
  (e-mail nao listava `requestId` como evidencia, os outros dois ja
  listavam). Incremento 3 entregue: piloto do outbox transacional de
  auditoria restrito aos pontos de leitura de PHI (prontuario, documentos
  clinicos, evolucoes) — falha na escrita direta agora enfileira o evento
  num outbox duravel (`outbox_eventos`, reaproveitado de comunicacoes) em
  vez de so contar a falha e descartar; um cron por minuto
  (`ProcessadorOutboxAuditoria`) drena com ate 5 retentativas e so conta
  como perda definitiva, alimentando o alerta ja existente em
  `/operacoes`, ao esgota-las. Os ~97 call sites restantes de
  `ServicoAuditoria.registrar` nao mudam de comportamento. Incremento 4
  entregue: gate de CI para orcamento de requests (ate 4 endpoints
  distintos na aba Resumo do prontuario, ja rodando via `pnpm
  smoke:visual`) e fim da cascata sequencial de paginacao de profissionais
  (ate 19 idas e vindas sequenciais viraram uma rodada paralela). Revisao
  de cache/invalidacao e divisao de componentes clinicos grandes
  (`portal-paciente.tsx`, `painel-agenda.tsx` e outros >1300 linhas) ficam
  fora da fase por decisao de escopo — decisao de arquitetura sem defeito
  concreto associado, candidata a fase futura dedicada, e nao lacuna
  escondida. Nenhuma migration em nenhum incremento. A proxima fase
  oficial e a Fase 261 (Regressao de seguranca e privacidade do SaaS
  publico). Detalhes e evidencias completas em
  `docs/history/phases/fase-260-desempenho-resiliencia-diagnostico.md`.
  PR GitHub `#231`, **mergeado em `main` (`1ef9ce7`) em 2026-09-11**, base
  `0256d52`. Durante a revisao a PR passou por duas correcoes de CI nesta
  sessao, ambas pelo mesmo mecanismo — mojibake em header HTTP quando um
  identificador sintetico (`x-request-id`) recebe acentuacao: primeiro por
  commits de terceiros que "corrigiram ortografia" no id (commit `660c78b`,
  revertendo so as duas ocorrencias do id em header/assercao), depois pelo
  proprio `pnpm test:linguagem` reincidindo no mesmo id por ele conter uma
  raiz de palavra portuguesa reconhecida pelo dicionario do linter (commit
  `7fca431`, resolvido renomeando o id para um token sem raiz de palavra —
  `req-teste-8f2c4e-0001` — em vez de tocar a logica do linter). CI verde
  (20/20 checks) e `mergeable_state: clean` confirmados antes do merge
  humano.
- SQ-0 foi integrado pelo PR `#210`, merge `316165d`, sem corrigir alertas. A
  fotografia historica foi capturada em 2026-09-07 sobre
  `56afc7c2f3dbe3fc2d60120782b70c2062d66bde`: 238 alertas de Code Scanning
  (235 Trivy e 3 Semgrep), 2 Dependabot e 0 Secret Scanning. Os 240 alertas
  daquele momento permanecem auditaveis no PR `#210` e no historico Git. SQ-0
  corrigiu **zero alertas**; apenas tornou o backlog explicito e bloqueavel. O
  snapshot do PR 37 tambem permanece historico.
- SQ-1B foi integrada pelos PRs `#211` (web) e `#212` (backend), culminando no
  merge `38ab752`. O harness do CI provou que ambos preservam Node, artefatos e
  o modo de health declarado sem `npm`, `npx`, `pnpm`, `corepack` ou seus
  diretorios globais. A recaptura sanitizada de 2026-09-08 sobre esse merge
  registrou 219 Code Scanning (216 Trivy e 3 Semgrep), 2 Dependabot e 0 Secret
  Scanning, total 221: 20 web, 20 backend e 176 IA, alem dos 3 Semgrep. Os 38
  resultados do npm global foram removidos das duas imagens Node.
- SQ-1C foi integrada pelo PR `#213`, merge `ee9cfed`. O CycloneDX do head
  confirmou que `msgpack`, `setuptools` e o pip global nao existem na imagem IA
  final, enquanto FastAPI, Uvicorn, Pydantic e as dependencias travadas da
  aplicacao permanecem. A recaptura sanitizada pos-merge registrou 216 Code
  Scanning (213 Trivy e 3 Semgrep), 2 Dependabot e 0 Secret Scanning, total 218:
  20 web, 20 backend e 173 IA, alem dos 3 Semgrep. CI, health real, SBOM,
  CodeQL, Semgrep, Trivy e Dependency Review passaram sobre o merge.
- SQ-3 foi integrada pelo PR `#214`, merge `98b6e5f`. Os alertas Semgrep `#76`,
  `#82` e `#83` sairam do conjunto aberto sem supressao: as construcoes foram
  removidas e uma regressao negativa impede que `recipientId` herdado do
  prototipo associe mensagem WhatsApp a paciente. Semgrep, CodeQL, Trivy e CI
  passaram sobre a `main` resultante.
- SQ-4 foi integrada pelo PR `#215`, merge `dc8334f`. A recaptura sanitizada
  registrou 213 Code Scanning, todos Trivy, 2 Dependabot e 0 Secret Scanning:
  total 215. O inventario ativo cobre cada referencia uma vez em tres causas
  raiz, todas `aguardando_upstream`, com owner, revisao, controles e condicao
  de saida. O gate recusa investigacao pendente, critical/high ainda corrigivel
  e patch fora do artefato suportado sem `bloqueioUpstream` explicito.
- O PR 53 foi integrado pelo PR GitHub `#216`, merge `6fe17ae`. O restore real
  isolado mediu 124 segundos e o CI/CodeQL pos-merge passou. Object Lock
  COMPLIANCE permanece aberto como decisao de infraestrutura nao comprovada.
  A PR 54 esta ativa em `security/pr54-dast-fuzzing-ready`, com automacao local em
  elaboracao e execucao no staging descartavel ainda pendente de autorizacao.
- SQ-1A permanece aguardando uma nova imagem oficial Node 22 Alpine. O Docker
  Hub ainda resolve `node:22-alpine` para o digest
  `sha256:c610fcdfb1d5b4740dd70c284ed3cb16bb857e0f7166196e36a5501df7a3aa32`,
  publicado antes do OpenSSL Alpine corrigido; nenhum workaround de instalacao
  mutavel foi adotado e os 20 resultados atuais de `libssl3`/`libcrypto3` por
  imagem continuam abertos.
- O gate local `pnpm test:inventario-security-quality` valida o
  inventario e sua captura, e o job `Governanca de repositorio` foi configurado
  para executa-lo sem rede, `gh`, token ou permissao adicional. A captura
  continua deliberada e externa por
  `pnpm security:capturar-inventario`. O CI oficial permanece em Node 22.
- Durante o preflight da SQ-1C, um comando Git recusado por `safe.directory`
  retornou exit code nao zero, mas o PowerShell imprimiu `OK`. O preflight agora
  encapsula comandos nativos, falha fechado e tem regressao sintetica com Git
  retornando `42`; a validacao local usa apenas configuracao Git por processo.
- A mesma revisao identificou que o job `AI FastAPI` instalava e auditava o lock,
  mas nao executava a suite declarada na matriz. A SQ-1C conectou o `unittest` ao
  job depois da instalacao por hash e adicionou contrato estatico contra regressao.
- Incidente do monitor: a execucao agendada 577, run `34045002742`, falhou por
  tres timeouts no primeiro readiness e abriu automaticamente a issue `#206`.
  Uma verificacao read-only posterior retornou readiness 200 em 0,84 s,
  detalhado 200 em 0,31 s e web 200 em 43,33 s. A causa externa exata nao foi
  provada, porque o log nao identifica o check e a tentativa de cada timeout.
  O GitHub registrou comentario de recuperacao em `2026-09-06T16:55:33Z`, a
  issue `#206` foi fechada e as execucoes posteriores observadas passaram. A
  mais recente e o run `34244302631`, criado em `2026-09-08T15:22:13Z` sobre
  `ee9cfed`. Ainda nao houve nova agenda do monitor sobre o merge `98b6e5f`;
  esse monitor anterior nao e contado como prova pos-merge do SQ-4.
- Governanca de acessibilidade concluida ate o PR 34 e integrada pelo PR GitHub
  `#150`. O PR 35 esta tecnicamente concluido na branch
  `security/governanca-pr35-actions-sha`: todas as actions remotas dos workflows
  foram fixadas por SHA completo, o job de governanca passou a bloquear
  referencias mutaveis e o Dependabot ganhou cooldown sem atrasar security
  updates. Os PRs Dependabot `#116` e `#149` foram fechados porque misturavam
  migracoes maiores incompatíveis com o estado atual. Shell injection em
  deploy e achados de runtime permanecem separados nos PRs 36 a 42.
- Fase 255 concluida e integrada pelo PR `#104`, merge `51a1085`: o prontuario
  foi decomposto em configuracao
  tipada e timeline reutilizavel; Materiais, Anexos e o diretorio de
  profissionais deixaram de bloquear o Resumo; deep links sao allowlisted por
  permissao; rascunhos mutaveis exigem confirmacao antes da troca; e controles
  de escrita acompanham as permissoes backend. A busca pontual do responsavel
  preserva o contexto SuperAdmin sem carregar ate 2.000 profissionais. Foram
  aprovados 44 cenarios Playwright desktop/mobile, 36 testes backend, 66 testes
  de autorizacao/BFF, 10 de acessibilidade, builds e scanner de segredos. Nao
  houve migration. O CI `32592780646` passou integralmente, incluindo smoke
  local em 4m29s. A proxima fase oficial e a Fase 256. Ela permanece bloqueada
  pelo gate PR 54; SQ-4 e PR 53 ja foram integrados.
- Fase 254 concluida e integrada. O Incremento 1 entrou pelo PR `#93`, com a
  migration aditiva `1035` aplicada e health de producao em 48 migrations; o
  Incremento 2 entrou pelo PR `#101`; e o Incremento 3 entrou pelo PR `#102`,
  merge `baf40ef`, sem nova migration. Visoes salvas, duplicidade com decisao
  humana, auditoria por UUID recalculado no backend, BFF protegido, smoke real,
  Playwright e Lighthouse 100 foram aprovados. O CI `32590205628` ficou verde.
  A fase seguinte foi a Fase 255.
- Fase 253 concluida e aceita em producao: a agenda interna ganhou trava
  transacional por tenant/profissional, recuperacao de Google/email/WhatsApp,
  evento Google deterministico e vinculado, sync token sem avanco parcial,
  solicitacao publica idempotente e bloqueio manual em disponibilidade/lista.
  O preflight da funcao publica segura passou no banco de integracao. A
  migration aditiva `1720000001034` foi aplicada e verificada em producao com
  47/47 migrations. PR `#91`, merge `ea6ed12`, CI `32507735771`, deploys e
  monitor `32508654126` passaram; a proxima fase e a 254.
- Fase 252 concluida: menu, paleta de comandos e autorizacao de rotas agora
  derivam do mesmo catalogo por papel e permissao. O console usa os grupos
  Clinica, Relacionamento e Administracao; menu mobile, matriz de papeis,
  auditoria de cliques e validacao de seguranca foram aprovados por testes
  estaticos, Playwright, Chrome DevTools, Lighthouse 100 e Penpot. A proxima
  fase e a 253.
- Fase 251 concluida: a voz do produto, o glossario e os padroes de mensagem
  foram consolidados em `GUIA_VOZ_MICROCOPY.md`. Um gate AST impede regressao
  de termos visiveis sem tocar IDs ou contratos internos; login, Hoje, agenda,
  pacientes, prontuario, portais, formularios, comunicacoes e operacoes foram
  revisados. Typecheck, build, testes de linguagem, acessibilidade e regressao
  passaram; Browser e Lighthouse confirmaram acessibilidade 100, foco, nomes
  acessiveis, contraste e ausencia de overflow.
- Fase 243 concluida como modernizacao tecnica: Expo 57.0.15, React Native
  0.86.2 e React 19.2.3, com Doctor, typecheck, gate de seguranca e bundles das
  tres plataformas aprovados. Restam dois avisos altos de `image-size` sem
  patch upstream. O app segue fora da oferta, com `mobile.sync=false` e NO-GO
  para distribuicao ate zerar o audit e fechar autenticacao, dados locais,
  captura real, identidade e builds assinados.
  O PR `#84` foi mergeado em `87b2f6a` com os sete jobs do CI
  `32430036184` verdes. A API do GitHub confirmou a queda de 37 para 2 alertas;
  os cinco PRs Dependabot substituidos foram encerrados.
- Fase 247 concluída: antes do piloto, o OctaClin ganhou `DESIGN.md` e
  `UX-CONTRACT.md`, scrollbar global, controles compartilhados de 44 px e
  linguagem corrigida no shell, erros globais, feedback, cadastro e exames.
  A fase também removeu divergências de hidratação em agenda e prontuário;
  lint sem erros, typecheck, build, contrato visual e 10 cenários Playwright
  de acessibilidade foram aprovados.
- Fase 248 concluida: as superficies clinicas principais agora preservam
  formularios durante falhas, oferecem recuperacao acionavel, distinguem
  indisponibilidade de permissao negada e nao exibem JSON ou erro tecnico. O
  gate Playwright aprovou 4 cenarios em desktop e mobile, e o Lighthouse do
  estado de falha aprovou 29 auditorias com acessibilidade 100.
- Fase 249 concluida: shell, cartoes, agenda, pacientes e prontuario usam
  densidade responsiva, faixas de acoes/abas sem empilhamento e controles
  criticos de 44 px. Playwright desktop/mobile e Lighthouse 100 validaram a
  entrega, registrada tambem no Penpot com dados sinteticos.
- Fase 250 concluida tecnicamente: os dois advisories altos de `image-size`
  foram revalidados e continuam sem patch; o gate estrito, os bundles e 42
  testes Mobile/IA passaram. O PR legado `#6` foi encerrado como superado e nao
  restam PRs abertos. O Mobile continua NO-GO e `mobile.sync=false`.
  O roteiro das Fases 250 a 262 agora trata
  recuperação, navegação, jornadas clínicas, estabilidade, segurança e aceite
  do piloto; detalhes em `ROADMAP_QUALIDADE_SEGURANCA_FASES_248_262.md`.
- O repositorio e publico por decisao operacional para manter GitHub Actions
  sem custo. A Fase 246 ativou Secret Scanning, Push Protection, Dependabot
  Security Updates, reporte privado de vulnerabilidades e ruleset da `main`
  com PR, checks obrigatorios, bloqueio de force-push e exclusao. Nao ha
  segredo real versionado identificado na varredura de conteudo e historico;
  qualquer alerta futuro exige rotacao do segredo afetado.
- Fase 234 em execucao: o Incremento 1 concluiu a fundacao de governanca do
  catalogo multifonte sem carregar dados externos. As migrations `1028`,
  `1029` e `1030` foram aplicadas primeiro no banco isolado
  `octaclin_test_fase150b`, elevando-o a 43/43. A TACO legada foi convertida
  somente apos recomputar os 583 alimentos; todos ficaram vinculados a uma
  importacao concluida e com hash por registro. Triggers bloquearam mutacao de
  fonte/alimento ativo, transferencia saindo de fonte ativa, ativacao sem
  importacao/proveniencia e transicao sem ator/motivo; a role runtime permaneceu
  somente leitura e a recarga TACO foi idempotente e auditada como `ignorada`.
  O mesmo rollout foi concluido em `Octaclin-db-producao` apos dump custom
  validado, levando producao a 43/43; proveniencia, triggers e privilegios da
  role `octaclin_app_producao` foram aprovados. O Incremento 2 separou listagem
  resumida de detalhe sob demanda, manteve o historico leve, aplicou permissoes
  tambem no servico e entregou workspace somente leitura sem controles
  mutaveis. Nao houve migration no Incremento 2. O Incremento 3, concluido em
  2026-08-16 e tambem sem migration, paginou e validou a listagem de planos e a
  busca de alimentos, adicionou filtros por fonte/versao/base sobre as fontes
  ativas, escapou o curinga do LIKE (buscar `100%` casava com o catalogo
  inteiro), abriu rota de versao historica completa sob demanda com escopo
  revalidado e passou a filtrar os query params no BFF por allowlist. O
  Incremento 4, concluido em 2026-08-17 e sem migration, deu ao editor uma
  previa nutricional persistente (aside no desktop, folha inferior no mobile)
  que compara totais e metas pelo mesmo limiar de 30% usado para barrar a
  publicacao, reduziu a densidade da linha de alimento e levou o filtro
  multifonte para a busca. O Incremento 5 entregou os modelos de plano alimentar
  (pessoal e da clinica) e esta **em producao desde 2026-08-18** (PR #53): a
  migration `1031` foi aplicada e verificada em `octaclin_test_fase150b` e em
  `Octaclin-db-producao`, ambos em 44/44, depois de backup com teste de restore
  real. O rollout expos duas falhas de infraestrutura, ambas corrigidas: o
  Dockerfile do backend nao fixava a versao do pnpm (PR #56) e `migrationsRun`
  no boot nao consegue aplicar DDL em producao, porque a role runtime
  `octaclin_app_producao` nao tem `CREATE` no schema `public` — migration com
  DDL precisa ser aplicada fora de banda com `neondb_owner` antes do deploy.
  O Incremento 6 esta **em producao desde 2026-08-18** (PRs #59 e #61) e entrega as trocas liberadas
  ao paciente: o profissional marca quais alternativas o paciente pode escolher
  e quais recomenda, e cada escolha vira evento na tabela append-only
  `plano_alimentar_escolhas_paciente`, sem tocar na versao publicada. A
  migration `1032` tem DDL, entao seguiu a regra nova de rollout: merge,
  `migration:run` com `neondb_owner` contra producao, deploy. Os dois bancos
  estao em **45/45** e o monitor `32204692558` devolveu os tres checks ok. O
  passo da integracao pegou um defeito antes de producao: a `1032` tinha sido
  mergeada sem entrar no array explicito de `migrations` em
  `opcoes-typeorm.ts`, entao `migration:run` nunca a aplicaria — corrigido no
  PR #61, que tambem troca a asercao `arrayContaining` por comparacao de
  conjunto contra os arquivos da pasta. O incremento
  corrigiu uma premissa do desenho: o portal ja devolvia **todas** as
  substituicoes ao paciente, sem filtro, entao a coluna
  `liberada_para_paciente` precisou de backfill `true` para que nenhum plano
  publicado perdesse em silencio trocas ja visiveis; na pratica producao tinha
  zero versoes publicadas e zero substituicoes, entao o backfill foi um no-op e
  nenhuma regressao real foi evitada. O Incremento 7 concluiu a leitura
  profissional da trilha de trocas, paginada e protegida pelo escopo do
  paciente, sem nova migration. O Incremento 8 deixou pronta a biblioteca de
  receitas e refeicoes prontas, que expande itens apenas no rascunho e preserva
  o recalculo do backend. A migration `1033` e aditiva, foi registrada no
  `DataSource`, aplicada primeiro em integracao e depois em producao com
  `neondb_owner`, e teve RLS forcada, policy, indices e constraints
  verificadas. O aceite visual autenticado do Incremento 8 confirmou salvar,
  recarregar, inserir no rascunho, salvar plano e arquivar sem alterar versao
  publicada. Backend e web tambem voltaram a responder `200` depois do deploy
  manual no Render. Adesao e lista de compras seguem pendentes.
- Divida de dependencias revalidada em 2026-08-20 e transformada em fase, em vez
  de ficar como fila de PRs sem dono. A **Fase 243** substituiu os cinco PRs do
  Dependabot do Mobile por uma atualizacao coordenada e removeu todos os avisos
  corrigiveis, inclusive o critico. Os dois avisos locais residuais nao possuem
  patch e impedem distribuir o app. Os nove restantes viraram a **Fase 244**, **concluida
  em 2026-08-19**, e a **Fase 245** (Next 16 com Turbopack), **tambem
  concluida em 2026-08-19**, com o deploy da web no Render ja validado pelo
  monitor de producao. Nenhuma das
  duas e bloqueadora do piloto. A Fase 244 entregou os quatro bumps simples, o
  TypeScript 6 nos dois projetos, o `@types/node` 26 no backend e o
  `cron-parser` 5 com o calculo de recorrencia coberto por teste. O TypeScript
  6 cobrou mais do que a triagem via — `baseUrl`, `types`, `rootDir`, modulo de
  estilo e tres mudancas no harness de testes da web — porque um erro de
  configuracao do `tsc` esconde os erros de arquivo, licao registrada em
  `AGENTS.md`.
- Auditoria de PRs em 2026-08-20: `#22`, `#24`, `#25`, `#29` e `#30` estao
  atrasados e nao devem ser integrados isoladamente; serao substituidos por um
  PR coordenado da Fase 243. O PR manual `#6`, da antiga Fase 150A, esta
  conflitante e foi superado pelas implementacoes e testes atuais de escopo
  Mobile/IA; a recomendacao e encerra-lo, sem merge ou cherry-pick. Nenhum PR
  aberto esta pronto para merge.
- Fase 201 recebeu correcao em 2026-08-19 (PR `#73`, merge `58229eb`): os seis
  processadores `@Cron` agora tomam advisory lock do PostgreSQL por
  tenant/rotulo, impedindo duas instancias de dispararem o mesmo recall ou
  rodada. O rollout segue pendente: enquanto nao existir worker dedicado no
  Render, a producao usa `OCTACLIN_PROCESSO=all` e nao deve ganhar replicas.
- Fase 232 concluida e integrada: operacao de lancamento com janela controlada,
  responsaveis, gates GO/NO-GO, rollback, comunicacao e exercicio sintetico P0.
  A decisao atual permanece NO-GO para cliente real ate identidade publica,
  revisao juridica e selecao do piloto da Fase 233. PR #38, CIs
  `31741178651`/`31741805806` e monitor remoto `31741818055` aprovados.
- Fase 228 concluida e aceita em producao: onboarding SuperAdmin,
  provisionamento idempotente, convite seguro e ciclo de vida auditavel do
  tenant. A migration `1027`, PR #37 e os CIs do rollout foram aprovados.
- Fase 229 concluida e aceita em producao: BFF fail-closed, protecao de
  mutacoes por origem/Fetch Metadata, seis headers globais, notificacoes por
  classe, Dependabot e auditoria operacional. O commit `5674fa5` passou no CI
  `31724869285`, ficou `Live` e aprovou os smokes HTTP publicos. O Mobile Expo
  52 permanece fora da oferta e bloqueado pela Fase 241 devido a dependencias
  transitivas vulneraveis.
- Fase 240 concluida: regressao do `main` corrigida, CI ampliado para 122
  suites/829 testes backend, dependencias web corrigidas e cron de backup
  reabilitado. O CI `31713367178` e o backup/restore canario `31713397791`
  passaram sobre o commit `5a87461`.
- Fase 242 concluida e integrada pela PR `#39`, merge `32559bd` e CI
  `31747184400`: o console SuperAdmin passou a reunir release,
  health, telemetria HTTP sanitizada e filas BullMQ, com decisao sugerida de
  promover, observar ou rollback. IA e sincronizacao mobile em lote ficaram
  sob flags fail-closed por tenant. A telemetria ainda e por processo e nao
  libera escalabilidade horizontal sem agregacao distribuida.
- Fase 235 concluida em 2026-08-14: navegacao, cadastro progressivo e timeline
  paginada foram encerrados com aceite tecnico. O Incremento 15 concluiu a
  cobertura longitudinal de planos,
  antropometria, documentos, anexos, exames, fotos e financeiro, com permissao,
  autoria e filtro por responsavel. O Incremento 16 concluiu o resumo acionavel,
  com contexto operacional permissionado, relatos com fonte/data e serie
  antropometrica acessivel. O Incremento 17 adicionou completude nao bloqueante,
  deteccao assistida de duplicidade no escopo autorizado e ciclo auditado do
  portal com estado, ultimo acesso, preferencias e aceites sem token antigo. O
  Incremento 18 identificou o contexto transversal exclusivo de SuperAdmin e
  condicionou as acoes rapidas a permissao/estado em desktop e mobile. O
  Incremento 19 confirmou benchmark sem N+1 e todos os gates locais; o Penpot
  recebeu pranchas desktop, mobile e de aceite validadas por exportacao. No
  banco remoto isolado `octaclin_test_fase150b`, a migration 1027 levou o schema
  a 40/40 e a jornada mutavel confirmou 76 tabelas com RLS forcada, dois tenants
  isolados, resumo/timeline e limpeza integral dos dados e da role temporaria.
  O GitHub Actions estava sem cota e nao executou passos; CI ausente nao foi
  considerado aprovado. A matriz final esta em
  `AUDITORIA_FINAL_FASE_235_2026-08-13.md`.
- Fase 231 concluida: o workflow manual de staging cria uma branch Neon
  descartavel, aplica migrations, valida a role runtime, RLS forcada e dois
  tenants, sobe Redis/MinIO efemeros e executa as jornadas mutaveis sem envio
  externo. A execucao `31731167549` passou e removeu a branch ao final.
- Fase 224 - oferta comercial e ativacao assistida concluida. O pacote
  Profissional foi aceito a R$ 99 trimestral/R$ 119 mensal; Clinica a R$ 199
  trimestral/R$ 249 mensal. O inicio usa PIX antecipado, demonstracao
  sintetica, cancelamento com aviso de 30 dias, migracao por escopo, WhatsApp
  fora da oferta e acompanhamento reforcado de 48 horas.
- Fase 223 - verdade operacional do go-live. Os documentos operacionais foram
  reconciliados com as evidencias das Fases 200 a 222: producao isolada,
  anexos, billing manual, backups, observabilidade, Calendar/Gmail e smokes de
  leitura estao entregues. Permanecem gates para clientes reais: dominio e
  identidade de envio, aceite juridico e primeiro piloto assistido. Jornadas
  mutaveis, onboarding e operacao da janela foram fechados nas Fases 231, 228 e
  232; WhatsApp ficou fora da oferta inicial. O gateway de
  pagamento nao bloqueia o primeiro piloto assistido porque ja existe controle
  manual de assinatura e limites.
- Auditoria transversal de acesso do profissional concluida em 2026-08-08.
  IA assistida e metas/adesao, ja implementadas e autorizadas, voltaram a ser
  encontraveis no menu e na paleta de comandos. A agenda passou a exibir o
  resumo de recebimentos do proprio profissional quando permitido, sem expor a
  comparacao da clinica. O artefato do backend tambem foi corrigido para voltar
  a produzir `dist/main.js` em build limpo, com uma verificacao obrigatoria no
  script de build. Backend e web estao `Live` no commit `ed5ae4f`; smoke publico
  de saude, rota protegida e login aprovado. O aceite autenticado confirmou o
  menu, IA, metas/adesao, recebimentos proprios e a ausencia de entradas de
  outros papeis. Ver
  `AUDITORIA_ACESSO_PROFISSIONAL_2026-08-08.md`.
- Fase 218 - API publica, chaves por tenant e webhooks.
  API `/v1` com escopos e rate limit, idempotencia por referencia externa,
  webhooks HMAC com outbox resiliente e gestao pelo portal `Client`. Migration
  `1022` validada em producao (35/35), backend/web publicados no commit
  `9572704` e smoke de chave confirmou `200/403/401`. Ver
  `fase-218-api-publica-chaves-webhooks.md` e `API_PUBLICA_V1.md`.
- Fase 220 - observabilidade e alertas externos. O
  GitHub Actions verifica readiness, dependencias e login a cada 30 minutos,
  abre incidentes deduplicados para saude ou backup e os fecha na recuperacao.
  A execucao real `31346835747` passou na primeira tentativa e o cron foi
  habilitado somente depois do aceite manual.
- Fase 222 - confiabilidade Google Agenda e Gmail. O
  espelhamento inbound passou a usar carga inicial limitada, `syncToken`, janela
  movel e reconciliacao manual; a Gmail API recebeu OAuth de producao renovado
  e aceitou envio real. O backend opera como `all` enquanto o worker dedicado
  estiver adiado, e o health detalhado ficou integralmente `ok`. Ver
  `fase-222-confiabilidade-google-agenda-gmail.md`.
- Fase 219 - backup automatizado, retencao e restore recorrente. Role Neon
  dedicada, banco de restore, bucket B2 privado, lifecycle 8/29/93, GitHub
  Environment e cron estao ativos. As execucoes `31346127174` e `31346290507`
  aprovaram dump, checksum, AES256, upload, download, restore, migration, dados
  essenciais e RLS.
- Fase 217 - PWA do portal do paciente. O portal e
  instalavel, mantem somente recursos publicos no cache e oferece fila offline
  cifrada e idempotente para check-in e formulario sem anexo. Nenhum dado
  clinico, HTML autenticado ou API protegida entra no Cache Storage. Ver
  `fase-217-pwa-portal-paciente.md`.
- Fase 216 - plano alimentar e calculo nutricional. Profissional monta, revisa,
  publica e versiona planos no prontuario; o
  paciente recebe somente a versao publicada atual no portal. Calculo
  energetico e composicao rodam no backend, com fonte/versao, snapshots
  criptografados, confirmacao clinica e bloqueio de condicoes especiais neste
  MVP. Catalogo TACO versionado com 583 alimentos. Migration `1021` e catalogo
  validados no banco de integracao, agora com 34/34 migrations. Em 2026-08-08,
  a migration `1021` e o TACO com 583 alimentos tambem foram validados em
  producao, incluindo RLS, policies, triggers e indices. 107
  suites e 770 testes backend, typechecks, lint, authz, Next 15 e builds
  aprovados. Ver `fase-216-plano-alimentar-calculo-nutricional.md`.
- Fase 211 - importacao em massa e exportacoes do
  cliente, em 2026-08-06. Clinica com carteira formada passou a migrar por
  planilha: importacao em duas etapas onde a previa valida e devolve o relatorio
  **sem gravar nada**, e o relatorio traz **uma entrada por linha do arquivo**,
  inclusive as recusadas, com o numero da linha original — linha invalida que
  some sem aviso e o pior resultado possivel de uma importacao. O leitor aguenta
  planilha suja de verdade (BOM do Excel, CRLF, separador `;` do pt-BR, tab,
  campo citado com quebra de linha dentro, cabecalho acentuado). Deduplicacao por
  nome normalizado + data de nascimento **dentro da carteira do profissional
  responsavel**, entao reimportar o mesmo arquivo nao cria nada e paciente de
  outro profissional nunca e revelado como "duplicado". Professional so importa
  para a propria carteira: o `profissionalResponsavelId` do corpo e ignorado.
  Freios de abuso: `pacientes.gerenciar` na rota, 500 linhas por requisicao, 1 MB
  de corpo, e o excedente do plano marcado como `limite_plano` em vez de estourar
  o limite. Exportacao de pacientes, respostas de formulario e agenda saiu
  **reaproveitando a listagem que ja tem o escopo**, e nao uma consulta paralela;
  o CSV da agenda descarta bloqueio do Google, que existe no feed so como
  "Indisponivel" para nao vazar compromisso pessoal. Toda exportacao registra na
  auditoria o volume levado, nao so o clique. O CSV do produto virou fonte unica
  com defesa contra injecao de formula (`=HYPERLINK` num nome de paciente
  executava ao abrir a planilha). Criterio de aceite coberto por teste: 200
  pacientes com 5 linhas invalidas produzem 195 criados e as 5 linhas
  identificadas. 679 testes de backend em 98 suites, typecheck, lint,
  `test:authz`, `test:next15` e build web aprovados. Sem migration. Ver
  `fase-211-importacao-massa-exportacoes-cliente.md`.
- Fase 210 - notificacoes in-app e tempo real, em
  2026-08-06. O sino do console deixou de ser um link estatico e passou a contar
  de verdade: centro de notificacoes por usuario com estado lido/nao lido para
  mensagem recebida, solicitacao publica de agendamento, formulario respondido e
  falha de envio. A tabela `notificacoes` (migration `1720000001020`, RLS
  forcada) grava **uma linha por usuario destinatario** e **nao tem coluna de
  titulo nem de corpo** — o texto vem do tipo na interface e o nome do paciente e
  resolvido na leitura, sob o escopo de quem le, para o centro de notificacoes
  nao virar uma segunda copia em claro do que a Fase 208 passou a cifrar. Quem
  recebe e funcao pura testada: SuperAdmin e Collaborator veem tudo do tenant,
  Professional so o proprio escopo, e evento **sem** dono identificado nao vai
  para profissional nenhum, em vez de ir para todos. Na leitura o filtro e o
  `usuarioId` do JWT, inclusive ao marcar como lida. Indice unico por evento com
  `orIgnore` impede que webhook reentregue da Meta infle o contador, e a
  publicacao entra na mesma transacao do fato de origem. **SSE foi trocado por
  polling** (5s no sino, 20s nos paineis) por decisao explicita: a Fase 201 esta
  com rollout pendente e o backend roda em uma instancia, entao o fan-out via
  Redis nao teria funcao, e SSE aberto por aba manteria a instancia Render
  acordada 24/7. Poll so com aba visivel e falha de poll nao pinta erro na tela.
  620 testes de backend, typecheck, lint, `test:authz` e build web aprovados. O
  rollout de producao aplicou `1015` a `1020` apos backup validado e confirmou
  RLS, policies, indices, `/health` e `/health/detalhado`. Ver
  `fase-210-notificacoes-in-app-tempo-real.md`.
- Fase 209 - financeiro da consulta e pacote de sessoes,
  em 2026-08-05. A consulta passou a ter valor, forma de pagamento e status
  (pendente/pago/isento), com **dinheiro em inteiro de centavos em todo lugar** —
  nenhuma casa decimal atravessa servico, banco ou HTTP, porque `0.1 + 0.2`
  fecharia o mes errado por centavos que ninguem explica. O banco guarda duas
  invariantes que o servico sozinho nao garante: "pago" exige data de pagamento
  (pago sem data nao concilia), e consulta de pacote nao pode ter valor proprio
  (faria o mesmo atendimento entrar duas vezes no total do mes). Consulta
  cancelada nunca entra no faturamento, e consulta isenta conta como atendimento
  sem virar "a receber" que ninguem vai cobrar. O recibo entrou como terceiro
  tipo do gerador da Fase 208, **sem codigo de geracao novo**, com indice unico
  parcial por consulta e emissao so a partir de pagamento registrado. Pacote de
  sessoes chegou como agrupador opcional: `falta` consome sessao, `cancelada`
  devolve a vaga, consulta agendada ja conta como reservada — pacote de 10 nao
  aceita a 11a — e pacote vencido nao recebe consulta nova. Aba Financeiro em
  `/cliente` fecha o periodo com recebido, a receber e quebra por profissional,
  com consultas e pacotes em linhas separadas. Permissao nova
  `agenda.financeiro.ler`: a recepcao registra pagamento mas nao ve o faturamento
  da casa, e Professional so ve o proprio (o escopo sobrescreve o filtro pedido
  pelo cliente). Gateway e NFS-e ficaram fora de proposito. 596 testes de
  backend, typecheck e lint aprovados. Ver
  `fase-209-financeiro-consulta-pacote-sessoes.md`.
- Fase 208 - documentos clinicos gerados, em 2026-08-05.
  O produto passou a emitir declaracao de comparecimento e relatorio de alta com
  a identidade da clinica, auditoria em toda rota (inclusive na leitura) e
  impressao/PDF pelo navegador, **sem nenhuma biblioteca de PDF**. Dois tipos com
  modelo padrao em codigo e override por tenant em `tenant_configuracoes` — sem
  tabela de modelos, entao clinica nova emite no primeiro dia. Tabela
  `documentos_emitidos` append-only com RLS forcada guarda o texto renderizado,
  nao modelo mais variaveis: modelo editado depois nao reescreve documento que ja
  esta com terceiro. Declaracao so sai de consulta concluida, e o banco tambem
  segura isso (CHECK e indice unico parcial por consulta). Atestado ficou de fora
  de proposito: e ato privativo de medico e o produto atende tambem
  nutricionista, psicologo e educador fisico. A revisao clinica pegou tres altos
  — documento saindo sem nome e registro do profissional (com o aviso invisivel na
  folha, por causa da classe `nao-imprimir`), relatorio de alta somando consultas
  e metas de todos os profissionais da clinica, e alta podendo sair sob o
  registro de um profissional escrita por outro. A revisao de seguranca achou um
  defeito compartilhado corrigido na origem: o adaptador SMTP reexpandia
  variaveis sobre texto ja renderizado, e a agenda usava o mesmo caminho — nome de
  paciente contendo `{{linkTeleconsulta}}` vazaria o link da sala. Em seguimento
  imediato, ainda antes da 209, `mensagens_notificacao` ganhou
  `conteudo_criptografado`: texto, assunto, nomes e link de teleconsulta sairam
  do jsonb em claro, com allowlist do que fica legivel para a infra rotear e
  consultar. Isso alcancou tambem a agenda, que gravava nome e texto em claro
  desde a propria fase, e a mensagem recebida do paciente pelo WhatsApp. 568
  testes de backend, 140 de regressao visual/a11y, lint/typecheck/build
  aprovados. Ver `fase-208-documentos-clinicos-gerados.md`.
- Fase 207 - antropometria e evolucao de medidas, em
  2026-08-05, em duas rodadas. O produto passou a ter peso, altura,
  circunferencias, dobras e composicao corporal por 5 protocolos (Pollock 3 e 7
  dobras, Faulkner, Guedes, com Siri), IMC classificado por faixa etaria
  (Lipschitz para 60+, como o SISVAN), RCQ e circunferencia de cintura. A
  avaliacao e append-only: calcula uma vez na gravacao e guarda protocolo,
  formula, sexo e idade junto, entao o historico nunca recalcula. Aba de
  antropometria no prontuario e curva de peso no portal do paciente. O primeiro
  grafico do repositorio (`components/ui/grafico-evolucao.tsx`) e SVG inline,
  **sem dependencia nova**, serie unica com seletor de metrica — decidido pelo
  validador da skill `dataviz`, que reprovou a paleta categorica da Fase 202 no
  teste de daltonismo. Revisao clinica confirmou todos os coeficientes e sitios
  de dobra, e pegou dois criticos de borda (Pollock invertendo em obesidade
  grave e um limiar de RCQ sem fonte). Corrigido de quebra um vazamento anterior
  a fase: `scoreRisco` ia no payload do portal do paciente, contra a regra da
  Fase 161. 515 testes de backend, 138 de regressao visual/a11y,
  lint/typecheck/build aprovados. Ver
  `fase-207-antropometria-evolucao-medidas.md`.
- Fase 206 - teleconsulta por link na consulta, em
  2026-08-04. A consulta ganhou modalidade (`presencial`/`online`) e link de
  sala externa, sem construir plataforma de video — decisao registrada como
  ADR-020. Dominio puro `agenda/dominio/teleconsulta.ts` aceita apenas `https`
  e libera o link ao paciente somente de 1 hora antes ate 30 minutos depois do
  fim, nunca em consulta cancelada ou encerrada; fora da janela o link nem sai
  do backend. Consulta presencial nunca guarda link, invariante travada por
  CHECK na migration `1720000001015`. O link acompanha a confirmacao, o
  lembrete de 24h e o evento Google do profissional, e fica fora de log,
  auditoria e mensagem de cancelamento. Painel da agenda troca Local por Link
  da sala conforme a modalidade, com copia rapida; portal do paciente mostra
  "Entrar na consulta" apenas dentro da janela. A revisao de seguranca pegou um
  achado alto que a fase tornou caro: a rota de desmarcar do portal devolvia ao
  paciente o DTO completo do console (link cru fora da janela, mais
  `emailContato`, `whatsappContato` e ids do Google no `payload`); agora devolve
  so `{ id, status }`. 475 testes de backend, 136 de regressao visual/a11y,
  lint/typecheck/build aprovados. Ver `fase-206-teleconsulta-por-link.md`.
- Fase 205 - recall automatico de retorno, em
  2026-08-03. Gatilho de inatividade (`paciente.inativo`) somado ao motor de
  automacoes: seleciona pacientes sem consulta concluida ha N dias, restrito
  ao profissional dono da regra e a quem aceita receber mensagens, com
  simulacao obrigatoria que lista nominalmente quem seria contatado e o motivo
  de cada exclusao. Teto comercial contra spam (intervalo minimo entre recalls
  e limite por rodada, presos em faixa no servidor). Cron diario para a rodada
  real; leitura de preferencias de comunicacao virou dominio compartilhado com
  os lembretes de agenda. Revisoes de falha silenciosa (3 achados corrigidos,
  um critico) e de seguranca (sem achados criticos/altos) executadas.
  Rodada extra no mesmo dia fechou o achado de timeout dos crons:
  `infraestrutura/processamento/rodada-por-tenant.ts` passou a concentrar o
  laco por tenant dos 5 processadores agendados, com isolamento de falha e
  timeout. Dois deles (agendamentos de questionario e outbox de comunicacoes)
  nao tinham isolamento nenhum e abortavam a rodada inteira na primeira
  excecao, deixando os tenants seguintes sem processamento.
  457 testes de backend, 84 de regressao visual, a11y 10/10, lint/typecheck/
  build aprovados. Ver `fase-205-recall-automatico-retorno.md`.
- Fase 204 - data fetching e resiliencia (escopo de
  resiliencia), em 2026-08-03 (2 rodadas). Hook `useRequisicaoCancelavel`
  (AbortController + sequencia) extraido, validado com teste de race
  condition, e aplicado em todo loader com risco real de sobreposicao de
  requisicoes: `portal-cliente.tsx` (5 loaders), `agenda-semanal.tsx`
  (feed), `painel-operacoes.tsx` (9 loaders / 7 endpoints) e
  `portal-paciente.tsx` (detalhe de formulario). `error.tsx`/`loading.tsx`
  na raiz; 2 Suspense com fallback nulo corrigidos; 2 estados derivados
  movidos para render. Lint, typecheck, build, test:a11y (10/10) e 90
  testes Playwright aprovados nas duas rodadas. Fora de escopo (sem risco
  de corrida ou exigem refactor maior): next/dynamic no portal do paciente,
  Server Components para cliente/operacoes. Ver
  `fase-204-data-fetching-resiliencia-code-splitting.md`.
- Fase 203 - componentes compartilhados e fim dos
  sistemas paralelos, em 2026-08-03 (2 rodadas). 7 componentes novos
  (Aviso, EtiquetaStatus, Avatar, Dica, Menu, CabecalhoSecao, Metrica),
  zero `window.confirm` no repo, botoes ad hoc unificados via
  `classesBotao`, Aviso/Metrica adotados nos pontos citados no
  diagnostico, tooltips migrados para Dica; lint, typecheck, build,
  test:a11y (10/10) e 88 testes Playwright de regressao aprovados. Debito
  tecnico de baixo risco (nao bloqueia producao): linhas de 1000+
  caracteres de `painel-dashboard.tsx`, adocao ampla de CabecalhoSecao. Ver
  `fase-203-componentes-compartilhados-fim-sistemas-paralelos.md`.
- Fase 202: sistema visual (tokens, tipografia e
  elevacao), em 2026-08-02. Tokens semanticos, escala tipografica/raio/sombra,
  troca para IBM Plex Sans+Mono, cartao/sidebar/botao/agenda atualizados; lint,
  typecheck, build, gate de acessibilidade (10/10) e regressao do portal do
  cliente (8/8) aprovados. Ver `fase-202-sistema-visual-tokens-tipografia-elevacao.md`.
- Fase 200: upload seguro e anexos clinicos, em 2026-08-02. O bucket privado
  Backblaze B2, os fluxos autenticado e publico e a exclusao foram validados
  em producao. A migration `1014` esta aplicada em producao e no banco de
  integracao `octaclin_test_fase150b`, com historico de 27 de 27 migrations
  executadas.
- Fase 201: implementacao local concluida em 2026-08-02. O rollout ainda exige
  separar o backend Render como `web` e criar um `worker` com Redis compartilhado
  antes de permitir escala horizontal; ver
  `fase-201-confiabilidade-processadores-multiplas-instancias.md`.
- Fase 194: formularios, editor e leitura longitudinal (2026-08-01). O editor
  de questionarios (1593 linhas
  monoliticas) foi dividido em 5 areas (Formularios/Editor/Biblioteca/
  Distribuicoes/Respostas) sobre um hook unico de estado
  (`useWorkspaceQuestionarios`); o preview do paciente passou a ser
  simultaneo a edicao; o campo de cron cru virou um seletor de recorrencia
  em linguagem comum; e a guarda de alteracoes nao salvas (que so tinha
  banner de texto) ganhou `beforeunload` + confirmacao real, como na Fase
  193. Cobertura Playwright nova para essa pagina (0 testes antes, 6 agora).
- Fase 193: pacientes e prontuario orientados a conduta (2026-07-31).
  Filtros da lista de pacientes agora persistem na URL; cadastro/edicao de
  paciente virou modal; evolucao clinica em edicao ganhou protecao contra
  perda (beforeunload + confirmacao ao trocar de aba/sair). Corrigidos os
  atalhos `#novo-paciente`/`#novo-agendamento` do dashboard.
- Fase 192: centro clinico diario e agenda profissional (2026-07-31).
  Dashboard reagrupado em Agora/Proximos/Pendentes; agenda com criacao em
  modal, edicao consolidada num unico botao "Gerenciar consulta" e
  confirmacao ao liberar horario reservado. Corrigido tambem um bug de mobile
  no componente `Modal` compartilhado (sem scroll/max-height).
- Fase 191: acesso e ativacao do usuario (2026-07-31). Login, recuperacao de
  senha e primeiro acesso do paciente compartilham um shell de autenticacao
  unico, com mostrar/ocultar senha, aviso de Caps Lock, tratamento unificado
  de link expirado/invalido e ativacao do paciente em 2 etapas (senha, aceites
  legais).
- Fase 190: arquitetura de navegacao e sistema visual definitivo (2026-07-31).
  O console separa Clinica, Relacionamento, Gestao e SuperAdmin, com contexto
  da sessao e atalhos por permissao.
- Fase 148: Foco visivel proprio nos componentes compartilhados `Campo`/`AreaTexto`/`Selecao`/`Botao` (entregue em 2026-07-27, PR #5 aberto para `main`).
- Fase 147: Foco visivel explicito nos inputs crus da agenda (entregue em 2026-07-27). Antes dela, esta branch recebeu por merge a Fase 146 (gate de acessibilidade, feita pelo Codex na `main`).
- Fase 145: Painel clinico do profissional e desmarcamento/cancelamento distintos (entregue em 2026-07-27, commit `22e161b` da Task 5).
- Fase 131 aceita: producao isolada de staging confirmada em 2026-07-26, com Neon, Upstash e Render independentes, credenciais rotacionadas e ambiente/banco auditados sem staging. A integracao Google Calendar de producao foi posteriormente configurada, conectada e validada.
- Melhoria continua: Fases 138, 141 e 142 concluiram NestJS 11.1.28, TypeORM
  1.1.0 e Next.js 15.5.22; a Fase 245 concluiu Next.js 16.3.1 com Turbopack.
  A proxima reavaliacao de framework e React 19, incluindo a remocao do shim
  temporario de cookies do BFF.
- Fase 139 concluida: contratos de agenda e convite administrativo passaram a ser tipados sem `any` em codigo de producao; o BFF preserva uma fronteira central para sessao, renovacao e falhas de backend.
- Fase 140 concluida: matriz rastreavel de riscos, testes e gates para tenant, autorizacao, BFF, integracoes, portal e operacoes.
- Fase 143 concluida: convites `Professional` agora criam o perfil clinico vinculado ao login, deixando agenda, escopo de dados e Google Calendar prontos apos o primeiro acesso.
- Fase 144 concluida: agenda publica por solicitacao entrou no fluxo critico com aprovacao manual segura. A solicitacao publica nao reserva horario, a aprovacao exige paciente explicito do tenant e consulta/notificacoes continuam sendo geradas apenas pela criacao normal da agenda. O token bruto do link nao e persistido e a URL copiavel requer rotacao confirmada em sessao nova.
- Fase 142 concluida: APIs dinamicas do App Router foram migradas para `Promise`/`await`, com gate de regressao, build de producao validado e auditoria web sem vulnerabilidades.
- Fase 145 concluida: painel clinico diario por profissional (filas de retorno,
  risco, tarefas, formularios, solicitacoes publicas e comunicacoes) e a agenda
  passou a distinguir cancelamento pelo profissional (notifica o paciente),
  desmarcamento pelo paciente (alerta nao-PHI ao profissional, sem notificar o
  proprio paciente) e cancelamento originado no Google (sem novo envio).
- A antiga Fase 132 foi substituida pela Fase 225. As Fases 228, 229, 231 e
  232 foram aceitas; a proxima fase bloqueadora e a Fase 233.
- Estado: producao tecnica acessivel, mas ainda nao liberada para clientes reais.

## O que esta funcional

- Login unificado por perfil.
- Permissoes finas para Client, Professional e Collaborator.
- Ajuste auditado entre acesso profissional e equipe administrativa.
- BFF com cookies HttpOnly.
- Roteamento por papel.
- Console operacional.
- Dashboard inicial do profissional.
- Cadastros de pacientes e profissionais.
- Prontuario/linha do tempo do paciente para profissional.
- Evolucoes/anotacoes clinicas privadas no prontuario.
- Planos de acompanhamento com tarefas/metas/check-ins prescritos no prontuario.
- Biblioteca de materiais educativos e envio de materiais ao paciente pelo prontuario.
- Questionarios, modelos, preview, respostas e leitura clinica.
- Portal autenticado do paciente.
- Historico, perfil, LGPD e protocolos no portal do paciente.
- Portal do cliente.
- Resumo real da conta do cliente.
- Configuracoes da conta do cliente.
- Perfil fiscal da empresa/consultoria do cliente.
- Gestao de usuarios administrativos do cliente.
- Convites administrativos por email.
- Reenvio e revogacao de convites administrativos.
- Historico e exportacao CSV de convites administrativos.
- Modelo de planos SaaS por tenant.
- Calculo de uso, limites e alertas de assinatura no portal do cliente.
- Solicitacao comercial manual de upgrade/revisao de limite no portal do cliente.
- Controle manual administrativo de assinatura no painel operacional.
- Bloqueios suaves de assinatura/limite para novas criacoes de usuarios administrativos e pacientes.
- Agenda interna com integracao Google Calendar.
- Agenda com conflito local por profissional, remarcacao e cancelamento sincronizados com Google Calendar quando configurado.
- Agenda publica por solicitacao, com link compartilhavel, fila interna de aprovacao manual e criacao de consulta so apos selecao explicita de paciente.
- Comunicacoes por email.
- WhatsApp Meta com envio, webhook, status, inbox, associacao e notas.
- Portal do paciente instalavel como PWA, com operacoes offline transitorias e
  cifradas para check-in e formulario sem anexo, sem cache clinico persistente.
- Painel operacional LGPD.
- Auditoria e outbox operacional.
- Sugestoes assistidas de IA com fonte, limitacoes e revisao humana obrigatoria.
- Automacoes em rascunho com simulacao persistida antes da ativacao.
- Gamificacao opcional por tenant, com comunidade e ranking desligados por padrao.
- Operacoes SuperAdmin separadas em Onboarding, Saude, Incidentes,
  Comunicacoes, LGPD, Auditoria e Filas; sincronizacao mobile fica nessa area
  administrativa.
- Runbooks de producao, backup/restore, rotacao de secrets e suporte.
- Suite Playwright de jornadas criticas com contratos BFF mockados.
- Massa ficticia de staging aplicada e validada no Neon staging (tenant `octaclin-staging`).
- Piloto interno controlado: runbook, controle de acompanhamento, validador documental e rodada 1 aprovada em 2026-07-23.
- Escopo de dados por profissional responsavel (`pacientes_responsaveis`) aplicado e testado em pacientes, agenda, gamificacao, profissionais, questionarios, materiais, comunicacoes e automacoes.
- Producao isolada de staging: banco Neon, Redis Upstash e servicos Render de producao aceitos; runtime, secrets exclusivos e ausencia de staging foram revalidados na Fase 131.
- Sincronizacao em tempo real com a Google Agenda pessoal do profissional (Fase 136, 2026-07-25): conexao OAuth individual por profissional, notificacao push do Google, eventos externos viram bloqueio de horario, mudancas feitas direto no Google aplicam automaticamente na consulta correspondente.
- CI do GitHub verde no rollout da Fase 228 em `0ffd32f` (2026-08-13): backend,
  web, mobile, IA e demo local smoke, incluindo UI, BFF e Playwright.
- Gate de qualidade web: lint nao interativo com as regras estritas recomendadas pelo Next.js, typecheck, build e teste de autorizacao de rotas; o lint agora tambem e exigido no CI.
- Regressao critica de agenda em 2026-07-27: 8 testes Playwright aprovados em desktop/mobile, incluindo a nova jornada publica -> aprovacao interna -> portal do paciente.

## O que ainda falta antes de producao real

- Gateway de pagamento definitivo, se a operacao manual deixar de ser suficiente.
- Dominio, SSL e identidade de envio.
- Aceite juridico formal, identidade empresarial, canal de privacidade e publicacao das versoes legais.
- Selecao, contrato e janela real do primeiro cliente piloto na Fase 233.
- Reavaliacao futura para React 19 e remocao do shim temporario de cookies usado no BFF; Next.js 16 ja esta em producao desde a Fase 245.

## Ambientes e provedores

- GitHub publico como fonte de verdade, com Secret Scanning, Push Protection,
  Dependabot Security Updates e ruleset ativo na `main`.
- Render para hospedagem.
- Neon PostgreSQL para banco.
- Upstash Redis para Redis/fila/cache.
- Gmail SMTP/Gmail API para email.
- Meta WhatsApp Cloud API para WhatsApp.
- Google Calendar para agenda.

## Arquivos essenciais

- `AGENTS.md`: guia para agentes de IA.
- `RESUMO_FASES_CONCLUIDAS.md`: retrospectiva.
- `CHECKLIST_FASES_FUTURAS_PRODUCAO.md`: roadmap vivo.
- `DIAGNOSTICO_MELHORIAS_FASES_199_218.md`: diagnostico de design, frontend e
  produto feito em 2026-08-01 sobre o codigo real, com as Fases 199 a 218 em
  ordem de prioridade, skill/agente por fase e decisoes de "nao fazer".
- `PREFLIGHT_PRODUCAO.md`: prontidao por area e gates de fase.
- `HANDOFF-TECNICO-OCTACLIN.md`: handoff tecnico.
- `DECISOES_ARQUITETURA.md`: decisoes.
- `MAPA_ROTAS_PERMISSOES.md`: rotas e permissoes.
- `TESTES_E_VALIDACOES.md`: comandos de validacao.
- `RUNBOOK_PRODUCAO.md`: operacao.
- `RUNBOOK_BACKUP_RESTORE.md`: backup PostgreSQL/Neon e restore de teste.
- `RUNBOOK_SUPORTE.md`: suporte para login, convites, senha, WhatsApp, email e agenda.
- `RUNBOOK_LANCAMENTO.md`: janela, GO/NO-GO, incidentes, rollback e comunicacao.
- `OPERACAO_LANCAMENTO_CONTROLE.md`: responsaveis, gates e evidencias da janela.
- `RUNBOOK_STAGING_DADOS.md`: massa ficticia de staging para demonstracao e QA.
- `RUNBOOK_PILOTO_INTERNO.md`: processo do piloto interno controlado antes da producao real.
- `PILOTO_INTERNO_CONTROLE.md`: acompanhamento vivo da rodada atual do piloto interno.
- `RUNBOOK_PRODUCAO_ISOLADA.md`: como criar banco, Redis e servicos Render de producao separados de staging.
- `PRODUCAO_ISOLADA_CONTROLE.md`: acompanhamento vivo do provisionamento de producao isolada.
- `VARIAVEIS_AMBIENTE.md`: env vars sem secrets.
- `CHECKLIST_GO_LIVE.md`: liberacao para clientes reais.
- `ONBOARDING_DESENVOLVEDOR.md`: entrada de novos desenvolvedores/agentes.
- `COORDENACAO_DESENVOLVIMENTO_IA.md`: regras para trabalho alternado entre pessoas e IAs.
- `PACOTE_PROXIMAS_FASES_DESENVOLVEDOR.md`: pacote multifase para o desenvolvedor seguir enquanto outros agentes ficam pausados.
- `MENSAGEM_HANDOFF_DESENVOLVEDOR.md`: texto pronto para repassar o contexto do projeto.
- `FERRAMENTAS_E_PLUGINS_RECOMENDADOS.md`: ferramentas, plugins e acessos recomendados.
- `DEVELOPMENT_LOG.md`: diario curto de fases concluidas por desenvolvedores/agentes.
- `RETORNO_APOS_DESENVOLVEDOR.md`: checklist para retomada apos trabalho externo.

## Risco principal atual

O sistema ja tem muita capacidade funcional, piloto interno aprovado, producao
isolada aceita e pacote juridico ampliado. O backup automatico foi reabilitado
e validado com restore canario na Fase 240, e o staging mutavel foi aprovado
na Fase 231. Onboarding/suporte e operacao de lancamento foram fechados nas
Fases 228 e 232. Antes de clientes reais ainda faltam dominio/identidade de
envio, aceite juridico formal e o piloto assistido da Fase 233.

Fase 241 concluida no PR `#40` e CI `31749993251`: o hardening de IA foi
separado do Mobile legado, que agora ocupa a Fase 243 e permanece fora da
oferta. A IA continua desativada por padrao ate configuracao do segredo e
aceite sintetico. O go-live real continua dependente dos
bloqueadores externos e da Fase 233 com um unico cliente piloto na janela
controlada.
Permanece como melhoria operacional futura o rollout da Fase 201 no Render (separar
os papeis `web` e `worker` e registrar a entrega sintetica unica exigida pelo
aceite).

## FOOD05 #446 — conferência G06 (2026-11-04)

- A PR permanece aberta e Ready for Review no HEAD `2ed4ad40`. A sincronização com a `main` atual encontrou conflitos em checklist/status e nos contratos compartilhados de planos alimentares; validar os conflitos e os checks no novo HEAD antes de considerar a PR mergeável.
- Render: os quatro serviços continuam em `main`, com auto-deploy por commit. Web de staging/produção no commit `02a51be8`; backend de staging no merge de dependências `bcb68250`; backend de produção permanece no FOOD03 `9f13b80`. As tentativas recentes de atualizar o backend de produção falharam.
- Neon, consultado somente por metadados SQL: 1078 consta no ledger de staging e produção; tabelas de grupos/favoritos têm RLS e FORCE RLS. 1079 não consta no ledger e as colunas de preferências não existem nos dois bancos. As roles de aplicação listadas não têm BYPASSRLS; a role efetiva usada pelo Render não foi comprovada.
- Log do backend de produção registrou HTTP 402 por quota ao iniciar em 30/10. Consulta SQL de metadados respondeu em 03/11, mas isso não comprova a conexão do runtime Render nem a regularização integral da quota.
- G06 segue **BLOCKED**. Nenhuma migration, DDL, mudança de quota/configuração, deploy ou smoke pós-implantação foi executado.
