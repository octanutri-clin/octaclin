<!-- Transcrição literal do parecer do subagente (papel octaclin-paciente-ux). Não editado. -->

# Relatório PUX — FOOD06 P3-11, etapa B (perspectiva do paciente)

## 1. Contexto e limitações

- **Persona:** `octaclin-paciente-ux`, paciente brasileiro fictício que usa sobretudo o celular. Os cenários são separados por perfil: iniciante, pouca familiaridade com tecnologia, usuário experiente, pouca familiaridade com termos de nutrição, consulta rápida, teclado ou leitor de tela e dificuldade de leitura.
- **Etapa:** B (primeira interface utilizável). A base informada é a branch `claude/food06-p3-11-portal-sem-concessao` sobre `main` `41959836`. Não verifiquei esse commit; ele vem do brief.
- **Entradas recebidas:** só o papel TOML e o `brief.md`. Não li código, relatório da etapa A, parecer da outra persona nem qualquer outro arquivo.
- **Modalidade:** **simulação sequencial feita só a partir do texto do brief.** Não houve captura de tela, interação real, teste visual, leitor de tela nem pessoa real. A frase do brief "os testes de navegador comprovam" está registrada como afirmação do coordenador, e eu não a verifiquei. Um axe WCAG 2.2 AA sem falhas não prova que a leitura com leitor de tela seja compreensível.
- **Independência:** fui executado como **subagente do mesmo modelo** que o agente principal. **A revisão não é independente.**
- **Escopo:** isto **não é validação clínica, jurídica ou normativa, não é pesquisa com pessoas e não substitui a revisão R4/segurança.** A frase "avise logo" depende de validação clínica (ATV-1/ATV-7), e os textos dos itens 2, 3 e 7 dependem do proprietário.
- **Dados:** os cenários são sintéticos ("mãe/filho", "Ana", `{nome}`). Não encontrei PII/PHI nem segredo no brief.
- Quando falo em número de passos, são **estimativas** e estão marcadas assim.

## 2. Pontos positivos

1. **Esconder em vez de desabilitar.** O paciente não toca num botão que não faz nada nem fica sem saber por que ele está cinza. Isso reduz a frustração de quem tem pouca familiaridade com tecnologia.
2. **A mensagem diz o que fazer, não só o que não dá.** O texto traz uma ação concreta ("escreva para quem faz seu acompanhamento ou fale na próxima conversa") e um link de verdade, que usa um canal já existente (PUX-A3).
3. **O aviso de urgência continua visível** no estado sem envio, com exemplos concretos ("falta de ar ou inchaço na boca ou na garganta") e o número 192 (SAMU).
4. **Linguagem sem culpa e sem jargão.** Nada fala em permissão, clínica, configuração ou "conferência" técnica (item 8). Não aparece termo de engenharia.
5. **A linha nos pendentes vai só onde é necessária.** Itens confirmados e pedidos respondidos não ganham a linha, o que evita poluir a tela (respeita PUX-A1).
6. **A troca de pessoa acompanha a seleção nos dois sentidos**, e o cabeçalho "Restrições alimentares de {nome}" reduz o risco de o responsável confundir de quem é a informação.
7. **O texto não se perde ao falhar o envio** (item 7) e nada é gravado no aparelho, o que é proporcional à privacidade.
8. Com o envio disponível nada muda (Ana, cenário 4), ou seja, não há regressão para quem já usa.

## 3. Dificuldades e riscos (visão geral)

- O maior ponto aberto é um possível **paradoxo de canal**. O bloco diz que "não é possível enviar informações por aqui" e, logo abaixo, oferece um link para as **mensagens do portal**. O paciente pode perguntar: "as mensagens também são do portal; alguém lê?". Se o estado "sem ninguém para conferir" valer também para as mensagens, o link leva a outro beco sem saída, justamente para quem tem uma alergia nova.
- "Avise logo" não diz **como** nem **para quem**, a não ser pelo link vizinho.
- A linha "Isto pode não ser conferido por aqui" é cuidadosa, mas a palavra "pode" deixa margem para a pessoa esperar e não fazer nada. Ela também pode contradizer um eventual rótulo de status como "Aguardando análise".
- A mensagem de falha pede para "recarregar a página" sem avisar que, ao recarregar, o texto some.

## 4. Achados estruturados

### PUX-B1 — O link "Escrever para quem faz seu acompanhamento" pode levar a um canal que também ninguém confere
- **Cenário sintético:** uma paciente com pouca familiaridade com tecnologia lê "não é possível enviar informações por aqui", toca em "Escrever para quem faz seu acompanhamento", cai nas mensagens do portal e relata uma reação nova a um alimento.
- **Objetivo:** fazer a informação chegar a um profissional.
- **Comportamento proposto (brief):** o link abre as mensagens do portal. O brief não diz se essas mensagens são lidas quando o backend indica que ninguém confere o que chega pelo portal.
- **Dificuldade:** para o paciente, "por aqui" e "mensagens do portal" são o mesmo lugar. Se as mensagens também não forem lidas, a orientação vira um beco sem saída. Se forem lidas, o bloco parece se contradizer ("não dá para enviar por aqui… escreva por aqui").
- **Tipo:** risco plausível que exige teste e confirmação do produto.
- **Evidência:** hipótese tirada do texto do item 2. O brief não informa o estado do canal de mensagens nesse cenário.
- **Impacto:** jornada essencial de comunicar uma restrição ou reação. Pode atrasar uma informação relevante.
- **Sugestão:**
  - Confirmar, com evidência de engenharia, que as mensagens chegam a alguém nesse mesmo estado.
  - Se chegam, diferenciar o texto. Por exemplo: "No momento, não é possível registrar restrições por este formulário. Para informar uma restrição ou pedir correção, envie uma mensagem para quem faz seu acompanhamento ou fale na próxima conversa."
  - Se não chegam, não mostrar o link e orientar só para a próxima conversa e para o contato direto (o proprietário decide o canal).
- **Aceite verificável:** um teste ou caso documentado mostra que, com o estado "sem conferência" ativo, (a) o link aparece apenas se o canal de mensagens tem destinatário e (b) o texto não usa "por aqui" em sentido ambíguo com o link.
- **Prioridade:** **P1**, condicionada à resposta. Se ficar confirmado que as mensagens são lidas, cai para P2 (só ajuste de texto).

### PUX-B2 — "Avise logo" não diz como avisar
- **Cenário sintético:** um paciente em consulta rápida no mercado percebe coceira depois de um alimento novo e lê "Se for uma alergia ou reação nova, avise logo."
- **Objetivo:** saber o que fazer agora.
- **Comportamento proposto:** a frase fica no bloco, seguida do aviso de urgência e do link.
- **Dificuldade:** "avise logo" não tem um canal explícito e fica entre a próxima conversa (demorada) e a urgência (192). A pessoa pode concluir que precisa esperar a consulta.
- **Tipo:** hipótese de fricção.
- **Evidência:** texto do item 2, ainda pendente de validação clínica (ATV-1/ATV-7).
- **Impacto:** clareza num momento sensível. Não é P0, porque o aviso de urgência continua presente.
- **Sugestão:** ligar a frase a uma ação, depois da decisão de PUX-B1. Por exemplo: "Se for uma alergia ou reação nova, avise quem faz seu acompanhamento o quanto antes, sem esperar a próxima conversa." O texto final segue a validação clínica; não estou propondo conduta clínica.
- **Aceite verificável:** o texto aprovado nomeia o canal (ou remete explicitamente ao link) e o revisor clínico registra o aceite.
- **Prioridade:** P2.

### PUX-B3 — A palavra "pode" na linha dos pendentes deixa margem para esperar
- **Cenário sintético:** um paciente iniciante vê três itens enviados há semanas, cada um com "Isto pode não ser conferido por aqui. Confirme com quem faz seu acompanhamento."
- **Objetivo:** entender se alguém vai olhar.
- **Comportamento proposto:** a linha aparece em cada pendente e em cada pedido aberto.
- **Dificuldade:** "pode não ser" soa como possibilidade remota, e a pessoa pode decidir esperar. Se o item também mostrar um status como "Aguardando análise" (o brief não diz), as duas mensagens se contradizem.
- **Tipo:** risco plausível que exige teste. A coexistência com o rótulo de status não foi informada.
- **Evidência:** item 3 do brief.
- **Impacto:** é o risco central que a P3-11 quer resolver: achar que alguém vai analisar.
- **Sugestão:**
  - Formulação mais direta e sem alarme. Por exemplo: "Ainda não foi conferido. Para garantir, confirme com quem faz seu acompanhamento."
  - Se houver rótulo de status do tipo "Aguardando análise", trocá-lo ou neutralizá-lo nesse estado.
  - Para responsável, usar a variante "…com quem faz o acompanhamento de {nome}". O brief não confirma se a linha dos pendentes tem essa variante.
- **Aceite verificável:** um teste mostra que, no estado "sem conferência", nenhum pendente exibe ao mesmo tempo um rótulo que prometa análise e a linha de aviso. A variante para responsável aparece quando a pessoa selecionada não é o próprio usuário.
- **Prioridade:** P2. Na minha leitura, a linha **reduz** o risco de PUX-A1, mas não o elimina.

### PUX-B4 — A linha repetida em muitos itens pode virar ruído, sobretudo no leitor de tela
- **Cenário sintético:** um usuário de leitor de tela percorre uma lista com cinco pedidos abertos.
- **Comportamento proposto:** a mesma frase se repete em cada item.
- **Dificuldade:** a repetição é longa no leitor de tela e visualmente cansativa. Ainda assim, a linha por item é útil para quem olha um item isolado.
- **Tipo:** hipótese de fricção. Não houve teste com leitor de tela.
- **Impacto:** acessibilidade e eficiência.
- **Sugestão:** manter a linha por item, mas curta (ver PUX-B3). Uma alternativa é um aviso único acima da lista mais um marcador curto por item ("Não conferido por aqui"), ligado ao aviso por `aria-describedby`. A escolha fica com o proprietário. Não proponho remover a linha por item.
- **Aceite verificável:** uma leitura manual com leitor de tela (registrada como evidência real na etapa C) mostra que cada item comunica o aviso sem frases redundantes longas.
- **Prioridade:** P3.

### PUX-B5 — A mensagem de falha não avisa que recarregar apaga o texto e supõe que a pessoa saiba recarregar
- **Cenário sintético:** uma paciente com pouca familiaridade com tecnologia, no celular, escreveu um texto longo e vê "Não foi possível enviar agora. O que você escreveu continua abaixo, se quiser copiar. Depois, recarregue a página para ver a situação atual."
- **Objetivo:** não perder o que escreveu e entender o que aconteceu.
- **Comportamento proposto:** o texto fica no campo, nada é gravado e a mensagem pede para recarregar.
- **Dificuldade:**
  - (a) A mensagem não diz que, ao recarregar, o texto **será apagado**. Ela recarrega e perde tudo.
  - (b) "Recarregue a página" é vago no celular, principalmente em app instalado (PWA), onde talvez não exista um botão de recarregar visível.
  - (c) Copiar texto longo no celular é difícil para essa persona.
  - (d) "Agora" sugere tentar de novo, o que pode gerar repetição de tentativas.
- **Tipo:** hipótese de fricção, com risco plausível de perda do texto.
- **Impacto:** clareza e autonomia. A informação de saúde que a pessoa queria passar pode se perder.
- **Sugestão de texto:** "Não foi possível enviar. Seu texto continua abaixo. Se quiser guardar, copie antes de continuar, porque ele será apagado ao atualizar a página. Depois, atualize a página para ver o que mudou."
  - Opcionalmente, um botão "Copiar texto" e um botão "Atualizar página". Isso amplia levemente a interface, então a decisão é do proprietário.
- **Aceite verificável:**
  - O texto aprovado menciona que o conteúdo some ao atualizar.
  - Um teste confirma que o texto continua no campo depois da falha e que nada é persistido no aparelho.
  - Se houver botão de atualizar, ele é alcançável por teclado e tem nome acessível.
- **Prioridade:** P2.

### PUX-B6 — Fundo de alerta e forma de anúncio do bloco "Envio pelo portal"
- **Cenário sintético:** uma paciente ansiosa abre o portal e vê um bloco amarelo ou laranja onde antes havia um botão. Um usuário de leitor de tela carrega a página.
- **Comportamento proposto:** bloco em "fundo de alerta claro", no lugar do botão, com título "Envio pelo portal".
- **Dificuldade:**
  - A cor de alerta somada ao aviso de urgência no mesmo bloco pode sugerir que "algo está errado comigo".
  - Se o bloco for uma região viva assertiva (`role="alert"`), o leitor de tela o anuncia ao abrir a página, o que é alarmante. O brief não informa a semântica.
- **Tipo:** risco plausível que exige teste (semântica) e preferência estética (tom da cor).
- **Impacto:** ansiedade e acessibilidade. Não compromete a jornada.
- **Sugestão:**
  - Usar tom informativo, e não de erro.
  - Não usar `role="alert"` para um estado estático de carregamento. Reservar alerta ou região viva para a falha do item 7.
  - Manter o aviso de urgência visualmente separado (por exemplo, como último parágrafo com o 192 em destaque), para que não pareça que a urgência é consequência do bloqueio.
- **Aceite verificável:** um teste mostra que o bloco não tem `role="alert"` nem `aria-live="assertive"` no carregamento e que a mensagem do item 7 é anunciada ao falhar.
- **Prioridade:** P3 para a cor (preferência) e P2 para a semântica.

### PUX-B7 — Posicionamento no lugar do botão (pergunta 1)
- **Cenário sintético:** um usuário experiente procura "Informar uma restrição" onde sempre esteve.
- **Comportamento proposto:** o bloco ocupa o lugar do botão.
- **Avaliação:** a posição é **adequada**. A pessoa encontra a explicação onde procuraria a ação. Para "Pedir correção ou remoção", que também some, o brief não diz se aparece algo onde esse botão ficava. Se o botão estava longe do bloco (por exemplo, em cada item), a pessoa que procura corrigir algo talvez não veja o bloco.
- **Tipo:** hipótese de fricção.
- **Sugestão:** confirmar que, no layout de celular, o bloco aparece antes da lista ou perto do lugar onde ficava "Pedir correção ou remoção". O bloco já menciona "pedir uma correção", o que ajuda.
- **Aceite verificável:** um caso de teste em viewport de celular confirma que o bloco fica visível sem rolagem excessiva a partir de onde ficavam os dois botões. É uma estimativa e precisa de evidência real.
- **Prioridade:** P3.

## 5. Respostas às perguntas do brief

**1. O bloco do item 2 é claro e acionável, sem assustar? Está bem posicionado?**
É majoritariamente claro e acionável, e a posição no lugar do botão é boa (PUX-B7). Há duas ressalvas:
- a possível contradição entre "não é possível enviar por aqui" e o link para as mensagens do portal (PUX-B1, P1 condicional);
- "avise logo" sem canal explícito (PUX-B2).

Não assusta pelo texto. O tom visual de alerta e a semântica podem assustar (PUX-B6).

**2. A linha dos pendentes resolve o risco de a pessoa achar que alguém vai analisar? Tem efeito ruim?**
Reduz bastante, mas o "pode" e um eventual rótulo "aguardando análise" mantêm uma ambiguidade residual (PUX-B3). Não vejo alarme relevante no texto. O efeito colateral provável é repetição e ruído em listas longas e no leitor de tela (PUX-B4, P3).

**3. A mensagem do item 7 é compreensível para quem não entende de tecnologia?**
Em parte. "O que você escreveu continua abaixo" é ótimo. Faltam dois pontos: avisar que recarregar apaga o texto e dizer de forma acessível como "atualizar" no celular ou no app (PUX-B5, P2).

**4. Falta algo que impeça seguir para a revisão de segurança e a PR, sem ampliar escopo?**
Do ponto de vista do paciente, **um item deve ser esclarecido antes**: PUX-B1, ou seja, se as mensagens do portal são lidas nesse estado. É uma confirmação de fato, não um escopo novo. Os demais achados são ajustes de texto ou semântica que cabem nos textos provisórios que já aguardam o proprietário e podem seguir em paralelo. Isso não é aprovação de merge, deploy nem gate.

## 6. Oportunidades (sem ampliar escopo)

- Reaproveitar o texto aprovado do bloco também como ajuda curta no topo das mensagens, quando elas forem o destino do link. Só se PUX-B1 confirmar que as mensagens são lidas.
- Na etapa C, registrar evidência real: capturas no celular, navegação por teclado e uma leitura com leitor de tela do bloco, dos pendentes e da falha. Hoje nada disso foi observado por mim.

## 7. Perguntas de produto realmente necessárias

1. No estado "sem ninguém para conferir pelo portal", **as mensagens do portal chegam a alguém?** (Bloqueia PUX-B1.)
2. Os itens pendentes mostram algum rótulo de status, como "Aguardando análise", junto com a nova linha? (PUX-B3.)
3. A linha dos pendentes tem a variante para responsável ("…acompanhamento de {nome}")? (PUX-B3.)

## 8. Conclusão proporcional

| ID | Prioridade | Recomendação |
|---|---|---|
| PUX-B1 | P1 (condicional) | **AVALIAR**: confirmar o canal de mensagens antes da PR; ajustar texto/link conforme a resposta |
| PUX-B2 | P2 | **AVALIAR**: junto com a validação clínica |
| PUX-B3 | P2 | **AVALIAR**: ajuste de texto e checagem do rótulo de status |
| PUX-B4 | P3 | **BACKLOG** |
| PUX-B5 | P2 | **AVALIAR**: ajuste de texto; botões ficam a critério do proprietário |
| PUX-B6 | P2 (semântica) / P3 (cor) | **AVALIAR** a semântica; cor em **BACKLOG** |
| PUX-B7 | P3 | **BACKLOG**: confirmar na etapa C com captura real |

Na perspectiva simulada do paciente, a etapa B segue bem a direção da etapa A: esconde em vez de desabilitar, orienta para um canal existente, mantém a urgência visível, avisa nos pendentes e preserva o texto após a falha. **Não encontrei P0.** O ponto que merece confirmação antes da PR é PUX-B1. Os demais são refinamentos de texto e semântica compatíveis com os textos provisórios.

Esta avaliação é uma simulação, feita sem tela e sem pessoas reais, por um subagente do mesmo modelo, portanto não independente. Ela não é validação clínica nem revisão R4.

