# Consolidado — FOOD06 P3-11, etapa B (portal sem ninguém para conferir)

- **Modalidade:** dois subagentes do runtime desta sessão, um por papel (`octaclin-paciente-ux`, `octaclin-nutricionista-ux`),
  lendo só o papel e o `brief.md`. Mesmo modelo do coordenador: **não independentes**. Sem tela e sem pessoas (o brief descreve
  o que os testes de navegador comprovam). Não é validação clínica, jurídica nem R4.
- **Pareceres:** `paciente.md` e `nutricionista.md` (transcrição literal). Sem P0.

| ID | Prioridade | Achado | Destino | Como ficou |
| --- | --- | --- | --- | --- |
| PUX-B1 / NUX-B1 | P1 condicional | O link de mensagens pode levar a um canal que ninguém lê; "não dá por aqui… escreva por aqui" se contradiz | AVALIAR → **verificado no código** e texto ajustado | A fila de mensagens do portal vai ao profissional responsável, e quem não tem cadastro de profissional (ex.: administração da clínica) vê a fila toda (`servico-conversa-portal-paciente.ts:138-142`); não depende da concessão `restricoes.confirmar`. Cai para P2: o aviso diz "por esta área", não "por aqui". Limite: com o responsável arquivado ou inativo, a fila fica com a administração da clínica |
| PUX-B2 | P2 | "Avise logo" não diz como | AVALIAR → aplicado (provisório) | "Se for uma alergia ou reação nova, escreva o quanto antes, sem esperar a próxima conversa." Validação clínica pendente (ATV-1/ATV-7) |
| PUX-B3 / NUX-B4 | P2 | "Pode não ser conferido" deixa margem para esperar; rótulos de status prometem análise | AVALIAR → aplicado (provisório) | "Ainda não foi conferido. Para ter certeza, confirme com quem faz seu acompanhamento." (variante para responsável). Com o envio indisponível, o selo "ainda será conferida" e o apoio "continua valendo até conferir" deixam de aparecer nos pendentes (teste Playwright) |
| PUX-B5 / NUX-B5 | P2/P3 | A falha ao enviar não avisa que atualizar apaga o texto, nem para onde levá-lo | AVALIAR → aplicado (provisório) | "…Se quiser guardar, copie antes de atualizar a página, porque ao atualizar o texto some, e envie para quem faz seu acompanhamento…" Botões "Copiar" e "Atualizar": BACKLOG |
| PUX-B6 | P2 (semântica) / P3 (cor) | O bloco não deve ser anunciado como alerta ao carregar | AVALIAR → verificado | `role="note"`, sem `aria-live` (teste); a falha de envio continua `role="alert"`. Cor: BACKLOG |
| NUX-B3 | P2 | O que acontece com pendentes quando a concessão volta | AVALIAR → evidência | Os itens continuam no banco como pendentes; quando o responsável volta a ter a concessão, aparecem na aba e na lista "Restrições do portal" (regra Q6 e P3-9, sem mudança), e a nota some porque depende de `envioDisponivel` |
| NUX-B6 / PUX-B7 | P3 | Posição do bloco no lugar do botão | APROVAR | Sem mudança; captura no celular fica para a etapa C |
| PUX-B4 | P3 | Nota repetida em listas longas | BACKLOG | — |
| NUX-B2 | P2 | Restrição por mensagem vira transcrição manual | BACKLOG | Mudança de produto |
| NUX-B7 | P3 | Equipe não sabe quais pacientes estão sem conferência | BACKLOG | Junto com o aviso à clínica (NUX-A6) |
