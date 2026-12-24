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
   e base `cfm_guarda_prontuario`. **Nenhum dado é apagado.**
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
| `pacientes_perfis` (perfil cadastral) | apaga (D2) | Cadastro ou prontuário? Sem guarda própria, é candidato natural a apagar junto com a ficha |
| `respostas_checkin`, `envios_questionario`, `agendamentos_questionario` | mantém | Respostas de questionário clínico são prontuário? |
| `prioridades_acompanhamento_paciente`, `prioridades_acompanhamento_historico`, `acompanhamento_tarefas` | apaga (D3) | Dado derivado e operacional: manter tem finalidade depois do `DELETED`? |

### 3. Agenda e financeiro

| Tabelas | Hoje no `DELETED` | Pergunta |
| --- | --- | --- |
| `agenda_consultas` (não concluídas), `agenda_recorrencias`, `agenda_solicitacoes`, `pacotes_sessao` | mantém | Valor, pagamento e pacote têm guarda fiscal ou contábil própria, independente do prontuário? Consultas futuras e eventos no Google são tratados na CV-04 |

### 4. Comunicações e notificações

| Tabelas | Hoje no `DELETED` | Pergunta |
| --- | --- | --- |
| `mensagens_notificacao` (e-mail, WhatsApp, notas internas; conteúdo cifrado) | limpa: fica data, canal, status e destino mascarado (D6) | A CV-02b lote 3 já tira da listagem. Apagar o conteúdo e manter só o rastro de entrega (destino mascarado, status) atende a prestação de contas? |
| `notificacoes` (sino interno) | apaga (D4) | Decisão de 2026-12-17: fica sem nome e sem `pacienteId` na leitura. Apagar no `DELETED`? |
| `envios_material_paciente` | apaga (D4) | Idem |
| `outbox_eventos` (payload JSON, sem `paciente_id` em coluna) | mantém | O payload pode conter o id e dados da ficha. Precisa de purga por idade ou por ficha? |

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
| `arquivos_midia` (coluna `chave_objeto`, binário no storage), `logs_diario_rapido`, `sincronizacoes_mobile` | mantém, inclusive o objeto no storage | O binário não é apagado. Mobile segue NO-GO, mas pode haver dado de piloto. Purga de storage é efeito externo (CV-04) |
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
| Storage de objetos (fotos, documentos, mídia) | mantém | Apagar os objetos é efeito externo: entra no envio durável da CV-04 |
| Google Calendar (eventos da agenda) | mantém | CV-04 (remoção dos eventos da ficha, decisão de 2026-12-11) |
| Provedores de e-mail e WhatsApp, logs de provedores, backups | fora do alcance do código | Prazo de retenção dos backups e dos provedores: ATV-2 e runbook |

## Lacunas que já são fato (não dependem da decisão jurídica)

1. **`obterDataUltimoRegistroClinico` não vê condutas, planos, restrições, gestação nem questionários.** Se o
   proprietário confirmar que esses registros são prontuário, uma ficha com plano recente pode hoje chegar a `DELETED`
   sem guarda. É o primeiro item a decidir, porque muda o resultado da própria eliminação.
2. **Dado externo não é removido** (storage, Google). Isso fica na CV-04.
3. **A conta do portal continua ativa** depois do `DELETED`. Já há uma PR planejada para isso.

## Próximo passo

1. O proprietário e o ATV-2 respondem a coluna "Pergunta", começando pela lacuna 1.
2. Cada decisão de apagar ou anonimizar vira PR própria (R4), com migration ou procedimento fora de banda quando houver
   dado existente, rollback ou limite de não reversão declarado e testes em PostgreSQL.
3. Este documento é atualizado com a decisão e o link da PR.

## Como este inventário foi feito

- As tabelas com `paciente_id` vêm dos arquivos `*.orm.ts` do backend que declaram `pacienteId` (53 entidades em
  `origin/main` na data acima), mais tabelas e locais sem a coluna (`outbox_eventos`, `user_action_logs`, storage,
  Google, provedores).
- A coluna "Hoje" foi lida em `solicitarEliminacaoDadosLgpd` e na migration `1720000001058-CriarRespostaPortalPaciente`
  (cascata das mensagens do portal).
- Uma tabela nova com `paciente_id` precisa entrar nesta matriz. Isso ainda não é verificado por gate. Um gate desse
  tipo seria um controle proporcional para depois.
