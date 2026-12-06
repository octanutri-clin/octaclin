# OctaClin - Matriz de confiabilidade e regressao

Atualizada em 2026-10-10: integração da 312 e implementação da 313; CI 309/310 reconciliado.
A cobertura,
as excecoes e os riscos residuais de acessibilidade tem matriz propria em
`docs/governance/matriz-acessibilidade.json`, validada por `pnpm test:a11y:matriz`.
Esta matriz conecta os riscos de maior
impacto aos testes automatizados existentes. Ela nao substitui o preflight,
smoke real de integracoes ou validacao manual de go-live.

| Risco | Protecao e teste | Comando principal | Gate |
| --- | --- | --- | --- |
| Parâmetros sensíveis no log SQL (R4) | Configuração compartilhada desabilita o logger TypeORM e não define limiar de consultas lentas; prova com canário sintético no logger e em PostgreSQL na suíte RLS. | `opcoes-typeorm.spec.ts` e `rls-isolamento-tenant.integracao.spec.ts` | Bloqueia se SQL ou parâmetro sintético chegar ao console; prova local sem PostgreSQL não substitui CI e não comprova logs do provedor. |
| Rascunhos OpenAI BYOK (Fase318, R4) | Geração/retorno/confirmação só pelo responsável atual; chave cifrada própria; sessão/tenant/carteira/epochs; uma geração/uma evolução; respostas efêmeras; referências locais; catálogo vazio e direitos false; BFF fechado/no-store/stream limitado. Migration1071 aditiva, FORCE RLS e rollback sem histórico removido. | Jest `octaclin-backend/src/modulos/ia/aplicacao/servico-rascunhos-clinicos.spec.ts`, `octaclin-backend/src/modulos/ia/aplicacao/contexto-rascunhos318.spec.ts`, PG real `octaclin-backend/src/modulos/ia/aplicacao/rascunhos318.integracao.spec.ts`; BFF `octaclin-web/scripts/test-fase-318-bff.mjs`; Playwright/axe `octaclin-web/tests/visual/fase-318-ia.spec.mjs`; ledger `docs/history/phases/reviews/fase-318/EXECUCAO.md`; piloto isolado `octaclin-backend/src/modulos/ia/aplicacao/servico-piloto-sintetico318.spec.ts`, UI `octaclin-web/tests/visual/fase-318-piloto.spec.mjs`, evidências `docs/history/phases/reviews/fase-318/PILOTO_SINTETICO_EXECUCAO.md`. | G01/G02/G05 BLOCKED; código não ratifica clínica/contrato. G03/G04 exigem PG, R4 e CI do HEAD. Não usar dados reais, chamadas pagas, DDL externo ou ativação nesta entrega. |
| Encaminhamento (Fase 312, R4; PR #390) | Responsável atual/registro ativo, tenant/carteira, prévia completa e confirmação; hash de conteúdo efetivo; chave de emissão durável; snapshot cifrado/imutável; título genérico; modelos PATCH preservam omitidos; BFF privado. Migration 1067 registrada e recusará down com dados. Contrato em `docs/history/phases/PLANO_FASE_312.md`. | Jest focado 52/52 e backend completo 2474 PASS/45 SKIPPED; PostgreSQL/Testcontainers 26/26; BFF Fase 312 2/2; Playwright desktop/mobile 2/2 com axe no painel; demo `smoke-e2e-bff-ok`; backend/web typecheck e build PASS; lint sem erros (warnings conhecidos); auditoria redaction, guardas, migrations e secrets PASS. CI final `38048342326` SUCCESS, incluindo Backend, Web, Governança, Demo local smoke e PR Gate. | Bloqueia merge se autoria, prévia, replay, isolamento ou imutabilidade falharem. R4 independente ainda não comprovado; migration/deploy externos não executados. Atestados aguardam validação específica. Provenance do SBOM SKIPPED; Node 24/pnpm 11.19 locais diferem dos manifests. |
| Instalação selecionável do kit e disponibilidade global de catálogos (Fase 311, R4) | Client opera apenas sua clínica; SuperAdmin autorizado confirma um alvo e usa autoria real. Lock compartilhado, união incremental, legado 1 completo/marcador 2 selecionável, auditoria transacional e rollback conservador. Catálogos SELECT-only com quatro bases, edição/licença/importação/contagem/composição utilizável e erro distinto de ausência. Sem migration nova; runbook separa diagnóstico e carga. | Backend Jest 2464 passed/44 skipped; Testcontainers/RLS 25/25; BFF novo 5/5; Playwright Fase 311 desktop/mobile 4/4; guardas 11/11; matriz de confiabilidade 40 referências; redação 24/24 + inventário; acessibilidade 20/20; security:secrets passou. Web typecheck/build e smoke demo `smoke-e2e-bff-ok` passaram; suíte ampla `test:authz` passou; CI final da PR #389 `38022212900` e principal pós-merge `38042089805` SUCCESS. | Bloqueia merge se seleção/idempotência/atomicidade, autorização Client/SuperAdmin, RLS, catálogo ou UX acessível falharem. Revisão R4 independente ainda não concluída. Sem carga/envio/deploy ou mudança operacional nesta fase. |
| Biblioteca e compartilhamento imutável de receitas (Fase 310, R4) | Categoria interna é limitada/normalizada e não aparece ao paciente; edição exige `versaoEsperada` e compartilhamento envia/valida a versão revisada sob lock; envio exige vínculo do portal, carteira clínica, confirmação, até 10 itens e idempotência compatível com o contrato; snapshots cifrados e protegidos por trigger; leitura do portal restringe `tenantId + usuarioId`, abre sob demanda e usa `private, no-store`. Opt-ins por canal são default false; worker revalida preferência/contato/janela; email, WhatsApp e push carregam só aviso genérico; entrega externa sem confirmação não é repetida. Subscription push restringe endpoints aos serviços conhecidos. Quatro tabelas usam RLS/FORCE. | CI da PR #388 `38014957842` aprovado em 2026-10-10, incluindo Backend, Web, Governança e Demo local smoke. Step de RLS/Testcontainers do Backend confirmado como SUCCESS; scanners pós-merge aprovados. CI principal pós-merge `38016413569` concluído com sucesso em 2026-10-10. Gates contínuos: Jest/typecheck/build, BFF/authz, PWA/Playwright, PostgreSQL real e scanner. | Código integrado pelo merge `eb7f2aad`; falhas de isolamento/titularidade, snapshots, entrega ou autorização continuam bloqueando nova mudança/rollout. Aplicação operacional da 1066, configuração dos canais/envio real e revisão independente não foram comprovados neste ciclo; merge/CI não aprovam produção. |
| Resumo factual de exames fora da faixa (Fase 308, R4) | `obterProntuario` só inclui a seção após validar paciente e tenant, papel clínico e `pacientes.ler`, usando o mesmo `EntityManager`. Consultas projetam apenas 100 coletas e até 10.000 resultados; `resultadoCriptografado` é decifrado em memória e o DTO usa allowlist. Catálogo agrupa por ID; nomes livres por nome/unidade/método; duplicidade não escolhe valor nem recupera histórico anterior. Faixa usa helper compartilhado com PB-17; cifra/JSON/formato/overflow ficam indisponíveis sem parcial. BFF responde `private, no-store`; UI mostra limites, origem e estados explícitos. | Jest de agrupamento/limites/erros, serviço e benchmark; BFF sem sessão/status/cache; Playwright da Fase 308 desktop/mobile, axe no resumo, typecheck/lint/build Web e backend, `pnpm security:secrets`, `git diff --check`; CI aplicável. | Bloqueia merge se tenant/carteira/papel/permissão, projeção, classificação, agrupamento ou truncamento divergir; também bloqueia exposição parcial/extra ou cache clínico. Sem migration nova; nenhuma prova de produção. PR #385 e CI obrigatório aprovados; revisão humana pendente. PostgreSQL/RLS local `SKIPPED`, sem evidência de aceite de produção. |
| Adesão longitudinal factual por versão do plano (Fase 304, R4) | Rota clínica exige `Professional` ou `SuperAdmin`, `planos_alimentares.ler`, tenant da credencial e carteira atual antes de consultar fatos. Janela usa início inclusivo e próxima publicação exclusiva; check-in sem percentual não vira zero e cifra ilegível vira dado indisponível. Questionário sem resposta exige estado `pendente`, `enviado` ou `expirado`; sem `enviado_em` fica fora da janela. Trocas usam `versao_id`; DTOs mínimos, paginação estável e `private, no-store`. UI consulta snapshot histórico sem duplicar a timeline e descarta respostas concorrentes atrasadas. | Jest focado de serviço/controlador, typecheck/build backend e web, contrato BFF/authz, Playwright do prontuário em desktop/mobile e acessibilidade, `pnpm security:secrets`, `git diff --check`; CI PostgreSQL/RLS. | Bloqueia merge se outro tenant/carteira/papel alcançar fatos, limites temporais duplicarem registros, ausência for convertida em adesão/consumo, versão nunca publicada ganhar janela ou resposta atrasada misturar versões. Sem migration nova; PostgreSQL/RLS local `SKIPPED` não equivale a prova. |
| Antropometria pediátrica (Fase 314, R4) | Snapshot cifrado imutável v1/v2; escrita Professional/carteira/permissão e replay após revalidação; quatro classificadores bloqueados no backend, sem flag de ativação. Projeções executáveis, cursor por último examinado, técnicas/bases separadas e ausência de portal. Migration 1069 impede DELETE de avaliações confirmadas e recusa down com dados. REV9 libera fórmulas adultas desde18, sem alterar IMC adulto20 ou proteções gestacionais. | Jest: `octaclin-backend/src/modulos/pacientes/aplicacao/servico-pediatrico.spec.ts`, `octaclin-backend/src/modulos/pacientes/dominio/projecao-antropometria.spec.ts`, `octaclin-backend/src/modulos/pacientes/dominio/protecoes-etarias.spec.ts`, `octaclin-backend/src/modulos/pacientes/dominio/isolamento-factual-rev14.spec.ts`, `octaclin-backend/src/modulos/pacientes/dominio/validacao-rev11-investigacao.spec.ts`; PG/RLS: `octaclin-backend/src/infraestrutura/banco-dados/rls-isolamento-tenant.integracao.spec.ts`; BFF: `octaclin-web/scripts/fase-314-bff.spec.ts`; visual/axe desktop/mobile: `octaclin-web/tests/visual/console-regression.spec.mjs`. Evidências REV11 em `docs/history/phases/VALIDACAO_FASE_314_REV11.md`; entrega anterior preservada. | G02 ratificado pelo usuário, formalização institucional separada; G01 BLOCKED por procedência/55s/direitos. G03 desenvolvimento autorizado; ativação bloqueada. Entrega factual A tem gates próprios, independentes de G01/direitos de B: `docs/product/LIBERACAO_FACTUAL_FASE_314_REV14.md`. Revisão R4 independente e migrations externas não comprovadas. CI do HEAD final exigido; rollback preserva leitor v1/v2 e histórico. |
| Acompanhamento gestacional (Fase 313, R4) | Referência MS/UFS 2022 e regras ratificadas pelo proprietário/equipe; snapshot cifrado, versões imutáveis e episódios explícitos. Portal requer liberação + aceite específico atual; vínculo ambíguo nega leitura. Sem notas/cache clínico. | Jest: `octaclin-backend/src/modulos/pacientes/dominio/antropometria-gestacional.spec.ts`, `octaclin-backend/src/modulos/pacientes/dominio/referencia-gestacional-ms.spec.ts`, `octaclin-backend/src/modulos/pacientes/aplicacao/gestacoes-contratos.spec.ts`; PG real: `octaclin-backend/src/infraestrutura/banco-dados/rls-isolamento-tenant.integracao.spec.ts` (runtime não owner, RLS/FKs/imutabilidade/replay/concorrência/rollback). BFF: `octaclin-web/scripts/fase-313-bff.spec.ts`; visual console/portal desktop/mobile + axe em `octaclin-web/tests/visual/fase-313-gestacoes.spec.mjs` e console-regression; Demo inclui contrato de episódio. | CI da PR e aplicação externa 1068 pendentes. Revisão R4 independente SKIPPED (sem segundo revisor); rollback com dados recusa. Não inferir implantação nem saúde de produção de CI. |
| Leitura longitudinal de questionários e antropometria (Fase 305, R4) | Endpoint dedicado exige `pacientes.ler` e `questionarios.ler`, valida tenant e carteira antes de ler respostas; DTO não expõe score, observações livres, blobs ou classificação de IMC. Enunciados, versões e opções vêm do snapshot histórico; sem snapshot, respostas não são relabeladas com estrutura atual. Medidas cifradas são projetadas com unidades; avaliações excluídas e respostas não finalizadas ficam fora. Limite de 100 registros por tipo sinaliza histórico truncado. BFF autenticado usa `private, no-store`; UI combina só marcadores de consulta sem causalidade, diagnóstico ou inferência. | Jest de projeção, serviço e controller; typecheck/build backend e web; teste BFF/authz, Web lint/linguagem, Playwright desktop/mobile, `pnpm security:secrets`, `git diff --check`; CI PostgreSQL/RLS e revisão cruzada. | Bloqueia merge se usuário sem qualquer permissão, outro tenant/carteira, versão histórica ou evento excluído receber exposição indevida; também bloqueia se ausência virar zero/negativo, score/observação escapar ou a UI inferir causa/diagnóstico. Sem migration prevista; provas locais não substituem CI PostgreSQL/RLS. |
| Retorno e evasão factuais (Fase 306, R4) | Painel agregado preserva `Client`/`cliente.acessar` e agrega consultas, pacientes e respostas sob `ExecutorTenant` com `tenant_id` explícito. Exibe intervalo mediano por paciente (até 3 intervalos), coorte ativa atribuída com consulta concluída nos últimos 90 dias sem próxima consulta, faltas por faixas locais de 2 horas com supressão abaixo de 5 desfechos e mediana de resposta por mês de envio. DTO não contém IDs nem respostas; sem diagnóstico, previsão, lista individual, contato ou migration. Specs sintéticas cobrem denominadores, faixas suprimidas, dados ausentes, BFF, UI desktop/mobile e RLS PostgreSQL. | Jest focado e suíte backend, typecheck, teste BFF, typecheck/lint/linguagem web, Playwright desktop/mobile, `pnpm security:secrets`, `git diff --check` e preflight docs; RLS PostgreSQL e gates completos no CI do PR. | Bloqueia merge se agregados cruzarem tenant, população/intervalo/fuso/denominador diferirem do contrato, estado sem dados virar zero, célula pequena aparecer, campo identificável escapar ou a interface sugerir abandono/ação clínica. PostgreSQL/RLS local `SKIPPED` não substitui CI; sem migration e sem prova de deploy/produção. |
| Gestão de integrações por profissionais (Fase 303, R4) | Gestor Client concede listas independentes de escopos API e eventos webhook. Backend revalida papel Professional ativo, tenant e grant em cada operação; recursos só ficam visíveis quando pertencem ao titular e estão inteiramente contidos na concessão. Chaves e webhooks profissionais só alcançam a carteira atual; revogação, transferência de paciente e referências externas não podem revelar dados alheios. Alteração de papel/desativação encerra grants e credenciais profissionais na mesma transação; auditoria das concessões e revogações é atômica. Entregas usam DTO allowlist sem payload nem erro externo bruto. | Jest focado de permissões, gestão de integrações, mudança de papel e migration 1063; typecheck/build backend e web; lint, `pnpm --dir octaclin-web test:authz`, Playwright Fase 252, `pnpm security:secrets`, `git diff --check`; CI PostgreSQL/RLS. | Bloqueia merge se profissional sem concessão, outro tenant ou recurso acima do grant conseguir operar; também bloqueia se revogação não tiver efeito, auditoria falhar ou a prova RLS não passar. Migration 1063 fora de banda. RLS local ficou `SKIPPED` sem Docker/credenciais externas; apenas CI PostgreSQL/RLS pode fechar essa prova. |
| Autosserviço LGPD da clínica (Fase 302, R4) | Papel exato `Client`, permissão `cliente.acessar`, tenant da credencial, `ExecutorTenant` e filtro SQL explícito; DTO mínimo e `no-store`. Triagem só de recebida para em tratamento sob lock, decisões finais restritas ao SuperAdmin. Descrição livre cifrada em coluna `bytea`, migração 1062 e backfill idempotente fora de banda removem texto do JSON. Provas positivas e negativas de auth, tenant, concorrência, cifra, conversão e rollback são exigidas. | Typechecks backend/web, lint, inspeção de diff e secrets; specs focadas e CI PostgreSQL/RLS antes do merge. Migration/backfill apenas com alvo e role confirmados, sem usar o runtime. | Bloqueia merge se Client puder concluir/indeferir/eliminar, ler outro tenant ou se descrição nova persistir em claro; `SKIPPED` local não prova RLS. A aplicação externa e resíduo zero do JSON são gates operacionais separados. |
| Indicadores por profissional (Fase 301, R4) | `Client` e `cliente.acessar` permanecem na rota; `ExecutorTenant` e consultas com `tenant_id` mantêm escopo. Mês usa fuso da clínica; desfechos contam por início no mês e estado atual, ocupação une intervalos dentro do mês e do expediente; canceladas são separadas; taxa sem desfecho é nula; arquivados com atividade permanecem identificados. Testes positivos e negativos em `servico-painel-operacao.spec.ts`, BFF e Playwright do portal, incluindo sobreposições e fronteira mensal. | Jest focado, typecheck backend/web, lint e linguagem web, BFF, Playwright portal, `pnpm security:secrets`, `git diff --check`; CI PostgreSQL/RLS e revisão cruzada R4. | Bloqueia merge se houver acesso fora do tenant, taxa distorcida, ocupação acima de 100% ou gate obrigatório falhar. Sem migration; rollback de código. PostgreSQL/RLS `SKIPPED` local não equivale a prova. |
| Prioridade operacional calculada (Fase 300, R4) | Lista, filtro SQL paginado, dashboard, painel da clínica e prontuário usam faixa efetiva com override vigente; sem evento `calculo` e sem override válido, exibem apuração pendente. Consulta da projeção recebe somente IDs já autorizados e limita por tenant; o filtro preserva carteira, tenant e paginação. Score manual legado não decide alertas nem ordenação. Testes positivos e negativos cobrem apuração, override sem cálculo, expiração, outro paciente, filtro combinado e acesso profissional. | Jest focado de pacientes, dashboard e painel; typechecks backend/web, lint, Web authz/linguagem, Playwright de lista/dashboard/prontuário, `pnpm security:secrets`, `git diff --check`; CI PostgreSQL/RLS e revisão cruzada R4. | Bloqueia merge se prioridade efetiva divergir entre interfaces, houver vazamento de tenant/carteira ou score manual orientar decisões. Sem migration: rollback de código mantém estados/histórico; testes unitários não substituem prova PostgreSQL/RLS. |
| Catálogo alimentar multifonte (Fase 299, R4) | Identidade é isolada por fonte e `externalId`; USDA Foundation/SR Legacy e IBGE POF têm parsers próprios; TACO permanece separada; versão, checksums e metadados de origem são preservados; dados ausentes/negativos não viram zero; importação exige referência de direito, ator, confirmação literal e correspondência exata de `current_database()` e `current_user` com o banco e role owner esperados; transação e hash tornam reexecução idempotente. Migration 1061 amplia precisão e o `down()` recusa perda por arredondamento. Cobertura local: importadores, busca, migration, TACO, guard de banco/role e conversor IBGE; arquivos oficiais foram processados em diretório temporário sem carga em banco. | Jest focado backend, typecheck backend/web, lint web, testes Python do conversor, `pnpm security:secrets`, `git diff --check`, CI PostgreSQL/RLS e revisão cruzada R4. Migration 1061 e importações só fora de banda no alvo identificado e autorizado. | Bloqueia merge se identidade/isolamento, reprodutibilidade, hash, perda de precisão ou governança da carga falhar. Processamento local dos arquivos não prova importação em provider; CI PostgreSQL/RLS continua gate. Rollback de dados é suspensão da fonte; rollback de schema só após verificação do guard. |
| Edição e histórico de modelos de plano (Fase 298, R4) | Nome e refeições permanecem cifrados; revisões são append-only e protegidas de UPDATE/DELETE; escopo do modelo pessoal e do tenant precede consulta de versão; alteração exige versão esperada e lock do modelo; restauração gera nova revisão sem tocar em planos publicados. Testes unitários negativos cobrem outro tenant em leitura, histórico, edição, restauração e arquivamento; concorrência real e RLS dependem do PostgreSQL integrado. `down()` da 1060 falha fechado para não apagar histórico. | Jest focado, typecheck/build backend e Web, Web authz/linguagem, Playwright do editor/histórico, `pnpm test:migracoes-fora-de-banda`, `pnpm security:secrets`, `git diff --check`, CI PostgreSQL/RLS e revisão cruzada R4. Aplicação da 1060 somente fora de banda no alvo confirmado. | Bloqueia merge se tenant, autorização, cifra, imutabilidade, concorrência ou CI falhar. `SKIPPED` local de PostgreSQL/RLS não equivale a prova; rollback de código preserva dados e rollback de schema não é automático. |
| Revisão de hábitos e lembretes (Fase 296, R4) | Registro clínico cifrado só pode ser marcado após leitura autorizada com comprovante vinculado a sessão, usuário, tenant e registro; fila respeita carteira do profissional. Lembretes desligados por padrão e sem retroatividade, com origem, paciente, configuração, opt-out e canal revalidados antes do adaptador; chave única e reserva durável limitam duplicação. Provas: `servico-revisao-checkins.spec.ts`, `servico-lembretes-acompanhamento.spec.ts`, `validar-origem-lembrete-acompanhamento.spec.ts`, `processador-lembretes-acompanhamento.spec.ts`, `processador-notificacoes.spec.ts`, `processador-outbox-comunicacoes.spec.ts`, `servico-portal-paciente.spec.ts`, migration 1059 e inventário TypeORM. | Jest backend, typecheck/build backend e web, Web authz/linguagem, `pnpm test:migracoes-fora-de-banda`, `pnpm security:secrets`, `git diff --check`; CI PostgreSQL/RLS e revisão cruzada R4. Migration 1059 somente fora de banda no alvo confirmado. | Bloqueia merge se tenant/auth/RLS, CI ou contrato de envio falhar. `SKIPPED` local por ausência de Docker não aprova RLS; rollback do código preserva os carimbos clínicos. |
| Retorno em lote e recall (Fase 294, R4) | Escopo de tenant/profissional e permissão no endpoint; máximo 25 IDs; sugestão factual sem dado clínico na mensagem; consentimento, consulta futura, janela, template e cooldown de 30 dias na criação; reserva antes do adaptador e supressão na entrega. Não há testes comportamentais novos desta fase nesta branch. | Typechecks backend/web, lint web, `security:secrets`, CI backend/Web/RLS e revisão cruzada. | Não declarar isolamento, idempotência concorrente ou entrega real comprovados apenas por typecheck; avaliar no CI e em revisão R4 antes do merge. |
| Resposta segura no portal com SLA (Fase 295 / PB-28, R4) | Conversa e mensagens com tenant em todas as linhas, FKs compostas e RLS/FORCE RLS; identidade do paciente resolvida pelo JWT; profissional sem vínculo cai no escopo sentinela; permissão de equipe validada no controller e serviço; conteúdo cifrado, fora de auditoria/logs/outbox; exportação, retenção clínica e eliminação LGPD integradas; SLA corrido por tenant de 1–168h (default 24h); limite de cinco mensagens por dez minutos sob lock transacional; fila paginada com filtros de estado/atraso, sem entrega externa. Provas locais: `servico-conversa-portal-paciente.spec.ts`, migration `1720000001058-CriarRespostaPortalPaciente.spec.ts`, `servico-pacientes.spec.ts`, `servico-portal-paciente.spec.ts`, `servico-portal-cliente.spec.ts`, `servico-operacoes.spec.ts`, `rls-isolamento-tenant.integracao.spec.ts`, Playwright `portal-paciente.spec.mjs` e `fase-196-comunicacoes-equipe.spec.mjs`. | Jest focado, typechecks backend/web, Playwright de portal e Comunicações, `pnpm security:secrets`, `git diff --check`, CI PostgreSQL/RLS e revisão cruzada R4; aplicação da migration somente fora de banda em alvo confirmado | Bloqueia merge se auth/tenant/RLS/retention ou CI falhar; `SKIPPED` de RLS local não aprova isolamento; depois de persistir mensagens, rollback desativa rotas/UI e mantém tabelas/dados |
| Aviso preventivo de conduta (Fase 293, R4) | Leitura em `ExecutorTenant` com filtros de tenant, profissional, paciente ativo, conduta não arquivada e versão publicada vigente; data civil clínica entre hoje e sete dias, sem sobrepor `conduta_vencida`; ocultação revalidada por versão. Specs existentes do dashboard cobrem o alerta vencido e parte da fronteira de escopo, mas não cobrem ainda os limites novos de 0/7/8 dias nem ocultação da versão preventiva. | Typecheck backend/web, Web lint, `pnpm security:secrets`, CI backend/Web/RLS e revisão cruzada. Execução de testes de comportamento específicos depende de autorização para adicioná-los. | Não declarar cobertura do limite preventivo apenas pelos checks existentes; revisão R4 antes do merge. |
| Follow-ups de consulta (Fase 291, R4) | Padrão por tenant e exceção com escopo profissional; até 30 envios no ledger; calendário no fuso da consulta; opt-out e janela revalidados antes do adaptador; política identificada por ID e versão; cutover exclusivo com o lembrete de 24h; outbox órfão recuperável e entrega externa incerta sem reenvio automático. Provas: `calendario-followups.spec.ts`, `servico-followups-agenda.spec.ts`, `processador-followups-agenda.spec.ts`, `processador-notificacoes.spec.ts`, `processador-outbox-comunicacoes.spec.ts`, migration 1057 e RLS integrada. | Backend Jest e typecheck, Web lint/build/Playwright, `pnpm test:migracoes-fora-de-banda`, `pnpm security:secrets`, CI com PostgreSQL real e revisão R4; aplicação da 1057 fora de banda no alvo confirmado | Bloqueia merge até CI e prova de migration/RLS conforme runbook; integração local sem Docker não aprova RLS |
| Revisao do perfil (Fase 287, R4) | Escrita do perfil e da tarefa na mesma transacao tenant-aware; destinatario e usuario ativo do profissional responsavel; UUID deterministico por tenant/paciente/data; tarefa encerrada nao reabre; backfill por tenant e opt-in com simulacao. Provas locais de contrato em `tarefa-revisao-perfil.spec.ts` e `servico-perfil-cadastro-paciente.spec.ts`; a execucao real do backfill permanece gate externo. | Jest backend direcionado, typecheck backend e frontend, `security:secrets`, CI backend/RLS/Web e revisao cruzada; backfill somente em alvo confirmado | Bloqueia merge ate revisao de tenant, idempotencia e CI; execucao externa do backfill requer autorizacao separada |
| Envios em massa de pacientes (PB-21, R4) | Maximo 25 IDs unicos e validos; tenant do JWT; papel/permissoes do recurso e de pacientes; profissional e todos os pacientes validados antes da gravacao transacional; questionario publicado; auditoria sem lista de pacientes. Provas: `servico-materiais.spec.ts`, `servico-questionarios.spec.ts`, authz do BFF e Playwright da lista de pacientes em desktop/mobile. | Jest backend, Web `test:authz`, Playwright `fase-254-pacientes.spec.mjs --grep PB-21` | Bloqueia merge da fase; revisao `tenant-security-reviewer` requerida |
| Auditoria da clinica (PB-27, R4) | Papel exato Client; tenant do JWT; RLS e predicado explicito; join do usuario limitado ao mesmo tenant; projecao de quatro campos sem metadados/IP/recursoId; filtros duplicados e tenant arbitrario rejeitados. Provas: `servico-auditoria-cliente.spec.ts`, HTTP `controlador-auditoria-cliente.spec.ts`, `rls-isolamento-tenant.integracao.spec.ts` (dois tenants e ator externo/nulo), BFF e Playwright portal do cliente com axe. | Jest backend, Web `test:authz`, Playwright `portal-cliente.spec.mjs --grep PB-27` | Bloqueia merge; RLS depende de Postgres real no CI |
| Isolamento multi-tenant | Pacientes e comunicacoes rejeitam IDs de outro tenant; agenda restringe por tenant e profissional. Testes: `octaclin-backend/src/modulos/pacientes/aplicacao/servico-pacientes.spec.ts`, `octaclin-backend/src/modulos/comunicacoes/aplicacao/servico-comunicacoes.spec.ts`, `octaclin-backend/src/modulos/agenda/aplicacao/servico-agenda.spec.ts`. | `pnpm --dir octaclin-backend test --runInBand` | Bloqueia deploy |
| Painel de operacao do cliente (PB-26) | `Client` le apenas indicadores agregados do tenant do JWT; consultas SQL usam `tenant_id`, transacao RLS, e o BFF exige `cliente.acessar`. Mes invalido e rejeitado; ocupacao sem expediente e no-show sem desfecho retornam sem dados. Testes: `servico-painel-operacao.spec.ts`, `controlador-portal-cliente.spec.ts` e `portal-cliente.spec.mjs`. | Jest focado, Web authz e Playwright portal do cliente | Bloqueia merge da fase |
| Autenticacao e autorizacao | Login, lockout, recuperacao e permissoes negativas. Testes: `octaclin-backend/src/modulos/auth/aplicacao/servico-auth.spec.ts`, `octaclin-backend/src/modulos/auth/aplicacao/servico-protecao-abuso.spec.ts`, `octaclin-web/scripts/test-autorizacao-rotas.mjs`. | `pnpm --dir octaclin-web test:authz` | Bloqueia deploy | Desde 2026-08-18 o gate `test:authz` (que inclui `test:nutricao-plano`) e `test:apis-dinamicas` rodam no job web do CI; o segundo ainda se chamava `test:next15` quando entrou no CI. Antes eram apenas locais, e foi assim que uma mudanca de contrato chegou ao `main` sem sinal.
| Autorizacao de objeto e funcao | Matriz role x capability x recurso, carteira profissional nas mutacoes de comunicacoes, troca de painel exclusiva de SuperAdmin, revogacao de sessoes apos alteracao de acesso e rejeicao de campos HTTP nao declarados. Testes: `permissoes.spec.ts`, `servico-comunicacoes.spec.ts`, `servico-dashboard-clinico.spec.ts`, `servico-usuarios-cliente.spec.ts` e `pipe-validacao-http.spec.ts`. | `pnpm --dir octaclin-backend test --runInBand` | Bloqueia deploy |
| Guarda de autorizacao presente em todo controlador (Fase 261) | Nao ha `APP_GUARD` global em `modulo-aplicacao.ts`: cada um dos 33 controladores declara `@UseGuards` por conta propria. O audit da Fase 261 confirmou que hoje todos os que exigem sessao o fazem, mas nada no CI provava isso -- um controlador novo sem `@UseGuards` passaria em silencio. O gate varre todo `@Controller` do backend e reprova quem nao tem `@UseGuards` nem uma entrada justificada em `CONTROLADORES_PUBLICOS` (rotas legitimamente publicas: agendamento publico por token, webhook WhatsApp por HMAC, sondas de saude, formularios publicos por token), e tambem reprova entrada da allowlist que ja ganhou guarda (obsoleta). Teste: `scripts/validar-guardas-controladores.spec.mjs`. | `pnpm test:guardas-controladores` | Bloqueia merge no job de governanca |
| SAST bloqueante para achado novo (Fase 261) | CodeQL, Semgrep e Trivy rodavam so informativos: nenhuma severidade bloqueava PR. Semgrep agora tem passo separado, so em `pull_request`, com `--baseline-ref` (diff nativo contra o commit base) e `--severity ERROR --error`: achado ERROR que o PR introduz reprova o job; achado ja existente antes do PR (baseline) nunca bloqueia. CodeQL e Trivy ficam documentados em shadow ate ganharem o mesmo diff base-vs-head (nenhum tem `--baseline-ref` nativo). Policy completa e plano de expansao: `docs/governance/POLITICA_SUPPLY_CHAIN_DEPENDENCIAS.md` secao "SAST bloqueante". | Execucao real do workflow `Semgrep` em PR (nao reproduzivel neste ambiente sandboxed) | Bloqueia PR (Semgrep ERROR novo); informativo (CodeQL/Trivy) |
| Verificacao passiva de seguranca de producao (Fase 261) | Separada do monitor de saude (uptime): sonda TLS (protocolo/validade de certificado), redirecionamento HTTP->HTTPS, HSTS, CSP, headers de seguranca, ausencia de header que exponha implementacao, flags de cookie, CORS sem refletir origem arbitraria e cache-control em rota protegida. So passivo/nao-destrutivo; DAST autenticado e teste ofensivo ficam para fase futura. Teste: `scripts/test-verificar-seguranca-producao.mjs`. | `pnpm test:verificar-seguranca-producao` | Execucao manual/cron opcional contra producao; aceite real exige URLs oficiais configuradas |
| Sessoes e rotacao de refresh token | Access e refresh sao verificados com algoritmo, emissor, audiencia, tipo, tenant, sessao e claims obrigatorias; refresh e de uso unico, reuso revoga a familia e a revogacao vale entre instancias pelo Postgres. Testes: `octaclin-backend/src/modulos/auth/infraestrutura/configuracao-jwt.spec.ts`, `octaclin-backend/src/modulos/auth/dominio/claims-token.spec.ts`, `octaclin-backend/src/modulos/auth/apresentacao/guarda-jwt.spec.ts`, `octaclin-backend/src/modulos/auth/aplicacao/servico-sessoes.spec.ts`, `octaclin-backend/src/modulos/auth/aplicacao/sessoes-rotacao.integracao.spec.ts`, `octaclin-web/scripts/sessoes-bff.spec.ts`, `octaclin-web/tests/visual/sessoes-conta.spec.mjs`. | `pnpm --dir octaclin-backend test --runInBand` (a prova de concorrencia, RLS e multi-instancia exige Postgres real: `RLS_PROVA_BANCO_*` no CI ou `RLS_TESTCONTAINERS=true`), `pnpm --dir octaclin-web test:authz` e `pnpm --dir octaclin-web test:sessoes` | Bloqueia deploy |
| BFF e sessao | Cookies HttpOnly, API invalida, renovacao e rotas protegidas. Teste: `octaclin-web/scripts/smoke-e2e-bff.mjs`. | `pnpm --dir octaclin-web smoke:e2e:bff` | Smoke de staging/CI |
| Browser, BFF, CSRF, CORS, CSP e cache | Producao falha fechada sem cookie `Secure` ou allowlist HTTPS da API; mutacoes exigem origem valida e Fetch Metadata same-origin; CSP usa nonce por resposta sem `unsafe-inline` em scripts; paginas e BFF sensiveis recusam cache compartilhado; redirects hostis e XSS sao exercitados no navegador. Testes: `octaclin-web/scripts/seguranca-operacional.spec.ts`, `octaclin-web/scripts/validar-seguranca-runtime.mjs`, `octaclin-web/tests/visual/seguranca-browser.spec.mjs` e `octaclin-backend/src/main.spec.ts`. | `pnpm --dir octaclin-web test:seguranca-operacional`, `pnpm --dir octaclin-web test:seguranca-browser`, build, `pnpm --dir octaclin-web test:seguranca-runtime` e Jest focado do backend | Bloqueia deploy |
| Framework web e rotas dinamicas | Next.js, PostCSS e Sharp sem vulnerabilidades conhecidas; `params` dinamicos seguem o contrato assincrono do App Router. Teste: `octaclin-web/scripts/test-async-dynamic-apis.mjs`. | `pnpm --dir octaclin-web test:apis-dinamicas` e `pnpm --dir octaclin-web audit --prod` | Bloqueia deploy |
| Integracoes externas e OAuth | Google Calendar vincula state ao navegador com ticket/nonce de uso unico, HMAC, expiracao e PKCE; callback/redirect/token endpoint falham fechados; watch valida canal, recurso, profissional e expiracao; Google/Gmail/Meta recusam redirects e aplicam timeout; SMTP nao alcanca rede interna em ambiente fechado. Testes: `octaclin-backend/src/modulos/agenda/aplicacao/servico-conexao-google-calendar.spec.ts`, `octaclin-backend/src/modulos/agenda/aplicacao/servico-google-calendar.spec.ts`, `octaclin-backend/src/modulos/agenda/aplicacao/servico-sincronizacao-google-calendar.spec.ts`, `octaclin-backend/src/modulos/agenda/apresentacao/controlador-google-agenda.spec.ts`, `octaclin-backend/src/modulos/agenda/apresentacao/urls-google-agenda.spec.ts`, `octaclin-backend/src/modulos/comunicacoes/infraestrutura/adaptadores/adaptador-email-smtp.spec.ts` e `octaclin-backend/src/modulos/comunicacoes/infraestrutura/adaptadores/adaptador-whatsapp-meta.spec.ts`. | `pnpm --dir octaclin-backend test --runInBand` | Bloqueia deploy e exige smoke real controlado em staging |
| Webhooks e abuso publico | Meta exige HMAC sobre raw body, content type JSON, janela temporal e replay atomico; formularios e convites aplicam limites globais e por capability. Testes: `controlador-webhook-whatsapp.spec.ts`, `servico-protecao-abuso.spec.ts`, `controlador-formularios-publicos.spec.ts` e `controlador-convites-paciente.spec.ts`. | Backend Jest; `pnpm --dir octaclin-backend test:abuso:redis-real` contra Redis descartavel no CI | Bloqueia deploy |
| Concorrencia e idempotencia da agenda | Consulta e bloqueio manual compartilham trava transacional por tenant/profissional; Google usa ID deterministico e binding do evento; notificacao republica o mesmo ID; solicitacao publica tem referencia externa deterministica. Testes: `servico-agenda.spec.ts`, `servico-google-calendar.spec.ts`, `servico-sincronizacao-google-calendar.spec.ts`, `servico-agendamento-publico.spec.ts` e `test:fase253`. | Jest focado da Fase 253 e `pnpm --dir octaclin-web test:fase253` | Bloqueia deploy |
| Dados clinicos e portal | Escopo por profissional, portal do paciente, LGPD e rascunho publico versionado, limitado e sem credenciais no BFF. Duplicar plano alimentar de outro paciente (PB-13, Fase 269) reusa somente rotas ja autorizadas por paciente (`GET /pacientes?busca=`, `GET /pacientes/:id/planos-alimentares`, `GET /pacientes/:id/planos-alimentares/:planoId`), sem consulta nova atravessando pacientes, e copia apenas a estrutura de refeicoes -- avaliacao antropometrica, calculo energetico, objetivo clinico e confirmacoes continuam do paciente de destino. Testes: `octaclin-backend/src/modulos/pacientes/aplicacao/servico-portal-paciente.spec.ts`, `octaclin-backend/src/modulos/questionarios/aplicacao/servico-questionarios.spec.ts`, `octaclin-backend/src/modulos/questionarios/apresentacao/controlador-formularios-publicos.spec.ts`, `octaclin-web/tests/visual/portal-paciente.spec.mjs`, `octaclin-web/tests/visual/formulario-publico.spec.mjs` e `octaclin-web/tests/visual/fase-269-duplicar-plano.spec.mjs`. | `pnpm --dir octaclin-backend test --runInBand` e Playwright direcionado | Bloqueia deploy |
| Aviso de plano publicado (Fase 289, R4) | Aviso genérico e cifrado gravado com a publicação na mesma transação; outbox contém somente IDs; plano e versão são revalidados como ativos/vigentes antes do envio; um canal externo por versão; preferências, contato e janela reavaliados; WhatsApp exige template aprovado; falha externa não desfaz publicação. Portal resolve a mensagem pelo paciente autenticado e deriva o canal `portal` do evento. Testes: `registrar-aviso-plano-publicado.spec.ts`, `servico-planos-alimentares.spec.ts`, `processador-outbox-comunicacoes.spec.ts`, `servico-comunicacoes.spec.ts` e `servico-portal-paciente.spec.ts`. | Jest focado, suite backend, typecheck/build backend e Web, `security:secrets`, CI e revisão cruzada de tenancy | Bloqueia merge; provider e entrega real exigem prova separada em ambiente autorizado |
| Catalogo de marcadores de exames (PB-17) | Definicao cifrada por tenant, vinculo de resultado com FK composta, RLS forcada e carteira do paciente. A faixa usada e copiada para o resultado; classificacao exige valor numerico, limite e unidade explicitos. Testes: `servico-catalogo-marcadores-exames.spec.ts`, `servico-exames-laboratoriais.spec.ts`, `1720000001054-CriarCatalogoMarcadoresExames.spec.ts`, `exames-laboratoriais-bff.spec.ts` e cenario PB-17 em `console-regression.spec.mjs`. A prova de RLS e FK composta esta em `rls-isolamento-tenant.integracao.spec.ts` e requer PostgreSQL descartavel ou o banco efemero do CI. | Backend Jest, `pnpm --dir octaclin-web test:authz` e Playwright PB-17 | Bloqueia deploy; banco real antes de aplicar migration |
| Recuperacao das superficies clinicas | Agenda, pacientes e prontuario sanitizam falhas HTTP, distinguem permissao e preservam formularios durante repeticao manual. Teste: `octaclin-web/tests/visual/fase-248-estados-recuperacao.spec.mjs`. | `pnpm --dir octaclin-web test:fase248` | Bloqueia deploy |
| Densidade e responsividade clinica | Agenda, pacientes e prontuario preservam controles de 44 px, teclado e ausencia de overflow em desktop/mobile. Teste: `octaclin-web/tests/visual/fase-249-densidade-responsividade.spec.mjs`. | `pnpm --dir octaclin-web test:fase249` | Bloqueia regressao visual |
| Operacao e recuperacao | Outbox, alertas, auditoria, LGPD e reprocessamento. Teste: `octaclin-backend/src/modulos/operacoes/aplicacao/servico-operacoes.spec.ts`. | `pnpm --dir octaclin-backend test --runInBand` | Bloqueia deploy |
| Equipe e comunicacoes | Troca de papel revoga sessoes e respeita tenant; canais operacionais nao expoem configuracao; falha de mensagem retorna estado persistido; associacao WhatsApp aceita identificador somente como propriedade propria do payload, nunca herdada do prototipo. Testes: `octaclin-backend/src/modulos/clientes/aplicacao/servico-usuarios-cliente.spec.ts`, `octaclin-backend/src/modulos/comunicacoes/aplicacao/servico-comunicacoes.spec.ts`, `octaclin-backend/src/modulos/comunicacoes/apresentacao/controlador-comunicacoes.spec.ts` e `octaclin-web/tests/visual/fase-196-comunicacoes-equipe.spec.mjs`. | Backend Jest e Playwright direcionado | Bloqueia deploy |
| Modulos avancados | IA usa schemas fechados, contexto minimizado, configuracao sem fallback, limite por tenant/usuario e revisao humana obrigatoria; prompt/tool injection, saida arbitraria e paciente fora do escopo sao recusados antes de persistir. O FastAPI atual e local, sem provider ou ferramentas. Automacoes exigem simulacao, contrato fechado de acao, chave idempotente e checkpoint por acao; retry nao repete efeito concluido nem transforma acao ausente em sucesso. `notificar_profissional` grava notificacao interna em transacao tenant, usa idempotencia deterministica por execucao/acao, nao copia o contexto clinico e aponta para rota autorizada. O gatilho da regra e uma uniao discriminada fechada (rejeita tipo desconhecido e campo fora do contrato); a fundacao de disparo real (PB-03) so considera regra ativa do tenant e do profissional responsavel pelo paciente, cria execucao e outbox na mesma transacao do evento de origem com identidade deterministica por `(regra, origem)` — retry de outbox ou replay da requisicao de origem nunca duplica execucao nem acao — e publica na fila exclusivamente pelo outbox, retomavel se a fila falhar apos o commit; o contexto duravel carrega somente IDs opacos, nunca resposta de formulario. O gatilho `paciente.risco_alto` (267.2) reutiliza a mesma fundacao a partir do recalculo diario de prioridade (Fase 265): dispara quando a faixa calculada deterministicamente entra em `alta` (baixa/media -> alta, ou primeiro calculo ja em alta), nunca dispara de novo em `alta -> alta` nem por override manual do profissional, e a origem da chave de idempotencia (paciente, versao da formula, dia UTC) coincide com a mesma janela que ja impede historico duplicado no mesmo dia — o contexto duravel carrega somente o tipo do evento, nunca score, fatores ou justificativa. O gatilho periodico `checkin.atrasado` (267.3, ultimo do PB-03) roda uma vez por dia por tenant ativo, so alcanca paciente ativo (nao arquivado) do profissional dono da regra, usa `paciente.ultimoCheckinEm` ou `paciente.criadoEm` quando nunca houve check-in, respeita intervalo minimo por paciente/regra e limite deterministico por rodada (motivos fechados: `dentro_do_prazo`, `disparo_recente`, `limite_por_execucao`); a fundacao de disparo ganhou `dispararParaRegra`, o nucleo por-regra de `dispararGatilhoAutomacao`, porque a elegibilidade de `checkin.atrasado` depende de parametro proprio de cada regra e nao pode reusar o casamento generico por tenant/profissional/tipo sem misturar o limiar de uma regra na selecao de outra; a simulacao nominal nunca despacha acao. O gatilho `checkin.adesao_baixa` (PB-05, Fase 268) dispara por check-in individual (nao por rodada): quando a adesao declarada no check-in respondido pelo portal do paciente fica estritamente abaixo do limiar da regra, reusa `dispararParaRegra` pelo mesmo motivo de `checkin.atrasado` (limiar proprio por regra); a origem da chave de idempotencia e o proprio registro de check-in, entao retry da mesma requisicao nunca duplica; o contexto duravel carrega somente o tipo do evento, nunca a adesao declarada, humor ou qualquer outro conteudo do check-in. Testes: `octaclin-backend/src/modulos/ia/aplicacao/servico-ia.spec.ts`, `octaclin-backend/src/modulos/ia/apresentacao/controlador-ia.spec.ts`, `octaclin-ai-service/tests/test_main.py`, `octaclin-backend/src/modulos/automacoes/dominio/acoes-automacao.spec.ts`, `octaclin-backend/src/modulos/automacoes/dominio/gatilhos-automacao.spec.ts`, `octaclin-backend/src/modulos/automacoes/dominio/checkin-atrasado.spec.ts`, `octaclin-backend/src/modulos/automacoes/dominio/checkin-adesao-baixa.spec.ts`, `octaclin-backend/src/modulos/automacoes/aplicacao/servico-automacoes.spec.ts`, `octaclin-backend/src/modulos/automacoes/aplicacao/servico-checkin-atrasado.spec.ts`, `octaclin-backend/src/modulos/automacoes/aplicacao/processador-automacoes.spec.ts`, `octaclin-backend/src/modulos/automacoes/aplicacao/despachante-acoes-automacao.spec.ts`, `octaclin-backend/src/modulos/automacoes/aplicacao/disparar-gatilho-automacao.spec.ts`, `octaclin-backend/src/modulos/automacoes/aplicacao/disparar-gatilho-checkin-adesao-baixa.spec.ts`, `octaclin-backend/src/modulos/automacoes/aplicacao/processador-outbox-gatilhos-automacao.spec.ts`, `octaclin-backend/src/modulos/questionarios/aplicacao/servico-questionarios.spec.ts`, `octaclin-backend/src/modulos/pacientes/dominio/prioridade-acompanhamento.spec.ts`, `octaclin-backend/src/modulos/pacientes/aplicacao/servico-recalculo-prioridade-acompanhamento.spec.ts`, `octaclin-backend/src/modulos/pacientes/aplicacao/servico-portal-paciente.spec.ts`, `octaclin-backend/src/infraestrutura/banco-dados/migracoes/1720000001048-AdicionarAutomacaoExecutadaNotificacoes.spec.ts`, `octaclin-backend/src/modulos/mobile/aplicacao/servico-mobile.spec.ts`, `octaclin-backend/src/modulos/gamificacao/aplicacao/servico-gamificacao.spec.ts`, `octaclin-web/tests/visual/fase-197-modulos-avancados.spec.mjs` e `octaclin-web/tests/visual/acessibilidade.spec.mjs`. | Backend Jest, `python -m unittest discover -s tests -v` no `octaclin-ai-service` e Playwright direcionado | Bloqueia deploy; provider externo permanece NO-GO |
| Tooling de agentes | Toda skill versionada e inventariada; helpers executaveis exigem capacidade minima e SHA-256; hooks recusam payload ambiguo, `.env`, paths proibidos e download remoto para shell; skills operacionais nao ficam no repositorio; scanner inclui `.agents`/`.claude`; Actions de IA no CI sao recusadas ate revisao explicita. Testes: `scripts/validar-tooling-agentes.spec.mjs` e `scripts/test-scan-secrets.mjs`. | `pnpm test:tooling-agentes`, `pnpm test:security` e `pnpm security:secrets` | Bloqueia merge no job de governanca |
| Containers e runtime (PR 50, SQ-1B e SQ-1C) | Bases fixadas por digest imutavel; estagio final non-root, sem instalacao e com healthcheck via runtime proprio. Prova estatica: `scripts/validar-dockerfiles-runtime.spec.mjs` rejeita base sem digest, `latest`, secret e install no runtime; nos runtimes Node exige remover npm/Corepack global e no runtime IA exige remover pip global e metadata. Prova de runtime real (Docker no CI): `scripts/harness-runtime-containers.sh` sobe cada imagem com `--read-only --cap-drop=ALL --security-opt=no-new-privileges` e limites de pids/memoria/cpu, provando uid efetivo non-root, escrita negada, canario de contexto ausente e history limpo; web e backend reprovam se npm/Corepack ou seus diretorios globais existirem, e IA reprova se `pip`, `pip3` ou o pacote global de pip existir. Scan e SBOM cobrem a imagem final. Web e IA chegam a `healthy`; health do backend depende de config/provider (fronteira do PR 51) e permanece factual. | `pnpm test:dockerfiles-runtime` (estatico) e o job `Imagem X (build e identidade)` do workflow Trivy (runtime real) | Bloqueia merge no job de governanca; runtime real bloqueia no CI, `SKIPPED` sem Docker nunca e `PASS` |
| Menor privilegio de providers (PR 51) | O isolamento entre tenants depende de a role do runtime nao ter `BYPASSRLS`: a policy de RLS nao e avaliada para uma role que o tem, e uma URL de owner colada no painel sobe sem erro nenhum. O processo real passa a medir, no bootstrap e sob demanda, se a role tem `SUPERUSER`/`BYPASSRLS`, se e membro de role privilegiada (alcancavel por `SET ROLE`), se tem `CREATE` no schema `public`, se o Redis usa TLS e se o endpoint de armazenamento e HTTPS. `nao-verificado` nunca conta como aprovacao e nenhum motivo carrega host, credencial ou nome de role. Testes: `octaclin-backend/src/infraestrutura/seguranca/menor-privilegio-providers.spec.ts` e `octaclin-backend/src/infraestrutura/seguranca/servico-menor-privilegio-providers.spec.ts`. | `pnpm --dir octaclin-backend test --runInBand`; evidencia de producao por `GET /operacoes/providers` (SuperAdmin) e pela secao 6 de `docs/governance/POLITICA_PROVIDERS_MENOR_PRIVILEGIO.md` | Bloqueia deploy no teste; em staging e producao derruba o bootstrap por provider `violado` ou por `postgres` diferente de `conforme`, depois da medicao real de 2026-09-02 nos dois processos |
| Trilha de auditoria e redacao de metadados (PR 52, fase 1) | `user_action_logs.metadados` e `jsonb` sem schema, alimentada por dezenas de call sites, imutavel, exportada e sobrevivente ao expurgo do dado de origem. O redator apara credencial, PII e PHI por nome de chave e por formato de valor, preserva identificador opaco em forma de UUID, booleano de presenca e as duas excecoes de evidencia (`hashIntegridade`, `documentoLegal`), e nunca lanca. Como blocklist sobre payload livre nunca e completo, a cobertura e verificada e nao afirmada: o gate extrai as chaves realmente gravadas pelos call sites -- inclusive atraves dos envoltorios privados de auditoria, que sao declarados com arquivo, nome, indice do argumento, identificador repassado e justificativa -- e reprova chave descoberta, espalhamento de origem opaca (`...filtros`), escrita opaca sem envoltorio declarado, escrita da trilha fora dos dois caminhos autorizados e piso de sanidade do proprio extrator. Testes: `octaclin-backend/src/infraestrutura/auditoria/redacao-auditoria.spec.ts`, `octaclin-backend/src/infraestrutura/auditoria/servico-auditoria.spec.ts`, `scripts/validar-redacao-auditoria.spec.mjs`. | `pnpm test:redacao-auditoria` e `pnpm --dir octaclin-backend test --runInBand`; inventario por `pnpm audit:redacao-auditoria` | Bloqueia merge no job de governanca e bloqueia deploy no teste |
| Cobertura de eventos de auth e negativa de autorizacao (PR 52, fase 1) | Login, falha de login, renovacao de refresh e logout deixam rastro em `user_action_logs`; 403 de papel e de permissao deixam de ser mudo. Falha de login sem tenant ou usuario resolvido fica fora da trilha (so log estruturado), para nao dar a um anonimo escrita ilimitada em tabela imutavel sob RLS. A negativa deduplica por 60 s com o alvo concreto na identidade, grava `recurso_id` so em UUID canonico (a coluna e `uuid` e as guardas rodam antes dos pipes) e marca `alvoOpaco` quando o parametro nao e UUID, para que enumeracao de recursos nao colapse numa linha por minuto. Falha de auditoria nunca converte 403 em 500 nem em 200. Testes: `octaclin-backend/src/modulos/auth/apresentacao/auditoria-autorizacao.spec.ts`, `octaclin-backend/src/modulos/auth/apresentacao/guarda-papeis.spec.ts`, `octaclin-backend/src/modulos/auth/apresentacao/guarda-permissoes.spec.ts`, `octaclin-backend/src/modulos/auth/aplicacao/servico-auth.spec.ts`. | `pnpm --dir octaclin-backend test --runInBand` | Bloqueia deploy |
| Alerta e resposta a incidente de auditoria (PR 52, fase 3) | A trilha podia parar de gravar por horas sem alarme: o contador de falhas de `ServicoAuditoria` existia desde a fase 1 e nada em producao o lia. Passam a existir dois alertas no pipeline de `/operacoes` (atras de `SuperAdmin`, nunca em `/health/detalhado`, que e publico): falha de gravacao da trilha, `critico` a partir da primeira falha porque ausencia de registro e indistinguivel de ausencia de acesso; e volume de negativa de autorizacao, `atencao` a partir de 50 e `critico` a partir de 500, por total desde o boot ou por taxa por hora de uptime -- nunca por delta entre leituras, que o segundo leitor corromperia. Os dois contadores sao de processo, em variavel de modulo e nao em campo de instancia, porque `ServicoAuditoria` esta em `providers` de 15 modulos Nest e um campo de instancia daria 15 contadores; ha teste que reprova essa regressao. Nenhum dos dois alertas carrega identificador, rota ou alvo, e ha teste negativo sobre as chaves do payload. O procedimento de resposta, escalonamento, preservacao de evidencia, teste de alerta e o tabletop sintetico sao texto, e texto se perde em reescrita: o gate le o `RUNBOOK_PRODUCAO.md` e o tabletop e reprova a remocao das proibicoes que sao o controle, da condicao de encerramento sobre o intervalo sem trilha e a degradacao do tabletop em exercicio sem achado. Testes: `octaclin-backend/src/modulos/operacoes/aplicacao/servico-operacoes.spec.ts`, `octaclin-backend/src/modulos/auth/apresentacao/auditoria-autorizacao.spec.ts`, `scripts/test-runbook-resposta-auditoria.mjs`. | `pnpm test:resposta-auditoria` e `pnpm --dir octaclin-backend test --runInBand` | Bloqueia merge no job de governanca e bloqueia deploy no teste |
| Aplicacao de migration fora de banda | A role de runtime nao tem `CREATE` no schema `public` (PR 51), entao toda migration com DDL exige aplicacao fora de banda com a role owner **antes do merge**. Nada no CI detectava isso, e o sintoma da omissao nao aparece no CI: o boot novo falha com `permission denied for schema public`, o Render mantem a instancia anterior servindo e o deploy entra em laco de falha visivel so no painel -- ja aconteceu duas vezes. Cada migration passa a declarar `@aplicacao fora-de-banda` ou `@aplicacao somente-dados` no comentario da classe, e o gate **deriva** a classificacao do SQL do proprio arquivo em vez de aceitar a declaracao: reprova migration sem declaracao, valor desconhecido, declaracao dupla e -- o caso perigoso -- `somente-dados` executando DDL. O criterio e privilegio e nao risco, entao `create index` conta. Piso de sanidade reprova o extrator que parar de ler, em vez de aprovar o vazio. O gate nao prova aplicacao: isso e estado operacional e vive fora do Git. Testes: `scripts/validar-migracoes-fora-de-banda.spec.mjs`. | `pnpm test:migracoes-fora-de-banda`; inventario por `pnpm audit:migracoes-fora-de-banda` | Bloqueia merge no job de governanca |
| Origem do backend no BFF | Onze rotas publicas de `app/api` traziam cada uma a sua copia de `OCTACLIN_BACKEND_URL ?? NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'`. O prefixo `NEXT_PUBLIC_` existe para embarcar o valor no bundle do navegador, entao a decisao de para onde o **servidor** manda trafego estava numa variavel cujo proposito e o oposto -- e nao documentada em lugar nenhum. Em 2026-09-03 o web de staging estava sem `OCTACLIN_BACKEND_URL`: o login caiu e as onze rotas seguiram verdes pela variavel legada, que e o desvio mais dificil de diagnosticar. A decisao passa a ser unica (`obterApiUrlBff`), falha fechada em producao e mantem o localhost so fora dela. O gate tem duas metades: estrutura -- nenhuma rota de `app/api` le `process.env`, nenhum modulo de servidor le `NEXT_PUBLIC_*` fora de excecao declarada por nome com justificativa, e `OCTACLIN_BACKEND_URL` e lida num ponto so -- e comportamento, contra o modulo real compilado, provando a falha fechada, a ausencia de resgate pela variavel publica e que a validacao de URL nao foi afrouxada. Testes: `octaclin-web/scripts/origem-backend-bff.spec.ts`, `octaclin-web/scripts/test-origem-backend-bff.mjs`. | `pnpm --dir octaclin-web test:origem-backend:bff`, incluido em `pnpm --dir octaclin-web test:authz` | Bloqueia merge no job web |
| Agrupamento de atualizacao de dependencia | O Dependabot agrupa por semver, e para `0.x` o semver mente: pela especificacao, projeto abaixo de `1.0.0` pode quebrar em qualquer minor, e frameworks usam isso -- cada `0.x` do React Native e um major dele. Sem exclusao, o grupo "minor e patch" entrega major de framework como rotina, contra a secao 16 da politica de supply chain. Cada grupo npm declara as dependencias `0.x` do componente em `exclude-patterns`. Lista por nome envelhece, entao o gate nao a confere contra si mesma: ele le os `package.json`, calcula as dependencias `0.x` e reprova nas duas direcoes -- a que entrou sem exclusao e a exclusao ociosa de pacote que chegou a `1.0`. Leitura fail-closed (grupo nao encontrado lanca) e piso de sanidade contra a varredura que parou de achar. Testes: `scripts/validar-grupos-dependabot.spec.mjs`. | `pnpm test:grupos-dependabot` | Bloqueia merge no job de governanca |
| Coerencia da versao do Node | A versao do runtime esta declarada em quatro lugares e eles divergiam em silencio: `NODE_VERSION` do CI, `FROM node:<major>` dos Dockerfiles, `engines.node` dos manifests e `@types/node`. Os PRs #180 e #181 propunham subir so a imagem base para `node:26-alpine` com o CI em 22 -- a imagem publicada deixaria de ser a imagem testada, e nenhum check mostrava. O gate compara os tres primeiros e exige igualdade. `@types/node` fica como divergencia **declarada com prazo** (26 sobre runtime 22) porque o alinhamento obvio nao e executavel: `@types/node@22.x` puxa `undici-types@6.21.0`, recusado pelo `trustPolicy: no-downgrade`; ela fecha subindo o runtime, e o gate reprova depois de 2026-10-28. Leitura fail-closed e piso de sanidade contra comparacao parcial. Testes: `scripts/validar-versao-node.spec.mjs`. | `pnpm test:versao-node` | Bloqueia merge no job de governanca |
| Notificacoes in-app | Notificacao nao atravessa tenant nem escopo de profissional: destinatarios sao resolvidos por papel, evento sem dono nao vai para profissional nenhum, e leitura/marcacao filtram pelo `usuarioId` do JWT. Reentrega de webhook nao infla o contador. Testes: `octaclin-backend/src/modulos/notificacoes/dominio/destinatarios-notificacao.spec.ts`, `octaclin-backend/src/modulos/notificacoes/aplicacao/registrar-notificacao.spec.ts`, `octaclin-backend/src/modulos/notificacoes/aplicacao/servico-notificacoes.spec.ts`. | `pnpm --dir octaclin-backend test --runInBand` | Bloqueia deploy |
| Preferencias e resumos de notificacoes (Fase 309) | Classes obrigatorias continuam imediatas; modos/fuso/email sao snapshots prospectivos e autorizados por papel/tenant. Geração agrega uma vez sob lock do usuário, DTO não expõe conteúdo clínico, e email usa claim durável sem retry incerto; desligar email cancela itens não iniciados. Testes: specs de política, writer, preferências, serviço de notificações e processador de email; migration 1065; harness BFF; Playwright desktop/mobile + axe. | Backend Jest, typecheck/build; Web `test:notificacoes:bff`, `test:authz`, lint/build/Playwright; migration governance; PostgreSQL/RLS Testcontainers. | Código integrado pelo PR #386 (`34d186ec`); CI principal pós-merge `38000687212` aprovado e step Testcontainers do CI da PR 310 confirmado como SUCCESS neste ciclo. O timeout local anterior é histórico, não bloqueador atual de merge. Migration 1065 aplicada em ambiente operacional não foi consultada; revisão específica e prova do ambiente antecedem rollout. |
| Privacidade de notificacoes por papel | `Collaborator` recebe somente eventos operacionais; resposta de formulario clinico vai apenas para `SuperAdmin` e profissional responsavel. Testes: `destinatarios-notificacao.spec.ts` e `registrar-notificacao.spec.ts`. | `pnpm --dir octaclin-backend test --runInBand` | Bloqueia deploy |
| Exportacao CSV | Celula vinda de input do usuario nao vira formula na planilha da clinica (`=`, `+`, `@`, tab), e citacao/escape seguem uma unica implementacao para todas as exportacoes. Teste: `octaclin-backend/src/infraestrutura/exportacao/csv.spec.ts`. | `pnpm --dir octaclin-backend test --runInBand` | Bloqueia deploy |
| Importacao em massa de pacientes | Nenhuma linha do arquivo some sem relatorio: 200 linhas com 5 invalidas produzem 195 criados e as 5 acusadas pelo numero da linha **do arquivo original**, inclusive com campo multilinha. Reimportar o mesmo arquivo nao duplica ninguem. Testes: `servico-importacao-pacientes.spec.ts` e `infraestrutura/exportacao/csv.spec.ts`. | `pnpm --dir octaclin-backend test --runInBand` | Bloqueia deploy |
| Escopo de exportacao e importacao em massa | Exportacao sai da listagem que ja aplica o escopo (nunca de consulta paralela), o CSV da agenda nao carrega bloqueio do Google e Professional importa so para a propria carteira — o `profissionalResponsavelId` do corpo e ignorado. Testes: `servico-pacientes.spec.ts`, `servico-agenda.spec.ts`, `servico-importacao-pacientes.spec.ts`, `controlador-pacientes.spec.ts`. | `pnpm --dir octaclin-backend test --runInBand` | Bloqueia deploy |
| TLS da conexao com o Postgres | A verificacao de cadeia e de hostname nao pode ser desligada em nenhum ambiente, e uma matriz de combinacoes de ambiente prova que nenhuma configuracao resolve para verificacao desligada; `sslmode` permissivo e TLS ausente reprovam em staging/producao; handshake real contra CA sintetica aceita o certificado confiavel e recusa CA incorreta, hostname incompativel e ausencia de ancora. A tag GCM tem tamanho fixo de 16 bytes na estrutura e na chamada ao Node. Testes: `octaclin-backend/src/infraestrutura/banco-dados/ssl-postgres.spec.ts` e `octaclin-backend/src/infraestrutura/banco-dados/ssl-postgres.handshake.spec.ts`. | `pnpm --dir octaclin-backend test --runInBand` | Bloqueia deploy |
| Envelope e rotacao da cifra de dados sensiveis | Escrita usa somente o envelope v1 com versao, key-id e AAD; ciphertext legado continua legivel; adulteracao em versao, key-id, IV, tag ou conteudo e payload truncado sao recusados; chave ausente ou curta derruba staging/producao; dual-read le a chave anterior e escreve so com a atual; a chave de cifra e distinta da chave do indice HMAC, cujo formato permanece identico ao ja gravado. Testes: `octaclin-backend/src/infraestrutura/seguranca/criptografia-envelope.spec.ts`, `octaclin-backend/src/infraestrutura/seguranca/criptografia-dados-sensiveis.spec.ts` e `octaclin-backend/src/infraestrutura/seguranca/ambiente-execucao.spec.ts`. | `pnpm --dir octaclin-backend test --runInBand` | Bloqueia deploy |
| Uploads e storage clinico | A inspecao do arquivo confirmado le a copia imutavel promovida (nunca o objeto pendente ainda reescrevivel pelo cliente); imagens tem largura/altura/pixels reais validados contra decompression bomb e metadado EXIF/GPS removido sem decodificar pixels; conteudo passa por inspecao antimalware que falha fechado em timeout/erro; exclusao so e considerada concluida apos HEAD confirmar ausencia no storage. Testes: `octaclin-backend/src/infraestrutura/armazenamento/servico-armazenamento-objetos.spec.ts`, `octaclin-backend/src/infraestrutura/armazenamento/sanitizacao-imagem.spec.ts`, `octaclin-backend/src/infraestrutura/armazenamento/servico-antimalware.spec.ts`, `octaclin-backend/src/modulos/mobile/aplicacao/servico-mobile.spec.ts`. | `pnpm --dir octaclin-backend test --runInBand` | Bloqueia deploy |
| Backup, restore e tenancy recuperada | O workflow confirma banco e role reais, dump/checksum/objeto cifrado, compara migrations e tabelas entre origem e destino e inventaria dinamicamente toda tabela com `tenant_id`, exigindo RLS habilitada, forcada e policy completa. O restore real em banco dedicado mede RPO de 24h e RTO de 30min; Object Lock so e declarado quando COMPLIANCE e retencao do objeto sao comprovados. Testes: `scripts/test-backup-producao.mjs`; prova externa: workflow `Backup producao` com `restore_test=true`. | `pnpm test:backup-producao` e restore real autorizado | Bloqueia o PR 53; `SKIPPED` nao aprova |
| Registro de migrations | A configuracao TypeORM referencia explicitamente todas as migrations presentes; o teste deriva o nome esperado pelo contrato estrito `<timestamp>-<NomeClasse>.ts`, reprova arquivo fora do padrao e compara a lista completa sem abrir caminho dinamico. Teste: `octaclin-backend/src/infraestrutura/banco-dados/opcoes-typeorm.spec.ts`. | Backend Jest | Bloqueia deploy |
| Schema de producao atras do codigo | `/health/detalhado` marca `checks.migracoes` como falha quando ha migration pendente. Cobre o vao que o registro acima nao alcanca: aquele garante que a migration existe no codigo, este que ela foi aplicada no banco. Teste: `octaclin-backend/src/modulos/saude/servico-saude.spec.ts`. | Backend Jest e `curl /health/detalhado` apos cada deploy com migration | Bloqueia go-live da fase |
| Acessibilidade da web (rotas, estados e jornadas por teclado) | 33 rotas de console, portal e superficies publicas passam por axe-core (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`), nome acessivel, foco visivel na tabulacao, padroes ARIA de modal/abas/menu e cinco jornadas completas somente por teclado. Teste: `octaclin-web/tests/visual/acessibilidade.spec.mjs`. | `pnpm --dir octaclin-web test:a11y`; no CI roda dentro de `pnpm --dir octaclin-web smoke:visual` | Bloqueia o job Demo local smoke |
| Reflow, zoom e reducao de movimento na web | Nove rotas continuam operaveis a 200% e 400% de zoom, em retrato e paisagem, com o espacamento de texto da WCAG 1.4.12 e sem rolagem em dois eixos; `prefers-reduced-motion` neutraliza animacoes. Teste: `octaclin-web/tests/visual/reflow-visual.spec.mjs`. | `pnpm --dir octaclin-web test:reflow`; no CI roda dentro de `pnpm --dir octaclin-web smoke:visual` | Bloqueia o job Demo local smoke |
| Matriz de acessibilidade afirmar cobertura inexistente | A matriz documental e confrontada com o codigo: script ausente do `package.json`, spec removido, bloco de teste renomeado, rota nao visitada, project do Playwright inexistente, gate desconectado do CI, resultado manual travestido de automatizado e leitor de tela nativo declarado PASS reprovam. Testes: `scripts/test-matriz-acessibilidade.spec.mjs` sobre `docs/governance/matriz-acessibilidade.json`. | `pnpm test:a11y:matriz` | Bloqueia o job Governanca de repositorio |
| Acessibilidade do aplicativo Expo | Controles do mobile mantem papel, nome, estado e alvo de toque de 44 pt; icone de fonte fica fora da arvore de acessibilidade nas tres plataformas; toda tela expoe cabecalho; a paleta preserva o contraste de texto e de limite de controle. Le codigo-fonte: impede regressao das correcoes do PR 33, **nao** valida o que TalkBack e VoiceOver falam. Teste: `octaclin-mobile/scripts/auditoria-acessibilidade.spec.mjs`. | `pnpm --dir octaclin-mobile test:a11y` | Bloqueia o job Mobile Expo do CI; distribuicao mobile segue NO-GO |
| PWA e dado clinico offline | Service worker limita cache a assets publicos; fila de check-in/formulario usa AES-GCM com chave apenas em memoria, idempotencia server-side e purge no logout/401. Testes: `octaclin-web/scripts/test-pwa-seguranca.mjs`, `octaclin-web/tests/visual/pwa-portal.spec.mjs`, specs de portal e questionarios. | `pnpm --dir octaclin-web test:pwa` e Jest focado do backend | Bloqueia deploy da PWA |
| Supply chain dos workflows | Actions remotas usam somente SHA completo de 40 caracteres e preservam a versao em comentario para atualizacao pelo Dependabot; tags, branches, SHA abreviado e pin sem versao documentada reprovam. Teste: `scripts/validar-actions-imutaveis.spec.mjs`. | `pnpm test:actions-imutaveis` | Bloqueia o job Governanca de repositorio |
| Injecao em scripts de deploy e falso verde do preflight | Expressoes do GitHub Actions nao podem ser interpoladas diretamente em blocos `run`; inputs, matriz e secrets entram por `env` e sao usados como variaveis entre aspas. Payloads sinteticos com quebra de aspas, substituicao de comando e crases reprovam. O preflight encapsula comandos nativos e uma regressao substitui Git por um executavel que retorna `42`, exigindo falha fechada sem imprimir sucesso. Testes: `scripts/validar-workflows-sem-injecao.spec.mjs` e `scripts/validar-preflight-fail-closed.spec.mjs`. | `pnpm test:workflows-seguros` | Bloqueia o job Governanca de repositorio |
| Triagem factual de seguranca | O snapshot canonico cobre cada alerta CodeQL, Semgrep, Trivy e Dependabot exatamente uma vez; duplicatas apontam para um alerta primario e achados confirmados exigem fonte, sink, pre-condicoes, mitigacoes, impacto, severidade e PR de remediacao. O SQ-3 liga os tres alertas Semgrep remanescentes a fonte, sink e entrada controlavel em `docs/governance/RELATORIO_SEMGREP_SQ3_2026-09-08.md`, remove as construcoes alertadas sem supressao e exige SARIF limpo antes do fechamento. Teste: `scripts/validar-triagem-seguranca.spec.mjs` sobre `docs/governance/triagem-seguranca-pr37.json`. | `pnpm test:triagem-seguranca` e workflow Semgrep | Bloqueia o job Governanca de repositorio e o PR |
| Inventario ativo de Security & Quality | Todo alerta aberto esta coberto exatamente uma vez em `docs/governance/inventario-security-quality.json`, com owner, revisao e onda de destino; segredo ativo falha fechado. Com `gateEncerramentoSq4`, investigacao pendente e critical/high ainda corrigivel reprovam; `aguardando_upstream` com patch informado exige `bloqueioUpstream` do artefato suportado. | `pnpm test:inventario-security-quality` | Bloqueia merge no job de governanca |
| Versao do package manager | Uma unica versao exata de pnpm em `package.json` dos quatro componentes, `PNPM_VERSION` do CI e `corepack prepare` dos Dockerfiles; major solto, divergencia entre fontes e `corepack enable` sem versao fixada reprovam. Teste: `scripts/validar-versao-pnpm.spec.mjs`. | `pnpm test:versao-pnpm` | Bloqueia o job Governanca de repositorio |
| Lifecycle script de dependencia e instalacao congelada | Executa o pnpm real contra fixtures sinteticas servidas por registry local efemero: dependencia com lifecycle nao aprovada reprova a instalacao e nao executa o script, dependencia aprovada instala e executa, manifest divergente do lockfile reprova o modo congelado. Tambem verifica que nenhum `pnpm-workspace.yaml` liga `dangerouslyAllowAllBuilds` ou `trustLockfile`, nem desliga integridade do store. Testes: `scripts/validar-instalacao-congelada.spec.mjs`, `scripts/registry-fixture-local.mjs`. | `pnpm test:instalacao-congelada` | Bloqueia o job Governanca de repositorio |
| Excecoes de supply chain | Toda excecao exige owner, justificativa util, alcance, controle compensatorio e prazo de no maximo 180 dias; excecao vencida, com curinga amplo em versao ou com id duplicado reprova. Cada `trustPolicyExclude` precisa de excecao correspondente. Vulnerabilidades aprovadas geram o `.trivyignore.yaml` efemero com ids, caminhos e vencimento vindos do mesmo ledger; supressao ampla ou paralela nao e aceita. Teste: `scripts/validar-excecoes-supply-chain.spec.mjs` sobre `docs/governance/excecoes-supply-chain.json`. | `pnpm test:excecoes-supply-chain` | Bloqueia o job Governanca de repositorio e alimenta o workflow Trivy |
| Runtime minimo dos containers | O estagio final dos tres Dockerfiles precisa declarar `USER` diferente de root e `HEALTHCHECK` usando apenas o runtime ja presente. O workflow constroi cada imagem e inspeciona `Config.User` e `Config.Healthcheck`, evitando aprovar apenas texto estatico. | `pnpm test:dockerfiles-runtime` e job `Imagem ... (build e identidade)` | Bloqueia o job Governanca de repositorio e o workflow Trivy |
| Licencas de dependencias | Classificacao SPDX por token com semantica de `OR`/`AND` (nunca substring, que confunde GPL com LGPL e AGPL); licenca bloqueada reprova, licenca de revisao obrigatoria exige revisao registrada para aquele pacote e licenca desconhecida exige excecao datada. O inventario real instalado de backend, web e mobile e auditado no CI. Testes: `scripts/validar-licencas.spec.mjs` sobre `docs/governance/politica-licencas.json`. | `pnpm test:licencas` e `node scripts/validar-licencas.mjs node_modules` em cada app | Bloqueia o job Governanca de repositorio e os jobs de app |
| Reprodutibilidade do lock Python | O lock do AI service traz todo o grafo transitivo em versao exata com hash, coerente com as dependencias diretas e com cabecalho de origem; requisito sem hash, versao frouxa, direta ausente ou versao divergente reprovam. No CI, hash adulterado precisa reprovar `pip install --require-hashes`. Teste: `scripts/validar-lock-python.spec.mjs` sobre `octaclin-ai-service/requirements.lock.txt`. | `pnpm test:lock-python` | Bloqueia o job Governanca de repositorio e o job AI FastAPI |
| Reproducao e cobertura do SBOM | Duas execucoes do Trivy sobre o mesmo commit precisam gerar inventario semantico identico apos normalizar `serialNumber` e timestamp; diferenca de pacote, versao, PURL, relacao ou licenca reprova. A cobertura exige um componente conhecido de backend, web, mobile e AI service, para detectar o sumico de um ecossistema inteiro. Teste: `scripts/validar-sbom.spec.mjs`. | `pnpm test:sbom` e `node scripts/validar-sbom.mjs sbom.cyclonedx.json sbom.cyclonedx.repeticao.json` no workflow Trivy | Bloqueia o job Governanca de repositorio e o job Trivy |
| Risco novo de dependencia no PR | `actions/dependency-review-action` compara base e head e reprova `critical/high` novo ou licenca da lista bloqueada introduzida pelo PR, sem transformar divida historica ja triada em bloqueio cego. | Workflow `Dependency Review` em `pull_request` | Bloqueia o PR |

## Execucao minima

O roteamento de CI por diff e o resultado dos jobs sao cobertos por
`scripts/classificar-impacto-pr.spec.mjs` e `scripts/validar-pr-gate.spec.mjs`.
Arquivo desconhecido ativa suite completa; job necessario `SKIPPED` reprova o
`PR Gate`. O procedimento e limites estao em
`docs/governance/CI_IMPACT_AWARE.md`.

```powershell
node --test scripts/classificar-impacto-pr.spec.mjs scripts/validar-pr-gate.spec.mjs
pnpm test:confiabilidade
pnpm test:redacao-auditoria
pnpm test:resposta-auditoria
pnpm test:migracoes-fora-de-banda
pnpm test:grupos-dependabot
pnpm test:versao-node
pnpm test:a11y:matriz
pnpm test:actions-imutaveis
pnpm test:guardas-controladores
pnpm test:workflows-seguros
pnpm test:triagem-seguranca
pnpm test:versao-pnpm
pnpm test:excecoes-supply-chain
pnpm test:licencas
pnpm test:lock-python
pnpm test:sbom
pnpm test:instalacao-congelada
pnpm --dir octaclin-backend test --runInBand
pnpm --dir octaclin-web lint
pnpm --dir octaclin-web typecheck
pnpm --dir octaclin-web test:apis-dinamicas
pnpm --dir octaclin-web test:authz
```

Antes de producao, executar tambem `pnpm test:e2e:criticas`, validar
`/health/detalhado` e realizar uma acao real controlada para cada integracao
habilitada.

## Transporte dos scripts de pesquisa Fase 314

Scripts opt-in fora do runtime: transporte HTTPS com allowlist explícita por
chamador, porta443/TLS padrão, rejeição de credenciais/fragmentos/controles e
nenhum redirecionamento. Fontes OMS conservam SHA256; coletor Oxford conserva
entradas sintéticas, validações e tolerâncias. Testes offline:
`scripts/research/fase314/test_https_research.py` e `test_references_security.py`,
executados na governança CI. Não comprova direitos de uso ou G01.


## PA05 — apresentação por versão

Cifra, identidade/revisão do rascunho, replay, corrupção, clone e allowlist
paciente são cobertos por `apresentacao-plano.spec.ts`,
`dtos-apresentacao-plano.spec.ts`, specs de serviço/portal/controlador e
`apresentacao-planos.migracao.spec.ts` no backend. Concorrência save/save,
save/publicação, leitura/transferência e RLS estão nos casos PA05 de
`rls-isolamento-tenant.integracao.spec.ts`, executados pelo gate
`pnpm --dir octaclin-backend test:rls:testcontainers` no CI.

`octaclin-backend/scripts/test-pa05-postgres-local.cjs` é fixture alternativa
opt-in para PostgreSQL15 descartável quando Docker VFS não comporta a imagem
HA. Não valida Timescale/hypertables nem pgvector; não substitui o gate integral.
A rota de preview também exige sessão/permissão e descarta escopo arbitrário,
provados por `pnpm --dir octaclin-web test:planos-alimentares:bff`.
UI/PDF implementados; testes sintéticos em
`octaclin-web/tests/visual/fase-320-pa05-apresentacao.spec.mjs` e
`octaclin-web/tests/visual/portal-paciente.spec.mjs` cobrem CAS/409, corrupção,
projeção privada, print media, troca de plano/edição durante GET pendente,
escolha atual e limite de opções. Revisão estática R4 independente PASS após
quatro correções; evidências em `docs/governance/REVISAO_R4_PA05_2026-10-14.md`.
Gates finais/CI da entrega PA05 permanecem pendentes até T09.


## PA07 — coordenação local da edição entre abas

R4 por integridade do rascunho clínico. Trava local nunca substitui autorização,
CAS, transação ou RLS. Sem documento clínico no canal/storage, takeover por
timeout/steal, retry cego ou rebase de conteúdo antigo sobre revisão nova.
Núcleo/adapter/save: `octaclin-web/scripts/coordenacao-abas-plano.spec.ts`,
`octaclin-web/scripts/coordenacao-abas-plano-nativa.spec.ts` e
`octaclin-web/scripts/coordenador-edicao-plano.spec.ts`, executados pelo runner
de nutrição já incluído em `test:authz`. Prova inicial com duas páginas e APIs
nativas: `octaclin-web/tests/visual/pa07-coordenacao-abas.spec.mjs`.
Integração T05 cobre consulta, retomada com releitura, envio em voo, retorno
dirty, recarga explícita e cópia pendente invalidada pela geração, inclusive
após perder/retomar posse. Fixture PostgreSQL15 prova CAS/RLS de planos; não
substitui o gate integral de extensões no CI. Bloquear integração final sem
regressões aplicáveis, revisão cruzada quando disponível e CI do HEAD; não
confundir revisão própria com independente. Evidências/resultados:
`docs/governance/EVIDENCIAS_PA07_NUCLEO_2026-10-16.md` e
`docs/governance/RELATORIO_PA07_2026-10-16.md`.

## PA06 — núcleo de autosave e edição parcial (primeira entrega)

CAS geral por geração/revisão e adesão monotônica não substituem CAS PA05.
Documento editorial cifrado incompleto não habilita revisão/publicação/prévia nem
expõe materialização anterior como atual. Publicada independe de corrupção da
cópia editorial. Specs `dtos-edicao-plano`, `servico-planos-alimentares`, controlador
e `edicao-planos.migracao` cobrem contrato/limites/cifra/replay/projeções/overflow.
Casos PA06 em `rls-isolamento-tenant.integracao.spec.ts` comprovam FORCE RLS/role,
NULL, cifra, concorrência save/save/revisão/publicação e leitura/save com barreiras,
isolamento, carteira, transferência e revogação. Fixture alternativa PA04–PA06
PostgreSQL15 omite extensões e não substitui gate integral `test:rls:testcontainers`.

`coordenador-edicao-plano.spec.ts` executa dentro de `test:nutricao-plano`/`test:authz`:
relógio60s, último pedido, ACK obsoleto, manual, suspensão, erros e cleanup.
`planos-alimentares-bff.spec.ts` cobre nova rota, sessão/permissão/CAS/status/no-store.
UI/T07/T08 implementada. Testes visuais cobrem texto parcial, avaliação não
selecionada, ausência de autosave ao abrir, ACK sem perda de edição, totais
canônicos, retry de rejeição conhecida, saída durante request e acessibilidade.
Percentuais crus opcionais têm allowlist e conversão separada sem arredondar.
Revisão cruzada estática e gates integrados T09/T10 em finalização; detalhes em
`docs/governance/EVIDENCIAS_PA06_NUCLEO_2026-10-15.md`. Bloqueia integração final
se faltar prova de perda de edição, isolamento, concorrência ou migration aditiva.

## PA06 — ativação operacional (segunda entrega)

Risco R4: delivery e cálculos vigentes dependem de tenant/paciente/identidade,
FORCE RLS, revisão operacional própria e isolamento de snapshots publicados.
Migration1074 cria estado/vínculo/eventos separados. Prova local descartável
`node octaclin-backend/scripts/test-pa05-postgres-local.cjs --ativacao --inventario`
ensaia o backfill em schema real com owner NOBYPASSRLS e fixtures sintéticas,
mais inventário global de RLS e negação de leitura sem contexto. Omite exatamente
as extensões pgvector/Timescale e não substitui o gate integral de CI.

Regressões PA06b cobrem empate de publicações, restauração de tenant, save
parcial/reordenação/remoção/reinserção/clone preservando OFF, replay de linha
removida, guard de writer legado, CAS/no-op/evento inicial e append-only,
concorrência OFF/publicação nas duas ordens e OFF/escolha, múltiplos planos
paginados, carteira/tenant e impressão paciente versus histórico preservado.
Vínculo ausente oculta conteúdo e torna resumo indisponível; dados faltantes não
viram zero. DTOs/rotas validam booleano/revisão/UUID/limites e no-store.

Revisão cruzada automatizada por agente diferente da autoria encontrou dois
pontos (impressão ignorava OFF; publicação inicial não invalidava CAS), corrigidos
e reinspecionados. Não representa revisão humana externa nem validação da UI.
T08b/BFF/Playwright e CI desta entrega ainda precisam ser concluídos antes de
propor merge. Evidências: docs/governance/EVIDENCIAS_PA06_ATIVACAO_2026-10-16.md.

## FOOD01 — biblioteca de medidas caseiras

Risco R4: catálogo personalizado tenant/profissional e porções clínicas. Testes
`octaclin-backend/src/modulos/planos-alimentares/dominio/medidas-caseiras.spec.ts`
e `octaclin-backend/src/modulos/planos-alimentares/aplicacao/servico-medidas-caseiras.spec.ts`
cobrem conversão exata/limites, autorização, cipher/projeção, CAS e idempotência.
Os recortes FOOD01 de `rls-isolamento-tenant.integracao.spec.ts` usam PostgreSQL
real descartável: medidas pessoais/clínica, FK composta, RLS sem tenant/tenant
errado, criação/PATCH concorrentes, transferência e aplicação/desativação sob
locks. Snapshots do rascunho conservam a referência já aplicada, com schema
versionado, sem consultar biblioteca alterada; nova aplicação revalida acesso.
Null explícito desvincula e omissão legada não destrói fatos/proveniência.

Migration1075 aditiva tem teste de contrato e entra no inventário TypeORM;
prova local de extensões continua parcial, não substitui Testcontainers do CI.
Testes HTTP/DTO/editorial e serviço de planos cobrem negações e corrupção.
BFF exige sessão/permissão, UUID, paginação allowlist e corpo limitado; erros
preservam `no-store`. Testes Web cobrem aritmética, cópias sem descriptor e
Playwright FOOD01/PA07 desktop/mobile: autosave sem perder cadastro, conflito409
sem retry, paginação/escopos, resposta tardia descartada, quantidade parcial,
null manual e referência ausente. Axe focado no seletor. Revisão própria não é
independente. Resultados/limites:
`docs/governance/EVIDENCIAS_FOOD01_BACKEND_2026-10-17.md` e
`docs/governance/EVIDENCIAS_FOOD01_WEB_2026-10-17.md`.

## FOOD02 — alimentos reutilizáveis e composição aplicada

R4: biblioteca cifrada, autorização por tenant/criador, idempotência/CAS,
normalização exata e preservação de referências. Contratos/valores e ausência
são exercitados em
`octaclin-backend/src/modulos/planos-alimentares/dominio/alimentos-personalizados.spec.ts`.
Intenção/snapshot e replay/omissão/null são exercitados em
`octaclin-backend/src/modulos/planos-alimentares/dominio/aplicacao-alimentos-personalizados.spec.ts`.
Projeção aninhada explícita e preservação do legado:
`octaclin-backend/src/modulos/planos-alimentares/aplicacao/projecao-composicao.spec.ts`.

Os recortes FOOD02 do inventário PostgreSQL testam RLS, FK/XOR, vínculo,
transferência, criação/CAS concorrentes e as duas ordens de aplicar/desativar,
sem acesso a banco externo. Gate local não inclui Timescale/pgvector. Web/BFF e
CI final continuam pendentes no checkpoint backend; evidências/limites em
`docs/governance/EVIDENCIAS_FOOD02_BACKEND_2026-10-17.md`.

## FOOD04 — grupos de substituições e administração segregada

R4: biblioteca cifrada/HMAC, capacidades próprias de compartilhar/administrar,
tenant/criador e ausência de acesso pessoal ou clínico pela administração.
Provas em `servico-grupos-substituicoes.spec.ts`,
`fontes-grupos-substituicoes.spec.ts` e `controlador-grupos-substituicoes.spec.ts`
sob `octaclin-backend/src/modulos/planos-alimentares/` (aplicação/apresentação).

Idempotência, CAS e FORCE RLS são exercitados na migration
`1720000001078-GruposSubstituicoes.integracao.spec.ts` em PostgreSQL descartável,
role não-owner/NOBYPASSRLS. Recortes FOOD04 do inventário
`rls-isolamento-tenant.integracao.spec.ts` cobrem fontes reais, save, carteira e
serialização com arquivo. O runner oficial `test:rls:testcontainers` inclui as
duas superfícies; existir teste ou usar uma adaptação local sem extensões não
substitui a execução da cadeia oficial.

`dominio/aplicacao-grupos-substituicoes.spec.ts` prova dedup por identidade/peso,
porção divergente explícita, flags novas falsas, ação vinculada ao pai inclusive
no primeiro pedido, replay e preservação de cópia já salva. O spec do serviço
de planos verifica proveniência cifrada, nova versão e bloqueio do PATCH legado
que não transporta essa origem. A projeção explícita remove os metadados internos.

BFF profissional/admin: `octaclin-web/scripts/planos-alimentares-bff.spec.ts`,
executado por `test:planos-alimentares:bff` e `test:authz`. Respostas selecionam
campos e rejeitam grupo pessoal no canal administrativo; pedidos têm limite,
allowlist e sessão anterior à leitura. Cópias factuais PA02 não transplantam a
autoridade do grupo, conforme `scripts/copia-refeicoes-plano.spec.ts` da Web.

UI/autosave/posse/undo, Playwright desktop/mobile/a11y, revisão R4 identificada e
CI do HEAD completo continuam gates separados. Estado observado, comandos e
limites: `tasks/execucao-pos-320-food04.md`; aceite: `tasks/todo-pos-320-food04.md`.
Rollout exige autorização própria, migration aditiva fora de banda e leitor
compatível com snapshots; rollback não apaga tabelas nem histórico.

### FOOD06 — apresentação factual e invalidação compartilhada

O detalhe de micronutrientes usa a seleção PA06 e não habilita referências
científicas. Consumidor valida/projeta schema, revisões e cobertura sem criar um
segundo somador; desconhecido não vira zero. Toda invalidação do pai deve retirar
imediatamente o resultado da filha, abortar pedidos e impedir repintura tardia
enquanto o contexto estiver em revalidação/conflito/erro.

Provas versionadas: `scripts/micronutrientes-factuais.spec.ts`, o harness de
seleção PA06 e `tests/visual/food06-tabela-factual.spec.mjs` na Web; regressão
conjunta com `pa06-calculo-combinado.spec.mjs`. Os casos exercitam foco, online,
recálculo, revogação, seleção alterada, resposta tardia,409, payload inválido,
zero/ausência, teclado/axe e ampliação de texto em desktop/mobile.

Não equivalem a usuário real, AT humana ou nova prova de RLS. Backend/autorização
são os da integração factual; não há mudança de banco nesta UI. Revisão R4,
comandos/limites, UX B/C e estado do CI: `tasks/food06-interface-factual.md`.
Todas as melhorias FOOD06 continuam obrigatórias; direitos/G06 e funcionalidades
não implementadas não são liberados pela cobertura da tabela.

### FOOD06 — referências DRI (T1–T3)

Comparação com DRI adulta só por opt-in `incluirReferencias`; sem a flag, toda
resposta fica idêntica. Nascimento e data vêm do servidor, depois da carteira e
na mesma transação; somente `Professional`. O registro factual com contexto
confirmado grava só a identidade da versão DRI (envelope interno v2, sem marcador
`bases.referencia`, para que histórico e `/comparar` não mudem sem opt-in) e a
projeção usa essa versão e o contexto gravados. Contexto inelegível também grava a
versão adulta; a projeção o declara não elegível. Registro v1 fica `registro_sem_referencias`,
e versão gravada desconhecida fica `versao_referencias_indisponivel`: nunca há
recálculo com a versão atual. ND nunca vira zero; UL só para o total abrangido.

Provas no módulo backend de planos: `referencias-dri`, `comparacao-referencias`,
`dtos-analise-micronutrientes`, o bloco T3a de `servico-planos-alimentares`,
`leitor-registro-analise-factual` (v1/v2 e adulterações),
`projecao-referencias-registro`, `relatorio-analise-factual` e o controlador
HTTP de registros, com registros v1 congelados em `aplicacao/fixtures` (bytes do
escritor anterior) e a integração 1081 em PostgreSQL. Limites: a fixture de
contrato Web da forma `calculado` entra com a T4. A captura repetida com a mesma
chave depois do deploy recebe 409 (conteúdo agora v2), como já ocorre ao cruzar a
meia-noite; o registro original existe. Nova versão DRI exige resolver a tabela
antiga pela identidade, ou todo registro existente fica
`versao_referencias_indisponivel`. Rollback: reverter só a escrita do v2 mantém
legíveis os registros v2 já gravados. Reverter também o leitor os torna ilegíveis
(falha fechada, sem corromper dado) e, como o histórico decifra a página inteira,
derruba o histórico e o `/comparar` de todo paciente com um registro v2.

### FOOD06 — referências DRI na tabela (T4a, Web)

Interface da análise ao vivo, só por opt-in do profissional. Sem o pedido o corpo é o de sempre e a
coluna Referência mostra "Não solicitada". Com ele, vão só as 7 confirmações; nascimento, idade e
elegibilidade são do servidor. O leitor Web falha fechado: comparação sobre nutriente parcial,
quantidade ou unidade fora da cobertura da mesma resposta, versão divergente, UL sem posição ou
posição contra os números, contexto inelegível com comparação. As respostas ficam só na memória da
tela do paciente aberto; mudar resposta ou seleção desativa a comparação (nunca números de outra
premissa) e só "dia completo" é reconfirmado.

Provas: `scripts/referencias-dieteticas-factuais.spec.ts` (leitor, textos, respostas e corpo),
`tests/visual/food06-referencias-tabela.spec.mjs` (desktop e celular, teclado, axe, ampliação de 200%)
e regressão dos specs FOOD06 existentes. Limites: a prova de PDF real (`FOOD06_PDF_REAL`) e o
relatório ficam na T4b; sem leitor de tela real nem pessoas; o texto de RDA/AI/UL aguarda validação
de conteúdo por quem responde por ele; filtro "Comparáveis" e ordenação por percentual em BACKLOG.

### FOOD06 — referências DRI no relatório impresso (T4b, Web)

A comparação só entra na folha por escolha explícita no formato 2 ("Incluir comparação com
referências DRI nesta folha", desmarcada por padrão). Desmarcada, pedido e folha são os de antes.
Marcada, o servidor projeta a versão e o contexto gravados no registro; registro sem referências ou
com versão desconhecida chega como indisponível e a explicação fica só na tela, nunca no papel. A
impressão reconfere o relatório com a mesma escolha. Na folha, a seção começa em página nova com
"Como ler", fonte e a frase "Converse com seu nutricionista" na mesma página do início da tabela;
o aviso de total acima do UL é só para o profissional.

Provas: `scripts/relatorio-factual.spec.ts` (leitor e corpo do pedido) e
`tests/visual/food06-referencias-relatorio.spec.mjs`, com PDF real (`FOOD06_PDF_REAL=true`,
`pdftotext`) verificando página, ausência de textos de tela no papel e palavras proibidas. Limites:
sem rodapé repetido em cada página; sem leitor de tela real nem pessoas; texto de conteúdo pendente
de validação; histórico sem indicador (decisão futura).

### FOOD06 — indicador de referências no histórico (NUX-15, Web)

O histórico pede `incluirReferencias` e mostra por registro só um texto: "Referências registradas ·
tabela DRI de dd/mm/aaaa" ou "Sem referências registradas" (versão desconhecida tem texto próprio).
Sem números, percentuais nem tendência. O leitor valida a comparação do próprio registro contra a
cobertura dele (falha fechada) e descarta os valores; sem o pedido, o placeholder continua
obrigatório. Registro sem referências abre o relatório com a caixa já desabilitada e explicada.
Custo conhecido: o servidor devolve as 22 comparações de cada registro da página; se pesar em uso
real, o próximo passo é um campo leve só com o estado (mudança de backend, fora desta entrega).

Provas: `scripts/historico-micronutrientes-factuais.spec.ts` (indicador, motivos, corpo do pedido) e
`tests/visual/food06-referencias-relatorio.spec.mjs` (desktop e celular, PDF real), com regressão
dos specs de histórico, tabela e contexto.

### FOOD06 — núcleo de cenários M12 (T5, domínio puro)

`dominio/cenarios-dieteticos.ts`: um cenário original e de 1 a 6 alternativas, em memória, lado a lado.
Cada cenário é calculado sozinho pela PA06 (mesmo somador e cobertura): alternativas excludentes nunca
são somadas entre si nem com o original. As diferenças são as da prévia M04, original × alternativa
(ausente não vira zero); referências usam o comparador em lote da T2 com o contexto já resolvido, e sem
contexto ficam indisponíveis com motivo. Sinaliza escopo diferente, cenário sem itens e cobertura que
difere entre os lados. Resultado declara `simulacao_nao_gravada`; entrada fechada (chaves extras,
ids repetidos, rótulo com controle e excesso de alternativas são recusados) e sem ecoar conteúdo.

Prova: `dominio/cenarios-dieteticos.spec.ts` (23 casos, 6 mutações detectadas). Sem rota, persistência,
UI ou aplicação: API/BFF, interface com aviso de descarte e aplicação pelo fluxo M04 (CAS, fingerprint,
PA07) são PRs seguintes e continuam exigindo autorização e reautorização no servidor.

### FOOD06 — consistência entre saídas e canários (T6, M03-C2)

Uma única análise sintética passa por todas as saídas e exige os mesmos números e motivos. Servidor:
comparador ao vivo, projeção do registro, histórico e relatório formato 2 devolvem referências idênticas;
o total comparado é o da cobertura da mesma saída; o ajuste de tabagismo só existe com tabagismo
confirmado e nenhuma saída expõe nascimento, idade nem a resposta de tabagismo; campos extras
(canários) gravados no registro não atravessam nenhuma projeção. Web: o mesmo payload passa pelo leitor
da tabela ao vivo e pelo do relatório registrado e produz referências iguais; os textos da célula, dos
detalhes e da folha são os mesmos (a folha só omite o motivo do tabagismo); total adulterado é recusado
nos dois leitores; canários em campos extras não aparecem em leitores, textos nem mensagens de erro;
contexto fora do escopo mostra o mesmo motivo e nenhum número nos dois lados.

Prova: `aplicacao/consistencia-saidas-factuais.spec.ts` (backend, 4 casos) e
`octaclin-web/scripts/consistencia-saidas-factuais.spec.ts` (6 casos, no runner
`test:calculo-combinado-planos`). Mutações detectadas: folha revelando tabagismo, leitor ecoando campo
extra, leitor sem conferir o total com a cobertura, projeção vazando o contexto bruto e ajuste de
tabagismo removido. Limites: não cobre renderização React (sem rota de JSX neste runner; a tela é coberta
pelos Playwright da T4a/T4b) nem canários em logs de infraestrutura do provedor; o backend não registra
payload de comparação (sem `Logger` nesse caminho) e a falha do comparador vira 500 com mensagem fixa.

### FOOD06 — restrições alimentares individualizadas (contrato v2 da T8, M11)

Só contrato: nenhum teste, código ou schema novo, e o bloqueio B04 / critério M11-C2 continua aberto. O contrato v2 (`tasks/food06-m11-restricoes-contrato-v2.md`)
fixa a **matriz de decisão** (natureza e subtipo × confirmação × relação do item × avaliação × regra → resultado e ação de aplicar, seção 5.1), os
**20 critérios de aceite** do proprietário com o teste que prova cada um (seção 5.2) e os critérios de UX (seção 9.3). Propriedades a provar na implementação:
ausência de avaliação, avaliação vencida ou item sem classificação nunca produz `sem_conflito_registrado`; texto livre e resposta de questionário nunca alteram o motor;
restrição pendente não gera conflito confirmado; `em_reavaliacao` continua valendo; preferência nunca bloqueia; leite e lactose, trigo e doença celíaca são alvos distintos;
a **prévia e o aplicar usam a mesma função pura** e o fingerprint inclui revisão das restrições, versão do mapeamento, da regra e da composição (TOCTOU); isolamento por
tenant e carteira com resposta idêntica para inexistente e não autorizado; `SuperAdmin` sem carteira não lê; `Collaborator` e paciente não confirmam; CAS na confirmação;
`nao_contem_confirmado` sem evidência e `conflita` sem regra validada são recusados; auditoria e erros sem conteúdo clínico (canários); rollback por flag sem apagar dado.
A validação clínica da taxonomia, do mapeamento e das regras de aplicar não é substituível por teste.

### FOOD06 — tabelas de restrições alimentares (P1b, migration 1083, R4)

Migration **aditiva e vazia** (`1720000001083-RestricoesAlimentares.ts`), sem backfill, sem consumidor e **nunca aplicada em ambiente real**. Sete tabelas por
tenant com RLS `ENABLE` + `FORCE`, policies só por `app.tenant_id`, nenhuma policy de DELETE; histórico (revisões, reconfirmações, mapeamento local) append-only por
trigger por instrução `ENABLE ALWAYS`; estado sem DELETE/TRUNCATE e com transições mínimas no banco (revisão +1, identidade imutável, `inativa` e solicitação encerrada
terminais). Conteúdo clínico só em `bytea` cifrado pela aplicação; sem `razao` (Q4); mapeamento do tenant só `local_profissional`. Provas: spec estático
(`1720000001083-RestricoesAlimentares.spec.ts`) e integração em PostgreSQL 15 descartável com role runtime sem superuser/BYPASSRLS/ownership
(`…integracao.spec.ts`, `FOOD06_RESTRICOES_TESTCONTAINERS=true`, incluída em `test:rls:testcontainers`): RLS sem tenant e cross-tenant, FKs compostas, append-only
para runtime e owner (inclusive `session_replication_role = replica`), Q3, Q10, D7-a, origem e `down` (vazio remove; com linha recusa). Bloqueia merge qualquer
regressão desses testes. Não prova: aplicação em staging/produção (ATV-8), autorização por usuário (Q6), serviço/DTO (P2) nem conteúdo clínico (Q1).
Decisões D1–D4 da PR #531: `parcial` terminal com explicação e desfecho (domínio e banco); conteúdo clínico validado por `validarConteudoRestricao` e
escrito só pelo codec `codec-conteudo-restricao.ts`, que vincula a cifra a tenant, paciente, restrição e revisão e falha fechada (nunca vira ausência), com
guarda estática `guarda-escrita-restricoes.spec.ts`; reconfirmação com avaliação obrigatória e restrição opcional, individual nunca renova nem declara
ausência. Bloqueia merge: estado do banco divergente de `ESTADOS_SOLICITACAO`, consumidor das entidades sem o codec, ou cifra de outra linha aceita.
R3/R4 da revisão: os 10 campos `bytea` da 1083 passam pelo mesmo codec (`CAMPOS_CIFRADOS`, conferido contra as colunas da migration) com vínculo de campo, tenant, registro, revisão e paciente; a guarda cobre as 7 entidades e as 7 tabelas com listas nominais. Bloqueia merge: coluna cifrada fora do registro ou arquivo fora das listas citando as tabelas.
Parecer R4 independente (R4-01/R4-02): o `down` exige transação explícita e trava as 7 tabelas em ACCESS EXCLUSIVE antes de checar existência, com prova de duas conexões em PostgreSQL descartável; o codec recusa cifra acima do teto da coluna. Bloqueia merge: `down` sem o lock antes da checagem, `down` aceito fora de READ COMMITTED (snapshot fixo esconde escrita confirmada) ou cifra maior que o `octet_length` da 1083.

### FOOD06 — API de restrições clínicas (P2, R4, atrás da flag)

Serviços, controllers e projeções de `octaclin-backend/src/modulos/planos-alimentares/` (restrições, avaliação, reconfirmação,
solicitações e portal), delegação de carteira (`modulos/profissionais`) e vínculos de representação (`modulos/pacientes`, migration
1085). Tudo atrás da flag `restricoes.clinicas` (desligada), exceto `restricoes/disponibilidade`. Handoff em
`tasks/food06-p2-handoff.md`.

| Risco | Prova automatizada | Bloqueia merge |
| --- | --- | --- |
| Isolamento multi-tenant, carteira e paciente | `octaclin-backend/src/infraestrutura/banco-dados/rls-isolamento-tenant.integracao.spec.ts` (blocos P2), `1720000001083-RestricoesAlimentares.integracao.spec.ts`, `1720000001085-DelegacoesCarteiraEVinculosRepresentacao.integracao.spec.ts` (`pnpm -s test:rls:testcontainers`) | Outro tenant, outra carteira ou outro paciente lendo ou escrevendo; resposta diferente para inexistente e não autorizado |
| Autorização por papel e concessão | `autorizacao-restricao-clinica.spec.ts`, `autorizacao-pendencia-restricao.spec.ts`, `guarda-acesso-delegacoes.spec.ts`, specs `*.jwt.http.spec.ts` dos controllers | Collaborator ou paciente confirmando; Professional sem concessão vendo o que não registrou; papel decidido fora do backend |
| Portal e representante | `servico-portal-restricoes.spec.ts`, `servico-portal-restricoes.pedidos.spec.ts`, `dominio/projecao-portal-restricoes.spec.ts`, `controlador-portal-restricoes-paciente.jwt.http.spec.ts` | Campo interno (gravidade, observação, justificativa, autor, revisão) no DTO do portal; representante sem vínculo vigente lendo; `restricaoId` em pedido aberto (P3-5c) |
| Estados, CAS e transições | `dominio/restricoes-alimentares.spec.ts`, `solicitacao-restricao-paciente.spec.ts`, `reconfirmacao-restricao.spec.ts`, `inativacao-restricao-protegida.spec.ts`, `servico-confirmacao-restricao.spec.ts`, `servico-solicitacoes-restricao.spec.ts`, `servico-reconfirmacao-restricao.spec.ts` | Revisão velha aceita; transição fora da matriz; solicitação alterando a restrição |
| Conteúdo clínico cifrado e erros sem eco | `codec-conteudo-restricao.spec.ts`, `guarda-escrita-restricoes.spec.ts`, `falha-restricao.spec.ts`, `falha-restricao.http.spec.ts`, `modulo-restricoes.spec.ts` | Escrita fora do codec; mensagem do backend com conteúdo clínico; rota nova sem a guarda da flag |
| Auditoria | `pnpm -s test:redacao-auditoria` | Metadado clínico em auditoria (as rotas usam `metadados: {}`) |
| Pendências da carteira (P3-9; contagens separadas na P3-10) | `servico-pendencias-carteira-restricoes.spec.ts`, `controlador-pendencias-carteira-restricoes.jwt.http.spec.ts`, bloco `P3-9` de `rls-isolamento-tenant.integracao.spec.ts` (inclui linha mista, 1 informação e 1 pedido); `guarda-escrita-restricoes.spec.ts` (consumidor só de contagem, sem coluna cifrada) | Paciente de outra carteira ou tenant listado; Professional sem a concessão ou Collaborator lendo; pendência da equipe, item resolvido, pedido cancelado ou ficha arquivada contados; conteúdo, tipo clínico, gravidade ou autor na resposta (a categoria informação/pedido é exposta por decisão, NUX-A3); contagem negativa, fracionária, soma zero ou o campo antigo `quantidade` aceitos; auditoria com metadado |
| Portal sem ninguém para conferir (P3-11) | `conferencia-portal-disponivel.spec.ts`, `servico-registro-pendencia-restricao.spec.ts`, `servico-portal-restricoes.pedidos.spec.ts`, `controlador-portal-restricoes-paciente.jwt.http.spec.ts`, bloco `P3-11` de `rls-isolamento-tenant.integracao.spec.ts` | Declaração ou pedido do portal gravado sem a concessão `restricoes.confirmar` do responsável (ou com responsável arquivado ou conta inativa); 409 ou resumo citando motivo; repetição idempotente ou cancelamento bloqueados; `envioDisponivel` não booleano aceito. Resíduo: arquivar o titular não é serializado com um envio concorrente (BAIXA-1 da R4 P3-11) |

Não prova: aplicação das migrations em staging ou produção (ATV-8), validação clínica (ATV-1), base legal (ATV-2), nem o motor de
aplicar no plano (inerte; contrato v2/v3).

### FOOD06 — telas web de restrições (P3, R4, atrás da flag)

Telas do portal (`/portal/restricoes`), aba "Restrições" e "Solicitações do paciente" no prontuário, delegação de carteira
(`/conta/delegacao`) e "Quem acompanha pelo portal". BFFs em `octaclin-web/lib/server/restricoes-*-bff.ts`; rotas e permissões em
`MAPA_ROTAS_PERMISSOES.md` (seção FOOD06 P3). Flag da web `OCTACLIN_WEB_RESTRICOES_CLINICAS` desligada por padrão. Plano e registros
por fatia em `tasks/food06-p3-plano.md` e `tasks/food06-p3-*.md`; handoff em `tasks/food06-p3-handoff.md`.

| Risco | Prova automatizada | Bloqueia merge |
| --- | --- | --- |
| BFF e sessão (o BFF não decide autorização) | `octaclin-web/scripts/test-restricoes-bff.mjs` com `restricoes-bff.spec.ts`, `restricoes-prontuario-bff.spec.ts`, `restricoes-equipe-bff.spec.ts` (encadeado em `pnpm --dir octaclin-web test:authz`) | Chamada ao backend sem sessão; `Origin` hostil aceito; `tenantId`/`pacienteId` ou campo fora da allowlist no corpo; resposta sem `private, no-store`; corpo de erro do backend repassado (canário); papel decidido no BFF |
| Projeções e ocultação por papel | `restricoes-portal.spec.ts`, `restricoes-prontuario.spec.ts`, `restricoes-solicitacoes.spec.ts`, `restricoes-equipe.spec.ts` (`pnpm --dir octaclin-web test:restricoes:bff`) | Item malformado aceito em silêncio; campo interno no portal; pedido aberto com `restricaoId` exibido |
| Ações clínicas em passos | `restricoes-acoes-protegidas.spec.ts`, `restricoes-reconfirmacao.spec.ts` | "Corrigir registro" inativando antes de confirmar a nova; reconfirmação com opção indisponível habilitada |
| Jornadas, estados e acessibilidade | `octaclin-web/tests/visual/food06-restricoes-portal.spec.mjs`, `food06-restricoes-portal-escrita.spec.mjs`, `food06-restricoes-prontuario.spec.mjs`, `food06-restricoes-equipe.spec.mjs` (desktop e celular; axe por região, teclado, foco devolvido, troca de pessoa com resposta tardia) | Regressão de jornada; violação axe; dado clínico em Web Storage, IndexedDB ou Cache Storage; resposta tardia pintando outra pessoa |
| Lista de pendências da carteira (P3-9; título e contagens na P3-10) | `restricoes-pendencias-carteira.spec.ts` (projeção, textos, BFF) e `tests/visual/food06-restricoes-pendencias-carteira.spec.mjs` (ordem, link para a aba, vazio do portal, releitura ao voltar, falha, 403 e área desligada escondem, colaborador sem acesso, axe, nada guardado) | Item malformado aceito (contagem negativa, fracionária, soma zero, contrato antigo com `quantidade`); linha com "0 pedidos"; paciente sumindo em silêncio; bloco visível sem a concessão; lista velha depois de voltar à página |
| Portal sem ninguém para conferir (P3-11) | `restricoes-portal.spec.ts` (projeção `envioDisponivel`, textos sem motivo) e `tests/visual/food06-restricoes-portal-sem-conferencia.spec.mjs` (botões escondidos, aviso no lugar, pendentes marcados, cancelar mantido, troca de pessoa, 409 com texto preservado; desktop e celular; axe) | Botão de informar ou pedir com envio indisponível; pendente prometendo conferência; aviso com motivo interno; texto digitado guardado no navegador |
| Restrições no editor do plano (P4-1, NUX-C6) | `restricoes-prontuario.spec.ts` (`resumirRestricoesPlano`: contagem igual à aba, ordem, limite, vazio; textos sem compatibilidade) e `tests/visual/food06-restricoes-editor-plano.spec.mjs` (área desligada sem leitura, bloco único, lista e contagem, estados de vazio/autoria/falha, ida e volta, impressão, celular; axe) | Bloco lido como "sem restrições" na falha, no escopo "autoria" ou só com pendentes; pendente listado como restrição; observação interna, id ou enum na tela; bloco duplicado ou velho depois de agir na aba; bloco na impressão; dado clínico guardado no navegador |
| Comparação de cenários do rascunho sem gravar (FOOD06 M12-1, backend) | `servico-planos-alimentares.spec.ts` (describe "FOOD06 M12-1": três alternativas isoladas sobre o mesmo rascunho, nada gravado, fingerprint igual ao da prévia M04 e aplicável pelo confirm existente com 409 para as demais, canário ausente; corpo estrito 1..3 alternativas e exatamente 1 operação; colaborador e sem permissão 403, outro tenant e carteira transferida 404, revisão velha e item alheio 409 para a requisição inteira; uma transação) e `controlador-planos-alimentares.spec.ts` (papel, permissão, no-store, caminho) | Alternativa somada ou vazando para outra; comparação gravando o rascunho; aplicar cenário velho depois de outra alteração; tenant, carteira ou papel não provados; eco de entrada ou dado alheio na resposta |
| Conferência das restrições na publicação do plano (P4-2a, backend) | `conferencia-restricoes-publicacao.spec.ts` (resumo: o que exige conferência, escopo autoria com registro alheio bloqueia, impressão estável por ordem/observação/pendência e sensível a revisão/estado/novo/alheio, projeção sem observação nem autor; regra da publicação; leitura na transação recebida; erro de banco na concessão não vira autoria), `servico-planos-alimentares.spec.ts` (flag desligada sem leitura; ligada exige na mesma transação depois da carteira e da pré-condição; recusa não publica; auditoria só com booleano), `controlador-conferencia-restricoes.jwt.http.spec.ts` (guardas reais, flag, papéis, permissão, corpo, projeção, 500/409 sem eco) e `publicacao-plano-dto.spec.ts` (formato, null, campo fora da publicação, injeção obrigatória) | Publicar sem conferir a lista atual; conferência velha aceita depois de restrição nova; profissional sem a concessão publicar sem ver alergia alheia; conteúdo de restrição alheia vazando pela projeção, erro ou auditoria; flag desligada mudando a publicação; provedor ausente deixando a publicação sem checagem |
| Conferência das restrições na publicação do plano (P4-2b, web) | `scripts/restricoes-conferencia.spec.ts` (projeção allowlist e incoerências falham fechado; comparação nova/alterada; textos sem "seguro/liberado/compatível"; BFF: flag, sessão, duas permissões, Origin, corpo `{}`, UUID, no-store, erro sem eco, colaborador repassado para o backend negar) e `tests/visual/food06-restricoes-publicacao.spec.mjs` (área desligada publica como antes; graves primeiro, escolhas informativas, pendentes fora; só publica marcando e envia a impressão; 409 com lista nova reabre com destaque e caixa desmarcada; bloqueio sem a permissão; falha relê só as restrições; axe desktop e mobile) | Publicar sem a conferência com a área ligada; marcação herdada depois de a lista mudar; conflito de rascunho mascarado como mudança de restrição; restrição alheia ou campo interno na tela; tela dizendo que o plano é seguro ou compatível |
| Textos sem jargão | `pnpm --dir octaclin-web test:linguagem` | Estado interno, chave técnica ou "seguro/liberado" em texto da tela |

Não prova: compreensão dos textos por pessoas, leitor de tela real (ATV-7, **não executado**; roteiro em
`docs/agents/ux/atv7-roteiro-restricoes-portal.md`), validação clínica dos textos (ATV-1), comportamento com as flags ligadas em
ambiente real (ATV-8) nem DAST (HawkScan não executado: sem chave na sessão). UX B por fatia e C final em `docs/agents/ux/reports/`
(`FOOD06-P3-*`); revisões R4 pelo mesmo modelo, **não independentes** (ATV-9 continua aberto).

### FOOD06 — matriz global com oráculo decimal independente (T7, M02/M04)

Uma matriz determinística, sem aleatoriedade, compara o encadeamento receita, porção, soma PA06, cobertura M02 e
prévia M04 com um **oráculo escrito no próprio spec**: aritmética racional em BigInt, sem importar
`decimal-nutricional.ts` nem os helpers de escala de `micronutrientes.ts`. Os valores entram como strings
decimais e o motor recebe `Number(texto)`. Regras do oráculo: porção = valor × porção ÷ base com half-up em
1e-8; soma de valores já quantizados por item; delta e percentual sobre os totais quantizados (`base_zero`,
`limite_precisao`, `arredondado`); receita em milésimos com limites e aviso `ARREDONDAMENTO`.

Cobertura da matriz: porção do snapshot (7 valores × 3 bases × 5 porções); soma e cobertura para todas as
sequências de 0 a 3 itens de um catálogo de 16 estados (conhecido, zero conhecido, ausente, traço, não analisado,
abaixo do LOQ, em reavaliação, duplicado, inválido, unidade e definição incompatíveis, estado futuro, legado sem
composição, schema não suportado e item nulo), por nutriente e para energia, inclusive divisões que arredondam e
energias com mais de 8 casas; seleção compartilhada (plano e refeição desativados ou não selecionados, com a
exclusão registrada); troca A para B com base não zero e base zero; limite de precisão do percentual; e receita
(5 bases × 10 porções desejadas × 6 linhas, com alternativa, fronteiras de 0,001 g e 10.000 g e porções fora de
[0,001; 1000]), encadeada com a porção do snapshot e a soma.

Prova: `dominio/matriz-oraculo-dietetico.spec.ts` (5 casos, cerca de 6 s). **Nenhuma divergência do motor foi
encontrada.** Um erro do próprio oráculo (limite de 1000 porções) foi achado e corrigido durante a escrita; o
motor estava certo. Mutações detectadas e revertidas: truncar em vez de half-up na porção, somar sem quantizar
item a item, `INDISPONIVEL` e `PARCIAL` com precedência trocada em relação a `INCOMPATIVEL`, base zero do
percentual, limites superior e inferior da receita e truncamento do fator de receita. Um oráculo errado de
propósito (half-up trocado por truncamento) reprova 4 dos 5 casos. Duas mutações iniciais eram fracas ou
equivalentes (trocar `INCOMPATIVEL` por `COMPLETO` é impossível por exclusão mútua) e foram substituídas.

Limites: é verificação cruzada de aritmética e de classificação, não prova de correção nutricional nem de fonte
de composição; o oráculo foi derivado das regras documentadas e pode compartilhar uma interpretação errada delas.
Não cobre API, persistência, autorização nem interface.


### FOOD06 — decomposição interna M02

A seleção comum de refeições deve preservar a PA06: OFF/não selecionado não
lê itens, posições ausentes não desaparecem, repetições legítimas contam e
porção congelada não é multiplicada de novo. Contribuições usam o somador e
classificador existentes; percentual factual exige denominador completo positivo.
Provas: `dominio/contribuicoes-dieteticas.spec.ts` no módulo backend de planos,
com regressões de `calculo-combinado.spec.ts` e `cobertura-dietetica.spec.ts`.

Não há contrato público novo. Posição interna não substitui identidade persistente
nem autorização. Integração futura exige reautorização transacional, projeção
mínima, paginação com cobertura integral e prova de carga concorrente; o benchmark
local não aprova HTTP. Revisão/P2 corrigido, comandos e limites em
`tasks/food06-contribuicoes-dominio.md`. Nenhum gate científico/operacional liberado.
