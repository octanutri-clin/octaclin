# CV-02b lote 3: módulos da equipe respeitam o ciclo de vida da ficha (R4)

Continuação da CV-02b ([`food06-cv-02b-ciclo-vida-modulos.md`](food06-cv-02b-ciclo-vida-modulos.md)). A regra é a
mesma dos lotes 1 e 2 (decisão do proprietário de 2026-12-10):

- Em `DELETION_PENDING`, toda escrita é bloqueada com 409; leitura e listagem continuam.
- `DELETED` bloqueia tudo, com o mesmo 404 de ficha inexistente.

Risco: R4 (PHI/PII, tenancy, carteira). Sem migration. Workers continuam na CV-04. Mobile segue NO-GO.

## Decisões do proprietário (2026-12-17)

| Pergunta | Decisão |
| --- | --- |
| Retirar compartilhamento de receita já enviado em `DELETION_PENDING` | **Permitido.** Retirar só reduz o tratamento, como revogar o consentimento fotográfico (decisão de 2026-12-11). Compartilhar receita nova dá 409; em `DELETED`, tudo dá 404 |
| Rotas do portal do paciente sobre receitas (ver as compartilhadas, consentimento de avisos, push) | **Lote 4**, junto com o resto do portal legado. O lote 3 fica só no lado da equipe |
| Notificação interna de paciente com ficha `DELETED` | **Ocultar o paciente:** a notificação continua na lista, mas sem nome e sem `pacienteId` (o link daria 404). O texto da notificação não muda |

## Escopo (lado da equipe)

| Área | Serviço | Leitura | Escrita |
| --- | --- | --- | --- |
| Compartilhamento de receitas | `servico-compartilhamento-receitas.ts` | `obterConsentimentoParaEnvio`, `listarEnviosProfissional` | `compartilhar` (409 em `DELETION_PENDING`); `retirar` (permitido em `DELETION_PENDING`, 404 em `DELETED`) |
| Notificações internas | `servico-notificacoes.ts` | `listar`: paciente `DELETED` sem nome e sem `pacienteId` | marcar como lidas não é escrita na ficha |
| Dashboard clínico | `servico-dashboard-clinico.ts` | ficha `DELETED` fora das listas e dos indicadores por paciente (os contadores agregados de consultas seguem como antes, ver R4-711-05) | ocultar alerta de ficha `DELETED` é recusado (alerta indisponível) |
| Comunicações manuais (HTTP da equipe) | `servico-comunicacoes.ts` | `listarMensagens`: Professional não vê ficha `DELETED`; a listagem geral tira as mensagens de ficha `DELETED` | `dispararMensagem`, `registrarNotaWhatsapp` (com paciente) e `associarContatoWhatsapp`: 409 em `DELETION_PENDING`, 404 em `DELETED`, ficha travada `FOR SHARE` (`FOR UPDATE` ao associar contato). Chave repetida no disparo manual só devolve a mensagem da mesma ficha, não `DELETED` e na carteira. Associar contato não muda o dono de mensagem de outra ficha que não aceite escrita |

## Fora do lote 3

- Envios automáticos e de sistema (`dispararMensagemSistema`, `enfileirarMensagemAutomacao`, avisos de plano,
  materiais e acompanhamento) e o registro de notificação disparado por evento: workers, ficam na CV-04.
- Portal do paciente: lote 4.
- `obterMensagem` só é chamado pelo controlador logo depois do disparo, que já passou pela ficha.

## Testes

- **`servico-compartilhamento-receitas-food07.spec.ts` (+4):** `compartilhar` em `DELETION_PENDING` dá 409 sem
  gravar; estado ausente ou desconhecido dá 409 (fail closed); `DELETED` dá 404 nos quatro métodos; em
  `DELETION_PENDING`, leitura e `retirar` continuam.
- **`servico-notificacoes.spec.ts` (+2):** ficha `DELETED` fica na lista sem nome e sem `pacienteId` (o nome nem é
  descriptografado), `DELETION_PENDING` mantém; estado ausente não oculta.
- **`servico-dashboard-clinico.spec.ts` (+2):** ficha `DELETED` fora do painel (sem retorno, atendimentos, alertas),
  `DELETION_PENDING` continua; alerta de conduta de ficha `DELETED` não pode ser ocultado.
- **`servico-comunicacoes.spec.ts` (+11, mais 7 da revisão provisória):** disparo manual em `DELETION_PENDING`, `DELETED` e estado ausente sem
  gravar mensagem nem outbox; ficha ativa grava sob `FOR SHARE` filtrando `DELETED`; nota interna e associação de
  contato bloqueadas nos dois estados; nota sem paciente continua; listagens do Professional e geral. Os fixtures
  antigos ganharam `statusCicloVida: 'ACTIVE'`, porque a ficha sem estado agora falha fechada.

## Revisão provisória v1 (mesmo modelo, não independente)

Um subagente separado revisou `63323df3..cb6753a9` e reprovou por R4-711-01 e 02. Resultado das correções:

| Achado | Severidade | Tratamento |
| --- | --- | --- |
| R4-711-01: associar contato (Collaborator/SuperAdmin) reatribuía mensagem de outra ficha `DELETED` ou `DELETION_PENDING` | P2 | Corrigido. As outras fichas são lidas `FOR SHARE` na mesma transação; só muda de dono a mensagem cuja ficha aceita escrita (allowlist, falha fechada) |
| R4-711-02: chave repetida no disparo manual devolvia a mensagem (payload completo) de ficha `DELETED`, de outra ficha ou fora da carteira | P2 | Corrigido. A repetição exige o mesmo `pacienteId`, ficha não `DELETED` e carteira; `DELETION_PENDING` devolve a existente (leitura). Vale também no caminho do conflito de índice |
| R4-711-03: `FOR SHARE` seguido de `UPDATE` da ficha ao associar contato podia dar deadlock | P3 | Corrigido. Esse fluxo trava `FOR UPDATE` |
| R4-711-04: a listagem geral filtra `DELETED` depois do `take: 200` (página menor) | P3 | Limite declarado: sem vazamento. Filtrar no SQL fica para a PR de paginação, se ela vier |
| R4-711-05: contadores agregados de consultas do painel incluem ficha `DELETED` | P3 | Limite declarado: só números, sem identificador, como já acontece com ficha arquivada ou inativa. O texto do escopo foi corrigido |
| R4-711-06: `compartilhar` responde 400 (sem acesso ao portal) antes da prova de carteira | P3, anterior à PR | PR independente depois (decisão de 2026-12-12) |

## Revisão independente v3 (Codex, `d91a5454`): reprovada

R4-711-01/02 reconferidos; R4-711-03 parcial (a ordem entre fichas virou o R4-711-08); R4-711-06 corrigido na
composição com a #712.

| Achado | Severidade | Tratamento (v4) |
| --- | --- | --- |
| R4-711-07: a fixture PostgreSQL da 1080 criava `pacientes.status_ciclo_vida` nulo; o filtro `<> 'DELETED'` também exclui `NULL`, e a suíte obrigatória de RLS falhava no CI | P2 | Corrigido. A coluna da fixture segue o schema real (`not null default 'ACTIVE'`, migration 1043). O filtro do serviço fica. PostgreSQL 16 local: 11 falhas antes, 19/19 depois |
| R4-711-08: duas associações ao mesmo contato podiam travar as fichas em ordem inversa (destino `FOR UPDATE` antes das outras `FOR SHARE`) e uma delas abortava por deadlock | P3 | Corrigido. O escopo é lido sem trava; destino e demais fichas são travados na ordem crescente de id (destino `FOR UPDATE`, as outras `FOR SHARE`), com o estado reconferido sob a trava. As mensagens são relidas sob as travas; mensagem ligada a uma ficha não travada fica com o dono atual |

Contrato para a futura transição para `DELETION_PENDING` (hoje nenhum código leva a ficha a esse estado): ela deve
travar a ficha `FOR UPDATE`, como `solicitarEliminacaoDadosLgpd` já faz, para serializar com os locks deste lote.

## Estado

Implementado na branch `claude/cv-02b-lote3`, sem migration. Na v4, R4-711-07 e R4-711-08 corrigidos; aguardando a
reconferência do Codex. Fato observado em `origin/main` (`63323df3`) antes da
mudança: os quatro serviços filtravam só `arquivadoEm` (ou nada), sem o ciclo de vida da ficha. Próximo passo:
revisão independente (Codex) e CI.
