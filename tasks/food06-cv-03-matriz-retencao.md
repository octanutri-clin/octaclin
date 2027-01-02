# CV-03: matriz de retenção por família de dados da ficha (só documento)

Origem: item CV-03 da auditoria R4 do ciclo de vida da ficha (2026-12-08). Ele foi aprovado como "matriz de retenção,
só documento" ([`food06-ciclo-vida-a-deleted.md`](food06-ciclo-vida-a-deleted.md)).

Este documento é um **inventário técnico**, não parecer jurídico. A base legal, os prazos e os direitos do titular
continuam no ATV-2 (ver [`docs/agents/DATA_CLASSIFICATION.md`](../docs/agents/DATA_CLASSIFICATION.md)). Ele serve para
o proprietário e o jurídico decidirem família por família. Nenhuma linha aqui autoriza apagar, manter ou alterar dado.

Risco: R4 (PHI/PII, persistência). Não há código nem migration nesta etapa.

## O que a eliminação faz hoje (fato observado em `origin/main`, 2026-12-17)

Fonte: `octaclin-backend/src/modulos/pacientes/aplicacao/servico-pacientes.ts`, `solicitarEliminacaoDadosLgpd`.

1. A ficha é travada `FOR UPDATE`. Uma ficha já `DELETED` dá 409.
2. Calcula a data do último registro clínico (`obterDataUltimoRegistroClinico`), considerando:
   - evoluções clínicas;
   - avaliações antropométricas;
   - documentos emitidos;
   - consultas concluídas;
   - coletas de exames;
   - evoluções fotográficas;
   - mensagens do portal.
3. Se esse registro tem menos de 20 anos, a ficha vai para `RETENTION_HELD`, com motivo `prontuario_clinico_20_anos`
   e base `cfn_594_2017_lei_13787_2018` (P1; antes, `cfm_guarda_prontuario`). **Nenhum dado é apagado.**
4. Caso contrário, a ficha vai para `DELETED`:
   - apaga `conversas_portal_paciente`, e por cascata também `mensagens_portal_paciente`;
   - revoga os vínculos de representação;
   - grava a base `lgpd_art_18_v_eliminacao`;
   - na própria ficha, troca o nome por um marcador fixo, esvazia `buscaHashes` e `perfilFiltrosHashes` e grava
     `NULL` em contato, nascimento, referência externa e retenção (CV-01);
   - grava um tombstone (`tombstones_exclusao_lgpd`).
5. **Atualização (D2 a D8):** os dados fora do prontuário marcados abaixo como "apaga" ou "limpa" saem na mesma
   transação ([`food06-cv-03-d2-d8-limpeza.md`](food06-cv-03-d2-d8-limpeza.md)). As demais famílias continuam
   ligadas ao `paciente_id` da ficha `DELETED`. Hoje, o que impede o acesso a elas é o filtro de ciclo de vida das
   rotas (CV-02a e CV-02b), não a remoção do dado.
6. A conta do portal (`usuarios`) não é desativada pela eliminação. Isso já é uma PR planejada ("eliminação desativa
   a conta").

Consequência: uma ficha só chega a `DELETED` sem registro clínico ou com o último registro há mais de 20 anos. As
famílias clínicas abaixo estão vazias ou com dados antigos. As demais podem ter dado recente.

## Matriz por família

Legenda da coluna "Hoje no `DELETED`": **mantém** (a linha fica, ligada à ficha), **apaga** e **ficha** (campo
limpo na própria ficha). A coluna "Pergunta para o ATV-2 / proprietário" é o que precisa de decisão. Não há
recomendação jurídica.

### 1. Prontuário clínico (entra no cálculo dos 20 anos)

| Tabelas | Hoje no `DELETED` | Pergunta para o ATV-2 / proprietário |
| --- | --- | --- |
| `evolucoes_clinicas`, `avaliacoes_antropometricas`, `documentos_emitidos`, `coletas_exames_laboratoriais`, `evolucoes_fotograficas`, `agenda_consultas` (concluídas) | mantém | Passados os 20 anos, apagar, anonimizar ou manter com base própria? Os binários das fotos e documentos ficam no storage (seção 8) |
| `conversas_portal_paciente`, `mensagens_portal_paciente` | apaga | Nenhuma (já é a regra implementada) |

### 2. Prontuário clínico (fora do cálculo dos 20 anos)

| Tabelas | Hoje no `DELETED` | Pergunta |
| --- | --- | --- |
| `condutas_terapeuticas` (e versões), `planos_alimentares` (e versões), `registros_analises_factuais` | mantém | Estes registros fazem parte do prontuário para efeito de guarda? Se sim, deveriam entrar em `obterDataUltimoRegistroClinico`. Hoje um plano recente não impede a eliminação |
| `restricoes_pacientes`, `restricoes_pacientes_revisoes`, `avaliacoes_restricoes_pacientes`, `avaliacoes_restricoes_revisoes`, `solicitacoes_restricoes_pacientes`, `reconfirmacoes_restricoes` | mantém | Idem. Há matriz própria em `docs/governance/MATRIZ_TRATAMENTO_LGPD_RESTRICOES.md`: alinhar as duas |
| `gestacoes_pacientes`, `referencias_gestacao`, `consentimentos_gestacao` | mantém | Idem, com dado sensível de gestação |
| `consentimentos_evolucao_fotografica` | mantém | Prova do consentimento para as fotos clínicas. Segue a guarda das `evolucoes_fotograficas` (prontuário) ou tem prazo próprio? Incluída em 2026-12-17 pelo gate da D15 |
| `pacientes_perfis` (perfil cadastral) | apaga (D2) | Cadastro ou prontuário? Sem guarda própria, é candidato natural a apagar junto com a ficha |
| `respostas_checkin`, `envios_questionario`, `agendamentos_questionario` | mantém | Respostas de questionário clínico são prontuário? |
| `prioridades_acompanhamento_paciente`, `prioridades_acompanhamento_historico`, `acompanhamento_tarefas` | apaga (D3) | Dado derivado e operacional: manter tem finalidade depois do `DELETED`? |

### 3. Agenda e financeiro

| Tabelas | Hoje no `DELETED` | Pergunta |
| --- | --- | --- |
| `agenda_consultas` (não concluídas), `agenda_recorrencias`, `agenda_solicitacoes`, `pacotes_sessao` | apaga; o pagamento vai antes para `registros_financeiros` (decisão 9) | Nenhuma. Ficam a consulta que ainda pode ter evento no Google (CV-04) e a ligada ao prontuário, sem pacote e sem série |
| `agenda_remocoes_google` (sem `paciente_id`; migration 1097) | cria uma tarefa por consulta que ainda pode ter evento no Google | Nenhuma. Só identificadores. A tarefa sai quando o Google confirma a exclusão do evento (`ProcessadorRemocoesGoogle`); bloqueada, fica até o profissional reconectar ou alguém confirmar em Operações que o evento não existe mais |
| `agenda_envios_google` (sem `paciente_id`; migration 1100) | apaga os pedidos de envio das consultas da ficha; a tarefa de remoção assume | Nenhuma. Só identificadores, contadores e hashes (da credencial e das agendas já conferidas sem o evento). O pedido sai quando o último estado da consulta foi enviado (`ProcessadorEnviosGoogle`); bloqueado, sai quando o profissional reconecta a conta certa, quando uma consulta não cancelada começa ou com a ficha. Enquanto existe, a consulta não é apagada |
| `registros_financeiros` (sem `paciente_id`; migration 1096) | não é tocado: sobrevive à ficha | Nenhuma. 6 anos (decisão 11, em outra fatia) |

**Decisões 7 a 10 (2026-12-24).** A agenda sai 12 meses depois do arquivamento da ficha, sem esperar a eliminação:
canceladas, faltas, consultas em aberto já passadas, séries e pedidos de horário. Antes de apagar, data, valor, forma e
situação vão para `registros_financeiros`, com um código no lugar do pagador. O registro guarda também o identificador
do profissional, porque o relatório de recebimentos fecha por profissional: o contador confirma essa coluna junto. Rotina `ProcessadorLimpezaAgenda`,
**desligada** até o contador confirmar o registro financeiro (decisão 10).

A mesma variável (`OCTACLIN_LIMPEZA_AGENDA_HABILITADA`) libera essa parte na eliminação da ficha (R4-758-02). Desligada, a
eliminação conclui como hoje: saem os pedidos de horário, e consultas, pacotes e séries ficam inteiros, sem cópia do
pagamento. A primeira rodada depois de ligar termina as fichas já eliminadas. Publicar o código não ativa nada.

Pedido público aprovado enquanto a ficha é eliminada (R4-758-01): a associação trava a ficha. Se ela já saiu, o pedido sai
também, porque guarda nome e contato de quem pediu a exclusão, e a aprovação responde 404. O mesmo vale quando a
eliminação chega antes de a consulta existir (R4-758-03); em qualquer outra falha o pedido volta à fila.
O pedido só é reservado com uma ficha que o usuário pode escolher: da carteira dele, ativa e sem arquivar (R4-758-04).
Ficha recusada nessa conferência, inclusive uma já eliminada, não reserva nem apaga o pedido.

O que a rotina mantém, mesmo vencido:

- consulta concluída (segue o prontuário) e consulta futura;
- consulta com qualquer registro clínico ligado a ela;
- consulta em aberto paga, ou com registro clínico do paciente no mesmo dia: pode ter acontecido. Contam evolução, nota
  de voz, documento, antropometria, exame, foto, conduta e plano (criação, revisão ou publicação), análise, restrição e
  gestação, mesmo sem apontar para a consulta (R4-756-03). Contam também a decisão sobre pedido de restrição, a ativação
  do plano, a leitura do diário ou do questionário pelo profissional e o anexo de exame ou documento (R4-756-04).
  Registro editado depois de criado: o banco guarda só a última edição, então qualquer dia entre a criação e ela conta
  (R4-756-05). Erra para o lado de manter: um rascunho editado por meses segura as consultas em aberto desses meses.
  Também contam excluir, arquivar, descartar, cancelar ou enviar o registro no dia;
- falta em pacote não cancelado: é a prova da sessão consumida;
- consulta cujo evento ainda pode existir no Google: espera a remoção dos eventos (CV-04). A consulta só sai
  com `google_destinos` vazio e em dia (migration 1098): nenhum evento foi enviado, ou o Google confirmou a exclusão em cada agenda
  que recebeu o envio (R4-756-01, R4-779-01 e 04). **Toda consulta criada antes da 1098 fica**, com vínculo ou sem, mesmo na clínica
  que nunca usou o Google: não há como provar a ausência só pelo banco. Escrita de uma versão que não registra destinos aparece
  sozinha (`google_destinos_seq`, `google_vinculo_registrado`), mas a limpeza dessa versão não confere: mantenha a rotina desligada enquanto ela estiver no
  ar (roteiro em `food06-cv-04-fatia3-google-plano.md`, R4-779-07);
- `pacotes_sessao`: saem com a ficha, em `eliminarAgendaDaFicha`.

### 4. Comunicações e notificações

| Tabelas | Hoje no `DELETED` | Pergunta |
| --- | --- | --- |
| `mensagens_notificacao` (e-mail, WhatsApp, notas internas; conteúdo cifrado) | limpa: fica data, canal, status e destino mascarado (D6) | A CV-02b lote 3 já tira da listagem. Apagar o conteúdo e manter só o rastro de entrega (destino mascarado, status) atende a prestação de contas? |
| `notificacoes` (sino interno) | apaga (D4) | Decisão de 2026-12-17: fica sem nome e sem `pacienteId` na leitura. Apagar no `DELETED`? |
| `envios_material_paciente` | apaga (D4) | Idem |
| `outbox_eventos` (payload JSON, sem `paciente_id` em coluna) | mantém; o processado sai após 30 dias (D9) e o que falhou, após 90 (exceto auditoria) | O payload pode conter o id e dados da ficha. Precisa de purga por idade ou por ficha? |

### 5. Receitas compartilhadas

| Tabelas | Hoje no `DELETED` | Pergunta |
| --- | --- | --- |
| `compartilhamentos_receita_nutricional` (snapshot cifrado), entregas, `preferencias_compartilhamento_receita`, `subscriptions_push_paciente` | apaga (D4) | A subscription push e a preferência só têm finalidade enquanto a conta existe: apagar no `DELETED`? E o snapshot da receita enviada? |

### 6. Portal, acesso e representação

| Tabelas | Hoje no `DELETED` | Pergunta |
| --- | --- | --- |
| `convites_paciente_acesso`, `vinculos_representacao_paciente`, `acompanhantes` | vínculos revogados, linha mantida; convite sem e-mail e com link morto; acompanhantes apagados (D8) | Manter a linha revogada como trilha ou apagar? Os acompanhantes têm dado pessoal de terceiro |
| `usuarios` (conta do portal), sessões, refresh tokens | mantém, conta ativa | PR "eliminação desativa a conta" (planejada) |

### 7. Gamificação e comunidade

| Tabelas | Hoje no `DELETED` | Pergunta |
| --- | --- | --- |
| `paciente_badges`, `participacoes_desafio`, `consentimentos_conquistas`, `membros_circulo` | apaga (D5) | Sem finalidade depois do `DELETED`: candidatas a apagar? |
| `posts_comunidade`, `comentarios_comunidade`, `curtidas_comunidade`, `denuncias_comunidade` | apaga publicações e curtidas; denúncia fica sem texto (D7) | Conteúdo publicado por paciente e visível a terceiros: apagar, anonimizar o autor ou manter só as denúncias como trilha de moderação? Já existe um `processador-retencao-piloto` próprio da gamificação: alinhar |

### 8. Mobile, mídia e IA

| Tabelas | Hoje no `DELETED` | Pergunta |
| --- | --- | --- |
| `arquivos_midia` (coluna `chave_objeto`, binário no storage) | apaga o binário e limpa nome, hash e metadados; a linha fica como `excluido`, com a data. A ficha guarda só quando os arquivos foram conferidos (`pacientes.anexos_conferidos_em`) | D10, pela rotina `ProcessadorAnexosFichaEliminada` (CV-04). Anexo clínico fica enquanto o último registro do prontuário tiver menos de 20 anos (só existe em ficha eliminada antes da #744) |
| `logs_diario_rapido`, `sincronizacoes_mobile` | mantém | Mobile segue NO-GO, mas pode haver dado de piloto |
| `comandos_ia318` | apaga (decisão 13) | Pedidos feitos à IA; decidido em 2026-12-24 |
| `proveniencias_ia318` | mantém | Origem da evolução; segue o prontuário (decisão 13) |
| `ai_sentiment_analysis`, `food_recognition_cache` | apaga (D3) | Dado derivado por IA a partir de conteúdo do paciente: apagar no `DELETED`? |

### 9. Regras de automação e auditoria

| Tabelas | Hoje no `DELETED` | Pergunta |
| --- | --- | --- |
| `execucoes_regra` | mantém | Trilha operacional: prazo próprio? |
| `user_action_logs` (sem `paciente_id` em coluna; `recurso_id` e `metadados` podem apontar a ficha) | mantém | A auditoria precisa sobreviver à eliminação (prestação de contas). Confirmar que `metadados` não guarda PII além de ids e definir o prazo |
| `tombstones_exclusao_lgpd` | criado | Prova da eliminação. Prazo de guarda do próprio tombstone? |

### 10. Fora do banco

| Onde | Hoje no `DELETED` | Pergunta |
| --- | --- | --- |
| Storage de objetos (fotos, documentos, mídia) | com `OCTACLIN_EXCLUSAO_ANEXOS_HABILITADA=true`, apaga, de hora em hora, a partir de uma hora depois do `DELETED` | D10. Desligada, nada sai e o alerta em Operações avisa. As versões antigas ficam 30 dias no bucket (decisão 15) |
| Google Calendar (eventos da agenda) | mantém | CV-04 (remoção dos eventos da ficha, decisão de 2026-12-11) |
| Provedores de e-mail e WhatsApp, logs de provedores, backups | fora do alcance do código | Prazo de retenção dos backups e dos provedores: ATV-2 e runbook |

## Lacunas que já são fato (não dependem da decisão jurídica)

1. **`obterDataUltimoRegistroClinico` não vê condutas, planos, restrições, gestação nem questionários.** Se o
   proprietário confirmar que esses registros são prontuário, uma ficha com plano recente pode hoje chegar a `DELETED`
   sem guarda. É o primeiro item a decidir, porque muda o resultado da própria eliminação.
2. **Dado externo:** os arquivos do storage saem pela rotina da D10. Os eventos do Google ficam na CV-04, fatia 3.
3. **A conta do portal continua ativa** depois do `DELETED`. Já há uma PR planejada para isso.

## Decisão do proprietário: política de retenção v1 (2026-12-17)

O proprietário respondeu as perguntas jurídicas D11 a D14 com uma política. Ela está registrada em
[`docs/governance/POLITICA_RETENCAO_DADOS.md`](../docs/governance/POLITICA_RETENCAO_DADOS.md).

Resumo:

- **Prontuário.** Fica preservado integralmente antes dos 20 anos, mesmo que o paciente peça a exclusão da conta.
  Depois disso fica **elegível** para eliminação controlada e autorizada pelo controlador, com exportação prévia,
  legal hold e registro da destinação.
- **Agenda administrativa:** até 12 meses após o fim do relacionamento.
- **Financeiro:** 6 anos, só com os campos necessários.
- **Auditoria e tombstone:** 5 anos, com exceções (incidentes: mínimo de 5 anos; acesso pelo Marco Civil: 6 meses;
  legal hold; auditoria que integra o prontuário).
- **Backups e logs:** até 30 dias.
- **Restauração:** precisa reaplicar todas as eliminações.

Na mesma data, o proprietário aceitou D1 a D10 e D15 ("D-01 a D-10 aceito e, D15 aceito"). Cada decisão aceita
vira PR própria. Nada é apagado antes dessa PR.

| ID | Decisão aceita | Risco da PR |
| --- | --- | --- |
| D1 | O cálculo dos 20 anos passa a considerar também condutas, planos alimentares, restrições, gestação e respostas de questionário. É coerente com a política: "último registro **integrante do prontuário**" | R4 |
| D2 | Apagar o perfil cadastral (`pacientes_perfis`) no `DELETED` | R4 |
| D3 | Apagar no `DELETED`: prioridades e histórico de acompanhamento, tarefas de acompanhamento, análise de sentimento por IA e cache de reconhecimento de alimento | R4 |
| D4 | Apagar no `DELETED`: sino interno, envios de material, preferências de compartilhamento de receita, assinaturas push e a cópia (snapshot) da receita enviada | R4 |
| D5 | Apagar no `DELETED`: medalhas, participação em desafios, consentimentos de conquistas e participação em círculo | R4 |
| D6 | Mensagens enviadas: apagar o conteúdo cifrado e manter data, canal, situação e destino mascarado | R4 |
| D7 | Comunidade: apagar posts, comentários e curtidas do paciente; manter as denúncias sem texto e sem autor. Alinhar com o processador de retenção da gamificação | R4 |
| D8 | Convites e vínculos revogados: manter a linha sem e-mail nem nome. Acompanhantes: apagar os dados pessoais | R4 |
| D9 | Fila de eventos (`outbox_eventos`): purga por idade, por exemplo 30 dias depois de processado | R4 |
| D10 | Arquivos no storage: apagar pelo envio durável da CV-04, depois do `DELETED` | R4, dentro da CV-04 |
| D15 | Gate de CI: tabela nova com `paciente_id` precisa estar nesta matriz | R2 |

O detalhe de cada uma está em "CV-03: decisões pendentes da matriz de retenção (v1)". Esse texto foi entregue ao
proprietário e não está versionado; o essencial está resumido nesta tabela.

### Diferenças entre a política v1 e o estado atual (fato observado em `origin/main`, 2026-12-17)

Nenhuma das diferenças abaixo foi corrigida nesta PR. Cada uma vira PR própria quando for priorizada. P1 e P2 já têm decisão do proprietário.

| # | Política v1 | Hoje | Natureza |
| --- | --- | --- | --- |
| P1 | Base da guarda: Resolução CFN nº 594/2017 e Lei nº 13.787/2018 | `servico-pacientes.ts` grava `legalBasis = 'cfm_guarda_prontuario'` (CFM, não CFN) | **Decidido (2026-12-17): seguir a política.** O rótulo passa a citar CFN 594/2017 e Lei 13.787/2018. PR própria R4: código, migration de dado para as fichas já gravadas e rollback |
| P2 | Backups até 30 dias | `RUNBOOK_BACKUP_RESTORE.md` e `.github/backblaze-backup-lifecycle.json`: 7 diários, 4 semanais e 3 mensais (regra mensal expira em 93 dias); o workflow `backup-producao.yml` confere esses prazos | **Decidido (2026-12-17): 30 dias, como na política.** PR própria R4: lifecycle, verificação do workflow, teste e runbook. A aplicação no bucket e a retenção do PITR no provedor são feitas pelo proprietário, fora de banda |
| P3 | O tombstone tem solicitação, datas, executor, fundamento, versão da política e resultado, com identificador pseudonimizado | `tombstones_exclusao_lgpd` tem só `tenant_id`, `tabela`, `registro_id` (UUID real), `motivo` e `excluido_em` | Faltam colunas (migration R4). Tensão: a reaplicação após restore precisa do `registro_id` real para apagar de novo. Pseudonimizá-lo quebra esse procedimento |
| P4 | Auditoria append-only por 5 anos; logs de acesso por 6 meses | Append-only já existe (migration `1720000001038`). Não há expiração nem separação entre auditoria geral e log de acesso | Purga exige caminho privilegiado fora do runtime |
| P5 | Prontuário elegível após 20 anos, eliminação autorizada pelo controlador, exportação prévia e legal hold | `DELETED` só pseudonimiza a ficha e apaga as conversas do portal; as famílias clínicas ficam (matriz acima). Não há legal hold nem exportação antes da eliminação | Fluxo novo (R4) |
| P6 | Agenda: 12 meses. Financeiro: 6 anos, só com campos mínimos | Não existe expiração de agenda nem de financeiro | Fluxo novo (R4) |
| P7 | O runbook documenta a retenção configurada em cada provedor | `docs/governance/RETENCAO_POR_PROVEDOR.md` | Documentado; as lacunas e o que falta confirmar estão lá |
| P8 | Exclusão da conta separada da eliminação do prontuário | PR #717 (desativa a conta na eliminação e na retenção) aguarda revisão independente | Coerente com a política |

As escolhas de P5 e P6, de 2026-12-24, estão em `tasks/food06-cv-03-p5-p6-decisoes.md`.

## Exportação completa antes da eliminação (decisão 3, 2026-12-24)

`POST /pacientes/:id/exportacao` entrega um ZIP com `ficha.pdf`, `dados.json`, `anexos/` e `LEIA-ME.txt`. A clínica baixa
e entrega; o sistema não envia por e-mail. O que sai e o que fica de fora, com motivo, está em
`octaclin-backend/src/modulos/pacientes/aplicacao/exportacao-ficha/catalogo.ts`; o teste reprova tabela ou coluna sem
decisão. Exigir a exportação antes de eliminar (decisão 2) é outra fatia.

Decisões do proprietário em 2026-12-24:

- O administrador da clínica (`SuperAdmin`) leva as restrições alimentares na exportação, inclusive de ficha arquivada.
  Na tela nada muda: a leitura e a confirmação continuam só com o profissional responsável autorizado.
- As exclusões distantes ficam adiadas: registro financeiro após 6 anos e prontuário após 20 anos. As regras aceitas não
  mudam; só o desenvolvimento espera, porque nenhum desses prazos vence agora.

## Próximo passo

1. O proprietário e o ATV-2 respondem a coluna "Pergunta", começando pela lacuna 1.
2. Cada decisão de apagar ou anonimizar vira PR própria (R4), com migration ou procedimento fora de banda quando houver
   dado existente, rollback ou limite de não reversão declarado e testes em PostgreSQL.
3. Este documento é atualizado com a decisão e o link da PR.

## Como este inventário foi feito

- As tabelas com `paciente_id` vêm dos arquivos `*.orm.ts` do backend que declaram a coluna (53 entidades em
  `origin/main` na data acima), mais tabelas e locais sem a coluna (`outbox_eventos`, `user_action_logs`, storage,
  Google, provedores).
- A coluna "Hoje" foi lida em `solicitarEliminacaoDadosLgpd` e na migration `1720000001058-CriarRespostaPortalPaciente`
  (cascata das mensagens do portal).
- Uma tabela nova com `paciente_id` precisa entrar nesta matriz. O gate `pnpm test:matriz-retencao`
  (`scripts/validar-matriz-retencao.mjs`, decisão D15) reprova o CI quando uma entidade TypeORM com a coluna
  `paciente_id` não está citada aqui entre crases. Na primeira execução ele achou `consentimentos_evolucao_fotografica`,
  que faltava. Limite: tabela criada só por migration, sem entidade, não é vista.
