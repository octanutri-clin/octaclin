# OctaClin - Checklist vivo de fases futuras ate producao

**FOOD06 — checkpoint vigente:** PR #455 passa a concentrar os incrementos
#456–#459, sem merge na main. Correção da auditoria Mobile e CI consolidado
precedem a API de detalhe M02; [evidências e limites](tasks/food06-consolidacao.md).
As descrições de PRs separadas abaixo são o histórico da construção incremental.

Atualizado em 2026-12-14 durante FOOD06. A Fase 321 (em andamento) é a frente FOOD06; a Fase 320
continua NO-GO para ingestão TBCA; manter TACO, USDA e IBGE.

## Estado vigente reconciliado em 2026-10-31

- **FOOD07:** PR #452 integrada em `87df565f1aa504328c8032c069cc6d4746499a59`.
  Checks aplicáveis do HEAD `7a963b16` passaram; Provenance do SBOM ficou
  `SKIPPED`. A #453 foi integrada antes em `9697bc18`; Mobile Expo passou no
  CI após atualizar a base da FOOD07. Evidências detalhadas em
  `tasks/execucao-pos-320-food07.md`.
- **Não inferir produção:** merge e CI não provam deploy ou aplicação externa
  da migration 1080. G06 continua BLOCKED; sem consulta/escrita operacional
  nesta atualização. A revisão de produção de FOOD04/FOOD05 segue para etapa
  própria, após retorno e autorização do proprietário.
- **FOOD06 / PR #455:** desenvolvimento técnico autorizado; ficha CL01–CL08 e
  quadro adulto ratificados em 2026-10-31. Núcleo T03-A usa apenas referências
  injetadas e fixtures sintéticas, sem rota/registro de tabelas clínicas. Direitos
  continuam bloqueando a integração assistencial. M01–M12 aprovadas como escopo
  obrigatório; planejamento/UX A na #455 e domínio de cobertura/contexto na
  #456 Draft dependente; integração factual R4 em #457 Draft, com Backend/RLS
  de código80763589 aprovados no CI. Interface factual em branch própria sobre
  #457, com testes locais/UX B/C/revisão independente delimitados; CI próprio
  pendente. M02 tem fundamento interno em branch própria, sem API/UI, conforme
  `tasks/food06-contribuicoes-dominio.md`. Ondas e aceites não concluídos. Ver plano/matriz em
  `tasks/*pos-320-food06.md` e execução `tasks/execucao-pos-320-food06-contexto.md`.
  FOOD08 mantém planejamento e decisões separados.
- Fase 316 permanece em stand-by; TBCA segue NO-GO.

## Checkpoint de 2026-10-22 (histórico, supersedido pelo estado vigente acima)

- **Base desta atualização:** `main`/`origin/main` no merge #438, commit
  `9f13b80a3984f36f1259fcd798eba54dd9d8070a`.
- **FOOD02:** PRs #425 e #426 integradas; o registro histórico de implementação
  abaixo foi supersedido. Estado de migrations/deploy externos não foi
  reconsultado nesta atualização e não é inferido do merge.
- **Backup:** PR #437 integrada; workflow
  [39727168790](https://github.com/octanutri-clin/octaclin/actions/runs/39727168790)
  terminou `success`, incluindo restauração e validação em destino dedicado.
  O tempo observado para restore+validação foi 102s, dentro do objetivo de
  30min; idade do snapshot 133s, dentro do objetivo RPO de 24h. Retenção foi
  explicitamente ignorada nesta execução (`configurar_retencao=false`), portanto
  esse resultado não valida a política de retenção.
- **Saúde/ClamAV:** consulta pública a `/health/detalhado` em 2026-10-22
  retornou estado degradado por ClamAV não configurado. O scanner real continua
  ausente, uploads não recebem detecção real de malware, e a issue #234 segue
  aberta. Não criar serviço pago nem declarar mitigação sem decisão operacional.
- **FOOD03:** PR #438, migration 1077 e deploy reconciliados; ver
  `tasks/plan-pos-320-food03.md`.
- **Próxima entrega funcional / planejamento ativo:** FOOD04, grupos
  reutilizáveis de substituições. Base `9e1984a2` (merge #440) conferida em
  2026-10-22; D01–D03 aprovadas e ampliadas para D01–D08. Administração,
  duplicação, filtros/favoritos, aplicação seletiva, dedup e restauração fazem
  parte da entrega essencial. Backend/BFF, migration1078 e UI implementados na
  PR #441 (Draft); correções de snapshot catálogo e cancelamento durante save
  reavaliadas por outro agente, sem novos Critical/P1/P2 confirmados no delta.
  Regressões locais PASS (backend3244; visual20), CI do HEAD final pendente. Provas reais e limites em
  `tasks/execucao-pos-320-food04.md`; nenhuma migration externa aplicada.
  Plano: `tasks/plan-pos-320-food04.md`; tarefas: `tasks/todo-pos-320-food04.md`.
  Referência específica recomenda primitives/código atual, sem nova biblioteca.
  Fase 316 permanece em stand-by.

## Estado reconciliado em 2026-10-14

Fases 309/310 integradas pelos PRs #386/#388 (`34d186ec`/`eb7f2aad`),
confirmadas no GitHub neste ciclo. CI principal pós-merge 309 e CI da PR 310
aprovados, incluindo Demo local smoke; step PostgreSQL/Testcontainers da
PR 310 aprovado. CI principal pós-merge 310 `38016413569` concluído com sucesso;
scanners pós-merge aprovados. `Provenance do SBOM` na PR 310 foi `SKIPPED`;
não é PASS. Aplicação operacional das 1065/1066 não consultada. Fase 311
integrada pelo PR #389 (`f5f9ba84`); CI final `38022212900` e principal
pós-merge `38042089805` SUCCESS. Handoff histórico em `tasks/plan-fase-311.md`.
Fase 312 integrada pelo PR #390 (`774cf34f`); CI final `38049949959` e
pós-merge `38052856367` SUCCESS. Proprietário informou 1067 aplicada/validada
em staging e produção, sem consulta direta aos bancos. Handoff preservado em
`tasks/plan-fase-312.md`; gates residuais históricos não encerrados por inferência.
Fase 313 integrada pelo PR #391 (`f8c5ab66`); CI final `38082785780`
e principal pós-merge `38084523466` SUCCESS. Aplicação da 1068 e revisão
independente não confirmadas. Fase 314 factual integrada pela PR #394, com
classificadores ainda bloqueados por G01/direitos e gates operacionais em
`tasks/plan-fase-314.md`; G02 ratificado REV9. Monitor de produção
`38065380981` FAIL com HTTP 503; causa não identificada.

O parágrafo abaixo registra a atualização histórica anterior; para o estado
vigente prevalecem este bloco, itens ao final e o roadmap.

Atualizado em 2026-10-09. Fase 307 em implementação nesta branch; PR e CI pendentes. Fase 296 integrada pelo PR #353 (merge `ccd1c0bb`); o proprietário informou aplicação da migration 1059, sem confirmação direta de ambiente/banco. Fase 297 integrada pelo PR #355 (merge `4f51b0ac`); Fase 298 integrada pelo PR #356 (merge `b00151ae`), com aplicação da 1060 informada pelo proprietário; Fase 299 integrada pelo PR #357 (merge `9052b8ba`), com aplicação da 1061 e cargas em staging e produção informadas pelo proprietário, sem consulta direta aos bancos neste ciclo; Fase 300 integrada pelo PR #358 (merge `c60c82ed`); Fase 301 integrada pelo PR #359 (merge `bd0f1d6b`); Fase 302 integrada pelo PR #360 (migration 1062 aplicada e validada em staging e produção conforme relato do proprietário, sem consulta direta aos bancos neste ciclo); Fase 303 integrada pelo PR #361 (merge `02acd66c`), migration 1063 aplicada e validada em staging e produção conforme relato do proprietário, sem consulta direta neste ciclo; Fase 304 integrada pelo PR #362 (merge `13a250c8`); Fase 305 integrada pelo PR #379 (merge `32c2aa5b`); Fases 256 a 261, 263 a 304 integradas; Fase 284
(PB-22) foi integrada pelo PR #320 (merge `af839c5`, 19 checks `SUCCESS` e
`Provenance do SBOM` `SKIPPED`). Fase 285 (PB-20) foi integrada pelo PR #321
(merge `01d6bf1`). Fase 286 concluida pelo PR #322 (merge `c92f246`). A reconciliação completa do backlog da auditoria e a
ordem das recomendações pendentes está em
`docs/product/ROADMAP_POS_AUDITORIA_FASES_302_320.md`, vinculada à seção 15 de
`docs/product/OCTACLIN_PRODUCT_FEATURE_AUDIT.md`. Fase 262 permanece em andamento pelos gates externos do piloto. Com a Fase 268
mergeada (PR `#275`, merge `306d2ed`), o PB-05 (alerta de check-in com
adesao baixa) esta concluido e a Onda 2 do audit de produto (PB-01 ->
PB-02 -> PB-03 -> PB-05) esta completa. A Onda 3 (devolver tempo ao
profissional) esta **completa**: PB-13 (Fase 269, PR `#277`, merge
`4e36bda`), PB-14 (Fase 270, PR `#278`, merge `4c896b0`), e os quatro
itens restantes na ordem aprovada pelo proprietario -- PB-15 (Fase 271,
template de evolucao clinica com pre-preenchimento), PB-23 (Fase 272,
biblioteca de condutas/orientacoes reutilizaveis), PB-16 (Fase 273, resumo
clinico do paciente) e PB-25 (Fase 274, preparacao pre-consulta
deterministica, ultimo item da Onda 3) -- entraram juntos pelo PR `#303`
(branch `claude/jolly-turing-1eup7k`, merge `65459c8` em `main` em
2026-09-22, 21/21 check runs verdes, merge humano confirmado via GitHub).
O programa de hardening PR 36-56 permanece como trilha separada. O pacote
interno do PR 55 foi integrado, mas o proprietario adiou a contratacao do
pentest para evitar custo neste momento; todos os gates externos seguem
pendentes e a decisao nao equivale a `PASS`.

Este arquivo deve guiar Codex, Claude Code ou qualquer outro agente de IA. Ele deve ser atualizado a cada fase concluida.

## Regras obrigatorias de manutencao

- Ao iniciar uma nova fase, manter o numero da fase e trabalhar em ordem, salvo decisao explicita do usuario.
- Ao concluir uma fase, marcar o item como concluido, registrar commit, data e principais validacoes.
- Ao criar uma fase nova no meio do caminho, inserir aqui antes ou junto do commit da implementacao.
- Ao terminar uma fase, atualizar tambem `RESUMO_FASES_CONCLUIDAS.md` quando a fase virar capacidade consolidada.
- Ao terminar uma fase, registrar a recomendacao da proxima fase, modelo, nivel
  de raciocinio e skills/plugins conforme
  `MATRIZ_SKILLS_PLUGINS_MODELOS_FASES_243_248_262.md`.
- Nao remover itens pendentes sem registrar justificativa.
- Se outro agente assumir, ele deve ler este arquivo, `RESUMO_FASES_CONCLUIDAS.md`, os arquivos `fase-*.md` recentes e o `git log`.

## Definicao de pronto para producao

O OctaClin pode comecar a receber clientes reais de consultoria quando todos os blocos criticos abaixo estiverem concluidos:

- Autenticacao, autorizacao e permissoes finas testadas por papel.
- Portal do cliente capaz de gerenciar conta, usuarios, convites e dados basicos.
- Portal do profissional com rotinas essenciais validadas.
- Portal do paciente com onboarding, formularios, historico e LGPD funcionando.
- Agenda, email e WhatsApp com fluxos confiaveis, observaveis e reprocessaveis.
- Billing/assinatura e limites de plano definidos.
- Monitoramento, backups, logs, alertas e runbooks operacionais ativos.
- Politicas LGPD, seguranca e termos de uso revisados.
- QA E2E de jornadas reais em staging.
- Deploy de producao com dominio, SSL, variaveis e banco separados de staging.

## Proximas fases propostas

### Bloco 0 - Governanca tecnica

- [x] Fase 94 - Preflight de producao.
  - Consolidar checklist de prontidao por area critica.
  - Criar validacao local padronizada para documentacao, backend e web.
  - Registrar gates de inicio e conclusao de fases.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-22.
  - Validacoes: `powershell -ExecutionPolicy Bypass -File .\validar-preflight.ps1 -DocsOnly`.
  - Saida entregue: `PREFLIGHT_PRODUCAO.md`, `validar-preflight.ps1`, `pnpm validate` e roadmap renumerado.

### Bloco A - Portal do cliente e administracao SaaS

- [x] Fase 95 - Perfis e permissoes finas para usuarios administrativos.
  - Separar capacidades de `Client`, `Professional` e `Collaborator`.
  - Criar matriz operacional clara para cliente, profissional, recepcao/assistente e admin interno.
  - Validar rotas backend/BFF/frontend por permissao, nao apenas por papel.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-22.
  - Validacoes: `pnpm --dir octaclin-backend exec jest permissoes.spec.ts guarda-permissoes.spec.ts servico-usuarios-cliente.spec.ts --runInBand`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-web test:authz`, `pnpm --dir octaclin-web typecheck`.
  - Saida entregue: testes de permissao, guard backend, BFF protegido, middleware por permissao e UI escondendo acoes indevidas.

- [x] Fase 96 - Configuracoes da conta do cliente.
  - Permitir editar nome da clinica, dados basicos, timezone, idioma e canais padrao.
  - Preparar configuracoes de marca simples: nome exibido, email remetente e identidade visual basica.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-22.
  - Validacoes: `pnpm --dir octaclin-backend exec jest servico-portal-cliente.spec.ts --runInBand`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-web typecheck`, `pnpm --dir octaclin-web test:authz`, `pnpm --dir octaclin-web exec playwright test tests/visual/portal-cliente.spec.mjs --reporter=list`.
  - Saida entregue: tela `Configuracoes`, endpoints backend/BFF seguros e persistencia em `tenant_configuracoes`.

- [x] Fase 97 - Perfil da empresa/consultoria e dados fiscais.
  - Adicionar dados de pessoa juridica/fisica, responsavel, endereco e contatos.
  - Preparar base para notas/recibos futuros, mesmo sem gateway fiscal imediato.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-22.
  - Validacoes: `pnpm --dir octaclin-backend exec jest servico-portal-cliente.spec.ts controlador-portal-cliente.spec.ts --runInBand`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-web typecheck`, `pnpm --dir octaclin-web test:authz`, `pnpm --dir octaclin-web exec playwright test tests/visual/portal-cliente.spec.mjs --reporter=list`.
  - Saida entregue: tela `Perfil fiscal`, endpoints backend/BFF seguros, persistencia por tenant e auditoria sem replicar documento em metadados.

- [x] Fase 98 - Convite, reenvio e revogacao com auditoria operacional completa.
  - Evoluir payload atual para tela de historico completo.
  - Exibir quem convidou, quem reenviou, quem revogou e quando.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-22.
  - Validacoes: `pnpm --dir octaclin-backend exec jest servico-usuarios-cliente.spec.ts controlador-portal-cliente.spec.ts --runInBand`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-web typecheck`, `pnpm --dir octaclin-web test:authz`, `pnpm --dir octaclin-web build`, `pnpm --dir octaclin-web exec playwright test tests/visual/portal-cliente.spec.mjs --reporter=list`.
  - Saida entregue: historico completo de convites por usuario, auditoria das acoes e exportacao CSV simples.

### Bloco B - Assinaturas, planos e limites

- [x] Fase 99 - Modelo de planos e limites SaaS.
  - Definir planos: gratuito/teste, profissional, clinica, enterprise.
  - Limites: usuarios, pacientes, envios WhatsApp/email, formularios, armazenamento.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-22.
  - Validacoes: `pnpm --dir octaclin-backend exec jest servico-portal-cliente.spec.ts --runInBand`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-web typecheck`, `pnpm --dir octaclin-web test:authz`, `pnpm --dir octaclin-web exec playwright test tests/visual/portal-cliente.spec.mjs --reporter=list`, `pnpm --dir octaclin-web build`.
  - Saida entregue: configuracao de plano por tenant, catalogo de planos, calculo de uso real, alertas, checagem backend de limite e resumo visual no portal do cliente.

- [x] Fase 100 - Tela de assinatura e uso no portal do cliente.
  - Melhorar a tela de assinatura com CTA de upgrade/downgrade e estados comerciais.
  - Preparar administracao manual de assinatura sem gateway definitivo.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-22.
  - Validacoes: `pnpm --dir octaclin-backend exec jest servico-portal-cliente.spec.ts controlador-portal-cliente.spec.ts --runInBand`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-web typecheck`, `pnpm --dir octaclin-web test:authz`, `pnpm --dir octaclin-web exec playwright test tests/visual/portal-cliente.spec.mjs --reporter=list`, `pnpm --dir octaclin-web build`.
  - Saida entregue: plano recomendado, CTAs de upgrade/revisao, endpoint backend/BFF, persistencia manual em `tenant_configuracoes` e auditoria.

- [x] Fase 101 - Integracao de pagamento sem custo inicial ou gateway definitivo.
  - Escolher estrategia: Stripe, Mercado Pago, Asaas ou controle manual inicial.
  - Para MVP, permitir assinatura manual administrativa se gateway atrasar.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-22.
  - Validacoes: `pnpm --dir octaclin-backend exec jest servico-operacoes.spec.ts servico-portal-cliente.spec.ts controlador-portal-cliente.spec.ts --runInBand`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-web typecheck`, `pnpm --dir octaclin-web test:authz`, `pnpm --dir octaclin-web build`, `pnpm --dir octaclin-web exec playwright test tests/visual/console-regression.spec.mjs -g "operacoes (LGPD|assinatura)" --project=desktop-chromium --project=mobile-chromium --reporter=list`, `powershell -ExecutionPolicy Bypass -File .\validar-preflight.ps1 -DocsOnly`.
  - Saida entregue: controle manual administrativo de assinatura via painel operacional, endpoints backend/BFF e encerramento da solicitacao comercial.

- [x] Fase 102 - Bloqueios suaves por inadimplencia/limite.
  - Alertas antes de bloquear.
  - Bloqueio de novas acoes sem impedir acesso a dados essenciais.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-22.
  - Validacoes: `pnpm --dir octaclin-backend exec jest servico-portal-cliente.spec.ts servico-usuarios-cliente.spec.ts servico-pacientes.spec.ts --runInBand`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-web typecheck`, `pnpm --dir octaclin-web test:authz`, `pnpm --dir octaclin-web build`, `pnpm --dir octaclin-web exec playwright test tests/visual/portal-cliente.spec.mjs --project=desktop-chromium --project=mobile-chromium --reporter=list`.
  - Saida entregue: bloqueios suaves para criacao de usuarios administrativos e pacientes, assinatura suspensa/cancelada bloqueando novas acoes e aviso no portal do cliente.

### Bloco C - Jornada do profissional e rotina clinica

- [x] Fase 103 - Dashboard inicial do profissional.
  - Resumo de agenda, pacientes recentes, formularios pendentes e mensagens.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-22.
  - Validacoes: `pnpm --dir octaclin-backend exec jest permissoes.spec.ts --runInBand`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-web test:authz`, `pnpm --dir octaclin-web typecheck`, `pnpm --dir octaclin-web exec playwright test tests/visual/console-regression.spec.mjs -g "dashboard profissional" --project=desktop-chromium --project=mobile-chromium --reporter=list`, `pnpm --dir octaclin-web build`, `pnpm --dir octaclin-backend build`.
  - Saida entregue: primeira tela util para atendimento diario, com indicadores e listas de agenda, pacientes, formularios e mensagens.

- [x] Fase 104 - Prontuario/linha do tempo do paciente para profissional.
  - Consolidar dados do paciente, formularios, respostas, mensagens e agenda.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-22.
  - Validacoes: `pnpm --dir octaclin-backend exec jest servico-pacientes.spec.ts --runInBand`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-web typecheck`, `pnpm --dir octaclin-web test:authz`, `pnpm --dir octaclin-web exec playwright test tests/visual/console-regression.spec.mjs -g "prontuario do paciente" --project=desktop-chromium --project=mobile-chromium --reporter=list`, `pnpm --dir octaclin-web build`, `pnpm --dir octaclin-backend build`.
  - Saida entregue: visao longitudinal para consultoria com dados cadastrais, resumo e linha do tempo de agenda, formularios, respostas e mensagens.

- [x] Fase 105 - Evolucoes/anotacoes clinicas.
  - Criar notas privadas do profissional com historico e auditoria.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-22.
  - Validacoes: `pnpm --dir octaclin-backend exec jest servico-pacientes.spec.ts --runInBand`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-web typecheck`, `pnpm --dir octaclin-web test:authz`, `pnpm --dir octaclin-web exec playwright test tests/visual/console-regression.spec.mjs -g "permite registrar evolucao clinica privada|exibe linha do tempo clinica consolidada" --project=desktop-chromium --project=mobile-chromium --reporter=list`, `pnpm --dir octaclin-web build`, `pnpm --dir octaclin-backend build`, `powershell -ExecutionPolicy Bypass -File .\validar-preflight.ps1 -DocsOnly`.
  - Saida entregue: registro privado de evolucao clinica no prontuario, conteudo criptografado, auditoria e linha do tempo atualizada.

- [x] Fase 106 - Planos de acompanhamento e tarefas do paciente.
  - Metas, tarefas, materiais e check-ins.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-22.
  - Validacoes: `pnpm --dir octaclin-backend exec jest servico-pacientes.spec.ts --runInBand`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-web typecheck`, `pnpm --dir octaclin-web test:authz`, `pnpm --dir octaclin-web exec playwright test tests/visual/console-regression.spec.mjs -g "permite prescrever tarefa de acompanhamento|permite registrar evolucao clinica privada|exibe linha do tempo clinica consolidada" --project=desktop-chromium --project=mobile-chromium --reporter=list`, `pnpm --dir octaclin-backend build`, `pnpm --dir octaclin-web build`.
  - Saida entregue: profissional consegue prescrever tarefas/metas/check-ins no prontuario, com resumo de pendencias, auditoria, criptografia da descricao e timeline atualizada.

- [x] Fase 107 - Biblioteca de materiais e envio ao paciente.
  - PDFs, links, orientacoes e materiais por categoria.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-22.
  - Validacoes: `pnpm --dir octaclin-backend exec jest servico-materiais.spec.ts servico-pacientes.spec.ts permissoes.spec.ts --runInBand`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-web typecheck`, `pnpm --dir octaclin-web test:authz`, `pnpm --dir octaclin-web exec playwright test tests/visual/console-regression.spec.mjs -g "permite criar material e enviar ao paciente|permite prescrever tarefa de acompanhamento|permite registrar evolucao clinica privada|exibe linha do tempo clinica consolidada" --project=desktop-chromium --project=mobile-chromium --reporter=list`.
  - Saida entregue: biblioteca tenant-aware de materiais reutilizaveis, envio ao paciente pelo prontuario, observacao criptografada, auditoria e base para visibilidade futura no portal do paciente.

### Bloco D - Agenda, comunicacoes e automacoes

- [x] Fase 108 - Agenda de producao.
  - Conflitos, remarcacao, cancelamento, recorrencia e disponibilidade.
  - Sincronizacao bidirecional minima com Google Calendar.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-22.
  - Validacoes: `pnpm --dir octaclin-backend test --runInBand servico-agenda.spec.ts servico-google-calendar.spec.ts`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-web typecheck`, `pnpm --dir octaclin-web exec playwright test tests/visual/console-regression.spec.mjs -g "permite remarcar e cancelar consulta agendada|agrega rotina diaria do profissional" --project=desktop-chromium --project=mobile-chromium --reporter=list`.
  - Saida entregue: conflitos locais por profissional, remarcacao, cancelamento, auditoria, historico no payload e sincronizacao OctaClin -> Google Calendar para criar/atualizar/cancelar eventos.
  - Observacao: recorrencia avancada e importacao inbound por `syncToken` seguem como aprofundamento futuro antes do go-live amplo.

- [x] Fase 109 - Templates aprovados e mapeamento Meta WhatsApp.
  - Mapear templates aprovados manualmente na Meta.
  - Criar configuracao no OctaClin para usar templates corretos por evento.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-22.
  - Validacoes: `pnpm --dir octaclin-backend test --runInBand servico-agenda.spec.ts servico-google-calendar.spec.ts`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-web typecheck`, `powershell -ExecutionPolicy Bypass -File .\validar-preflight.ps1 -DocsOnly`.
  - Saida entregue: cadastro de templates WhatsApp com evento, idioma e parametros, selecao automatica do template `agenda.consulta.agendada` e montagem de `components` para Meta.

- [x] Fase 110 - Automacoes de lembrete e confirmacao de consulta.
  - Lembretes por email/WhatsApp.
  - Confirmacao, cancelamento e reagendamento.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-22.
  - Validacoes: `pnpm --dir octaclin-backend test --runInBand servico-lembretes-agenda.spec.ts processador-lembretes-agenda.spec.ts servico-webhook-whatsapp.spec.ts servico-agenda.spec.ts`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-web typecheck`, `powershell -ExecutionPolicy Bypass -File .\validar-preflight.ps1 -DocsOnly`.
  - Saida entregue: lembrete automatico 24h por email/WhatsApp, cron por tenant ativo, logs em `notificacoes`/`payload.automacoes`, reprocessamento pelo outbox existente, confirmacao simples via resposta WhatsApp e status visivel na agenda.
  - Observacao: cancelamento e reagendamento por resposta livre ficam para fluxo assistido futuro, sem alterar agenda automaticamente nesta fase.

- [x] Fase 111 - Preferencias de comunicacao por paciente.
  - Opt-in/opt-out, canal preferido e horarios.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-22.
  - Validacoes: `pnpm --dir octaclin-backend test --runInBand servico-portal-paciente.spec.ts servico-lembretes-agenda.spec.ts processador-lembretes-agenda.spec.ts servico-agenda.spec.ts`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-web typecheck`, `pnpm --dir octaclin-web build`, `powershell -ExecutionPolicy Bypass -File .\validar-preflight.ps1 -DocsOnly`.
  - Saida entregue: portal do paciente edita preferencias de comunicacao, contato criptografado preserva canal preferido/horario, lembrete 24h respeita opt-in, canal preferido e janela permitida.

- [x] Fase 112 - Central de falhas de comunicacao.
  - Reprocessar falhas de email, WhatsApp, calendario e outbox.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-22.
  - Validacoes: `pnpm --dir octaclin-backend test --runInBand servico-operacoes.spec.ts`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-web typecheck`, `pnpm --dir octaclin-backend build`, `pnpm --dir octaclin-web build`, `cd octaclin-web; .\node_modules\.bin\playwright.cmd test tests/visual/console-regression.spec.mjs -g "operacoes LGPD" --project=desktop-chromium --reporter=list` com servidor Next temporario, `powershell -ExecutionPolicy Bypass -File .\validar-preflight.ps1 -DocsOnly`.
  - Saida entregue: central operacional consolidando falhas de mensagens, WhatsApp, email, Google Calendar e outbox, com filtros, resumo por canal e reprocessamento unificado.

### Bloco E - Portal do paciente pronto para clientes reais

- [x] Fase 113 - UX final do primeiro acesso do paciente.
  - Status: concluida em 2026-07-22.
  - Saida entregue: primeiro acesso com estados claros para link sem token, convite expirado e convite invalido, com acoes para solicitar novo acesso ou ir ao login.

- [x] Fase 114 - Area de tarefas e materiais no portal do paciente.
  - Status: concluida em 2026-07-22.
  - Saida entregue: portal do paciente exibe tarefas/metas ativas, materiais enviados, status, vencimentos, observacoes e links externos quando disponiveis.

- [x] Fase 115 - Check-ins e diario rapido de acompanhamento.
  - Status: concluida em 2026-07-23.
  - Saida entregue: paciente registra check-in rapido com humor, adesao, sintomas e observacoes; portal exibe diario recente e backend vincula automaticamente ao paciente logado.

- [x] Fase 116 - Notificacoes do paciente.
  - Status: concluida em 2026-07-23.
  - Saida entregue: portal do paciente exibe notificacoes pendentes e historico de comunicacoes por canal, status, evento, datas e erros quando existirem.

### Bloco F - LGPD, seguranca e compliance

- [x] Fase 117 - Politicas, termos e consentimentos versionados.
  - Status: concluida em 2026-07-23.
  - Saida entregue: primeiro acesso e portal do paciente registram termos de uso, politica de privacidade e consentimento LGPD como aceites separados, versionados e rastreaveis por perfil.

- [x] Fase 118 - Retencao e exclusao programada de dados.
  - Status: concluida em 2026-07-23.
  - Saida entregue: console operacional exibe politicas de retencao por tipo de dado, itens vencidos por corte temporal e permite programar retencao LGPD com protocolo auditavel sem exclusao fisica automatica.

- [x] Fase 119 - Exportacao LGPD completa por titular.
  - Status: concluida em 2026-07-23.
  - Saida entregue: portal do paciente gera pacote LGPD estruturado por titular, com perfil, consultas, formularios detalhados, comunicacoes, acompanhamento, trilha LGPD e hash SHA-256 de integridade.

- [x] Fase 120 - Hardening de secrets e variaveis.
  - Status: concluida em 2026-07-23.
  - Saida entregue: scanner local de secrets com teste, execucao no preflight, runbook de rotacao para Meta, Gmail, Google Calendar, OpenAI, Neon/Postgres, Upstash/Redis, JWT e criptografia.

- [x] Fase 121 - Rate limiting, lockout e protecoes anti-abuso.
  - Login, recuperacao de senha, convites e APIs sensiveis.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-23.
  - Validacoes: `pnpm --dir octaclin-backend exec jest src/modulos/auth/aplicacao/servico-protecao-abuso.spec.ts src/modulos/auth/aplicacao/servico-auth.spec.ts src/modulos/auth/aplicacao/servico-recuperacao-senha.spec.ts src/modulos/clientes/aplicacao/servico-usuarios-cliente.spec.ts --runInBand`, `pnpm --dir octaclin-backend typecheck`, `powershell -ExecutionPolicy Bypass -File .\validar-preflight.ps1 -DocsOnly`.
  - Saida entregue: servico anti-abuso em memoria, lockout de login por falha, throttle de recuperacao de senha antes de consulta sensivel e limite para criacao/reenvio de convites administrativos.
  - Observacao: migrar contadores para Redis/Upstash antes de producao multi-replica.

- [x] Fase 122 - Revisao de autorizacao multi-tenant.
  - Testes negativos para vazamento cross-tenant.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-23.
  - Validacoes: `pnpm --dir octaclin-backend test --runInBand src/modulos/pacientes/aplicacao/servico-pacientes.spec.ts src/modulos/comunicacoes/aplicacao/servico-comunicacoes.spec.ts`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-backend build`, `powershell -ExecutionPolicy Bypass -File .\validar-preflight.ps1 -DocsOnly`.
  - Saida entregue: testes negativos e bloqueios para impedir vinculo paciente-profissional cross-tenant e disparo de comunicacao para paciente de outro tenant.

### Bloco G - Observabilidade, operacao e suporte

- [x] Fase 123 - Monitoramento e healthchecks de producao.
  - Health detalhado para backend, banco, Redis, email, WhatsApp e Calendar.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-23.
  - Validacoes: `pnpm --dir octaclin-backend test --runInBand src/modulos/saude/servico-saude.spec.ts`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-backend build`, `powershell -ExecutionPolicy Bypass -File .\validar-preflight.ps1 -DocsOnly`.
  - Saida entregue: `/health` para liveness e `/health/detalhado` para readiness/diagnostico com checks de backend, banco, Redis, email, WhatsApp Meta e Google Calendar sem expor secrets.

- [x] Fase 124 - Logs estruturados e correlacao.
  - Request ID, tenant ID seguro, usuario e acao.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-23.
  - Validacoes: `pnpm --dir octaclin-backend test --runInBand src/infraestrutura/observabilidade/contexto-requisicao.spec.ts src/infraestrutura/observabilidade/middleware-correlacao.spec.ts src/infraestrutura/observabilidade/interceptor-log-requisicao.spec.ts src/infraestrutura/auditoria/servico-auditoria.spec.ts`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-backend build`, `npm run security:secrets`, `powershell -ExecutionPolicy Bypass -File .\validar-preflight.ps1 -DocsOnly`.
  - Saida entregue: request ID por requisicao, header `x-request-id` de resposta, logs HTTP estruturados com tenant/usuario quando autenticados, auditoria correlacionavel e sanitizacao para evitar PII em rota/query/mensagem de erro.

- [x] Fase 125 - Alertas operacionais.
  - Alertas para falha de deploy, queda de servico, filas paradas e falhas de integracao.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-23.
  - Validacoes: `pnpm --dir octaclin-backend test --runInBand src/modulos/operacoes/aplicacao/servico-operacoes.spec.ts src/modulos/operacoes/apresentacao/controlador-operacoes.spec.ts`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-web typecheck`, `pnpm --dir octaclin-backend build`, `pnpm --dir octaclin-web build`, `pnpm --dir octaclin-web exec playwright test tests/visual/console-regression.spec.mjs -g "operacoes LGPD" --project=desktop-chromium --reporter=list`, `npm run security:secrets`, `powershell -ExecutionPolicy Bypass -File .\validar-preflight.ps1 -DocsOnly`.
  - Saida entregue: endpoint `/operacoes/alertas`, BFF `/api/operacoes/alertas`, painel visual de alertas operacionais e regras para health critico/degradado, outbox atrasado, falhas de comunicacao e metadados de deploy em producao.

- [x] Fase 126 - Backups e restore testado.
  - Politica Neon/Postgres, periodicidade e teste real de restore.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-23.
  - Validacoes: `pnpm test:backup`, `pnpm security:secrets`, `powershell -ExecutionPolicy Bypass -File .\validar-preflight.ps1 -DocsOnly`.
  - Saida entregue: `RUNBOOK_BACKUP_RESTORE.md`, planejador seguro `scripts/backup-restore-plan.mjs`, teste `scripts/test-backup-restore-plan.mjs`, executor `validar-backup-restore.ps1`, `backups/` ignorado no Git e procedimento de restore em banco dedicado.
  - Observacao: a execucao operacional real foi aprovada posteriormente na Fase 158; manter teste semanal e antes de cada go-live relevante.

- [x] Fase 127 - Runbooks de suporte.
  - Login, convite, falha WhatsApp, falha email, falha agenda, recuperacao de senha.
  - Saida esperada: manual operacional para atendimento.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-23.
  - Validacoes: `pnpm test:suporte`, `pnpm security:secrets`, `powershell -ExecutionPolicy Bypass -File .\validar-preflight.ps1 -DocsOnly`.
  - Saida entregue: `RUNBOOK_SUPORTE.md`, teste documental `scripts/test-runbook-suporte.mjs`, script `pnpm test:suporte`, referencias nos runbooks/checklists e orientacao segura para triagem/escalonamento.

### Bloco H - QA, dados reais e go-live

- [x] Fase 128 - Suite E2E de jornadas criticas.
  - Cliente cria usuario, profissional cria paciente, paciente acessa portal, consulta agenda e comunicacao dispara.
  - Saida esperada: Playwright/API cobrindo jornada real.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-23.
  - Validacoes: `pnpm test:e2e:criticas`, `pnpm security:secrets`, `powershell -ExecutionPolicy Bypass -File .\validar-preflight.ps1 -DocsOnly`.
  - Saida entregue: suite Playwright `jornadas-criticas.spec.mjs` e validador `validar-jornadas-criticas.ps1` cobrindo convite administrativo, criacao de paciente, agendamento com email/WhatsApp/Google Calendar e portal do paciente com notificacoes/plano.

- [x] Fase 129 - Staging com dados realistas.
  - Criar massa de dados sem PII real.
  - Saida esperada: ambiente para demonstracao e QA.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-23.
  - Validacoes: `pnpm test:staging-fixtures`, `pnpm --dir octaclin-backend typecheck`, `pnpm security:secrets`, `powershell -ExecutionPolicy Bypass -File .\validar-preflight.ps1 -DocsOnly`.
  - Saida entregue: fixture `staging-fixtures.json`, seed `seed-staging.ts`, runbook `RUNBOOK_STAGING_DADOS.md` e comandos `pnpm test:staging-fixtures`/`pnpm seed:staging`.
  - Observacao: aplicacao no Neon staging exige `DATABASE_URL` de staging e nao foi executada nesta sessao.

- [x] Fase 130 - Piloto interno controlado.
  - Criar a estrutura operacional para o piloto: runbook, controle de acompanhamento, criterios de sucesso/bloqueio e processo de aceite.
  - Commit: registrado no historico Git desta fase.
  - Data: 2026-07-23.
  - Validacoes: `pnpm test:piloto`, `pnpm security:secrets`, `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-backend test --runInBand` (204 testes), `pnpm --dir octaclin-web typecheck`, `pnpm --dir octaclin-web test:authz`, `powershell -ExecutionPolicy Bypass -File .\validar-preflight.ps1 -DocsOnly`.
  - Saida entregue: `RUNBOOK_PILOTO_INTERNO.md`, `PILOTO_INTERNO_CONTROLE.md`, validador `scripts/test-piloto-interno.mjs`, comando `pnpm test:piloto`, conexao com `CHECKLIST_GO_LIVE.md`/`PREFLIGHT_PRODUCAO.md`/`TESTES_E_VALIDACOES.md`, e rodada 1 do piloto executada e aprovada (5 bugs reais encontrados e corrigidos: BUG-001 a BUG-005, incluindo escopo de dados por profissional responsavel aplicado em pacientes, agenda, gamificacao, profissionais, questionarios, materiais, comunicacoes e automacoes).
  - Observacao: aceite do piloto registrado em `PILOTO_INTERNO_CONTROLE.md` (aprovado por `octavioomarostica@gmail.com` em 2026-07-23). Fase 131 liberada para iniciar.

- [x] Fase 131 - Producao isolada de staging.
  - Banco, Redis, Render service/env, dominio e secrets separados.
  - Saida esperada: ambiente de producao independente.
  - Status: aceita em 2026-07-26. Banco Neon, Redis Upstash e os servicos Render de producao estao isolados e em live; credenciais expostas foram rotacionadas, ambiente/banco auditados sem staging e runtime revalidado.
  - Ressalva: Google Calendar continua degradado pelo callback OAuth da Fase 136, sem bloquear o isolamento de producao aceito nesta fase.

- [x] Fase 132 - Dominio, SSL e identidade de envio. [SUBSTITUIDA]
  - Dominio oficial, remetente, SPF/DKIM/DMARC quando aplicavel.
  - Saida esperada: comunicacoes confiaveis e marca consistente.
  - Status: preparacao iniciada sem dominio. Nao configurar DNS, SPF, DKIM ou
    DMARC ate existir um dominio oficial; manter as URLs Render temporarias e
    preparar a decisao de dominio, hospedagem DNS e provedor/remetente.
  - Reclassificada em 2026-08-13: o escopo executavel passou integralmente para
    a Fase 225, que permanece como gate canonico e evita duas fases abertas para
    a mesma entrega.

- [x] Fase 133 - Checklist juridico/comercial para clientes.
  - Termos, politica, contrato de consultoria, suporte e SLA basico.
  - Saida entregue: pacote documental, minuta contratual, rascunho de politica,
    mapa inicial de papeis LGPD, SLA e checklist de onboarding.
  - Validacoes: `pnpm test:juridico-comercial` e `pnpm validate:docs`.
  - Observacao: revisao juridica, identidade empresarial e publicacao final
    continuam obrigatorias em `CHECKLIST_GO_LIVE.md`; esta fase nao autoriza
    convidar clientes reais isoladamente.

- [x] Fase 134 - Go-live assistido. [SUBSTITUIDA]
  - Ativar primeiros clientes reais.
  - Monitorar logs, mensagens, agenda e suporte diariamente.
  - Saida esperada: OctaClin em producao acompanhada.
  - Reclassificada em 2026-08-13: operacao de lancamento e primeiro piloto
    assistido passaram para as Fases 232 e 233.

- [x] Fase 135 - Pos-go-live e melhoria continua. [RECLASSIFICADA]
  - Coletar feedback, priorizar bugs, acompanhar custos e performance.
  - Saida esperada: backlog de evolucao pos-producao.
  - Reclassificada em 2026-08-13 como processo continuo apos a Fase 233, e nao
    como fase finita que possa bloquear o roadmap.

### Bloco I - Melhorias adicionais (nao bloqueiam go-live)

- [x] Fase 136 - Sincronizacao em tempo real com a Google Agenda pessoal do profissional.
  - Cada profissional conecta a propria conta Google via OAuth; mudancas
    feitas direto na Google Agenda pessoal (remarcar/cancelar consulta,
    criar compromisso pessoal) refletem no OctaClin quase em tempo real via
    notificacao push do Google, complementando o fluxo outbound que ja
    existe. Fecha o debito tecnico registrado na Fase 108.
  - Escopo adicional, decidido pelo usuario em 2026-07-24 fora da ordem
    sequencial de go-live (nao bloqueia nem depende das Fases 132-135).
  - Design aprovado via skill `brainstorming` em 2026-07-24; implementado via
    `superpowers:subagent-driven-development` em 2026-07-25.
  - Commits de fechamento: `5e1c33a` (onda final da revisao) e `701ed6b`
    (configuracao segura de producao), sobre a base funcional `7762537`; ver
    `fase-136-sincronizacao-google-agenda-profissional.md` para o historico
    completo de commits e os achados corrigidos.
  - Segunda onda de correcao (2026-07-26), apos revisao final de todo o
    branch: 2 Critical + 7 Important, mais 3 Important de segunda ordem
    encontrados pela propria revisao final - todos corrigidos, commits
    `4ec4825`..`fc2c3b7`.
  - Data: 2026-07-26.
  - Validacoes: `pnpm --dir octaclin-backend typecheck`, `pnpm --dir
    octaclin-backend test --runInBand` (47 suites/242 testes), `pnpm --dir
    octaclin-web typecheck`, `pnpm --dir octaclin-web build`, `pnpm
    --dir octaclin-web smoke:ui`, `smoke:e2e:bff`, `smoke:visual` (58 testes),
    `pnpm security:secrets`, `validar-preflight.ps1 -DocsOnly` e GitHub Actions
    verde para backend, web, mobile, IA e demo local smoke.
  - Pendente para habilitacao produtiva: cadastrar `GOOGLE_CALENDAR_CLIENT_ID`,
    `GOOGLE_CALENDAR_CLIENT_SECRET`, `OCTACLIN_BACKEND_URL` e
    `OCTACLIN_WEB_URL` no backend Render; registrar
    `https://octaclin-backend-producao.onrender.com/agenda/google/callback`
    no Google Cloud Console; validar uma conexao OAuth ponta-a-ponta com um
    profissional real. O callback tem fallback seguro para
    `RENDER_EXTERNAL_URL` e o health aceita OAuth individual sem refresh token
    global; ver `fase-136-sincronizacao-google-agenda-profissional.md`.

### Bloco J - Melhoria continua e qualidade de engenharia

- [x] Fase 143 - Onboarding de profissionais por convite.
  - O convite `Professional` cria, na mesma transacao, o usuario, o perfil
    clinico e o token de primeiro acesso.
  - Nome obrigatorio; registro profissional e especialidade opcionais.
  - Saida entregue: profissional convidado entra com vinculo pronto para
    agenda, escopo de dados e Google Calendar; colaboradores permanecem no
    fluxo administrativo existente.
  - Validacoes: teste unitario do convite, typecheck backend/web, suite
    completa backend, build web, preflight documental e scanner de secrets.
  - Ressalva: convites Professional anteriores nao sao retroativamente
    vinculados por ausencia de nome clinico confiavel; ver
    `fase-143-onboarding-profissionais.md`.

- [x] Fase 144 - Agendamento publico por solicitacao.
  - Link publico permite solicitar horario sem reservar a agenda de imediato;
    a aprovacao manual segue pelo painel interno da agenda.
  - O profissional precisa selecionar explicitamente um paciente existente para
    aprovar; a solicitacao publica so vira consulta, Google Calendar e
    notificacoes depois da criacao normal da agenda.
  - O token bruto do link nunca e persistido. Em sessao nova, a URL copiavel so
    reaparece apos rotacao confirmada.
  - Data: 2026-07-27.
  - Validacoes: `pnpm --dir octaclin-backend test --runInBand` (52 suites/273 testes), `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-web lint`, `pnpm --dir octaclin-web typecheck`, `pnpm --dir octaclin-web build`, `pnpm --dir octaclin-web test:e2e:criticas` (8 testes), `pnpm security:secrets`, `powershell -ExecutionPolicy Bypass -File .\validar-preflight.ps1 -DocsOnly`.
  - Saida entregue: `fase-144-agendamento-publico-solicitacao.md` e regressao Playwright cobrindo solicitacao publica, aprovacao interna obrigando paciente explicito e reflexo da consulta/notificacoes no portal.

- [x] Fase 137 - Gate de qualidade do frontend.
  - ESLint nao interativo com regras estritas do Next.js, correcoes de tipos e
    inclusao do lint no CI web.
  - Data: 2026-07-26.
  - Validacoes: `pnpm --dir octaclin-web lint`, `pnpm --dir octaclin-web typecheck`, `pnpm --dir octaclin-web test:authz` e `pnpm --dir octaclin-web build`.
  - Saida entregue: configuracao ESLint, 18 erros de lint removidos, contratos
    de rotas/notificacoes mais tipados e CI impedindo novas regressoes estaticas.

- [x] Fase 138 - Atualizacao controlada de dependencias vulneraveis.
  - Corrigir vulnerabilidades de producao em `multer`, `lodash`, `typeorm` e
    `postcss`; planejar a migracao major do Next.js separadamente, com testes
    visuais e de autenticacao completos.
  - Saida esperada: inventario de risco, lockfiles atualizados e validacao
    integral sem upgrade massivo nao revisado.
  - Status: concluida em 2026-07-26. NestJS foi atualizado para 11.1.28 e
    TypeORM para 1.1.0; a auditoria de producao do backend caiu de 6 altas,
    9 moderadas e 1 baixa para zero vulnerabilidades. A migracao major do
    Next.js permanece fase separada por risco de frontend.

- [x] Fase 139 - Fortalecimento de contratos de dominio e fronteiras BFF.
  - Reduzir `any` residual, normalizar DTOs compartilhados e cobrir limites de
    erro nos BFFs criticos.
  - Saida esperada: menor risco de regressao em agenda, pacientes, portal e
    comunicacoes.
  - Status: concluida em 2026-07-26. Removidos os `any` de producao do backend:
    contratos de notificacao da agenda e gerenciador transacional de convites
    agora sao tipados. A fronteira BFF foi revisada: `requisitarBackendAutenticado`
    centraliza sessao, renovacao, indisponibilidade de rede e HTML indevido em
    resposta JSON 502; as rotas continuam delegando a esse contrato unico.
  - Validacoes: backend 47 suites/244 testes, typecheck/build; web lint,
    typecheck, `test:authz` e build.

- [x] Fase 140 - Cobertura de confiabilidade e regressao.
  - Priorizar testes negativos para autorizacao, tenant, operacoes e falhas de
    integracao; definir metas de cobertura por modulo de risco.
  - Saida esperada: matriz rastreavel de risco, testes focados e sinais de CI
    para regressao critica.
  - Status: concluida em 2026-07-26. Criada matriz de riscos/testes com
    validador `pnpm test:confiabilidade`, cobrindo isolamento multi-tenant,
    autenticacao/autorizacao, BFF/sessao, integracoes, portal clinico e
    operacoes. A suite existente ja contem cenarios negativos para os riscos
    prioritarios e agora esta rastreada por comando e gate.

- [x] Fase 141 - Migracao major do TypeORM e eliminacao de dependencia transitiva vulneravel.
  - Avaliar e executar o codemod oficial do TypeORM 0.3 para 1.x em branch
    isolado, removendo a cadeia `typeorm -> glob -> brace-expansion` que ainda
    aparece na auditoria de producao.
  - Status: concluida em 2026-07-26. TypeORM 1.1.0 aplicado com codemod
    oficial sem transformacoes pendentes, `dotenv/config` explicito para o
    datasource CLI e `migration:run --help` validado sem tocar em banco.
  - Saida entregue: audit de producao do backend sem vulnerabilidades, build,
    typecheck e 47 suites/244 testes aprovados.

- [x] Fase 142 - Migracao controlada do Next.js e remediacao de vulnerabilidades web.
  - Next.js 15.5.22 com React 18.3.1, codemod oficial de APIs dinamicas,
    `typedRoutes` estavel e limite de output tracing explicito.
  - Parametros dinamicos e `searchParams` passaram a usar o contrato assincrono;
    gate `pnpm --dir octaclin-web test:next15` impede regressoes.
  - Overrides de `postcss` 8.5.23 e `sharp` 0.35.3 zeraram a auditoria de
    producao do frontend. `sharp` foi autorizado explicitamente na politica
    restritiva de scripts do pnpm.
  - Historico: o shim temporario `UnsafeUnwrappedCookies` era pendencia da
    migracao para Next.js 16/React 19. A Fase 245 concluiu Next.js 16; o shim
    segue para reavaliacao em migracao dedicada para React 19.

- [x] Fase 145 - Painel clinico do profissional e desmarcamento/cancelamento distintos.
  - Painel clinico diario por profissional (rotina do dia, sem retorno 30/60/90+,
    risco alto prioritario, tarefas vencidas, formularios pendentes, solicitacoes
    publicas e comunicacoes em alerta), com acoes rapidas auditadas via
    `origem: dashboard_clinico`. `SuperAdmin` pode selecionar profissional em
    contexto (auditado); nenhum outro papel acessa dados de terceiro.
  - `cancelada` continua o unico desfecho terminal da agenda; o historico da
    consulta passou a registrar a origem (`profissional`, `paciente` ou
    `google`), que decide a comunicacao: cancelamento pelo profissional notifica
    o paciente por e-mail/WhatsApp conforme preferencia; desmarcamento pelo
    paciente (portal, sessao autenticada, nunca id vindo do navegador) libera o
    horario, cancela o evento Google uma unica vez e cria um alerta
    operacional sem PHI para o profissional responsavel, sem notificar o
    proprio paciente; cancelamento originado no Google nao gera novo envio.
  - Status: concluida em 2026-07-27. Tasks 1-4 (painel clinico, formularios,
    resumo agregado, BFF/UI) e Task 5 (desmarcamento/cancelamento, commit
    `22e161b`) aprovadas por revisao SDD.
  - Validacoes: `pnpm --dir octaclin-backend typecheck` e `test --runInBand`
    (59 suites/318 testes), `pnpm --dir octaclin-web typecheck`, `lint`,
    `build`, `test:authz` e `test:e2e:criticas` (10 jornadas, desktop/mobile).
  - Pendencia: nenhuma dependencia externa (credencial/dominio/OAuth) para esta
    fase; `desconectar()` do Google Calendar segue sem limpar o canal de watch
    (debito ja registrado na Fase 136, nao reintroduzido nem agravado aqui).

- [x] Fase 147 - Foco visivel explicito nos inputs crus da agenda.
  - Endereça de forma explicita o achado da Fase 146: os 4 inputs nativos de
    `painel-agenda.tsx` (checkbox de notificacoes, nova data/hora, nova
    duracao, novo local) ganharam a mesma classe `focus-visible:outline...`
    ja usada em `portal-shell.tsx`/`modal.tsx`, em vez de depender apenas da
    regra global `:focus-visible` trazida incidentalmente pela Fase 144.
  - Escopo unico: `octaclin-web/components/agenda/painel-agenda.tsx`. Nenhuma
    logica, rota ou dado alterado.
  - Data: 2026-07-27.
  - Validacoes: `pnpm --dir octaclin-web typecheck`, `pnpm --dir octaclin-web lint`, `pnpm --dir octaclin-web test:a11y` (10 passed).
  - Saida entregue: `fase-147-foco-visivel-inputs-agenda.md`.
  - Observacao: os componentes compartilhados `Campo`, `AreaTexto`, `Selecao`
    e `Botao` ainda nao tem classe `focus-visible` propria e continuam
    dependendo da regra global; nao fazia parte do achado desta fase.

- [x] Fase 148 - Foco visivel proprio nos componentes compartilhados de formulario/botao.
  - `Campo`, `AreaTexto`, `Selecao` (`components/ui/campo.tsx`) e `Botao`
    (`components/ui/botao.tsx`) passam a ter a mesma classe
    `focus-visible:outline...` da Fase 147, em vez de depender so da regra
    global. Esses 4 componentes sao usados em 23 arquivos/37 imports do
    `octaclin-web`.
  - Data: 2026-07-27.
  - Validacoes: `pnpm --dir octaclin-web typecheck`, `lint`, `build`, `test:a11y` (10 passed), `pnpm --dir octaclin-web exec playwright test tests/visual/console-regression.spec.mjs --project=desktop-chromium --reporter=list` (21 passed).
  - Saida entregue: `fase-148-foco-visivel-componentes-compartilhados.md`.

- [x] Fase 149 - Limpeza do canal de watch do Google Calendar ao desconectar.
  - Fecha o debito das Fases 136/145: `desconectar()` agora chama
    `pararCanalWatch` (tolerante a falha, so loga warning) e remove o
    registro de `GoogleCanalWatchOrm` antes de limpar os campos locais,
    em vez de so limpar o estado local sem avisar o Google.
  - Escopo: `servico-conexao-google-calendar.ts` + teste. Sem mudanca de
    assinatura publica.
  - Data: 2026-07-27.
  - Validacoes: `pnpm --dir octaclin-backend typecheck`, `test --runInBand` (59 suites/321 testes), `pnpm --dir octaclin-backend build`.
  - Saida entregue: `fase-149-limpeza-canal-watch-google-calendar.md`.
  - Observacao: recorrencia avancada e importacao inbound por `syncToken`
    (tambem citadas na Fase 136) continuam pendentes, fora do escopo desta
    fase.

- [x] Fase 154 - Hardening de seguranca OAuth e bootstrap.
  - OAuth Google exige segredo HMAC dedicado e forte; producao recusa
    configuracao parcial e o bootstrap administrativo exige chave AES.
  - Data: 2026-07-29. Saida: `fase-154-hardening-seguranca-oauth.md`.

- [x] Fase 155 - RLS dos canais de watch Google Calendar.
  - `google_canais_watch` recebeu RLS forcado; webhook e worker resolvem o
    tenant pelo identificador de canal antes da leitura.
    - Validacoes da release: 29 testes focados, typecheck, build e scanner de
      secrets aprovados.
    - Aceite operacional: cinco migrations Google aplicadas no banco usado
      pelo backend; RLS/`FORCE RLS` e policy de tenant confirmados pelo papel
      de aplicacao, com health `200` e login invalido `401`.
  - Data: 2026-07-29. Saida: `fase-155-rls-canais-watch-google.md`.

- [x] Fase 157 - Papel PostgreSQL restrito.
  - Staging e producao usam logins de aplicacao sem `BYPASSRLS`; a validacao
    operacional confirmou health, login controlado e isolamento RLS.
  - Data: 2026-07-29. Registro operacional mantido no runbook privado.

- [x] Fase 158 - Restore real em banco dedicado.
  - Dump custom da producao validado com 481 itens e restaurado em
    `octaclin_restore_fase158`, sem escrita na origem.
  - O restore exclui apenas `timescaledb`, extensao gerenciada pelo Neon;
    13 tabelas criticas, 54 politicas RLS e 2 usuarios autenticaveis foram
    equivalentes entre origem e destino.
  - Saida entregue: `fase-158-restore-real-banco-dedicado.md` e
    `scripts/executar-restore-dedicado.ps1`; dump temporario removido.

- [x] Fase 159 - Revisao juridico-operacional preparatoria.
  - Feita revisao documental frente a LGPD e orientacoes publicas da ANPD;
    evidencias tecnicas, bloqueadores e aceite externo ficaram rastreaveis.
  - Saida entregue: Termo de Uso, Anexo de Tratamento de Dados e
    `REVISAO_JURIDICO_OPERACIONAL_FASE_159.md`, alem do reforco das minutas,
    onboarding e teste documental.
  - Pendencia inegociavel: aprovacao por advogado, identidade empresarial,
    encarregado/canal, bases legais, suboperadores/transferencias e publicacao
    final em dominio oficial.

- [x] Fase 160 - Redesenho UX/UI e especificacao Penpot.
  - Fonte de verdade visual criada no Penpot para sistema visual, portais,
    agenda, console clinico, gestao, comunicacoes e modulos avancados.
  - A especificacao preserva dados sinteticos, foco visivel, responsividade e
    a regra de nao expor score clinico no portal do paciente.
  - Data: 2026-07-30. Saida: `fase-160-redesenho-ux-penpot.md`.

- [x] Fase 161 - Base visual e navegacao compartilhada.
  - Console agrupado em Clinica, Relacionamento e Administracao; controles
    compartilhados com alvo de toque de 44 px e portal do paciente sem score
    de risco clinico.
  - Data: 2026-07-30. Saida: `fase-161-base-visual-navegacao.md`.

- [x] Fase 162 - Portal do paciente orientado a prioridades.
  - Resumo reorganizado em proxima acao, proxima consulta e plano em andamento,
    usando apenas dados ja disponiveis no portal.
  - Data: 2026-07-30. Saida: `fase-162-portal-paciente-prioridades.md`.

- [x] Fase 163 - Navegacao mobile do portal do paciente.
  - Barra inferior com os cinco destinos essenciais no celular; abas completas preservadas no desktop.
  - Data: 2026-07-30. Saida: `fase-163-navegacao-mobile-portal.md`.

- [x] Fase 164 - Etapas do agendamento publico.
  - Fluxo publico explicita escolha de horario e envio de solicitacao, sem antecipar confirmacao.
  - Data: 2026-07-30. Saida: `fase-164-etapas-agendamento-publico.md`.

- [x] Fase 165 - Progresso do formulario publico.
  - Exibe progresso das perguntas obrigatorias sem alterar contrato ou envio.
  - Data: 2026-07-30. Saida: `fase-165-progresso-formulario-publico.md`.

- [x] Fase 166 - Painel clinico para leitura diaria.
  - Indicadores agrupados e controles de rotina com toque/foco consistentes.
  - Data: 2026-07-30. Saida: `fase-166-painel-clinico-leitura-diaria.md`.

- [x] Fase 167 - Agenda interna visual.
  - Grade semanal por profissional, horarios ocupados e Google tratado como
    integracao opcional; a agenda interna continua ativa sem conexao externa.
  - Data: 2026-07-30. Saida: `fase-167-agenda-interna-visual.md`.

- [x] Fase 168 - Acesso comercial e onboarding.
  - Login e recuperacao solicitam apenas email/senha e email,
    respectivamente; API e tenant sao resolvidos pelo BFF.
  - Primeiro acesso por convite e aceites legais continuam sendo o onboarding
    oficial ja validado para pacientes e profissionais.
  - Implementacao local, publicacao e validacao em producao concluidas em
    2026-07-30.
  - Render web configurado com backend de producao e tenant `octaclin-admin`;
    deploy `5558a4d` Live e smoke do BFF aprovado.
  - Saida: `fase-168-acesso-comercial-onboarding.md`.

- [x] Fase 169 - Disponibilidade e feed completo da agenda.
  - Filtrar o feed por periodo/profissional e retornar projecao minima.
  - Exibir bloqueios Google como `Indisponivel`, sem detalhes privados.
  - Criar bloqueios internos manuais para intervalos, reunioes e ferias.
  - Adicionar visoes de dia e mes sem drag-and-drop nesta etapa.
  - Data: 2026-07-30. Saida: `fase-169-disponibilidade-feed-agenda.md`.
  - Commit: `25811de`, `5bfec09`.
  - Validacao de producao: migrations 1002 a 1004 e 1006 alinhadas no Neon;
    bloqueio interno confirmado e web em live com acao de liberar horario.

- [x] Fase 170 - Integridade historica de formularios.
  - Guardar versao e snapshot da estrutura em cada envio.
  - Renderizar respostas antigas pelo snapshot imutavel.
  - Data: 2026-07-30. Saida: `fase-170-integridade-historica-formularios.md`.
  - Validacoes: Jest de questionarios/datasource, typecheck e build do backend.
  - Producao: migration `1720000001007` aplicada e registrada no Neon;
    backend publicado pelo Render no commit `ceffdce`.

- [x] Fase 171 - Biblioteca de perguntas reutilizaveis.
  - Busca, categoria, chave clinica estavel e inclusao em questionarios.
  - Persistir visibilidade sem introduzir motor condicional ainda.
  - Data: 2026-07-30. Saida: `fase-171-biblioteca-perguntas-reutilizaveis.md`.
  - Validacoes: Jest de questionarios/datasource, typecheck e build de backend/web.
  - Producao: migration `1720000001008` aplicada e registrada no Neon;
    backend e web publicados pelo Render no commit `af7d337`.

- [x] Fase 172 - Check-ins recorrentes por paciente.
  - Vincular o agendamento do questionario ao paciente escolhido.
  - Evitar disparo automatico para todos os pacientes ativos do tenant.
  - Data: 2026-07-30. Saida: `fase-172-checkins-recorrentes-paciente.md`.
  - Validacoes: Jest de questionarios/datasource, typecheck e build de backend/web.
  - Producao: migration `1720000001009` aplicada e registrada no Neon; backend
    e web publicados pelo Render no commit `56bc06d`.

- [x] Fase 173 - Matriz longitudinal de respostas.
  - Filtros por paciente, periodo, questionario e categoria.
  - Comparar indicadores estaveis e calcular delta apenas para metricas
    numericamente comparaveis.
  - Data: 2026-07-30. Saida: `fase-173-matriz-longitudinal-respostas.md`.
  - Validacoes: Jest de questionarios/controlador, typecheck e build de backend/web.
  - Producao: sem migration; backend e web publicados pelo Render no commit
    `b34113f`, com health checks `200`.

- [x] Fase 174 - Check-ins consolidados no prontuario.
  - Unificar a leitura dos formularios e do diario rapido sem migracao
    prematura dos dois armazenamentos existentes.
  - Data: 2026-07-30. Saida: `fase-174-checkins-consolidados-prontuario.md`.
  - Validacoes: Jest de pacientes/controlador, typecheck e build de backend/web.
  - Producao: sem migration; backend e web publicados pelo Render no commit
    `0eb4d43`, com health checks `200`.

- [x] Fase 175 - Separacao UX do modulo de formularios.
  - Dividir Biblioteca, Montagem/Preview, Distribuicao e Respostas.
  - Reutilizar os endpoints e componentes atuais antes de criar novos.
  - Data: 2026-07-30. Saida: `fase-175-separacao-ux-formularios.md`.
  - Validacoes: BFF de revisao, preview, typecheck e build da web.
  - Producao: sem migration; backend e web publicados pelo Render no commit
    `84bbbef`, com health checks `200`.

## Roadmap UX/UI canonico apos a Fase 175

As Fases 168 e 169 ja foram usadas para acesso comercial e disponibilidade da
agenda. As Fases 170 a 175 tambem ja foram concluidas com os escopos registrados
acima. Este bloco preserva essa numeracao e registra o proximo ciclo sem
renumerar ou reinterpretar entregas ja publicadas. A validacao ponta a ponta
abaixo precede o redesenho transversal porque confirma o ciclo clinico ja
publicado antes de ampliar a superficie de mudancas visuais.

- [x] Fase 176 - Validacao ponta a ponta de formularios e check-ins.
  - Validar o ciclo de montar formulario, reutilizar biblioteca, distribuir,
    responder como paciente, analisar respostas e matriz longitudinal.
  - Confirmar a entrada correspondente no prontuario, em desktop e celular,
    corrigindo somente defeitos comprovados durante a jornada.
  - Correcao confirmada: BFF autenticado passou a aguardar `cookies()` no
    Next.js 15, eliminando falha de sessao nas rotas de agenda e demais rotas
    autenticadas que usam a mesma fronteira.
  - Validacoes: 43 testes backend, 22 testes BFF/autorizacao, 3 testes de
    preview e 10 jornadas criticas Playwright (desktop/mobile), alem de
    `test:next15`, typecheck e build da web.
  - Data: 2026-07-30. Saida: `fase-176-validacao-ponta-a-ponta-formularios-checkins.md`.
  - Producao: web publicada no commit `9e6f227`; `/health` retornou `200`.

- [x] Fase 177 - Qualidade transversal e componentes compartilhados.
  - Consolidar campos, selects, textareas, badges, tabs, feedback, modais e
    estados de carregamento, vazio, erro, sucesso e permissao negada.
  - Validar foco, teclado, contraste, leitores de tela e responsividade antes
    de redesenhar telas maiores.
  - Entregue: campos com estados invalido/desabilitado, feedback semantico de
    sucesso/carregamento/permissao e abas reutilizaveis com setas, Home e End.
  - O editor de formularios passou a usar as primitivas de feedback e abas.
  - Validacoes: typecheck, preview de questionarios, `test:next15`, 10 testes
    Playwright de acessibilidade em desktop/mobile e build da web.
  - Data: 2026-07-30. Saida: `fase-177-qualidade-transversal-componentes.md`.
  - Producao: web publicada no commit `ebd7887`; `/health` retornou `200`.

- [x] Fase 178 - Agenda profissional completa.
  - Evoluir as visoes existentes de dia, semana, mes e lista com contexto
    operacional, painel lateral ou modal para criacao e edicao e conflitos
    visiveis.
  - Incluir acoes rapidas para concluir, reagendar, falta, cancelar ou liberar
    horario, preservando agenda interna sem exigir Google Agenda.
  - Entregue: a lista foi adicionada as visoes internas; horarios ocupados
    abrem detalhes e remarcacao em modal; desfechos clinicos usam confirmacao
    acessivel e o cancelamento explicita a liberacao do horario interno.
  - Validacoes: quatro cenarios Playwright de agenda em desktop/mobile,
    typecheck, 10 cenarios de acessibilidade, 22 testes de autorizacao e build
    da web.
  - Data: 2026-07-30. Saida: `fase-178-agenda-profissional-completa.md`.
  - Producao: web publicada no commit `b0e3144`; `/health` retornou `200`.

- [x] Fase 179 - Lista de pacientes.
  - Criar busca central, filtros salvos, risco, responsavel, ultima consulta e
    proxima acao; manter cadastro fora da tabela principal.
  - Tornar linhas acionaveis no desktop e a lista adequada ao celular.
  - Entregue: resumo de ultima consulta concluida e proxima consulta no retorno
    protegido; busca, filtros por risco/responsavel/situacao e atalhos de
    prioridade; tabela desktop e lista mobile com acoes diretas.
  - Validacoes: 17 testes do servico de pacientes, dois cenarios Playwright da
    lista em desktop/mobile, typecheck de backend/web, 10 cenarios de
    acessibilidade, 22 testes de autorizacao e build da web.
  - Data: 2026-07-30. Saida: `fase-179-lista-pacientes.md`.
  - Producao: backend e web publicados no commit `0dcb17a`; ambos os health
    checks retornaram `200`.

- [x] Fase 180 - Prontuario clinico.
  - Aplicar cabecalho persistente com paciente, situacao e acoes rapidas.
  - Organizar resumo, evolucoes, plano, formularios, mensagens, materiais e
    historico, incluindo a linha de cuidado e menos informacao simultanea.
  - Entregue: cabecalho clinico fixo, comandos rapidos, abas acessiveis e
    linha de cuidado compacta; os contextos filtram a mesma linha do tempo sem
    duplicar dados ou endpoints.
  - Validacoes: oito cenarios Playwright do prontuario em desktop/mobile,
    typecheck, 10 cenarios de acessibilidade, 22 testes de autorizacao e build
    da web.
  - Data: 2026-07-30. Saida: `fase-180-prontuario-clinico.md`.
  - Producao: web publicada no commit `a0b3f1a`; `/health` retornou `200`.

- [x] Fase 181 - Portal completo do paciente.
  - Organizar consulta, plano, check-ins, tarefas, materiais, formularios,
    mensagens e privacidade por tarefas claras e linguagem nao tecnica.
  - Nunca expor score ou classificacao de risco clinico ao paciente.
  - Entregue: navegacao por tarefas no desktop e celular para agenda,
    check-ins, plano, formularios, mensagens, perfil e privacidade.
  - Validacoes: quatro cenarios Playwright do portal em desktop/mobile,
    typecheck, acessibilidade, autorizacao e build aprovados.
  - Data: 2026-07-30. Saida: `fase-181-portal-completo-paciente.md`.
  - Producao: web publicada no commit `9549a50`; `/health` retornou `200` em
    2026-07-31.

- [x] Fase 182 - Agendamento e formularios publicos.
  - Aplicar identidade da clinica, fuso horario, indisponibilidade, escolha de
    data/horario no celular e resumo final da solicitacao.
  - Evoluir rascunho e retomada de formularios somente quando o backend
    suportar a persistencia segura.
  - Entregue: fuso explicito, selecao anunciada e resumo honesto de solicitacao;
    a falha de envio do formulario nao descarta respostas preenchidas.
  - Limite: a API ainda nao oferece identidade visual de clinica nem rascunho
    persistente seguro; ambos permanecem fora deste incremento.
  - Validacoes: quatro cenarios Playwright desktop/mobile, typecheck e build.
  - Data: 2026-07-31. Saida: `fase-182-agendamento-formularios-publicos.md`.
  - Producao: publicacao acionada pelo Render no commit `c869591`; health check
    do artefato atualizado deve ser confirmado apos o deploy.

- [x] Fase 183 - Editor de formularios completo.
  - Evoluir a separacao ja entregue na Fase 175 com estrutura, edicao, preview,
    distribuicao e respostas claramente independentes.
  - Adicionar preview simultaneo, reordenacao acessivel, versao publicada,
    rascunho e alteracoes pendentes.
  - Entregue: versao e estado do formulario visiveis; alteracoes pendentes de
    formulario e pergunta diferenciadas; foco visivel no controle de
    reordenacao por teclado; preview mantido durante a edicao.
  - Validacoes: tres testes de preview, typecheck e build da web.
  - Data: 2026-07-31. Saida: `fase-183-editor-formularios-completo.md`.
  - Producao: publicacao acionada pelo Render no commit `edb2391`; health check
    do artefato atualizado deve ser confirmado apos o deploy.

- [x] Fase 184 - Central de comunicacoes.
  - Estruturar lista de conversas, conversa ativa e contexto do paciente.
  - Incluir filtros por canal, responsavel, pendencia e falha, templates,
    respostas rapidas, entrega e navegacao progressiva no celular.
  - Entregue: inbox com contexto, status de entrega, templates e notas; busca e
    filtros de entrada, acompanhamento e falha.
  - Data: 2026-07-31. Saida: `fase-184-central-comunicacoes.md`.
  - Producao: deploy acionado pelo Render no commit `72e6d18`.

- [x] Fase 185 - Profissionais, permissoes e integracoes.
  - Exibir diretorio de profissionais, situacao do acesso e permissoes por
    capacidade, sem jargao tecnico.
  - Mostrar Google Agenda por profissional e restringir troca de painel ao
    SuperAdmin, de forma identificavel.
  - Entregue: capacidade de gerenciar equipe explicitada, ID interno removido e
    situacao Google por profissional exclusiva ao SuperAdmin.
  - Validacoes: typecheck backend e web.
  - Data: 2026-07-31. Saida: `fase-185-profissionais-permissoes-integracoes.md`.

- [x] Fase 186 - Conta, assinatura e ativacao do cliente.
  - Separar conta, equipe, assinatura, uso, configuracoes e dados fiscais.
  - Explicar limites, consumo e proximos passos sem exibir IDs ou detalhes
    internos no fluxo comercial.
  - Validacoes: typecheck da web. Data: 2026-07-31.
  - Saida: `fase-186-conta-assinatura-ativacao.md`; deploy acionado pelo Render
    no commit `0954847`.

- [x] Fase 187 - Modulos avancados.
  - Reorganizar automacoes, IA, operacoes mobile, gamificacao e operacoes
    administrativas como fluxos de produto, com revisao humana para IA.
  - Validacoes: typecheck da web. Data: 2026-07-31.
  - Saida: `fase-187-modulos-avancados.md`; deploy acionado pelo Render no
    commit `43d59df`.

- [x] Fase 188 - Validacao de usabilidade.
  - Exercitar primeiro acesso, novo paciente, agendamento, prontuario,
    formulario e comunicacao com dados sinteticos.
  - Registrar screenshots desktop/mobile e corrigir dificuldades observadas.
  - Validacoes: 10 jornadas criticas, 10 testes de acessibilidade e 22 testes
    de autorizacao/BFF. Saida: `fase-188-validacao-usabilidade.md`.

- [~] Fase 189 - Consolidacao visual no Penpot e rollout progressivo. [EXTERNA]
  - Atualizar o sistema de design e o mapeamento entre componentes Penpot e
    frontend.
  - Registrar permissoes e comportamentos definitivos e liberar telas por
    etapas em producao.
  - Consolidacao local: `fase-189-consolidacao-visual-rollout.md`; falta
    gravacao no Penpot quando o MCP de escrita estiver disponivel.

- [x] Fase 190 - Arquitetura de navegacao e sistema visual definitivo.
  - Reorganizar o console em Clinica, Relacionamento, Gestao e SuperAdmin,
    removendo IA, Mobile e Gamificacao da navegacao principal quando nao forem
    jornadas autonomas de uso diario.
  - Evoluir o shell compartilhado com contexto da clinica e do profissional,
    acoes rapidas, notificacoes, perfil e comportamento responsivo previsivel.
  - Consolidar tokens, tipografia, densidade, paineis laterais, menus,
    tooltips, skeletons, feedback e estados de permissao sem criar um segundo
    sistema de componentes.
  - Preservar Figtree/Noto Sans, alvos de toque de 44 px, foco visivel e a
    paleta semantica; usar a Linha de cuidado como assinatura visual funcional.
  - Aceite: navegacao por permissao validada em desktop e celular, componentes
    compartilhados documentados e nenhuma regressao nos gates de autorizacao,
    acessibilidade e jornadas criticas.
  - Entregue: menu diario reorganizado, modulos avancados fora da navegacao
    principal, contexto da sessao, atalhos por permissao, menu de conta,
    skeleton compartilhado e estado ativo consistente.
  - Validacoes: contrato visual, typecheck, 48 cenarios Playwright do console,
    10 de acessibilidade, 22 de autorizacao/BFF e build de producao.
  - Data: 2026-07-31. Saida:
    `fase-190-arquitetura-navegacao-sistema-visual.md`. Implementacao:
    `e371ae0`.

- [x] Fase 191 - Acesso e ativacao do usuario.
  - Unificar login, recuperacao de senha e primeiro acesso em um shell de
    autenticacao consistente, sem API, tenant ou detalhes internos.
  - Adicionar exibicao de senha, aviso de Caps Lock, tratamento de token
    expirado e ativacao orientada por etapas para senha, dados e aceites.
  - Manter o login objetivo e operacional, sem transformar a tela em pagina de
    marketing ou transmitir credenciais para destinos externos.
  - Aceite: fluxos de sucesso, erro, expiracao e retorno ao login cobertos em
    desktop e celular, com teclado e leitores de tela.
  - Status: concluida em 2026-07-31. `AuthShell` unificou as 4 rotas;
    `CampoSenha` adicionou mostrar/ocultar senha e aviso de Caps Lock;
    `classificarFalhaToken`/`EstadoFalhaToken` unificaram o tratamento de link
    expirado/invalido entre recuperacao de senha e primeiro acesso; primeiro
    acesso passou a ter 2 etapas (senha, aceites) com foco movido por
    leitor de tela a cada transicao. Etapa de "dados" nao criada por falta de
    contrato de backend com campos coletaveis nesse ponto (ver
    `fase-191-acesso-ativacao-usuario.md`).
  - Data: 2026-07-31. Saida: `fase-191-acesso-ativacao-usuario.md`.
  - Validacoes: `pnpm --dir octaclin-web typecheck`, `lint`, Playwright
    (`acesso-ativacao.spec.mjs`, `primeiro-acesso-paciente.spec.mjs`,
    `acessibilidade.spec.mjs` = 28 testes; `jornadas-criticas.spec.mjs` = 10
    testes), `test:authz` (22 verificacoes), `build`, `security:secrets`,
    `validar-preflight.ps1 -DocsOnly`. Revisao de seguranca focada (agente
    `ecc:security-reviewer`, opus): sem achado confirmado introduzido por esta
    fase.

- [x] Fase 192 - Centro clinico diario e agenda profissional.
  - Reorganizar o dashboard em Agora, Proximos e Pendentes, priorizando fila
    clinica e acoes rapidas antes de indicadores agregados.
  - Tornar o calendario a superficie principal da agenda; mover criacao e
    edicao para painel lateral ou modal e manter dia, semana, mes e lista.
  - Exibir conflitos, bloqueios, solicitacoes publicas, integracao Google e
    notificacoes no contexto sem tornar o Google obrigatorio.
  - Preservar concluir, reagendar, falta, cancelar e liberar horario, com
    confirmacao e sincronizacao apenas quando configurada.
  - Aceite: jornadas completas de criar, editar, bloquear, liberar, concluir,
    faltar e cancelar validadas em desktop e celular.
  - Status: concluida em 2026-07-31. Dashboard reagrupado em Agora/Proximos/
    Pendentes (indicadores agregados movidos para o final); criacao de
    consulta virou modal ("Nova consulta"); edicao duplicada na lista
    consolidada num botao "Gerenciar consulta" que abre o modal ja usado pelo
    calendario; liberar horario reservado ganhou confirmacao. Corrigido de
    quebra um bug real de mobile no componente `Modal` compartilhado (sem
    scroll/max-height, formulario ficava inacessivel em tela curta).
  - Data: 2026-07-31. Saida: `fase-192-centro-clinico-agenda-profissional.md`.
  - Validacoes: `pnpm --dir octaclin-web typecheck`, `lint`, `build`,
    Playwright (`jornadas-criticas`, `console-regression`, `acessibilidade` =
    68 testes), `test:authz` (22 verificacoes), `security:secrets`,
    `validar-preflight.ps1 -DocsOnly`. Sem mudanca de backend nesta fase.

- [x] Fase 193 - Pacientes e prontuario orientados a conduta.
  - Evoluir a lista com busca dominante, filtros realmente persistidos,
    cadastro em painel lateral, risco, responsavel e proxima acao.
  - Refinar o prontuario com cabecalho persistente, conduta atual, timeline
    filtravel, Linha de cuidado e protecao contra perda de evolucao em edicao.
  - Manter resumo, evolucoes, plano, formularios, mensagens, materiais e
    historico separados, reduzindo cartoes e informacao simultanea.
  - Aceite: novo paciente, busca, filtro, agendamento de retorno, evolucao,
    tarefa e consulta ao historico cobertos por testes de jornada e permissao.
  - Status: concluida em 2026-07-31. Risco/responsavel/proxima acao,
    cabecalho persistente, Linha de cuidado e abas ja vinham das Fases
    179/180. Novo nesta fase: filtros da lista sincronizados na URL,
    cadastro/edicao de paciente em modal, protecao contra perda de evolucao
    (beforeunload + confirmacao ao trocar de aba/sair), e correcao dos
    atalhos `#novo-paciente`/`#novo-agendamento` do dashboard que tinham
    parado de funcionar apos as Fases 190/192.
  - Data: 2026-07-31. Saida: `fase-193-pacientes-prontuario-conduta.md`.
  - Validacoes: `pnpm --dir octaclin-web typecheck`, `lint`, `build`,
    Playwright (`jornadas-criticas`, `console-regression`, `acessibilidade` =
    68 testes), `test:authz` (22 verificacoes), `security:secrets`,
    `validar-preflight.ps1 -DocsOnly`.

- [x] Fase 194 - Formularios, editor e leitura longitudinal.
  - Separar o modulo em Formularios, Editor, Biblioteca, Distribuicoes e
    Respostas, reduzindo responsabilidades do componente atual.
  - Organizar o editor com estrutura, edicao e preview simultaneo; preservar
    versoes, rascunho, publicacao, reordenacao por teclado e aviso de alteracao
    nao salva.
  - Substituir regra cron exposta por configuracao de recorrencia em linguagem
    comum e manter o contrato tecnico encapsulado.
  - Priorizar leitura clinica, comparacao longitudinal e revisao nas respostas,
    sem duplicar dados do prontuario.
  - Aceite: montar, publicar, distribuir, responder, revisar e comparar um
    formulario de ponta a ponta em desktop e celular.
  - Status: concluida em 2026-08-01. `EditorQuestionario` (1593 linhas, ~35
    `useState`) virou container de ~60 linhas: estado extraido para o hook
    `useWorkspaceQuestionarios`, UI dividida em `AreaFormularios`,
    `AreaEditor`, `AreaBiblioteca`, `AreaDistribuicao`, `AreaRespostas`.
    Preview do paciente passou a ser simultaneo (3 colunas, sem toggle).
    Cron cru substituido por `SeletorRecorrencia` em linguagem comum
    (frequencia/dia da semana/horario), sem mudar o contrato do backend.
    Corrigida a guarda de alteracoes nao salvas, que so tinha um banner de
    texto sem `beforeunload`/confirmacao real (mesmo padrao da Fase 193).
    Versao, leitura clinica e matriz longitudinal ja estavam prontas e so
    foram realocadas.
  - Data: 2026-08-01. Saida:
    `fase-194-formularios-editor-leitura-longitudinal.md`.
  - Validacoes: `pnpm --dir octaclin-web typecheck`, `lint`, `build`,
    Playwright novo (`questionarios-editor.spec.mjs` = 6 testes),
    `test:questionarios-revisao:bff`, `test:questionarios-preview`,
    `test:authz` (22 verificacoes), Playwright de regressao
    (`jornadas-criticas`, `console-regression`, `acessibilidade` = 68
    testes), `security:secrets`.

- [x] Fase 195 - Portal do paciente e jornadas publicas.
  - Reduzir a pagina inicial do portal a proxima consulta, proxima acao e
    progresso do plano, substituindo excesso de cartoes por areas orientadas a
    tarefa e navegacao inferior no celular.
  - Refinar agenda, check-ins, tarefas, materiais, formularios, mensagens,
    perfil e privacidade com linguagem simples e sem risco clinico exposto.
  - Aplicar identidade configuravel da clinica, servico, local, fuso horario e
    resumo final no agendamento publico quando a API oferecer esses dados.
  - Implementar rascunho e retomada de formulario somente com persistencia
    segura no backend; nao simular continuidade entre dispositivos.
  - Aceite: portal, desmarcacao, solicitacao publica e formulario publico
    validados com dados sinteticos em desktop e celular.
  - Status: concluida em 2026-08-01 nos blocos 195A, 195B e 195C. Portal
    dividido em nove rotas com bootstrap unico; agendamento publico com
    identidade, fuso e confirmacao; formulario publico com rascunho
    versionado no backend, retomada, validacao estrutural, limite de abuso e
    limpeza ao responder ou expirar.
  - Data: 2026-08-01. Saida:
    `fase-195-portal-paciente-jornadas-publicas.md`.
  - Validacoes: backend 64 suites/351 testes, typechecks, lint, build, authz
    (23), Next dinamico (50), Playwright desktop/mobile (14), acessibilidade
    do portal (2), `security:secrets` e `test:confiabilidade`.

- [x] Fase 196 - Comunicacoes, equipe e conta do cliente.
  - Estruturar comunicacoes em conversas, mensagem ativa e contexto do
    paciente; mover canais e templates para configuracoes administrativas.
  - Separar profissionais em diretorio, acesso, permissoes, disponibilidade e
    integracoes, mantendo troca de contexto exclusiva do SuperAdmin.
  - Dividir o portal comercial em ativacao, assinatura, consumo, equipe,
    configuracoes, marca, integracoes e perfil fiscal.
  - Aceite: responder conversa, tratar falha, convidar usuario, ajustar
    permissao e compreender plano/limites sem IDs ou jargao tecnico.
  - Status: concluida em 2026-08-01. Comunicacoes foram separadas em
    conversas, nova mensagem e configuracoes com nova tentativa por mensagem
    falha e erro tecnico oculto. Profissionais foram separados em diretorio,
    disponibilidade e integracoes; arquivar agora revoga o acesso. A conta
    comercial foi dividida em oito areas e ganhou ajuste auditado de papel com
    revogacao de sessoes antigas.
  - Data: 2026-08-01. Saida:
    `fase-196-comunicacoes-equipe-conta.md`.
  - Validacoes: backend 65 suites/358 testes, lint, typechecks, builds,
    autorizacao/BFF (23), Next dinamico (50), Playwright desktop/mobile (12),
    acessibilidade da conta (2), `security:secrets` e
    `test:confiabilidade`.

- [x] Fase 197 - Racionalizacao dos modulos avancados.
  - Integrar IA aos fluxos clinicos e de comunicacao, com origem, limitacoes e
    decisao obrigatoria de aceitar, editar ou rejeitar a sugestao.
  - Transformar Automacoes em modelos e regras descritas como Quando/Fazer,
    com simulacao e historico antes da ativacao.
  - Absorver operacoes mobile tecnicas na area administrativa e manter
    Gamificacao opcional, priorizando metas individuais e adesao; comunidade e
    ranking permanecem desativados por padrao ate validacao de produto.
  - Reorganizar Operacoes, exclusiva do SuperAdmin, em Saude, Incidentes,
    Comunicacoes, LGPD, Auditoria e Filas com detalhes progressivos.
  - Aceite: nenhum modulo tecnico sem uso recorrente ocupa a navegacao
    principal; IA nunca executa conduta sem revisao humana registrada.
  - Status: concluida, validada localmente e publicada na PR #10 em 2026-08-01. Sugestoes de IA
    agora informam fonte/limitacoes e ficam pendentes ate aceitar, editar ou
    rejeitar; automacoes nascem como rascunho e exigem simulacao persistida;
    Mobile foi absorvido por Operacoes com escopo por papel; Gamificacao virou
    opt-in com comunidade/ranking desligados; e Operacoes foi dividida nas seis
    areas planejadas.
  - Data: 2026-08-01. Saida:
    `fase-197-racionalizacao-modulos-avancados.md`.
  - Validacoes: backend 69 suites/395 testes, lint, typechecks, builds,
    autorizacao/BFF (23), Next dinamico (53), Playwright da fase em desktop e
    celular (6), smoke BFF real, testes Python da IA (2), `security:secrets` e
    `test:confiabilidade`.
  - Operacao: migrations `1011` e `1012` devem ser aplicadas antes do primeiro
    deploy da fase quando a execucao automatica estiver desabilitada.

- [x] Fase 198 - Validacao final de usabilidade e consolidacao visual.
  - Executar jornadas completas com profissional, administrador e paciente
    usando dados sinteticos, incluindo primeiro acesso, agenda, prontuario,
    formulario, comunicacao, equipe e conta.
  - Capturar screenshots Playwright em desktop e celular, validar contraste,
    teclado, foco, leitores de tela, estados vazios, erro, sucesso e permissao.
  - Atualizar Penpot, mapeamento de componentes e documentacao com o resultado
    implementado, registrando divergencias deliberadas entre desenho e codigo.
  - Liberar o redesenho progressivamente em producao, com health checks,
    observabilidade e plano de reversao por incremento.
  - Aceite: gates funcionais, visuais, acessibilidade, autorizacao e build
    aprovados; checklist, resumo de fases e documento individual atualizados.
  - Status: concluida por aceite do usuario em 2026-08-02. Os resultados
    tecnicos permanecem rastreados nas Fases 191 a 197; este aceite nao
    registra execucoes adicionais de testes.
  - Saida: `fase-198-validacao-usabilidade-consolidacao-visual.md`.

- [x] Fase 199 - Busca, filtros e paginacao server-side.
  - Implementar busca sobre PII cifrada com indice cego de tokens/prefixos,
    filtros no backend e paginacao real para pacientes, profissionais e
    formularios.
  - Aceite: 500 pacientes sinteticos pesquisaveis em menos de 1s, sem vazamento
    entre tenants ou profissionais; migration e backfill reversiveis.
  - Concluida em 2026-08-02: codigo e banco de integracao aprovados; 503
    pacientes reindexados e busca pos-backfill em 133,7 ms, isolada por
    profissional. Em producao, a migration `1013` foi aplicada e o backfill
    atualizou 1 paciente; a repeticao idempotente atualizou 0.

- [x] Fase 200 - Upload seguro e anexos clinicos.
  - Escolher o provedor de objetos, usar URL pre-assinada curta e confirmar o
    objeto no backend antes de contabilizar ou exibir o anexo.
  - Aceite: metadados do cliente nao alteram cota; anexos respeitam escopo,
    auditoria, retencao e exclusao.
  - Concluida em 2026-08-02: implementacao local, jornadas desktop/mobile e
    migration `1014` validadas; bucket privado Backblaze B2, CORS, lifecycle e
    smoke S3 real aprovados. PR `#13`, CI e deploy de backend/web no merge
    `369fffc` aprovados, com health `200`. O defeito de compatibilidade visto no
    primeiro smoke foi corrigido pelo PR `#14`, merge `9e2478b`; prontuario e
    formulario publico passaram em producao, com exclusao dos dados sinteticos.
    A migration foi confirmada em producao e aplicada no banco de integracao
    `octaclin_test_fase150b`, cujo historico terminou com 27 de 27 migrations.
  - Saida: `fase-200-upload-seguro-anexos-clinicos.md`.

- [ ] Fase 201 - Confiabilidade dos processadores em multiplas instancias.
  - Consolidar infraestrutura de filas/agendadores, separar papeis web/worker
    e aplicar idempotencia e deduplicacao persistentes.
  - Aceite: duas instancias concorrentes produzem no maximo um efeito externo
    por evento; nao escalar o backend antes deste gate.
  - Codigo e testes concluidos em 2026-08-02. A auditoria de 2026-08-19, feita
    antes do rollout, achou um furo aberto depois daquela data: o recall de
    inatividade (Fase 205) roda por `@Cron`, le candidatos, envia e so entao
    registra, entao duas instancias mandariam o mesmo recall ao mesmo paciente.
    Corrigido em `6f7f5b2` com trava de rodada por `(rotulo, tenant)` no
    `executarPorTenantAtivo`, que cobre os seis processadores agendados de uma
    vez, por advisory lock e sem migration.
  - Falta executar o rollout Render documentado em
    `fase-201-confiabilidade-processadores-multiplas-instancias.md` e registrar
    uma entrega sintetica unica antes de marcar como concluida.

- [x] Fase 202 - Sistema visual: tokens, tipografia e elevacao.
  - Consolidar tokens semanticos, hierarquia tipografica, foco, espacamento,
    elevacao e estados visuais sem criar um segundo design system.
  - Concluida em 2026-08-02; ver `fase-202-sistema-visual-tokens-tipografia-elevacao.md`.
    Lint, typecheck, build, gate de acessibilidade (10/10) e regressao do
    portal do cliente (8/8) aprovados.

- [x] Fase 203 - Componentes compartilhados e fim dos sistemas paralelos.
  - Reusar primitives existentes e consolidar aviso, status, avatar, tooltip,
    menu, cabecalho de secao e metricas; eliminar confirmacoes nativas.
  - Concluida em 2026-08-03 (2 rodadas): zero `window.confirm` no repo,
    botoes ad hoc migrados para `classesBotao`, `Aviso`/`Metrica` adotados
    nos pontos citados, tooltips migrados para `Dica`. Ver
    `fase-203-componentes-compartilhados-fim-sistemas-paralelos.md`. Ficam
    como debito tecnico de baixo risco (nao bloqueiam producao): linhas de
    1000+ caracteres de `painel-dashboard.tsx` e adocao ampla de
    `CabecalhoSecao` nas demais telas.

- [x] Fase 204 - Data fetching, resiliencia e code splitting.
  - Cancelar requisicoes obsoletas, adicionar loading/error boundaries e
    carregar apenas as secoes necessarias das rotas extensas.
  - Concluida (escopo de resiliencia) em 2026-08-03 (2 rodadas): hook
    `useRequisicaoCancelavel` criado e validado com teste de race condition;
    aplicado em todo loader com risco real de sobreposicao de requisicoes —
    `portal-cliente.tsx` (5 loaders), `agenda-semanal.tsx` (feed),
    `painel-operacoes.tsx` (9 loaders / 7 endpoints) e `portal-paciente.tsx`
    (detalhe de formulario). `error.tsx`/`loading.tsx` na raiz, 2 Suspense
    com fallback nulo corrigidos, 2 estados derivados movidos para render.
    Ficam fora de escopo (nao tem risco de corrida ou exigem refactor maior):
    next/dynamic no portal do paciente (precisa extrair 9 subcomponentes
    antes), Server Components para cliente/operacoes,
    `painel-comunicacoes.tsx`/`portal-contexto.tsx` (fetch unico no mount,
    sem re-trigger). Ver `fase-204-data-fetching-resiliencia-code-splitting.md`.

- [x] Fase 205 - Recall automatico de retorno.
  - Adicionar gatilho de inatividade ao motor de automacoes, respeitando
    profissional responsavel, opt-in, simulacao e limite de frequencia.
  - Concluida em 2026-08-03: gatilho `paciente.inativo` no motor existente,
    com dominio puro de selecao (`recall-inatividade.ts`), servico de
    simulacao/envio, cron diario e rota `POST /automacoes/recall/simulacoes`.
    Simulacao lista os pacientes que seriam contatados e o motivo de cada
    exclusao. Teto contra spam: intervalo minimo entre recalls (padrao 30
    dias) e limite por rodada (padrao 25, maximo 200), presos em faixa no
    servidor. Leitura de preferencias de comunicacao extraida para
    `comunicacoes/dominio/preferencias-comunicacao.ts`, compartilhada com os
    lembretes de agenda. Revisoes `ecc:silent-failure-hunter` (3 achados
    corrigidos, incluindo um critico de furo no teto de frequencia) e
    `ecc:security-reviewer` (sem achados criticos/altos) executadas.
    Rodada extra fechou o achado de timeout: `rodada-por-tenant.ts` novo
    isola falha e aplica timeout por tenant nos 5 crons do backend — dois
    deles (`processador-agendamentos`, `processador-outbox-comunicacoes`) nao
    tinham isolamento nenhum e abortavam a rodada inteira na primeira excecao.
    457 testes de backend, 84 de regressao visual e a11y 10/10 aprovados. Ver
    `fase-205-recall-automatico-retorno.md`.

- [x] Fase 206 - Teleconsulta por link na consulta.
  - Adicionar modalidade e link externo seguro, reutilizando agenda,
    lembretes, comunicacoes e portal; nao construir video proprio.
  - Concluida em 2026-08-04: `agenda_consultas` ganhou `modalidade`
    (`presencial`/`online`) e `link_teleconsulta`, com CHECK no banco travando
    a invariante de que consulta presencial nunca guarda link. Dominio puro
    `agenda/dominio/teleconsulta.ts` aceita so `https` e libera o link ao
    paciente apenas de 1h antes ate 30min depois do fim, nunca em consulta
    cancelada ou encerrada — fora da janela o campo nem sai do backend. Link
    entra na confirmacao, no lembrete de 24h (payload e texto, inclusive como
    parametro de template WhatsApp) e na descricao do evento Google do
    profissional; nao entra em log, auditoria nem mensagem de cancelamento.
    Painel da agenda troca o campo Local por Link da sala conforme a
    modalidade, com copia rapida no card e no modal; portal mostra "Entrar na
    consulta" so na janela valida. Decisao de nao construir video proprio
    registrada como ADR-020 em `DECISOES_ARQUITETURA.md`. Revisao
    `ecc:security-reviewer`: sem achado critico; um alto corrigido — a rota de
    desmarcar do portal devolvia o DTO completo do console ao paciente (link
    cru fora da janela, contatos e ids do Google no `payload`), agora devolve
    so `{ id, status }`. 475 testes de backend e 136 de regressao visual/a11y
    aprovados. Ver `fase-206-teleconsulta-por-link.md`.

- [x] Fase 207 - Antropometria e evolucao de medidas.
  - Modelar avaliacoes seriadas, protocolos registrados e visualizacao
    longitudinal acessivel no prontuario e portal.
  - Concluida em 2026-08-05, em duas rodadas. Dominio
    `pacientes/dominio/antropometria.ts` com 5 protocolos de composicao
    corporal (Pollock 3 e 7 dobras, Faulkner, Guedes, Siri), IMC com corte por
    faixa etaria, RCQ e circunferencia de cintura. Tabela
    `avaliacoes_antropometricas` append-only com RLS: o calculo acontece uma vez
    na gravacao e vai criptografado junto do protocolo, da formula, do sexo e da
    idade usados, entao ler o historico nunca recalcula. Aba de antropometria no
    prontuario revela so as dobras que o protocolo exige para o sexo informado.
    Grafico `components/ui/grafico-evolucao.tsx` em SVG inline, **sem
    dependencia nova**, com tabela alternativa e navegacao por teclado; portal do
    paciente ganhou a curva de peso, so peso e data.
  - Serie unica com seletor de metrica, decidido pelo validador da skill
    `dataviz`: a paleta categorica dos tokens da Fase 202 **reprova** no teste de
    daltonismo (`sucesso` x `alerta` com dE 4,7 sob protanopia). Serie unica
    tambem elimina o eixo duplo que peso e percentual exigiriam.
  - Revisao `ecc:healthcare-reviewer`: coeficientes e sitios de dobra de todos os
    protocolos conferidos contra as publicacoes originais, todos corretos. Dois
    achados criticos corrigidos nas bordas: Pollock invertia acima do vertice da
    quadratica (mais gordura medida devolvia menos percentual, em obesidade
    grave) e o limiar "moderado" de RCQ nao existia na OMS 2008 e estava citado
    como se fosse.
  - Corrigido vazamento anterior a esta fase: `scoreRisco` ia no payload do
    portal do paciente, contra a regra da Fase 161. O teste existente afirmava o
    score como esperado; foi invertido para guardar a regra.
  - 515 testes de backend e 138 de regressao visual/a11y aprovados. Ver
    `fase-207-antropometria-evolucao-medidas.md`.

- [x] Fase 208 - Documentos clinicos gerados.
  - Gerar declaracoes e relatorios auditados com identidade da clinica,
    impressao/PDF e entrega pelos canais existentes.
  - Concluida em 2026-08-05. Dominio `pacientes/dominio/documentos-clinicos.ts`
    com dois tipos (declaracao de comparecimento e relatorio de alta), modelo
    padrao em codigo e override por tenant em `tenant_configuracoes` — sem tabela
    de modelos e sem seed, entao clinica nova emite no primeiro dia. Variavel
    desconhecida no modelo do tenant e erro de salvamento, nao aviso: modelo com
    typo sairia com buraco no lugar do nome e so o paciente descobriria.
  - Tabela `documentos_emitidos` append-only com RLS forcada, corpo e cabecalho
    criptografados. Guarda o texto **renderizado**, nao modelo mais variaveis:
    modelo editado depois nao reescreve documento que ja esta na mao de terceiro.
    Duas invariantes no banco — declaracao exige `consulta_id`, e indice unico
    parcial impede duas declaracoes vivas para a mesma consulta.
  - Declaracao so sai de consulta `concluida` (criterio de aceite), auditoria em
    toda rota **inclusive na leitura**, e impressao por `@media print` sem
    nenhuma biblioteca de PDF.
  - Atestado ficou de fora de proposito: e ato privativo de medico e o produto
    atende tambem nutricionista, psicologo e educador fisico.
  - Revisao `ecc:healthcare-reviewer`: tres achados altos corrigidos. Documento
    podia sair sem nome nem registro de conselho do profissional, e o unico aviso
    tinha a classe `nao-imprimir` — nao saia na folha. Relatorio de alta somava
    consultas e metas de **todos** os profissionais, contando a quem recebe o
    papel que o paciente tambem e atendido por outra especialidade. E a alta
    podia sair sob o registro de um profissional escrita por outro; agora exige
    que quem emite seja o creditado, e profissional arquivado nao assina.
  - Revisao `ecc:security-reviewer`: isolamento por tenant e por profissional,
    RLS e ausencia de IDOR confirmados. Corrigido na origem um defeito
    compartilhado — o adaptador SMTP reexpandia variaveis sobre texto ja
    renderizado, entao paciente chamado `{{destino}}` receberia o proprio e-mail
    no lugar do nome; **a agenda usava o mesmo caminho** e um nome contendo
    `{{linkTeleconsulta}}` vazaria o link da sala. Valor de variavel passou a ser
    escapado no corpo HTML, e `emitidoPor` deixou de escapar do DTO.
  - Seguimento ja entregue, em commit separado: `mensagens_notificacao` ganhou
    `conteudo_criptografado`. Texto, assunto, nomes, parametros de template
    WhatsApp e link de teleconsulta sairam do jsonb em claro; ficou no `payload`
    so o que a infra roteia e o que o webhook consulta em SQL. A divisao usa
    **allowlist do que fica em claro**, entao campo novo e criptografado por
    padrao. Alcance maior que a fase: confirmacao e lembrete de consulta ja
    gravavam nome e texto em claro, e a mensagem recebida gravava o que o
    paciente escreveu. Dois testes afirmavam o vazamento como esperado e foram
    invertidos. `destino`/`remetente` seguem em claro (casamento por contato
    depende deles) e linhas antigas nao foram cifradas — coluna nulavel, leitura
    cai no payload em claro.
  - 555 testes de backend e 140 de regressao visual/a11y aprovados. Ver
    `fase-208-documentos-clinicos-gerados.md`.

- [x] Fase 209 - Financeiro da consulta e pacote de sessoes.
  - Registrar valores, pagamentos, recibos, recebimentos e pacotes opcionais;
    manter gateway e NFS-e fora deste MVP.
  - Concluida em 2026-08-05. Dinheiro e **inteiro em centavos em todo lugar**
    (`agenda/dominio/financeiro-consulta.ts`); nao existe casa decimal
    atravessando servico, banco ou HTTP, porque `0.1 + 0.2` fecharia o mes errado
    por centavos inexplicaveis. Valor fracionado, negativo ou acima do teto e
    recusado, nao arredondado.
  - Migration `1720000001019` poe duas invariantes no banco: `"pago" exige
    pago_em` (e vice-versa), porque pago sem data nao fecha conciliacao; e
    consulta de pacote com valor proprio e proibida, porque faria o mesmo
    atendimento entrar duas vezes no total do mes. `pacotes_sessao` nasce com RLS
    forcada.
  - Consulta cancelada **nunca** entra no faturamento (criterio de aceite),
    aplicado na soma e tambem no registro de pagamento. Consulta isenta conta
    como atendimento mas nao vira "a receber" que ninguem vai cobrar.
  - Recibo entrou como terceiro tipo do gerador da Fase 208, **sem codigo de
    geracao novo**, com indice unico parcial por consulta: dois recibos vivos do
    mesmo atendimento e o caminho para o paciente declarar a mesma despesa duas
    vezes. Recibo so sai de consulta com pagamento registrado.
  - Pacote de sessoes: `falta` consome sessao, `cancelada` devolve a vaga,
    consulta ja agendada conta como reservada — pacote de 10 nao aceita a 11a.
    Pacote vencido nao recebe consulta nova, e a validade e por data, entao
    "31/12" vale o dia 31 inteiro.
  - Aba Financeiro em `/cliente` com recebido, a receber, isentos e quebra por
    profissional. Consultas e pacotes em linhas separadas, pelo mesmo motivo da
    invariante do banco.
  - Permissao nova `agenda.financeiro.ler` (SuperAdmin, Professional, Client).
    Collaborator registra pagamento e nao ve o faturamento da casa. Professional
    so ve o proprio: o escopo sobrescreve o `profissionalId` pedido pelo cliente.
    Toda rota de dinheiro audita, inclusive a leitura.
  - Sem gateway (o pendente e o da assinatura do tenant, outro fluxo) e sem
    NFS-e (prefeitura por municipio nao cabe em MVP). Recibo sai sem CPF do
    pagador: o cadastro de paciente nao guarda CPF.
  - 596 testes de backend aprovados, typecheck e lint limpos. Ver
    `fase-209-financeiro-consulta-pacote-sessoes.md`.

- [x] Fase 210 - Notificacoes in-app e tempo real.
  - Implementar central de notificacoes e atualizacao automatica com isolamento
    por tenant/profissional e fallback por recarga periodica.
  - Concluida em 2026-08-06. Tabela `notificacoes` (migration `1720000001020`)
    com RLS forcada e **uma linha por usuario destinatario**: lido/nao lido e
    coluna, nao join. O sino do console deixou de ser link estatico e passou a
    contar de verdade.
  - A tabela **nao tem coluna de titulo nem de corpo**. O texto vem do `tipo` na
    interface e o nome do paciente e resolvido na leitura, sob o escopo de quem
    le; sem isso o centro de notificacoes seria uma segunda copia em claro
    exatamente do que a Fase 208 passou a cifrar.
  - Isolamento em funcao pura testada: SuperAdmin e Collaborator recebem tudo do
    tenant; Professional so quando e o dono identificado do evento; evento **sem**
    dono nao vai para profissional nenhum, em vez de ir para todos. Patient e
    Client nunca recebem. Na leitura, o filtro e o `usuarioId` do JWT — inclusive
    ao marcar como lida, onde o id vem do cliente.
  - Indice unico `(tenant, usuario, tipo, recurso)` com `orIgnore`: webhook da
    Meta reentregue e outbox reprocessado nao inflam o contador. A publicacao
    entra na mesma transacao do fato de origem.
  - **SSE trocado por polling** (5s no sino, 20s nos paineis), por decisao
    explicita do usuario: a Fase 201 esta com rollout pendente e roda uma
    instancia so, entao o fan-out via Redis resolveria problema inexistente; SSE
    aberto por aba manteria a instancia Render acordada 24/7; e o criterio de
    aceite ja exigia recarga periodica como fallback. Retomar SSE quando a Fase
    201 estiver em producao com mais de uma instancia.
  - Poll so com aba visivel, recarga imediata ao voltar, e falha de poll nao
    pinta erro na tela — vale tambem durante cold start do backend.
  - Sem permissao nova (`console.acessar` basta) e sem auditoria de leitura: a
    notificacao carrega ponteiro, nao dado clinico.
  - 620 testes de backend, typecheck, lint, `test:authz`, `test:next15` e build
    web aprovados. Ver `fase-210-notificacoes-in-app-tempo-real.md`.
  - Rollout de producao concluido em 2026-08-06: migrations `1015` a `1020`
    aplicadas apos backup validado; RLS, policies, indices e saude detalhada do
    backend conferidos.

- [x] Fase 211 - Importacao em massa e exportacoes do cliente.
  - Importar pacientes com preview e idempotencia; exportar dados autorizados
    com auditoria e relatorio de erros.
  - Concluida em 2026-08-06. CSV unificado em `infraestrutura/exportacao/csv.ts`
    com defesa contra injecao de formula e leitor de CSV sujo (BOM, CRLF, `;`,
    tab, campo multilinha) que preserva o numero da linha original. Importacao em
    duas etapas (`/pacientes/importar/previa` nao grava nada) com relatorio de
    **uma entrada por linha**, deduplicacao por nome + nascimento dentro da
    carteira do responsavel (reimportar nao duplica), teto de 500 linhas, corpo
    de 1 MB e respeito ao restante do plano. Professional so importa para a
    propria carteira: o responsavel vindo do corpo e ignorado. Exportacao de
    pacientes, respostas de formulario e agenda reaproveita a listagem que ja tem
    o escopo, registra o volume na auditoria e exclui bloqueio do Google do CSV
    da agenda. Criterio de aceite coberto por teste: 200 pacientes com 5 linhas
    invalidas produzem 195 criados e as 5 linhas identificadas.
  - Extensao concluida em 2026-08-08: coluna opcional `anexo` usa o upload
    assinado da Fase 200 depois da criacao do paciente, com falha isolada por
    linha; convite opcional de portal e criado depois do commit do paciente,
    devolve o link no relatorio e registra a quantidade na auditoria. A previa
    avisa contatos sem e-mail. 688 testes de backend, typecheck, lint,
    `test:authz`, `test:next15`, `test:importacao-pacientes` e build web
    aprovados. Sem migration. Ver
    `fase-211-importacao-massa-exportacoes-cliente.md`.

- [x] Fase 212 - Desfazer, lixeira e restauracao.
  - Concluida em 2026-08-08. Pacientes e profissionais agora possuem lixeira,
    restauracao auditada e desfazer imediato na web. Paciente restaurado
    preserva os vinculos, respeita carteira e limite do plano; novos
    arquivamentos preservam a situacao clinica. Profissional restaurado reativa
    o login sem reviver refresh tokens revogados. Gestao da equipe permanece
    exclusiva de SuperAdmin e todos os BFFs falham fechados por permissao.
    697 testes de backend, typechecks, lint, `test:authz`, `test:next15` e build
    web aprovados. Sem migration. Ver
    `fase-212-desfazer-lixeira-restauracao.md`.

- [x] Fase 213 - Command palette e atalhos de teclado.
  - Concluida em 2026-08-08. Paleta global por botao ou `Ctrl/Cmd+K`, navegacao
    e acoes filtradas por papel/permissao, sequencias `G`/`N` e busca
    server-side de pacientes escopada pela Fase 199. Setas, Enter, Escape,
    restauracao de foco, estados de busca e responsividade cobertos em 6 testes
    Playwright desktop/mobile. `test:authz` (35), base visual, Next 15,
    typecheck, lint e build aprovados. Sem backend ou migration. Ver
    `fase-213-paleta-comandos-atalhos.md`.

- [x] Fase 214 - Refatoracao dos monolitos.
  - Concluida em 2026-08-08. `portal-cliente` passou de 1.797 para 111 linhas e
    `painel-operacoes`, de 1.565 para 100, com hooks de orquestracao, dominio,
    formatadores e areas visuais coesas. APIs, permissoes, textos, abas e testes
    permaneceram compativeis. Os 14 cenarios Playwright confiaveis passaram
    antes e depois da extracao em desktop/mobile; typecheck, lint, base visual,
    `test:authz` (35), Next 15 (69 arquivos) e build (116 paginas) aprovados.
    Sem backend ou migration. Ver `fase-214-refatoracao-monolitos.md`.

- [x] Fase 215 - Performance de backend.
  - Resumo/limites do cliente agregados em uma transacao tenant; pool,
    readiness, timeout, metricas e shutdown controlado adicionados.
  - Benchmark no banco dedicado: 150 leituras por execucao, concorrencias
    1/5/10, zero erro e zero fila maxima. Canario confirmou role sem
    `BYPASSRLS`, RLS forcado e zero pacientes visiveis sem tenant.
  - Cache foi conscientemente adiado por falta de gargalo medido. Sem migration
    ou alteracao em producao. Saida: `fase-215-performance-backend.md`.

- [x] Fase 216 - Plano alimentar e calculo nutricional (MVP).
  - Concluida em 2026-08-08. Editor profissional no prontuario e plano
    publicado no portal do paciente, com rascunho, revisao humana, publicacao,
    versoes imutaveis, historico, arquivamento, refeicoes e substituicoes.
  - Calculo server-side com Mifflin-St Jeor, Harris-Benedict revisada e
    FAO/OMS/UNU, fonte e versao registradas. Condicao especial bloqueia o fluxo
    automatico; formula exige confirmacao de aplicabilidade pelo profissional.
  - Catalogo TACO oficial versionado: 583 alimentos; ausencia de fibra/sodio
    continua ausente e nao vira zero. Snapshot de composicao e calculo fica
    criptografado na versao publicada.
  - Migration `1720000001021`: sete tabelas, RLS forcada nas cinco clinicas,
    FKs compostas por tenant, uma policy por tabela, triggers de imutabilidade e
    publicacao, e auditoria transacional.
  - Banco de integracao `octaclin_test_fase150b` atualizado de 27/34 para 34/34
    migrations; RLS/policies/triggers e carga TACO validados.
  - Rollout de producao concluido em 2026-08-08 no banco
    `Octaclin-db-producao`: migration `1021`, RLS forcada, cinco policies, seis
    triggers, indices e TACO versionado com 583 alimentos confirmados.
  - Revisao independente concluida: concorrencia na reatribuicao, selecao da
    publicacao mais recente, identidade do catalogo, descarte de rascunho,
    chaves de reordenacao, impressao e permissoes da aba foram endurecidos.
  - 107 suites e 770 testes backend, typechecks, lint, BFF 5/5, authz, Next 15
    e build web de 116 paginas aprovados. Ver
    `fase-216-plano-alimentar-calculo-nutricional.md`.
  - Correcao transversal de 2026-08-08: o build limpo deixou de incluir
    `scripts` na raiz compilada, voltou a gerar `dist/main.js` e agora valida o
    artefato antes de liberar o deploy. A auditoria de acesso tambem tornou IA,
    metas/adesao e recebimentos proprios encontraveis para `Professional`, sem
    alterar as permissoes. Backend e web confirmados `Live` no commit `ed5ae4f`;
    smoke publico e aceite visual autenticado aprovados. Ver
    `AUDITORIA_ACESSO_PROFISSIONAL_2026-08-08.md`.

- [x] Fase 217 - PWA do portal do paciente.
  - Portal instalavel com manifest, icones, service worker de cache publico e
    tela offline neutra.
  - Check-in e formulario sem anexo usam fila IndexedDB cifrada, chave apenas
    em memoria, repeticao idempotente e limpeza no logout/HTTP 401.
  - APIs, HTML protegido e dados clinicos nao entram no Cache Storage. O app
    nativo `octaclin-mobile` permanece separado. Ver
    `fase-217-pwa-portal-paciente.md`.

- [x] Fase 218 - API publica, chaves por tenant e webhooks.
  - [x] Superficie `/v1` para pacientes e agenda com projecoes minimas.
  - [x] Chaves por tenant com hash, escopos, expiracao, rotacao e revogacao.
  - [x] Idempotencia concorrente de escrita por `referenciaExterna`.
  - [x] Rate limit Redis por IP/chave com falha fechada.
  - [x] Webhooks assinados, outbox deduplicada, seis tentativas e historico.
  - [x] Protecao SSRF, RLS forcada, auditoria sem secrets e gestao no portal.
  - [x] Contrato tecnico e runbook documentados.
  - [x] Migration `1022` aplicada com owner e validada em producao: 35/35,
    RLS forcada, policies, indices, FKs e colunas aprovados em 2026-08-08.
  - [x] Builds, push/deploy e smoke real de chave/escopos/revogacao aprovados;
    assinatura, retry, lease e SSRF aprovados na suite. Entrega a receptor
    externo fica no onboarding da primeira integracao aprovada.
  - Evidencias: `fase-218-api-publica-chaves-webhooks.md` e
    `API_PUBLICA_V1.md`.

- [x] Fase 219 - Backup automatizado, retencao e restore recorrente.
  - [x] Workflow diario/manual, validacao segura de configuracao e testes de
    contrato implementados.
  - [x] Dump PostgreSQL 18, checksum, cifragem, verificacao remota e limpeza
    efemera implementados.
  - [x] Retencao 8/29/93 dias declarada por prefixo e validada pelo workflow.
  - [x] Restore semanal/forcado em banco dedicado com verificacao de dados,
    migrations e RLS implementado.
  - [x] Role Neon de backup, bucket/chave B2 e banco de restore provisionados.
  - [x] Environment `production-backup` configurado sem expor secrets.
  - [x] Execucao manual completa `31346127174` aprovada em 2026-08-09.
  - [x] Cron habilitado e caminho operacional comum aprovado na execucao
    `31346290507`; a primeira ocorrencia automatica segue como monitoramento
    operacional, sem pendencia de implementacao.
  - Evidencia: `fase-219-backup-automatizado-retencao-restore.md`.

- [x] Fase 220 - Observabilidade e alertas externos de producao.
  - [x] Monitor externo de readiness, dependencias e login implementado.
  - [x] Incidentes deduplicados de saude e backup implementados em GitHub
    Issues, com fechamento automatico na recuperacao.
  - [x] Contrato local, permissoes minimas e varredura de secrets aprovados.
  - [x] Variaveis do repositorio configuradas, execucao manual `31346835747`
    aprovada e cron habilitado.
  - Evidencia: `fase-220-observabilidade-alertas-externos.md`.

- [x] Fase 221 - Regressao E2E em producao isolada.
  - [x] Gate reutilizavel, explicito e somente leitura implementado.
  - [x] Papel `Professional` aprovado em todos os nove modulos autorizados e
    bloqueado em `/operacoes`.
  - [x] Papel `Client` aprovado no portal do cliente e bloqueado no console.
  - [x] Papel `SuperAdmin` aprovado depois do deploy da correcao que impede
    gerenciar a conexao Google individual do profissional.
  - [x] Papel `Patient` aprovado em todas as areas do portal e bloqueado no
    console.
  - [x] Acesso `SuperAdmin` legado desativado e refresh tokens revogados
    somente depois do novo acesso ser aprovado em producao.
  - [x] Ativacao transacional do paciente corrigida e validada em producao com
    os tres aceites legais sinteticos; sessao inicial revogada depois do smoke.
  - [x] Gates finais, commit e push aprovados.
  - Evidencia: `fase-221-regressao-e2e-producao-isolada.md`.

- [x] Fase 222 - Confiabilidade Google Agenda e Gmail.
  - [x] Diagnosticar conexao, canal watch, `syncToken` e bloqueios externos em
    producao sem expor credenciais.
  - [x] Garantir carga inicial no callback e reconciliacao manual autenticada.
  - [x] Limitar a carga inicial sem combinar `timeMin` com `syncToken`.
  - [x] Limitar recorrencias a uma janela movel e limpar bloqueios fora dela.
  - [x] Expor `Sincronizar agora` na agenda do profissional.
  - [x] Endurecer o helper de renovacao Gmail para nao imprimir refresh token.
  - [x] Validar espelhamento Google para OctaClin depois do deploy.
  - [x] Renovar o OAuth Gmail e validar uma entrega real controlada.
  - [x] Confirmar `OCTACLIN_PROCESSO=all` enquanto o worker dedicado estiver
    adiado.
  - Evidencia: `fase-222-confiabilidade-google-agenda-gmail.md`.

### Bloco pos-222 - Go-live comercial assistido

- [x] Fase 223 - Verdade operacional do go-live.
  - Reconciliar checklist, preflight, resumo, status e handoffs com as
    evidencias das Fases 200 a 222.
  - Distinguir capacidade entregue, validacao somente leitura, validacao
    mutavel, dependencia externa e decisao comercial.
  - Confirmar que gateway de pagamento pode permanecer posterior ao primeiro
    piloto assistido, pois o controle manual de assinatura e limites existe.
  - Data: 2026-08-10.
  - Evidencia: `fase-223-verdade-operacional-go-live.md`.

- [x] Fase 224 - Oferta comercial, planos e ativacao assistida. [BLOQUEADOR RESOLVIDO]
  - Definir ICP, oferta inicial, preco, inclusoes/exclusoes, limite por plano,
    politica de upgrade/cancelamento e responsavel comercial.
  - Transformar o controle manual ja entregue em roteiro de venda, cobranca e
    ativacao que uma pessoa consiga executar sem depender de memoria tecnica.
  - Contrato operacional e checklist entregues em 2026-08-10:
    `CAPACIDADE_OFERTA_COMERCIAL_ATIVACAO_ASSISTIDA.md` e
    `CHECKLIST_ONBOARDING_COMERCIAL.md`.
  - Aceite comercial em 2026-08-11: Profissional R$ 99 trimestral/R$ 119 mensal;
    Clinica R$ 199 trimestral/R$ 249 mensal; PIX antecipado; demonstracao
    sintetica; cancelamento com aviso de 30 dias; migracao por escopo; WhatsApp
    fora da oferta inicial e suporte reforcado de 48 horas.
  - Criterio de aceite: uma clinica sintetica percorre proposta, aceite,
    contrato, configuracao, criacao de usuarios e confirmacao de ativacao.

- [ ] Fase 225 - Dominio, identidade e comunicacoes transacionais. [BLOQUEADOR]
  - Configurar dominio oficial, DNS, SSL, remetente, SPF, DKIM, DMARC, paginas
    publicas e redirecionamentos autorizados de OAuth.
  - Atualizar origens CORS/cookies e executar smoke controlado de email e
    Google Calendar no dominio definitivo.

- [ ] Fase 226 - Fechamento juridico e privacidade comercial. [BLOQUEADOR]
  - Submeter minutas ao advogado, completar dados empresariais, encarregado,
    canal LGPD, suboperadores, transferencias e publicacao controlada.
  - Registrar versoes e aceite das politicas aplicaveis a cada cliente.

- [ ] Fase 227 - Gateway de pagamento e conciliacao automatica. [NAO BLOQUEADOR]
  - Avaliar gateway, notas/recibos, webhooks, dunning e conciliacao sem
    substituir o controle manual antes de sua necessidade comercial comprovada.
  - Nao iniciar sem decisao de provedor, modelo fiscal e titularidade.

- [x] Fase 228 - Onboarding e suporte assistido. [BLOQUEADOR RESOLVIDO]
  - Executar a ativacao de ponta a ponta com dados sinteticos: clinica,
    profissionais, pacientes, convite, permissao, agenda, formulario e canal
    de suporte.
  - Exercitar `RUNBOOK_SUPORTE.md`, definir responsavel e registrar SLA de
    primeira resposta e escalonamento.
  - Formalizar ciclo de vida do tenant: provisionamento idempotente, convite do
    proprietario sem senha definida pelo operador, plano/configuracao inicial,
    suspensao, reativacao, exportacao e encerramento auditavel.
  - Entrega concluida em 2026-08-13: console SuperAdmin, convite seguro, ciclo
    de vida auditavel, SLA/runbook e jornada concorrente sintetica aprovados.
  - Migration `1720000001027` aplicada em producao com `neondb_owner`; 40
    migrations concluidas, colunas, constraint e indices verificados.
  - PR #37 integrado no merge `dd7c9fa`; CI do PR `31737178814`, E2E remoto
    `31736069573` e CI do `main` `31737873088` aprovados. Backend e web novos
    confirmados em producao por probes protegidos sem mutacao.
  - Evidencia: `fase-228-onboarding-suporte-assistido.md`.

- [x] Fase 229 - Fechamento de seguranca operacional. [BLOQUEADOR]
  - Verificar variaveis ativas de cookie, CORS, JWT/refresh, AES, secrets e
    escopos de integracao sem imprimir valores; registrar somente a evidencia.
  - Rodar revisao de dependencias, secrets e permissoes de ambientes antes da
    primeira conta real.
  - Fazer o BFF falhar fechado em producao sem cookie `Secure` e allowlist de
    API, validar origem/CSRF nas mutacoes e aplicar cabecalhos de seguranca
    globais.
  - Revisar destinatarios de notificacoes por classe de evento, especialmente
    `Collaborator`, sem ampliar visao clinica alem das capacidades delegadas.
  - Implementacao e gates locais aprovados: BFF fail-closed, protecao de
    origem/Fetch Metadata, seis headers globais, destinatarios por classe,
    Dependabot e permissao padrao `read` nos workflows. Web/backend passaram no
    audit; Mobile SDK 52 ficou explicitamente bloqueado pela Fase 241.
  - Aceite remoto concluido no commit `5674fa5`: CI `31724869285` verde,
    deploy web `Live`, seis headers confirmados e mutacoes same-origin/cross-site
    respondendo respectivamente `400/403`; login sintetico aprovado no smoke.
    Evidencia: `fase-229-fechamento-seguranca-operacional.md`.

- [ ] Fase 230 - Aceite WhatsApp de producao. [CONDICIONAL]
  - Necessaria se WhatsApp estiver incluido na oferta inicial: token permanente,
    webhook, templates aprovados, lembrete, recebimento e reprocessamento.
  - Se o canal ficar fora da oferta inicial, manter desligado ou claramente em
    beta ate o aceite.

- [x] Fase 231 - Jornadas E2E mutaveis em staging. [BLOQUEADOR]
  - Validar criacao, edicao, cancelamento/reagendamento, formulario, convite,
    upload e comunicacao com massa sintetica e isolamento por tenant.
  - Manter producao apenas para smokes controlados e sem mutacao de negocio.
  - O ambiente deve aplicar migrations em PostgreSQL real, ser descartavel ou
    resetavel, exercitar dois tenants e validar RLS/roles antes de cada jornada.
  - Concluida no commit `04f6bb9`: workflow manual com branch Neon
    descartavel, migrations reais, role runtime, RLS forcada, dois tenants,
    Redis/MinIO efemeros e jornadas mutaveis completas sem envio externo.
    Execucao `31731167549` verde e branch removida ao final. Evidencia:
    `fase-231-jornadas-e2e-mutaveis-staging.md`.

- [x] Fase 232 - Operacao de lancamento. [BLOQUEADOR RESOLVIDO]
  - Definir janela, responsavel de monitoramento, triagem de incidentes,
    acompanhamento de backups/alertas e plano de rollback comunicacional.
  - Realizar exercicio de incidente com dados sinteticos antes do primeiro
    cliente.
  - Entrega concluida em 2026-08-13: `RUNBOOK_LANCAMENTO.md`, controle vivo,
    gates GO/NO-GO, matriz P0-P3, rollback e comunicacao sanitizada.
  - Exercicio `EX-SINTETICO-F232-001` aprovado sem ambiente real; monitor
    remoto `31741818055` confirmou producao saudavel no merge `32a3d26`.
  - PR #38, CI do PR `31741178651` e CI do `main` `31741805806` aprovados,
    incluindo o novo gate `Operacao de lancamento` e o smoke completo.
  - A operacao esta preparada, mas o cliente real continua em NO-GO ate os
    bloqueadores externos e a execucao da Fase 233.
  - Evidencia: `fase-232-operacao-lancamento.md`.

- [ ] Fase 233 - Primeiro cliente piloto assistido. [BLOQUEADOR]
  - Selecionar um cliente, colher contrato/consentimento, ativar manualmente e
    acompanhar as primeiras 48 horas com feedback priorizado.
  - Criterio de aceite: nenhuma falha P0/P1 aberta e decisao explicita de
    expandir, corrigir ou pausar a comercializacao.
  - Preparacao atualizada em 2026-08-20: `fase-233-primeiro-cliente-piloto-assistido.md`
    consolida o registro sanitizado da janela. O estado permanece `NO-GO`: nao
    ha cliente, dominio/identidade publica ou aceite juridico final registrados.

- [~] Fase 234 - Editor de planos alimentares avancado e catalogo multifonte. [IMPORTANTE - POS PILOTO]
  - Evoluir o MVP da Fase 216 com editor de refeicoes, modelos, grupos de
    substituicao, resumo nutricional persistente, lista de compras e projecao
    simplificada para o paciente.
  - Estruturar catalogo versionado e rastreavel para TACO, TBCA versao 7.3,
    IBGE/POF e Tucunduva. TBCA 7.3 e versao da TBCA, nao uma fonte separada.
  - Nao carregar fonte externa sem artefato oficial, checksum, origem, versao,
    direito de uso comercial aprovado e teste de importacao. Tucunduva fica
    bloqueada ate haver licenca escrita e entrega estruturada.
  - Criterio de aceite: fontes ativas com proveniencia; planos existentes
    imutaveis; busca multifonte sem mescla silenciosa; substituicoes auditaveis
    e portal expondo somente alternativas liberadas.
  - Incremento 1 concluido em 2026-08-14: governanca versionada, familia/base,
    proveniencia, trilha de importacao, transicoes auditadas, imutabilidade e
    role runtime somente leitura. O carregador TACO deixou de usar `upsert` e
    passou a validar integralmente a reexecucao.
  - Migrations `1028`/`1029`/`1030` aprovadas primeiro em
    `octaclin_test_fase150b` (43/43). A identidade legada foi convertida apenas
    apos confirmar os 583 alimentos; todos ficaram vinculados a uma importacao
    concluida e com hash por registro. Ativacao sem importacao/proveniencia e
    transferencia de alimento de fonte ativa foram recusadas em provas com
    rollback.
  - Rollout de producao concluido em 2026-08-14 apos dump custom validado:
    `Octaclin-db-producao` chegou a 43/43; TACO, proveniencia, eventos, triggers
    e privilegios somente leitura de `octaclin_app_producao` foram verificados.
    A recarga foi `no-op` auditada e nenhuma fonte externa foi carregada.
  - Incremento 2 concluido em 2026-08-14: listagem resumida em consultas
    constantes, detalhe sob demanda com historico leve, autorizacao tambem no
    servico e workspace realmente somente leitura quando falta
    `planos_alimentares.gerenciar`. Avaliacoes antropometricas sao carregadas
    somente para gestao e respostas obsoletas de troca de plano sao ignoradas.
  - Validacoes do Incremento 2: 135 suites/894 testes backend, builds e
    typechecks, lint, gate completo de autorizacao e Playwright desktop/mobile
    para leitura e gestao. Nao houve migration.
  - Incremento 3 concluido em 2026-08-16, sem migration: listagem de planos e
    busca de alimentos paginadas e validadas (`{ itens, total, pagina, limite }`),
    filtros por fonte/versao/base sobre o conjunto de fontes ativas, curinga de
    LIKE escapado (buscar `100%` deixou de casar com o catalogo inteiro), rota
    nova de versao historica completa sob demanda com escopo revalidado, e
    allowlist explicita de query params no BFF.
  - Revisao independente do Incremento 3 corrigiu dois achados dentro do
    proprio incremento: paginacao sem desempate (`criadoEm`/`nome` nao sao
    unicos, entao OFFSET podia repetir ou pular linha; ambas ganharam `id` como
    criterio) e `pagina` sem teto (`PAGINA_MAXIMA = 1000` no DTO e no servico).
    Sem achado critico ou alto. Debito nao bloqueante: `LIKE '%termo%'` nao usa
    indice B-tree; trocar por trigram quando uma fonte ativa passar de ~10-20
    mil linhas, antes de habilitar TBCA ou IBGE/POF.
  - Validacoes do Incremento 3: 135 suites/902 testes backend, typechecks,
    lint, `test:authz` (6 suites sem falha), `test:next15` (92 arquivos), build web,
    `diff --check` e scanner de secrets. O `catalogo-taco.spec.ts` falha apenas
    em working tree Windows com `core.autocrlf=true`; a mesma falha foi
    reproduzida em `main` limpo e nao vem desta mudanca.
  - Incremento 4 concluido em 2026-08-17, sem migration: previa nutricional
    persistente no editor (aside sticky no desktop, folha inferior no mobile),
    calculada no cliente por modulo puro que espelha o arredondamento e as
    regras do backend e cujo teste esta preso ao fixture de
    `calculo-nutricional.spec.ts`. A barra de desvio usa o mesmo limiar de 30%
    que bloqueia a publicacao, entao o painel antecipa a publicacao. A linha de
    alimento recolheu fibras/sodio (os quatro nutrientes obrigatorios seguem a
    vista) e passou a mostrar energia e macros da porcao para item de catalogo.
    A busca ganhou seletor de fonte, contagem real e fonte/versao por resultado,
    consumindo o que o Incremento 3 ja devolvia.
  - Decisao do Incremento 4: a previa e do cliente, nao de uma rota de calculo.
    O backend segue autoridade — recalcula ao salvar e barra a publicacao — e o
    painel declara isso na tela. Receitas, refeicoes prontas, favoritos,
    recentes, alimentos da clinica/profissional e modelos ficaram fora por
    exigirem tabelas novas e entram no Incremento 5, que para no gate de banco.
  - Revisao independente do Incremento 4 corrigiu quatro achados dentro do
    proprio incremento: filtro de fonte usando `codigo` (nao unico — o indice e
    `(catalogo_id, versao, base_codigo)` e a TBCA 7.3 tem duas bases ativas com
    mesmo codigo e versao, o que produziria a mescla silenciosa que o criterio
    de aceite proibe; passou a enviar a tripla completa); foco escondido atras
    da folha inferior no mobile (WCAG 2.2 SC 2.4.11); regiao `aria-live`
    cobrindo o painel inteiro e reanunciando tudo a cada tecla; e barra de
    desvio com `role="img"` duplicando o texto adjacente. Mais dois ajustes
    menores: alvo de toque de 44 px em dois controles e limpeza do filtro
    quando a fonte escolhida deixa de estar ativa. Sem achado critico.
  - Debito nao bloqueante do Incremento 4: `test:authz` e `test:nutricao-plano`
    nao rodam no CI. O job web executa apenas `lint`, `typecheck`,
    `test:seguranca-operacional`, `build` e `test:seguranca-runtime`, entao os
    testes de autorizacao do BFF de planos e o da previa sao gates locais.
  - Incremento 5 concluido em 2026-08-17 com a migration `1031` **escrita e
    testada, mas ainda nao aplicada em banco nenhum** — aguarda backup aprovado,
    banco identificado e execucao primeiro em `octaclin_test_fase150b`. Cria
    `modelos_plano_alimentar` (aditiva) com RLS forcada, FKs compostas por
    tenant e constraint ligando origem a profissional: `pessoal` exige,
    `clinica` proibe. Conteudo em snapshot criptografado, com contagens em claro
    para a listagem. Rotas de modelo fora de `/pacientes/[id]`, visibilidade
    aplicada na consulta (nao pos-filtro, que vazaria o total) e 404 em vez de
    403 para modelo pessoal alheio.
  - Rollout do `1031` delegado em 2026-08-18: passo a passo autocontido em
    `HANDOFF_CODEX_MIGRATION_1031.md` (integracao primeiro, producao pelo deploy,
    verificacoes e prova das constraints). Confirmado na analise que a tabela
    nao precisa de `grant`: migrations rodam como `neondb_owner`, a mesma role da
    aplicacao, e o isolamento vem do `force row level security`, igual a
    `condutas_terapeuticas` da migration `1026`.
  - Achados de desenho do Incremento 5, registrados: grupos de substituicao nao
    precisam de tabela (o item ja e o grupo ancorado, com ordem unica); modelos
    de origem `catalogo` ficam adiados porque um modelo em codigo nao pode
    guardar `alimentoComposicaoId` — o UUID difere entre integracao e producao,
    e um modelo portavel precisa referenciar `(fonte, versao, base,
    codigo_origem)` e resolver ao aplicar. Aplicar modelo nao ganhou rota
    propria: reusa o salvamento de rascunho, que ja recusa fonte inativa.
  - Incremento 6 concluido em producao em 2026-08-18: familias de substituicao
    liberadas ao paciente e trilha append-only de escolha auditavel (migration
    `1032`).
  - Incremento 7 concluido em 2026-08-20, sem migration: leitura profissional
    paginada da trilha, autorizada no escopo do paciente e apresentada no
    prontuario com contexto de versao, refeicao, alimento e retorno ao
    principal. BFF com allowlist de query e 17 testes de contrato.
  - Incremento 8 concluido em producao em 2026-08-20: biblioteca unica
    para receitas e refeicoes prontas, pessoal ou da clinica, com snapshots
    criptografados, listagem no escopo ja filtrado no banco, edicao,
    arquivamento, auditoria e BFF com allowlist. Aplicar apenas copia os itens
    para o rascunho; o salvamento existente continua sendo a autoridade de
    calculo e publicacao. A migration aditiva `1033` foi aplicada primeiro em
    `octaclin_test_fase150b` e depois em `Octaclin-db-producao`, ambas com
    `neondb_owner`; RLS forcada, policy, indices e constraints foram
    verificados. O backup Neon pre-migration ficou na branch
    `backup-pre-migration-1033-20260820`. Registro operacional:
    `HANDOFF_CODEX_MIGRATION_1033.md`.
  - Aceite visual do Incremento 8 dado em 2026-08-20: salvar, recarregar,
    inserir em rascunho, salvar plano e arquivar foram confirmados por
    profissional autenticado sem alterar versao publicada.
  - Proximos incrementos: adesao por refeicao e lista de compras. Filtros por alergenico, restricao, custo e praticidade
    seguem sem previsao — a TACO nao carrega esses atributos e dado desconhecido
    nao vira afirmacao clinica. TBCA, IBGE/POF e Tucunduva continuam desabilitadas.
  - Especificacao: `fase-234-editor-planos-alimentares-avancado-multifonte.md`.
  - Decisao de fontes: `DECISAO_FONTES_CATALOGO_FASE_234.md`.

- [x] Fase 235 - Prontuario clinico integrado e navegacao orientada a conduta. [IMPORTANTE - POS PILOTO]
  - Consolidar em seis areas: Resumo, Atendimentos, Avaliacoes, Plano,
    Documentos e Financeiro, reaproveitando os modulos entregues sem criar uma
    segunda fonte de verdade.
  - Incremento 1 concluido: navegacao principal/subareas, acoes rapidas e
    financeiro condicionado por permissao.
  - Incremento 2 concluido: BFF autenticado e timeline paginada por cursor,
    com metadados minimos, ordenacao `data/id`, limite de 20 (maximo 50),
    auditoria e sem descricao descriptografada no historico.
  - Incremento 3 concluido: cadastro inicial separado em identificacao, contato
    e responsavel/acompanhamento; convite de portal mantido como proxima acao
    segura apos salvar.
  - Incremento 4 concluido: timeline filtra por tipo e periodo no servidor,
    com DTO validado e cursor estavel preservado no recorte.
  - Incremento 5 concluido: atalhos da timeline levam para agenda ou subarea
    clinica correspondente sem criar outra fonte de verdade.
  - Incremento 6 concluido: anexos privados podem ser filtrados por categoria,
    com contagens e estado vazio contextual.
  - Incremento 7 concluido: resumo destaca proxima conduta acionavel e proxima
    consulta a partir de dados existentes, sem inferencia clinica nova.
  - Incremento 8 concluido: cabecalho contextual oferece agenda, formularios e
    anexos, preservando paciente na agenda e confirmacao antes de descartar
    rascunho clinico.
  - Incremento 9 concluido: anexos podem guardar vinculo clinico tipado; o
    backend valida origem no mesmo tenant e paciente, e a tela permite ligar o
    upload a consulta sem criar outra fonte de verdade.
  - Incremento 10 concluido: migration aditiva `1023` criou
    `pacientes_perfis` com blocos cifrados por finalidade, unicidade por
    tenant/paciente e RLS forcada. Aplicada e verificada em producao sem
    backfill; contratos, autorizacao por secao e tela progressiva permanecem
    pendentes.
  - Incremento 11 concluido: contratos e BFF separados para identificacao,
    contato e operacao; fiscal permanece fora da leitura comum e exige tambem
    `agenda.financeiro.ler`. Cada secao e cifrada e auditada sem gravar seus
    valores; falta conectar a interface de cadastro progressivo.
  - Incremento 12 concluido: prontuario oferece cadastro por secoes com
    salvamento explicito, feedback e bloco fiscal condicionado a permissao.
    O formulario legado continua compativel durante a adocao gradual; faltam
    testes de jornada em staging e a ativacao de portal apos revisao cadastral.
  - Incremento 13 concluido: ficha robusta inclui nome, apelido, sexo,
    nascimento, contato estruturado, endereco, Instagram, categoria/tags e
    condicao biologica opcional para sexo feminino. CPF segue cifrado e
    restrito ao bloco fiscal; falta validar a jornada autenticada em staging.
  - Incremento 14 concluido: a ficha permite criar o convite de portal a partir
    do e-mail salvo; cada nova emissao revoga os convites pendentes anteriores
    do paciente, sem registrar ou reexibir token em claro.
  - Auditoria final de 2026-08-13: a fase permanece parcial. A timeline foi
    completada no Incremento 15 e o resumo clinico no Incremento 16; qualidade
    cadastral, contexto SuperAdmin e aceite tecnico ainda exigiam os
    Incrementos 17, 18 e 19 documentados em
    `AUDITORIA_FINAL_FASE_235_2026-08-13.md`.
  - Incremento 15 concluido em 2026-08-13: timeline integra planos publicados,
    antropometrias, documentos, anexos confirmados, exames, fotos e financeiro
    conforme permissao; autor/origem/responsavel foram uniformizados, filtro
    server-side e deep links foram conectados, sem descriptografar conteudo.
    Cursor composto, desktop/mobile, authz, builds, secrets e audits passaram.
  - Incremento 16 concluido em 2026-08-13: resumo exibe plano publicado, ultimo
    atendimento, tarefa vencida, falha de comunicacao e uma unica proxima acao
    permissionada. Adesao/sintomas exigem fonte e data; a serie antropometrica
    oferece seletor, grafico e tabela acessivel. Validacao local: backend
    130/130 suites e 872/872 testes, Playwright 22/22, acessibilidade 10/10,
    lint, typecheck, authz, segredos e builds backend/web. GitHub Actions
    indisponivel por cota esgotada, sem presumir CI aprovado.
  - Incremento 17 concluido em 2026-08-14: cadastro indica completude e campos
    faltantes sem bloquear legado; duplicidades possiveis ficam limitadas ao
    tenant e a carteira autorizada, sem fusao automatica. A ficha mostra estado
    do portal, ultimo acesso, canal preferido e aceites permitidos sem token
    antigo. Criacao/reemissao e revogacao explicita validam permissao/escopo e
    sao auditadas. Validacao local: backend 130/130 suites e 874/874 testes,
    Playwright 24/24, acessibilidade 10/10, lint, typecheck, authz, seguranca e
    builds backend/web. Sem migration; Actions indisponivel por cota.
  - Incremento 18 concluido em 2026-08-14: o contexto transversal aparece
    somente para SuperAdmin, identifica o profissional responsavel sem IDs e
    mantem a autoria no usuario atual. Acoes de evolucao, tarefa, agenda,
    consulta futura, plano, formularios, mensagens, anexos, financeiro e
    cadastro obedecem permissao e estado. O mobile usa grade com alvos de 44 px
    e sem cabecalho fixo. Validacao local: backend 130/130 suites e 874/874
    testes, Playwright 28/28, acessibilidade 10/10, lint, typecheck, authz,
    seguranca e builds backend/web. Sem migration; Actions indisponivel por cota.
  - Incremento 19 concluido em 2026-08-14: benchmark local confirmou 11
    operacoes constantes no resumo com 1/30 registros por fonte e uma query
    consolidada para 50/51 eventos da timeline. Backend 131/131 suites e
    876/876 testes, Playwright 30/30 desktop/mobile, teclado, foco, contraste,
    acessibilidade 10/10, authz, seguranca, lint, typechecks e builds passaram.
    O Penpot foi conectado e recebeu pranchas desktop 1440, mobile 390 e de
    especificacao, validadas por exportacao e salvas na versao
    `Fase 235 - pranchas validadas`. No banco dedicado
    `octaclin_test_fase150b`, a migration 1027 foi aplicada com owner e o schema
    terminou em 40/40. O preflight confirmou role sem bypass, 76 tabelas tenant
    com RLS forcada, zero linhas sem contexto e dois tenants isolados. A jornada
    real criou e leu paciente, evolucao e tarefa, bloqueou acesso cruzado e
    removeu todos os dados e a role temporaria. GitHub Actions indisponivel por
    cota, sem presumir CI aprovado.
  - Entregar cabecalho persistente, resumo priorizado, timeline paginada por
    metadados autorizados, filtros, acoes rapidas e deep links, com protecao
    integral por tenant, papel e responsavel.
  - Reestruturar cadastro em identificacao/contato, responsavel/operacao,
    ativacao do portal e dados fiscais opcionais, sem misturar campos clinicos,
    fiscais e de acesso ou expor identificadores fora de sua permissao.
  - Exames/fotos e condutas terapeuticas foram entregues nas Fases 236 e 237 e
    devem ser integrados por metadados, sem nova fonte de verdade.
    Acompanhamento gestacional permanece fora do escopo na Fase 238.
  - Criterio de aceite: profissional encontra a proxima conduta em uma tela;
    timeline respeita permissoes e imutabilidade; paciente nao recebe dados
    internos; desktop/mobile passam as jornadas e a acessibilidade.
  - Especificacao: `fase-235-prontuario-clinico-integrado.md`.

- [x] Fase 236 - Exames laboratoriais e evolucao fotografica. [IMPORTANTE - POS PILOTO]
  - Fundacao definida: exames por coleta/marcador e fotos por protocolo usam
    anexos privados, RLS forcada, auditoria, consentimento separado e retencao
    documentada; nao ha diagnostico automatico nem acesso pelo portal.
  - Incremento 1 concluido: migration aditiva `1024` cria coletas,
    marcadores, consentimentos e series de fotos com valores clinicos cifrados,
    RLS forcada e indices. Nao ha backfill.
  - Incremento 2 concluido localmente: servico e rotas de exames registram
    coleta/marcadores cifrados, respeitam carteira, permissao e auditoria, sem
    interpretar resultado ou expor dados ao portal.
  - Incremento 3 concluido localmente: BFF autenticado e contrato de frontend
    de exames foram adicionados sem tela ou chamada automatica, mantendo o
    deploy compativel ate a aplicacao da migration `1024` em staging.
  - Correcao de entrega: a migration `1024` foi registrada na lista explicita
    do TypeORM em 2026-08-12, pois sem esse registro o CLI nao a carregava.
  - Aceite de schema concluido em `octaclin_test_fase150b`: migrations
    `1022`--`1024` aplicadas; `1024` teve RLS forcada, quatro policies e os
    indices esperados verificados sem inserir dados clinicos.
  - Aceite de schema concluido em `Octaclin-db-producao` em 2026-08-12:
    somente a `1024` estava pendente; apos a aplicacao, 37/37 migrations, RLS
    forcada, quatro policies, indices esperados e health detalhado ficaram
    aprovados, sem inserir dados clinicos.
  - Incremento 4 concluido localmente: subaba profissional de exames no
    prontuario lista coletas/marcadores e registra nova coleta pelo BFF, sem
    classificacao clinica nem exposicao ao portal.
  - Incremento 5 concluido localmente: gate de BFF cobre sessao ausente,
    codificacao do paciente, criacao e preservacao de erro do backend sem usar
    dados clinicos ou producao.
  - Incremento 6 concluido localmente: consentimento fotografico versionado,
    cifrado e revogavel, com prazo de retencao e auditoria sem evidencia.
  - Incremento 7 concluido localmente: BFF e subaba profissional registram,
    exibem e revogam consentimento sem expor evidencia ou habilitar captura.
  - Gate local de BFF aprovado: sessao ausente, registro e revogacao foram
    exercitados sem acessar backend ou dados clinicos.
  - Incremento 8 aplicado em producao: migration `1025` cria vinculo unico,
    isolado por tenant, entre serie fotografica e arquivo privado. O schema
    foi validado com RLS habilitada e forcada, policy propria, indice da serie
    e restricoes compostas de tenant/serie e tenant/arquivo.
  - Incremento 9 publicado em producao: profissional cria serie cifrada e envia
    imagem privada somente com consentimento ativo; a confirmacao exige serie,
    paciente, tipo de midia, prazo de retencao e grava o vinculo na mesma
    transacao tenant-scoped. A abertura usa URL assinada temporaria.
  - Correcao operacional em 2026-08-13: o reset da tela usa a referencia do
    formulario capturada antes dos `await`s, evitando erro apos um upload ja
    confirmado.
  - Incremento 10 concluido localmente: protocolos fotograficos padronizados
    (`Frontal`, `Lateral`, `Costas` e `Total`) separam as series; `Adicionar`
    revela campo para categoria personalizada. A exclusao confirmada remove o
    objeto privado, os vinculos, o registro de upload e a serie; a auditoria
    preserva somente identificadores tecnicos e quantidade de arquivos.
  - Validacoes do Incremento 10: teste unitario de exclusao privada, gate BFF
    de sessao/encaminhamento, typecheck, lint e builds de backend/frontend
    aprovados localmente. Nao exige migration.
  - Aceite operacional sintetico concluido em 2026-08-13 pelo responsavel. O
    portal segue sem fotos e nao ha URL publica persistente.
  - Especificacao: `fase-236-exames-evolucao-fotografica.md`.

- [x] Fase 237 - Condutas terapeuticas versionadas. [IMPORTANTE - POS PILOTO]
  - Incremento 1 concluido localmente: metas, orientacoes, suplementos,
    produtos e formulas manipuladas possuem rascunho, publicacao, nova versao,
    arquivamento, autoria, validade, cifra, auditoria e RLS forcada por tenant.
  - A subarea profissional fica em Prontuario > Plano. Nao ha exposicao ao
    portal, envio a terceiros, recomendacao automatica, dose, catalogo ou
    assinatura digital neste incremento.
  - Aceite de schema em integracao concluido: `1025` e `1026` foram aplicadas
    em `octaclin_test_fase150b` com `neondb_owner`; historico `39/39`, RLS
    forcada, policies por tenant e indices de versao publicada foram aprovados
    sem inserir dados clinicos.
  - Aceite de schema em producao concluido: somente a `1026` estava pendente
    em `Octaclin-db-producao`; apos aplicacao com `neondb_owner`, historico
    `39/39`, RLS forcada, policies e indices esperados foram aprovados sem
    inserir dados clinicos.
  - Aceite operacional em producao concluido com o `Paciente teste 1` e
    conteudo sintetico: rascunho, publicacao, versao 2 e arquivamento foram
    confirmados; o historico foi preservado e a tela exibiu `Arquivada`.
  - A rota e os componentes publicados continuam exclusivos do prontuario
    profissional; nao existe exposicao de condutas no portal do paciente. Nao
    ha backfill.
  - Fase encerrada em 2026-08-13 no escopo aprovado do Incremento 1. Catalogo,
    assinatura, envio e projecao no portal exigem fase futura propria, com
    politica clinica e autorizacao explicitas.
  - Especificacao: `fase-237-condutas-terapeuticas-versionadas.md`.

- [ ] Fase 238 - Acompanhamento gestacional especializado. [OPCIONAL - CLINICO]
  - Criar somente apos protocolo, consentimentos, curvas e limites de uso serem
    validados pelo responsavel clinico; nao reutilizar regras genericas.

- [x] Fase 239 - Validacao clinica e de usabilidade do prontuario. [IMPORTANTE - POS PILOTO]
  - Validacao tecnica concluida em 2026-08-13: `test:prontuario:validacao`
    aprovou `20/20` jornadas sinteticas em desktop e mobile, incluindo abas,
    teclado, overflow, evolucao, tarefas, documentos, materiais, anexos e a
    jornada versionada de condutas terapeuticas.
  - Aceite clinico humano concedido pelo responsavel em 2026-08-13, com
    Professional autorizado e paciente sintetico. Os gates de go-live e a
    configuracao juridica e operacional continuam obrigatorios para pacientes
    reais.
  - Especificacao: `fase-239-validacao-clinica-usabilidade-prontuario.md`.

- [x] Fase 240 - Estabilizacao do main e verdade operacional. [BLOQUEADOR]
  - Corrigir regressao Playwright do sino/permissoes e cadastro de paciente,
    tornar os testes temporais do portal deterministas e eliminar flakiness de
    cabecalho sem alterar comportamento clinico.
  - Substituir specs focadas pela suite backend completa no CI; corrigir
    dependencias web de severidade alta e validar build real.
  - Reativar o cron de backup, atualizar o canario de restore para a migration
    `1026` e tabelas tenant-scoped recentes e reconciliar documentos vivos.
  - Implementacao e gates locais aprovados em 2026-08-13: 122 suites/829 testes
    backend, 6/6 Playwright focados em desktop/mobile, lint, typechecks, builds,
    35 testes de autorizacao e audit web/backend sem vulnerabilidade conhecida.
  - Encerrada em 2026-08-13: o commit `5a87461` passou no `OctaClin CI`
    (`31713367178`) e o workflow `Backup producao` (`31713397791`) concluiu
    dump, envio cifrado ao B2, restore no banco dedicado e canario da migration
    `1026`/RLS. A variavel do cron permanece habilitada para as proximas
    execucoes agendadas.
  - Evidencia: `fase-240-estabilizacao-main-verdade-operacional.md`.

- [x] Fase 241 - Hardening da IA clinica. [IMPORTANTE - CONDICIONAL]
  - Reaproveitar seletivamente as protecoes do PR draft `#6`, sem merge direto
    do branch antigo: vinculo de midia/referencias ao tenant e paciente,
    idempotencia concorrente, timeout, erro sanitizado e autenticacao entre
    backend e servico de IA.
  - Gate: obrigatoria antes de oferecer IA comercialmente; a flag permanece
    desabilitada ate segredo compartilhado e aceite sintetico no tenant piloto.
  - Escopo Mobile removido desta fase para impedir integracao do branch legado.
  - Concluida em 2026-08-13: referencias e midia isoladas por tenant/paciente,
    hash verificado ponta a ponta, lock concorrente, rate limit, timeout,
    resposta limitada, erro sanitizado e autenticacao NestJS/FastAPI. A UI usa
    apenas imagens confirmadas e exige revisao humana. PR `#40`, commit
    `ec578a6` e CI `31749993251` aprovados; sem migration e sem ativar a flag.
  - Evidencia: `fase-241-hardening-ia-clinica.md`.

- [x] Fase 243 - Modernizacao e hardening do Mobile. CONCLUIDA em 2026-08-20. [SEGURANCA - ANTECIPAR]
  - Achado da Fase 229: Expo SDK 52 carrega `tar@6.2.1` pela CLI com alerta
    critico e outras dependencias transitivas antigas. Atualizar o SDK de forma
    incremental e suportada, executar `expo install --fix`, `expo-doctor`,
    typecheck e audit zerado antes de distribuir qualquer build Mobile.
  - Gate: manter `mobile.sync=false` e o Mobile fora da oferta ate concluir a
    atualizacao, autorizacao por paciente, testes offline e distribuicao segura.
  - Triagem de 2026-08-18: **os 37 alertas de seguranca abertos do repositorio
    estao todos em `octaclin-mobile/pnpm-lock.yaml`** (1 critico, 26 altos, 10
    medios), nenhum no backend, na web ou no ai-service. O alerta so sai pela
    subida do SDK, entao o PR `#25` (Expo 52 para 57) e a alavanca; `#22`,
    `#24`, `#29` e `#30` sao dependencias do mesmo ecossistema e devem subir
    junto, nunca isoladas, porque o Expo fixa as versoes compativeis.
  - Consequencia da concentracao: enquanto o Mobile estiver fora da oferta, o
    numero de alertas do repositorio nao mede risco do produto entregue. Nao
    tratar "37 alertas abertos" como bloqueio de producao do console/portal.
  - Revalidacao estatica de 2026-08-20: os 37 alertas continuam abertos no
    mesmo lockfile (1 critico, 26 altos e 10 medios), distribuidos entre 10
    pacotes. A presenca das versoes vulneraveis e confirmada; a explorabilidade
    no SaaS web atual nao foi demonstrada porque o app nativo nao e implantado.
  - Decisao de prioridade: executar esta fase como interrupcao de seguranca
    antes de iniciar uma sequencia longa de produto. Ela nao cria recursos de
    Mobile: apenas atualiza o ecossistema de forma coordenada, valida build e
    elimina a divida antes de qualquer distribuicao do app.
  - PRs `#22`, `#24`, `#25`, `#29` e `#30`: nao mergear isoladamente. Todos
    estao atrasados em relacao a `main`; o `#22` falha no job Mobile e os demais
    combinam pecas de majors diferentes. Substituir por um unico PR da fase e
    encerrar os cinco como superados somente depois de CI e audit aprovados.
  - Conclusao tecnica: Expo 57.0.15, React Native 0.86.2, React 19.2.3 e
    TypeScript 6.0.3; `expo-av` substituido por `expo-audio`; Doctor, typecheck,
    gate de seguranca e bundles Android/iOS/web aprovados. A auditoria local
    caiu de 38 para 2 vulnerabilidades altas de `image-size`, ambas sem versao
    corrigida upstream. O CI aceita somente esses dois advisories exatos e
    falha para qualquer outro.
  - Limite deliberado: a fase conclui a modernizacao, nao a distribuicao. O
    audit zerado continua obrigatorio para publicar o app; `mobile.sync=false`
    permanece, assim como os gates de autenticacao, armazenamento clinico,
    captura real de midia, identidade, transporte e backup nativo.
  - Integracao: PR `#84`, commits `069b7ce` e `bd91152`, merge `87b2f6a` e CI
    `32430036184` com os sete jobs verdes. Depois do merge, o GitHub passou de
    37 para 2 alertas, ambos altos de `image-size` sem patch. PRs `#22`, `#24`,
    `#25`, `#29` e `#30` encerrados como superados.
  - Evidencia: `fase-243-modernizacao-hardening-mobile.md`.

- [x] Fase 242 - Observabilidade interna e rollout seguro. [IMPORTANTE]
  - Complementar o monitor externo da Fase 220 com agregacao de erros e traces
    sem PHI, metricas de fila/Redis e integracoes, feature flags, canario e
    rollback documentado.
  - Gate: concluir antes de ampliar o piloto para varias clinicas ou escalar o
    backend para multiplas instancias.
  - Concluida em 2026-08-13: telemetria HTTP sanitizada e limitada, health,
    release e filas BullMQ no painel SuperAdmin, flags fail-closed por tenant
    para IA/Mobile, avaliador offline, gate no CI e rollback documentado.
  - Limite: a telemetria e por processo; multiplas instancias continuam
    bloqueadas ate existir agregacao externa ou distribuida.
  - Integracao aprovada: PR `#39`, merge `32559bd` e CI `31747184400` verde,
    incluindo o smoke completo com 162 testes Playwright.
  - Evidencia: `fase-242-observabilidade-interna-rollout-seguro.md`.

- [x] Fase 244 - Quitacao da divida de dependencias do backend, web e ai-service. CONCLUIDA em 2026-08-19. [NAO BLOQUEADOR]
  - Origem: triagem dos PRs do Dependabot em 2026-08-18. Quatorze PRs abertos,
    cinco deles do Mobile (Fase 243). Os nove restantes se separam por causa,
    e nao por pacote.
  - Incremento 1: os quatro sem trabalho de compatibilidade, mergeados um de
    cada vez com o CI de `main` verde entre um e outro. FastAPI 0.141.1
    (`7d666b0`), uvicorn 0.52.3 (`835aa50`), tailwind-merge 3.6.0 (`8b4c07b`)
    e `@types/node` 26.2.0 na web (`d09b522`).
  - Incrementos 2 e 3: o TypeScript 6 cobrou mais do que a triagem via, porque
    um erro de configuracao do `tsc` esconde os erros de arquivo. Foram
    `bf3d660` (baseUrl), `9809740` (`types` e modulo de estilo), `c930747`
    (`rootDir`), `10d99f5` (`lib ES2022`) e `5f1199e` (TypeScript 6 na web com
    o harness de testes). Com eles entraram `1db3e28` (`@types/node` no
    backend) e `e60e7fd` (TypeScript 6 no backend).
  - Incremento 4: cron-parser 5 em `3c3bebd`, com teste fixando o proximo
    disparo do check-in recorrente antes da troca de API, verificado por
    mutacao.
  - PRs `#35` e `#26` do Dependabot foram fechados e refeitos como `#66` e
    `#69`: quando o bump exige mudanca de codigo, versao e codigo entram no
    mesmo commit ou `main` fica quebrada no intervalo.
  - Pendencia com prazo: o `ignoreDeprecations: '6.0'` do harness de testes da
    web cai no TypeScript 7, que remove `moduleResolution=node10`.
  - Evidencia: `fase-244-quitacao-divida-dependencias.md`.

- [x] Fase 245 - Migracao do Next.js 15 para 16. CONCLUIDA em 2026-08-19. [NAO BLOQUEADOR]
  - Origem: PR `#27` do Dependabot, que falhava no job `Web Next.js` porque o
    Next 16 usa Turbopack por padrao e recusa projeto com configuracao webpack
    e nenhuma de turbopack. Substituido pelo PR `#70`, commit `f4d92e9`.
  - A condicao que faria a fase crescer nao se confirmou: o Next 16.3.1 aceita
    `react ^18.2.0`, entao o `react@18.3.1` fixado continua servindo e nao houve
    migracao de framework.
  - Decisao de bundler: nem portar para `turbopack` nem fixar `--webpack`. O
    bloco `webpack()` so apontava o alias `@` para a raiz, que ja vem do
    `paths` do `tsconfig.json`, lido pelos dois bundlers. O bloco saiu inteiro.
  - Gate `test:next15` reavaliado e renomeado para `test:apis-dinamicas`: o
    Next 16 removeu de vez o acesso sincrono a `params`/`searchParams`, entao o
    gate vale mais agora; so o nome estava preso a uma major que passou.
  - Deixado de proposito: `eslint-config-next` no 15.5.22, porque o 16 exige
    ESLint 9 com flat config, migracao de lint que nao pertence a esta fase.
  - Validacao: 7 jobs verdes no PR e em `main`; localmente `typecheck`, `lint`,
    `build`, `test:authz` (66 testes), `test:apis-dinamicas` (94 arquivos), os
    dois gates de seguranca e o smoke completo com Playwright, 178 testes
    passando e 2 pulados.
  - Deploy validado: producao passou a servir o build Turbopack e o `Monitor
    producao` voltou ok em readiness, dependencias e web (execucao `32287204104`).
  - Evidencia: `fase-245-migracao-next-16.md`.

- [x] Fase 246 - Operacao segura de repositorio publico e reconciliacao documental. CONCLUIDA em 2026-08-20. [BLOQUEADOR OPERACIONAL]
  - Decisao: manter `octanutri-clin/octaclin` publico para usar GitHub Actions
    sem custo. Nenhum secret, dado clinico, dump ou URL autenticada pode entrar
    no Git, issues, PRs, logs ou documentacao publica.
  - GitHub: Secret Scanning, Push Protection, Dependabot Security Updates e
    reporte privado de vulnerabilidade ativos. O ruleset `main: PR e CI
    obrigatorios` exige PR, sete checks, conversa resolvida, branch atualizada,
    e bloqueia force-push e exclusao; aprovacoes ficam em zero para nao travar
    uma equipe de um mantenedor.
  - Auditoria: varredura local e de 594 commits sem segredo real identificado.
    A URL em `.env.integracao` e local, ignorada e nao rastreada. Candidatos
    historicos foram fixtures/documentacao. Alertas Dependabot abertos continuam
    concentrados no Mobile, tratado na Fase 243, que segue fora da oferta.
  - A Fase 201 permanece aberta: a trava por tenant do PR `#73` fecha o risco
    de cron concorrente, mas o worker Render e a entrega sintetica unica ainda
    sao necessarios antes de replicas.
  - Evidencia: `fase-246-repositorio-publico-governanca.md` e `SECURITY.md`.

- [x] Fase 247 - Qualidade de interface e linguagem. [IMPORTANTE - PRE-PILOTO]
  - Concluídos: `DESIGN.md`, `UX-CONTRACT.md`, campos compartilhados de 44 px,
    scrollbar, cópia do shell/erro/feedback/cadastro/exames e remoção de duas
    fontes de divergência de hidratação em agenda e prontuário.
  - Validação: lint sem erros, typecheck, build, contrato visual e 10 cenários
    Playwright de acessibilidade em desktop e mobile.
  - Documento: `fase-247-qualidade-interface-linguagem.md`.

- [x] Fase 248 - Estados e recuperação das superfícies clínicas. [ESSENCIAL - BLOQUEADOR PRE-PILOTO]
  - Concluídos: classificador compartilhado de falhas, esqueletos iniciais,
    estados de permissão e indisponibilidade, recuperação acionável e
    preservação dos formulários de consulta, paciente e evolução.
  - Mensagens técnicas, JSON, HTML, status HTTP e rotas internas foram
    bloqueados também nos módulos internos de agenda e prontuário.
  - Gate: 4 cenários Playwright aprovados em desktop e mobile; Lighthouse da
    tela de falha com 100 em acessibilidade e 29 auditorias aprovadas.
  - Documento: `fase-248-estados-recuperacao-superficies-clinicas.md`.

- [x] Fase 249 - Densidade e responsividade do console clínico. [IMPORTANTE - NAO BLOQUEADOR ISOLADO]
  - Concluidos: `FaixaAcoes`, abas sem quebra, densidade responsiva do shell e
    cartoes, agenda dia/semana por viewport, tabela compacta de pacientes e
    prontuario com acoes e abas em faixas unicas no celular.
  - Gate: 3 cenarios Playwright aprovados em desktop e mobile, screenshots em
    1440/390, teclado, ausencia de overflow e Lighthouse 100 nas quatro
    categorias auditadas em desktop e mobile.
  - Penpot: pagina `09 — Fase 249: Densidade e responsividade`, zero erros e
    somente dados sinteticos.
  - Documento: `fase-249-densidade-responsividade-console-clinico.md`.

- [x] Fase 250 - Encerramento da dívida de segurança Mobile e higiene de PRs. [ESSENCIAL - SEGURANCA]
  - [x] Resultado da Fase 243 reconciliado: alertas corrigiveis zerados, duas
    excecoes sem patch documentadas e gate fail-closed no CI.
  - [x] PRs `#22`, `#24`, `#25`, `#29` e `#30` encerrados apos o merge do
    substituto `#84`.
  - [x] Revalidado em 2026-08-20: ainda nao existe patch para os dois advisories de `image-size`; `mobile.sync=false` e NO-GO permanecem.
  - [x] Encerrado o PR `#6`, conflitante e superado pelas implementacoes atuais de
    isolamento Mobile/IA, apos 42 testes direcionados aprovados.
  - Gate local: Expo Doctor, typecheck, build, audit e `mobile.sync=false`
    aprovados. CI completo sera confirmado no PR desta fase.
  - Documento: `fase-250-encerramento-divida-mobile-higiene-prs.md`.

- [x] Fase 251 - Revisão integral de linguagem e microcopy. [IMPORTANTE - PRE-PILOTO]
  - Auditar português, termos clínicos, nomes de ações, mensagens de erro,
    confirmações e estados vazios em todas as rotas profissionais e do paciente.
  - Consolidar glossário e teste estático para termos proibidos, rótulos
    técnicos e inconsistências recorrentes.
  - Concluida em 2026-08-21: guia canonico, gate AST no CI e revisao das
    superficies profissionais, publicas e dos portais.
  - Validacoes: linguagem, lint sem erros, typecheck, build, Playwright
    desktop/mobile, 10 cenarios de acessibilidade, regressao das Fases 248/249
    e Lighthouse 100.
  - Documento: `fase-251-revisao-integral-linguagem-microcopy.md`.

- [x] Fase 252 - Arquitetura de navegação e descoberta de funcionalidades. [ESSENCIAL - PRE-PILOTO]
  - Reconciliar rotas implementadas, permissões e itens visíveis por papel para
    que nenhuma capacidade pronta fique inacessível após o login.
  - Agrupar Clínica, Relacionamento e Administração, com busca de comandos e
    troca de painel disponível exclusivamente ao SuperAdmin.
  - Concluida em 2026-08-21: catalogo canonico passou a alimentar menu, paleta e
    autorizacao de rotas; menu mobile completo e matriz por papel foram
    validados com dados sinteticos.
  - Validacoes: typecheck, lint sem erros, build, autorizacao, base visual,
    linguagem, 4 cenarios Playwright, 10 cenarios de acessibilidade, Chrome
    DevTools e Lighthouse 100.
  - Documento: `fase-252-arquitetura-navegacao-descoberta.md`.

- [x] Fase 253 - Agenda clínica confiável e operacional. [ESSENCIAL - CONCLUIDA EM 2026-08-21]
  - Fechar visualizações dia, semana e lista; criar, bloquear, desbloquear,
    concluir, remarcar, registrar falta e cancelar sem ambiguidade.
  - Tornar conflitos, sincronização Google, notificações e solicitações públicas
    observáveis, idempotentes e recuperáveis sem perder a agenda interna.
  - [x] Implementacao, testes focados, builds, autorizacao, Playwright,
    acessibilidade e preflight SQL no banco isolado concluidos em 2026-08-21.
  - [x] Migration aditiva `1720000001034` aplicada em 2026-08-21 com
    `neondb_owner` no banco de producao explicitamente confirmado; 47/47 no
    TypeORM, funcao minima e RLS/FORCE RLS verificados.
  - [x] PR `#91` integrado no merge `ea6ed12`; CI `32507735771`, deploys,
    health com 47 migrations, BFF protegido, link publico controlado e monitor
    de producao `32508654126` aprovados.
  - Documento: `fase-253-agenda-clinica-confiavel-operacional.md`.

- [x] Fase 254 - Lista e cadastro robusto de pacientes. [ESSENCIAL - PRE-PILOTO]
  - Consolidar busca, filtros salvos, risco, responsável, última consulta,
    próxima ação, duplicidade e cadastro completo já modelado.
  - Separar listagem, criação e edição; preservar contexto e rascunho em falhas.
  - [x] Incremento 1: fundacao de dados e servicos integrada no PR `#93`;
    migration `1035` aplicada e producao validada com 48 migrations.
  - [x] Incremento 2: rotas proprias de criacao/edicao, componentes separados,
    autorizacao especifica e rascunho em `sessionStorage`; integrado no PR
    `#101`.
  - [x] Incremento 3: filtros salvos e duplicidade na interface, com validacao
    funcional, responsiva, acessivel e de seguranca; integrado no PR `#102`,
    merge `baf40ef`, incluindo recalculo server-side da dispensa, debounce sem
    janela de envio e arquivamento confirmado. Sem nova migration; CI
    `32590205628` aprovado, incluindo smoke local completo.

- [x] Fase 255 - Prontuário clínico orientado à linha de cuidado. [ESSENCIAL - BLOQUEADOR PRE-PILOTO]
  - Reorganizar resumo, evoluções, plano, formulários, mensagens, materiais e
    histórico com cabeçalho persistente e ações rápidas autorizadas.
  - Reduzir carga inicial e densidade, proteger alterações não salvas e manter
    trilha de auditoria e escopo do paciente em cada aba.
  - Concluida tecnicamente em 2026-08-22, sem migration. Materiais, Anexos e o
    diretorio profissional carregam sob demanda; falhas sao locais; deep links
    passam por allowlist de permissao; rascunhos e controles mutaveis foram
    alinhados ao contrato backend. Validacoes: Playwright 44/44, backend 36/36,
    authz/BFF 66/66, acessibilidade 10/10, linguagem 8/8 e builds aprovados.
  - Documentos: `PLANO_FASE_255.md` e
    `fase-255-prontuario-clinico-linha-cuidado.md`.

### Programa Security & Quality antes da Fase 256

- [x] SQ-0 - Verdade do backlog. [CONCLUIDA NO PR #210]
  - [x] Snapshot ativo capturado em 2026-09-07 sobre o commit
    `56afc7c2f3dbe3fc2d60120782b70c2062d66bde`: 238 alertas de Code Scanning
    (235 Trivy e 3 Semgrep), 2 Dependabot e 0 Secret Scanning.
  - [x] Os 240 alertas abertos foram materializados exatamente uma vez em
    `docs/governance/inventario-security-quality.json`, com owner, revisao e
    onda de destino. SQ-0 corrigiu zero alertas; o snapshot do PR 37 permanece
    historico e imutavel.
  - [x] Gate `pnpm test:inventario-security-quality` integrado ao job
    `Governanca de repositorio`; o CI valida apenas o snapshot versionado, sem
    rede, `gh`, token ou permissao adicional. Captura deliberada local por
    `pnpm security:capturar-inventario`.
  - [x] Checks do Pull Request, revisao humana e merge `316165d` na `main`.
- [~] SQ-1 - Corrigir alertas com versao corrigida, em PRs independentes. [ATIVA]
- [~] SQ-1A: atualizar o digest oficial da base Node 22 e eliminar os 40
    alertas corrigiveis de `libssl3`/`libcrypto3`, preservando o harness de
    runtime e registrando o digest anterior para rollback. [CORRECAO EM ANDAMENTO]
    A verificacao de 2026-09-07 registrou que a imagem oficial ainda continha
    OpenSSL antigo; em 2026-09-28, a imagem oficial Node 22.23.2 Alpine 3.24
    passou a estar disponivel com `libcrypto3` e `libssl3` 3.5.8-r0 em
    `linux/amd64` e `linux/arm64`. A adocao do digest esta em validacao; os
    alertas permanecem abertos ate novo scan da `main`. Nenhum workaround de
    instalacao mutavel foi adotado.
  - [x] SQ-1B: remover npm, npx, pnpm e corepack das imagens finais Node sem
    quebrar o boot, os artefatos, o healthcheck ou o smoke.
    - [x] Web integrado pelo PR `#211`, merge `05e81c4`: contrato, build,
      health, smoke, scan, revisao e harness verdes; `trivy-imagem-web` caiu de
      39 para 20 resultados na analise `1740151860` da `main`.
    - [x] A recaptura sobre `05e81c4` confirmou que os 19 resultados do npm nao
      permanecem no web, mas mostrou o mesmo conjunto no backend: a distribuicao
      atual e 20 web, 39 backend e 176 IA, mantendo 238 Code Scanning.
    - [x] Complemento backend com contrato RED -> GREEN: o estagio final remove
      os comandos e diretorios globais de npm/Corepack sem tocar em Node,
      `node_modules` da aplicacao, `dist` ou `CMD`.
    - [x] Matriz Trivy configurada para provar as ausencias tambem no container
      backend, com argumentos posicionais seguros e health ainda `factual`.
    - [x] Build, hardening, scan da imagem, revisao e merge do complemento pelo
      PR `#212`, merge `38ab752`.
    - [x] Recaptura final na `main`: 219 Code Scanning, sendo 20 web, 20
      backend, 176 IA e 3 Semgrep; mais 2 Dependabot e 0 Secret Scanning.
  - [x] SQ-1C: provar no SBOM a procedencia dos 3 achados Python, corrigir na
    origem real e preservar lock por hash e testes do servico. [CONCLUIDA NO PR #213]
    - [x] CycloneDX correlacionado por camada: `msgpack@1.1.2`,
      `setuptools@70.3.0`, pip e demais componentes vendorizados pertencem a
      camada da base; as 22 dependencias da aplicacao pertencem a outra camada.
    - [x] Contrato RED -> GREEN exige remover o pip global no estagio final e
      configura o harness IA para recusar `pip`, `pip3` e o pacote global.
    - [x] Falso verde do preflight corrigido com propagacao de exit code de
      comandos nativos e regressao sintetica no gate de workflows seguros.
    - [x] Gates locais completos, PR, build/health real, SBOM e scan revisados.
    - [x] Revisao humana, merge `ee9cfed` e recaptura na `main` comprovaram IA de 176
      para 173 sem alterar web, backend, Semgrep, Dependabot ou secrets.
- [~] SQ-2 - Comparar bases suportadas e minimizar a superficie da imagem de IA
  para os 173 alertas sem fixed version, sem trocar seguranca por perda de
  compatibilidade, suporte ou operabilidade. [AGUARDANDO UPSTREAM]
  - [x] A imagem suportada foi reconciliada por componente e camada; os 173
    resultados atuais nao informam versao corrigida alcancavel.
  - [ ] Reavaliar quando a imagem oficial publicar base materialmente melhor.
- [x] SQ-3 - Triar manualmente os 3 alertas Semgrep e reavaliar os 2 advisories
  `image-size`. Enquanto nao houver patch upstream, `SC-2026-005` e o Mobile
  NO-GO permanecem; nenhum alerta deve ser ocultado. [CONCLUIDA NO PR #214]
  - [x] Alertas Semgrep `#76`, `#82` e `#83` classificados por fonte, sink e
    entrada controlavel em `RELATORIO_SEMGREP_SQ3_2026-09-08.md`.
  - [x] Construcao de cada alerta removida sem `nosemgrep`, exclusao de regra ou
    dispensa; regressao RED -> GREEN cobre `recipientId` herdado do prototipo.
  - [x] Dependabot `#35` e `#36` continuam abertos sem patch, sob
    `SC-2026-005` e Mobile NO-GO.
  - [x] Gates locais: 39 testes focados; suite backend com 175 suites e 1.589
    testes PASS e 4 suites/37 testes de integracao SKIPPED; typecheck, build,
    matriz de confiabilidade, triagem, inventario, docs, secrets e diff verdes.
  - [x] Primeiro SARIF do PR `#214`: run Semgrep `34253548993`, 500 regras,
    2.086 arquivos e 0 achados; upload processado pelo GitHub.
  - [x] Checks finais do head, revisao humana e merge `98b6e5f`.
  - [x] Pos-merge: Semgrep `34256077482`, Trivy `34256077527`, CodeQL
    `34256077546` e CI `34256077528` verdes na `main`.
- [x] SQ-4 - Reexecutar CodeQL, Semgrep, Trivy, Dependabot e Secret Scanning
  sobre a `main` corrente e encerrar somente com criticos/altos corrigiveis em
  zero, alertas residuais integralmente inventariados, owners/revisoes presentes
  e CI, SBOM, runtime e scanner de secrets verdes. [CONCLUIDA NO PR #215]
  - [x] Recaptura sobre `98b6e5f`: 213 Trivy, 2 Dependabot, 0 Secret Scanning,
    total 215; Security tab e fotografia sanitizada concordam.
  - [x] Inventario ativo reconciliado em tres causas raiz: 173 IA sem patch, 40
    OpenSSL aguardando nova imagem oficial Node 22 Alpine e 2 `image-size` sem
    patch. Todos permanecem abertos, com owner e revisao.
  - [x] Gate TDD recusa investigacao pendente, critical/high corrigivel e
    `aguardando_upstream` com patch sem bloqueio do artefato suportado.
  - [x] Testes do inventario/captura: 43 PASS; CLI: 215 alertas cobertos.
  - [x] Checks da PR (`Semgrep 34256077482`, `Trivy 34256077527`, `CodeQL
    34256077546`, `OctaClin CI 34256077528`) verdes, revisao humana e merge
    `98b6e5f` confirmado pela API do GitHub (PR GitHub `#215`, mergeado em
    2026-09-08T19:35:56Z). O inventario materializado (213/2/0) e uma
    fotografia daquele merge, nao uma contagem atual; nenhuma nova captura foi
    executada nesta reconciliacao de 2026-09-10 porque as ferramentas
    disponiveis nesta sessao nao expoem `code-scanning`/`dependabot`/
    `secret-scanning alerts` da API do GitHub (apenas Actions, PRs e conteudo
    de arquivos). Uma recaptura real com `pnpm security:capturar-inventario`
    (exige `gh` autenticado) permanece pendente antes de qualquer decisao que
    dependa da contagem atual de alertas.
- [x] PR 54 (governanca) - integrado no `main` pelo PR GitHub `#222` em
  2026-09-10, merge `804e0bb7c714d7fc835db812229c6ffcb90c626a`, base `f6f90ef`.
  Os checks da PR (`CodeQL`, `Semgrep`, `Trivy`, `Dependency Review`,
  `OctaClin CI`) ficaram verdes sobre o head `d8beba8` antes do merge humano.
  Consulta `list_pull_requests state=open` em 2026-09-10 nao retornou nenhuma
  PR aberta imediatamente apos o merge. A quarta execucao DAST externa contra
  staging descartavel permanece pendente de autorizacao especifica.
- [x] Recuperacao observada do monitor paralelo: a execucao agendada 577, run
  `34045002742`, falhou por tres timeouts no primeiro readiness e abriu a issue
  `#206`; a verificacao read-only posterior obteve readiness/detalhado/web 200.
  O comentario de recuperacao foi registrado em `2026-09-06T16:55:33Z`, a issue
  foi fechada e as execucoes posteriores observadas passaram, ate o run
  `34244302631` criado em `2026-09-08T15:22:13Z`. Ele ainda usa `ee9cfed`; nao
  houve agenda posterior sobre `98b6e5f`. A causa externa exata continua nao
  comprovada.

- [x] Fase 256 - Formulários e check-ins ponta a ponta. [CONCLUIDA EM
  2026-09-10]
  - Desbloqueio: PR 54 (governanca) integrado pelo PR GitHub `#222`, merge
    `804e0bb`, checks verdes; SQ-4 concluida no PR GitHub `#215`. Nenhuma PR
    aberta no repositorio no momento do desbloqueio.
  - Validar criação, biblioteca, versão, distribuição, rascunho do paciente,
    resposta, leitura clínica, matriz longitudinal e registro no prontuário.
  - Cobrir carregamento, indisponibilidade, erro, retomada e acessibilidade em
    desktop e celular com dados sintéticos.
  - [x] Auditoria: o fluxo pedido ja existe quase por completo no modulo
    `questionarios` (backend e web); o trabalho real e validacao/fechamento
    de lacunas pontuais, nao implementacao do zero. Lacunas confirmadas:
    ausencia de evidencia atual de teste (resolvida nesta fase), mensagem de
    indisponibilidade do formulario publico repassando corpo cru do backend
    sem recuperacao sem reload (corrigida no Incremento 1), historico de
    versoes navegavel (pendente, escopo maior) e ambiguidade de nomenclatura
    entre "check-in rapido" e "check-in via questionario" (decisao de produto
    pendente, nao alterada).
  - [x] Incremento 1: recuperacao no carregamento do formulario publico
    (mensagem segura em PT-BR + botao "Tentar novamente"), com TDD (teste
    Playwright RED antes da implementacao). Suites reais executadas apos
    instalar dependencias (ausentes no ambiente): backend 83/83, Playwright
    do modulo 14/14 (formulario-publico 6/6, questionarios-editor 8/8),
    acessibilidade do modulo 12/12 sem regressao, typecheck/build/lint
    backend e web aprovados, `test:authz` aprovado, secrets e diff --check
    aprovados. `validate:docs`/`validar-preflight.ps1` SKIPPED (PowerShell
    indisponivel neste ambiente Linux). Detalhes completos:
    `docs/history/phases/fase-256-formularios-checkins-ponta-a-ponta.md`.
  - [x] Incremento 2: cobertura de indisponibilidade no envio final de
    respostas, no salvamento de rascunho e no envio de anexo, distinguindo
    resposta de negocio (4xx, mostrada como esta) de falha opaca de servidor
    (5xx, sempre mensagem generica). Corrigiu tambem um efeito colateral do
    Incremento 1 (o carregamento havia ficado generico demais, escondendo
    mensagens legitimas como "Formulario expirado."). TDD: 4 cenarios
    Playwright RED antes da implementacao, GREEN depois; suite completa do
    modulo (`formulario-publico.spec.mjs` 12/12, `acessibilidade.spec.mjs`
    subconjunto 16/16) sem regressao, desktop+mobile. Detalhes:
    `docs/history/phases/fase-256-formularios-checkins-ponta-a-ponta.md`.
  - [x] Incremento 3: historico de versoes navegavel do questionario, sem
    nova tabela/migration (reaproveita o snapshot congelado por envio ja
    existente). Novo endpoint `GET /questionarios/:id/versoes`, painel
    expansivel no editor web. TDD: 4 testes backend + 1 cenario Playwright,
    todos GREEN; suites completas do modulo sem regressao.
  - [x] Decisao de produto (dono do produto, 2026-09-10): "check-in rapido"
    -> "Registro de habitos"; "check-in via questionario" -> "Retorno de
    avaliacao". Aplicado apenas ao texto visivel dos dois conceitos
    confirmados; um terceiro conceito ambiguo (categoria de tarefa "Check-in"
    prescrita pelo profissional) e usos genericos em automacoes/comunicacoes/
    gamificacao/IA foram deliberadamente preservados, fora do escopo da
    decisao. Detalhes: `docs/history/phases/fase-256-formularios-checkins-ponta-a-ponta.md`.
  - Fase concluida em 2026-09-10. Merges: PR GitHub `#223` (Incremento 1),
    `#224` (Incremento 2), `#225` (Incremento 3 + rename). Validacoes finais
    reconfirmadas na main pos-merge (`7e9ec76`): typecheck backend e web,
    78/78 testes backend focados do modulo (`servico-questionarios`,
    `controlador-questionarios`, `controlador-formularios-publicos`,
    `servico-pacientes`), scanner de secrets e `git diff --check`. Nenhuma
    migration em nenhum incremento. Proxima fase: 257.

- [x] Fase 257 - Portal do paciente orientado por tarefas. [ESSENCIAL - PRE-PILOTO]
  [CONCLUIDA EM 2026-09-10]
  - Priorizar próxima consulta e próxima ação; organizar plano, check-ins,
    tarefas, materiais, formulários, mensagens, perfil e privacidade.
  - Usar linguagem simples, confirmações explícitas e nunca expor risco clínico
    ou detalhes internos ao paciente.
  - Auditoria inicial: a priorizacao (proxima acao/consulta/plano) e a
    navegacao por tarefas ja existiam desde as Fases 162/181. Plano de
    incrementos e evidencias completas em
    `docs/history/phases/fase-257-portal-paciente-orientado-tarefas.md`.
  - Incremento 1: confirmacao explicita (`ModalConfirmacao`) antes de
    desmarcar consulta pelo portal.
  - Incremento 2: cartao "Proxima acao" da home ranqueia formularios
    pendentes e tarefas nao concluidas pelo prazo mais proximo, em vez de
    sempre mostrar so o primeiro formulario.
  - Incremento 3: paciente pode marcar tarefa/meta (nao checkin/orientacao)
    como concluida pelo portal, com confirmacao explicita e definitiva
    (so o profissional reabre pelo prontuario); notifica o profissional
    responsavel. Unica migration da fase: amplia o CHECK de tipos do
    centro de notificacoes (`1720000001039`), aditiva.
  - Incremento 4: removido bloco de codigo morto `id="acoes"` (sobra da
    Fase 162, nunca renderizado).
  - Nenhuma mudanca de contrato de leitura do portal em nenhum incremento.
    Validacoes completas (backend, frontend, Playwright desktop+mobile,
    typecheck, lint, build, test:authz, gate de linguagem, secrets,
    diff --check) por incremento no documento da fase.

- [x] Fase 258 - Central de comunicações confiável. [ESSENCIAL - PRE-PILOTO]
  [CONCLUIDA EM 2026-09-10]
  - Unificar conversas por paciente, canal, responsável e pendência; exibir
    envio, entrega, leitura, falha, retentativa e origem da mensagem.
  - Validar Gmail e WhatsApp com templates, idempotência, consentimento,
    opt-out e degradação segura quando a integração estiver indisponível.
  - Auditoria inicial: modulo `comunicacoes` ja tem infraestrutura solida
    (webhook WhatsApp endurecido, retry automatico via fila/outbox,
    conteudo cifrado). Gaps concretos identificados: sem chave de
    idempotencia no disparo; opt-out so respeitado pelas automacoes, nao
    pelo disparo manual; sem visao unificada cruzando canal+responsavel;
    status de entrega do WhatsApp preso em JSON aninhado; sem taxonomia
    de origem da mensagem. Plano completo em
    `docs/history/phases/fase-258-central-comunicacoes-confiavel.md`.
  - Incremento 1 concluido: chave de idempotencia opcional no disparo de
    mensagens (`chaveIdempotencia`), com indice unico parcial no banco
    (migration `1720000001040`, aditiva). Retry/replay com a mesma chave
    retorna a mensagem ja criada em vez de duplicar o envio. Escopo
    backend apenas nesta rodada (ver documento da fase para o motivo de
    nao ter sido ligado ainda ao console manual nem as automacoes).
  - Incremento 2 concluido: opt-out passa a ser respeitado tambem no
    disparo manual (antes so as automacoes checavam). Decisao de produto:
    avisar e permitir override — profissional ve confirmacao explicita
    (`ModalConfirmacao`) e pode enviar mesmo assim; sem override,
    disparo para canal que o paciente desativou e recusado (409).
    Automacoes de sistema nao mudam. Sem migration.
  - Incremento 3 concluido: status de entrega do WhatsApp (sent/
    delivered/read/failed) promovido de campo dentro de
    `payload.ultimoStatusMeta` para colunas de primeira classe
    (`status_entrega_whatsapp`, `status_entrega_atualizado_em`,
    migration `1720000001041`, aditiva). `ServicoWebhookWhatsapp`
    grava as duas em toda atualizacao de status; frontend le a coluna
    nova nos badges de entrega, com fallback ao JSON legado so para
    mensagens gravadas antes da migration.
  - Incremento 4 concluido (ultimo da fase): visao unificada cruzando
    canal e responsavel. Conversas passam a agrupar mensagens de
    qualquer canal do mesmo paciente (antes so WhatsApp; email ficava
    numa lista plana separada), com selo de canal por conversa/mensagem;
    filtro por profissional responsavel na inbox, visivel quando o
    tenant tem mais de um profissional. Acoes exclusivas de WhatsApp
    (Responder, Nota interna) passam a exigir que a conversa tenha pelo
    menos uma mensagem de WhatsApp, evitando gravar dado incorreto
    (ex.: nota rotulada `origem: whatsapp` numa conversa so de email).
    Sem migration. Taxonomia de origem da mensagem e gate de aprovacao
    de template para email (gaps identificados na auditoria inicial mas
    fora do plano de 4 incrementos) ficam como candidatos de fase
    futura.

- [x] Fase 259 - Acesso, convite e ativação sem suporte manual. [ESSENCIAL - PRE-PILOTO]
  [CONCLUIDA EM 2026-09-11]
  - Revisar login, primeiro acesso, recuperação, convite, troca de senha,
    expiração, aceites legais e mensagens de conta bloqueada ou sem permissão.
  - Manter API e tenant fora do fluxo comercial cotidiano e validar os quatro
    papéis com isolamento e redirecionamento corretos.
  - Auditoria inicial: modulo `auth` ja maduro (login, MFA por capability,
    recuperacao de senha, sessoes com rotacao/deteccao de reuso, convite de
    paciente com aceite LGPD). Gaps concretos: primeiro acesso de staff
    indistinguivel de recuperacao de senha (mesma tela "Redefinir senha");
    convite de staff nao exige aceite legal (so o de paciente exige); dois
    mecanismos de convite distintos (paciente com entidade propria, staff
    reaproveitando a tabela de reset de senha); sem mensagem distinta de
    conta bloqueada (decisao deliberada anti-enumeracao); sem pagina
    dedicada de "sem permissao" (403). Decisoes de produto confirmadas:
    exigir aceite legal (termos+privacidade, sem LGPD) no convite de staff;
    manter mensagem generica de conta bloqueada (sem mudanca). Plano
    completo em `docs/history/phases/fase-259-acesso-convite-ativacao.md`.
  - Incremento 1 concluido: primeiro acesso de staff deixa de ser
    indistinguivel de recuperacao de senha. Backend expoe a origem do
    token (`payload.origem`, ja gravada no convite administrativo);
    frontend troca titulo/rotulo/CTA quando e primeiro acesso. Sem
    migration, sem mudanca para recuperacao de senha comum.
  - Incremento 2 concluido: convite de staff (Client/Professional/
    Collaborator) passa a exigir aceite de Termos de uso e Politica de
    privacidade na ativacao, gravado em `ConsentimentoLgpdOrm` (mesma
    tabela do paciente). `documentos-legais-paciente.ts` movido para
    `infraestrutura/lgpd/documentos-legais.ts` (deixou de ser conceito
    exclusivo de paciente). Sem migration.
  - Incremento 3 concluido: acessar rota fora do proprio papel ja
    redirecionava em silencio para um destino valido (nunca tela sem
    saida); passou a mostrar um aviso explicando o redirecionamento, em
    vez de uma pagina dedicada de "sem permissao" (403) que trocaria o
    redirect direto por um clique extra sem ganho real (decisao de
    produto confirmada). Middleware acrescenta `?aviso=sem-permissao` ao
    redirect; `PortalShell` (compartilhado por console, portal do
    paciente e portal do cliente) mostra o aviso e limpa o parametro da
    URL. Sem rota nova, sem migration.
  - Decisao final ao fechar a fase: nao unificar o mecanismo de convite
    (paciente vs. staff). `ConvitePacienteOrm` e `TokenRedefinicaoSenhaOrm`
    codificam dois ciclos de vida diferentes (paciente: usuario so existe
    apos a ativacao; staff: usuario ja existe, so falta senha). Fundir
    exigiria migration real e uma entidade generica servindo os dois
    ciclos, so por ganho arquitetural. Confirmado com o dono do produto:
    fica como esta, documentado como decisao e nao divida pendente.

- [x] Fase 260 - Desempenho, resiliência e diagnóstico operacional. [ESSENCIAL - ESTABILIDADE] [CONCLUIDA EM 2026-09-11]
  - [x] Definir orçamentos de carregamento e chamadas, eliminar cascatas de requests,
    revisar cache/invalidação e limitar componentes clínicos muito grandes.
    Incremento 4 entregue em 2026-09-11: gate de CI (orçamento de até 4
    endpoints distintos na aba Resumo do prontuário, já rodando via
    `pnpm smoke:visual`) e fim da cascata sequencial de paginação de
    profissionais (até 19 idas e vindas viravam uma rodada paralela).
    Revisão de cache/invalidação e divisão de componentes grandes
    (`portal-paciente.tsx`, `painel-agenda.tsx` e outros >1300 linhas) ficam
    fora desta fase por decisão de escopo: são decisões de arquitetura sem
    defeito concreto associado, candidatas a uma fase futura dedicada. Ver
    `docs/history/phases/fase-260-desempenho-resiliencia-diagnostico.md`.
  - [x] Correlacionar erro de interface, BFF e backend sem PHI; criar runbooks para
    falhas de banco, Redis, storage, e-mail, WhatsApp e Google Calendar.
    Incremento 2 entregue em 2026-09-11: `requestId` (ja gerado e propagado
    ate a trilha) passou a ser exibido ao usuario em falhas do prontuario e
    da agenda ("Codigo para suporte"), fechando a lacuna que fazia
    `RUNBOOK_SUPORTE.md` pedir esse dado sem a UI nunca o entregar. Os
    runbooks de banco/Redis/storage/e-mail/WhatsApp/Calendar ja existiam com
    profundidade adequada (a auditoria inicial comparou secoes com niveis de
    risco diferentes; corrigido e documentado na fase). Ver
    `docs/history/phases/fase-260-desempenho-resiliencia-diagnostico.md`.
  - [x] Reduzir o contrato inicial do prontuário a agregados e referências: detalhes
    clínicos descriptografados, mensagens, check-ins, evoluções e tarefas devem
    ser autorizados e carregados somente quando a área correspondente for aberta.
    Incremento 1 entregue em 2026-09-11: evoluções e tarefas saíram da
    `linhaDoTempo` decifradas (agora lazy via os endpoints dedicados que já
    existiam) e mensagens passaram a respeitar `comunicacoes.mensagens.ler`
    (correção de autorização, não só de performance) tanto no endpoint eager
    quanto no paginado. Ver `docs/history/phases/fase-260-desempenho-resiliencia-diagnostico.md`.
  - [x] Tornar a auditoria de mutações clínicas transacional ou baseada em outbox;
    leituras de PHI devem ter política explícita de persistência, retentativa e
    alerta, sem continuar silenciosamente quando o registro de auditoria falhar.
    Decisão de escopo: piloto nos pontos de leitura de PHI (prontuário,
    documentos clínicos, evoluções), não extensão completa dos ~101 call
    sites de `ServicoAuditoria.registrar`. Incremento 3 entregue em
    2026-09-11: campo `garantirRetentativa` enfileira a falha num outbox
    durável (`outbox_eventos`, reaproveitado de comunicações) em vez de
    descartar; `ProcessadorOutboxAuditoria` drena com até 5 retentativas e só
    conta como perda definitiva (alimentando o alerta já existente em
    `/operacoes`) ao esgotá-las. Nenhuma migration. Ver
    `docs/history/phases/fase-260-desempenho-resiliencia-diagnostico.md`.

- [x] Fase 261 - Regressão de segurança e privacidade do SaaS público. [ESSENCIAL - BLOQUEADOR PRE-PILOTO]
  - Revalidar autenticação, autorização por papel, RLS forçada, isolamento entre
    tenants, uploads, OAuth, webhooks, rate limit, auditoria e LGPD.
    Incremento 1 entregue em 2026-09-11: scanner antimalware real (ClamAV)
    integrado a `ServicoAntimalware` via `MecanismoClamAv` (protocolo
    INSTREAM/PING nativo, sem dependência nova), fechando a lacuna de
    "uploads sem antivírus real" registrada em ADR-018
    (`DECISOES_ARQUITETURA.md`); referência EICAR permanece como fallback
    documentado quando `CLAMAV_HOST` não está definido. Novo check
    `checks.antimalware` em `/health/detalhado`. Produção ainda precisa do
    daemon provisionado separadamente.
    Incremento 2 (auditoria + dois fechamentos concretos), entregue em
    2026-09-11: autenticação (rotação/reuso de refresh token), RLS forçada
    (todas as 41 tabelas com tenant), isolamento entre tenants (escopo por
    profissional com sentinela vazio, sem fallback para "sem filtro"),
    webhooks (HMAC WhatsApp e canal Google) e rate limit (proteção
    Redis-backed em login/recuperação/MFA/booking público) foram
    revalidados com evidência de código e teste negativo, e estão sólidos —
    ver auditoria completa referenciada em `STATUS_ATUAL_PROJETO.md`.
    Autorização por papel também está correta hoje, mas tinha um ponto
    cego estrutural: sem `APP_GUARD` global, nada no CI provava que um
    controlador novo nasceria com guarda; fechado por
    `scripts/validar-guardas-controladores.mjs` (novo gate de CI, ver
    `MATRIZ_CONFIABILIDADE_TESTES.md`). OAuth Google tinha uma lacuna
    concreta — `desconectar()` nunca revogava o token no Google, só
    localmente — corrigida em `ServicoConexaoGoogleCalendar.desconectar`
    (revogação tolerante a falha, mesmo padrão do encerramento do canal de
    watch). **Auditoria** tem cobertura ampla por convenção (~102 call
    sites) mas sem gate que prove isso; o piloto de retry via outbox da
    Fase 260 cobre só 5 desses 102 (documentado, não escondido). **LGPD e o
    gap real que sobrou**: consentimento e exportação de dados são reais e
    testados, mas o fluxo de exclusão/anonimização de solicitação LGPD e a
    política de retenção só contam e ticketam registros vencidos — **não
    excluem nem anonimizam nada**. Isso é o item que mais precisa de uma
    decisão do dono do produto antes de qualquer trabalho de engenharia
    (o que exatamente "excluir" significa por tipo de dado, prazo legal de
    retenção por categoria).
    Incremento 3 entregue em 2026-09-11, a partir de decisão de produto do
    dono (prontuário retido 20 anos do último registro; mensagem/arquivo
    clínico herda os 20 anos, administrativo é 12 meses/90 dias; conta de
    acesso do paciente é ação separada da eliminação de dados; logs de
    acesso 12 meses, nunca menos que 6; sem soft-delete disfarçado de LGPD
    — sem motivo de retenção válido, o dado é eliminado de verdade):
    schema aditivo em `pacientes` com o modelo de status exigido (`ACTIVE`,
    `ARCHIVED`, `RETENTION_HELD`, `DELETION_PENDING`, `DELETED`) e os
    campos `deletion_requested_at`/`retention_reason`/`retention_until`/
    `legal_basis`/`deleted_at`; tabela `tombstones_exclusao_lgpd` para o
    restore de backup não ressuscitar dado já eliminado.
    `ServicoPacientes.solicitarEliminacaoDadosLgpd` agora decide de
    verdade: com registro assistencial dentro dos 20 anos, fica
    `RETENTION_HELD` (preservado, nada é apagado); sem registro (ou fora do
    prazo), elimina de verdade agora — sobrescreve o identificador cifrado
    por um marcador de eliminação, limpa contato/hashes/data de
    nascimento/referência externa, grava o tombstone.
    `ServicoPacientes.desativarContaAcesso` é a segunda ação, distinta e
    independente (desativa só a conta de autenticação, nunca o
    prontuário). Duas rotas novas no controlador, cada uma com nome e
    auditoria próprios — nunca um "excluir paciente" genérico; "arquivar
    paciente" (`arquivar()`) continua sendo uma terceira operação
    separada, já existente. Escopo por profissional aplicado nos dois
    métodos novos, com teste negativo provando a rejeição.
    Incremento 4 (2026-09-12): dois dos quatro gaps documentados no
    Incremento 3 foram fechados. Categorização clínico/administrativo:
    `mensagens_notificacao.categoria` (nova, default `administrativo`;
    `DispararMensagemDto` ganha campo opcional, nenhum remetente atual
    marca `clinico`) e `arquivos_midia.categoria` (três valores novos —
    `temporario`, `exportacao`, `administrativo` — além dos quatro
    assistenciais existentes, que continuam herdando os 20 anos sem
    mudança). `politicasRetencaoDados()` ganha cinco políticas novas
    substituindo a única genérica de mensagens: administrativas (365
    dias), clínicas (7300 dias/preservar) para mensagens, e clínicos (7300
    dias/preservar), temporários (7 dias) e administrativos (90 dias) para
    arquivos. Interface web: nova seção "Privacidade e LGPD" em
    `PerfilCadastroPaciente` (modal de cadastro do paciente), com dois
    botões distintos — "Desativar conta de acesso" e "Solicitar
    eliminação de dados (LGPD)" — cada um com sua própria confirmação
    explicando a diferença em relação a arquivar e entre si, e exibindo o
    resultado (retido até quando, ou eliminado). Nenhuma tela usa
    "excluir paciente" genérico. BFF novo em
    `app/api/pacientes/[id]/lgpd/solicitacao-eliminacao` e
    `app/api/pacientes/[id]/conta-acesso/desativacao`, mesmo padrão de
    `exigirPermissaoBff('pacientes.gerenciar')` da rota de restaurar.
    `RUNBOOK_BACKUP_RESTORE.md` ganhou o procedimento manual de
    reconciliação (identificar tombstone posterior ao ponto no tempo do
    backup, reaplicar a eliminação pela aplicação, nunca por `UPDATE`
    manual) e a tabela nova na lista de conferência crítica.
    **Pendente e documentado, não escondido**: automação desse
    procedimento (script dedicado, sem restore real para validar contra
    dado de verdade nesta sessão); "acesso restrito" ao prontuário em
    `RETENTION_HELD` além do controle de autorização que já existe hoje.
    Nenhum dos dois é um risco novo de confidencialidade, integridade,
    isolamento de tenant, autenticação/autorização ou disponibilidade —
    são extensão de um desenho que já está correto na base, não correção
    de uma falha.
    **PR GitHub `#235` mergeado em `main` (`c14c51f`) em 2026-09-12**, base
    `1fe2119`, reunindo os Incrementos 3 e 4. A primeira execução real do
    CI neste PR pegou uma lacuna real: a tabela `tombstones_exclusao_lgpd`
    (Incremento 3) tinha `tenant_id` mas nunca recebeu `ENABLE`/`FORCE ROW
    LEVEL SECURITY` nem policy de isolamento — a prova de isolamento por
    tenant contra Postgres real (`rls-isolamento-tenant.integracao.spec.ts`,
    só roda em CI) reprovou o job. Corrigido na própria migration
    `1720000001043` (commit `0244c8a`) seguindo o padrão já usado em
    `sessoes_usuario` (`1720000001036`): enable + force + policy `ALL` com
    `using`/`with check` por `app.tenant_id`; spec da migration atualizado.
    CI final: 19 checks `SUCCESS` e 1 `SKIPPED` (`Provenance do SBOM`, nao
    aplicavel a PR), `mergeable_state: clean`, sem review pendente.
  - Instituir SLA de dependências, SBOM, revisão de workflows e gates de secrets,
    SAST e auditoria de produção; nenhum alerta crítico/alto aceito sem dono,
    prazo e justificativa documentada.
    Incremento 1 entregue em 2026-09-11: SLA de revisão por severidade
    (`revisarEm` com teto de 14/30/90/180 dias por severidade, salvo
    exceção rastreável) aplicado ao inventário de segurança
    (`scripts/validar-inventario-security-quality.mjs`,
    `docs/governance/POLITICA_SUPPLY_CHAIN_DEPENDENCIAS.md` secão 10).
    Incremento 2 (auditoria), 2026-09-11: SHA-pinning de workflows e o
    critério "dono/prazo/justificativa" em todo alerta crítico/alto estão
    sólidos e já bloqueiam o CI hoje — nada a fazer. Gate de secrets
    (`scripts/scan-secrets.mjs`) bloqueia o CI de fato, com cobertura de
    padrão estreita (sem detecção de entropia genérica) como lacuna menor.
    SBOM tem pipeline real (CycloneDX via Trivy, reprodutibilidade
    verificada), mas seu status de bloqueio sobre o artefato real (e não só
    sobre a lógica do validador) não está totalmente comprovado — checagem
    leve pendente. **Dois gaps reais, por decisão documentada e não por
    descuido**: SAST (CodeQL/Semgrep/Trivy) é deliberadamente não-bloqueante
    ("não transformar dívida histórica já triada em bloqueio cego" —
    `POLITICA_SUPPLY_CHAIN_DEPENDENCIAS.md`), só o Dependency Review
    bloqueia PR por vulnerabilidade nova; e "auditoria de produção" hoje é
    só o monitor de saúde/uptime (`scripts/monitor-producao.mjs`, cron a
    cada 30 min), sem nenhuma checagem de segurança contra o ambiente
    ao vivo (TLS, headers, auth probing). Fechar esses dois honestamente
    exige decisão de escopo do dono do produto, não só código. Recaptura
    da contagem corrente de alertas Dependabot/Code Scanning continua
    bloqueada pela ausência de `gh` autenticado nesta sessão (mesma
    limitação da reconciliação de 2026-09-10 em `STATUS_ATUAL_PROJETO.md`).
    Incremento 3 entregue em 2026-09-11, a partir de decisão de produto do
    dono sobre os dois gaps acima: SAST vira ratchet — ficam bloqueantes
    `CRITICAL`/`HIGH` de alta confiança novos, segredo/credencial,
    injeção, falha grave de auth/authz, IDOR/isolamento de tenant e
    vulnerabilidade crítica/alta corrigível em dependência nova; achado
    histórico (baseline) e `MEDIUM`/`LOW` continuam informativos.
    Semgrep sai na frente por ser o único com diff nativo (`--baseline-commit`
    contra o commit base do PR): passo novo, só em `pull_request`, com
    `--severity ERROR --error` reprova o job quando o PR introduz achado
    ERROR novo. CodeQL e Trivy ficam documentados em shadow (nenhum tem
    diff base-vs-head nativo; construir um sem conseguir provar o
    comportamento fim a fim nesta sessão teria risco real de bloquear PR
    legítimo ou deixar passar achado grave calado) — política completa e
    plano de expansão concreto em
    `docs/governance/POLITICA_SUPPLY_CHAIN_DEPENDENCIAS.md`.
    "Auditoria de produção" ganha um script novo e deliberadamente
    separado do monitor de saúde: `scripts/verificar-seguranca-producao.mjs`
    sonda TLS (protocolo/validade de certificado), redirecionamento
    HTTP→HTTPS, HSTS, CSP, headers de segurança, exposição de
    implementação, flags de cookie e CORS — tudo passivo e não-destrutivo,
    exatamente o escopo autorizado nesta fase para produção (fuzzing,
    SQLi/XSS ativos, brute force e DAST autenticado ficam para fase
    futura, de preferência primeiro contra staging). Cron próprio, gated
    por variável independente da do monitor de saúde.
    **Verificação feita nesta fase**: confirmado no Dockerfile oficial do
    Semgrep que a imagem publicada `semgrep/semgrep` instala `git`,
    `git-lfs` e `openssh` no estágio final — a dependência que o passo
    bloqueante exige está presente, não é suposição.
    **Verificação concluída (PR #235, 2026-09-12)**: a primeira execução
    real do workflow expôs que `--baseline-ref` não é opção válida de
    `semgrep scan` (só existe em `semgrep ci`) — o job falhou com
    `unknown option '--baseline-ref'`. Corrigido para `--baseline-commit`,
    a opção correta confirmada no código-fonte oficial do Semgrep
    (`cli/src/semgrep/commands/scan.py`, tag `v1.176.0`, a mesma versão da
    imagem `semgrep/semgrep` usada no workflow). Depois da correção, o
    commit base ficou acessível dentro do container com `fetch-depth: 0` e
    o job executou e passou em CI real num PR sem achado ERROR novo. Ainda
    falta um teste negativo dedicado para provar que um achado ERROR novo
    reprova o job; essa propriedade não foi exercitada por este PR.
  - Cifrar o conteúdo clínico livre hoje persistido em claro, incluindo o JSON
    de check-ins rápidos, títulos de evoluções/tarefas e motivos livres de
    cancelamento; manter em claro somente campos controlados indispensáveis a
    filtros e índices, com migration e rollback aprovados separadamente.
    Incremento 1 entregue em 2026-09-11: desenho completo do
    migration/rollback para os cinco campos (incluindo a solução para a
    query `UNION ALL` compartilhada da timeline, que seleciona
    `evolucoes_clinicas.titulo`/`acompanhamento_tarefas.titulo` direto),
    em três fases (aditiva -> troca de escrita/leitura -> backfill e
    remoção da coluna antiga). Ver
    `docs/governance/DESENHO_CRIPTOGRAFIA_TITULOS_PHI_FASE261.md`. **Nenhum
    DDL foi aplicado**; a execução real aguarda decisão do dono do produto.
    Incremento 2 entregue em 2026-09-11, a partir da autorização do dono do
    produto para executar (condicionada ao preflight: backup confirmado,
    teste de restauração real, validação em staging, processo idempotente,
    execução em lote/canário, telemetria, verificação de integridade
    antes/depois, tratamento seguro de chave, rollback documentado):
    Fase A (migration aditiva `1720000001042`, as cinco colunas
    `*_criptografado`) e Fase B (troca completa de escrita/leitura) para os
    cinco alvos do desenho — `documentos_emitidos.motivo_cancelamento`,
    `agenda_consultas` (motivo de cancelamento, incluindo a correção do
    `payload.historico` que gravava o motivo em claro dentro do jsonb),
    `logs_diario_rapido.valor` (incluindo a correção de um retorno de
    entidade ORM crua no `ControladorMobile`), `evolucoes_clinicas.titulo`
    e `acompanhamento_tarefas.titulo` — estão implementadas e testadas,
    incluindo a correção da query `UNION ALL` da timeline (agora seleciona
    `titulo_criptografado` e decifra no pós-processamento, com fallback
    para o título legado e mensagem segura em caso de falha de
    descriptografia). 1708 testes do backend passam, incluindo cobertura
    negativa de decifra ilegível e de fallback histórico para cada um dos
    cinco alvos.
    **Execução real (Fase C: backfill e remoção da coluna antiga, e a
    aplicação de qualquer DDL em banco real) permanece impossível a partir
    desta sessão**: o ambiente não tem `DATABASE_URL`/credencial de banco
    nem Docker funcional, então nenhum item do preflight exigido (backup,
    restore real, validação em staging, execução em lote) pode ser
    cumprido aqui. O código está pronto para uma sessão com credenciais
    reais de Neon/Render executar o preflight completo antes de aplicar
    qualquer coisa em produção — isto não é evitação de escopo, é a mesma
    regra de nunca declarar validação sem evidência obtida no mesmo ciclo.

  - Rollout reconciliado em 2026-09-15: as migrations `1039` a `1045` foram
    aplicadas fora de banda em staging e produção com a role proprietária e
    os dois deploys ficaram `Live`. A verificação pública da mesma rodada
    confirmou backend `/health/pronto` `200`, web `/login` `200`, banco e
    migrations `ok` (58 registradas). O health detalhado permanece
    `degradado` somente em `antimalware`, porque o daemon ClamAV ainda não foi
    provisionado. A conta Oracle foi limitada a recursos gratuitos e a shape
    A1 gratuita estava sem capacidade; o item permanece aberto aguardando
    capacidade gratuita, sem contratação paga.
  - Inventário GitHub recapturado em 2026-09-15: zero alertas Dependabot, zero
    Secret Scanning e 217 alertas Code Scanning, todos Trivy de imagens
    (`3 critical`, `57 high`, `72 medium`, `84 low`, `1 sem severidade`). O
    backlog continua concentrado nas bases oficiais Python/Node já governadas;
    não haverá dismiss nem upgrade mutável só para reduzir a contagem. Novos
    artefatos oficiais ou patches acionam a revisão.

- [~] Fase 262 - Aceite de usabilidade e prontidão para piloto. [BLOQUEADOR FINAL]
  - Executar jornadas reais com dados sintéticos para SuperAdmin, cliente,
    profissional e paciente em navegadores desktop e web móvel suportados.
  - Consolidar defeitos P0/P1, observabilidade, backup/restore, suporte, rollback,
    jurídico e operação. O piloto só recebe GO quando todos os gates bloqueadores
    anteriores estiverem concluídos e as exceções residuais forem aceitas.
  - Incremento 1 iniciado em 2026-09-15: `pnpm test:fase262` consolida 16
    cenários Playwright em desktop e web móvel — 12 jornadas críticas de
    cliente/profissional/paciente e 4 cenários SuperAdmin de LGPD/rollout.
    As jornadas críticas agora reprovam também por `pageerror` e
    `console.error`, fechando um falso verde encontrado no primeiro baseline.
    O mock amplo de pacientes interceptava subrotas, devolvia contrato errado,
    duplicava itens e gerava uma exceção escondida no prontuário; o mock foi
    restringido à coleção e o convite sintético passou a respeitar o contrato.
    Resultado após a correção: 12/12 jornadas críticas e 4/4 cenários
    SuperAdmin aprovados nos dois viewports. Detalhes em
    `docs/history/phases/fase-262-aceite-usabilidade-prontidao-piloto.md`.
  - Incremento 2 concluido tecnicamente em 2026-09-16: o staging mutavel foi
    executado com branch Neon descartavel, dados sinteticos e DAST/fuzz. A
    primeira execucao (`35102212700`) encontrou o runner de onboarding sem os
    aceites legais obrigatorios de staff; o PR `#246` corrigiu o contrato e
    adicionou regressao. No merge `64da9be`, o CI pos-merge `35105349112` e a
    repeticao remota `35108404379` passaram com migrations, isolamento de dois
    tenants/RLS, jornadas, ZAP, onboarding e teardown Neon. Nenhum P0/P1 ficou
    aberto no candidato exercitado. A fase e o GO permanecem bloqueados pelos
    gates externos ainda nao aceitos: ClamAV/`#234`, juridico,
    dominio/identidade e selecao do piloto.
  - Incremento 3 concluido tecnicamente em 2026-09-16: readiness, banco,
    migrations e login publicos foram revalidados; o health detalhado ficou
    degradado somente pelo antimalware e o monitor `35116115427` reprovou de
    forma fail-closed/deduplicada na `#234`. O backup diario `35074836592`
    passou e o restore dedicado mais recente devido (`34747454997`,
    2026-09-13) tambem. Testes de backup/restore, monitor, producao somente
    leitura, suporte, lancamento e rollout passaram. Decisao atual: **NO-GO
    temporario para o piloto**; a fase permanece aberta aguardando ClamAV,
    juridico, dominio/identidade e selecao do cliente, sem bloquear trabalho de
    produto independente.

- [x] Fase 263 - Relatorios financeiros e de performance por cliente.
  [CONCLUIDA EM 2026-09-16]
  - Incremento 1 implementado em 2026-09-16 sem migration: o resumo financeiro
    seguro existente passou a derivar concluidas, faltas, canceladas, taxas de
    comparecimento/falta/cancelamento e ticket medio recebido em consultas.
  - O endpoint preserva RLS, permissao `agenda.financeiro.ler` e escopo por
    profissional/paciente. Pacotes continuam separados e nao contaminam o
    ticket medio de consultas.
  - A tela de recebimentos apresenta o novo cartao de desempenho para gestor,
    profissional e paciente filtrado, com as bases de calculo explicitadas.
  - Incremento 2 implementado em 2026-09-16: o endpoint devolve a janela
    imediatamente anterior de mesma duracao, sob os mesmos filtros seguros, e
    a tela compara receita recebida, concluidas, comparecimento e ticket medio
    por diferenca absoluta ou pontos percentuais. O limite final do dia passou
    a incluir `23:59:59.999` e a renderizacao tolera a ordem do rollout.
  - Incremento 3 implementado em 2026-09-16: a quebra por profissional
    (`porProfissional`, ja existente) ganhou `performance` com as mesmas
    formulas do consolidado (comparecimento, falta, cancelamento, ticket
    medio), calculadas isoladamente por profissional. A tabela "Por
    profissional" na tela de recebimentos (contexto gestor) ganhou as colunas
    de comparecimento e ticket medio. Sem migration; RLS, permissao
    `agenda.financeiro.ler` e escopo por profissional/paciente reaproveitados.
    TDD com dois profissionais de desfecho diferente confirma isolamento da
    formula por profissional. Cobertura Playwright dedicada a essa tabela
    continua pendente (nenhum cenario existente navega ate ela).
  - Incremento 4 implementado em 2026-09-16: exportacao auditada em
    `GET /agenda/financeiro/recebimentos/exportar.csv`, mesmo padrao de
    `agenda/consultas/exportar.csv` (Fase 211) — mesma permissao
    `agenda.financeiro.ler`, `montarCsv`/`campoCsv` compartilhados (protegem
    contra injecao de formula) e auditoria de toda leitura, registrando so o
    volume exportado (`contarLinhasCsv`), nunca o conteudo das linhas.
    Reaproveita `resumoRecebimentos` por inteiro (mesmo filtro, escopo e
    RLS); o CSV tem uma linha por profissional com todos os indicadores de
    performance mais uma linha "Consolidado". Sem migration. Nenhum
    candidato pendente na fase no momento. Integrada pelos PRs GitHub `#249`,
    `#250`, `#251` e `#252`.

- [x] Fase 264 - Ativacao: dado que ja existe vira acao visivel. [CONCLUIDA EM
  2026-09-17] [IMPORTANTE - NAO BLOQUEADOR]
  - Origem: auditoria de produto de 2026-09-17
    (`docs/product/OCTACLIN_PRODUCT_FEATURE_AUDIT.md`). A auditoria concluiu que
    o gargalo do produto nao e falta de funcionalidade, e sim ativacao: ha dado
    que o sistema ja calcula ou ja grava e que nunca chega ao usuario.
  - Escopo: sete incrementos, **nenhum com migration**, nenhum alterando
    contrato de autorizacao e nenhum criando dado sensivel novo:
    1. Dashboard clinico exibe `concluidas`/`reagendadas`/`canceladas`/`faltas`,
       ja presentes no DTO e sem nenhuma ocorrencia no painel.
    2. Linha do tempo do resumo unificada com a do historico (hoje 7 fontes
       contra 14, na mesma tela).
    3. Marcar material educativo como visualizado (`visualizado_em` existe
       desde a migration 600, e exibido e nunca gravado).
    4. Alerta de conduta terapeutica vencida (`validade_fim` gravado e sem
       nenhuma query que o consuma).
    5. Comparacao antropometrica entre quaisquer duas avaliacoes
       (`compararAvaliacoes` ja existe e so e usada para as duas ultimas).
    6. Fila de consultas nao confirmadas (a confirmacao por WhatsApp ja e
       gravada em jsonb e exibida por consulta, mas nao e consultavel).
    7. Canal push: parar de registrar entrega falsa (o adaptador devolve
       sucesso sem enviar e e o default do roteador).
  - Fora de escopo, por dependerem de migration ou de decisao ainda aberta:
    score de risco calculado, executor de acoes das automacoes, expediente do
    profissional, catalogo de marcadores de exame e painel de operacao da
    clinica. Esses itens estao desenhados nas ondas 2 a 5 do mesmo documento.
  - **Plano operacional completo, pronto para codificacao, na secao 17 de
    `docs/product/OCTACLIN_PRODUCT_FEATURE_AUDIT.md`**: por incremento, o gap
    com evidencia em arquivo/linha, os arquivos a tocar, o contrato que muda, o
    teste que deve falhar primeiro, as validacoes obrigatorias e o criterio de
    aceite, mais a ordem de execucao e as tres decisoes de produto pendentes.
  - Definition of Done: os sete incrementos em `main`, cada um com teste
    negativo proprio, nenhuma migration criada, documentacao reconciliada e os
    gates de governanca passando.
  - Incremento 1 implementado em 2026-09-17: dashboard clinico ganhou o cartao
    "Desfechos do periodo" (concluidas/faltas/canceladas/reagendadas), so
    frontend, reaproveitando o `Metrica` ja existente e o DTO que ja calculava
    os quatro campos. TDD: o teste Playwright de
    `console-regression.spec.mjs` (`painel clinico profissional`) passou a
    exigir valores distintos e nao-zero para os quatro indicadores e o cartao
    visivel com eles — falhou antes da mudanca (`toBeVisible` sem o cartao) e
    passou depois, em desktop e mobile. Sem migration, sem mudanca de
    contrato de autorizacao.
  - Incremento 4 (alerta de conduta terapeutica vencida) implementado em
    2026-09-17, fora de ordem em relacao ao 264.2 por ser mais isolado e de
    menor risco. `ServicoDashboardClinico` passou a buscar
    `condutas_terapeuticas`/`condutas_terapeuticas_versoes` do escopo do
    profissional (pacientes ativos, conduta nao arquivada) e gerar o alerta
    `conduta_vencida` quando a versao publicada e nao descartada tem
    `validade_fim` anterior a hoje no timezone clinico (zero dias de
    tolerancia, conforme a decisao registrada na secao 17 da auditoria).
    Reaproveita `TIPOS_ALERTA_OCULTAVEIS` (o alerta pode ser ocultado por 24h
    como os demais) e a fila "Fila de prioridade" que ja existia no painel;
    nenhum campo novo em `IndicadoresDashboardClinicoDto`. TDD: tres testes
    novos em `servico-dashboard-clinico.spec.ts` — conduta vencida gera o
    alerta; conduta arquivada ou ainda valida nao gera; conduta de outro
    profissional nao aparece para quem tem escopo restrito — falharam antes
    da implementacao (o primeiro por ausencia do alerta) e passam depois (16
    testes no arquivo). Frontend: rotulo "Conduta terapeutica vencida"
    acrescentado ao mapa de alertas do painel, com o mesmo teste Playwright
    do incremento 1 estendido para cobrir o novo alerta. Sem migration
    (reaproveita as tabelas ja existentes de condutas terapeuticas), sem
    mudanca de contrato de autorizacao ou de RLS. Validado com
    `pnpm --dir octaclin-backend typecheck`,
    `pnpm --dir octaclin-backend test -- servico-dashboard-clinico`,
    `pnpm --dir octaclin-web typecheck`, Playwright (desktop e mobile) e
    `node --test scripts/validar-guardas-controladores.spec.mjs`.
  - Incremento 5 (comparacao antropometrica entre quaisquer duas avaliacoes)
    implementado em 2026-09-17. `compararAvaliacoes` (dominio) ja existia e
    so era chamada para as duas ultimas avaliacoes
    (`servico-pacientes.ts:1265-1273` na auditoria); `listarAvaliacoesAntropometricas`
    passou a aceitar `avaliacaoAnteriorId`/`avaliacaoAtualId` opcionais
    (`ListarAvaliacoesAntropometricasDto`, novo em `dtos.ts`) e devolver
    `deltaSelecionado` quando ambos sao informados, resolvendo os dois
    identificadores dentro da mesma lista ja carregada e escopada por
    tenant/paciente (sem query extra). Sem parametros o comportamento e
    identico ao anterior (`deltaUltimas` inalterado, `deltaSelecionado`
    ausente) — compatibilidade obrigatoria da secao 17 preservada. BFF
    (`app/api/pacientes/[id]/avaliacoes-antropometricas/route.ts`) passa os
    dois parametros por allowlist, no mesmo padrao ja usado em
    `exportar.csv`. Frontend: novo cartao "Comparar avaliações" na aba de
    Antropometria com dois seletores de data e botao "Comparar". TDD:
    tres testes novos em `servico-pacientes.spec.ts` — comparacao entre a
    1a e a atual devolve o delta correto; sem parametros o resultado e
    identico ao de hoje (`deltaSelecionado` ausente); avaliacao que nao
    pertence ao paciente do contexto e rejeitada com `NotFoundException` —
    e um cenario Playwright novo em `console-regression.spec.mjs`
    ("permite comparar duas avaliacoes antropometricas alem das duas
    ultimas"), que falhou (timeout ao procurar o seletor) com a
    implementacao de frontend revertida e passou com ela restaurada, em
    desktop e mobile, sem regredir os outros 26 cenarios do grupo
    "prontuario do paciente". Sem migration, sem mudanca de contrato de
    autorizacao. Validado com `pnpm --dir octaclin-backend typecheck`,
    `servico-pacientes.spec.ts` (52/52), `pnpm --dir octaclin-web
    typecheck`, `pnpm --dir octaclin-web test:authz`, Playwright (grupo
    completo "prontuario do paciente", desktop e mobile),
    `node --test scripts/validar-guardas-controladores.spec.mjs`,
    `git diff --check` e `pnpm security:secrets`.
  - Incremento 3 (marcar material educativo como visualizado) implementado em
    2026-09-17. `envio_material_paciente.visualizado_em` existe desde a
    migration `1720000000600-CriarMateriaisEducativos.ts` e nenhum codigo o
    gravava. Nova rota `PATCH /portal/paciente/materiais/:envioId/visualizacao`
    (quem visualiza e o proprio paciente): `ServicoPortalPaciente.marcarMaterialVisualizado`
    resolve o envio escopado por `tenantId` e `pacienteId` do paciente
    autenticado, e e idempotente -- so grava `visualizadoEm` e promove
    `status` de `enviado` para `visualizado` na primeira chamada; chamadas
    seguintes nao alteram a data. Envio de outro paciente devolve 404
    (`NotFoundException`), nao 403, seguindo o padrao ja usado em
    `registrarEscolhaSubstituicao` no mesmo servico. BFF
    (`app/api/portal/paciente/materiais/[envioId]/visualizacao/route.ts`) e
    cliente (`marcarMaterialVisualizadoPaciente` em `lib/portal-api.ts`) no
    mesmo padrao ja usado por `concluirTarefaPaciente`. Frontend: o cartao de
    cada material no portal ganhou o botao "Marcar como lido", substituido
    por "Lido em <data>" apos a confirmacao. TDD: tres testes de servico
    (marca e persiste; segunda chamada nao altera a data; envio de outro
    paciente e rejeitado) e dois de controlador (chama o servico com o id
    certo e registra a acao; a trilha guarda so `materialId`, nunca o titulo
    do material) -- todos falharam antes da implementacao
    (`Property 'marcarMaterialVisualizado' does not exist`) e passam depois.
    Cenario Playwright novo em `portal-paciente.spec.mjs`, verificado RED com
    a implementacao de frontend/BFF temporariamente revertida (timeout no
    botao) e GREEN restaurada, em desktop e mobile, sem regredir os outros 8
    cenarios do arquivo nem os 140 cenarios combinados de
    `acessibilidade.spec.mjs` e `jornadas-criticas.spec.mjs` que tambem
    renderizam a lista de materiais. Sem migration, sem mudanca de contrato
    de autorizacao. Validado com `pnpm --dir octaclin-backend typecheck`,
    `servico-portal-paciente.spec.ts` (37/37),
    `controlador-portal-paciente.spec.ts` (7/7),
    `pnpm --dir octaclin-web typecheck`, `pnpm --dir octaclin-web test:authz`,
    Playwright (portal-paciente, acessibilidade e jornadas-criticas, desktop
    e mobile), `node --test scripts/validar-guardas-controladores.spec.mjs`,
    `git diff --check` e `pnpm security:secrets`.
  - Incremento 6 (fila de consultas nao confirmadas) implementado em
    2026-09-17, somente frontend. `ConsultaAgendaRespostaDto.notificacoes`
    (com `confirmacaoPaciente`) ja era devolvido por inteiro em
    `GET /agenda/consultas` (`servico-agenda.ts:mapearResposta`) e ja
    aparecia por consulta no painel (`painel-agenda.tsx`); o gap real nao era
    de dado nem de backend, era a ausencia de um filtro sobre o que ja
    chegava ao cliente. `painel-agenda.tsx` ganhou o botao "Não confirmadas
    (N)" que filtra a lista de consultas para as que sao futuras, tem status
    ativo (`agendada`/`reagendada`), estao dentro de 48h a partir de agora
    (alinhado ao lembrete de 24h ja existente, decisao registrada na secao
    17 da auditoria) e nao tem `notificacoes.confirmacaoPaciente`. TDD: um
    cenario Playwright novo cobrindo os cinco casos (nao confirmada entra;
    confirmada nao entra; fora da janela de 48h nao entra; consulta passada
    nao entra; consulta cancelada nao entra) -- falhou antes da
    implementacao (botao inexistente) e passa depois, em desktop e mobile,
    sem regredir os outros 9 cenarios de "agenda de producao" nem os
    cenarios de agenda em `jornadas-criticas.spec.mjs`,
    `agendamento-publico.spec.mjs`, `race-condition-agenda.spec.mjs` e o
    gate de acessibilidade (`rodarChecagensDeAcessibilidade` sem violacao
    nova). Sem migration, sem mudanca de contrato de autorizacao, nenhum
    arquivo de backend tocado. Validado com `pnpm --dir octaclin-web
    typecheck`, Playwright (desktop e mobile), `git diff --check` e
    `pnpm security:secrets`.
  - Incremento 7 (canal push: parar de reportar entrega falsa) implementado
    em 2026-09-17, decisao A da auditoria (remover, nao implementar push de
    verdade). `AdaptadorPushPlaceholder.enviar` devolvia `idExterno` sem
    enviar nada e era o ramo default de `ProcessadorNotificacoes.obterAdaptador`
    para qualquer `tipo` de canal que nao fosse `whatsapp` nem `email` --
    ou seja, tanto um canal `push` legitimo quanto um `tipo` corrompido
    caiam no mesmo lugar e a mensagem virava `enviado` sem sair do banco.
    `obterAdaptador` passa a lancar um erro explicito para qualquer tipo
    fora de `whatsapp`/`email`; o `catch` que ja existia em
    `processarMensagem` (usado para falha de SMTP/WhatsApp) cobre o caso sem
    nenhuma mudanca de fluxo, registrando `status: 'falhou'` e o motivo.
    Frontend: removida a opcao "Push" dos dois seletores de criacao (novo
    canal e novo template) em `painel-comunicacoes.tsx`, para que nenhuma
    clinica nova consiga cadastrar um canal que nunca envia; canais push ja
    cadastrados continuam visiveis onde ja apareciam, so passam a falhar de
    verdade ao tentar enviar. **Nao verificado neste ciclo**: se algum
    tenant de producao ja tem canal `push` ativo e configurado como padrao
    de algum fluxo -- essa mudanca faz mensagens que hoje aparentam sucesso
    passarem a aparecer como falha (o objetivo do incremento), e isso deve
    ser comunicado antes do rollout se a checagem em produção confirmar uso
    real. TDD: dois testes novos em `processador-notificacoes.spec.ts`
    (canal `push` e canal com tipo desconhecido) confirmando falha explicita
    e que o adaptador placeholder nunca e chamado -- falharam antes da
    mudanca (`status` vinha `'enviado'`) e os 5 testes do arquivo passam
    depois. Cenario Playwright estendido em
    `fase-196-comunicacoes-equipe.spec.mjs` confirmando a ausencia da opcao
    "Push" nos dois seletores, falhando antes da remocao e passando depois,
    em desktop e mobile, sem regredir os 11 cenarios do gate de
    acessibilidade de comunicacoes. Sem migration, sem mudanca de contrato
    de autorizacao. Validado com `pnpm --dir octaclin-backend typecheck`,
    `processador-notificacoes.spec.ts` (5/5), `pnpm --dir octaclin-web
    typecheck`, Playwright (fase-196 e acessibilidade de comunicacoes,
    desktop e mobile), `node --experimental-strip-types
    --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test
    scripts/validar-redacao-auditoria.spec.mjs` (24/24),
    `node --test scripts/validar-guardas-controladores.spec.mjs` (11/11),
    `git diff --check` e `pnpm security:secrets`.
  - Incremento 264.2 (unificar a timeline do resumo com a do historico)
    implementado em 2026-09-17, apos decisao de produto aprovada (ver
    registro logo abaixo do historico da investigacao). Os sete incrementos
    da Onda 1 (264.1-264.7) estao entregues.
  - **264.2 investigado em 2026-09-17 e propositalmente nao implementado no
    primeiro ciclo**: essa decisao original foi respeitada — nenhum codigo
    de producao foi tocado ate a decisao de produto abaixo ser aprovada.
    a investigacao encontrou um fato novo que muda a complexidade real do
    incremento em relacao ao que a auditoria original supunha, e o item foi
    parado antes de qualquer mudanca de codigo (nenhum arquivo de producao
    foi tocado nesta investigacao). Registro para quem continuar:
    - O resumo (`obterProntuario`, 7 fontes montadas em JS) e a timeline
      paginada (`listarLinhaDoTempoPaginada`, 14 fontes via SQL bruto com
      `UNION ALL`) partilham o mesmo DTO (`EventoProntuarioPacienteDto`,
      com `descricao?: string`), e ambas ja aplicam a mesma checagem de
      escopo (`garantirPacienteExiste`, que restringe por
      `profissionalResponsavelId` quando o usuario e `Professional`) e as
      mesmas tres flags de permissao por tipo de evento
      (`planos_alimentares.ler`, `agenda.financeiro.ler`,
      `comunicacoes.mensagens.ler`) — nesse ponto a premissa da auditoria
      se confirma e a troca de fonte e segura do ponto de vista de escopo
      por tenant/profissional.
    - O problema real e outro: o SQL bruto da timeline paginada **nunca
      preenche `descricao`** para nenhum dos 14 tipos (sempre `undefined`),
      enquanto o resumo preenche `descricao` para tres tipos via mapeadores
      em JS — `mensagem` (`extrairTextoMensagem`, le `payload.texto` em
      claro), `resposta_formulario` (`Score final <scoreFinal>`) e
      `checkin_rapido` (`Humor: ... - Adesao ao plano: ...% - Sintomas:
      ...`, que **decifra** `LogDiarioRapidoOrm.valorCriptografado` via
      `CriptografiaDadosSensiveis.descriptografar`). `evolucao_clinica` e
      `tarefa_acompanhamento` **deliberadamente nao tem `descricao`** nos
      dois lados (comentario no codigo: "o resumo do prontuario e uma
      referencia, nao o conteudo clinico") — ou seja, a ausencia de
      `descricao` la e uma decisao de privacidade ja tomada, nao uma
      lacuna.
    - Essa `descricao` de `mensagem` e efetivamente exibida hoje: a aba
      "Mensagens" do prontuario (`prontuario-paciente.tsx:1664`) filtra
      `linhaDoTempo` por `tipo === 'mensagem'` e passa para o mesmo
      componente `LinhaDoTempoProntuario` usado na aba Historico, que
      renderiza `evento.descricao` quando presente. Trocar a fonte do
      resumo pela SQL bruta sem mais nada faria a pre-visualizacao da
      mensagem desaparecer da aba Mensagens — uma regressao visivel, nao
      so uma diferenca de contagem de tipos.
    - Trazer paridade de verdade exige mais que "chamar a mesma funcao dos
      dois lugares": `mensagem` e `resposta_formulario` sao computaveis
      dentro do proprio SQL (dado em claro, so precisa entrar no
      `jsonb_build_object` de metadados e ganhar uma coluna `descricao` na
      CTE `timeline`, hoje inexistente); `checkin_rapido` **não pode** ser
      calculado em SQL porque a chave de cifragem vive na aplicacao, entao
      exige uma etapa de pos-processamento em JS que busque
      `LogDiarioRapidoOrm` pelos ids retornados pela SQL e decifre cada um
      — um shape de solucao hibrido (SQL + decifragem em JS) que a secao 17
      da auditoria nao antecipou nem dimensionou.
    - Efeito colateral a decidir antes de implementar: se a `descricao` for
      adicionada na fonte compartilhada, a aba **Historico** (que hoje
      nunca mostra `descricao` para nenhum tipo) passa a exibir conteudo
      decifrado que nao exibia antes — um ganho de produto real, mas uma
      mudanca de comportamento visivel fora do escopo literal "unificar
      resumo com historico" e que merece decisao explicita, nao arrastar
      dentro da correcao.
    - Tambem teria custo de teste nao trivial: os cinco blocos de teste de
      `obterProntuario` em `servico-pacientes.spec.ts` montam o
      `gerenciador` mockado só com `getRepository(...).find(...)`; nenhum
      mocka `gerenciador.query(...)`. Fazer o resumo passar a chamar a SQL
      bruta exige adaptar os cinco para tambem simular `query(...)` com
      linhas equivalentes as que os `.find()` atuais descrevem, sem perder
      nenhuma asserção de negocio ja coberta (proxima consulta, tarefa
      vencida, falha de comunicacao etc., que continuam dependendo das
      entidades tipadas originais, nao da timeline generica).
    - Proximo passo recomendado, nao executado aqui: (1) decidir com o
      dono do produto se a Historico deve ganhar `descricao` decifrada
      para os tres tipos ou se o resumo deve abrir mao dela para os tres
      (perda de produto, mas escopo minimo); (2) so entao extrair a
      construcao do SQL para um metodo privado compartilhado, ajustar
      `listarLinhaDoTempoPaginada` para usa-lo sem mudanca de
      comportamento, migrar o resumo para o mesmo metodo, escrever o teste
      negativo de permissao exigido pela secao 17 e os testes de paridade
      de tipo, e so depois adaptar os cinco testes existentes de
      `obterProntuario`.
  - **264.2 implementado em 2026-09-17, apos decisao de produto aprovada.**
    Decisao: unificar a fonte dos eventos do prontuario, mantendo projecoes
    diferentes por superficie. Arquitetura final: **A timeline possui uma
    fonte canonica de eventos, mas as superficies aplicam projecoes
    distintas. Historico permanece como indice longitudinal enxuto; Resumo
    e Mensagens podem enriquecer eventos quando necessario. Conteudo
    sensivel nao e automaticamente promovido para a timeline historica.**
    - Implementacao: a consulta SQL bruta que ja existia em
      `listarLinhaDoTempoPaginada` (14 fontes, `UNION ALL`, sem alteracao de
      uma linha sequer de SQL) foi extraida para o metodo privado
      `selecionarEventosProntuarioCanonicos(gerenciador, tenantId,
      pacienteId, usuario, opcoes)` em `servico-pacientes.ts`.
      `listarLinhaDoTempoPaginada` passou a chamar esse metodo e so faz o
      slice/cursor de paginacao — comportamento, SQL, parametros e ordem
      identicos a antes. `obterProntuario` passou a chamar o mesmo metodo
      (com `limite: 80`, sem cursor/filtro) e em seguida
      `projetarEventosParaResumo(eventos, contexto)`, que enriquece, so na
      application layer e usando entidades que `obterProntuario` ja buscava
      (nenhuma consulta nova ao banco), os tipos que o resumo ja mostrava
      com detalhe: `consulta` (descricao = local), `formulario` e
      `resposta_formulario` (titulo com o nome do questionario, descricao
      com prazo/score), `checkin_rapido` (titulo e descricao decifrados via
      `CriptografiaDadosSensiveis.descriptografar`, chamada so na aplicacao,
      nunca em SQL) e `mensagem` (descricao com o texto em claro do
      payload). `evolucao_clinica` e `tarefa_acompanhamento` continuam sem
      `descricao` nas duas superficies, por decisao de privacidade ja
      tomada antes desta fase. Os sete mapeadores antigos duplicados
      (`mapearEventoConsulta` e os outros seis) foram removidos; nao existe
      mais uma segunda enumeracao manual de tipos.
    - Seguranca e escopo: `garantirPacienteExiste` continua sendo chamado
      antes de qualquer consulta nova, nos dois metodos; as tres flags de
      permissao (`planos_alimentares.ler`, `agenda.financeiro.ler`,
      `comunicacoes.mensagens.ler`) sao passadas da mesma forma para os
      dois metodos, porque ambos chamam a mesma funcao com o mesmo
      `usuario`; os mapas de enriquecimento do resumo sao construidos
      exclusivamente a partir de arrays ja filtrados por `tenantId` e
      `pacienteId`. Revisado com o agente `tenant-security-reviewer`.
    - Performance: zero consultas novas ao banco alem da unica consulta
      canonica que ja existia — o resumo hoje faz oito buscas por entidade
      mais essa unica consulta de timeline (11 operacoes de ORM,
      comprovado pelo benchmark sintetico
      `infraestrutura/performance/benchmark-prontuario.spec.ts`, que
      mede 11 operacoes tanto com 1 quanto com 30 itens por fonte); o
      enriquecimento do resumo e feito em memoria com `Map` construidos a
      partir de arrays ja carregados, sem N+1.
    - TDD: 11 testes novos em `servico-pacientes.spec.ts` (bloco "timeline
      canonica do prontuario"), RED confirmado antes da implementacao (4 de
      9 falhando pela ausencia da fonte unica) e GREEN depois; os 2 testes
      adicionais (paciente de outro tenant, para Resumo e Historico)
      vieram da revisao do agente `tenant-security-reviewer`, cobrindo
      explicitamente o mesmo mecanismo (`garantirPacienteExiste`) por
      mismatch de `tenantId`, nao so por mismatch de profissional. Os 5
      testes pre-existentes de `obterProntuario` foram adaptados para
      simular `gerenciador.query(...)` (antes so simulavam `.find()`), sem
      perder nenhuma asserção de negocio ja coberta.
    - Validacoes: `pnpm --dir octaclin-backend typecheck` (limpo);
      `servico-pacientes.spec.ts` (63/63);
      `benchmark-prontuario.spec.ts` (2/2); suíte completa do backend
      (186 suites, 1746 testes, 31 skips pre-existentes nao relacionados);
      `pnpm --dir octaclin-web typecheck` (limpo); `pnpm --dir octaclin-web
      test:authz` (inclui `test-prontuario-timeline-bff.mjs`, 2/2); `git
      diff --check`; `pnpm security:secrets` (nenhum secret real
      identificado). Playwright de UI (Resumo/Historico/Mensagens) **nao
      executado neste ciclo**: o ambiente de execucao nao tem daemon Docker
      nem banco de dados disponiveis para subir a aplicacao completa —
      `SKIPPED` por limitacao de ambiente, nao por decisao de escopo. Fica
      como proximo passo antes de considerar a superficie de UI totalmente
      validada.
    - Sem migration, sem mudanca de contrato de autorizacao, sem novo
      conteudo clinico exposto no Historico.
  - Encerramento: os sete incrementos foram integrados pelo PR GitHub `#253`,
    merge `1f69cc9`. A revisao pos-merge encontrou dois defeitos de integridade
    do fluxo e os corrige neste follow-up: `conduta_vencida` volta a cumprir o
    contrato de ocultacao por 24h, com revalidacao de tenant, profissional,
    paciente, conduta ativa e versao publicada vencida; e a comparacao
    antropometrica limpa o resultado anterior ao trocar qualquer avaliacao,
    evitando associar um delta antigo a uma selecao nova. TDD dedicado cobre o
    caminho positivo/negativo do backend e a regressao visual em desktop e
    mobile. Nenhuma migration ou mudanca de contrato de autorizacao.
  - Excecao de processo registrada: apesar da regra da secao 17 da auditoria
    prever um incremento por branch/PR, os sete incrementos foram integrados em
    uma unica branch e no PR `#253`. A excecao nao deve virar precedente para
    as ondas seguintes.
  - Recomendacao de encerramento cumprida em 2026-09-17: a trilha separada de
    hardening foi retomada pelo pacote interno do PR 55, integrado no PR GitHub
    `#255`. A contratacao externa foi adiada pelo proprietario sem converter o
    gate em `PASS`, e a Fase 265 recebeu autorizacao apenas para definir o
    contrato de produto antes de qualquer codigo ou migration.
  - Modelo recomendado para o PR 55: modelo de maior capacidade com raciocinio
    `max`, por ser trabalho R5 de menor privilegio e configuracao externa.
    Skills/capacidades: security review, threat modeling, code verification e
    validacao de configuracao; GitHub/`gh` apenas para evidencia e fluxo de PR.

- [x] Fase 265 - Fundacao da inteligencia: prioridade de acompanhamento
  calculada com override auditado. [CONCLUIDA: 265.1-265.6 e correcoes de
  robustez integradas no `main`; migrations `1046`/`1047` aplicadas e
  verificadas em staging e producao; smoke autenticado de criar/remover
  override aprovado apos o PR `#267`. Evidencia final na secao 16 do plano]
  - Origem: PB-01 e Onda 2 de
    `docs/product/OCTACLIN_PRODUCT_FEATURE_AUDIT.md`.
  - Dependencia de produto: definir pesos e sinais explicaveis antes de escrever
    codigo. O score deve ser deterministico, reproduzivel e revisavel; IA nao
    calcula nem decide risco clinico.
  - Risco minimo R4: envolve dado clinico, migration e job. Exige branch/PR por
    incremento, teste positivo e negativo de tenant/profissional, plano de
    rollback e aplicacao de migration somente fora de banda com role owner.
  - Ordem da Onda 2 permanece `PB-01 -> PB-02 -> PB-03 -> PB-05`; nao ligar
    `paciente.risco_alto` nem criar novos gatilhos antes de concluir o score e o
    executor nas etapas correspondentes.
  - Primeiro incremento iniciado em 2026-09-17: proposta de contrato em
    `docs/history/phases/PLANO_FASE_265.md`, separando prioridade operacional de
    risco clinico e definindo formula explicavel, override humano, sequencia de
    implementacao e gates R4. O proprietario aceitou a semantica, pesos, janelas
    e faixas depois do merge do PR `#256` e autorizou a continuidade.
  - Incremento 265.1 implementado e integrado em 2026-09-17 (PR GitHub `#257`,
    merge `38f5a30`): calculador de dominio puro, deterministico e versionado
    (`1.0.0`), com fatores fechados, janelas UTC, deduplicacao, cap em 100,
    faixas existentes e validacao fail-closed. TDD: 7/7 testes focados;
    typecheck, build e suite completa do backend aprovados (186 suites, 1.749
    testes, 37 skips preexistentes). Sem banco, migration, RLS, job, UI,
    automacao ou mudanca de producao.
  - Incremento 265.2 implementado e integrado em 2026-09-18 (PR GitHub
    `#258`, merge `bf1976a`): migration aditiva
    `1720000001046-AdicionarPrioridadeAcompanhamento` cria
    `prioridades_acompanhamento_paciente` (estado atual, uma linha por
    paciente, override "tudo ou nada" com expiracao obrigatoria por check
    constraint) e `prioridades_acompanhamento_historico` (append-only,
    protegida por trigger que rejeita `update`/`delete`/`truncate` mesmo para
    o dono da tabela -- mesmo mecanismo de `user_action_logs`, migration
    1038). Ambas com RLS + FORCE RLS e policy de isolamento por tenant; as
    duas entram automaticamente no gate exaustivo
    `rls-isolamento-tenant.integracao.spec.ts` (inventario via catalogo do
    Postgres, sem edicao manual do teste). Rollback assimetrico: `down()`
    remove so o estado atual (recomputavel); o historico nunca e apagado por
    rollback, conforme exigido pelo plano. So schema: nenhum servico, job ou
    UI consome as tabelas novas neste incremento -- decisao deliberada para
    isolar o risco da migration do risco de logica de negocio (265.3/265.4).
    TDD: 11/11 testes da migration (RED confirmado por ausencia do arquivo).
    Execucao real da migration nao foi feita nesta sessao por ausencia de
    Docker/Postgres no ambiente remoto; o ensaio em banco descartavel
    aconteceu de fato no job "Backend NestJS" do OctaClin CI da PR `#258`
    (`pnpm run migration:run` contra Postgres real do CI, seguido de
    `pnpm test:rls:testcontainers`) -- os 20 checks da PR passaram, incluindo
    esse, confirmando RLS/FORCE RLS de verdade antes do merge humano.
    Aplicacao em producao continua exigindo o procedimento fora de banda com
    role owner do `RUNBOOK_PRODUCAO.md`, ainda nao executado. Validado com
    `pnpm --dir octaclin-backend typecheck`, `pnpm --dir octaclin-backend
    build`, suite completa do backend (188 suites, 1.766 testes, 31 skips
    preexistentes), `node scripts/validar-migracoes-fora-de-banda.mjs`,
    `git diff --check` e `pnpm security:secrets`. Detalhe completo em
    `docs/history/phases/PLANO_FASE_265.md`, secao 8.
  - Incremento 265.3 implementado e integrado em 2026-09-18 (PR GitHub
    `#259`, merge `8de87f9`): `ServicoRecalculoPrioridadeAcompanhamento`
    le faltas/consultas/registro de habitos de cada paciente ativo do tenant,
    chama o calculador de 265.1 e persiste nas tabelas de 265.2;
    `ProcessadorRecalculoPrioridadeAcompanhamento` agenda isso uma vez por
    dia (`@Cron('0 9 * * *')`, so no processo `worker`/`all`) usando o
    claim/lock por advisory lock ja existente (`executarPorTenantAtivo`),
    sem mecanismo de trava novo. Idempotencia por paciente, versao da
    formula e janela (dia UTC): so grava um evento `calculo` novo no
    historico se o ultimo registrado para essa combinacao nao for de hoje; o
    estado atual e sempre atualizado (cache), mas os campos de override
    nunca sao tocados pelo job. Falha por paciente e isolada (o paciente
    seguinte continua, o log so traz `tenantId`/`pacienteId`/`erro.name`, o
    ultimo valor valido do paciente com falha nao e sobrescrito).
    **Gap real encontrado e documentado, nao adivinhado**: o sinal
    `formulario_vencido` da formula 265.1 exige saber se um questionario e
    "obrigatorio", e nenhuma entidade do modulo de questionarios tem esse
    campo hoje -- o job wireia os outros tres sinais (faltas, sem retorno,
    adesao baixa) e omite `formularios` de proposito, em vez de inventar uma
    decisao de produto (mesmo cuidado ja registrado para
    `override_codigo_motivo` na migration 265.2). Fechar esse gap exige
    decisao de produto explicita antes de qualquer codigo. TDD: 9/9 testes
    do servico (tenant explicito; grava estado+historico na primeira vez;
    idempotencia no mesmo dia; novo evento no dia seguinte; override
    preservado; falha em um paciente nao interrompe os demais; ausencia
    deliberada de `formulario_vencido`; adesao baixa decifrada
    corretamente; registro de habitos ilegivel so remove aquele sinal) e
    1/1 teste do processador. Sem migration, DDL ou schema novo -- so
    consome o que 265.2 ja criou. Validado com `pnpm --dir octaclin-backend
    typecheck`, `pnpm --dir octaclin-backend build`, suite completa do
    backend (190 suites, 1.776 testes, 31 skips preexistentes), `git diff
    --check` e `pnpm security:secrets`. Detalhe completo em
    `docs/history/phases/PLANO_FASE_265.md`, secao 9.
  - Incremento 265.4 implementado e integrado em 2026-09-18 pelo PR GitHub
    `#260`, **so backend**: tres metodos novos em
    `ServicoPacientes` e tres rotas em `ControladorPacientes` --
    `GET /pacientes/:id/prioridade-acompanhamento` (le o que 265.3 ja
    calculou, sem recalcular; devolve `valorCalculado` e `valorEfetivo`,
    que e o override quando ha um em vigor); `POST .../override`
    (`pacientes.gerenciar`, expiracao obrigatoria ate 90 dias, justificativa
    cifrada, evento `override_criado` ou `override_alterado` no historico
    conforme ja havia override ativo); `DELETE .../override`
    (`pacientes.gerenciar`, evento `override_removido`). Expiracao lazy na
    leitura: o `GET` detecta override vencido, grava `override_expirado` e
    devolve o calculado como efetivo, sem precisar de job dedicado.
    **Gate de auditoria pegou um erro real antes do merge**: a primeira
    tentativa gravava `codigoMotivo` (texto livre sem enum fechado) na
    trilha generica (`user_action_logs`) e `validar-redacao-auditoria.mjs`
    reprovou -- corrigido removendo esse campo da trilha generica (fica so
    no historico de dominio, que tem RLS proprio); `faixa` e
    `origemValorEfetivo` foram registrados como vocabulario fechado no
    gate. TDD: 10/10 testes de servico e 4/4 de controlador. **Pendencia
    explicita, nao escondida**: a UI ("trocar o rotulo Risco por Prioridade
    de acompanhamento") nao foi feita nesta branch -- o texto "Risco" hoje
    mostra o campo legado `score_risco`, e uma troca literal do rotulo sem
    buscar o DTO novo deixaria a tela mais enganosa, nao menos. Fica como
    trabalho de frontend a parte (BFF + cliente + componente). Sem
    migration nova. Validado com `pnpm --dir octaclin-backend typecheck`,
    `pnpm --dir octaclin-backend build`, suite completa do backend (190
    suites, 1.821 testes, 31 skips preexistentes),
    `pnpm test:redacao-auditoria` (24/24),
    `node --test scripts/validar-guardas-controladores.spec.mjs` (11/11),
    `git diff --check` e `pnpm security:secrets`. Detalhe completo em
    `docs/history/phases/PLANO_FASE_265.md`, secao 10.
  - UI da 265.4 implementada e integrada em 2026-09-18 pelo PR GitHub `#261`:
    novo BFF `GET
    app/api/pacientes/[id]/prioridade-acompanhamento/route.ts` (mesmo padrao
    de `requisitarBackendAutenticado` das demais rotas do prontuario) e
    `obterPrioridadeAcompanhamento` em `lib/prontuario-api.ts`. O componente
    `ProntuarioPaciente` troca "Risco {score} pontos" por "Prioridade de
    acompanhamento: {faixa}" (mais "(ajustada manualmente)" quando o valor
    efetivo vem de override ativo), buscando o dado em
    `carregarPrioridadeAcompanhamento`, um recurso independente com o
    proprio estado -- nao bloqueia nem derruba o carregamento do prontuario
    se falhar, seguindo o mesmo padrao ja usado para materiais, anexos e
    evolucoes nesta tela. O render tambem tolera uma resposta sem
    `valorEfetivo` sem lancar excecao (limite de sistema: resposta de rede).
    Nenhuma UI de criacao/edicao de override nesta branch -- fora do escopo
    minimo do plano ("UI troca o rotulo"). TDD: novo par
    `test-prioridade-acompanhamento-bff.mjs` /
    `prioridade-acompanhamento-bff.spec.ts` (sessao ausente recusada antes
    do backend; paciente codificado corretamente na URL), somado ao
    `test:authz`. Suites Playwright existentes ajustadas para mockar o
    endpoint novo (`console-regression.spec.mjs`,
    `fase-249-densidade-responsividade.spec.mjs`), com a asserção do texto
    antigo "Risco 82 pontos" atualizada para o texto novo. Validado com
    `pnpm typecheck`, `pnpm lint`, `pnpm test:authz` completo e as suites
    Playwright afetadas (268 testes de acessibilidade, 54 do prontuario em
    `console-regression.spec.mjs`, mais `jornadas-criticas.spec.mjs`,
    `fase-248-estados-recuperacao.spec.mjs`,
    `fase-249-densidade-responsividade.spec.mjs`,
    `fase-252-navegacao-descoberta.spec.mjs`, `reflow-visual.spec.mjs`,
    `fase-254-pacientes.spec.mjs` e `aviso-acesso-negado.spec.mjs`), `git
    diff --check` e `pnpm security:secrets`.
  - Incremento 265.5 implementado e integrado em 2026-09-18 pelo PR GitHub
    `#262`, decisao de produto explicita do
    dono, fechando dois gaps documentados desde 265.2/265.3. **Enum fechado
    de `codigoMotivo`**: vocabulario aprovado (`evento_recente_nao_capturado`,
    `informacao_externa_relevante`, `acompanhamento_intensificado`,
    `acompanhamento_reduzido`, `correcao_de_dado`, `outro`) exportado do
    dominio e validado no DTO via `@IsIn`, substituindo a string livre
    anterior; `outro` e categoria fechada, nao escape para texto livre --
    o detalhe continua exclusivamente na justificativa cifrada. Como agora
    e vocabulario fechado, `codigoMotivo` passou a entrar na trilha generica
    de auditoria (`validar-redacao-auditoria.mjs` atualizado com a chave
    nova); a justificativa nunca entra ali. **Formula v1.1.0**: o fator
    `formulario_vencido` foi removido (dominio de questionarios nao tem o
    conceito de "obrigatorio" que o fator exigia, e criar esse campo so
    para a formula seria modelar comportamento novo por conveniencia);
    formula efetiva fica com faltas recentes (30/falta, max 60), sem
    retorno programado (25) e adesao declarada baixa (15), faixas
    inalteradas. Sem migration nova -- a mudanca e inteiramente de
    aplicacao. TDD: `dtos.spec.ts` novo para o modulo de pacientes (usa
    `validate()` do `class-validator` direto na classe do DTO, mesmo padrao
    de `dtos-agendamento-publico.spec.ts`), com teste negativo para codigo
    fora do enum; testes do calculador, do servico de recalculo e do
    controlador atualizados para a formula e os fixtures reais. Validado
    com suite completa do backend (191 suites, 1.793 testes, 31 skips
    preexistentes), `pnpm typecheck`, `pnpm build`,
    `pnpm test:redacao-auditoria` (24/24),
    `node --test scripts/validar-guardas-controladores.spec.mjs` (11/11),
    `git diff --check` e `pnpm security:secrets`. Detalhe completo em
    `docs/history/phases/PLANO_FASE_265.md`, secao 12.
  - Incremento 265.6 implementado e integrado em 2026-09-18 pelo PR GitHub
    `#263`, decisao de
    produto explicita do dono: UI de gerenciamento de override, consumindo
    inteiramente as rotas ja existentes do backend (265.4/265.5) -- sem
    mudanca de backend. Nova secao "Prioridade de acompanhamento" na aba
    Resumo do prontuario mostra, sempre separados, o valor calculado
    (faixa, score, fatores) e o valor efetivo (com origem explicita:
    calculada ou ajustada manualmente, mais validade do override). Acao
    "Ajustar prioridade" (so com `pacientes.gerenciar`) abre um modal com
    select de faixa, select de motivo restrito ao enum fechado da 265.5,
    justificativa e data de expiracao (1-90 dias); com override ativo, o
    modal alterna para "Salvar alteração" e oferece "Remover ajuste" numa
    confirmacao separada. Nenhum campo edita score, fatores ou versao da
    formula diretamente. Novo BFF `POST`/`DELETE` em
    `prioridade-acompanhamento/override/route.ts` com
    `exigirPermissaoBff('pacientes.gerenciar')` (mesmo padrao ja usado em
    `tarefas-acompanhamento/[tarefaId]/route.ts`). Decisao de arquitetura:
    a secao nova recebe a prioridade via props do componente pai em vez de
    se auto-buscar, para o cabecalho sticky (fechado na UI do 265.4) e a
    secao nunca ficarem dessincronizados apos um ajuste. TDD: novo par
    `test-override-prioridade-acompanhamento-bff.mjs` /
    `override-prioridade-acompanhamento-bff.spec.ts` (6/6 -- sessao
    ausente e sessao sem `pacientes.gerenciar` recusadas antes do backend
    em POST e DELETE; encaminhamento correto de corpo e paciente
    codificado), somado ao `test:authz`; 6 testes Playwright novos em
    `console-regression.spec.mjs` (criar, alterar, remover, erro de rede,
    paciente fora do escopo, ausencia de permissao), 66/66 no bloco
    "prontuario do paciente" completo. Validado com `pnpm typecheck`,
    `pnpm lint`, `pnpm test:authz` completo, `acessibilidade.spec.mjs`
    completo (268/268) e `fase-249-densidade-responsividade.spec.mjs`
    (6/6), `git diff --check` e `pnpm security:secrets`. Detalhe completo
    em `docs/history/phases/PLANO_FASE_265.md`, secao 13.
  - Preflight de leitura para a migration 265.2 em producao executado em
    2026-09-18, por autorizacao explicita do dono do produto. **Resultado:
    parou antes de qualquer DDL.** Confirmado por evidencia local (git,
    leitura de codigo e do runbook): SHA do `main` (`d80abd4`), que os
    incrementos 265.2-265.4 que dependem do schema ja estao integrados, a
    migration exata (`1720000001046-AdicionarPrioridadeAcompanhamento`,
    ja validada contra Postgres real em CI) e a ordem documentada no
    `RUNBOOK_PRODUCAO.md`. **Nao pode ser confirmado nesta sessao, por
    ausencia total de credencial de banco de producao/Neon/runtime**:
    estado de migrations em staging e producao, branch/database exatos do
    Neon, a role que seria usada, e evidencia de backup/restore recentes
    (o script correspondente e PowerShell-only e exige credencial que este
    ambiente nao tem). Achado adicional: a issue GitHub `#234` ("[Alerta
    producao] Saude externa indisponivel") continua aberta desde
    2026-09-12 -- sinal de saude de producao que por si so ja recomendaria
    nao prosseguir sem confirmacao humana, independente das credenciais.
    Nenhum estado de producao foi alterado. Detalhe completo em
    `docs/history/phases/PLANO_FASE_265.md`, secao 14.
  - Fechamento operacional concluido em 2026-09-18: correcao de robustez
    no PR `#265`, runbook corrigido no PR `#266` e remocao persistente do
    override/UI sem bloqueio no PR `#267`. As migrations `1046` e `1047`
    foram aplicadas primeiro em staging e depois em producao, com
    `migration:show`, RLS/FORCE RLS, policies e constraint conferidos. O
    readiness de producao voltou a HTTP 200 e o smoke autenticado sintetico
    passou inclusive depois do reload. O ClamAV continua pendente na issue
    `#234`, sem ser convertido em `PASS`. Detalhe completo na secao 16 do
    plano da fase.

- [x] Fase 266 - Execucao real das automacoes (PB-02). [CONCLUIDA em
  2026-09-19]
  - [x] 266.1 - Contrato fechado, estado por acao, chave idempotente,
    checkpoints de retry/retomada e resultado estruturado na Web; sem efeito
    real e sem migration. Integrado no PR `#269`, merge `143353f`.
  - [x] 266.2 - Implementar `notificar_profissional`, incluindo o tipo de
    notificacao, idempotencia por execucao/acao e a migration aditiva `1048` da
    constraint; integrado no PR `#270` (merge `b4276cd`), com rollout fora de
    banda verificado em staging e producao e 61 migrations registradas.
  - [x] 266.3 - Implementar `criar_tarefa` com contrato de produto, criptografia
    e deduplicacao; integrado no PR `#271` (merge `70e343d`), sem nova
    migration.
  - [x] 266.4 - Implementar `enviar_template` com canal/template explicitos,
    opt-out, janela, frequencia e outbox; integrado no PR `#272` (merge
    `716e38e` em `main`), branch `feat/fase266-4-enviar-template`, sem nova
    migration, 20/20 checks de CI verdes e merge humano confirmado via GitHub.
  - [x] Com o PB-02 concluido, a sequencia obrigatoria da Onda 2 segue para o
    PB-03 e depois o PB-05 (ver proximo item do roadmap abaixo).
  - Plano, risco e rollback: `docs/history/phases/PLANO_FASE_266.md`.

- [x] Fase 267 - Gatilhos reais das automacoes (PB-03). [CONCLUIDA em
  2026-09-20]
  - [x] 267.1 - Fechar o contrato de `gatilho` numa uniao discriminada
    (preservando o especializado de `paciente.inativo`) e criar a fundacao
    duravel de disparo (execucao + outbox na mesma transacao do evento de
    origem, identidade deterministica, publicacao exclusivamente pelo
    outbox). Conecta `questionario.respondido` ao termino idempotente de
    `finalizarFormularioPaciente`, com condicoes vazias e contexto somente
    com IDs opacos.
  - [x] 267.2 - Ligar `paciente.risco_alto` ao recalculo diario de prioridade
    da Fase 265, reutilizando a fundacao da 267.1 sem altera-la. Dispara na
    entrada em faixa alta (baixa/media -> alta, ou primeiro calculo ja em
    alta); `alta -> alta` nao dispara de novo; override manual do
    profissional nunca dispara automacao.
  - [x] 267.3 - Ligar `checkin.atrasado`, com rodada periodica propria
    (`@Cron` diario via `executarPorTenantAtivo`), contrato fechado de tres
    parametros (`diasSemCheckin`/`intervaloMinimoDias`/`limitePorExecucao`,
    defaults 7/7/100) e simulacao nominal com motivos fechados de exclusao.
  - [x] Com os tres incrementos concluidos, o PB-03 esta concluido. Proximo
    item obrigatorio da Onda 2: PB-05 (alerta de check-in com adesao baixa).
  - [x] Correcao pos-267.3: removida condicao generica morta que a Web ainda
    anexava aos gatilhos `questionario.respondido`/`paciente.risco_alto`
    (contexto real de disparo e opaco, condicao nunca casaria).
  - [x] Correcao do gate "Demo local smoke": teste de acessibilidade de
    `automacoes` desatualizado desde a 267.3 (esperava campos removidos)
    corrigido para o comportamento atual do formulario.
  - PR `#273` (branch `claude/fase-266-proximas-etapas-ofxeek`), merge
    `9e78f31` em `main`, todos os checks de CI verdes (incluindo "Demo local
    smoke" apos a correcao do teste de acessibilidade) e merge humano
    confirmado via GitHub em 2026-09-20.
  - Plano, risco e rollback: `docs/history/phases/PLANO_FASE_267.md`.

- [x] Fase 268 - Alerta de check-in com adesao baixa (PB-05). [CONCLUIDA em
  2026-09-20]
  - [x] Contrato fechado `{ tipo: 'checkin.adesao_baixa', limiarAdesao:
    inteiro de 1 a 100 }`, default de produto 50 (mesmo corte ja usado pelo
    fator `adesao_declarada_baixa` da formula de prioridade de
    acompanhamento da Fase 265, para manter os dois sinais de "adesao
    baixa" do produto consistentes entre si).
  - [x] Dispara por check-in individual (nao por rodada): quando a adesao
    declarada em `registrarCheckinRapido` (portal do paciente) fica
    estritamente abaixo do limiar de uma regra ativa do profissional
    responsavel. Reusa `dispararParaRegra` (nucleo por-regra extraido na
    267.3) porque a elegibilidade depende do limiar proprio de cada regra.
  - [x] Idempotencia pela identidade do proprio registro de check-in;
    contexto duravel carrega somente o tipo do evento, nunca a adesao
    declarada, humor ou qualquer outro conteudo do check-in.
  - [x] Web: nova opcao "Check-in com adesao baixa" no formulario de criacao
    de regras, com o campo "Limiar de adesao (%)" (default 50); reusa o
    simulador generico de regras, sem endpoint dedicado (mesma decisao ja
    tomada para `questionario.respondido`/`paciente.risco_alto`).
  - [x] Com isso, a Onda 2 do audit de produto (PB-01 -> PB-02 -> PB-03 ->
    PB-05) fica completa.
  - PR `#275` (branch `feat/fase268-alerta-checkin-adesao-baixa`), merge
    `306d2ed` em `main`, todos os 8 checks de CI verdes (incluindo "Demo
    local smoke") e merge humano confirmado via GitHub em 2026-09-20.
  - Plano, risco e rollback: `docs/history/phases/PLANO_FASE_268.md`.

- [x] Fase 269 - Duplicar plano alimentar de outro paciente (PB-13, primeiro
  item da Onda 3). [IMPLEMENTADA em 2026-09-20; merge confirmado no PR
  `#277` (merge `4e36bda`)]
  - [x] Escopo real confirmado antes de codar: a metade "salvar como modelo"
    do PB-13 **ja estava entregue** (`ServicoModelosPlanoAlimentar` no
    backend e o componente `ModelosPlanoAlimentar` no editor de plano).
    Faltava apenas duplicar a partir do plano de outro paciente.
  - [x] Origem escolhida buscando por nome entre os proprios pacientes
    (decisao do proprietario), depois escolhendo qual plano daquele paciente
    duplicar; prefere a versao publicada e cai para o rascunho quando nao ha
    publicada.
  - [x] Sem backend novo: os tres passos (buscar paciente, listar planos do
    paciente, ler o plano) ja tinham rota existente, cada uma autorizada por
    paciente no backend (`garantirPacienteNoEscopo`/`obterPlanoNoEscopo`).
    Nenhuma consulta nova atravessando pacientes foi criada.
  - [x] Invariante clinica: copia somente refeicoes, itens, substituicoes,
    horarios e orientacoes. Avaliacao antropometrica, formula, macros,
    objetivo clinico e confirmacoes de aplicabilidade/condicao especial
    continuam sendo do paciente de destino -- e a interface diz isso antes
    da acao. Reusa o mesmo par de conversao da aplicacao de modelo, em vez
    de um segundo caminho de copia.
  - Plano, risco e rollback: `docs/history/phases/PLANO_FASE_269.md`.

- [x] Fase 270 - Caminho manual para paciente com condicao especial (PB-14,
  segundo item da Onda 3). [CONCLUIDA em 2026-09-20; PR `#278` mergeada em
  `main` no commit `4c896b0`, com os 20 check runs verdes]
  - [x] O bloqueio do calculo automatico **continua**: equacao populacional
    em paciente com condicao especial produz numero que ninguem deveria
    usar. O gap nunca foi a trava, era nao existir alternativa -- na pratica
    o profissional nao conseguia nem salvar o rascunho e a interface mandava
    usar "uma conduta individual fora deste fluxo".
  - [x] Decisao do proprietario: meta informada manualmente, com o metodo dos
    macronutrientes escolhido **por paciente** -- percentual da meta
    energetica ou g/kg de peso; e o plano manual publica normalmente.
  - [x] Em g/kg a energia e derivada dos gramas prescritos (4/4/9), sem kcal
    digitada em paralelo, para nao haver duas fontes de verdade. O peso vem
    da avaliacao antropometrica ja vinculada; peso seco/ideal fica fora desta
    fase.
  - [x] So a etapa da estimativa e substituida: `calcularMetasMacronutrientes`
    e os alertas de divergencia nao dependem da formula e seguem identicos.
  - [x] Invariante nos dois sentidos, checada tambem em `revisar`/`publicar`:
    condicao especial exige meta manual, e meta manual exige condicao
    especial declarada (para nao virar atalho de quem quer pular a formula).
  - [x] Corrigido um defeito **pre-existente e mais grave** encontrado nas
    mesmas linhas: a invalidacao da revisao usava `undefined`, que o TypeORM
    ignora no `save()`, entao `revisada_em` mantinha o valor antigo e dava
    para revisar, editar e publicar sem nova revisao. Passou a usar `null`.
  - [x] Sem migration: as colunas afetadas ja eram nullable.
  - Commits `7e7c5e0` e `5f1899d`, integrados pela PR `#278` (merge `4c896b0`)
    em 2026-09-20. Todos os 20 check runs passaram sobre `5f1899d`, incluindo
    "Demo local smoke" -- que, diferente das Fases 269 e 270 anteriores,
    ficou verde na primeira tentativa.
  - Validacoes: backend typecheck, `pnpm --dir octaclin-backend test`
    (1960 testes, 203 suites, 0 falhas) e build; web typecheck, lint
    (0 erros, 56 warnings preexistentes), build,
    `test:planos-alimentares:bff` (20/20), `test:authz`, `test:linguagem`;
    Playwright `fase-270-condicao-especial-manual.spec.mjs` 6/6 estavel em 3
    execucoes e `console-regression` 114/114; `security:secrets`,
    `test:confiabilidade` e `git diff --check`. `validate:docs` ficou
    `SKIPPED` por falta de `powershell` no sandbox Linux, substituido por
    `git status --short`.
  - Plano, risco e rollback: `docs/history/phases/PLANO_FASE_270.md`.

- [x] Fase 271 - Template de evolucao clinica com pre-preenchimento (PB-15,
  terceiro item da Onda 3). [IMPLEMENTADA em 2026-09-21; merge confirmado
  no PR `#303` (commit `65459c8`) em 2026-09-22, 21/21 check runs verdes]
  - [x] Mesmo padrao arquitetural do PB-13: tabela nova
    `modelos_evolucao_clinica` (origem pessoal/clinica, RLS/FORCE RLS,
    mesma constraint origem/profissional), `ServicoModelosEvolucaoClinica`
    (criar/listar/obter/arquivar), sem rota de "aplicar" -- o cliente le o
    modelo e o formulario pre-preenche localmente, o salvamento continua
    passando pela validacao normal de `POST /pacientes/:id/evolucoes`.
  - [x] Gap real encontrado antes de codar, nao adivinhado: a formulacao
    literal do audit ("peso/IMC da mesma consulta") nao e implementavel hoje
    sem migration adicional -- nem `evolucoes_clinicas` nem
    `avaliacoes_antropometricas` tem `consulta_id`. Decisao de escopo:
    pre-preenchimento correlaciona por data civil (avaliacao mais recente
    datada de hoje), nao por vinculo formal de consulta; vincular
    evolucao/avaliacao a consulta de origem fica registrado como gap de
    produto separado (secao 6.B do audit), fora do escopo desta fase.
  - [x] Pre-preenchimento de peso/IMC **sem nenhuma mudanca de backend**:
    reaproveita `GET /pacientes/:id/avaliacoes-antropometricas`, ja
    existente e ja autorizada (mesma rota da Fase 264.5), nunca sobrescreve
    conteudo que o profissional ja tenha digitado ou trazido de um modelo.
  - [x] Unica migration da fase: `1720000001049-CriarModelosEvolucaoClinica`,
    aditiva.
  - Validacoes: backend typecheck e build; suite completa do backend
    (206 suites, 1985 testes, 0 falhas; RLS via testcontainers SKIPPED por
    falta de Docker no sandbox); web typecheck, lint (0 erros, 58 warnings
    preexistentes), build; `test:authz` com o par novo
    `evolucoes-modelos-bff`; Playwright `console-regression.spec.mjs`
    completo (118/118, desktop+mobile, incluindo os 2 cenarios novos do
    PB-15) e `jornadas-criticas.spec.mjs` (12/12); gates de raiz da
    Governanca de repositorio (a11y:matriz, confiabilidade,
    redacao-auditoria, resposta-auditoria, migracoes-fora-de-banda,
    actions-imutaveis, guardas-controladores, seguranca-dinamica,
    triagem-seguranca, inventario-security-quality, tooling-agentes,
    versao-pnpm, excecoes-supply-chain, grupos-dependabot, versao-node,
    dockerfiles-runtime, licencas, lock-python, sbom); `git diff --check` e
    `security:secrets`. `test:workflows-seguros` reprova so o subteste que
    exige PowerShell, indisponivel neste sandbox Linux -- mesma limitacao de
    ambiente ja documentada em ciclos anteriores, nao uma regressao desta
    fase.
  - Plano, risco e rollback: `docs/history/phases/PLANO_FASE_271.md`.

- [x] Fase 272 - Biblioteca de condutas/orientacoes reutilizaveis (PB-23,
  quarto item da Onda 3). [IMPLEMENTADA em 2026-09-21; merge confirmado
  no PR `#303` (commit `65459c8`) em 2026-09-22, 21/21 check runs verdes]
  - [x] O documento de auditoria pede para replicar a biblioteca de
    perguntas de `questionarios` ("nao e preciso inventar padrao novo").
    Leitura do codigo antes de implementar mostrou tres pontos desse padrao
    que nao se aplicam a condutas sem custo real, e a decisao para cada um:
    tabela dedicada em vez de flag na tabela real (conduta exige
    `pacienteId`, pergunta nao), sem rota de "aplicar" (mesmo principio ja
    usado no PB-13/PB-15, o cliente le e pre-preenche localmente), e sem
    categoria livre nova -- reusa o enum `TipoCondutaTerapeutica` ja
    existente, para nao duplicar classificacao.
  - [x] `titulo`/`conteudo` da biblioteca sao cifrados em repouso, como a
    tabela real `condutas_terapeuticas_versoes` -- e o mesmo tipo de
    orientacao clinica. Por isso, diferente da biblioteca de perguntas
    (que busca por texto em claro), esta biblioteca nao tem busca textual
    server-side, so filtro por `tipo`; a UI lista ate 100 itens num
    seletor simples, mesma UX de `ModelosPlanoAlimentar`/
    `ModelosEvolucaoClinica`, sem trocar seguranca por conveniencia.
  - [x] Biblioteca sempre do tenant inteiro (sem separacao pessoal/clinica,
    diferente do PB-13/PB-15): e conhecimento da clinica, mesma decisao ja
    usada na biblioteca de perguntas.
  - [x] Sem visibilidade pessoal/clinica a decidir, o servico ficou mais
    simples que `ServicoModelosEvolucaoClinica` -- nenhum dominio dedicado
    foi necessario.
  - [x] Unica migration da fase: `1720000001050-CriarBibliotecaCondutas`,
    aditiva.
  - Validacoes: backend typecheck e build; suite completa do backend
    (208 suites, 2002 testes, 0 falhas; RLS via testcontainers SKIPPED por
    falta de Docker no sandbox); web typecheck, lint (0 erros, 2 warnings
    novos da mesma classe ja tolerada); build; `test:authz` com o par novo
    `biblioteca-condutas-bff`; Playwright `console-regression.spec.mjs`
    completo (120/120, desktop+mobile, incluindo o cenario novo do PB-23 e
    sem regredir a jornada pre-existente da Fase 239 de conduta
    terapeutica); gates de raiz da Governanca de repositorio (mesma lista
    da Fase 271); `git diff --check` e `security:secrets`.
    `test:workflows-seguros` reprova so o subteste que exige PowerShell,
    indisponivel neste sandbox Linux -- mesma limitacao de ambiente ja
    documentada, nao uma regressao desta fase.
  - Plano, risco e rollback: `docs/history/phases/PLANO_FASE_272.md`.

- [x] Fase 273 - Resumo clinico do paciente (PB-16, quinto item da Onda 3).
  [IMPLEMENTADA em 2026-09-21; merge confirmado no PR `#303` (commit
  `65459c8`) em 2026-09-22, 21/21 check runs verdes]
  - [x] Sem migration -- unica fase da Onda 3 ate aqui sem uma. Leitura do
    codigo antes de implementar mostrou que quatro das cinco leituras
    pedidas pelo audit ja tinham todo o dado buscado ou facilmente
    buscavel (delta desde a ultima avaliacao e desde o inicio via
    `compararAvaliacoes`, ja usado em `listarAvaliacoesAntropometricas`;
    objetivo do plano vigente, ja buscado para `planoAtual`, so faltava
    decifrar; adesao declarada recente, ja calculada em
    `indicadoresRecentes`). A quinta ("exames fora da faixa") depende do
    catalogo de marcadores (PB-17, ainda nao implementado) e ficou fora de
    escopo, registrada como gap de produto.
  - [x] Condutas vencendo (citado na "Melhoria" do audit, fora da lista
    dos cinco) reaproveita a mesma decisao clinica ja usada no alerta do
    dashboard (Fase 264.4) -- extraida para dois modulos compartilhados
    (`infraestrutura/tempo/timezone-clinico.ts`,
    `modulos/pacientes/dominio/condutas-vencidas.ts`) em vez de duplicar o
    codigo, para as duas telas nunca divergirem se a regra mudar.
    `ServicoDashboardClinico` refatorado para usar os modulos extraidos,
    suite do dashboard (23/23) confirmando comportamento identico antes e
    depois.
  - [x] Nenhuma fronteira de autorizacao nova: tudo dentro do
    `obterProntuario` existente, protegido pelo mesmo guard
    (`pacientes.ler`), com `objetivoPlanoVigente` gated pela mesma
    permissao (`planos_alimentares.ler`) que ja protege `planoAtual`.
  - [x] Gate de acessibilidade encontrou uma violacao real (axe-core,
    regra `definition-list`) na primeira versao do bloco novo -- `<dl>`
    com `<div>` direto contendo `<p>` em vez de grupos `<dt>`/`<dd>`.
    Corrigida antes do fechamento, seguindo o mesmo padrao ja usado no
    bloco "Contexto operacional".
  - Validacoes: backend typecheck e build; suite completa do backend
    (210 suites, 2015 testes, 0 falhas; RLS via testcontainers SKIPPED por
    falta de Docker no sandbox); web typecheck, lint (0 erros, mesmos
    warnings preexistentes), build; `test:authz` (cadeia completa, sem par
    novo pois nao ha BFF novo nesta fase); Playwright
    `console-regression.spec.mjs` + `fase-248-estados-recuperacao.spec.mjs`
    (64/64 desktop+mobile), `fase-249`/`fase-269`/`fase-270` (9/9 desktop),
    `acessibilidade.spec.mjs` completo (136/136 desktop, incluindo os
    cenarios que exercitam a aba Resumo); gates de raiz da Governanca de
    repositorio (mesma lista das Fases 271/272); `git diff --check` e
    `security:secrets`. `test:workflows-seguros` reprova so o subteste que
    exige PowerShell, indisponivel neste sandbox Linux -- mesma limitacao
    de ambiente ja documentada, nao uma regressao desta fase.
  - Plano, risco e rollback: `docs/history/phases/PLANO_FASE_273.md`.

- [x] Fase 274 - Preparacao pre-consulta deterministica (PB-25, sexto e
  ultimo item da Onda 3). [IMPLEMENTADA em 2026-09-22; merge confirmado
  no PR `#303` (commit `65459c8`) em 2026-09-22, 21/21 check runs verdes]
  - [x] Sem migration. O audit descreve o estado final como um disparo
    automatico "30 minutos antes" da consulta, mas recomenda
    explicitamente construir primeiro a versao deterministica -- essa e a
    fase entregue aqui; automatizar o disparo fica registrado como
    extensao futura natural (existe um padrao reaproveitavel,
    `ProcessadorLembretesAgenda`), nao um gap escondido.
  - [x] Nenhuma query nova alem de uma: `escolhasSubstituicao`
    (`PlanoAlimentarEscolhaPacienteOrm.count`, condicional a permissao,
    plano publicado e atendimento concluido). Os demais quatro sinais do
    audit (avaliacao nova, check-ins, formularios respondidos, mensagens
    recebidas) sao contados a partir de arrays ja buscados em
    `obterProntuario`, filtrados pela data do ultimo atendimento
    concluido.
  - [x] Sem vinculo `consulta_id` real (PB-24, Onda 4, ainda nao
    implementado), "desde o ultimo encontro" e aproximado por janela de
    data -- mesma classe de limitacao ja documentada no PB-15/PB-16.
  - [x] Nenhuma fronteira de autorizacao nova: tudo dentro do
    `obterProntuario` existente, mesmo guard `pacientes.ler`;
    `escolhasSubstituicao` (contagem, nao conteudo) gated pela mesma
    permissao que ja protege `planoAtual`/`objetivoPlanoVigente`.
  - Validacoes: backend typecheck e build; suite completa do backend
    (210 suites, 2018 testes, 0 falhas; RLS via testcontainers SKIPPED por
    falta de Docker no sandbox); web typecheck, lint (0 erros, mesmos
    warnings preexistentes), build; `test:authz` (cadeia completa, sem par
    novo pois o campo viaja no endpoint `prontuario` ja existente);
    Playwright `console-regression.spec.mjs` +
    `fase-248-estados-recuperacao.spec.mjs` (65/65 desktop+mobile,
    incluindo o cenario novo do PB-25), `acessibilidade.spec.mjs` completo
    (136/136 desktop, sem violacao nova -- o bloco novo so aparece quando
    ha consulta futura, ausente nos fixtures de acessibilidade); gates de
    raiz da Governanca de repositorio (mesma lista das Fases 271-273);
    `git diff --check` e `security:secrets`. `test:workflows-seguros`
    reprova so o subteste que exige PowerShell, indisponivel neste sandbox
    Linux -- mesma limitacao de ambiente ja documentada, nao uma
    regressao desta fase.
  - Plano, risco e rollback: `docs/history/phases/PLANO_FASE_274.md`.

Documento de execução e prioridades: `ROADMAP_QUALIDADE_SEGURANCA_FASES_248_262.md`.
Matriz operacional: `MATRIZ_SKILLS_PLUGINS_MODELOS_FASES_243_248_262.md`.

## Backlog pos-producao

- App mobile real ou PWA avancado.
- IA clinica com guardrails e revisao humana. **Pendencia concreta aberta em
  2026-08-19**: o backend de producao tem exatamente uma das duas variaveis de
  IA definida (`IA_SERVICE_URL` ou `IA_SERVICE_TOKEN`), sobra de exploracao
  anterior. O `/health/detalhado` mostra isso como `configuracaoParcial: true`
  sem degradar a saude, porque enquanto a IA do produto nao estiver escolhida
  isso e ruido e nao risco. Ao escolher o provedor: definir o par completo ou
  remover a variavel avulsa, e transformar o check numa sonda real do
  `octaclin-ai-service`, quando meia configuracao volta a ser falha.
- Relatorios financeiros e de performance por cliente: **concluidos na Fase
  263, com quatro incrementos integrados pelos PRs `#249` a `#252`.**
- Marketplace de modelos de questionarios.
- White-label por clinica.
- Multi-unidade por tenant.
- Integracoes adicionais: Outlook Calendar, meios de pagamento locais, CRM e BI.

## Registro de conclusao de fases futuras

Use o formato abaixo ao concluir uma fase:

```text
Fase XXX - Nome:
- Status: concluida
- Commit: <hash>
- Data: YYYY-MM-DD
- Validacoes: <comandos principais>
- Observacoes: <decisoes ou pendencias>
- Proxima fase: <numero e nome>
- Modelo recomendado: <modelo e nivel de raciocinio>
- Skills/plugins: <capacidades recomendadas para a proxima fase>
```

Fase 243 - Modernizacao e hardening do Mobile:
- Status: concluida tecnicamente, com NO-GO para distribuicao
- Commit: `069b7ce`, `bd91152`; merge `87b2f6a` pelo PR `#84`
- Data: 2026-08-20
- Validacoes: install congelado, Expo Doctor, typecheck, 6 testes do gate de
  seguranca, auditoria, alinhamento de dependencias, introspeccao nativa,
  bundles Android/iOS/web e os 7 jobs do CI `32430036184`
- Observacoes: os alertas GitHub cairam de 37 para 2, ambos altos de
  `image-size` sem patch. O gate admite apenas esses dois identificadores;
  `mobile.sync=false` e todos os bloqueios de distribuicao permanecem. PRs
  `#22`, `#24`, `#25`, `#29` e `#30` foram encerrados como superados.
- Proxima fase: Fase 249 - Densidade e responsividade do console clinico
- Modelo recomendado: GPT-5.6 Sol, raciocinio `high`
- Skills/plugins: `ecc:frontend-design-direction`,
  `ecc:make-interfaces-feel-better`, `ecc:design-system`,
  `ecc:frontend-a11y`, `ecc:browser-qa`, Penpot, Chrome DevTools e Playwright

Fase 249 - Densidade e responsividade do console clinico:
- Status: concluida
- Commit: registrado no historico Git da fase
- Data: 2026-08-20
- Validacoes: lint sem erros, typecheck, build, contrato visual, 3 cenarios
  dedicados desktop/mobile, 10 regressivos direcionados, 10 cenarios de
  acessibilidade e Lighthouse 100 desktop/mobile
- Observacoes: Penpot atualizado com quatro quadros sinteticos e zero erros;
  nenhuma regra clinica, permissao, tenancy ou contrato backend foi alterado
- Proxima fase: Fase 250 - Encerramento da divida Mobile e higiene de PRs
- Modelo recomendado: GPT-5.6 Sol, raciocinio `medium`
- Skills/plugins: `ecc:github-ops`, `ecc:living-docs-governance`,
  `codex-security:track-findings`, `codex-security:validation`,
  `codex-engineering-guardrails:code-verification` e GitHub via `gh`

Fase 250 - Encerramento da divida Mobile e higiene de PRs:
- Status: concluida tecnicamente, com NO-GO para distribuicao Mobile
- Commit: registrado no historico Git da fase
- Data: 2026-08-20
- Validacoes: GitHub Advisory Database e API de alertas, npm registry,
  `pnpm why`, install congelado, Expo Doctor, typecheck, seis testes do gate,
  auditoria controlada, alinhamento Expo, bundles Android/iOS/web e 42 testes
  direcionados de Mobile/IA
- Observacoes: os dois alertas altos de `image-size` continuam sem patch e
  bloqueiam a distribuicao; PR `#6` encerrado como superado e nenhum PR aberto
  restou
- Proxima fase: Fase 251 - Revisao integral de linguagem e microcopy
- Modelo recomendado: GPT-5.6 Sol, raciocinio `medium`
- Skills/plugins: `ecc:brand-voice`, `ecc:frontend-a11y`,
  `ecc:make-interfaces-feel-better`, `ecc:browser-qa`, Browser e Playwright;
  Penpot apenas se a copia alterar dimensao ou hierarquia visual

Fase 251 - Revisao integral de linguagem e microcopy:
- Status: concluida
- Commit: registrado no historico Git da fase
- Data: 2026-08-21
- Validacoes: gate AST e testes unitarios de linguagem, lint sem erros,
  typecheck, build de 123 rotas, Playwright desktop/mobile, 10 cenarios de
  acessibilidade, 6 jornadas criticas, 8 testes do BFF publico, regressoes das
  Fases 248/249 e Lighthouse 100
- Observacoes: nenhum backend, migration, banco ou contrato interno foi
  alterado; os 52 avisos preexistentes de hooks permanecem fora do escopo
- Proxima fase: Fase 252 - Arquitetura de navegacao e descoberta de
  funcionalidades
- Modelo recomendado: GPT-5.6 Sol, raciocinio `high`
- Skills/plugins: `ecc:codebase-onboarding`, `ecc:click-path-audit`,
  `ecc:frontend-patterns`, `ecc:frontend-a11y`,
  `codex-security:validation`, Browser, Chrome DevTools, Playwright e Penpot

Fase 252 - Arquitetura de navegacao e descoberta de funcionalidades:
- Status: concluida
- Commit: registrado no historico Git da fase
- Data: 2026-08-21
- Validacoes: typecheck, lint sem erros, build de 123 rotas, autorizacao, base
  visual, linguagem, 4 cenarios Playwright, 10 cenarios de acessibilidade,
  Chrome DevTools, Lighthouse 100 e especificacao no Penpot
- Observacoes: menu, paleta e autorizacao agora usam o mesmo catalogo; nenhuma
  migration, banco, backend ou configuracao de producao foi alterada
- Proxima fase: Fase 253 - Agenda clinica confiavel e operacional
- Modelo recomendado: GPT-5.6 Sol, raciocinio `xhigh`
- Skills/plugins: `ecc:nestjs-patterns`, `ecc:backend-patterns`,
  `ecc:api-design`, `ecc:error-handling`, `ecc:e2e-testing`,
  `codex-security:attack-path-analysis`, Context7, Browser, Chrome DevTools e
  Playwright

Fase 253 - Agenda clinica confiavel e operacional:
- Status: concluida e aceita em producao
- Commits: `30fc9df`, `e469996`; merge `ea6ed129228cd10fd845cd01fed245cbce634a4e`
- Data: 2026-08-21
- Validacoes: 87 testes focados backend, build backend, build web de 123 rotas,
  autorizacao, 2 jornadas Playwright, gate de acessibilidade, Chrome DevTools,
  preflight SQL em integracao e varredura de segredos
- Observacoes: a suite backend completa passou 141/142 suites e 984/985 testes;
  a unica falha e a comparacao canonica TACO por `LF/CRLF` no Windows. A
  migration `1034` foi aplicada com 47/47 migrations e verificacoes de funcao e
  RLS aprovadas. CI `32507735771`, deploys e monitor oficial `32508654126`
  passaram; o smoke nao alterou dado clinico real.
- Proxima fase: Fase 254 - Lista e cadastro robusto de pacientes
- Modelo recomendado: GPT-5.6 Sol, raciocinio `high`
- Skills/plugins: `ecc:healthcare-emr-patterns`, `ecc:frontend-patterns`,
  `ecc:database-migrations`, `ecc:frontend-a11y`,
  `codex-security:validation`, Browser, Chrome DevTools e Playwright; Neon
  somente com banco-alvo explicitamente confirmado

Fase 244 - Quitacao da divida de dependencias do backend, web e ai-service:
- Status: concluida
- Commit: 5f1199e (ultimo da fase), sobre 7d666b0, 835aa50, 8b4c07b, d09b522,
  bf3d660, 10d99f5, 3c3bebd, 9809740, 1db3e28, c930747 e e60e7fd
- Data: 2026-08-19
- Validacoes: os 7 jobs do `OctaClin CI` verdes em cada PR e em cada commit de
  `main`; localmente `typecheck`, `lint` e `build` do backend e da web,
  `test:authz` (7 scripts, 66 testes), `test:next15` (94 arquivos),
  `test:seguranca-operacional`, `test:seguranca-runtime` e a suite do backend
  com 957 de 958 testes, sendo a unica falha o `catalogo-taco.spec.ts` de CRLF
  em Windows
- Observacoes: PRs `#35` e `#26` do Dependabot fechados e refeitos como `#66` e
  `#69`, porque bump que exige mudanca de codigo precisa entrar no mesmo
  commit que ela. Fica com prazo o `ignoreDeprecations: '6.0'` do harness de
  testes da web, que cai no TypeScript 7. O `octaclin-ai-service` continua fora
  do `Monitor producao`.

Fase 245 - Migracao do Next.js 15 para 16:
- Status: concluida
- Commit: f4d92e9
- Data: 2026-08-19
- Validacoes: os 7 jobs do `OctaClin CI` verdes no PR `#70` e em `main`;
  localmente `typecheck`, `lint`, `build`, `test:authz` (7 scripts, 66 testes),
  `test:apis-dinamicas` (94 arquivos), `test:seguranca-operacional`,
  `test:seguranca-runtime` e o smoke completo com API demo e `next start` no ar,
  incluindo Playwright com 178 testes passando e 2 pulados
- Observacoes: o bloco `webpack()` foi removido em vez de portado, porque so
  duplicava o alias `@` que ja vem do `paths` do `tsconfig.json`. O gate
  `test:next15` virou `test:apis-dinamicas`. O `eslint-config-next` fica no 15
  ate alguem migrar o lint para ESLint 9 com flat config. Deploy validado com o
  `Monitor producao` ok nos tres checks.

- Fase 169 - Disponibilidade e feed completo da agenda:
  - Status: validada em producao.
  - Commit: `25811de`, `5bfec09`.
  - Data: 2026-07-30.
  - Validacoes: backend Jest, typechecks, lint, Playwright desktop/mobile e
    bloqueio interno manual em producao.
  - Observacoes: migrations 1002 a 1004 e 1006 aplicadas e registradas no
    Neon; web em live com controle de liberacao sempre acessivel.

Fase 255 - Prontuario clinico orientado a linha de cuidado:
- Status: concluida e integrada
- Commits: `59a545c`; merge `51a1085` pelo PR `#104`
- Data: 2026-08-22
- Validacoes: Playwright 44/44 desktop/mobile, backend 36/36, authz/BFF 66/66,
  acessibilidade 10/10, linguagem 8/8, base visual, typechecks, builds e scanner
  de segredos
- Observacoes: sem migration; nenhum bypass de tenant/carteira sustentado; as
  dividas confirmadas de payload clinico, auditoria duravel e cifra de campos
  livres foram incorporadas as Fases 260/261. CI `32592780646` aprovado,
  incluindo `Demo local smoke` em 4m29s
- Proxima fase: Fase 256 - Formularios e check-ins ponta a ponta
- Modelo recomendado: GPT-5.6 Sol, raciocinio `high`
- Skills/plugins: `ecc:contract-first`, `ecc:frontend-patterns`,
  `ecc:frontend-a11y`, `ecc:e2e-testing`, `codex-security:validation`,
  Playwright e Chrome DevTools; Penpot se houver alteracao visual material

## Sequencia de PRs de governanca apos acessibilidade

Esta numeracao identifica a sequencia de governanca, nao fases de produto nem
numeros de PR do GitHub. Cada item deve entrar em branch e PR isolados.

- [x] PR 34 - Consolidar matriz e gates de acessibilidade.
  - Integrado no `main` pelo PR GitHub `#150` em 2026-08-27.
- [x] PR 35 - Fixar GitHub Actions por SHA e controlar ruido do Dependabot.
  - Concluido tecnicamente em `security/governanca-pr35-actions-sha`.
  - Gate: `pnpm test:actions-imutaveis` no job `Governanca de repositorio`.
- [x] PR 36 - Remover injecao de expressoes GitHub em scripts shell de deploy.
  - Escopo: somente `deploy-aws.yml`, `deploy-azure.yml` e testes negativos.
  - Integrado no `main` pelo PR GitHub `#158` em 2026-08-28.
- [x] PR 37 - Consolidar modelo de ameacas, ASVS e triagem factual dos scanners.
  - Integrado no `main` pelo PR GitHub `#159` em 2026-08-28.
  - Snapshot: 49 alertas de code scanning, 2 Dependabot e 0 secret scanning; ledger validado por `pnpm test:triagem-seguranca`.
- [x] PR 38 - Endurecer webhooks e endpoints publicos.
  - Integrado no `main` pelo PR GitHub `#160` em 2026-08-28.
- [x] PR 39 - Verificar transporte, TLS e criptografia de dados.
  - Integrado no `main` pelo PR GitHub `#161` em 2026-08-29 (`94235ee`).
  - Removeu `rejectUnauthorized: false` do Postgres e introduziu envelope AES-GCM versionado com key-id, dual-read do formato legado e rotacao documentada.
  - Relatorio: `docs/governance/RELATORIO_SEGURANCA_PR39_2026-08-29.md`.
- [x] PR 40 - Endurecer sessoes, JWT e refresh tokens.
  - Integrado no `main` pelo PR GitHub `#162` em 2026-08-29 (`7d9c5f7`).
  - Valida algoritmo, emissor, audiencia, tipo, tenant, sessao e claims obrigatorias; separa os segredos de access e refresh com falha fechada em staging/producao.
  - Cria `sessoes_usuario` (migration aditiva `1720000001036`, RLS forcada), torna o refresh de uso unico com deteccao de reuso e revogacao de familia, e expoe listagem/encerramento de sessoes proprias.
  - Consequencia operacional: todos os tokens em circulacao deixam de ser aceitos; a reentrada de todos os usuarios faz parte do rollout. Ver `RUNBOOK_PRODUCAO.md`.
  - Relatorio: `docs/governance/RELATORIO_SEGURANCA_PR40_2026-08-29.md`.
- [x] Correcao pos-PR 40 - sessoes e historico de acessos.
  - Corrige o falso erro posterior ao `204`, pagina o historico em cinco acessos e inclui encerramento total e limpeza segura de registros inativos.
  - Preserva sessoes ativas e a trilha imutavel de auditoria.
  - Integrada no `main` pelo PR GitHub `#163` em 2026-08-30 (`31b8d36`).
  - Relatorio: `docs/governance/RELATORIO_CORRECAO_POS_PR40_SESSOES_2026-08-29.md`.
- [x] PR 41 - Implementar MFA e reautenticacao privilegiada.
  - [x] Implementacao e validacao local concluidas em `security/governanca-pr41-mfa-reauth`.
  - [x] TOTP com anti-replay, recovery codes de uso unico, rate limit atomico, reautenticacao curta e auditoria sanitizada.
  - [x] Bypasses por capability/rota cobertos; fluxo BFF/UI validado em desktop e mobile com axe-core.
  - [x] Review, checks e merge humanos pelo PR GitHub `#164` (`f2e6044`).
  - [x] Migration aditiva `1720000001037` aplicada em staging e producao; deploy Render Live, conforme confirmacao operacional do proprietario.
  - Relatorio: `docs/governance/RELATORIO_SEGURANCA_PR41_2026-08-30.md`.
- [x] PR 42 - Provar autorizacao de objeto e funcao contra BOLA/BFLA/IDOR.
  - [x] Implementacao e validacao local concluidas em `security/governanca-pr42-bola-bfla`.
  - [x] Mutacoes humanas de comunicacoes limitadas a carteira do Professional.
  - [x] Troca de papel, desativacao e revogacao de convite revogam refresh tokens e sessoes ativas.
  - [x] Matriz role x capability x recurso e rejeicao de mass assignment cobertas por testes.
  - [x] Review, checks e merge humanos: integrado no `main` pelo PR GitHub `#165`.
  - Relatorio: `docs/governance/RELATORIO_SEGURANCA_PR42_2026-08-30.md`.
- [x] PR 43 - Provar RLS e isolamento multi-tenant integral.
  - [x] Isolamento multi-tenant provado em Postgres real/testcontainers, sem alteracao de codigo de producao.
  - [x] Integrado no `main` pelo PR GitHub `#166` (`40570f280831a404447468bff3d14976ba77f863`).
- [x] PR 44 - Endurecer uploads e storage clinico.
  - [x] Implementacao e validacao local concluidas em `security/governanca-pr44-uploads-storage-clinico`.
  - [x] Corrigido TOCTOU entre inspecao e promocao pendente->confirmado (inspecao passa a ler a copia imutavel, nao o objeto pendente ainda reescrevivel pelo cliente).
  - [x] Validacao real de dimensao/pixels (JPEG/PNG/WEBP) contra decompression bomb, sem adicionar o pacote `image-size` (vulneravel, ja documentado como bloqueio do mobile).
  - [x] Remocao de metadado EXIF/GPS por formato, sem decodificar pixels.
  - [x] Abstracao de inspecao antimalware com mecanismo de referencia (assinatura EICAR) e falha fechada em timeout/erro.
  - [x] Exclusao verificada por HEAD apos DELETE nos dois fluxos de exclusao direta de arquivo.
  - [x] Review, checks e merge humanos pelo PR GitHub `#167` (`c11fee336b85e59f8c52d9ea912d3c70f7d7278c`).
  - Relatorio: `docs/governance/RELATORIO_SEGURANCA_PR44_2026-08-30.md`.
- [x] PR 45 - Endurecer browser, BFF, CSP, CSRF, CORS e cache.
  - [x] Implementacao e validacao local concluidas em `security/governanca-pr45-browser-bff`.
  - [x] CSP bloqueante usa nonce por resposta e remove `unsafe-inline` de scripts sem quebrar o Next em producao.
  - [x] Browser prova XSS, CSRF, CORS, cache e redirect hostil em desktop e mobile.
  - [x] CORS do backend recusa origem opaca, caminho, credencial e HTTP publico em producao.
  - [x] BFF conserva cookies HttpOnly/Secure/SameSite e respostas sensiveis `no-store`.
  - [x] Checks e review/merge humanos pelos PRs GitHub `#168`/`#169` (`8a55e8be7e96128786a79515eefa6dbfbaa1eead`).
  - Relatorio: `docs/governance/RELATORIO_SEGURANCA_PR45_2026-08-30.md`.
- [x] PR 46 - Endurecer OAuth e integracoes externas.
  - [x] Implementacao e validacao local concluidas em `security/governanca-pr46-oauth-integracoes`.
  - [x] State OAuth vinculado ao navegador, assinado, expiravel, atomico e de uso unico.
  - [x] PKCE S256, endpoints canonicos, redirects bloqueados e timeouts para providers.
  - [x] Webhook Google vinculado a canal, recurso, profissional e expiracao.
  - [x] Meta e SMTP falham fechados para configuracao insegura.
  - [x] Checks e review/merge humanos no PR GitHub `#173` (`bfdbf76acf717afd13de52ef02ef2ce990c3557c`).
  - Relatorio: `docs/governance/RELATORIO_SEGURANCA_PR46_2026-08-31.md`.
- [x] PR 47 - Endurecer fluxos de IA e revisao humana.
  - [x] Implementacao e validacao local concluidas em `security/governanca-pr47-ia`.
  - [x] Entradas, saidas e edicao humana com schemas fechados e limites explicitos.
  - [x] Prompt/tool injection sinteticos, exfiltracao, paciente fora do escopo e configuracao parcial rejeitados.
  - [x] URL assinada removida da fronteira, limite agregado por tenant e revisao humana obrigatoria.
  - [x] Checks e review/merge humanos no PR GitHub `#174` (`bc94ae74e8ab65d35c8ec1107a64e71c05a282fb`).
  - Relatorio: `docs/governance/RELATORIO_SEGURANCA_PR47_2026-08-31.md`.
- [x] PR 48 - Auditar e isolar tooling de agentes (`.agents` e `.claude`).
  - [x] Inventario de skills, hooks, scripts, servidores auxiliares e Actions de IA concluido.
  - [x] Skills Google/Gmail/brainstorming e helpers placeholder removidos das duas arvores.
  - [x] Allowlist de skills e executaveis com capacidade minima e SHA-256 criada.
  - [x] Hooks Node portaveis e testes negativos de payload/path/comando implementados.
  - [x] Scanner de secrets passou a incluir `.agents`/`.claude`; gate ligado ao CI.
  - [x] Checks e review/merge humanos no PR GitHub `#175` (`7b42d411b76ce8f4bfb268d495a0330d842fa3b8`).
  - Relatorio: `docs/governance/RELATORIO_SEGURANCA_PR48_2026-08-31.md`.
- [x] PR 49 - Consolidar supply chain, SBOM e politica de dependencias.
  - [x] Implementacao e validacao local concluidas em `security/governanca-pr49-supply-chain-dependencias`.
  - [x] Provado que o pnpm 9.15.9 ignorava `allowBuilds`, `strictDepBuilds`, `minimumReleaseAge`, `trustPolicy` e `blockExoticSubdeps` ja declarados.
  - [x] Package manager unico e exato (`pnpm@11.25.0` com hash) em manifests, CI e Dockerfiles, com gate de divergencia.
  - [x] Instalacao congelada obrigatoria em CI e imagens; lockfile deixou de ser opcional no Docker.
  - [x] Lifecycle script negado por padrao, com decisao explicita por pacote e prova com o pnpm real.
  - [x] Overrides de seguranca migrados para `pnpm-workspace.yaml`, que o pnpm 11 le.
  - [x] Lock Python com grafo transitivo resolvido e hashes; prova negativa de hash adulterado no CI.
  - [x] Ledger de excecoes com owner e prazo, politica de licencas com semantica SPDX e Dependency Review bloqueando critical/high novo.
  - [x] SBOM com prova de reproducao semantica, cobertura por ecossistema e atestado de proveniencia.
  - [x] Alertas Trivy reavaliados: tres imagens corrigidas para usuario non-root e healthcheck; dois CVEs sem patch amarrados ao ledger datado, sem supressao paralela.
  - [x] Gate de Dockerfiles e build/inspecao das tres imagens adicionados ao CI do PR.
  - [x] Checks e review/merge humanos no PR GitHub `#176` (`74c47a3aaa07dc31ad480ac79fca5256c4233d2b`).
  - Relatorio: `docs/governance/RELATORIO_SEGURANCA_PR49_2026-09-01.md`.
  - Norma duravel: `docs/governance/POLITICA_SUPPLY_CHAIN_DEPENDENCIAS.md`.
- [x] PR 50 - Concluir hardening de containers e runtime (digest, capabilities, filesystem gravavel minimo, limites e smoke dos probes sem privilegios extras).
  - [x] Implementacao e validacao concluidas em `security/governanca-pr50-containers-runtime`, sobre o merge do PR 49.
  - [x] As tres bases fixadas por digest imutavel (indice OCI multi-arch), sem `latest` nem tag mutavel.
  - [x] Gate estatico `pnpm test:dockerfiles-runtime` passou a rejeitar base sem digest, `latest`, secret obvio e gerenciador de pacotes no estagio final.
  - [x] Estagio final do runtime Node deixou de instalar pacotes: recebe apenas artefatos.
  - [x] Harness de runtime real no CI (`scripts/harness-runtime-containers.sh`) sobe cada imagem com `--read-only --cap-drop=ALL --security-opt=no-new-privileges` e limites de pids/memoria/cpu.
  - [x] Provados uid efetivo non-root, escrita negada fora do tmpfs, canario de contexto ausente e history sem secret; web e ai-service chegam a `healthy`.
  - [x] Scan e SBOM passaram a cobrir a imagem final, nao apenas o filesystem.
  - [x] Checks e review/merge humanos no PR GitHub `#178` (`0e41bf22321f4427579e39f8ecca5632d7596988`).
  - Fronteira declarada: o boot completo do backend depende de config/provider e fica para o PR 51.
  - Relatorio: `docs/governance/RELATORIO_SEGURANCA_PR50_2026-09-01.md`.
- [~] PR 51 - Aplicar menor privilegio em Render, Neon, Redis e Backblaze.
  - [x] Implementacao e validacao locais concluidas em `security/governanca-pr51-providers-menor-privilegio`.
  - [x] Achado central: o repositorio declarava "papel sem `BYPASSRLS`" em `VARIAVEIS_AMBIENTE.md`, mas as unicas verificacoes de papel viviam em scripts de E2E que nao rodam em producao.
  - [x] Processo real passou a medir `SUPERUSER`, `BYPASSRLS`, pertinencia a role privilegiada e `CREATE` no schema `public` da role de runtime.
  - [x] Pertinencia consultada por `pg_has_role(..., 'MEMBER')`, e nao `'USAGE'`: `BYPASSRLS` nao e herdado, mas fica acessivel por `SET ROLE`.
  - [x] TLS do Redis e HTTPS do endpoint de armazenamento medidos com a mesma regra que a conexao real usa.
  - [x] `nao-verificado` nao conta como aprovacao; nenhum motivo carrega host, credencial ou nome de role, com teste negativo.
  - [x] Relatorio exposto em `GET /operacoes/providers` (SuperAdmin), fora de `/health/detalhado`, que e publico.
  - [x] Norma duravel em `docs/governance/POLITICA_PROVIDERS_MENOR_PRIVILEGIO.md`, com o procedimento de coleta de evidencia.
  - [x] Medicao real dos dois processos de producao em 2026-09-02: `web` (12:24:22) e `worker` (12:05:18), ambos `conforme`; role de runtime sem `SUPERUSER`, sem `BYPASSRLS`, sem pertinencia privilegiada e sem `CREATE` no schema.
  - [x] Falha fechada habilitada em staging e producao apos a medicao: bloqueia qualquer provider `violado` e bloqueia `postgres` diferente de `conforme`.
  - [x] `redis` e `armazenamento` `nao-verificado` nao bloqueiam: provider ausente do processo e estado legitimo, como no `worker` de producao.
  - [x] Merge do PR GitHub `#189` (`43e7ee0`) com a medicao; falha fechada em PR proprio.
  - [x] Merge do PR GitHub `#190` (`894567748aa83bed7cdcba6b1e17df3316fe95a5`) com a falha fechada, em 2026-09-02.
  - [ ] Evidencia redigida dos paineis de Neon, Redis, Backblaze e Render coletada pelo proprietario (secoes 6.2 a 6.6 da norma).
  - Decisao registrada: o controle entrou medindo, pela licao de 2026-08-22 em `docs/agents/LESSONS_LEARNED.md`, e so bloqueou depois da evidencia real.
  - Relatorio: `docs/governance/RELATORIO_SEGURANCA_PR51_2026-09-02.md`.
- [x] PR 52 - Consolidar observabilidade, auditoria e resposta a incidentes. Tres fases no `main` (PRs GitHub `#191`, `#194` e `#195`).
  - Escopo fatiado em tres fases; a fase 1 fecha duas das tres metades do gate minimo. Ver a tabela de fases em `docs/governance/PROGRAMA_HARDENING_SEGURANCA_PRS_36_56.md`.
  - **Fase 1 - cobertura e redacao da trilha** (branch `security/governanca-pr52-auditoria-cobertura`, sobre `8945677`):
    - [x] Achado central: o repositorio declarava trilha de auditoria e nao media a propria cobertura; `metadados` chegava a coluna imutavel sem redacao nenhuma.
    - [x] Quatro vazamentos em claro corrigidos **no call site**: termo de busca de paciente (por `...filtros`), `humor`/`adesaoPlano` do check-in, `motivo` de cancelamento e `hashConteudo` de plano alimentar.
    - [x] Ponto cego do proprio gate fechado no mesmo ciclo (SEC-PR52-013): escrita sem literal a vista era pulada em silencio, e a familia de envoltorios privados de auditoria mantinha as chaves de 14 arquivos fora do inventario. Envoltorios passaram a ser declarados (arquivo, nome, indice do argumento, identificador repassado e justificativa); envoltorio nao declarado reprova o CI.
    - [x] Quatro vazamentos novos, achados quando os call sites dos envoltorios ficaram visiveis: `contato` (telefone WhatsApp do paciente, gravado em claro enquanto o mesmo servico o guarda cifrado -- SEC-PR52-014), `alertaDisparado` (classificacao de risco derivada de `frustracaoScore >= 70` -- SEC-PR52-015), `iconeSvg` (markup livre sem `@MaxLength` -- SEC-PR52-016) e `...dados` espalhado (SEC-PR52-017). Todos corrigidos no call site.
    - [x] Redator de `metadados` como rede de ultima instancia, dominio puro, com excecoes de evidencia nomeadas (`hashIntegridade`, `documentoLegal`) e preservacao de booleano de presenca e de identificador em forma de UUID.
    - [x] Gate de cobertura `pnpm test:redacao-auditoria` importando a funcao real do redator, sem copia paralela do vocabulario; reprova chave descoberta, espalhamento de origem opaca, escrita opaca sem envoltorio declarado, terceiro caminho de escrita e piso de sanidade do extrator.
    - [x] Inventario auditavel por `pnpm audit:redacao-auditoria`: 181 chaves distintas em 148 call sites.
    - [x] 15 acoes novas: ciclo de vida da credencial, negativa de autorizacao, operacao/LGPD e exportacao -- incluindo a exportacao da propria trilha, que antes nao era auditada.
    - [x] Falha de login sem tenant ou usuario resolvido fica fora da trilha, para nao dar a um anonimo escrita ilimitada em tabela imutavel sob RLS.
    - [x] Negativa de autorizacao deduplica por 60 s com o alvo concreto na identidade; `recurso_id` so com UUID canonico, `alvoOpaco` no resto, e nenhum efeito sobre o desfecho HTTP.
    - [x] Falha de gravacao da trilha deixou de ser invisivel: contador monotonico por processo, e so o nome da classe do erro no log.
    - [x] Webhook publico do WhatsApp: falha de assinatura HMAC passou a ser log estruturado com teto por janela; `phone_number_id` e mensagem crua do provedor removidos do log.
    - [x] Gate registrado no job `governanca` do CI e na matriz de confiabilidade (28 referencias criticas).
    - [x] Validacoes locais: backend 174 suites/1537 testes PASS (3 suites e 26 testes SKIPPED por testcontainers, sem Docker local), `typecheck`, `test:redacao-auditoria`, `test:confiabilidade`, `security:secrets`.
    - [x] Checks e review/merge humanos do Pull Request da fase 1 contra `main`: PR GitHub `#191` (`6d389f6`) em 2026-09-03.
  - [x] **Fase 2 - imutabilidade e correlacao**: trigger append-only `enable always` para `UPDATE`/`DELETE`/`TRUNCATE` (migration `1720000001038`; hash-chain e WORM ficaram fora de alcance como EXC-AUD-008), teto para `auth.login.sucesso` com volume colapsado devolvido em `loginsSuprimidos`, `x-request-id` do BFF ao backend e `/health/detalhado` sem mensagem crua do driver Postgres. Integrada no `main` pelo PR GitHub `#194` (`a9c6d59`) em 2026-09-04, com a migration aplicada fora de banda com `neondb_owner`.
  - [x] **Fase 3 - resposta**: alertas sobre o contador de falhas e sobre volume de negativa de autorizacao, runbook de resposta a incidentes, escalonamento, preservacao de evidencia e tabletop sintetico documentado. Integrada no `main` pelo PR GitHub `#195` (`d21eceb`) em 2026-09-04.
    - [x] Achado central: o contador de falhas existia desde a fase 1 e **nada em producao o lia** -- contador nao lido nao e alarme, e a secao 7 da politica descrevia a lacuna e a documentava como resolvida ao mesmo tempo.
    - [x] Os dois alertas ficam atras de `SuperAdmin` no painel `/operacoes`, e nunca em `/health/detalhado`, que e publico; nenhum deles carrega identificador, rota ou alvo, com teste negativo sobre as chaves do payload.
    - [x] Limiar por total desde o boot e por taxa por hora de uptime, e nao por delta entre leituras, que o segundo leitor corromperia.
    - [x] Tabletop sintetico com nove achados, cinco deles corrigidos no proprio runbook dentro da fase; gate `pnpm test:resposta-auditoria` reprova a remocao das proibicoes que sao o controle e o tabletop degradado em exercicio sem achado.
    - [x] Prova por mutacao dos dois lados: seis mutacoes no codigo dos alertas e tres no gate do procedimento, todas reprovadas por algum teste.
    - [ ] Executar o procedimento de teste de alerta em banco descartavel e registrar o resultado sanitizado. Nao bloqueia o merge; ate la o provado e a logica, e nao o caminho operacional.
    - [x] Checks e review/merge humanos do Pull Request da fase 3 contra `main`: PR GitHub `#195` (`d21eceb`).
  - Lacunas declaradas com owner e prazo na secao 10 de `docs/governance/POLITICA_TRILHA_AUDITORIA_E_REDACAO.md` (EXC-AUD-005 a EXC-AUD-014; EXC-AUD-001 fechada na fase 1 e EXC-AUD-002 a 004 na fase 2). As quatro que a fase 2 datou para a fase 3 -- EXC-AUD-006, 007, 009 e 010 -- **nao** foram fechadas por ela: o prazo tinha sido escrito sem conferencia contra o escopo da fase, e as quatro foram redatadas pelo trabalho que as fecha.
  - Relatorios: `docs/governance/RELATORIO_SEGURANCA_PR52_2026-09-02.md`, `docs/governance/RELATORIO_SEGURANCA_PR52_FASE2_2026-09-03.md` e `docs/governance/RELATORIO_SEGURANCA_PR52_FASE3_2026-09-04.md`. Exercicio: `docs/governance/TABLETOP_AUDITORIA_PR52_FASE3_2026-09-04.md`.
  - Norma duravel: `docs/governance/POLITICA_TRILHA_AUDITORIA_E_REDACAO.md`.
- [~] Dividas nomeadas pela fase 2 do PR 52, priorizadas pelo proprietario em 2026-09-04 antes do PR 53.
  - [x] Gate de CI para migration sem declaracao de aplicacao fora de banda. A role de runtime nao tem `CREATE` no schema `public` e o sintoma da omissao so aparece no painel do Render, nunca no CI -- ja aconteceu duas vezes. Integrado no `main` pelo PR GitHub `#196` (`7faf3b1`) em 2026-09-04.
  - [x] Fallback `NEXT_PUBLIC_API_URL` decidindo origem de backend em rota server-side do BFF, em onze rotas de `app/api`. Variavel publica, embarcada no bundle do navegador, mascarando a ausencia de `OCTACLIN_BACKEND_URL`; foi o que deixou o login de staging quebrado enquanto as rotas publicas seguiam respondendo. Integrado no `main` pelo PR GitHub `#197` (`51fa2ec`) em 2026-09-05.
    - [x] Decisao unica em `obterApiUrlBff`, com falha fechada em producao; localhost so fora de producao. `OCTACLIN_BACKEND_URL` passa a ser lida num ponto so do repositorio.
    - [x] `NEXT_PUBLIC_API_URL` removida do codigo: nao estava em `VARIAVEIS_AMBIENTE.md`, em `.env.example`, em compose nem em workflow -- era configuracao invisivel decidindo trafego de servidor.
    - [x] Gate em duas metades: estrutura (nenhuma rota de `app/api` le `process.env`; `NEXT_PUBLIC_*` no servidor so por excecao declarada por nome com justificativa) e comportamento contra o modulo real compilado.
    - [x] Achado do proprio gate na primeira execucao: `obterOrigemPublicaAgenda` encadeava `?.trim()` com `??`, entao `OCTACLIN_WEB_URL` vazia pulava as outras duas variaveis e caia na origem da requisicao -- link de paciente apontando para localhost, que e o que a funcao existe para impedir. Corrigido para `||`.
    - [ ] **Pre-requisito de deploy:** confirmar `OCTACLIN_BACKEND_URL` no servico web de staging e de producao antes de publicar. Sem o fallback, a ausencia derruba tambem as rotas publicas.
    - [x] Checks e review/merge humanos do Pull Request contra `main`: PR GitHub `#197` (`51fa2ec`).
  - [~] Triagem das vulnerabilidades high abertas pelo Dependabot no `main` e dos PRs de bump parados. Entregue em 2026-09-05 na branch `chore/supply-chain-fast-uri-3-1-6`; aguarda checks e review/merge humano.
    - [x] Seis alertas `high`, dois pacotes: `fast-uri` (4 CVEs, backend) e `image-size` (2 CVEs, mobile).
    - [x] `image-size` ja estava triado e aceito: excecao `SC-2026-005` no ledger, sem versao corrigida publicada pelo upstream e com o mobile NO-GO para distribuicao. Ledger relido e `revisadoEm` atualizado.
    - [x] `fast-uri` estava preso pelo **proprio override** `fast-uri@3: 3.1.5`, criado como remediacao no PR 49. Override fixa a versao para todo o grafo, entao o Dependabot nao consegue subir o pacote e o alerta fica aberto sem PR para revisar. Atualizado para `3.1.6` em backend e web.
    - [x] Licao registrada na secao 9 da `docs/governance/POLITICA_SUPPLY_CHAIN_DEPENDENCIAS.md`: toda triagem de vulnerabilidade comeca lendo os `overrides` dos `pnpm-workspace.yaml`.
    - [x] Sete PRs de bump resolvidos em 2026-09-05: `#183`, `#184`, `#185`, `#200`, `#201`, `#202` e `#204` mergeados; `#177` e `#182` fechados com evidencia de que o bump nao era aplicavel; `#180` e `#181` fechados com data de reabertura.
    - [x] **Agendado para 2026-10-28 -- data de LTS do Node 26:** reabrir a migracao de runtime fechada nos PRs `#180` e `#181`. Ate la o Node 26 e Current, e o Node 22 tem seguranca ate 2027-04-30. Nao passar pelo Node 24: ele sai do LTS ativo em 2026-10-20, oito dias antes.
      - O PR de migracao move junto, no mesmo commit: `NODE_VERSION` do CI, `FROM node:<major>` dos dois Dockerfiles, `engines.node` dos quatro manifests e `@types/node`. `pnpm test:versao-node` reprova se algum ficar para tras.
      - Fecha tambem a divergencia declarada de `@types/node` (tipado contra 26, rodando em 22). Baixar os tipos para 22 nao e executavel: `@types/node@22.x` puxa `undici-types@6.21.0`, recusado pelo `trustPolicy: no-downgrade`. A divergencia vence em 2026-10-28 e o gate passa a reprovar.
      - Verificar antes de subir: dependencias nativas (`sharp`, `msgpackr-extract`, `cpu-features`, `unrs-resolver`), compatibilidade do `pnpm@11.25.0`, suites verdes na versao nova e digest de rollback declarado.
      - Feito em 2027-01-01, em PR dedicada: Node 26.15.1 no CI, nas imagens e nos manifests. O Corepack saiu do Node e passou a ser instalado com hash nos Dockerfiles.
- [~] PR 53 - Provar backup, restore, RPO/RTO e resiliencia a ransomware.
  - [x] RPO de 24 horas e RTO do restore do banco de 30 minutos definidos e testados como contrato.
  - [x] Manifesto dinamico compara migrations, tabelas publicas e todas as tabelas `tenant_id` com RLS/`FORCE`/policy completa.
  - [x] Separacao de banco/role, checksum, cifragem, retencao e procedimento de falha documentados em `RUNBOOK_RECUPERACAO_RANSOMWARE.md`.
  - [x] Gate externo: execucao `34286684698` PASS no banco dedicado confirmado, com restore mais validacao em 124 segundos e idade do snapshot de aproximadamente 152 segundos.
  - [ ] Object Lock COMPLIANCE no bucket: nao comprovado; permanece excecao aberta ate decisao irreversivel de infraestrutura e custo.
  - [x] Checks, review e merge humanos: PR GitHub `#216`, merge `6fe17ae`, com CI e CodeQL pos-merge verdes.
- [x] PR 54 - Executar DAST, fuzzing e pentest interno em staging isolado.
  - [x] Regras de engajamento restringem o teste ao runner e aos recursos descartaveis.
  - [x] ZAP Baseline passivo `2.17.0` fixado por digest e sem publicacao do relatorio bruto.
  - [x] Probes cobrem auth, BFLA, BOLA, mass assignment, parser, limites, upload, webhook e rate limit em 26/30 requisicoes seriais.
  - [x] Ledger de falso positivo exige cobertura de todos os caminhos, evidencia, owner e prazo.
  - [x] Workflow executado em staging descartavel; repeticao remota
    `35108404379` passou com migrations, isolamento de dois tenants/RLS,
    jornadas, ZAP, onboarding e teardown Neon.
  - [x] Nenhum P0/P1 permaneceu no candidato exercitado; checks/review/merge
    humanos concluidos pelo PR GitHub `#222`, merge `804e0bb`.
- [~] PR 55 - Concluir pentest independente, reteste e GO/NO-GO.
  - [x] Pacote interno de engajamento define independencia, pre-condicoes,
    escopo, proibicoes, parada, evidencia e cadeia de custodia em
    `docs/governance/PACOTE_ENGAJAMENTO_PENTEST_PR55.md`.
  - [x] Fluxo de remediacao/reteste e matriz fail-closed de GO/NO-GO de
    seguranca para venda publica definidos; pacote documental nao conta como
    teste executado nem adiciona bloqueador a Fase 262.
  - [~] Contratacao e execucao externas adiadas pelo proprietario em 2026-09-17
    para evitar custo neste momento; o adiamento preserva todos os gates abaixo
    como pendentes e nao equivale a aceite de risco ou `PASS`.
  - [ ] Resolver ou aceitar formalmente a pendencia externa do PR 54 que afete
    a validade do ensaio.
  - [ ] Selecionar profissional independente e aprovar contrato, retencao,
    descarte, alvo, janela, origens, limites e contatos em canal privado.
  - [ ] Provar que staging nao compartilha dados, recursos ou credenciais com
    producao e que integracoes/egress usam somente sandbox ou sinks autorizados.
  - [ ] Executar o pentest somente em staging isolado e sintetico e preservar
    relatorio bruto/PoCs fora do repositorio publico.
  - [ ] Remediar achados bloqueadores e obter reteste independente em `PASS`.
  - [ ] Registrar resumo sanitizado, hashes de custodia, riscos residuais e
    decisao humana de GO/NO-GO de seguranca para venda publica.
- [ ] PR 56 - Aplicar MASVS/MASTG antes de distribuir o mobile.

Fonte canonica de escopo, gates e skills do Claude Code:
`docs/governance/PROGRAMA_HARDENING_SEGURANCA_PRS_36_56.md`.

- [x] Fechamento operacional da Fase 265 - prioridade de acompanhamento
  explicavel.
  - [x] Correcao de robustez integrada pelo PR GitHub `#265` (`98e6a47`).
  - [x] Consulta de policies do runbook corrigida pelo PR GitHub `#266`
    (`837aabc`).
  - [x] Remocao do override corrigida no backend e na UI pelo PR GitHub `#267`
    (`9fe1936`), com regressao automatizada e pipeline pos-merge verde.
  - [x] Migrations `1046` e `1047` aplicadas fora de banda primeiro em staging
    e depois em producao, sempre com role owner confirmada e verificacao antes
    e depois por `migration:show`.
  - [x] Em producao, RLS/FORCE RLS, policies por tenant e constraint completa
    do override verificadas; `/health/pronto` recuperado para HTTP 200 com 60
    migrations registradas.
  - [x] Smoke autenticado com conta e paciente sinteticos: criar override,
    remover, manter a tela responsiva e confirmar a remocao depois do reload.
  - [~] `/health/detalhado` permanece degradado somente pelo ClamAV nao
    provisionado; a issue GitHub `#234` continua aberta e este debito nao foi
    convertido em `PASS` pela conclusao da fase.

A Onda 3 do audit de produto (devolver tempo ao profissional) esta
**completa**: PB-13 -> PB-14 -> PB-15 -> PB-23 -> PB-16 -> PB-25. O PB-13
foi entregue pela Fase 269 (PR `#277`, merge `4e36bda`), o PB-14 pela Fase
270 (PR `#278`, merge `4c896b0`), e os quatro itens restantes -- PB-15
(Fase 271), PB-23 (Fase 272), PB-16 (Fase 273) e PB-25 (Fase 274) --
entraram juntos pelo PR `#303` (branch `claude/jolly-turing-1eup7k`, merge
`65459c8` em `main` em 2026-09-22, 21/21 check runs verdes incluindo "Demo
local smoke" na primeira tentativa, merge humano confirmado via GitHub). A
Onda 2 (PB-01 -> PB-02 -> PB-03 -> PB-05) tambem esta completa.

A Onda 4 do audit de produto (estrutura -- PB-10, PB-17, PB-18, PB-19,
PB-24) comecou em 2026-09-22, com a ordem confirmada pelo proprietario:
**PB-24 -> PB-18 -> PB-19 -> PB-17 -> PB-10**. PB-24 primeiro por ser o
mais mecanico (sem decisao de produto pendente) e por fechar o gap ja
registrado tres vezes nas Fases 271/273/274 ("desde o ultimo encontro"
aproximado por data civil, sem vinculo formal de consulta); PB-18 e PB-19
entram juntos por formarem o par de agenda; PB-17 depois, por tocar
interpretacao de exame (risco medio); PB-10 por ultimo, por exigir decisao
de produto/privacidade sobre quais campos saem do blob cifrado. Toda a
onda exige migration: cada fase entrega a migration aditiva na propria PR,
mas a aplicacao fora de banda em staging/producao com role owner fica com
o proprietario. Escopo confirmado do PB-24: vinculo `consulta_id` opcional
nas quatro entidades clinicas (evolucao, avaliacao antropometrica, conduta
terapeutica, exame laboratorial), com seletor opcional "Vincular a
consulta" nas telas de criacao, sem introduzir conceito novo de "consulta
em andamento". Plano e limites em `docs/history/phases/PLANO_FASE_275.md`.

PB-24 (Fase 275, vinculo `consulta_id`), primeiro item da Onda 4, esta
**concluido**: migration aditiva (coluna nullable + indice parcial por
tenant) nas quatro tabelas, validacao "mesmo tenant, mesmo paciente"
isolada em `resolverConsultaOpcional` (404, nao 403, para consulta fora
do escopo), rota nova `GET /pacientes/:id/consultas-recentes` e o
seletor opcional "Vincular a consulta" reutilizado nas quatro telas de
criacao. Integrado pelo PR `#305` (branch `feat/fase275-vinculo-consulta-id`,
merge `e92c0ec` em `main` em 2026-09-22, checks verdes: OctaClin CI,
Semgrep, CodeQL, Trivy e Dependency Review; merge humano confirmado via
GitHub). Aplicacao fora de banda da migration em staging/producao com role
owner continua pendente com o proprietario. Ver
`docs/history/phases/PLANO_FASE_275.md` para o detalhamento.

PB-18 (Fase 276, expediente por profissional e tipos de atendimento),
segundo item da Onda 4, foi implementado em 2026-09-23: migration aditiva
com duas tabelas novas (`tipos_atendimento`, `expedientes_profissionais`)
e uma coluna opcional em `agenda_links_publicos`, seguindo as duas
decisoes do proprietario -- tipo de atendimento com duracao propria
entrou no escopo (fonte reutilizavel da duracao do link publico, sem
tela nova de selecao pelo paciente, ja que continua existindo um unico
link ativo por profissional); a restricao de horario vale so para o
agendamento publico, sem mudanca na criacao manual de consulta pela
equipe interna. Integrado pelo PR `#307` (branch
`feat/fase276-expediente-tipos-atendimento`, merge `59a1cf6` em `main`
em 2026-09-23; checks verdes: Semgrep, CodeQL, Trivy, Dependency Review;
"OctaClin CI" agregado ficou vermelho so pelo job "Governanca de
repositorio" -- causa `SQ-2026-004` do inventario de seguranca com
`revisarEm` vencido por data civil, falha pre-existente reproduzida
identicamente na `main` sem nenhuma mudanca desta PR, nao coberta por
esta fase -- merge humano confirmado via GitHub aceitando essa falha
pre-existente e sem relacao). Aplicacao fora de banda da migration em
staging/producao com role owner continua pendente com o proprietario.
Ver `docs/history/phases/PLANO_FASE_276.md` para o detalhamento.

- [x] PB-19 (Fase 277, recorrencia e duplicacao de consulta), terceiro item da
Onda 4, foi implementado em 2026-09-23 na branch
`feat/fase277-recorrencia-duplicacao-consulta`: migration aditiva com a
tabela nova `agenda_recorrencias` e coluna opcional `recorrencia_id` em
`agenda_consultas`, seguindo as quatro decisoes do proprietario -- serie
semanal ou diaria, encerrando por numero de ocorrencias (2-52) ou por
data-fim; criacao best-effort (ocorrencias com conflito de horario sao
puladas e reportadas, sem abortar a serie inteira); botao avulso
"Duplicar consulta" incluido no escopo; sem checagem de expediente nas
ocorrencias da serie, mesmo comportamento da criacao manual hoje. O
desenho reaproveita `ServicoAgenda.criarConsulta` como primitiva por
ocorrencia, criada em loop sequencial (protegido pelo mesmo advisory
lock por profissional ja existente), em vez de duplicar a logica de
validacao/integracoes. Durante a implementacao foi descoberto e
corrigido um bug pre-existente da Fase 276: `ExpedienteProfissionalOrm`
e `TipoAtendimentoOrm` estavam registrados no modulo Nest mas ausentes
do `entities[]` usado pelo DataSource real (`opcoes-typeorm.ts`), o que
quebraria em producao no primeiro acesso a expediente ou tipos de
atendimento; adicionado teste de regressao generico
(`opcoes-typeorm.entidades.spec.ts`) para essa classe de falha. Migration
foi incluida na PR `#309`, integrada em `main` pelo merge `792fe400` em
2026-09-23. Checks de backend, web, mobile, IA, imagens, CodeQL, Semgrep,
Trivy, Dependency Review, Rollout seguro, Operacao de lancamento e Demo
local smoke passaram; o check agregado `OctaClin CI` falhou somente pelo job
`Governanca de repositorio`, que falhou em
`pnpm test:inventario-security-quality` porque `SQ-2026-004` venceu
`revisarEm`; `Provenance do SBOM` ficou `SKIPPED`. Merge humano confirmado.
Aplicacao fora de banda das migrations `1051` a `1053` pendia na data do
fechamento; o proprietario informou em 2026-09-24 que as tres foram aplicadas
em staging e producao (sem consulta direta aos bancos nesta reconciliacao). Ver
`docs/history/phases/PLANO_FASE_277.md` para o detalhamento.

PB-17 (Fase 278) foi integrado em `main` pelo PR `#313` (merge `cb7c7bd`).
PB-10 (Fase 279) e o ultimo item da Onda 4 e esta em implementacao na branch
`feat/fase279-busca-protegida-perfil`, com decisao confirmada de filtros exatos
protegidos por tenant. Migration e backfill serao aplicados fora de banda apos
confirmacao do alvo e da role owner; ver `docs/history/phases/PLANO_FASE_279.md`.

Reconciliação em 2026-09-27: PB-10 foi integrado em `main` pelo PR `#314`
(merge `93ac0a8`), fechando a Onda 4 no código; aplicação fora de banda da
migration e do backfill não foi verificada nesta reconciliação. PB-26, PB-27
e PB-21 foram integrados pelos PRs `#315`, `#316` e `#317`. PB-29 foi
integrado na Fase 283 pelo PR `#319`. PB-22 foi integrado na Fase 284 pelo
PR `#320`; PB-20 foi integrado na Fase 285 pelo PR `#321`. A Fase 286 trata
modelos clínicos para antropometria/alta e IMC calculado, integrada pelo PR #322. A Fase 287 trata a tarefa de revisão de perfil. Os demais gaps da
auditoria estão ordenados na seção 15 de
`docs/product/OCTACLIN_PRODUCT_FEATURE_AUDIT.md`.

- [x] Fase 275 - PB-24, vinculo opcional de consulta nas entidades clinicas;
  integrado pelo PR `#305`. Aplicacao fora de banda segue seu runbook.
- [x] Fase 276 - PB-18, expediente e tipos de atendimento;
  integrado pelo PR `#307`.
- [x] Fase 277 - PB-19, recorrencia e duplicacao de consultas;
  integrado pelo PR `#309`.
- [x] Fase 278 - PB-17, catalogo de marcadores laboratoriais;
  integrado pelo PR `#313`.
- [x] Fase 279 - PB-10, filtros exatos protegidos de perfil;
  integrado pelo PR `#314`. Migration e backfill fora de banda nao foram
  verificados nesta reconciliacao.
- [x] Fase 280 - PB-26, painel de operacao da clinica integrado pelo PR #315
  (merge `704adb0`, confirmado via GitHub). Plano, formulas, rollback e gates em
  `docs/history/phases/PLANO_FASE_280.md`.
- [x] Fase 281 - PB-27: auditoria do proprio tenant integrada pelo PR #316
  (merge `01817ae`, confirmado no GitHub). `Provenance do SBOM` foi `SKIPPED`.
- [x] Fase 282 - PB-21: acoes em massa na lista de pacientes integradas pelo
  PR #317 (merge `a7274be`, 2026-09-26). CI: 19 checks `SUCCESS`;
  `Provenance do SBOM` `SKIPPED`. Validacoes locais e evidencias da entrega
  em `docs/history/phases/PLANO_FASE_282.md`.
- [x] Fase 283 - PB-29: guia profissional de configuração inicial baseado nos
  dados existentes, com etapas opcionais persistentes e modelos iniciais nos
  fluxos editáveis já disponíveis. Integrado pelo PR #319 (merge `19ade15`).
  Escopo e aceite em
  `docs/history/phases/PLANO_FASE_283.md`.
- [x] Fase 284 - PB-22: biblioteca inicial de e-mails genéricos no
  provisionamento do tenant, instalação idempotente para clínicas existentes,
  edição e prévia com dados fictícios. Integrado pelo PR #320 (merge
  `af839c5`); `Provenance do SBOM` `SKIPPED`. Escopo e gates em
  `docs/history/phases/PLANO_FASE_284.md`.
- [x] Fase 285 - PB-20: comparação manual de duas imagens do mesmo protocolo,
  com URL assinada curta, autorização clínica e prazo de retenção. Integrado
  pelo PR #321 (merge `01d6bf1`). Escopo e limites em
  `docs/history/phases/PLANO_FASE_285.md`.
- [x] Fase 286 - modelos clínicos para observações antropométricas e relatório
  de alta; IMC derivado de peso/altura e contexto da mesma consulta.
  Integrada pelo PR #322 (merge `c92f246`).
  Gestantes e menores de 20 anos requerem critérios próprios em fases futuras.
  Plano em `docs/history/phases/PLANO_FASE_286.md`.
- [x] Fase 287 - tarefa automática na próxima revisão do perfil, com
  reconciliação idempotente e opt-in das datas preexistentes. Integrada pelo
  PR #323 (merge `511ec37`). O backfill não tem evidência de execução em staging ou produção. Plano em
  `docs/history/phases/PLANO_FASE_287.md`.
- [x] Fase 288 - fila paginada e leitura individual de resposta de formulário
  antes da conclusão da revisão, com síntese factual sem IA e controle por tenant.
  Integrada pelo PR #324 (merge `8fc2ffe`); `Provenance do SBOM` ficou `SKIPPED`.
  Plano em `docs/history/phases/PLANO_FASE_288.md`.
- [x] Fase 289 - avisar o paciente no portal ao publicar um plano alimentar e
  encaminhar por um único canal externo permitido quando aplicável. Integrada
  pelo PR #343 (merge `81247c7`); checks aplicáveis `SUCCESS`, `Provenance do
  SBOM` `SKIPPED`; sem execução externa. Plano em
  `docs/history/phases/PLANO_FASE_289.md`.
- [x] Fase 290 - lembrar materiais educativos não visualizados após 72 horas e
  repetir a cada 72 horas até a leitura, sem alcançar envios anteriores à
  ativação. Integrada pelo PR #344 (merge `dd70ca2`); migration aditiva 1056
  sem backfill. O proprietário relatou aplicação em staging e produção; sem
  prova direta nesta reconciliação. Plano em
  `docs/history/phases/PLANO_FASE_290.md`.
- [x] Fase 291 - calendário configurável de até 30 follow-ups por consulta,
  com padrão por clínica, ajuste por consulta, cadências mensal/quinzenal/
  semanal/diária e horários relativos em dias/horas/minutos. O lembrete de 24h
  passa ao calendário no cutover por tenant. Integrada pelo PR #345 (merge
  `78da9188`); checks aplicáveis passaram, com `Provenance do SBOM` `SKIPPED`.
  O proprietário relata aplicação das migrations em staging e produção e
  funcionamento após rebuild no Render; sem prova direta nesta reconciliação.
  Escopo e gates em `docs/history/phases/PLANO_FASE_291.md`.
- [x] Fase 292 - reagendamento proativo após falta: decisão humana em modal
  na agenda e no painel; uma mensagem em canal autorizado após aprovação,
  dentro da janela do paciente e até 7 dias do término da consulta perdida. A fila permanece
  disponível após fechar o modal. Faltas em 90 dias aparecem como indicador
  factual e ordenam a fila sem sobrescrever `score_risco`. Sem migration nova.
  Integrada pelo PR #346 (merge `9ce6b4e4`); 19 checks `SUCCESS` e três
  `SKIPPED` (`Provenance do SBOM`, `Mobile Expo`, `AI FastAPI`). Deploy e envio
  externo não verificados. Plano em `docs/history/phases/PLANO_FASE_292.md`.
- [x] Fase 293 - alerta interno de conduta terapêutica vencendo: versão
  publicada e não descartada, conduta e paciente ativos, validade de hoje até
  sete dias civis no fuso clínico. Alerta vencido existente continua exclusivo
  para datas anteriores a hoje. Ocultação por usuário por 24h, com revalidação
  de tenant/profissional/versão; sem migration nem contato com paciente.
  Integrada pelo PR #347 (merge `464b281b`): 19 checks `SUCCESS`, três
  `SKIPPED`; sem prova direta de produção. Plano em
  `docs/history/phases/PLANO_FASE_293.md`.
- [x] Fase 294 - simulação de retorno para paciente sem consulta futura,
  sugestão factual pela mediana de até três intervalos concluídos, data ajustável
  somente na interface interna e contato em lote após aprovação humana. Reuso
  de canal/template de recall, com e-mail inicial instalável; trava comum de 30 dias, revalidação de consulta,
  consentimento e janela antes da entrega. Integrada pelo PR #348 (merge
  `41873fe6`, 2026-09-30); sem prova de operação externa nesta reconciliação.
  Sem migration. Plano em `docs/history/phases/PLANO_FASE_294.md`.
- [x] Fase 295 / PB-28 - resposta bidirecional do paciente no portal seguro, atribuída ao profissional
  responsável; SLA corrido com padrão de 24h e configuração por clínica de 1–168h; vencidas destacadas
  na fila interna paginada de Comunicações com filtros de status/atraso, sem contato externo. Limite de
  cinco mensagens por paciente a cada dez minutos. Inclui cifragem, tenant/RLS, exportação e retenção LGPD. Integrada pelo PR #349
  (merge `a54e52c9`). Não há prova direta de produção nesta reconciliação.
  Plano em `docs/history/phases/PLANO_FASE_295.md`.
- [x] Fase 296 - revisão humana do registro de hábitos e lembretes próprios de plano e tarefa.
  A clínica ativa e configura a cadência; padrão desligado, sem recuperação retroativa. Aviso genérico
  cifrado no portal e, quando permitido, um canal externo com revalidação da origem e preferências.
  Integrada pelo PR #353 (merge `ccd1c0bb`). O proprietário informou que a
  migration aditiva 1059 foi aplicada; ambiente, role e prova PostgreSQL/RLS
  não foram verificados nesta reconciliação.
  Plano em `docs/history/phases/PLANO_FASE_296.md`.
- [x] Fase 297 - kit inicial para clínicas novas: estruturas de refeições sem
  alimentos no editor e materiais genéricos na biblioteca, instalados na mesma
  transação do provisionamento. Cópias editáveis preservam materiais enviados.
  O editor exige alimentos para salvar; o profissional completa e revisa o
  conteúdo antes de criar um modelo ou plano.
  Sem carga de alimentos, envio automático ou migration nova. Integrada pelo
  PR #355 (merge `4f51b0ac`); sem verificação direta de produção neste ciclo.
  Plano em `docs/history/phases/PLANO_FASE_297.md`.
- [x] Fase 298 - edição de modelos com histórico cifrado imutável, consulta e
  restauração como nova revisão. Integrada pelo PR #356 (merge `b00151ae`);
  o proprietário informou a aplicação da migration 1060, sem confirmação direta
  do ambiente/banco nesta reconciliação. Plano em
  `docs/history/phases/PLANO_FASE_298.md`.
- [x] Fase 299 - catálogo multifonte USDA FoodData Central offline e IBGE POF
  2008–2009 local, mantendo TACO e sem TBCA. Conversores independentes, busca com
  origem/versionamento visíveis, dados originais/metadados preservados, cargas
  versionadas/idempotentes e migration 1061 para oito casas decimais.
  Integrada pelo PR #357 (merge `9052b8ba`). O proprietário informou aplicação
  da migration 1061 e das cargas em staging e produção; sem verificação direta
  dos bancos nesta reconciliação.
  Plano em `docs/history/phases/PLANO_FASE_299.md`.
- [x] Fase 300 - prioridade de acompanhamento calculada nas filas, filtros e
  painel da clínica, com estado explícito de apuração pendente no prontuário.
  O campo manual permanece somente no contrato legado de paciente e deixa de
  orientar decisões operacionais. API pública sem prioridade. Sem migration;
  integrada pelo PR #358 (merge `c60c82ed`, confirmado no GitHub em 2026-10-01).
  Plano em `docs/history/phases/PLANO_FASE_300.md`.
- [x] Fase 301 - indicadores factuais de consultas concluídas, taxa de conclusão,
  faltas, cancelamentos, carga e ocupação por profissional no painel do cliente.
  Sem ranking ou inferência de qualidade clínica; escopo tenant existente.
  Integrada pelo PR #359 (merge `bd0f1d6b`, confirmado no GitHub em
  2026-10-01). Plano em `docs/history/phases/PLANO_FASE_301.md`.
- [x] Fase 302 - autosserviço LGPD da própria clínica, com triagem pelo
  gestor `Client`, decisão final pelo SuperAdmin, descrição cifrada e
  isolamento por tenant. Integrada pelo PR #360; migration 1062 aplicada e
  validada em staging e produção conforme relato do proprietário, sem consulta
  direta aos bancos neste ciclo. Plano em
  `docs/history/phases/PLANO_FASE_302.md`.
- [x] Fase 303 - integrações para profissionais, com concessões diretas e
  granulares do gestor para escopos API e eventos webhook, credenciais
  vinculadas ao titular, carteira atual do profissional, auditoria e
  autorização de backend. Integrada pelo PR #361 (merge `02acd66c`);
  migration 1063 aplicada e validada em staging e produção conforme relato do
  proprietário; não houve consulta direta aos bancos neste ciclo.
  Plano em `docs/history/phases/PLANO_FASE_303.md`.
- [x] Fase 304 - leitura longitudinal factual de adesão e substituições, com
  consulta à versão histórica do plano no fluxo profissional. Integrada pelo
  PR #362 (merge `13a250c8`); sem migration nova. Plano em
  `docs/history/phases/PLANO_FASE_304.md`.
- [x] Fase 305 - visão conjunta de questionários e antropometria, com datas,
  unidades, versões e dados ausentes explícitos. Integrada pelo PR #379
  (merge `32c2aa5b`); checks obrigatórios passaram e `Provenance do SBOM`
  ficou `SKIPPED`. Sem migration. Plano em
  `docs/history/phases/PLANO_FASE_305.md`.
- [x] Fase 306 - intervalo de retorno, ausência de próxima consulta, faltas
  por horário e tempo de resposta a formulários, sem previsão clínica automática.
  Integrada pelo PR #383 (merge `104a1546`); código incluído no CI principal
  aprovado da integração 307, sem alterar o run histórico da 306.
  Plano em `docs/history/phases/PLANO_FASE_306.md`.
- [x] Fase 307 - progresso do paciente além do peso, com métricas/metas
  compartilhadas explicitamente pelo profissional. Integrada pelo PR #384
  (`04e66efc`), CI principal `37971450248` aprovado. Migration 1064 integrada;
  aplicação operacional não verificada neste ciclo.
  Plano e gaps em `docs/history/phases/PLANO_FASE_307.md`.
- [x] Fase 308 - exames fora da faixa no resumo clínico, consumindo PB-17.
  Integrada pelo PR #385 (`1dec202f`), confirmado no GitHub. Sem migration nova
  ou aceite de produção; CI e scanners pós-merge concluídos com sucesso. Plano e
  evidências históricas em `docs/history/phases/PLANO_FASE_308.md`.
- [x] Fase 309 - preferências individuais de notificação interna e digest.
  Integrada pelo PR #386 (`34d186ec`), CI principal pós-merge aprovado.
  Migration 1065 integrada; aplicação operacional não consultada neste ciclo.
  Plano histórico em `docs/history/phases/PLANO_FASE_309.md`.
- [x] Fase 310 - categorias e entrega explícita de receitas revisadas no portal,
  avisos genéricos e opt-in específico. Integrada pelo PR #388 (`eb7f2aad`);
  CI de PR aprovado, incluindo Demo local smoke/Testcontainers; CI principal
  pós-merge concluído com sucesso. Aplicação operacional da 1066 não consultada.
- [x] Fase 311 - instalação selecionável/incremental do kit por Client/SuperAdmin
  e conferência somente leitura de quatro bases do catálogo no onboarding.
  PR #389 integrado (`f5f9ba84`), CI de PR e principal pós-merge SUCCESS.
  Plano `docs/history/phases/PLANO_FASE_311.md`; revisão R4 não comprovada.
- [x] Fase 312 - encaminhamento integrado pelo PR #390 (`774cf34f`); CI final
  e pós-merge SUCCESS. Aplicação/validação da 1067 informada pelo proprietário
  em staging/produção, sem consulta direta. Atestados aguardam validação jurídica.
  Gates residuais em `tasks/todo-fase-312.md`, handoff `tasks/plan-fase-312.md`.
- [x] Fase 313 - integrada pelo PR #391 (`f8c5ab66`); CI final e pós-merge
  SUCCESS. Aplicação/validação externa da 1068 e revisão independente não
  confirmadas; não representam aceite operacional. `tasks/todo-fase-313.md`.
- [~] Fase 314 - entrega factual integrada pela PR #394 (`c77c4520`), CI pós-merge
  `38179801575` SUCCESS. G02/CL-01–10 ratificados REV9; seis métodos adultos desde
  18 anos integrados. Classificadores seguem bloqueados por G01/direitos. A entrega
  factual não está liberada: revisão R4 independente, vínculo e testes operacionais
  por ambiente e autorização de liberação pendentes. Não inferir deploy/aplicação
  externa da integração. Contrato `docs/product/LIBERACAO_FACTUAL_FASE_314_REV14.md`.
- [~] Fase 315 - retirada compatível de `score_risco` integrada pela PR #395
  (`a84921fb`). PATCH legado validado e ignorado sem persistir; respostas/CSV omitem
  o campo; coluna e histórico preservados. Backend, RLS descartável, smoke BFF e
  regressões focadas passaram conforme evidência da PR. `test:authz` ficou parcial;
  CI remoto e revisão R4 independente não foram reconfirmados nesta atualização.
  Sem migration externa. Handoff `tasks/plan-fase-315.md`, checklist
  `tasks/todo-fase-315.md`.
- [~] Fase316 - **stand-by** por decisão do proprietário em2026-10-12;
  pesquisa local preservada em worktree própria, sem incluir artefatos nesta branch.
  PB-30: extração assistida de exame com revisão humana,
  condicionada aos gates jurídico, privacidade, provider e antimalware.
- [x] Fase317 - implementação integrada405/407; CI main38324741937 PASS
  reconfirmado em2026-10-13. Correções de contexto/retorno e timezone integradas;
  liberação global ainda pendente do preflight do processo/providers. Aceites e
  autorização já recebidos; não habilitar flags pela fase318.
- [~] Fase 318 - implementação técnica integrada pelas PRs #408 e #410
  (`4aeb5297`, `bd4e436b`); BYOK individual e piloto sintético isolado no console.
  O proprietário informou migration 1071 validada em staging e produção. O piloto
  continua bloqueado: G01/G02/G05 pendentes, grant/flag não aplicados, catálogo
  clínico vazio; sem chamadas pagas ou pacientes reais. Revisão clínica humana,
  contratual e operacional necessária antes de qualquer uso assistencial. CI da
  PR410 não foi revalidado nesta atualização. Plano `tasks/plan-fase-318.md`,
  `tasks/todo-fase-318.md` e ledger `docs/history/phases/reviews/fase-318/PILOTO_SINTETICO_EXECUCAO.md`.
- [x] Fase 319 - pesquisa técnica encerrada com NO-GO para implementar busca
  semântica E5/MiniLM. V4: BM25/E5 NDCG@10 0,945 (ganho 0,000); MiniLM 0,905
  (−0,040); E5 regrediu em q-021. G01/G02/G03 BLOCKED, G04 SKIPPED, G05
  BLOCKED/não executado; T05–T10 não iniciadas. Artefatos v3/v4 preservados em
  `research/fase319/`; plano em `docs/history/phases/PLANO_FASE_319.md`.
- [x] Fase 320 - decisão desta rodada: NO-GO para ingestão/uso da TBCA por não
  haver autorização de direitos. Nenhum registro foi importado; catálogo permanece
  TACO/USDA/IBGE. Reabrir somente após autorização escrita e revisão de direitos.
  Handoff formal e primeira atividade pós-320 (FND02/Onda 0) reunidos nesta PR.
- [~] Fase 321 - frente FOOD06 (restrições clínicas, cenários M12 e ciclo de vida
  da ficha), registrada como fase canônica em 2026-12-14. O trabalho segue por
  frentes nomeadas (P1–P4, M12, CV-02, R4-691), não por novas fases numeradas;
  estado vigente em `STATUS_ATUAL_PROJETO.md`. Flags desligadas; ativação
  bloqueada por ATV-1..9; sem migration externa, deploy ou ativação por esta fase.

### Ondas pós-320 — reconciliação de 2026-10-15

- [x] FND02 — integrada pela PR #411; primitive compartilhada de proteção
  contra saída com alterações não salvas.
- [x] PA01 — integrada pela PR #414, main `2d2edcf`; arraste de refeições
  com setas/teclado e salvamento existentes. Sem migration.
- [x] PA02 — integrada pelas PRs #415/#416, main `5b47fb1`. D01–D03
  confirmadas; cópia profunda, origem salva revalidada e colagem não destrutiva.
  Dois P2 corrigidos com RED/GREEN e revisão cruzada; relatório
  `docs/governance/REVISAO_R4_PA02_PR415_2026-10-14.md`. Cinco workflows do HEAD
  corretivo `38c3596` SUCCESS; todos os jobs do CI `38583138559` SUCCESS.
  Handoff `tasks/plan-pos-320-pa02.md`; sem migration nova.
- [x] PA03 — integrada pela PR #417, main `6f0be7d`, conteúdo idêntico ao HEAD
  aprovado a013555. Cabeçalhos/subtotais parciais e recolhimento no editor;
  revisão R4 corrigiu overflow RED/GREEN. Cinco workflows e dez jobs do CI
  38608333870 SUCCESS. Sem nova API/schema/migration; relatório
  `docs/governance/REVISAO_R4_PA03_2026-10-14.md` e checklist
  `tasks/todo-pos-320-pa03.md`. Não inferir publicação pelo merge.
- [x] PA04 — integrada pela PR #418, main `64f54b88`, conteúdo idêntico ao
  HEAD aprovado `37d7979`. Checks aplicáveis PASS no CI `38625821164`, incluindo
  PostgreSQL/RLS descartável, Backend, Web, Demo e PR Gate; scanners PASS.
  SBOM provenance SKIPPED. Falha PG local por ENOSPC preservada no histórico,
  prova CI fechou o gate. Sem migration; merge não comprova deploy.
  Plano/checklist `tasks/plan-pos-320-pa04.md`/`tasks/todo-pos-320-pa04.md`.
- [x] PA05 — integrada pela PR #419, merge `eae74b1e`, árvore idêntica ao HEAD
  aprovado `9e12271b`. CI `38656591697` e checks aplicáveis PASS, inclusive
  Backend, Web, PostgreSQL/RLS, Demo e PR Gate; scanners SUCCESS, SBOM provenance
  SKIPPED. Preferências cifradas por versão, CAS, clone/hash/projeção; revisão
  R4 estática independente PASS após quatro correções RED/GREEN. Aplicação
  externa da1072/deploy não verificados nesta análise. Handoff `tasks/plan-pos-320-pa05.md`, evidências
  `docs/governance/EVIDENCIAS_PA05_BACKEND_2026-10-14.md` e
  `docs/governance/REVISAO_R4_PA05_2026-10-14.md`.
- [x] PA06 — três entregas integradas: #420 autosave/rascunho parcial,
  #421 ativação/portal plural, #422 cálculo combinado/micros (`62a50104`).
  CI final run38934810307, HEAD `5eac6eab`, SUCCESS; scanners SUCCESS;
  SBOM provenance SKIPPED. Revisão por outro agente fechou cinco achados e uma
  borda adicional com RED/GREEN; não equivale a revisão humana/clínica.
  D01–D13 preservadas; TACO v2 preparada em banco descartável, carga externa
  separada. IBGE vitamina D sem mapping habilitado até comprovação; sem TBCA/IDR/UL.
  Migrations/deploy externos não inferidos do merge. Evidências:
  `docs/governance/EVIDENCIAS_PA06_CALCULO_2026-10-16.md`; plano/checklist
  `tasks/plan-pos-320-pa06-calculo.md` e `tasks/todo-pos-320-pa06.md`.
- [x] PA07 — integrada pela PR #423, merge `d36b12e7`, confirmado em
  2026-10-17. CI38975905269 do HEAD `2b9a8074` SUCCESS, incluindo Backend,
  Web, Demo e PR Gate; scanners SUCCESS. SBOM provenance SKIPPED conforme
  workflow; revisão independente não executada, sem inferir deploy.
  Evidências/limites em `docs/governance/RELATORIO_PA07_2026-10-16.md`;
  plano/checklist `tasks/plan-pos-320-pa07.md`/`tasks/todo-pos-320-pa07.md`.
- [x] FOOD01 — integrada pela PR #424, merge `95e9f33d`, confirmado em
  2026-10-17. CI39029460553 do HEAD `faeb603b` SUCCESS, inclusive Backend,
  Web, Demo e PR Gate; scanners SUCCESS. Migration1075 apenas ensaiada no
  descartável nesta entrega; estado externo não verificado. Preservar leitor
  compatível no rollback. Evidências/limites:
  `docs/governance/RELATORIO_FOOD01_2026-10-17.md`.
- [x] FOOD02 — integrada pela PR #425; estabilização visual complementar na
  #426. O bloco histórico acima sobre Draft/checks QUEUED foi supersedido pelo
  estado reconciliado em 2026-10-22. Estado externo da migration1076 e deploy
  não foram reconsultados nesta atualização; não inferir do merge. Evidências:
  `docs/governance/EVIDENCIAS_FOOD02_WEB_2026-10-17.md`,
  `docs/governance/REVISAO_R4_FOOD02_2026-10-18.md` e
  `tasks/plan-pos-320-food02.md`/`tasks/todo-pos-320-food02.md`.
- [x] FOOD03 — PR #438 mergeada; migration 1077 aplicada e verificada em
  staging/produção; backend e Web `live` nos dois ambientes. A preferência
  profissional permanece separada do campo `preferida` do snapshot do plano.
  Evidências: `tasks/plan-pos-320-food03.md`.




Merge/checks de #419 conferidos em 2026-10-15. Não inferir estado de produção.

O escopo, dependências, critérios de aceite, limites e gates destas fases estão
em `docs/product/ROADMAP_POS_AUDITORIA_FASES_302_320.md`. Fases condicionais
podem terminar em NO-GO documentado após a decisão correspondente; a ordem
permanece explícita até revisão do proprietário.

O programa de hardening
PR 36-56 permanece como trilha separada --
PR 55 permanece adiado e pendente; PR 56 continua condicionado a decisao
explicita de distribuir o Mobile.

## FOOD05 #446 — conferência G06 (2026-11-04)

- A PR permanece aberta e Ready for Review no HEAD `2ed4ad40`. A sincronização com a `main` atual encontrou conflitos em checklist/status e nos contratos compartilhados de planos alimentares; validar os conflitos e os checks no novo HEAD antes de considerar a PR mergeável.
- Render: os quatro serviços continuam em `main`, com auto-deploy por commit. Web de staging/produção no commit `02a51be8`; backend de staging no merge de dependências `bcb68250`; backend de produção permanece no FOOD03 `9f13b80`. As tentativas recentes de atualizar o backend de produção falharam.
- Neon, consultado somente por metadados SQL: 1078 consta no ledger de staging e produção; tabelas de grupos/favoritos têm RLS e FORCE RLS. 1079 não consta no ledger e as colunas de preferências não existem nos dois bancos. As roles de aplicação listadas não têm BYPASSRLS; a role efetiva usada pelo Render não foi comprovada.
- Log do backend de produção registrou HTTP 402 por quota ao iniciar em 30/10. Consulta SQL de metadados respondeu em 03/11, mas isso não comprova a conexão do runtime Render nem a regularização integral da quota.
- G06 segue **BLOCKED**. Nenhuma migration, DDL, mudança de quota/configuração, deploy ou smoke pós-implantação foi executado.
