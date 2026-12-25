# CV-02b — demais módulos respeitam o ciclo de vida da ficha (R4)

Origem: item CV-02 da auditoria R4 do ciclo de vida da ficha (2026-12-08). A CV-02a (#684) cobriu o escopo comum
(`garantirEscopoPaciente`). A CV-02b cobre os módulos que tinham a própria checagem de ficha.

Decisão do proprietário de 2026-12-10, a mesma da CV-02a:

- Em `DELETION_PENDING`, toda escrita é bloqueada com 409. Leitura e listagem continuam.
- `DELETED` bloqueia tudo, com o mesmo 404 de ficha inexistente.

## Fatiamento

A lista da CV-02b é grande. Para manter PRs pequenas e revisáveis, ela sai em lotes, todos com a mesma regra:

| Lote | Escopo | Estado |
| --- | --- | --- |
| 1 (#688) | Prontuário clínico do módulo pacientes: documentos clínicos, exames, condutas, fotos e consentimento fotográfico | Mergeado |
| 2 (#691) | Agenda sobre consultas já existentes (reagendar, cancelar, atualizar, financeiro, follow-ups). Detalhes em [`food06-cv-02b-lote2-agenda.md`](food06-cv-02b-lote2-agenda.md) | Mergeado |
| 3 | Comunicações manuais, notificações internas, compartilhamento de receitas, dashboard clínico. Detalhes em [`food06-cv-02b-lote3-equipe.md`](food06-cv-02b-lote3-equipe.md) | Mergeado |
| 4 | Portal do paciente, receitas no portal, conversa, gestação, formulário público e anexos. Detalhes em [`food06-cv-02b-lote4-portal.md`](food06-cv-02b-lote4-portal.md) | Em revisão |

Workers ficam na CV-04. Mobile segue NO-GO.

Pendências que a CV-04 herda do lote 2 e que bloqueiam a ativação da eliminação com agenda integrada ao Google
(decisão do proprietário de 2026-12-11, "Coordenação na cv 4"):

- coordenação durável entre a adoção do evento Google (reprocessamento e sincronização) e a remoção
  compensatória;
- remoção dos eventos Google da ficha na eliminação, vinculados ou não.

## Fato observado (lote 1)

Os cinco serviços tinham um helper próprio de escopo: `garantirPacienteNoEscopo` ou `garantirPacienteAcessivel`. Esse
helper filtrava `arquivadoEm` e a carteira, mas não o ciclo de vida. Na prática:

- uma ficha `DELETED` continuava legível e gravável por id nesses cinco serviços;
- `DELETION_PENDING` não bloqueava nenhuma escrita.

## Regra aplicada (lote 1)

Os helpers próprios passam a delegar a `garantirEscopoPaciente` (CV-02a). O helper comum já filtra `arquivadoEm` e
a carteira com a mesma mensagem 404. A semântica existente fica igual e o ciclo de vida é somado a ela:

- `statusCicloVida: Not('DELETED')` na consulta, para qualquer finalidade.
- Com finalidade `escrita`, a ficha é travada (`FOR SHARE`, ou `FOR UPDATE` quando o serviço já travava). Depois da
  prova de carteira, `DELETION_PENDING` recebe 409.

| Serviço | Leitura | Escrita (409 em `DELETION_PENDING`) |
| --- | --- | --- |
| Documentos clínicos | `listar`, `obter`, `preverEncaminhamento` | `emitir`, emissão de encaminhamento, `cancelar`, `enviarPorEmail` |
| Exames | `listar` | `criar` |
| Condutas | `listar` | `criar`, `atualizarRascunho`, `publicar`, `criarNovaVersao`, `arquivar` (toda escrita já travava a ficha) |
| Fotos | `listar` | `solicitarUpload`, `excluir` |
| Consentimento fotográfico | `listar`, **`revogar`** | `registrar` |

### Decisões do proprietário (2026-12-11, ratificadas)

- **Revogar consentimento fotográfico continua em `DELETION_PENDING`.** Revogar não apaga dados, só impede novas
  fotos. Reduz o tratamento, como revogar um vínculo de representação (CV-B, decisão de 2026-12-09) e como desativar
  a conta de acesso (CV-02a). É também direito do titular (LGPD, art. 8º, §5º). Em `DELETED` dá 404, como o resto.
- **Excluir série fotográfica é bloqueado em `DELETION_PENDING`**, pela regra "toda escrita". Há três motivos:
  - a ficha pendente pode terminar em `RETENTION_HELD`, e apagar as fotos antes quebraria uma retenção obrigatória;
  - uma exclusão concorrente apagaria objetos do storage fora da transação da eliminação;
  - ~~a própria eliminação já trata as fotos~~ (corrigido na revisão R4: a eliminação ainda não limpa fotos nem
    storage; isso fica para a PR "eliminação desativa a conta" / CV-04). A decisão não muda.

### Detalhes

- **Encaminhamento.** A consulta travada ganhou `status_ciclo_vida <> 'DELETED'`. O retry com a mesma chave e o mesmo
  pedido continua devolvendo o documento já emitido também em `DELETION_PENDING`, porque é leitura do que já existe
  (mesmo critério do replay da agenda, R4-684-05). Uma emissão nova recebe 409 antes de ler configurações ou gravar.
- **Envio por e-mail.** A primeira transação é escrita: em `DELETION_PENDING` dá 409 e nada é enviado. A mensagem e
  a outbox são gravadas por `dispararMensagemDocumentoClinico`, método interno (não exposto por HTTP, sem campo novo no
  DTO) que relê a ficha sem `DELETED`, com `FOR SHARE`, e exige que ela aceite escrita na mesma transação do insert
  (R4-688-03). Se a ficha entrar em eliminação depois do insert, o processador cancela a mensagem (R4-684-12, na #684)
  e a transação final relê a ficha com `FOR SHARE` e não marca o documento como enviado.
- **Anexo clínico no mobile (R4-688-01, 06, 08–17).** Toda consulta da ficha de anexo clínico repete a prova de
  papel, carteira e arquivamento e exclui `DELETED` (404 uniforme).
  - **Reserva:** a ficha é travada `FOR SHARE` e precisa aceitar escrita.
  - **Antes de assinar a URL:** a ficha é relida sob `FOR SHARE`. Em `DELETED` ou fora do escopo, a resposta é 404 e
    a mídia fica intocada. Em `DELETION_PENDING`, a reserva é descartada na mesma transação e a resposta é 409.
  - **Confirmação:** a ficha é conferida antes de promover o objeto, numa releitura curta antes de regravar a imagem
    sanitizada e sob `FOR SHARE` na gravação de `confirmado`.
  - **Recusa por ciclo de vida:** só a cópia da tentativa é apagada. A reserva e o objeto pendente expiram pela limpeza
    de 24 h.
  - **Chave por tentativa:** cada tentativa promove para uma chave própria
    (`confirmados/{tenant}/{paciente}/{tipo}/{arquivoId}/{tentativa}`), e nenhuma compensação apaga a cópia publicada
    por outra chamada. Isso está registrado no `RUNBOOK_PRODUCAO.md`.
  - **Eleição da vencedora (R4-688-12):** a gravação final trava a ficha (`FOR SHARE`) e relê a mídia `FOR UPDATE`.
    Uma confirmação concorrente já commitada aparece como `confirmado`, e esta tentativa vira replay: não grava e
    apaga só a própria cópia. Vale para todo tipo de anexo, não só para fotos.
  - **Falha comum de validação (R4-688-15):** apaga primeiro só a cópia da tentativa. O descarte da reserva relê a
    ficha sob `FOR SHARE` (em `DELETED`, preserva a reserva para a expiração; em `DELETION_PENDING`, o descarte é
    protetivo e segue) e transiciona a mídia ainda pendente sob `FOR UPDATE`. O objeto pendente compartilhado só sai
    quando esta tentativa fez a transição.
  - **Exclusão pela rota genérica (R4-688-13):** o vínculo clínico efetivo (declarado ou persistido como foto de
    série) decide. Anexo clínico exige, sob `FOR SHARE`, ficha que aceita escrita (`DELETED` 404, `DELETION_PENDING`
    409) e, se for foto, a mesma restrição de acesso da leitura, antes do storage. A visibilidade da ficha vem
    primeiro (R4-688-17): `DELETED` dá o 404 uniforme mesmo para mídia já excluída e antes do 404 de série ou
    retenção. A decisão fica presa ao estado e à chave lidos sob `FOR UPDATE` (R4-688-16), e os locks terminam antes
    do storage. Depois da remoção do objeto, a ficha é relida sob trava (`DELETED`: 404 sem gravar;
    `DELETION_PENDING`: registra a exclusão já decidida) e a mídia `FOR UPDATE`; só a mesma chave é reconciliada. Se
    uma confirmação publicou outra chave no meio, a resposta é 409 sem gravar e o objeto publicado exige nova decisão.
    A ordem de locks é sempre ficha → mídia.
  - **Leituras:** o replay de anexo já confirmado, o download e a listagem são leitura. Na listagem, qualquer vínculo
    clínico, declarado ou persistido (R4-688-14), passa pela guarda; a restrição de papel continua só para fotos.
    `DELETED` some; `DELETION_PENDING` continua.
  - **Fora deste lote:** upload, listagem e exclusão de anexos sem vínculo clínico ficam para o lote do portal
    (aceito pelo Codex na segunda re-revisão); a divisão segue o vínculo efetivo do arquivo.
- **Excluir foto (R4-688-02, 07).** A primeira transação trava a ficha `FOR UPDATE`.
  - **Exclusão nova:** em `DELETION_PENDING` dá 409 antes de qualquer outra conferência. Fora disso, a decisão
    (`excluidaEm`) é gravada antes de qualquer efeito no storage.
  - **Continuação:** a de uma exclusão já decidida é protetiva e segue em `DELETION_PENDING`.
  - **Antes de cada remoção no storage:** uma releitura curta, sem lock durante o storage, confirma que a ficha continua
    visível e que a decisão continua registrada. Se observar `DELETED`, a exclusão para sem tocar os objetos restantes,
    mantém a lápide e responde 404.
  - **Transação final:** trava `FOR UPDATE` e remove as linhas. Se a ficha virou `DELETED` depois da última remoção,
    as linhas ficam como lápide e a resposta é sucesso, porque os objetos foram de fato removidos.
  - **Limite conhecido:** o fluxo de eliminação ainda não limpa fotos nem storage. Isso entra na PR "eliminação
    desativa a conta" / CV-04.
- **Falha do upload (R4-688-01).** A compensação de `solicitarUpload` só marca `excluidaEm` na série que a própria
  chamada criou. Ela trava a ficha `FOR UPDATE` (ordem ficha → série), vale em `DELETION_PENDING` por ser protetiva,
  não toca ficha `DELETED` e sempre devolve o erro original.
- **Revogar consentimento (R4-688-04).** Trava a ficha `FOR UPDATE` antes do consentimento (mesma ordem da
  eliminação), então não grava depois de `DELETED`.

## Revisão R4 do Codex (2026-12-11, `86292d96`: REPROVADA) e correções

| ID | Achado | Correção | Prova |
| --- | --- | --- | --- |
| R4-688-01 (P1) | Upload de foto reservava mídia e emitia URL depois da transição; compensação sem guarda | Reserva, recheck antes da URL e confirmação exigem ficha que aceita escrita; compensação sob `FOR UPDATE`, pula `DELETED` | `servico-mobile.spec.ts` (6 casos novos); `ciclo-vida-prontuario-clinico.spec.ts` (2 de compensação) |
| R4-688-02 (P1) | Excluir foto apagava storage depois da transição; tx2 sob leitura; `DELETED` deixava referências | Decisão gravada sob `FOR UPDATE` antes do storage; continuação protetiva; tx2 sob `FOR UPDATE`; lápide em `DELETED` | 3 casos novos + tabela de escritas |
| R4-688-03 (P2) | Mensagem e outbox do e-mail gravadas sem checar o ciclo de vida | `dispararMensagemDocumentoClinico` com `FOR SHARE` e 409 na transação do insert | `servico-comunicacoes.spec.ts` (4 casos) |
| R4-688-04 (P2) | `revogar` sem lock podia gravar depois de `DELETED` | `FOR UPDATE` na ficha (ordem ficha → consentimento) | caso de lock |
| R4-688-05 (P3) | Negativo PG de revogar em `DELETED` aceitava o 404 de consentimento já revogado | Segundo consentimento ativo; espera "Paciente nao encontrado." e `revogado_em` nulo | caso PG "CV-02b" |

## Re-revisão R4 do Codex (2026-12-11, `f2f1008a`: REPROVADA) e correções

03, 04 e 05 foram resolvidos; 01 e 02 ficaram parciais e se desdobram em 06–11. Os pontos do briefing foram aceitos:
- a janela da URL é aceitável com condições;
- a lápide é aceitável neste lote;
- a continuação é aceitável;
- não há ciclo de locks.

| ID | Achado | Correção | Prova |
| --- | --- | --- | --- |
| R4-688-06 (P1) | Confirmação promovia e regravava o objeto antes de revalidar a ficha | Guarda de escrita na primeira transação (antes de promover) e releitura curta antes de regravar | `servico-mobile.spec.ts`: ficha já pendente ou `DELETED` (sem promoção nem substituição); transição depois da promoção (sem substituição; só a cópia da tentativa sai) |
| R4-688-07 (P1) | Exclusão de foto chamava o storage sem releitura após decidir | Releitura curta antes de cada remoção; `DELETED` para sem tocar objetos e mantém a lápide (404) | `ciclo-vida-prontuario-clinico.spec.ts`: transição após a decisão, continuação pendente → `DELETED`, parada entre dois objetos |
| R4-688-08 (P2) | Recheck da URL tratava `DELETED` como 409 e descartava a reserva sem trava | Releitura sob `FOR SHARE` na transação do descarte; `DELETED` → 404 sem gravar | 2 casos (404 sem `update`; ordem lock → descarte) |
| R4-688-09 (P1) | Replay da confirmação e download expunham anexo de ficha `DELETED` | Guarda de leitura clínica no replay inicial, no replay da transação final, no download e na listagem de fotos | 5 casos (`DELETED` 404 e `DELETION_PENDING` legível) |
| R4-688-10 (P2) | Prova de carteira antes da consulta travada | A consulta travada repete papel, carteira e `arquivadoEm` | Reatribuição e arquivamento antes do lock → 404 sem reservar |
| R4-688-11 (P1) | Compensação podia apagar a cópia confirmada por outra chamada | Chave de promoção por tentativa; a perdedora apaga só a própria cópia | Vencedora concorrente preservada; recusa tardia apaga só a cópia da tentativa |
| Ponto 3 | Exclusão nova pendente deve dar 409 antes da conferência de integridade | `exigirFichaAceitaEscrita` antes de ler os anexos | 1 caso |

## Segunda re-revisão R4 do Codex (2026-12-11, `467e4516`: REPROVADA) e correções

07, 08 e 10 foram resolvidos; 01, 02, 06, 09 e 11 ficaram parciais e se desdobram em 12–15. Os quatro pontos do
briefing foram aceitos:
- nenhum consumidor no repositório depende da profundidade antiga de `confirmados/`;
- a reserva que sobra após recusa tardia em `DELETION_PENDING` é aceitável;
- a janela por objeto é aceitável pela opção C;
- a mídia sem vínculo clínico fica para o lote do portal.

| ID | Achado | Correção | Prova |
| --- | --- | --- | --- |
| R4-688-12 (P1) | Duas confirmações que leram `pendente` antes do primeiro commit podiam publicar chaves diferentes | Releitura da mídia `FOR UPDATE` depois do lock da ficha; quem encontra `confirmado` vira replay e apaga só a própria cópia | Documento clínico com leitura sem trava defasada: a segunda não grava nem apaga a chave vencedora |
| R4-688-13 (P1) | A rota genérica `DELETE midias/uploads/:id` excluía anexo clínico sem guarda | Classificação pelo vínculo efetivo; guarda de escrita e restrição de foto antes do storage; releitura sob trava depois | 7 casos: documento em `DELETION_PENDING`/`DELETED`, foto com vínculo só persistido, série excluída, ordem lock → storage, `DELETED` e `DELETION_PENDING` depois do storage |
| R4-688-14 (P2) | A listagem só tratava foto como clínica | Guarda de visibilidade para qualquer vínculo clínico, uma leitura por ficha | 4 casos (`DELETED` some para equipe e paciente; `DELETION_PENDING` e ativa aparecem) |
| R4-688-15 (P2) | Falha comum apagava o pendente compartilhado e gravava `excluido` sem reler a ficha | Cópia própria primeiro; descarte sob trava da ficha e da mídia; pendente só sai após a transição | 3 casos: `DELETED` preserva a reserva; vencedora concorrente intacta; `DELETION_PENDING` descarta com locks e ordem cópia → pendente |

## Terceira re-revisão R4 do Codex (2026-12-11, `e93a12f4`: REPROVADA) e correções

01, 06, 11, 12, 14 e 15 foram resolvidos; 02, 09 e 13 ficaram parciais e se desdobram em 16 e 17. As quatro perguntas
do briefing foram aceitas:
- fechar a exclusão genérica de foto de série excluída ou com retenção vencida, desde que `DELETED` venha primeiro;
- reconciliar como exclusão protetiva quando a linha ainda representa o mesmo objeto;
- 409 para a tentativa que começou como confirmação pendente;
- sem gate PostgreSQL só para duas confirmações (a disputa exclusão × confirmação é a relevante).

| ID | Achado | Correção | Prova |
| --- | --- | --- | --- |
| R4-688-16 (P1) | A exclusão capturava a chave sem lock e salvava `excluido` mesmo se uma confirmação tivesse publicado outra chave | Decisão presa à chave lida sob `FOR UPDATE` (ficha → mídia, locks liberados antes do storage); finalização só reconcilia a mesma chave; chave divergente → 409 sem gravar | Confirmação troca a chave durante o storage (409, vencedora intacta); lock antes do storage; reserva já descartada com a mesma chave (sucesso sem regravar) |
| R4-688-17 (P2) | Exclusão idempotente e guardas de foto vinham antes da visibilidade da ficha `DELETED` | Visibilidade da ficha primeiro na exclusão, no download e no replay da confirmação | Mídia já excluída em `DELETED` (404) e em `DELETION_PENDING` (sucesso); foto de série excluída em `DELETED` (excluir, baixar e confirmar: 404 uniforme) |

Limite: a disputa exclusão × confirmação tem prova unitária com barreira no storage; um caso PostgreSQL dela fica
no lote 4 (`portal-ciclo-vida.postgres.integracao.spec.ts`), com storage falso.

## Testes

- **Unidade, `ciclo-vida-prontuario-clinico.spec.ts` (novo, 45 casos):**
  - as 13 escritas recebem, em `DELETION_PENDING`, 409 com a mensagem fixa, sem gravação e sem efeito externo (e-mail,
    upload ou storage);
  - as 13 escritas e as 5 leituras recebem, em `DELETED`, o 404 "Paciente nao encontrado.";
  - as 5 leituras continuam em `DELETION_PENDING`;
  - a prévia de encaminhamento dá 404 em `DELETED`;
  - a escrita usa lock compartilhado;
  - os três estados aceitos gravam;
  - revogar consentimento continua em `DELETION_PENDING`;
  - eliminação durante o envio por e-mail: o documento não é carimbado como enviado (controle: ficha ativa carimba);
  - eliminação durante a exclusão de foto: os metadados são limpos (controle).
  - Correções R4-688 (+6 casos): decisão de excluir gravada antes do storage e sob `FOR UPDATE`, continuação em
    `DELETION_PENDING`, lápide em `DELETED`, compensação do upload (pendente e `DELETED`), lock de `revogar`.
- **Unidade, `servico-mobile.spec.ts` (+6):** reserva de anexo clínico em `DELETION_PENDING` (409, sem gravar nem URL)
  e em `DELETED` (404); lock `FOR SHARE`; transição depois da reserva (reserva descartada, sem URL); confirmação em
  `DELETION_PENDING` (sem `confirmado`, cópia promovida removida); upload sem vínculo inalterado.
- **Unidade, `servico-comunicacoes.spec.ts` (+4):** envio de documento em `DELETION_PENDING` (409, sem mensagem nem
  outbox), `DELETED` (404), ficha ativa (`FOR SHARE`, grava) e disparo manual genérico inalterado (o lote 3
  substituiu este último caso).
- **Unidade, `servico-documentos-clinicos-encaminhamento.spec.ts`:** em `DELETION_PENDING`, o retry devolve o documento
  original e uma chave nova recebe 409 sem gravar.
- **Unidade, `servico-mobile.spec.ts`, segunda re-revisão (+15):** R4-688-12 a 15 conforme a tabela acima; 13
  falhavam antes da implementação (os 2 casos positivos da listagem já passavam).
- **Unidade, `servico-mobile.spec.ts`, terceira re-revisão (+8):** R4-688-16 e 17 conforme a tabela acima; 7
  falhavam antes da implementação (o caso idempotente em `DELETION_PENDING` é controle).
- **RED conferido:** 34 casos falhavam no código anterior; nas correções R4-688, 5 (mobile), 5 (fotos), 1 (revogar) e
  o método novo de comunicações (inexistente) falhavam antes da implementação. Os três casos de corrida e replay falhavam sem a guarda
  correspondente.
- **Fixtures** sem `statusCicloVida` passam a usar `'ACTIVE'`, como o banco (`NOT NULL DEFAULT 'ACTIVE'`).
- **PostgreSQL** (`rls-isolamento-tenant.integracao.spec.ts`, caso "CV-02b"):
  - `exames.criar` espera o `FOR UPDATE` de uma transação concorrente (prova por PID, igual à CV-02a) e recebe 409
    quando ela confirma `DELETION_PENDING`;
  - outro profissional do mesmo tenant recebe 404;
  - as cinco leituras continuam;
  - emitir documento, criar exame, criar conduta, registrar consentimento e pedir upload de foto dão 409, e o retrato
    do banco fica igual;
  - revogar o consentimento existente continua permitido;
  - em `DELETED`, leituras, revogação e escrita dão 404; a revogação usa um segundo consentimento ainda ativo e o banco
    confirma `revogado_em` nulo (R4-688-05).
  - Esse caso roda só no CI (sem Docker local).

## Rollback

A chave de confirmação por tentativa só vale para novas confirmações; um revert volta à chave determinística sem
afetar as linhas já gravadas, porque cada linha guarda a própria chave.

Não há migration nem dado alterado. Para reverter, basta o revert da PR. Nenhum fluxo atual grava `DELETION_PENDING`;
o bloqueio é preventivo, como na CV-B e na CV-02a.
