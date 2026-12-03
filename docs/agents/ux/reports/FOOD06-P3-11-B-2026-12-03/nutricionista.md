<!-- Transcrição literal do parecer do subagente (papel octaclin-nutricionista-ux). Não editado. -->

# Relatório NUX: FOOD06 P3-11, etapa B (perspectiva da nutricionista)

## 1. Contexto e limitações

- **Etapa:** B, primeira interface utilizável. Branch `claude/food06-p3-11-portal-sem-concessao` sobre `main` `41959836`, conforme o brief. Não verifiquei o commit.
- **O que recebi:** só o brief `docs/agents/ux/reports/FOOD06-P3-11-B-2026-12-03/brief.md` e o papel `octaclin-nutricionista-ux.toml`. Não li código, relatórios da etapa A nem o parecer da persona paciente.
- **Como avaliei:** simulação sequencial feita só a partir do texto do brief. Não vi capturas, não usei a tela e não naveguei. O que o brief diz sobre testes de navegador e axe WCAG 2.2 AA é afirmação do coordenador. Não observei esses resultados. Toda contagem de passos abaixo é estimativa.
- **Independência:** sou um subagente do mesmo modelo que o agente principal. Por isso a revisão **não é independente**.
- **O que esta avaliação não é:** validação clínica (por exemplo, do "avise logo"), revisão jurídica ou de LGPD, pesquisa com pessoas ou revisão R4 de segurança. A decisão clínica continua com o profissional real.
- **Cenários:** usei só os do brief: mãe com envio disponível e filho sem envio, mudança de situação com o formulário aberto, e Ana (cenário 4, envio disponível).
- **Público afetado:** a mudança é na tela do paciente ou responsável. A nutricionista é afetada de forma indireta, pelo que deixa de chegar estruturado, pelo que passa a chegar por mensagem e pelos pendentes que ficam parados. O brief não descreve nenhuma tela do profissional. Por isso os achados sobre o lado profissional são hipóteses.

## 2. Pontos positivos

1. **Esconder em vez de desabilitar (item 1).** A pessoa não fica tentando um botão morto e não acha que o envio foi recebido. Do lado clínico, isso reduz a chance de uma restrição "enviada" que ninguém viu.
2. **Linha nos pendentes (item 3).** Resolve diretamente o risco P1 da etapa A (NUX-A1): a pessoa achar que alguém vai analisar. Itens já confirmados e pedidos já respondidos ficam sem a linha. Isso evita ruído desnecessário.
3. **Troca de pessoa (item 6).** Aviso, botões e linhas seguem a pessoa selecionada nos dois sentidos, e o cabeçalho tem o nome. Isso evita o erro clássico de o responsável achar que enviou pelo filho quando o portal estava no contexto da mãe.
4. **Falha ao enviar (item 7).** O texto escrito continua no campo e nada fica gravado no aparelho. A pessoa não perde o que escreveu e nenhum dado clínico fica no dispositivo.
5. **Não diz o motivo (item 8).** Não expõe configuração interna da clínica nem a situação do profissional.
6. **Usa um canal que já existe** (mensagens do portal) e não cria funcionalidade nova.
7. **Envio disponível não muda nada (Ana).** O fluxo normal não sofre regressão de jornada, segundo o brief.

## 3. Principais dificuldades e riscos

- O bloco manda a pessoa para as mensagens do portal. O brief não diz se esse canal tem destinatário ativo no mesmo estado em que "não há quem confira" (ver NUX-B1).
- Do lado profissional, o que chega por mensagem vira trabalho manual de transcrição para o registro de restrições. Pode haver perda ou divergência (ver NUX-B2).
- Não está claro o que acontece com os pendentes antigos quando a situação muda de novo (ver NUX-B3).
- O "pode" em "Isto pode não ser conferido" é ambíguo (ver NUX-B4).

## 4. Achados estruturados

### NUX-B1: o link de mensagens pode levar a um canal sem leitor
- **Cenário sintético:** filho, com envio indisponível. O responsável vê o bloco e toca em "Escrever para quem faz seu acompanhamento" para avisar uma reação nova.
- **Objetivo:** que a informação chegue a alguém que vai ler.
- **Comportamento proposto:** o link abre as mensagens do portal, sempre que o bloco aparece.
- **Dificuldade:** o estado "não há quem confira o que chega pelo portal" pode ter a mesma causa que deixa as mensagens sem leitor, como profissional sem vínculo ou equipe sem responsável. O brief esconde o motivo (item 8) e não diz se o canal de mensagens tem destinatário nesse estado. Se não tiver, trocamos um envio que não é conferido por outro envio que não é conferido, só que com aparência de conversa. A mensagem diz "se for uma alergia ou reação nova, avise logo". Isso aumenta o custo de o canal estar vazio.
- **Tipo:** risco plausível que exige teste.
- **Evidência:** hipótese. O brief não traz a regra de destino do link.
- **Impacto:** informação de alergia nova parada sem leitor. É uma jornada essencial de segurança de uso.
- **Sugestão:** sem ampliar escopo, confirmar com teste qual é a condição para o link aparecer. Se mensagens também podem ficar sem destinatário nesse estado, mostrar o link só quando o canal tiver destinatário. Caso contrário, mostrar só "fale na próxima conversa" e o aviso de urgência.
- **Aceite verificável:** teste automatizado com dois estados sintéticos: envio indisponível com mensagens com destinatário (link visível) e envio indisponível com mensagens sem destinatário (link ausente e texto alternativo). Ou então evidência documentada de que os dois estados não podem coexistir.
- **Prioridade:** P1. Depende de confirmar a hipótese; se o teste mostrar que os estados não coexistem, cai para "sem ação".
- **Recomendação:** **AVALIAR**, antes da revisão de segurança e da PR.

### NUX-B2: restrição que chega por mensagem vira transcrição manual no lado profissional
- **Cenário sintético:** a nutricionista atende o filho. A informação de restrição chegou como texto livre em mensagem, não como restrição estruturada.
- **Objetivo:** registrar a restrição no histórico e no plano sem retrabalho e sem erro.
- **Comportamento proposto:** o brief não descreve o lado profissional.
- **Dificuldade (estimativa):** abrir a mensagem, ir até as restrições, cadastrar e voltar para responder. São uns 4 a 6 passos a mais por caso, com risco de esquecer de registrar ou de registrar com outro termo.
- **Tipo:** hipótese de fricção.
- **Evidência:** hipótese a partir do desenho. Não há tela profissional no brief.
- **Impacto:** eficiência e consistência do registro. Não bloqueia esta PR.
- **Sugestão:** para backlog, um atalho seguro na mensagem do paciente do tipo "registrar como restrição", que abre o cadastro já com o texto e exige confirmação do profissional. É mudança de produto e depende de decisão do proprietário.
- **Aceite verificável:** quando houver decisão, um fluxo em que uma mensagem gera um rascunho de restrição, com confirmação explícita e registro de quem confirmou.
- **Prioridade:** P2.
- **Recomendação:** **BACKLOG**.

### NUX-B3: destino dos pendentes antigos quando a situação muda
- **Cenário sintético:** a mãe enviou uma restrição pelo portal quando havia conferência. Depois a situação muda para "sem conferência" e, mais tarde, volta a ter conferência.
- **Objetivo:** que nenhuma informação enviada fique parada para sempre e que o profissional a veja quando houver quem confira.
- **Comportamento proposto:** os pendentes ganham a linha "Isto pode não ser conferido por aqui". O brief não diz se esses itens continuam na fila do profissional nem se aparecem quando a conferência voltar.
- **Dificuldade:** o paciente pode ver a linha, confirmar por mensagem e depois o mesmo item também ser conferido no portal. Ou o item pode nunca aparecer para ninguém. No primeiro caso há duplicidade; no segundo, a informação se perde em silêncio.
- **Tipo:** risco plausível que exige teste.
- **Evidência:** hipótese. O brief só cobre a exibição do lado do paciente.
- **Impacto:** fechamento e rastreabilidade do registro.
- **Sugestão:** confirmar, sem mudar comportamento, que os itens continuam na fila de conferência existente quando ela voltar a existir. Também que a linha some quando o envio fica disponível de novo. O item 6 do brief sugere isso, mas só fala de troca de pessoa.
- **Aceite verificável:** teste em que, com a mesma pessoa, o estado muda de "sem conferência" para "com conferência" e a linha desaparece dos pendentes. Mais a evidência de que o item continua conferível do lado profissional.
- **Prioridade:** P2.
- **Recomendação:** **AVALIAR**. Se já estiver coberto, basta anexar a evidência na PR.

### NUX-B4: o "pode" na linha dos pendentes é ambíguo
- **Cenário sintético:** a mãe olha uma restrição pendente e lê "Isto pode não ser conferido por aqui. Confirme com quem faz seu acompanhamento."
- **Objetivo:** entender o que fazer, sem se alarmar e sem ignorar o aviso.
- **Comportamento proposto:** a frase do item 3, que ainda é provisória.
- **Dificuldade:** "pode não ser" dá margem para "talvez seja, então espero". O risco da etapa A era justamente a espera passiva. Ao mesmo tempo, o tom não me parece alarmante. É uma linha curta e sem cor de erro, pelo que o brief descreve.
- **Tipo:** hipótese de fricção / sugestão de melhoria de texto.
- **Evidência:** hipótese. Não houve teste com pessoas.
- **Impacto:** clareza. Resolve parcialmente a pergunta 2.
- **Sugestão (texto para o proprietário decidir):** "Ainda não foi conferido. Para ter certeza, confirme com quem faz seu acompanhamento." O texto é factual e não depende do motivo.
- **Aceite verificável:** decisão do proprietário registrada sobre o texto final e testes de exibição atualizados.
- **Prioridade:** P2.
- **Recomendação:** **AVALIAR**. Não bloqueia: é texto provisório que já aguarda o proprietário.

### NUX-B5: mensagem de falha ao enviar no celular
- **Cenário sintético:** com o formulário aberto no celular, a situação muda. A pessoa toca em enviar e vê a mensagem do item 7.
- **Objetivo:** não perder o que escreveu e saber o que fazer depois.
- **Comportamento proposto:** "Não foi possível enviar agora. O que você escreveu continua abaixo, se quiser copiar. Depois, recarregue a página para ver a situação atual."
- **Dificuldade:** para quem tem pouca familiaridade com tecnologia, "recarregue a página" e "copiar" no celular são passos pouco naturais. Depois de recarregar, o campo some, e a pessoa pode perder o texto se não copiou. A mensagem não diz para onde levar o texto copiado.
- **Tipo:** hipótese de fricção.
- **Evidência:** hipótese a partir do texto. Não observei a tela.
- **Impacto:** clareza. Resolve a pergunta 3: a mensagem é compreensível, mas o próximo passo fica incompleto.
- **Sugestão:** incluir o destino, reaproveitando o canal que já existe, sem ampliar escopo. Por exemplo: "…se quiser copiar e enviar para quem faz seu acompanhamento. Depois, atualize a página." Se NUX-B1 confirmar o canal, o link de mensagens pode aparecer também aqui.
- **Aceite verificável:** texto decidido pelo proprietário e teste em que, depois da falha, o texto continua no campo e a orientação de destino aparece.
- **Prioridade:** P3.
- **Recomendação:** **AVALIAR**, junto com os textos provisórios.

### NUX-B6: posição e tom do bloco "Envio pelo portal"
- **Cenário sintético:** o responsável abre as restrições do filho e vê o bloco em fundo de alerta claro no lugar do botão.
- **Objetivo:** entender na hora que não dá para enviar ali e o que fazer.
- **Comportamento proposto:** o bloco do item 2: orientação, aviso de urgência (que já existia) e link.
- **Avaliação:** a posição no lugar do botão é adequada, porque a pessoa encontra a resposta onde procuraria a ação. O texto é acionável e diz duas saídas. O fundo de alerta claro parece proporcional. A urgência em segundo lugar está coerente, porque o primeiro parágrafo já diz "avise logo" para alergia nova. Não vejo motivo para reordenar.
- **Tipo:** preferência estética / sem defeito.
- **Evidência:** texto do brief. Não vi o contraste nem o layout.
- **Impacto:** baixo.
- **Sugestão:** nenhuma mudança. A validação clínica de "avise logo" segue no ATV-1/ATV-7, fora desta revisão.
- **Aceite verificável:** N/A.
- **Prioridade:** P3.
- **Recomendação:** **APROVAR** a proposta de posição e estrutura. O texto continua provisório.

### NUX-B7: mais mensagens do tipo "o portal não funciona"
- **Cenário sintético:** uma equipe de clínica com vários pacientes nesse estado.
- **Objetivo:** atender sem sobrecarga.
- **Comportamento proposto:** o motivo não aparece (item 8).
- **Dificuldade:** pacientes podem escrever perguntando por que não conseguem enviar, e a equipe pode não saber que aquele paciente está nesse estado.
- **Tipo:** hipótese de fricção.
- **Evidência:** hipótese.
- **Impacto:** carga operacional baixa a moderada. Esconder o motivo do paciente é correto.
- **Sugestão:** para backlog, mostrar do lado profissional ou da administração quais pacientes estão sem conferência pelo portal, para a equipe corrigir a configuração. É decisão de produto.
- **Aceite verificável:** quando houver decisão.
- **Prioridade:** P3.
- **Recomendação:** **BACKLOG**.

## 5. Oportunidades de produtividade (backlog, sem autorizar escopo)

- Transformar uma mensagem do paciente em rascunho de restrição, com confirmação do profissional (NUX-B2).
- Indicador interno de pacientes sem conferência pelo portal (NUX-B7).
- Na próxima etapa C, anexar capturas desktop e celular dos estados mãe e filho e da falha ao enviar, para trocar hipóteses por evidência observada.

## 6. Respostas às perguntas do brief

1. **O bloco é claro, acionável e bem posicionado?** Sim, como proposta (NUX-B6), e a posição no lugar do botão é adequada. A condição é confirmar que o link de mensagens leva a um canal com leitor nesse mesmo estado (NUX-B1).
2. **A linha dos pendentes resolve o risco sem alarmar?** Resolve em boa parte e não parece alarmante. O "pode" deixa margem para espera passiva; sugiro um texto mais factual (NUX-B4). Também é preciso confirmar o que acontece com os pendentes quando a situação muda (NUX-B3).
3. **A mensagem de falha é compreensível?** É compreensível. Falta dizer para onde levar o texto copiado, e "recarregue" pode confundir algumas pessoas (NUX-B5, P3).
4. **Falta algo que impeça a revisão de segurança e a PR, sem ampliar escopo?** Só a verificação do NUX-B1, que é teste ou evidência e não funcionalidade nova. NUX-B3 deve ter evidência anexada na PR. O resto é texto provisório que já aguarda o proprietário, ou backlog.

## 7. Conclusão

A proposta resolve os pontos P1 da etapa A pelo lado do paciente: esconde em vez de desabilitar, marca os pendentes, segue a pessoa certa na troca e preserva o texto. Não encontrei defeito comprovado, porque não houve tela observada. Recomendo **AVALIAR** NUX-B1 antes de seguir: é um risco plausível P1 que exige um teste de destino do link. Também recomendo anexar evidência para NUX-B3. Os ajustes de texto NUX-B4 e NUX-B5 ficam com o proprietário. NUX-B2 e NUX-B7 vão para **BACKLOG**. Esta avaliação não aprova merge, PR, flags nem gates. Também não substitui a validação clínica de "avise logo", a revisão R4 nem o teste com pessoas reais.

