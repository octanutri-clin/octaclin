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
| **1 (esta PR)** | Prontuário clínico do módulo pacientes: documentos clínicos, exames, condutas, fotos e consentimento fotográfico | Em revisão |
| 2 | Agenda sobre consultas já existentes (reagendar, cancelar, atualizar, financeiro, follow-ups) | Próximo |
| 3 | Comunicações manuais, notificações internas, compartilhamento de receitas, dashboard clínico | Depois |
| 4 | Portal legado (perfil, check-in, exportação própria) | Depois |

Workers ficam na CV-04. Mobile segue NO-GO.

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
  - a própria eliminação já trata as fotos.

### Detalhes

- **Encaminhamento.** A consulta travada ganhou `status_ciclo_vida <> 'DELETED'`. O retry com a mesma chave e o mesmo
  pedido continua devolvendo o documento já emitido também em `DELETION_PENDING`, porque é leitura do que já existe
  (mesmo critério do replay da agenda, R4-684-05). Uma emissão nova recebe 409 antes de ler configurações ou gravar.
- **Envio por e-mail.** A primeira transação é escrita: em `DELETION_PENDING` dá 409 e nada é enviado. Se a ficha
  entrar em eliminação depois dela, a mensagem já criada é cancelada pelo processador de notificações (R4-684-12, na
  #684). A transação final relê a ficha com `FOR SHARE` e não marca o documento como enviado.
- **Excluir foto.** A exclusão tem duas transações com a remoção do storage no meio. A primeira é escrita e bloqueia
  `DELETION_PENDING`. A segunda só conclui a limpeza dos metadados de objetos que já foram apagados, então exige
  apenas a ficha visível (leitura). Assim, uma eliminação iniciada no meio não deixa linhas apontando para objetos
  inexistentes. Em `DELETED`, a segunda transação dá 404 e as linhas ficam para a eliminação; esse resíduo já existia.
- **Falha do upload.** A compensação de `solicitarUpload`, quando o upload falha, só marca `excluidaEm` na série que a
  própria chamada criou. Ela fica como está.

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
- **Unidade, `servico-documentos-clinicos-encaminhamento.spec.ts`:** em `DELETION_PENDING`, o retry devolve o documento
  original e uma chave nova recebe 409 sem gravar.
- **RED conferido:** 34 casos falhavam no código anterior. Os três casos de corrida e replay falhavam sem a guarda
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
  - em `DELETED`, leituras, revogação e escrita dão 404.
  - Esse caso roda só no CI (sem Docker local).

## Rollback

Não há migration nem dado alterado. Para reverter, basta o revert da PR. Nenhum fluxo atual grava `DELETION_PENDING`;
o bloqueio é preventivo, como na CV-B e na CV-02a.
