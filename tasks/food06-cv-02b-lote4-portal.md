# CV-02b lote 4: portal do paciente, formulário público e anexos respeitam o ciclo de vida da ficha (R4)

Continuação da CV-02b ([`food06-cv-02b-ciclo-vida-modulos.md`](food06-cv-02b-ciclo-vida-modulos.md)). A regra é a
mesma dos lotes 1 a 3 (decisão do proprietário de 2026-12-10):

- Em `DELETION_PENDING`, toda escrita dá 409; leitura e listagem continuam.
- `DELETED` nega tudo, com a mesma resposta de registro inexistente. No portal, essa resposta é o 403 "Usuario nao
  possui paciente vinculado."; nas rotas por id, o 404 de cada recurso.

Risco: R4 (PHI/PII, tenancy, storage clínico). Sem migration. Workers ficam na CV-04. Mobile segue NO-GO: o serviço
`mobile` entra aqui porque também atende o portal web e os anexos do formulário público.

## Fato observado antes da mudança

- As escritas do portal liam a ficha sem olhar o estado: uma ficha `DELETED` com a conta ainda ativa seguia recebendo
  check-in, perfil, aceite, tarefa concluída e aviso de receita.
- O formulário público (link com token) não conferia a ficha em nenhuma rota.
- Perfil, aceite e formulário liam a ficha sem trava e depois a gravavam. Se a eliminação confirmasse no meio, o
  `save` podia regravar o estado e o contato antigos numa ficha já eliminada.
- Só anexo com vínculo clínico declarado respeitava o ciclo de vida; os demais seguiam o fluxo antigo.

## Regra aplicada

Toda rota trava a ficha antes da linha dependente (ordem ficha → recurso, a da eliminação). `FOR SHARE` quando a
ficha não é alterada; `FOR UPDATE` quando a própria ficha é gravada.

| Área | Continua em `DELETION_PENDING` | 409 em `DELETION_PENDING` |
| --- | --- | --- |
| Portal | exportação própria, **solicitação LGPD** (direito do titular), formulário respondido, repetição de check-in já gravado, material já lido | check-in, perfil, aceite LGPD, concluir tarefa, marcar material como lido |
| Receitas no portal | listar, abrir (sem registrar a primeira leitura), **desligar avisos**, **revogar aparelho** | ligar qualquer aviso (nada é gravado, nem o que foi desligado no mesmo pedido), registrar aparelho |
| Conversa | leitura do paciente e da equipe | mensagem do paciente, resposta e **encerramento** pela equipe |
| Gestação | listar, abrir, **revogar** consentimento | aceitar |
| Formulário público | abrir, repetir envio já concluído | rascunho e envio |
| Anexos (todos, com ou sem vínculo clínico) | listar, baixar, repetir confirmação | reservar, confirmar, excluir |
| Diário, acompanhante, sincronização | listar, repetir item já enviado | registrar (na sincronização, erro só no item) |

As ações em negrito que continuam reduzem o tratamento ou são direito do titular, como nas decisões de 2026-12-11 e
2026-12-17. Estado ausente ou desconhecido falha fechado (409).

As listagens do app deixam de trazer ficha `DELETED` para qualquer papel, inclusive SuperAdmin.

### Mudança de comportamento fora da eliminação

- Confirmar anexo do formulário público de ficha **arquivada** passa a dar 404. Reservar já dava; a confirmação não
  conferia.

### Texto para o paciente

O portal e o formulário público traduzem as duas mensagens de bloqueio para: "Seu cadastro está em processo de
exclusão e não aceita novos registros. Se precisar, fale com quem faz seu acompanhamento." Antes, o portal sugeriria
atualizar a página e tentar de novo, o que não resolve.

## Sem mudança, com motivo

- **Fila de conversas da equipe:** a eliminação apaga as conversas na mesma transação e toda escrita de conversa trava
  a ficha, então não sobra conversa de ficha `DELETED` para listar.
- **API pública e agendamento público:** delegam a serviços já cobertos na CV-02a e no lote 2.

## Decisão do proprietário (2026-12-22)

- **Encerrar conversa em `DELETION_PENDING`:** continua bloqueado (409), pela regra geral.

## Achado fora do escopo

- **Conversa após troca de responsável:** `profissionalResponsavelId` da conversa só muda quando o paciente escreve de
  novo. Até lá, o profissional anterior continua com acesso a ela e o novo não a vê. É anterior a este lote e não
  depende do ciclo de vida; precisa de PR própria.

## Testes

- **Unidade:** portal (`servico-portal-paciente.spec.ts`), conversa, receitas (`...-food07.spec.ts`), questionários,
  mobile e gestação (arquivo novo): escrita bloqueada sem gravação e sem efeito no storage, leitura liberada, negação
  uniforme em `DELETED`, trava usada, estados aceitos gravando. O caso antigo "upload sem vínculo clínico segue o
  fluxo atual" foi invertido, como previsto no lote 1.
- **PostgreSQL (`portal-ciclo-vida.postgres.integracao.spec.ts`, 9 casos, storage falso em memória):** ficha eliminada
  durante a inspeção do anexo; gravação final esperando a eliminação; eliminação esperando a gravação; exclusão contra
  confirmação do mesmo anexo (pendência do lote 1); cancelar consulta contra eliminação (pendência do lote 2);
  resposta da equipe, formulário e aceite LGPD contra eliminação, sem registro órfão e sem a ficha voltar a `ACTIVE`;
  filtros SQL das listagens e da gestação. Roda no CI por `test:rls:testcontainers`. Usa a conexão do dono: não prova
  RLS, que tem suítes próprias.
- **Mutações:** nove defeitos plantados. Oito foram detectados na suíte indicada. O nono (tirar a trava da ficha na
  resposta da equipe) passou no PostgreSQL, porque a eliminação também trava a conversa ao apagá-la; o teste de
  unidade da ordem de trava o detecta.
- **Web:** tradução no BFF e no formulário público, com navegador real (`formulario-publico.spec.mjs`).

## Experiência (etapas A, B e C)

Modalidade: simulações sequenciais pelo agente principal, não independentes, sobre cenários sintéticos.

- **Nutricionista:** o 409 da conversa diz por que a resposta não saiu. Encerrar a conversa também
  dá 409, por decisão do proprietário de 2026-12-22.
- **Paciente:** o texto do formulário público vinha com o termo interno "ficha em processo de eliminação" (P2,
  corrigido). Sair dos avisos, revogar consentimento e pedir seus dados continuam possíveis. Risco aceito: o botão
  segue visível e a recusa só aparece ao usar; hoje nenhum fluxo põe a ficha em `DELETION_PENDING`.

## Revisão independente de 2026-12-23 (Codex, `76606d08`: reprovado, 3 P2 e 3 P3)

| Achado | Correção |
| --- | --- |
| R4-742-01 | Expirar reserva é um `UPDATE` condicional por id, tenant, `pendente` e chave lida. Só a transição efetiva apaga o objeto pendente. |
| R4-742-02 | A chave da tentativa é gravada em `outbox_eventos` antes da cópia, e publicar encerra essa linha na mesma transação. Cópia recusada sai com exclusão comprovada; se falhar, `ProcessadorCopiasAnexo` repete. Falha de banco no commit não apaga mais a cópia, que pode ter sido publicada. Sem migration. |
| R4-742-03 | Diário, anexos e acompanhantes provam ficha não eliminada e carteira dentro da própria consulta, antes do limite. Paciente sem ficha acessível segue com 403. |
| R4-742-04 | Em `DELETION_PENDING`, repetir "desligar" sem nada a reduzir não grava nem audita. Desligar com aparelho ativo ainda revoga. |
| R4-742-05 | Baixar, confirmar (app e formulário) e excluir respondem "Anexo nao encontrado." também para ficha eliminada; os testes comparam a resposta inteira. |
| R4-742-06 | Decisão de 2026-12-22 registrada neste plano e na seção de experiência. |

Limite: a conferência só percorre tenants ativos, como os demais processadores.

## Revisão independente de 2026-12-24 (Codex, `8644b4a7`: reprovado, 4 P2)

R4-742-01 a 06 encerrados pelo revisor. Achados novos:

| Achado | Correção |
| --- | --- |
| R4-742-07 | A requisição apaga a cópia recusada, mas não encerra mais o registro. A conferência se repete a cada hora até 24 h, para alcançar uma escrita que o storage conclua com atraso. A espera fica fora do alerta de outbox parado. |
| R4-742-08 | Lista, lista paginada e reprocesso de Operações devolvem só id, tipo, status, tentativas, erro, datas e id da mensagem. Bucket, chave e demais campos do payload ficam no servidor. |
| R4-742-09 | Reprocessar uma conferência leva a linha a `processando` com `reivindicadoEm` nulo ("conferir já"), nunca a `pendente`, que voltaria a permitir a publicação. |
| R4-742-10 | `excluirTodasAsVersoes` lista e apaga cada versão e cada marcador da chave exclusiva e só conclui com a listagem vazia. Vale apenas para cópia nunca publicada. |

Limites: escrita concluída pelo storage mais de 24 h depois da tentativa não é vista. A credencial de produção não foi
testada para listar e apagar versões; sem a permissão, o caso aparece como falha em Operações, sem perda da chave.

Experiência (simulações sequenciais pelo agente principal, não independentes): em Operações, a falha deixa de mostrar o
JSON técnico e mantém tipo, erro, tentativas, data e, quando existe, o id da mensagem. Paciente: N/A, nada muda para ele.

## Rollback

Reverter o commit restaura o comportamento anterior. Não há schema nem dado convertido. Linhas
`midia.copia.conferir` em aberto ficam sem consumidor: antes de reverter, espere a conferência zerá-las.
