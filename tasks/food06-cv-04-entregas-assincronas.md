# CV-04: efeitos assíncronos e externos da ficha em eliminação (planejamento, só documento)

Origem: item CV-04 da auditoria R4 do ciclo de vida da ficha (2026-12-08) e itens herdados das PRs da CV-02a e da
CV-02b (ver "Itens herdados"). Este documento é o plano. Ele não muda código, migration nem configuração.

Risco: R4 (PHI/PII, efeitos externos, workers, persistência). Cada PR de implementação desta fase declara o próprio
risco, rollback e revisão cruzada.

Regra de ciclo de vida já aprovada (CV-02, 2026-12-10): em `DELETION_PENDING` toda escrita responde 409 e as leituras
continuam; `DELETED` responde o 404 de registro inexistente. A CV-04 leva essa regra para o que **não passa por uma
rota**: workers, outbox, webhooks de integração, provedores (Google, WhatsApp, e-mail, push) e storage.

## Problema

As rotas já filtram a ficha pelo ciclo de vida (CV-02a e CV-02b). Os workers e os envios externos, em sua maioria,
não. Eles leem a ficha só por `arquivadoEm`, ou nem leem, e podem:

- enviar mensagem, push, e-mail ou webhook com dado de uma ficha já em eliminação ou eliminada;
- criar ou atualizar evento no Google para essa ficha;
- gravar registro novo ligado ao `paciente_id` depois da eliminação.

O último elo de alguns canais já é protegido (ver "Já protegido"). O que falta é a releitura no ponto de despacho de
cada worker e a remoção dos efeitos externos que a eliminação deixa para trás.

## Já protegido (fato observado em `origin/main`, 2026-12-17)

| Ponto | Proteção |
| --- | --- |
| `comunicacoes/aplicacao/processador-notificacoes.ts` | relê a ficha (`fichaAceitaEnvio`) antes do envio final; cancela com `ficha_indisponivel`. Cobre e-mail e WhatsApp na última milha. |
| `comunicacoes/aplicacao/processador-lembretes-acompanhamento.ts` | relê o ciclo de vida antes de gerar o lembrete. |
| Aviso da agenda (`dispararAvisoAgenda`) | trava a ficha `FOR SHARE` até o commit da mensagem e da outbox; ficha que não aceita escrita devolve `null` sem gravar. |
| Escritas da agenda no Google (`servico-agenda`) | `fichaAceitaEfeitosExternos` antes e depois da chamada ao provedor (CV-02a, R4-691). |

`dispararMensagemSistema` não recebe opção de ciclo de vida: os registros são criados, mas o envio final continua
barrado pelo processador de notificações. A CV-04 decide se a criação também deve parar (ver PR 2).

## Lacunas confirmadas (P2)

1. **Webhooks de integração.** `integracoes/aplicacao/escopo-webhook-profissional.ts` (`podeEntregarWebhook`) só
   confere carteira e `arquivadoEm: IsNull()`. Um evento de uma ficha `DELETION_PENDING` ou `DELETED` pode ser entregue
   a um destino externo configurado pelo profissional.
2. **Push de receita compartilhada.** `planos-alimentares/aplicacao/processador-compartilhamento-receitas.ts` lê a
   ficha só por `arquivadoEm` e envia o push.
3. **WhatsApp recebido.** Em `comunicacoes/aplicacao/servico-webhook-whatsapp.ts`, `encontrarPacientePorEnvioAnterior`
   associa a mensagem recebida ao `pacienteId` de um envio anterior, sem ler a ficha. Uma mensagem nova pode ser ligada
   a uma ficha `DELETED`. A associação por contato não acontece, porque a eliminação grava `NULL` no contato (CV-01).

## Workers sem verificação própria de ciclo de vida

Levantamento por leitura de código em `origin/main` (2026-12-17). "Última milha" quer dizer que o envio final passa
pelo processador de notificações, que relê a ficha; o worker em si ainda cria registros.

| Módulo | Worker ou serviço | Efeito | Proteção hoje |
| --- | --- | --- | --- |
| Comunicações | `processador-outbox-comunicacoes` | publica mensagens da outbox | última milha |
| Comunicações | `processador-lembretes-materiais` | cria lembrete | última milha |
| Comunicações | outbox de auditoria | grava evento de auditoria | nenhuma (decidir na CV-03 se deve continuar) |
| Agenda | `processador-followups-agenda` | cria follow-up e mensagem | última milha |
| Agenda | `processador-reagendamento-apos-falta` | cria mensagem de reagendamento | última milha |
| Agenda | `processador-renovacao-google-calendar` | renova canal de sincronização | nenhuma |
| Agenda | `processador-sincronizacao-google-calendar` | importa e ajusta eventos | nenhuma |
| Automações | `processador-automacoes`, `despachante-acoes-automacao` | executa ações (mensagem, tarefa, tag) | parcial (só as mensagens, na última milha) |
| Automações | `processador-checkin-atrasado`, `processador-lembretes-agenda`, `processador-recall-inatividade` | cria lembrete ou mensagem | última milha |
| Automações | `processador-outbox-gatilhos-automacao` | dispara gatilhos | nenhuma |
| Integrações | `processador-webhooks` | entrega HTTP externa | **nenhuma (lacuna 1)** |
| Notificações | `processador-email-resumos` | e-mail de resumo ao profissional | nenhuma (conferir se o resumo cita a ficha) |
| Pacientes | `processador-recalculo-prioridade-acompanhamento` | grava prioridade na ficha | nenhuma |
| Planos alimentares | `processador-compartilhamento-receitas` | push ao paciente | **nenhuma (lacuna 2)** |
| Questionários | `processador-agendamentos` | envia questionário | nenhuma |
| Gamificação | `processador-retencao-piloto` | limpeza por prazo | não lê ficha (alinhar com a CV-03) |
| Agenda | `servico-lembretes-agenda`, `servico-recall-inatividade`, `servico-retornos-sem-consulta` | selecionam fichas para lembrete | última milha |

Cada linha vira um teste na PR que a cobre. A tabela é ponto de partida, não prova: cada PR relê o código antes de
mudar.

## Itens herdados de PRs anteriores

- **Coordenação durável entre adoção e compensação no Google** (decisão do proprietário, 2026-12-11, "Coordenação na
  cv 4"). Ver [`food06-cv-02b-lote2-agenda.md`](food06-cv-02b-lote2-agenda.md).
- **Remoção dos eventos Google da ficha**, vinculados ou não, na eliminação. Hoje a eliminação não remove nem os
  vinculados. Bloqueia a ativação da eliminação para quem integra a agenda ao Google. A fatia 3a grava o que apagar, a 3b
  apaga e a 3c mostra em Operações o que ficou bloqueado. Ver [`food06-cv-04-fatia3-google-plano.md`](food06-cv-04-fatia3-google-plano.md).
- **Janela residual da CV-02a (opção C).** Vale até a CV-04 trazer o envio durável: Google e notificações passam a ser
  trabalho gravado na transação da consulta, e a eliminação cancela o que estiver pendente. Ver
  [`food06-cv-02a-escopo-paciente-ciclo-vida.md`](food06-cv-02a-escopo-paciente-ciclo-vida.md).
- **Cancelamento das consultas futuras** da ficha eliminada.
- **Reenvio pela central operacional** (`reprocessarMensagemFalha`): republica sem reler a ficha; hoje o processador
  de notificações cancela.
- **Contrato da transição para `DELETION_PENDING`.** Nenhum código move a ficha para esse estado hoje. Quando existir,
  a transição deve travar a ficha `FOR UPDATE`, como a eliminação, para serializar com as escritas que leem a ficha em
  `FOR SHARE` (CV-02b lote 3).
- **Purga de objetos no storage** (anexos, fotos, documentos) conforme a decisão da CV-03.
- **"Eliminação desativa a conta"**: PR relacionada, já planejada. A CV-04 depende dela para o push e o portal.

## Fatiamento proposto

Uma PR por fatia, nesta ordem. Cada uma com TDD (teste negativo primeiro), gates e revisão cruzada.

1. **Lacunas P2** (webhooks, push de receitas, WhatsApp recebido). Releitura da ficha com `fichaAceitaEnvio` no ponto
   de despacho; WhatsApp recebido sem associação a ficha que não aceita escrita. Sem migration.
2. **Workers de criação** (follow-ups, lembretes, recall, reagendamento, questionários, automações): parar antes de
   gravar, além da última milha. Decidir se `dispararMensagemSistema` ganha a opção de ciclo de vida. Sem migration.
3. **Google**: remoção dos eventos da ficha na eliminação e coordenação durável com a adoção. Provável migration
   (fila ou estado de remoção). Precisa de ensaio em banco descartável.
4. **Envio durável**: Google e notificações gravados na transação da consulta; a eliminação cancela o pendente. Encerra
   a janela residual da CV-02a. Provável migration.
5. **Storage e consultas futuras**: purga e cancelamento, depois da decisão da CV-03. A purga está em
   `food06-cv-04-fatia5-anexos.md`; o cancelamento ainda não começou.

As fatias 3 a 5 dependem de decisões da CV-03 e do proprietário. As fatias 1 e 2 não dependem.

## Perguntas ao proprietário

1. A fatia 1 pode começar já, antes da CV-03 fechar?
2. Um evento de webhook de integração de uma ficha eliminada deve ser descartado em silêncio ou registrado como
   descartado para o profissional (sem dado da ficha)?
3. Mensagem de WhatsApp recebida que só casaria com uma ficha eliminada: fica sem paciente (caixa geral) ou é
   descartada?
4. Na eliminação, os eventos Google da ficha são apagados ou anonimizados no calendário do profissional?

## Fora do escopo

- Base legal, prazos e o que manter: CV-03 e ATV-2.
- Ativação da flag: segue bloqueada por ATV-1..9.
- Mobile: segue NO-GO.

## Como este levantamento foi feito

Leitura dos `processador-*.ts` e dos serviços citados em `origin/main`, buscando a leitura da ficha (`statusCicloVida`,
`fichaAceitaEnvio`, `fichaAceitaEscrita`, `arquivadoEm`) antes de cada efeito. Nenhum dado real foi consultado.
