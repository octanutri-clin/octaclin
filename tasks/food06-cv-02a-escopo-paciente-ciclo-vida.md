# CV-02a — escopo comum da ficha respeita o ciclo de vida (R4)

Origem: item CV-02 da auditoria R4 do ciclo de vida da ficha (2026-12-08). Decisão do proprietário de 2026-12-10:
"Pode bloquear toda escrita". Em `DELETION_PENDING`, toda escrita é bloqueada, não só a clínica. Isso inclui
cadastro, agenda e tarefas. Leitura e listagem continuam. `DELETED` bloqueia tudo.

A CV-02 sai em duas PRs. Esta (02a) cobre a verificação comum `garantirEscopoPaciente` e o que depende dela
diretamente, além da lista, da busca, do CSV, da lixeira, de arquivar/restaurar e da criação de consulta. A 02b cobre
os demais módulos (lista no fim).

## Regra

`garantirEscopoPaciente(m, tenantId, pacienteId, usuario, bloquear = false, finalidade = 'leitura')`
(`pacientes/aplicacao/escopo-paciente.ts`) passa a funcionar assim:

- **A consulta filtra `statusCicloVida: Not('DELETED')` para qualquer finalidade.** Uma ficha `DELETED` dá o mesmo
  404 de uma ficha inexistente ou fora da carteira. Não há 409 que revele que ela existiu.
- **Com `finalidade: 'escrita'`, a regra `exigirFichaAceitaEscrita(status)` roda depois da prova de carteira.**
  - Aceitam escrita: `ACTIVE`, `ARCHIVED` e `RETENTION_HELD`.
  - `DELETION_PENDING`, estado ausente ou estado desconhecido → 409, falhando fechado.
  - Mensagem: "Ficha em processo de eliminação: novas alterações estão bloqueadas."
- **Lock:**
  - `bloquear = true` mantém `pessimistic_write`.
  - Uma escrita sem `bloquear` pega `pessimistic_read`. Com isso a verificação serializa com a eliminação, que trava
    a linha com `FOR UPDATE`.
  - A leitura continua sem lock.

`exigirFichaAceitaEscrita` fica ao lado de `exigirFichaAceitaEscritaClinica` (CV-B) e usa a mesma allowlist. Muda
apenas a mensagem, porque agora vale para qualquer escrita.

## Classificação

| Ponto | Finalidade |
| --- | --- |
| `obterPorId`, `listarConsultasRecentes`, `listarEvolucoesClinicas`, `listarTarefasAcompanhamento`, `obterProntuario`, `obterLeituraLongitudinal`, `listarLinhaDoTempoPaginada`, `listarAcompanhamentoPediatrico`, `listarAvaliacoesAntropometricas` | leitura |
| `obterPrioridadeAcompanhamento` | leitura (a expiração automática do override é manutenção do sistema, não escrita do usuário) |
| `atualizar` (cadastro), `criarEvolucaoClinica`, `criarTarefaAcompanhamento`, `atualizarTarefaAcompanhamento`, `solicitarOverridePrioridadeAcompanhamento`, `removerOverridePrioridadeAcompanhamento`, `registrarAvaliacaoAntropometrica`, `excluirAvaliacaoAntropometrica`, `atualizarCompartilhamentoProgresso` | escrita |
| Gestações: `listar`, `detalhe` | leitura |
| Gestações: `criar`, `mudar` (encerrar, reabrir, referência, compartilhar) | escrita |
| `listar` / busca / `exportarCsv` (mesma consulta) e `listarArquivados` | exclui `DELETED`; `DELETION_PENDING` continua listada |
| Criação idempotente por referência externa (ficha visível) | exclui `DELETED` |
| `arquivar`, `restaurar` | escrita. Antes do `update`, `exigirEscritaNaFichaLocalizada` busca a ficha no mesmo escopo (`FOR UPDATE`). Fora da carteira, o `update` continua sem linha afetada e dá o mesmo 404 |
| Agenda `criarConsulta` (inclui recorrência e duplicação) | escrita: `Not('DELETED')`, `pessimistic_read` e 409 em `DELETION_PENDING` antes de gravar, sincronizar ou notificar |

## Fora desta PR (registrado)

- **`solicitarEliminacaoDadosLgpd`** fica inalterada. Ela é a própria transição de ciclo de vida, já trava a linha e já
  recusa `DELETED`.
- **`desativarContaAcesso`** fica inalterada. É uma ação que reduz acesso, como revogar um vínculo (CV-B, decisão de
  2026-12-09). Ela continua alcançando `DELETION_PENDING` e também `DELETED`. Uma conta de acesso ainda ativa numa ficha
  eliminada pode precisar ser desativada. **Decisão do proprietário (2026-12-10):** manter a desativação em `DELETED`,
  como exceção protetiva a "DELETED bloqueia tudo". Decidido também: a própria eliminação deve desativar a conta do
  paciente e encerrar as sessões. Isso sai numa PR própria, depois da CV-02b, sem depender de ação manual.
- **Ficam para a CV-02b:** documentos clínicos, exames, condutas, fotos e consentimento, comunicações, dashboard
  clínico, portal legado (perfil, check-in, exportação própria), compartilhamento de receitas e notificações internas.
  Também ficam para a 02b as demais escritas da agenda sobre consultas já existentes (reagendar, cancelar, atualizar).
- **Workers ficam para a CV-04.** Mobile segue NO-GO; o sync só é anotado.
- Hoje nenhum código grava `DELETION_PENDING`. O bloqueio é preventivo, como na CV-B.

## Testes

- **Unidade, `escopo-paciente.spec.ts` (novo, 8 casos):**
  - `Not('DELETED')` na consulta para as duas finalidades;
  - 404 uniforme;
  - `DELETION_PENDING`: leitura passa, escrita dá 409;
  - os três estados aceitos passam;
  - estado ausente ou desconhecido falha fechado;
  - lock por finalidade.
- **Unidade, `servico-pacientes.spec.ts`:**
  - override de prioridade: lê em `DELETION_PENDING`, criar ou remover dá 409 sem gravar;
  - `arquivar` e `restaurar`: 409 sem `update`, filtro `DELETED` na busca e no `update`;
  - lista e lixeira com `Not('DELETED')`.
  - Esses 6 casos falham no código anterior (RED conferido) e passam no novo.
- **Unidade, `servico-agenda.spec.ts`:** a criação de consulta em `DELETION_PENDING` dá 409 sem salvar, sem Google
  Calendar e sem notificação. Também confere o filtro e o lock.
- **Fixtures sem `statusCicloVida`** passam a usar `'ACTIVE'`, como o banco (`NOT NULL DEFAULT 'ACTIVE'`).
- **PostgreSQL** (`rls-isolamento-tenant.integracao.spec.ts`, caso "CV-02a"):
  - em `DELETION_PENDING`, ler a ficha, listar, ver evoluções, tarefas e gestações continua funcionando;
  - cadastro, evolução, tarefa, avaliação, arquivar e criar gestação dão 409;
  - o retrato do banco fica igual;
  - em `DELETED`: perfil, evoluções e gestações dão 404, uma escrita dá 404 e a ficha some da lista.
  - A agenda não entra no caso PG: o serviço depende de Google Calendar e comunicações. Fica na unidade.

## Rollback

Não há migration nem dado alterado. Para reverter, basta o revert da PR. O estado `DELETION_PENDING` não é gravado
por nenhum fluxo atual.

## Revisão R4 do Codex (2026-12-10, `3dd9cd7a`: REPROVADA) e correções

| Achado | Correção | Teste (RED no código revisado → GREEN) |
| --- | --- | --- |
| R4-684-01 (P1): o GET de prioridade gravava a expiração do override em ficha bloqueada | Persistir a expiração passou a ser escrita. A ficha é travada (`FOR SHARE`) antes da prioridade, na mesma ordem das escritas. Se a ficha não aceita escrita, o GET devolve o valor efetivo já sem o override vencido e não grava nada | Unidade: override vencido em `DELETION_PENDING` não salva prioridade nem histórico; em `ACTIVE`, continua gravando `override_expirado` |
| R4-684-02 (P1): a série recorrente era gravada antes da validação da ficha | `exigirPacienteAgendavel` (carteira, sem `DELETED`, `FOR SHARE`, 409 em `DELETION_PENDING`) roda na mesma transação que cria a série. A guarda por ocorrência continua | Unidade: 409 e 404 sem série, sem consulta, sem Google e sem notificação |
| R4-684-03 (P1): a fixture do PostgreSQL tinha o nome sem cifra | O caso cifra o nome com `c.cripto` antes da primeira leitura | Só no CI (sem Docker local). A falha anterior no CI foi exatamente "Conteudo cifrado invalido" na linha da primeira leitura |
| R4-684-04 (P2): o replay de paciente devolvia ficha `DELETED` a papel sem carteira | `mapearPacienteExistenteDaCarteira` devolve 404 para `DELETED` também no ramo sem profissional. Os três caminhos de replay passam por ele | Unidade: Collaborator recebe 404 e nada é salvo |
| R4-684-05 (P2): o replay da agenda devolvia consulta de ficha `DELETED` | `exigirConsultaNaCarteira` sempre consulta a ficha com `Not('DELETED')`. A restrição de carteira do Professional é mantida. A ficha em `DELETION_PENDING` segue como leitura sem efeitos | Unidade: Collaborator e Professional recebem 404. O mock da agenda passou a aplicar o operador `Not` |
| R4-684-06 (P2): as integrações da agenda rodavam depois do commit sem revalidar a ficha | Antes de despachar Google e notificações, a ficha é relida: se já não aceita escrita, nada externo sai. A gravação do resultado revalida a ficha com `FOR SHARE` na mesma transação e não grava se ela entrou em eliminação. **Janela residual aceita:** entre a releitura e a chamada externa ainda há um intervalo. Segurar o lock da ficha durante chamadas HTTP poderia causar deadlock entre conexões, que o PostgreSQL não detecta. Por isso a compensação fica com a própria eliminação: cancelar consultas futuras e eventos externos, na PR "eliminação desativa a conta" ou na CV-04 | Unidade: ficha que entra em `DELETION_PENDING` logo após salvar a consulta não gera evento nem notificação |
| R4-684-07 (P2): arquivar e restaurar podiam executar o UPDATE sem a linha travada | Busca travada vazia encerra com o 404 da operação. O UPDATE só roda com a ficha travada e validada | Unidade: busca vazia, nenhum UPDATE |

Pedidos adicionais da revisão no caso PostgreSQL:

- **Disputa de transações.** Outra conexão segura `FOR UPDATE` na ficha. A evolução fica esperando o lock: o teste confirma a espera em `pg_locks`. Quando a outra transação confirma `DELETION_PENDING`, a evolução recebe 409 e nada é gravado.
- **Outro profissional do mesmo tenant.** Recebe 404, não 409, em ler, escrever e arquivar.

Fora da PR:

- **Governança de repositório (CI).** O job falha porque `SQ-2026-255` (minimatch em dependência de desenvolvimento) passou da data de revisão em 2026-12-09. A falha depende só da data e afeta qualquer branch. A correção está na PR #685 (inventário reconciliado e ratificado até 24/12).

## Re-revisão do Codex (2026-12-10, `cf860db4`: REPROVADA) e correções

Resolvidos na re-revisão: 01, 04, 05 e 07. Parcial: 02 e 03. Bloqueantes: 06 (parcial), 08 e 09 (novos).

| Achado | Correção | Teste |
| --- | --- | --- |
| R4-684-06 (P2): Google e notificações dividiam uma só checagem; uma eliminação durante a chamada ao Google ainda deixava as notificações saírem e perdia o id do evento | **Decisão do proprietário (2026-12-10): opção C.** A ficha é relida antes de cada efeito externo: antes do Google (já existia) e de novo antes das notificações. Se a ficha deixou de aceitar escrita depois que o evento foi criado, as notificações não saem e o evento é removido na hora com o id ainda em memória (`compensarEventoGoogleCriado`). Se a gravação do resultado é descartada porque a ficha mudou durante as notificações, o evento também é removido | Unidade RED → GREEN: eliminação durante a chamada ao Google (sem notificação, `cancelarEvento` com o id criado); eliminação durante as notificações (resultado descartado, `cancelarEvento`). Controle: ficha ativa não aciona compensação |
| R4-684-08 (P2): a prova de lock contava qualquer lock em espera no `pg_locks` e uma falha deixava a transação aberta | A espera é provada pelo PID: a sessão da escrita precisa estar em `wait_event_type='Lock'` com o PID da transação de teste em `pg_blocking_pids`, com espera limitada. `rollback` no `finally` se algo falhar, e a escrita pendente é aguardada depois de liberar o lock | Só no CI (sem daemon Docker local; o PostgreSQL 16 local não tem TimescaleDB) |
| R4-684-09 (P2): mudança de estado entre o commit da série e a primeira ocorrência deixava série vazia | Qualquer erro que não seja conflito de horário remove a série antes de propagar, mas só se nenhuma ocorrência foi gravada com ela; a conferência é feita no banco, na mesma transação da remoção. O caminho "todas as ocorrências puladas" usa a mesma remoção condicional | Unidade RED → GREEN: eliminação logo depois de gravar a série (409, nenhuma consulta, série removida). Controle: com uma ocorrência gravada, a série não é apagada |

Correção de CI no mesmo ciclo: o caso PostgreSQL "CV-02a" falhava com `No metadata for "AgendaConsultaOrm"` porque `listar` projeta a próxima consulta e o DataSource da suíte não registrava essa entidade. A entidade entrou na lista do DataSource da suíte.

## Segunda re-revisão do Codex (2026-12-10, `201b731d`: REPROVADA) e correções

Sem regressão em 01, 02, 04, 05 e 07. Parciais: 03 (prova incompleta, ver 11), 06 (ver 10), 08 e 09. Bloqueantes novos: 10 e 11.

| Achado | Correção | Teste |
| --- | --- | --- |
| R4-684-10 (P2): o WhatsApp usava a releitura feita antes do e-mail; uma eliminação durante o e-mail ainda deixava o WhatsApp sair | Na criação da consulta, a ficha é relida antes de criar a mensagem de cada canal e de novo antes de publicá-la. Se a ficha deixou de aceitar escrita, o canal devolve `ignorado` (`ficha_indisponivel`), sem `mensagemId`, para o reprocessamento não republicar. A compensação do Google segue igual | Unidade RED → GREEN: eliminação durante o e-mail (um único disparo, só o e-mail publicado); eliminação entre criar e publicar a mensagem (nada publicado) |
| R4-684-11 (P1): o DataSource do caso PostgreSQL "CV-02a" ainda não registrava `EvolucaoClinicaOrm` e outras entidades lidas pela ficha | Registradas todas as entidades que `ServicoPacientes` e `ServicoGestacoesPaciente` usam e que faltavam: evoluções, tarefas, condutas e versões, prioridade e histórico, questionários, envios, respostas e log diário. Nenhuma tem relação ORM com outra entidade | Só no CI (sem daemon Docker local) |
| R4-684-08 (P2, parcial): a prova aceitava qualquer sessão bloqueada pelo PID do teste | A escrita da prova roda com um executor que registra o `pg_backend_pid()` de cada transação dela. A asserção exige que um desses PIDs esteja bloqueado pelo PID do teste (`pg_blocking_pids`), como no padrão já usado na suíte | Só no CI |
| R4-684-09 (P2, corrida com FK): uma ocorrência inserida entre a conferência e o DELETE fazia a limpeza falhar com 23503 e trocar o erro original | A limpeza trava a série com `FOR UPDATE` antes de conferir as ocorrências: o INSERT de uma ocorrência pega `FOR KEY SHARE` na série pela FK e espera. A limpeza é de melhor esforço: a falha dela nunca substitui o erro original. Resíduo aceito: se a limpeza falhar, sobra uma série sem ocorrências, só com metadados de agendamento e sem efeito externo | Unidade RED → GREEN: trava antes de apagar; DELETE que falha mantém o 409 original |

## Terceira re-revisão do Codex (2026-12-10, `65f1d514`: REPROVADA) e correção

Corrigidos com CI PASS: 03, 08 e 11 (suíte RLS no PostgreSQL de serviço e no Testcontainers). Corrigido com resíduo aceito: 09. Sem regressão: 01, 02, 04, 05 e 07. Resíduo em 06 e 10 via 12, o único bloqueante novo.

| Achado | Correção | Teste |
| --- | --- | --- |
| R4-684-12 (P1): `dispararMensagemSistema` grava a mensagem e o evento `notificacao.enviar` da outbox na mesma transação; quando a agenda detectava o bloqueio e pulava a publicação direta, a rotina da outbox ainda podia entregar a mensagem | O processador de notificações relê a ficha de toda mensagem com paciente, logo antes do adaptador, com a mesma allowlist de escrita. Fora dela, a mensagem vira `cancelado` (`ficha_indisponivel`) sem chamar o provedor; num follow-up, a ocorrência vira `suprimida`. A guarda vale para toda mensagem de paciente, não só `agenda.consulta.agendada`: a mensagem da agenda não grava o evento nos metadados, e a decisão do proprietário bloqueia efeitos em `DELETION_PENDING` e `DELETED` em qualquer finalidade. Leitura sem lock, porque o adaptador roda dentro da transação | Unidade RED → GREEN: mensagem pendente com ficha em `DELETION_PENDING` e em `DELETED` (adaptador não chamado, `cancelado`); follow-up suprimido. Controle: ficha `ACTIVE` envia |

## Quarta re-revisão do Codex (2026-12-11, `e390ff00`: APROVÁVEL) e correção do P3

Todos os achados 01–12 corrigidos (09 com resíduo aceito; 06 no escopo da opção C). Um P3 novo, não bloqueante, corrigido no mesmo ciclo por ser pequeno e ligado ao cancelamento desta PR.

| Achado | Correção | Teste |
| --- | --- | --- |
| R4-684-13 (P3): um `failed` tardio do WhatsApp, de uma tentativa anterior, transformava `cancelado` (`ficha_indisponivel`) em `falhou` e devolvia a mensagem à fila de reenvio manual | O webhook grava os metadados de entrega com `update` sem tocar em `status` e `erro`. A troca para `falhou` não acontece quando a mensagem está cancelada pela ficha e é condicional ao status lido (`update ... where id and status = <lido>`), então também perde para um cancelamento do worker entre a leitura e a gravação | Unidade RED → GREEN: failed tardio sobre `cancelado`/`ficha_indisponivel`; disputa em que o worker cancela depois da leitura do webhook. O teste existente de `failed` continua marcando `falhou` |

## Confirmação final do Codex (2026-12-11, `5538c362`: APROVÁVEL)

R4-684-13 corrigido, nenhum achado novo. CI do backend PASS (suíte completa no PostgreSQL de serviço e RLS no Testcontainers). Governança segue FAIL só pela revisão vencida de SQ-2026-255, corrigida na PR #685.

**Backlog fora do escopo (preexistente):** o webhook do WhatsApp regrava o `payload` JSONB inteiro a partir do que leu. Se outro processo gravar `resultadoEnvio` entre a leitura e a escrita, esse campo pode voltar ao valor antigo. O `save` anterior tinha o mesmo comportamento. A correção é atualizar só `ultimoStatusMeta` no JSONB, numa PR separada.

### Janela residual aceita (decisão do proprietário, opção C, até a CV-04)

- **O que continua possível:** a remoção do evento no Google é de melhor esforço. Se a chamada de remoção falhar, ou se a eliminação acontecer entre a releitura de um efeito e o próprio efeito (o Google, a criação ou a publicação da mensagem de cada canal), um evento ou uma notificação pode sair para uma ficha já em eliminação. Uma mensagem criada e não publicada continua na outbox, mas o processador de notificações relê a ficha antes do envio e a cancela (R4-684-12); resta só a janela entre essa leitura e a chamada ao provedor.
- **Sem log da falha:** o evento carrega o nome do paciente.
- **Até quando vale:** até a CV-04, que traz o envio durável. Lá, Google e notificações passam a ser trabalho gravado na transação da consulta, e a eliminação cancela o que estiver pendente.
- **O que não muda:** nenhum dado é gravado na ficha depois que ela entra em eliminação.
