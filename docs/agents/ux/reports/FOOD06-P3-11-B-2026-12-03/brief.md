# Brief — FOOD06 P3-11, etapa B: primeira interface utilizável do portal sem ninguém para conferir

- **Etapa:** B (interface implementada na branch `claude/food06-p3-11-portal-sem-concessao`, sobre `main` `41959836`). Flags
  desligadas; ninguém real usou. Cenários sintéticos. Sem capturas: o texto abaixo descreve o que os testes de navegador
  (desktop e celular, axe WCAG 2.2 AA) comprovam na tela.
- **Origem:** NUX-B2 da P3-9; etapa A em `docs/agents/ux/reports/FOOD06-P3-11-A-2026-12-03/`.

## O que mudou desde a etapa A

Quando o backend diz que não há quem confira o que chega pelo portal para aquela pessoa:

1. Somem "Informar uma restrição" e "Pedir correção ou remoção" (NUX-A5/PUX: esconder, não desabilitar).
2. No lugar de "Informar uma restrição" aparece um bloco "Envio pelo portal", em fundo de alerta claro, com três partes:
   - "No momento, não é possível enviar informações por aqui. Para informar uma restrição ou pedir uma correção, escreva para
     quem faz seu acompanhamento ou fale na próxima conversa. Se for uma alergia ou reação nova, avise logo." (NUX-A4/PUX-A5)
   - o aviso de urgência já existente ("Se você tiver uma reação forte agora, como falta de ar ou inchaço na boca ou na
     garganta, procure atendimento de urgência ou ligue 192 (SAMU).");
   - o link "Escrever para quem faz seu acompanhamento", que abre as mensagens do portal (PUX-A3: canal que já existe).
   Para quem acompanha como responsável: "…enviar informações sobre {nome} por aqui… escreva para quem faz o acompanhamento de
   {nome}…".
3. **Pendentes (PUX-A1/NUX-A1, P1):** cada informação enviada pelo portal que ainda espera conferência e cada pedido em aberto
   ganham a linha "Isto pode não ser conferido por aqui. Confirme com quem faz seu acompanhamento." Itens já confirmados e
   pedidos já respondidos não ganham a linha.
4. Cancelar um pedido continua funcionando, com a mesma confirmação de antes.
5. O aviso de "muitos pedidos aguardando análise" não aparece nesse estado.
6. **Troca de pessoa (NUX-A3/PUX-A4):** com mãe (envio disponível) e filho (indisponível), o aviso, os botões e as linhas de
   pendente seguem a pessoa selecionada nos dois sentidos; o cabeçalho diz "Restrições alimentares de {nome}".
7. **Falha ao enviar (PUX-A2/NUX-A2):** se a situação muda com o formulário aberto, ao enviar aparece "Não foi possível enviar
   agora. O que você escreveu continua abaixo, se quiser copiar. Depois, recarregue a página para ver a situação atual." O
   texto continua no campo; nada é gravado no aparelho.
8. Nada diz o motivo (permissão, clínica, profissional, configuração).

Com o envio disponível, nada muda (Ana, cenário 4).

## Textos provisórios

Os textos dos itens 2, 3 e 7 aguardam o proprietário; "avise logo" aguarda validação clínica (ATV-1/ATV-7).

## Perguntas aos revisores

1. O bloco do item 2 é claro e acionável, sem assustar? Está bem posicionado no lugar do botão?
2. A linha dos pendentes (item 3) resolve o risco de a pessoa achar que alguém vai analisar? Algum efeito ruim (alarme)?
3. A mensagem do item 7 é compreensível para quem não entende de tecnologia?
4. Falta algo que impeça seguir para a revisão de segurança e a PR, sem ampliar escopo?
