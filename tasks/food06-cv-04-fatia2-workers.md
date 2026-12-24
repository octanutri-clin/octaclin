# CV-04 fatia 2: workers de criação respeitam o ciclo de vida da ficha

Plano: `tasks/food06-cv-04-entregas-assincronas.md`, item 2 das fatias. Risco R4 (PHI/PII, workers, persistência).
Sem migration, sem rota nova, sem configuração. Data da evidência local: 2026-12-22.

## Regra

Um worker não cria registro para ficha que não aceita escrita: `DELETION_PENDING`, `DELETED`, ausente ou estado
desconhecido. `ACTIVE`, `ARCHIVED` e `RETENTION_HELD` seguem como antes. Para o worker, ficha bloqueada é "nada a
fazer": não vira erro, não repete tentativa e não interrompe o lote.

São duas camadas (`pacientes/aplicacao/ficha-em-worker.ts`):

1. **Seleção:** o filtro fica no SQL, antes do `LIMIT`. Ficha bloqueada não ocupa o lote.
2. **Gravação:** a ficha é relida em `FOR SHARE` na transação que grava. A eliminação trava a ficha em `FOR UPDATE`,
   então ela espera o commit do worker, ou o worker já enxerga o estado novo e não grava.

A releitura da última milha (`processador-notificacoes`) continua igual.

## Decisão pedida pelo plano

`dispararMensagemSistema` **não ganhou opção**: a proteção vale sempre. Uma opção deixaria um caminho sem proteção para
o próximo chamador esquecer. Com ficha bloqueada, devolve `null`, e o tipo de retorno obriga cada chamador a tratar.
`dispararAvisoAgenda` passou a delegar para ele, com o mesmo contrato do R4-691-40 e do R4-701-01: chave de
idempotência já usada devolve a mensagem existente sem ler a ficha.

## O que mudou

| Ponto | Antes | Agora |
| --- | --- | --- |
| `dispararMensagemSistema` | gravava mensagem e outbox sem ler o ciclo de vida | relê em `FOR SHARE`; bloqueada devolve `null` |
| `enfileirarMensagemAutomacao` (também usado pelo aviso de plano publicado) | idem | `ignorada/ficha_indisponivel` |
| `processarLembreteMaterialNaoVisualizado` | gravava aviso no portal já como `enviado`, **sem passar pela última milha** | relê em `FOR SHARE`; bloqueada não grava |
| `processador-lembretes-materiais` | agendava para qualquer ficha | filtro no SQL |
| `processador-followups-agenda` | reivindicava e criava | filtro no SQL; ocorrência em curso vira `suprimida/ficha_indisponivel` |
| `servico-followups-agenda` (`reconciliarPendentes`) | criava ocorrência e atualizava a consulta | filtro no SQL; trava a ficha antes de cada consulta, em ordem crescente |
| `processador-reagendamento-apos-falta` | alterava o `payload` da consulta em quatro transações | filtro no SQL; toda escrita passa por `travarConsultaComFicha` |
| `servico-lembretes-agenda` | enviava e gravava na consulta | filtro no SQL; não envia nem grava |
| `servico-recall-inatividade` | selecionava só por arquivamento | filtro no SQL; não envia nem registra execução |
| `servico-checkin-atrasado` | idem | filtro no SQL e releitura antes do disparo |
| `dispararGatilhoAutomacao` | criava execução e outbox | relê em `FOR SHARE`; bloqueada não dispara |
| `despachante-acoes-automacao` | criava tarefa e notificação | `ignorada` |
| `servico-recalculo-prioridade-acompanhamento` | gravava prioridade, histórico e gatilho | filtro no SQL e releitura por ficha |
| `servico-retornos-sem-consulta` | ficha em eliminação era elegível | `paciente_indisponivel` na simulação e na aprovação |
| `processador-lembretes-acompanhamento` | filtrava na busca, sem lock | também relê em `FOR SHARE` ao gravar |

## Conferido e sem mudança

Corrige a tabela do plano, que listava estes pontos como abertos:

- `processador-email-resumos`: envia só contagens; não lê nem grava ficha.
- `processador-outbox-gatilhos-automacao`: publica ids opacos. Quem age (`despachante`) está protegido.
- `processador-automacoes`: atualiza só o estado da própria execução.

## Ordem de locks

- Ficha antes da consulta, da ocorrência e da mensagem. Fichas em ordem crescente quando há mais de uma na transação.
- O agendador de materiais trava a ficha e depois o envio, em uma transação curta por candidato (R4-741-02).
- A reconciliação de follow-up trava ficha, consulta e só então ocorrências, em uma transação por consulta (R4-741-03).
- O follow-up trava a ocorrência ao reivindicar e faz commit antes de ler a ficha.
- Quem finaliza um questionário já atualiza a ficha na mesma transação antes do gatilho; não há ordem nova.

## Revisão independente de 2026-12-23 (Codex, `96a84454`: reprovado, 3 P2 e 2 P3)

| Achado | Correção |
| --- | --- |
| R4-741-01 | A execução do recall relê a ficha em `FOR SHARE` na transação que grava; bloqueada não grava, seja qual for o resultado. |
| R4-741-02 | Lembrete de material: ficha antes do envio; envio e elegibilidade relidos na transação que adia o prazo e grava a saída. |
| R4-741-03 | Reconciliação: ficha, consulta, ocorrências. O deadlock foi reproduzido em PostgreSQL antes da correção. |
| R4-741-04 | Reivindicação vencida (5 min) de ficha bloqueada é encerrada em lote de 30, sem criar entrega. Se a mensagem já existia, a ocorrência aponta para ela e a última milha cancela o envio. |
| R4-741-05 | Agendamentos de questionário: ficha bloqueada sai antes do limite de 100, e o bloqueio da ficha não invalida a autorização. |

Efeito aceito da R4-741-01: se a eliminação começar entre o envio e o registro, o recall enviado fica sem execução. Se
ela for desfeita, o teto de frequência não enxerga esse contato.

## Revisão independente de 2026-12-24 (Codex, `b7ddd236`: reprovado, 1 P2 e 2 P3)

R4-741-01 a 05 foram fechados. Os três novos foram reproduzidos em PostgreSQL antes da correção:

| Achado | Correção |
| --- | --- |
| R4-741-06 | Lembrete legado: a consulta é relida antes do envio e de novo no registro, em `FOR UPDATE`, depois da ficha. Se foi cancelada, remarcada ou já tem lembrete, nada é gravado. O registro altera só `notificacoes` e `payload`, a partir do valor atual. |
| R4-741-07 | Toda leitura e transição do follow-up exige estado `processando` e o `reivindicado_em` que o próprio worker gravou. A posse é conferida de novo antes de criar a mensagem. |
| R4-741-08 | `executarPorItem` isola cada candidato. Vale também para os outros dois laços com o mesmo defeito: lembrete legado e reconciliação de follow-ups. O aviso leva só a contagem, a classe do erro e o SQLSTATE. |

Limites aceitos: se a equipe cancelar depois que a mensagem do lembrete legado já foi criada, ela ainda sai, como antes;
o motor novo confere a consulta na última milha. Se a reivindicação mudar de dono entre a conferência e a criação, a
chave de idempotência impede a segunda mensagem.

## Limites

- Mensagens, tarefas e ocorrências que já existiam quando a ficha entrou em eliminação não são apagadas aqui. A última
  milha cancela o envio; a remoção pertence às fatias seguintes.
- Ocorrência de follow-up de ficha bloqueada fica `pendente` e parada. Se a eliminação for desfeita, ela volta a ser
  avaliada; se o horário da consulta já passou, é suprimida como `consulta_alterada`.
- Achado fora do escopo: `finalizarFormularioPaciente` e o rascunho do formulário público gravam sem conferir o ciclo de
  vida. Entra no levantamento do lote 4 da CV-02b (portal do paciente).

## Perspectivas de experiência

Nenhuma tela, texto ou rota mudou. **Nutricionista:** uma ficha em eliminação deixa de aparecer como elegível no
retorno sem consulta, com o motivo já existente. **Paciente:** deixa de receber aviso novo depois do pedido de
eliminação; nada muda para as demais fichas. Avaliação do agente principal, em sequência, sem subagente separado.

## Evidência

- RED antes da implementação: 64 testes falhando em 13 arquivos.
- Backend completo, build, confiabilidade, redação de auditoria e segredos: PASS local.
- PostgreSQL 16 local descartável: `ficha-em-worker.postgres.integracao.spec.ts` roda os workers reais nos cinco
  estados, a eliminação em curso (o worker espera o lock e não grava) e a ordem inversa (a eliminação não pega a ficha
  antes do commit). Entrou em `test:rls:testcontainers`, que no CI usa PostgreSQL 15.
- Cinco mutações (sem `FOR SHARE`, sem filtro, sem checagem) derrubaram ao menos um teste cada.
- A spec nova conecta como dona do banco: ela prova SQL e locks, não RLS. RLS com a role de runtime segue nas suítes
  próprias, inclusive a de comunicações.
- HawkScan: SKIPPED, sem `HAWK_API_KEY`.

## Rollback

Reverter o commit. Não há schema nem dado migrado. Reverter reabre a criação de registros para ficha em eliminação.
