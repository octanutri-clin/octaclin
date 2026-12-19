# R4-691-43: PATCH do Google atrasado não desfaz remarcação mais nova (R4)

PR independente da #691, por decisão do proprietário de 2026-12-12 ("o que já estava, fazer em uma PR
independente depois"). O achado veio da varredura completa do Codex sobre a #691 (`febb3bd4`, P2) e já existia
antes dela. R4: agenda clínica, efeito externo (Google Calendar) e migration aditiva (`1720000001090`, decisão do
proprietário de 2026-12-15: "Migration (Recomendado)").

Histórico desta PR:
- `4813313b`: reprovada pelo Codex (R4-709-01..05).
- `9f900b18`: eco identificado pela versão (`etag`) escrita pelo OctaClin e marca de escrita em voo no payload.
  Reprovada (R4-709-06..09): o estado de coordenação no payload era apagado por escritores com retrato velho, a
  ordem dos resultados de mesma projeção não era garantida e a importação ainda adivinhava a autoria.
- `04b22fce` (v3): **decisão do proprietário de 2026-12-15 ("OctaClin manda")**. O OctaClin é a única fonte do
  horário do evento de uma consulta; a importação deixa de aplicar alteração de horário nesses eventos. Reprovada
  (R4-709-10..14): o resumo e o vínculo ainda moravam no JSON que qualquer `save` com retrato velho regrava; criação
  sem vínculo e consulta encerrada ficavam fora do controle; a ordem pelo relógio admitia empate e recuo.
- `180d833d` (v4): colunas próprias para o estado Google da consulta (migration 1090) e contador crescente por
  consulta no lugar do relógio. Reprovada (R4-709-15..20): a recuperação do 409 publicava sucesso sem conferir o
  horário; a adoção pela importação deixava "evento ausente" com vínculo; o link não era preenchido; o ramo
  desatualizado podia sobrescrever uma falha mais nova; um novo deploy depois de rollback de código escondia falhas
  gravadas pela versão anterior; o `down` exige papel que enxergue todos os tenants.
- `92128e3b` (v5): recuperação 409 conferida, correção do "evento ausente" na adoção, link atualizado, precedência
  no ramo desatualizado e espelho numerado no JSON legado. Reprovada (R4-709-21..25): saves com retrato velho
  (lembrete, WhatsApp) restauravam o JSON com o mesmo número e o leitor passava a preferi-lo; o rollback podia perder o
  marcador; link mais antigo podia substituir o mais novo; evento cancelado recuperado no 409 virava sucesso; o código
  anterior devolveria o número na API.
- `49d8e533` (v6): **decisão do proprietário de 2026-12-16, "Coluna + reconciliação (Recomendado)"**. Com número
  gravado, só a coluna vale; o JSON recebe só a cópia, sem número, para o código anterior; a volta depois de um
  rollback passa por um SQL de reconciliação fora de banda. Link com precedência; cancelado no 409 é falha.
  Reprovada (R4-709-26..31): a reconciliação usava `atualizado_em` e promovia JSON antigo; escrita legada entre o SQL e
  o deploy ficava fora; o SQL concluía com parte dos tenants e o exemplo confirmava sozinho; o cancelado aparecia como
  reprocessável; o marcador da v5 voltava à API; a adoção de consulta legada ficava com número zero.
- v7, dentro da mesma decisão: captura do resumo legado na entrada do rollback e reconciliação só do
  que mudou desde a captura, com ponto de corte (escritores parados), falha fechada sem visibilidade global e
  confirmação manual; número novo na correção da adoção de consulta legada; evento cancelado com resultado próprio e
  não reprocessável; marcador da v5 removido do JSON e da resposta. Reprovada (R4-709-32..37): a reconciliação
  descartava sucesso sem motivo em consulta vinculada; tentar de novo um aviso (ou o reprocessamento direto da
  Central) ainda recriava o evento excluído; a remarcação local trocava "excluído" por "ausente"; o marcador da v5
  restaurado por save velho chegava à API anterior; JSON legado escalar abortava a reconciliação; as pendências
  mantidas não eram identificadas.
- `090a1b66` (v8), dentro da mesma decisão: nenhuma escrita automática recria o evento excluído nem troca esse
  diagnóstico sem nova evidência do Google; a reconciliação promove sucesso sem motivo, confere o tipo antes de
  remover chaves, trata JSON `null` como o leitor anterior e lista as pendências (tenant, consulta, tipo); a captura
  remove o marcador da v5 dos JSONs. Reprovada (R4-709-38..41): um POST que esperava o OAuth ainda saía depois de
  outra tentativa confirmar a exclusão (e um sucesso atrasado vinculava sobre ela); uma remarcação local concorrente
  descartava a primeira confirmação da exclusão; o diagnóstico não distingue a conta Google; o roteiro das pendências
  mandava remarcar consulta encerrada.
- `244efaa2` (v9), dentro da mesma decisão: o POST decide sob o lock ficha → consulta depois do OAuth (sem vínculo,
  mesmo conteúdo e sem exclusão confirmada); com a exclusão confirmada e sem vínculo, só uma confirmação mais nova do
  provedor muda o resumo; a exclusão confirmada sobrevive a uma remarcação local concorrente; a lista do rollback traz
  a situação (aberta/encerrada) e o roteiro não manda reabrir nem remarcar consulta encerrada. R4-709-40 (conta Google
  trocada) fica para a PR do aviso de divergência (motivo em "Limites"). Reprovada (R4-709-42..48): o POST inicial da
  criação não usava a decisão (cancelamento concorrente ainda recebia evento); uma recuperação 409 anterior à exclusão
  com número maior a substituía; o 409 conferia só o horário; exclusão devolvida sem marcador virava falha
  reprocessável; a importação de evento restaurado mantinha "excluído"; a decisão não era a última espera antes do
  envio; uma remarcação durante o OAuth do POST deixava a consulta sem evento e sem pendência.
- Esta versão (v10), dentro da mesma decisão: a criação monta a escrita antes do POST e usa a mesma decisão sob lock;
  um POST já enviado quando a consulta é cancelada tem o evento vinculado cancelado no Google (Agenda: criação e
  reprocessamento; Central); com a exclusão confirmada e sem vínculo, nenhum resultado de escrita sem vínculo a
  substitui (a saída é a importação adotar um evento ativo, que vira falha reprocessável); o 409 confere intervalo,
  local, descrição e convidado; exclusão sem marcador é reconhecida pelo id determinístico; a releitura da ficha vem
  antes e a decisão é a última espera antes do POST e do PATCH; POST superado por remarcação local deixa pendência
  reprocessável. Reprovado (R4-709-49..52).
- v11, por decisão do proprietário de 2026-12-16 ("Só 49 aqui"): corrige R4-709-49 (POST enviado com a resposta
  perdida e a consulta cancelada no meio); R4-709-50/51/52 (P3) ficam como limites, adiados para a PR do aviso de
  divergência, junto com o R4-709-40. Reprovada (R4-709-53..56).
- v12, por decisão do proprietário de 2026-12-16 ("53, 54 e 56 aqui"): a pendência de envio incerto só
  termina com conferência válida (R4-709-53), 404 logo depois do envio não a encerra (R4-709-54) e a reconciliação de
  rollback a preserva (R4-709-56). R4-709-55 (P2, troca de conta) fica como limite, adiado com o R4-709-40.
  Reprovada (R4-709-57/58).
- v13, dentro da mesma decisão (continuação do R4-709-54): a janela usa o instante em que o 404 foi
  recebido (R4-709-57) e o 404 só conta com o acesso ao mesmo calendário confirmado na mesma tentativa (R4-709-58).
  Reprovada (R4-709-59: o acesso pode voltar entre o GET 404 e a listagem genérica).
- v14, dentro da mesma decisão: depois do 404, a decisão usa uma observação nova do próprio evento, a
  listagem do mesmo calendário filtrada pelo marcador da consulta, com excluídos e completa (R4-709-59). Reprovada
  (R4-709-60: o filtro depende do valor atual do marcador; R4-709-61: item sem id aceito).
- v15, dentro da mesma decisão: a ausência só vale numa listagem que cubra o id independentemente do
  marcador, a de tudo que mudou no calendário desde 1 h antes do envio incerto (R4-709-60), e todo item precisa ter
  id (R4-709-61). Reprovada (R4-709-62: um segundo POST incerto renovava o momento e tirava o primeiro da listagem;
  R4-709-63: 410 `updatedMinTooLongAgo` deixava a pendência inconclusiva para sempre).
- v16, dentro da mesma decisão: a listagem começa no primeiro POST incerto ainda pendente
  (`envioIncertoDesde`), e o último POST só conta a espera de 10 minutos (R4-709-62); com `updatedMin` antigo demais,
  a conferência lista o calendário inteiro com o mesmo teto (R4-709-63). Revisão provisória (subagente Claude, não
  independente, com o Codex sem cota): aprovada com R4-709-64 (P3: conferência que falhava depois de outra encerrar a
  pendência gravava pendência sem início, sem saída numa consulta cancelada).
- v17: essa conferência registra o início no próprio registro (R4-709-64). Reprovada pelo Codex em `474daad2`
  (R4-709-65, P2: com os resultados gravados fora de ordem, o resultado atrasado de um POST mais antigo conservava o
  início do POST mais novo, e a listagem deixava de cobrir o primeiro evento).
- Esta versão (v18): o adaptador carrega o instante em que o POST saiu, e o registro sob lock conserva o menor início
  entre a pendência e esse instante (R4-709-65).

## Fato

A remarcação grava o horário novo, faz commit e depois envia o PATCH ao Google, sem controle de versão.

Cenário:
1. A remarcação A grava 16h e faz commit. O PATCH de A atrasa.
2. A remarcação B grava 18h e faz commit. O PATCH de B chega antes.
3. O PATCH de A chega depois e escreve 16h no Google.
4. A importação recebe o evento em 16h e reaplica 16h na consulta: a remarcação B se perde.

Há ainda outros caminhos para o mesmo efeito: a importação de um retrato anterior a B (eco, resposta perdida de um
PATCH aplicado, criação ainda em curso) e a Central Operacional reprocessando com um PATCH incondicional
(R4-709-01).

## Correção

### Importação (`servico-sincronizacao-google-calendar.ts`)

Num evento de consulta (com `octaclinConsultaId`):
- **cancelamento**: aplicado como antes (com adoção do vínculo do evento próprio ainda não gravado);
- **alteração de horário**: não é importada. A adoção do vínculo do evento próprio (R4-691-14) continua; só o
  vínculo é gravado. A alteração feita no Google fica divergente até a próxima escrita do OctaClin no evento.

Assim nenhum retrato do Google volta para a consulta, seja eco, resposta perdida ou criação em curso
(R4-709-04/08), e não há estado de coordenação para outros escritores apagarem (R4-709-06).

### PATCH condicional (`ServicoGoogleCalendar.atualizarEvento` com `confirmarVigencia`)

Todo escritor de um evento já vinculado (remarcação, reprocessamento da Agenda, reprocessamento da Central) congela
o vínculo e a projeção que vai transmitir (`escrita-google.ts`; cada escritor usa a própria projeção).

1. Lê a versão do evento (`etag`) com GET.
2. **Decisão única sob o lock ficha → consulta** (R4-709-03), em `decidirEscritaGoogle`, sem gravar nada: ficha
   que não aceita escrita devolve `ficha_indisponivel`; consulta terminal, sem o vínculo ou com outra projeção
   devolve `superada`; senão `vigente`.
3. Relê a ficha (`confirmarNoEnvio`) por último, imediatamente antes do PATCH.
4. Envia o PATCH com `If-Match: <etag>`.
5. Em 412, repete a sequência inteira (1 a 4), até 3 tentativas. Esgotadas, devolve `falha_google_calendar`.

Respostas não-JSON: o status é conferido antes do parse, e a falha tem mensagem fixa com o status HTTP; o corpo
remoto nunca entra na mensagem (R4-709-05).

Por que basta: se B escreveu no Google antes de A ler a versão, o commit de B também veio antes da decisão de A, e A
desiste. Se B escreveu depois da leitura de A, a versão mudou e o PATCH de A recebe 412; a nova decisão vê o commit
de B e A desiste. Um PATCH superado nunca sobrescreve um mais novo.

### Estado Google em colunas próprias (R4-709-10, migration 1090)

`1720000001090-EstadoGoogleConsulta` (aditiva, `@aplicacao fora-de-banda`) acrescenta a `agenda_consultas`:
`google_resumo jsonb`, `google_resumo_seq bigint default 0` e `google_escrita_seq bigint default 0`.

- O ORM marca `update: false` no vínculo (`google_calendar_id`, `google_event_id`, `google_event_html_link`) e nas três
  colunas novas (estas também `insert: false`). Nenhum `save`/`update` do TypeORM as grava, nem com retrato velho.
- Só os escritores do Google gravam, por SQL explícito com `id` e `tenant_id` (`escrita-google.ts`): vínculo, resumo e
  alocação do contador; todos atualizam `atualizado_em`.
- O mesmo `UPDATE` do resumo copia o resumo em `notificacoes`/`payload` (`googleCalendar`, sem número), preservando
  as demais chaves (R4-709-19/25). A cópia existe só para que a versão anterior do código continue vendo o estado
  durante um rollback; nada novo vai para a API.
- Leitores (resposta da Agenda e Central) usam **só** a coluna quando `google_resumo_seq > 0`; antes disso, o JSON
  legado sem metadados internos (R4-709-21/22). Um save com retrato velho (lembrete, confirmação pelo WhatsApp) pode
  regravar a cópia, mas não muda o que esta versão mostra.
- R4-709-30: a mesma gravação remove do JSON a chave `googleCalendarSeq` que a v5 gravava, e a resposta da API nunca a
  devolve (linhas antigas). A v5 não foi mergeada nem publicada; o filtro cobre bancos de teste que a tenham rodado.

### Resultado: só o da escrita vigente e mais nova (R4-709-02/07/11/12/13)

Toda operação Google (criação, remarcação, cancelamento, reprocessamento da Agenda e da Central) aloca, na transação e
sob o lock da origem, um número da consulta: `UPDATE ... SET google_escrita_seq = google_escrita_seq + 1 ... RETURNING`.
O lock de linha serializa as alocações; o número é estritamente crescente por consulta, sem relógio. Sem linha ou
valor inválido, falha fechada.

Ao registrar o resultado, sob o lock ficha → consulta (`registrarResultadoGoogle`):
1. `remarcacao_superada` nunca grava.
2. Resultado sincronizado e consulta sem vínculo: adota o evento devolvido (só o vínculo).
3. O vínculo confere (o congelado no início da escrita, ou, para quem partiu sem vínculo, o do resultado), o conteúdo
   foi de fato escrito por esta chamada e ainda vale: link novo do mesmo evento atualiza o vínculo (R4-709-17; sem
   link, o conhecido fica) e o resumo é gravado se o número da escrita é **maior** que o do resumo (empate não
   substitui).
4. Senão, escrita que partiu com vínculo, ou sem vínculo algum, não grava nada.
5. Escrita sem vínculo cujo evento não foi confirmado: mais nova que o resumo, grava a falha reprocessável "Evento do
   Google desatualizado; reprocesse para atualizar." com o número dela. Mais antiga: só corrige um "evento ausente"
   desmentido pelo vínculo, no número dele; sucesso ou falha mais novos ficam (R4-709-11/18).

Recuperação do POST (409, R4-709-15): o evento com o id determinístico já existe. O adaptador devolve o vínculo e
`conteudoDivergente` quando início ou fim do evento não são exatamente o intervalo pedido (ou não são legíveis). O
registro trata esse resultado como "não escrito": adota o vínculo e segue o passo 5. `conteudoDivergente` é interno e
não é gravado.

Recuperação do POST com evento cancelado no Google (R4-709-24/29): mesmo com o intervalo pedido, não é sucesso nem
vínculo. O adaptador devolve o resultado próprio `evento_google_cancelado`, **não reprocessável**: repetir o POST com o
mesmo id só repetiria o 409. A Central mostra a orientação fixa ("O evento desta consulta foi excluído no Google Agenda
e não é recriado automaticamente. Se precisar dele, crie o evento direto no Google Agenda.") com o botão desabilitado;
a Agenda mostra "Evento excluído no Google (não é recriado)" e não oferece "Tentar integrações novamente" por causa do
Google (falhas de e-mail/WhatsApp continuam oferecendo). O OctaClin não restaura o evento por conta própria.

Nenhuma escrita automática recria o evento excluído (R4-709-33/34, v8): enquanto a consulta não tem vínculo e o resumo
vigente é `evento_google_cancelado`, o reprocessamento da Agenda (inclusive quando o botão aparece por causa de um
e-mail ou WhatsApp em falha) e o reprocessamento direto da Central não chamam o Google: gravam de novo
`evento_google_cancelado` num número novo e seguem com os avisos. A remarcação local sem vínculo, que não fala com o
Google, também preserva esse diagnóstico em vez de gravar "evento ausente". Sem esse resumo, a consulta sem vínculo
continua criando o evento como antes. O cancelamento da consulta continua gravando "evento ausente" (nada a fazer no
Google para uma consulta cancelada). A evidência fica no número em que foi confirmada (v9): a escrita sem Google não
a regrava.

Corridas com outra tentativa (R4-709-38/39, v9): o POST de uma consulta sem vínculo decide sob o lock ficha →
consulta, depois do token OAuth e antes de reler a ficha, com a mesma decisão do PATCH: a consulta precisa continuar
sem vínculo, com o mesmo conteúdo e sem exclusão confirmada por outra tentativa; senão o POST não sai
(`remarcacao_superada`, ignorado pelo registrador) e os avisos elegíveis continuam. Com a exclusão confirmada e sem
vínculo, o registrador só aceita uma confirmação mais nova do provedor (evento sincronizado com número maior): sucesso
atrasado não vincula, e "ausente" de escrita local, falha antes do envio ou nova constatação não trocam o resumo. A
constatação da exclusão por uma escrita sem vínculo vale sobre a consulta ainda sem vínculo e não cancelada mesmo que
o horário tenha mudado no meio (o id do evento é o da consulta, não do horário): grava no maior número conhecido.
Troca de vínculo e cancelamento local prevalecem. Janela residual: um POST já enviado antes de outra tentativa gravar
a exclusão; no Google real o id determinístico de um evento excluído responde 409, e o resultado não vincula sobre a
exclusão mais nova.

v10 (R4-709-42..48):
- Criação (R4-709-42): a escrita da criação é montada antes do POST, e o POST inicial usa a mesma decisão sob lock
  (sem vínculo, não cancelada, mesmo conteúdo, sem exclusão). Se o POST já saiu e a consulta foi cancelada no meio, o
  resultado adota o vínculo e, em seguida, sob o lock ficha → consulta (finalidade de cancelamento), uma escrita de
  cancelamento numerada cancela o evento no Google, com o aviso decidido pela ficha relida antes do DELETE, como no
  cancelamento. Vale para a criação, o reprocessamento da Agenda e o da Central; só para escrita que partiu sem
  vínculo (com vínculo, o próprio cancelamento propaga o DELETE).
- Exclusão (R4-709-43): com a exclusão confirmada e sem vínculo, nenhum resultado de escrita sem vínculo a substitui,
  qualquer que seja o número (a recuperação 409 anterior à exclusão também não). A volta é a importação adotar o
  evento ativo de id determinístico (R4-709-47): o vínculo é gravado e o resumo vira falha reprocessável, para o
  PATCH condicional confirmar o conteúdo. A adoção de um evento cancelado mantém a exclusão.
- 409 (R4-709-45/46): o evento recuperado precisa ter o intervalo, o local, a descrição (instruções de acesso) e o
  convidado pedidos; senão o vínculo vale e o resultado fica divergente (falha reprocessável, PATCH condicional). O
  título fica fora: é fixado na criação e formatado de modo diferente na criação e no reprocessamento. Evento
  cancelado devolvido sem `extendedProperties` é reconhecido pelo id determinístico exato lido no calendário desta
  chamada; marcador presente e de outra consulta continua falha.
- Ordem (R4-709-48): no POST e no PATCH, a ficha é relida antes e a decisão sob lock (que também vê a ficha) é a
  última espera de banco antes do envio.
- Envio incerto (R4-709-49, v11): falha depois de o POST sair (rede, resposta perdida, 5xx) é marcada como incerta
  pelo adaptador (marca interna, nunca gravada). Numa escrita que partiu sem vínculo e com a consulta ainda sem
  vínculo, o registrador grava a falha reprocessável "Evento do Google pode ter sido criado; reprocesse para
  conferir." no maior número conhecido, qualquer que seja o horário ou a situação atual (inclusive cancelada); a
  exclusão confirmada continua prevalecendo. "Ausente" de escrita local (sem chamada ao Google: cancelamento ou
  remarcação sem vínculo) não apaga essa pendência. Consulta aberta: o reprocessamento repete o POST idempotente
  (409 → recuperação). Consulta cancelada: o cancelamento e os reprocessamentos da Agenda e da Central leem o evento
  de id determinístico no calendário da conexão; ausente, excluído ou de outra consulta → nada a apagar ("ausente"
  conferido, que resolve a pendência); ativo e com o marcador da consulta → DELETE pelo fluxo de cancelamento, com o
  aviso decidido pela ficha no envio, e o resultado vincula a consulta cancelada ao evento apagado. Leitura ou DELETE
  que falham mantêm a pendência.
- Fim da pendência (R4-709-53/54, v12): a pendência guarda o momento (relógio do servidor) do último POST incerto
  (`envioIncertoEm`, no resumo) e só termina com resultado que prove algo sobre o evento de id determinístico:
  sucesso (vínculo), exclusão confirmada, evento cancelado ou 410 na conferência, ou 404 na conferência passados 10
  minutos do envio (antes disso o POST pode ainda estar terminando no Google; o envio local desiste em 15 s). A
  janela compara o instante da observação feita pelo adaptador, não o da gravação (R4-709-57, v13); sem esse
  instante a ausência não encerra. Como o Google também responde 404 a calendário inacessível, e o acesso pode voltar
  entre duas chamadas, depois do 404 do evento o adaptador lista o mesmo calendário com as mesmas credenciais, filtrado
  pelo marcador da consulta (`privateExtendedProperty=octaclinConsultaId=…`, `showDeleted=true`, `maxResults=250`).
  Na v15 (R4-709-60/61) o filtro pelo marcador saiu, porque ele depende do valor atual da propriedade, que pode ser
  removida ou trocada por fora sem excluir o evento. A listagem passa a ser a de tudo que mudou no mesmo calendário
  desde 1 h antes do envio incerto (`updatedMin`, `showDeleted=true`, `maxResults=250`, seguindo `pageToken` até 8
  páginas): um evento criado depois desse instante tem `updated` posterior, com ou sem marcador. A conferência recebe o
  momento do envio; sem ele, ou inválido, é inconclusiva sem listar. Na v16 (R4-709-62) esse momento é o início da
  cobertura (`envioIncertoDesde` do resumo), o primeiro POST incerto ainda pendente: um POST incerto posterior (por
  exemplo, a recuperação de um 409 que falha com 503) renova só `envioIncertoEm`, que conta a janela de 10 minutos, e
  mantém o início válido da pendência; sem pendência, o início é o próprio envio. Pendência sem início válido
  (gravada pela v12–v15) renova sem início, e a conferência dela fica inconclusiva até um sucesso ou exclusão
  confirmada. Na v17 (R4-709-64), a conferência que falha sem pendência gravada (só acontece quando outra conferência
  a encerrou com prova, numa corrida) registra a pendência com o início no próprio registro: todo POST incerto anterior
  já foi conferido e a margem de 1 h cobre um POST em voo; assim a próxima conferência ainda pode provar a ausência. Na v18 (R4-709-65), o resultado incerto do POST carrega o
  instante em que ele saiu (`envioIniciadoEm`, marca interna nunca gravada). Sem pendência, esse instante é o início;
  com pendência de início válido, o início é o menor dos dois, porque os resultados podem chegar fora de ordem. Instante
  ausente ou inválido cai no comportamento anterior. Se a primeira página com `updatedMin` recebe 410 com o motivo
  `updatedMinTooLongAgo` (R4-709-63), a conferência lista o calendário inteiro (sem `updatedMin`, com excluídos, mesmo
  teto de 8 páginas, instante da primeira página dessa listagem); 410 de outro motivo, ilegível, numa página seguinte
  ou também na listagem completa é inconclusivo. Sem o id na listagem
  completa → ausente, com o instante da primeira página; com ele excluído → nada a apagar; com ele ativo sem marcador
  ou com marcador de outra consulta → falha sem DELETE que preserva a pendência; ativo da consulta → as mesmas guardas
  de ficha antes do DELETE. Página que não seja sucesso, corpo ilegível, `items` ausente ou fora de lista, item sem id
  (ou não objeto), token de página vazio, mais de 8 páginas ou falha de rede tornam a conferência inconclusiva. Falhas da
  tentativa atual (OAuth, configuração, Google indisponível), POST superado, "ausente" local e conferência inconclusiva
  (corpo ilegível, vazio ou de outro id; evento de outra consulta) a preservam com o momento original. Novo POST
  incerto renova o momento.
- Pendência (R4-709-44): POST superado por mudança local (remarcação sem Google) numa consulta aberta, sem vínculo e
  sem exclusão troca o "evento ausente" por falha reprocessável ("Evento do Google pendente; reprocesse para criar."),
  no maior número conhecido; falha já reprocessável e escrita mais nova prevalecem. Para
consulta ativa, a regra existente da importação (evento cancelado no Google cancela a consulta) continua sendo o
caminho; consulta encerrada não é alterada (R4-691-17).

Link (R4-709-17/23): link novo do mesmo evento segue a precedência do resumo (número maior); link vazio é preenchido
por qualquer resultado aceito do mesmo evento.

Adoção pela importação (R4-709-16/17): a importação que adota o evento próprio grava também o `htmlLink` e, sob o mesmo
lock, transforma um resumo "evento ausente" (resposta perdida da criação) na falha reprocessável, no mesmo número.
Sucesso, falha já reprocessável e resumo vazio ficam. Consulta legada (anterior à 1090, número zero, R4-709-31): a
correção aloca um número novo sob o mesmo lock e grava na coluna, para que um save com retrato anterior ao vínculo
(lembrete) não a desfaça. Uma escrita já em voo fica mais antiga que a correção e não a substitui; a falha continua
reprocessável.

Vigência do conteúdo: evento vale se a consulta não está cancelada e produz a mesma projeção; consulta encerrada
(concluída, falta) continua vigente (R4-709-12). Cancelamento vale só enquanto a consulta está cancelada.

### Resposta da API (R4-709-09)

`ordemEscrita` e `criadoAgora` são metadados internos e nunca saem: o resumo gravado não os leva e o leitor legado os
remove. Não há mais `escritaGoogle` no payload.

## Testes (TDD; RED antes do GREEN)

- `servico-google-calendar.spec.ts`: ordem GET → decisão → ficha → PATCH com `If-Match`; ficha muda durante a
  decisão e depois de um 412; decisão `ficha_indisponivel`; 412 repete; 412 com estado superado desiste; 412
  persistente desiste em 3; GET e PATCH com corpo não-JSON (502, 200 e 412 final) sem o canário do corpo na
  mensagem.
- `servico-agenda.spec.ts`: o cenário do achado com os métodos reais; sucesso tardio de A contra falha de B e falha
  tardia de A contra sucesso de B; mesma projeção (falha tardia do reprocessamento antigo não apaga o sucesso do
  novo); controle de ordem; resultado superado sem resumo anterior deixa o resumo ausente; controle; resposta sem
  `ordemEscrita` nem `escritaGoogle`; ficha `DELETION_PENDING` na decisão; reprocessamento superado e sucesso tardio
  do reprocessamento.
- `servico-sincronizacao-google-calendar.spec.ts`: alteração de horário de consulta vinculada não é importada e o
  token avança; evento próprio sem vínculo é adotado sem importar o horário; consulta fora do escopo é ignorada na
  alteração de horário e rejeitada no cancelamento (token preservado); cancelamento continua aplicado.
- `servico-operacoes.spec.ts` (Central): remarcação B antes do PATCH da Central decide `superada` e mantém o
  resultado de B; controle `vigente` com a ordem gravada; sucesso e falha tardios da Central não sobrescrevem B;
  mesma projeção: falha tardia da Central não apaga o sucesso mais novo; ficha em eliminação na decisão; nenhum
  `escritaGoogle` no payload.
- `escrita-google.spec.ts` (v4): alocador crescente e falha fechada; empate não substitui; mais nova/mais antiga em
  qualquer ordem; POST vigente, POST contra remarcação nas duas ordens, adoção por fora, falha antiga sem vínculo,
  cancelada durante o POST, sucesso mais novo não rebaixado; encerrada vigente; vínculo trocado; `criadoAgora` fora;
  `atualizado_em` em todo SQL. v5: 409 divergente vira desatualizado e um sucesso mais antigo não o desfaz;
  adoção corrige "evento ausente" no mesmo número e não mexe em sucesso, falha, resumo vazio ou consulta sem vínculo;
  link preenchido, mantido sem link e intocado por outro evento; resultado antigo não vigente mantém falha mais nova;
  SQL e memória do espelho sem número; v6: com número, qualquer JSON é ignorado; link mais antigo não substitui o
  mais novo e link vazio é preenchido.
- v5/v6 nos demais: `servico-google-calendar.spec.ts` (409 com horário diferente, fim diferente ou ilegível →
  `conteudoDivergente`; 409 com evento cancelado → falha sem vínculo; lista de eventos com `htmlLink`),
  `servico-agenda.spec.ts` (adoção depois de "evento ausente"; cópia sem número na criação; nem JSON nem resposta com
  número; JSON de save velho não substitui a coluna), `servico-sincronizacao-google-calendar.spec.ts` (link repassado na
  adoção).
- `1720000001090-EstadoGoogleConsulta.spec.ts` (registro, aditiva, `down` recusa, metadados `update:false`) e
  `.integracao.spec.ts` (PostgreSQL/RLS com role runtime: 12 alocações concorrentes dão 1..12; a segunda espera o
  commit da primeira; outro tenant não aloca nem grava; `save` velho não apaga vínculo, resumo nem contadores; `down`
  recusa depois do uso; v6: cópia sem número preservando as demais chaves; save com retrato velho e gravação do
  código anterior não mudam a leitura; a reconciliação da v6, por `atualizado_em`, foi substituída na v7 pela captura
  + reconciliação descritas abaixo). Local: SKIPPED (sem Docker); prova no CI (`test:rls:testcontainers`).
- Prova de mutação no ciclo v4: 28 mutantes (Central sem `confirmarVigencia`/sem registro, decisão sempre vigente, sem
  `If-Match`, ficha ignorada, número não estrito, sem checagem de número, encerrada superada, sem repetição em 412,
  parse sem proteção, superada no adaptador, `remarcacao_superada` aceita, sem adoção, sem desatualizado,
  desatualizado rebaixando sucesso, POST sem conferir vínculo, vínculo inicial não conferido, leitura sempre legado,
  Central lendo JSON, resposta sem coluna, alocador aceitando 0, cancelamento sempre vigente, criação sem escrita,
  `criadoAgora` persistido, sem `atualizado_em`, adoção via `save`, resultado não registrado, JSON legado regravado):
  28 mortos (dois sobreviventes da primeira passada ganharam teste).
- Prova de mutação no ciclo v5: os 28 da v4 (âncoras atualizadas) mais 17 (divergente aceito, adaptador sem conferir
  intervalo ou fim, adoção sem correção nas duas pontas, correção com outro número ou de qualquer falha, link não
  atualizado ou de outro evento, importação e lista sem link, desatualizado sem guarda de número, leitor sem espelho
  ou sem marcador, SQL e memória sem espelho, resposta com marcador): 45 mortos. Na primeira passada sobreviveram
  resposta sem coluna (o espelho igualava o JSON), adaptador sem conferir o fim e memória sem espelho; ganharam teste.
- Prova de mutação no ciclo v6: resultado no corpo da PR (os do marcador saíram; entram leitor voltando ao JSON, SQL
  com número, cancelado aceito no 409, link sem precedência e link vazio não preenchido).
- v7: `escrita-google.spec.ts` (SQL e memória tiram o marcador da v5; consulta legada ganha número maior que as
  escritas alocadas e um save velho não desfaz a correção; consulta numerada conserva o número),
  `servico-agenda.spec.ts` (linha da v5 não expõe o marcador), `servico-google-calendar.spec.ts` (409 + cancelado →
  `evento_google_cancelado`), `servico-operacoes.spec.ts` (Central: não reprocessável, orientação fixa, sem vínculo),
  Playwright `console-regression.spec.mjs` (Agenda desktop e mobile: texto do excluído, sem nova tentativa; falha
  comum mantém o botão). Integração PostgreSQL/RLS (`.integracao.spec.ts`): espelho sem marcador da v5; consulta
  legada adotada com save velho; captura + rollback + reconciliação (só a linha regravada pelo código anterior muda,
  inclusive a última escrita da janela; mudança alheia ao Google e JSON antigo da entrada não são promovidos;
  "ausente" com vínculo fica para conferir; papel runtime recebe erro de RLS e nada muda; idempotente; captura não é
  sobrescrita). Rodada local em PostgreSQL 16 descartável (cópia local da suíte apontando para `127.0.0.1`, não
  versionada) e prova no CI com Testcontainers.
- v8: `servico-agenda.spec.ts` (evento excluído: tentar de novo não chama o Google, grava o mesmo diagnóstico num
  número novo e reprocessa os avisos; remarcação sem vínculo preserva o diagnóstico; controles sem o diagnóstico
  continuam criando e gravando "ausente"; o fake do contador passa a partir do valor da linha, como o SQL),
  `servico-operacoes.spec.ts` (reprocessamento direto da Central não recria). Integração PostgreSQL/RLS: sucesso sem
  motivo em consulta vinculada é promovido; JSON `null` cai no `payload`; JSON escalar vai para a lista sem abortar as
  outras; a lista traz tenant, consulta e tipo; a captura remove o marcador da v5 restaurado por save velho, inclusive
  em outra linha da suíte. RED com os dois SQL da v7: 2 falhas.
- v9: `escrita-google.spec.ts` (POST sem vínculo deixa de ser vigente com exclusão, vínculo ou horário novo; sucesso
  atrasado não vincula sobre exclusão mais nova e o controle com número maior vincula; falha antes do envio não troca
  a exclusão; exclusão de escrita mais antiga vence "ausente" mais novo e resumo vazio; "ausente" mais novo não apaga
  a exclusão; vínculo e cancelamento local prevalecem), `servico-google-calendar.spec.ts` (decisão `superada` ou
  `ficha_indisponivel` depois do OAuth: nenhum POST; `vigente`: ficha relida por último e POST),
  `servico-agenda.spec.ts` (POST de A não sai quando B confirma a exclusão durante o OAuth, com avisos; controle
  `vigente`; sucesso atrasado não vincula; remarcação durante a chamada de A não descarta a exclusão),
  `servico-operacoes.spec.ts` (o POST da Central decide sob lock depois do OAuth). Integração PostgreSQL/RLS: a lista
  traz a situação aberta/encerrada (consulta concluída com "ausente" com vínculo). RED com o código da v8: 17 falhas
  (Jest) e 1 (PostgreSQL).
- v10: `escrita-google.spec.ts` (nenhum sucesso sem vínculo substitui a exclusão, com qualquer número; POST superado
  vira pendência reprocessável e os controles com vínculo, cancelada, excluída, falha e PATCH não gravam; adoção de
  evento ativo desmente a exclusão e a de evento cancelado não; preparo do cancelamento pós-POST só para consulta
  cancelada, vinculada ao evento do resultado, escrita sem vínculo e ficha não eliminada),
  `servico-google-calendar.spec.ts` (409 com local, descrição ou convidado diferentes é divergente, título não;
  exclusão sem marcador com o id determinístico é exclusão, com marcador alheio ou outro id é falha, evento ativo sem
  marcador continua falha; ficha antes e decisão por último no POST e no PATCH, com mudança durante a releitura vista
  pela decisão), `servico-agenda.spec.ts` (cancelamento durante o OAuth da criação: decisão `superada`, sem POST;
  controle `vigente`; cancelamento com o POST já enviado na criação e no reprocessamento: DELETE do evento vinculado;
  PATCH com cancelamento no meio: um só DELETE; remarcação durante o OAuth: pendência; adoção pela importação),
  `servico-operacoes.spec.ts` (Central: DELETE pós-POST e controle). RED com o código da v9: 24 falhas (Jest). Sem
  mudança de SQL nesta versão.
- v11 (R4-709-49): `servico-google-calendar.spec.ts` (falha de rede ou 5xx depois do POST é incerta; falha no OAuth e
  POST superado não; conferência: evento ativo da consulta → DELETE do id determinístico; 404, 410 e excluído →
  "ausente" conferido sem DELETE; outra consulta → falha sem DELETE; leitura 5xx, DELETE falho e ficha indisponível →
  continua incerta), `escrita-google.spec.ts` (pendência na consulta cancelada e na remarcada, no maior número, sem a
  marca interna; "ausente" local não apaga e o conferido apaga; DELETE achado vincula; exclusão, vínculo e falha antes
  do envio não viram pendência), `servico-agenda.spec.ts` (cenário do parecer: cancelamento com o POST em voo e
  resposta perdida → pendência; tentar de novo confere e apaga, sem novo POST; conferência que falha mantém; sem evento
  → "ausente"; cancelar depois da resposta perdida confere e apaga; controle sem pendência não chama o Google),
  `servico-operacoes.spec.ts` (Central: pendência reprocessável visível; reprocessar confere e apaga). RED com o código
  da v10: 22 falhas (Jest). Sem mudança de SQL.
  Mutações v11 (M97–M114): todas mortas por falha de teste, exceto M110 (retirar a remoção de `envioIncerto` antes
  de gravar), equivalente: o registrador grava sempre o texto fixo de pendência, sem a marca; a remoção fica como defesa.
- v12 (R4-709-53/54/56): `escrita-google.spec.ts` (momento do envio gravado; OAuth, configuração, superada,
  conferência inconclusiva e Google indisponível preservam a pendência; 404 dentro da janela preserva, no limite e
  depois encerra; evento excluído encerra dentro da janela; pendência sem momento não fica presa; sucesso vincula),
  `servico-google-calendar.spec.ts` (404 marcado como não encontrado; corpo truncado, vazio ou sem o id do evento →
  inconclusivo, sem DELETE), `servico-agenda.spec.ts` (cenário A do parecer: OAuth depois do POST perdido e
  cancelamento que ainda confere e apaga; 404 logo depois mantém e a próxima tentativa confere de novo) e
  `1720000001090-EstadoGoogleConsulta.integracao.spec.ts` (rollback: consulta cancelada com "ausente" legado e aberta
  com falha legada mantêm a pendência e entram na lista como `envio_google_incerto`). RED com o código da v11: 16
  falhas (Jest) e 2 no PostgreSQL local. Mutações v12 (M114–M125): todas mortas por falha de teste (M119 depois do teste
  da exclusão confirmada).
- v13 (R4-709-57/58): `escrita-google.spec.ts` (404 recebido aos 9min55s do envio e gravado aos 10min01s preserva; 404
  sem instante preserva; fora da janela encerra) e `servico-google-calendar.spec.ts` (404 com calendário acessível →
  "ausente" conferido com o instante do 404, sem DELETE; confirmação de acesso com 404, 403, 500 ou falha de rede →
  inconclusivo, sem DELETE). RED com o código da v12: 7 falhas (Jest). Sem mudança de SQL. Mutações v13 (M126–M131): todas mortas por falha de teste (M131 depois do teste do calendário compartilhado).
- v14 (R4-709-59): `servico-google-calendar.spec.ts` (acesso volta entre o GET 404 e a listagem, que traz o evento
  ativo → DELETE; o mesmo com a ficha indisponível → sem DELETE e incerto; listagem com o evento excluído → nada a
  apagar; com o id e marcador de outra consulta → falha sem DELETE; só com outro id → ausente; sem o evento →
  ausente com o instante da listagem; listagem incompleta, ilegível, sem `items` ou com `items` que não é lista,
  não-ok (inclusive 403 com corpo de lista vazia) ou falha de rede → inconclusivo; calendário compartilhado lido no
  mesmo id). RED com o código da v13: 10 falhas (Jest). Sem mudança de SQL. Mutações v14 (M132–M139): todas mortas por
  falha de teste (M137 depois do caso 403 com corpo de lista).
- v15 (R4-709-60/61): `servico-google-calendar.spec.ts` (listagem desde o envio sem o id → ausente com o instante da
  primeira página, URL sem filtro de marcador; várias páginas seguindo o token; id numa página seguinte → DELETE; teto
  de 8 páginas → inconclusivo; id ativo sem marcador ou com o de outra consulta → falha sem DELETE e sem
  `conferidoNoGoogle`; item sem id, de id vazio ou que não é objeto e token vazio → inconclusivo; sem momento do envio
  ou inválido → inconclusivo sem listar; segunda página não-ok → inconclusivo), `servico-agenda.spec.ts` e
  `servico-operacoes.spec.ts` (Agenda, cancelamento e Central passam o momento do envio). RED com o código da v14: 14
  falhas (Jest). Sem mudança de SQL. Mutações v15 (M140–M153): 13 mortas por falha de teste (M145 depois do teste do
  token vazio seguido de página válida); M142 (sem conferir o momento do envio) é equivalente, porque a data inválida
  lança erro antes de listar e a conferência fica inconclusiva do mesmo modo.
- v16 (R4-709-62/63): `escrita-google.spec.ts` (novo envio incerto grava início e momento iguais; renovação mantém o
  início de 120 min e troca só o momento; pendência sem início ou com início inválido renova sem início; conferência
  que falha sem pendência não inventa o início), `servico-agenda.spec.ts` (dois POSTs incertos: o cancelamento confere
  com o início do primeiro), `servico-operacoes.spec.ts` (a Central passa o início), `servico-google-calendar.spec.ts`
  (410 `updatedMinTooLongAgo` → listagem completa sem `updatedMin`, ausente com o instante dela; id ativo na listagem
  completa → DELETE; 410 de outro motivo, ilegível ou sem corpo → inconclusivo sem listagem completa; 410 numa página
  seguinte → inconclusivo; listagem completa acima do teto ou que também devolve 410 → inconclusivo; só com o último
  envio → inconclusivo sem listar). RED com o código da v15 (com os campos renomeados para compilar): 16 falhas (Jest).
  Sem mudança de SQL. Mutações v16 (M160–M171): 10 mortas por falha de teste; M169 (sem a recusa de listagem vazia no
  chamador) e M170 (410 aceito também na listagem completa) são equivalentes uma a uma, porque são guardas redundantes
  do mesmo caso, e juntas são mortas pelo teste da listagem completa que também devolve 410.
- v17 (R4-709-64, revisão provisória não independente): `escrita-google.spec.ts` (conferência que falha depois que
  outra encerrou a pendência registra o início agora; 404 conferido 11 minutos depois encerra a pendência). RED com o
  código da v16: 1 falha (Jest). Sem mudança de SQL. Mutação M172 (sem início nesse caminho): morta.
- v18 (R4-709-65): `servico-google-calendar.spec.ts` (a falha incerta traz o instante da saída do POST, não o da
  resposta; falha antes do envio não traz) e `escrita-google.spec.ts` (resultado atrasado de POST mais antigo baixa o
  início da pendência; POST mais novo não o move; sem pendência, o início é a saída do POST; instante inválido cai no
  registro; pendência legada sem início continua sem início; a marca não é gravada). RED com o código da v17: 3 falhas
  (Jest). Sem mudança de SQL. Mutação M173 (`<` trocado por `>` na escolha do menor início): morta (2 falhas).

## Limites

- **Mudança de produto**: alteração de horário feita no Google num evento de consulta não chega mais ao OctaClin. A
  divergência dura até a próxima escrita do OctaClin no evento. Não há sobrescrita automática: ela dispararia
  avisos de "evento alterado" ao paciente (`sendUpdates=all`) e reabriria o problema de eco. Um alerta de
  divergência para a nutricionista é PR separada (precisa de UX).
- Consulta fora do escopo do profissional com evento alterado no Google: antes falhava e prendia o sync token;
  agora a alteração de horário é ignorada (o cancelamento continua rejeitado como antes).
- **Ordem de deploy**: a 1090 precisa estar aplicada (fora de banda, role owner) em staging e produção **antes** do
  deploy deste código, porque o ORM seleciona as colunas novas.
- Consultas anteriores mostram o resumo do JSON legado até a primeira escrita Google depois do deploy.
- O GET da versão é uma chamada a mais por PATCH (dentro da cota).
- Cancelamento (DELETE) e criação (POST) continuam fora do PATCH condicional; o resultado deles passa pelo mesmo
  registro numerado.
- **R4-709-40 (P3) adiado para a PR do aviso de divergência (precisa de UX):** o diagnóstico "evento excluído no
  Google" não guarda a conta Google em que a exclusão foi vista. Se o profissional reconectar o OctaClin a outra
  conta, a consulta continua sem tentar criar o evento na conta nova. Resolver exige guardar uma identidade estável da
  conexão (o e-mail da conta é PII; a data da conexão serviria como geração) e uma forma explícita de revalidar na
  Agenda e na Central (botão e texto novos), que é mudança de tela. Até lá vale a orientação exibida: criar o evento
  direto no Google Agenda. O comportamento seguro (não recriar) é preservado.
- **R4-709-50/51/52 (P3) adiados para a PR do aviso de divergência** (decisão do proprietário de 2026-12-16, junto
  com o R4-709-40):
  - R4-709-50: uma página da importação lida antes de uma exclusão confirmada por outra tentativa pode, ao ser
    aplicada depois, trocar a exclusão por falha reprocessável com vínculo (orientação errada até a próxima evidência;
    nada é recriado);
  - R4-709-51: a remarcação local que grava "ausente" depois da pendência de um POST superado (R4-709-44) a apaga; a
    Agenda continua permitindo tentar de novo, a Central deixa de listar;
  - R4-709-52: evento restaurado no Google para consulta concluída ou com falta continua aparecendo como excluído (a
    importação não adota evento de consulta encerrada).
- Envio incerto sem conexão Google ativa (R4-709-49): a pendência fica até a conexão voltar; a importação não adota
  evento de consulta cancelada.
- **R4-709-55 adiado para a PR do aviso de divergência** (decisão do proprietário de 2026-12-16, mesma família do
  R4-709-40): a pendência não guarda a conta Google que recebeu o POST incerto. Reconectado a outra conta, a
  conferência lê o `primary` da conta nova; o 404 dela (passada a janela) encerra a pendência, e o evento pode ficar
  ativo na conta original. Resolver exige a mesma identidade estável da conexão do R4-709-40.
- Janela do 404 (R4-709-54): supõe que o Google conclui ou descarta um POST em até 10 minutos depois do envio (o
  envio local desiste em 15 s). A listagem (R4-709-58/59/60) só acontece depois de um 404 de conferência e lê até 8
  páginas de 250 eventos alterados desde 1 h antes do envio. Supõe que o `updated` do Google reflete a criação do
  evento dentro da janela e que o relógio do servidor não está adiantado mais de 1 h em relação ao Google. Calendário
  com mais de 2000 alterações nesse intervalo fica inconclusivo (a pendência continua visível). Com `updatedMin` antigo
  demais para o Google (R4-709-63), a listagem completa tem o mesmo teto: calendário com mais de 2000 eventos fica
  inconclusivo. Esse caso, a pendência sem início (gravada antes da v16, sem saída automática numa consulta cancelada cujo evento
  não existe) e a conferência inconclusiva repetida não têm
  ainda um encaminhamento próprio para conferência manual na interface: a pendência continua visível como falha
  reprocessável, e a orientação explícita fica para a PR do aviso de divergência (mudança de UX, depende de aprovação
  do proprietário). Não há conferência automática agendada: dentro da janela a pendência continua visível
  na Agenda e na Central, e a próxima tentativa confere de novo.
- O suporte a `If-Match`/412 em `events.patch` foi conferido na documentação do Google Calendar (guias "Get
  specific versions of resources", "Errors: 412" e "Performance: patch"); não há prova contra o Google real neste
  ciclo (sem credenciais; smoke de staging continua como gate de deploy da matriz).

## UX

Mudança com impacto na nutricionista (edição no Google deixa de valer). Etapa A registrada como limitação nesta
PR: não houve revisão `octaclin-nutricionista-ux` (subagente nem simulação) neste ciclo; a decisão foi tomada
pelo proprietário com o texto da opção. Paciente: N/A, o paciente não edita o evento do profissional e não recebe
aviso novo. O alerta de divergência, se aprovado, passa pelo procedimento completo.

v4: texto novo visível à nutricionista na falha reprocessável da Central/Agenda ("Evento do Google desatualizado;
reprocesse para atualizar."). Mesma limitação: sem revisão `octaclin-nutricionista-ux` neste ciclo; registrar na
próxima rodada de UX da agenda. Paciente: N/A pelo mesmo motivo.

v6: a falha do 409 com evento cancelado usava a mensagem técnica do adaptador. v7 (R4-709-29) troca por texto fixo
em linguagem de uso: Agenda "Evento excluído no Google (não é recriado)" e Central com a orientação "O evento desta
consulta foi excluído no Google Agenda e não é recriado automaticamente. Se precisar dele, crie o evento direto no
Google Agenda.", sem botão de nova tentativa para o Google. Perspectiva `octaclin-nutricionista-ux` aplicada por
simulação sequencial do agente principal (não independente): o estado diz o que aconteceu e o que fazer, sem código
técnico, e não oferece ação que só repete o erro; restaurar o evento pelo OctaClin fica fora (mudança de produto).
Paciente N/A: o paciente não vê o estado da integração.

v9 (R4-709-38/39/41): sem texto novo nem mudança de tela. A exclusão confirmada não some depois de uma remarcação
concorrente, então a Agenda e a Central não voltam a oferecer criar o evento. O roteiro do rollback é operacional
(equipe de manutenção) e não pede ao profissional ação que a tela recusa (remarcar consulta encerrada). Mesma
perspectiva, simulação sequencial (não independente). Paciente N/A: o paciente não vê o estado da integração.

v10 (R4-709-44/47): texto novo de falha reprocessável na Agenda e na Central, "Evento do Google pendente;
reprocesse para criar.", para a consulta remarcada enquanto a criação esperava o Google (antes ficava "evento
ausente", que a Central não lista). A importação que encontra o evento restaurado no Google troca "Evento excluído no
Google" pela falha reprocessável já existente ("Evento do Google desatualizado; reprocesse para atualizar."), em vez
de manter a orientação de criar outro evento. O cancelamento durante a criação passa a cancelar o evento criado (o
paciente recebe do Google o cancelamento do convite que acabou de receber, como num cancelamento comum). Perspectiva
`octaclin-nutricionista-ux` por simulação sequencial do agente principal (não independente): o texto diz o estado e a
ação, sem código técnico, e a ação oferecida resolve. Paciente: o convite seguido de cancelamento é o comportamento do
cancelamento comum; sem texto novo ao paciente (perspectiva `octaclin-paciente-ux` N/A pelo mesmo motivo).

v11 (R4-709-49): texto novo de falha reprocessável na Agenda e na Central, "Evento do Google pode ter sido criado;
reprocesse para conferir.", para a consulta cuja criação no Google ficou sem resposta (antes, se a consulta fosse
cancelada no meio, ficava "evento ausente" e o evento podia continuar no Google). Tentar de novo numa consulta
cancelada confere e apaga o evento (o paciente recebe do Google o cancelamento, como num cancelamento comum).
Perspectiva `octaclin-nutricionista-ux` por simulação sequencial do agente principal (não independente): o texto diz
o estado incerto e a ação, sem código técnico, e a ação oferecida resolve. Paciente: sem texto novo ao paciente
(`octaclin-paciente-ux` N/A pelo mesmo motivo).

v12 (R4-709-53/54/56): sem texto novo. A pendência "Evento do Google pode ter sido criado; reprocesse para conferir."
deixa de sumir depois de uma falha da tentativa seguinte (por exemplo, a conexão Google indisponível) e de um "não
encontrado" logo depois do envio; nos primeiros 10 minutos, tentar de novo pode manter a mesma pendência (o texto
continua verdadeiro: ainda não dá para conferir). Perspectiva `octaclin-nutricionista-ux` por simulação sequencial do
agente principal (não independente): o texto continua dizendo o estado e a ação; a pendência persistente evita o falso
"evento ausente". Ponto para a PR do aviso de divergência: dizer quando conferir de novo. Paciente: N/A (sem texto ao
paciente; o cancelamento do convite segue o do cancelamento comum).

v8 (R4-709-33/34): sem texto novo. O botão "Tentar integrações novamente" que aparece por causa de um aviso em falha
deixa de tentar recriar o evento excluído; o estado "Evento excluído no Google (não é recriado)" continua visível
depois de tentar de novo e depois de remarcar a consulta. Mesma perspectiva, simulação sequencial (não independente):
coerente com o que a tela promete. Paciente N/A pelo mesmo motivo.

## Rollback

Antes do uso: reverter a PR e, se preciso, `migration:revert` da 1090 (o `down` exige transação READ COMMITTED e só
remove as colunas se nenhuma linha tiver resumo ou contador usado). Depois do uso: **só reverter o código**; o `down`
recusa e as colunas ficam (aditivas, ignoradas pela versão anterior). Limite de não reversão: o código anterior lê só o
JSON legado; com a cópia (R4-709-19) os resumos gravados por esta versão continuam visíveis a ela, salvo se um save
com retrato velho tiver regravado a cópia (mesmo comportamento de antes desta PR).

**Rollback de código depois do uso e volta a esta versão (R4-709-22/26/27/28/32/35/36/37, decisão de 2026-12-16):** dois scripts
fora de banda, com o papel de manutenção que enxerga todos os tenants (superusuário ou `BYPASSRLS`), em sessão
interativa do `psql` (cada script abre a transação, mostra a contagem e **não** confirma: o operador digita `COMMIT;`
ou `ROLLBACK;`). Os dois usam `SET LOCAL row_security = off`: com papel sem visibilidade global o PostgreSQL recusa a
leitura em vez de rodar só num tenant.

1. Ida (rollback): parar requisições e workers desta versão; rodar
   `octaclin-backend/scripts/sql/capturar-resumo-google-pre-rollback.sql` (cria
   `manutencao_r4_709_resumo_google_pre_rollback` com o resumo legado de cada consulta numerada; RLS forçado sem
   política; não sobrescreve uma captura existente). A mesma transação remove a chave `googleCalendarSeq` (número
   interno gravado só pela v5) dos dois JSONs, porque o código anterior devolve os JSONs inteiros (R4-709-35); resumos
   e demais chaves ficam. Conferir `consultas_capturadas` e `marcadores_v5_removidos` e `COMMIT;`; fazer o deploy da
   versão anterior.
2. Volta: parar requisições e workers da versão anterior (ponto de corte: escrita legada depois daqui não entra);
   rodar `octaclin-backend/scripts/sql/reconciliar-resumo-google-pos-rollback.sql`; conferir a lista "conferir"
   (tenant, consulta, tipo de pendência e situação aberta/encerrada, sem conteúdo do resumo) e as contagens `consultas_reconciliadas` e
   `mantidas_para_conferir`; **antes do `COMMIT;`**, registrar a lista no registro interno do incidente (nunca em
   ferramenta externa); `COMMIT;`; fazer o deploy desta versão; tratar cada item (abaixo) e registrar o
   encaminhamento; só então `DROP TABLE manutencao_r4_709_resumo_google_pre_rollback;`.

   Tratamento da lista (R4-709-37):
   - `evento_ausente_com_vinculo`: a Agenda continua mostrando o resultado anterior desta versão (por exemplo
     "Sincronizado") e pode não oferecer ação do Google. O profissional confere o evento no próprio Google Agenda e o
     encaminhamento depende da coluna `situacao` (R4-709-41):
     - `aberta` (agendada ou reagendada): se o evento faltar ou estiver diferente, edita ou remarca a consulta no
       OctaClin, o que gera uma escrita nova com o resultado real do Google. Se estiver correto, registrar "sem ação".
     - `encerrada` (concluída, falta ou cancelada): **nunca reabrir nem remarcar** (o backend recusa remarcar consulta
       encerrada e o desfecho registrado não muda). Concluída ou falta: se o profissional quiser o evento no histórico
       do Google, cria ou ajusta o evento direto no Google Agenda; senão, nada a fazer. Cancelada: se o evento ainda
       existir no Google, o profissional o exclui direto no Google Agenda. Registrar a decisão ("ajustado no Google"
       ou "mantido como está"); a Agenda do OctaClin pode continuar mostrando o resultado anterior desta versão, e isso
       também fica registrado.
   - `resumo_legado_invalido`: o JSON legado não é um objeto (por exemplo um texto); a coluna desta versão fica como
     estava. Registrar e conferir a consulta na Agenda.
   - `envio_google_incerto` (R4-709-56): consulta sem vínculo com a pendência "Evento do Google pode ter sido criado"
     e um resultado legado que não é sucesso (o código anterior não confere o evento). A coluna fica com a pendência;
     depois do deploy desta versão, usar "tentar de novo" na Agenda ou na Central: na consulta cancelada a nova
     tentativa confere o evento e apaga o ativo; na aberta repete a criação idempotente. Registrar o encaminhamento.

A reconciliação só troca a coluna nas consultas cujo resumo legado **mudou desde a captura** (a versão anterior gravou
um resultado Google no período): mudança alheia ao Google (confirmação, lembrete) e JSON antigo que já divergia na
entrada do rollback não são promovidos. Sucesso (sem motivo), falha e qualquer motivo são promovidos (R4-709-32: a
v7 descartava o sucesso porque `NOT (vínculo AND motivo = ausente)` dá nulo sem motivo). JSON `null` em `notificacoes`
conta como ausente, como no leitor anterior, e cai no `payload`. Não são copiados (ficam na lista e em
`mantidas_para_conferir`): "evento ausente" em consulta com vínculo e resumo legado que não é objeto JSON (R4-709-36:
o tipo é conferido antes de remover chaves, então uma linha inválida não aborta a reconciliação das outras). Não mexe
no número nem no contador; idempotente.
Limites: sem a captura o script falha (não há volta automática); uma escrita do código anterior que repita exatamente
o resumo capturado não é distinguida; um save com retrato velho durante o rollback que restaure o resumo da captura
apaga o resultado do período (mesmo defeito do código anterior). Sem rollback, não rodar nenhum dos dois.

`down` antes do uso (R4-709-20): a conferência de "nenhuma linha usada" lê `agenda_consultas`, que tem FORCE RLS. Só
vale com papel de manutenção que enxergue todos os tenants (superusuário ou `BYPASSRLS`); com o owner comum sob FORCE
RLS a contagem pode ver zero linhas. Sem esse papel, **não** rodar o `down`: manter as colunas e reverter só o código.
