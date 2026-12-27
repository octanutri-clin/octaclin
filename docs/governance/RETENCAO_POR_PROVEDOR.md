# Retenção por provedor

> Atende o §4 da [política de retenção v1](POLITICA_RETENCAO_DADOS.md) e o item P7 da CV-03
> (`tasks/food06-cv-03-matriz-retencao.md`). Observado em **2026-12-24**; revise ao mudar plano, provedor ou configuração.
>
> Cada linha diz de onde veio a informação:
>
> - **Medido:** lido no provedor, só leitura, na data acima.
> - **Código:** lido em `origin/main`.
> - **Documentação:** página oficial do provedor. Diz o que ele oferece, não o que está configurado na nossa conta.
> - **A confirmar:** só o painel do provedor responde. Não trate como conforme.

## Resumo

| Provedor | O que guarda | Prazo | Origem | Política (§4) |
| --- | --- | --- | --- | --- |
| Neon, histórico para voltar no tempo | Banco inteiro | 6 horas, em produção e staging | Medido | Dentro (até 30 dias) |
| Neon, snapshots manuais | Banco inteiro | **Sem expiração.** Há um de 2026-10-18 em produção e um em staging | Medido | **Fora** (passou de 30 dias) |
| Neon, branches de segurança | Banco inteiro | **Sem expiração.** Há uma `antes-1091`, de 2026-12-22, em produção e uma em staging | Medido | Dentro até 2027-01-21 |
| Neon, banco do teste de restauração | Cópia do último backup testado | Até o próximo teste, semanal | Código | Dentro, se o teste rodar toda semana |
| Backblaze B2, backups | Dump cifrado | 8, 29 e 93 dias (diário, semanal, mensal) | Código | **Fora** no mensal; a PR #724 leva a 27 dias |
| Backblaze B2, anexos clínicos | Anexos dos pacientes | Pendentes: 1 dia. **Confirmados e excluídos: ver lacuna 1** | A confirmar | **A confirmar** |
| Upstash Redis, controle de acesso e login | Contadores e estados temporários | Expiram sozinhos | Código | Dentro |
| Upstash Redis, filas | Identificadores e contexto da automação | Até 24 horas, com ou sem falha. Limpeza de hora em hora | Código | Dentro, a partir do deploy da limpeza (lacuna 3) |
| Upstash Redis, backup | Tudo o que está no Redis | Diário opcional, de 1 ou 3 dias; manual, até apagar | Documentação; **a confirmar** se está ligado | A confirmar |
| Render, logs | Rota, IDs técnicos, status e duração; sem corpo nem query string | 7 dias (Hobby), 14 (Pro), 30 (Scale) | Documentação; plano **a confirmar** | Dentro em qualquer plano |
| GitHub Actions, logs e artefatos | Resultado dos testes e do backup, sem dado de paciente | 90 dias por padrão; artefatos de 7, 30 ou 90 | Documentação e código; configuração do repositório **a confirmar** | **Fora** (até 30 dias) |
| Meta, WhatsApp Cloud API | Mensagens enviadas e recebidas | Até 30 dias | Documentação | Dentro |
| Gmail remetente | E-mails enviados aos pacientes | **Sem prazo:** ficam em "Enviados" até alguém apagar | A confirmar | **Fora** |
| Google Agenda | Eventos das consultas | Enquanto existirem; apagados ficam 30 dias na lixeira | Documentação | Dentro depois de apagados |
| OpenAI (IA do nutricionista) | Texto enviado à análise | Até 30 dias em registros de abuso; a resposta não é guardada (`store: false`) | Documentação e código | Dentro |

Não há ferramenta externa de monitoramento de erros (como Sentry) no código. O serviço de IA (`octaclin-ai-service`),
se publicado no Render, segue a linha de logs do Render.

## Lacunas

### 1. Anexo clínico excluído pode continuar guardado na Backblaze

- **Fato:** o código apaga com `DeleteObject`, sem indicar a versão, e confere com `HEAD` que o arquivo sumiu. Na B2, os
  buckets guardam versões por padrão, e as antigas ficam **para sempre** se não houver regra. O arquivo some para o
  sistema, mas a versão anterior pode continuar lá.
- **Regra documentada hoje:** só `pendentes/` expira (`RUNBOOK_PRODUCAO.md`, Fase 200). Nada foi definido para
  `confirmados/`.
- **Risco:** alto. O mesmo vale para a eliminação da ficha (decisão D10), que ainda vai apagar esses arquivos.
- **Como fechar:** o proprietário confere, no bucket de **anexos**, o item "Lifecycle Settings". A opção esperada é
  manter só a última versão ("Keep only the last version of the file"), sem perder a regra de `pendentes/`. A mudança
  apaga versões antigas **sem volta**: ela só é feita depois de decidir se essas versões servem de proteção contra
  exclusão acidental.
- **Não** aplique no bucket de anexos as regras do bucket de backup: elas expiram arquivos em uso.

### 2. Snapshots manuais e branches do Neon não expiram

- **Risco:** médio. São cópias completas do banco, com dados que podem já ter sido eliminados.
- **Como fechar:** o proprietário apaga os dois snapshots de outubro quando confirmar que não precisa mais deles, e as
  duas branches `antes-1091` até 2027-01-21. Toda cópia criada antes de uma migration ganha data para apagar.
- Exceção formal acima de 30 dias só com motivo registrado neste arquivo.

### 3. Filas do Redis guardavam tarefas encerradas sem prazo (fechada no código)

- **Antes:** o limite era só por quantidade (1000 concluídas e 5000 com falha nos avisos e gatilhos, 500 e 500 no
  Google), e a avaliação manual de regra não tinha limite.
- **Agora:** `ProcessadorLimpezaFilas` roda de hora em hora no worker e remove, nas três filas, a tarefa encerrada em até
  24 horas, com ou sem falha. Os eventos da fila, que guardam o identificador e o motivo da falha, saem no mesmo prazo. A
  primeira rodada também tira o que já estava acumulado. O limite por quantidade continua como teto, inclusive na
  avaliação manual.
- **Por que uma limpeza, e não o limite por idade do BullMQ:** ele só age quando outra tarefa da mesma fila termina. Numa
  fila parada, a última ficaria para sempre.
- **Falha no painel por 7 dias:** antes de a tarefa sair, fica só a quantidade de falhas de cada hora, por fila, sem
  identificador nem conteúdo. Conta a hora em que a falha ocorreu, então a primeira limpeza não traz falha antiga para o
  painel. A falha de aviso e a de automação também ficam registradas no banco.
- **Sem envio repetido:** tarefa removida volta como nova, e quem decide o reenvio é o banco. Provado com Redis real.
- **Vale a partir do deploy.** Confirme no log do worker: "Limpeza das filas concluida".

### 4. Caixa de e-mail do remetente guarda tudo

- **Risco:** médio. O texto dos avisos fica na conta do Gmail mesmo depois da eliminação no sistema.
- **Como fechar:** decisão do proprietário. Opções: limpar "Enviados" com mais de 30 dias por regra da conta, ou
  registrar a exceção com justificativa.

### 5. GitHub guarda logs por 90 dias

- **Risco:** baixo. O repositório é público, e os logs não devem ter dado de paciente nem segredo.
- **Como fechar:** em Settings, Actions, General, reduzir a retenção para 30 dias.

## O que o proprietário confirma

| Onde | O que olhar |
| --- | --- |
| Backblaze, bucket de anexos | "Lifecycle Settings": qual opção está marcada |
| Upstash | Aba "Backups": o diário está ligado? Há backup manual antigo? |
| Render | Plano do workspace |
| GitHub | Retenção em Settings, Actions, General |
| Neon | Se os snapshots de outubro ainda são necessários |

## Fontes

- Neon: <https://neon.com/docs/postgres/backup-restore/history-window>
- Backblaze: <https://www.backblaze.com/docs/cloud-storage-lifecycle-rules> e
  <https://www.backblaze.com/docs/cloud-storage-s3-compatible-api-bucket-versions>
- Render: <https://render.com/docs/logging>
- Upstash: <https://upstash.com/docs/redis/features/backup>
- BullMQ: <https://docs.bullmq.io/guide/queues/auto-removal-of-jobs>
- Meta: <https://developers.facebook.com/documentation/business-messaging/whatsapp/data-privacy-and-security>
- Google Agenda: <https://support.google.com/calendar/answer/37113>
- OpenAI: <https://developers.openai.com/api/docs/guides/your-data>
- GitHub: <https://docs.github.com/en/actions/how-tos/manage-workflow-runs/remove-workflow-artifacts>
