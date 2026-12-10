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
