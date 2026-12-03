# PUX — persona paciente, FOOD06 P3, etapa C final

Transcrição da saída do subagente (papel `octaclin-paciente-ux`), com ajustes de formatação só. O conteúdo é do revisor; a análise
do coordenador está no `consolidado.md`.

## 1. Contexto e limitações

- Etapa C (fechamento da P3, consolidada na P3-7); também serve de D para a P4. Versão `main` em `dd6547cc`.
- Entradas: só o brief sintético e o papel. Modalidade: somente brief textual, sem tela. Sem visual, sem leitor de tela, sem
  paciente real. Playwright, axe e teclado vêm do brief e não foram verificados pelo revisor: provam conformidade automatizada, não
  compreensão.
- Personas: Júlia (conta própria) e Marcos (responsável por Dona Lia e Theo, usa leitor de tela), com iniciante, baixa
  familiaridade tecnológica, consulta rápida no celular, pouca familiaridade com termos de nutrição e leitor de tela considerados
  separadamente.
- Avaliação independente da outra persona. Revisor fictício; não é validação clínica, jurídica nem R4. Textos clínicos dependem do
  ATV-1. Decisões do proprietário e BACKLOG do brief não reabertos. Nenhum PII/PHI ou segredo no brief.

## 2. Pontos positivos

- Linguagem acolhedora, sem culpa; "quem faz seu acompanhamento" consistente.
- Vazio honesto ("Isso não quer dizer que você não tenha restrições"), sem falsa segurança.
- "Não muda o plano automaticamente" repetido no topo, no convite e no sucesso.
- "A informação atual continua valendo até…" diz o que vale enquanto o pedido espera.
- Cancelar com foco em "Não, manter pedido" e verbos completos.
- Cinco tipos com ajuda; "Não sei dizer" tira o peso de classificar. Exemplo do alimento concreto.
- Estados do pedido distintos e humanos; "Hoje na sua lista" fecha o ciclo "pedi, responderam, como ficou".
- Resultado incerto com repetição segura ou descarte.
- Sem gravidade e sem termos de engenharia no portal.
- Pedido de outro responsável sem botão de cancelar.

## 3. Dúvidas prováveis

- "Aparece 'Revisada…'. Foi aceita ou não?" (PUX-C3)
- "Responderam que atualizaram, mas o selo diz 'ainda será conferido'." (decisão do proprietário; ATV-7; caso de correção parada em
  PUX-C2)
- "Escolhi 'Não sei dizer'. Por que aparece em 'Outras condições'?" (PUX-C4)
- Marcos: "Foi para a minha mãe ou para o Theo?" (PUX-C1); "O Theo sumiu do meu portal." (PUX-C5)
- "Vou ser avisado quando responderem?" (BACKLOG, não reaberto)

## 4. Achados

### PUX-C1 — Nome da pessoa no formulário e no sucesso para o responsável (P2, AVALIAR)

- Cenário: Marcos troca para Theo e abre "Informar uma restrição", com leitor de tela.
- Comportamento (pelo brief): nome na abertura e em "Mostrando as informações de {nome}"; formulário, sucesso e diálogos de corrigir
  e remover sem o nome, pelo que o brief mostra.
- Dificuldade: quem chega ao formulário pelo leitor de tela ou volta depois de uma interrupção perde o contexto.
- Tipo: risco plausível que exige teste; pode já estar coberto no código. Impacto: registro na pessoa errada (atenuado pela
  conferência do profissional).
- Sugestão: título do formulário e dos diálogos e mensagem de sucesso com o nome; só apresentação.
- Aceite: nas três ações, com perfil de responsável, título acessível e sucesso contêm o nome; teste e2e com troca de pessoa.
- P2 (P1 se nenhum ponto do fluxo identificar a pessoa).

### PUX-C2 — "Atualizada" com a correção em três passos incompleta (P2, AVALIAR)

- Cenário: Júlia pede correção de "leite: alergia" para intolerância; o profissional registra a nova (passo 1), não confirma nem
  inativa a anterior e responde "Alterei a restrição".
- Comportamento: o portal mostraria "revisada e atualizada" e "Hoje na sua lista" com a alergia antiga valendo e a nova "ainda
  será conferida"; não se sabe qual item "Hoje na sua lista" aponta.
- Tipo: risco plausível que exige teste; não reabre a decisão do selo. Impacto: o paciente não sabe o que vale.
- Sugestão: a ajuda de coerência avisa correção incompleta antes de "Alterei"; regra determinística e documentada para "Hoje na sua
  lista".
- Aceite: teste com correção parada nos passos 1 e 2 seguida de "Alterei": aviso ao profissional e estado único previsível no portal.

### PUX-C3 — Selo de item rejeitado não diz se a informação foi aceita (P2, AVALIAR)

- Cenário: Júlia informa "camarão — alergia"; o profissional rejeita; por 30 dias aparece "Revisada por quem faz seu
  acompanhamento. Se tiver dúvida, converse na próxima consulta."
- Dificuldade: "revisada" pode ser lido como "aprovada"; o item talvez fique no grupo "Alergias".
- Tipo: hipótese de fricção com risco plausível. Impacto: falsa crença de que a restrição está registrada.
- Sugestão: "…e não foi incluída na sua lista…" e separação visual do item rejeitado; texto passa pelo ATV-1.
- Aceite: no ATV-7, a maioria responde certo "essa alergia está registrada?"; texto do rejeitado diferente de "registrada" e sem
  depender só de cor. Se o texto já foi decidido pelo proprietário, vira observação no ATV-7.

### PUX-C4 — "Não sei dizer" aparece como "Outras condições" (P3, AVALIAR)

- O profissional vê "Tipo não informado pelo paciente"; o portal provavelmente mostra o item em "Outras condições", e a pessoa pode
  achar que alguém classificou por ela.
- Sugestão: linha curta "Você não sabia o tipo; quem faz seu acompanhamento vai conferir". Aceite: teste de componente com a marca.

### PUX-C5 — Responsável perde o acesso sem explicação (P3, AVALIAR)

- Theo some do seletor (ou o seletor some) sem mensagem; difícil de perceber com leitor de tela.
- Sugestão mínima: o diálogo de remoção do responsável orienta o profissional a combinar o aviso, como já acontece na inativação.
  Mensagem no portal é decisão do proprietário e não pode revelar dados de quem saiu.
- Aceite: orientação no diálogo; e2e confirma que o portal de Marcos não mostra nada de Theo e continua utilizável.

### PUX-C6 — Pedido aberto de remoção (P3, AVALIAR, provável JÁ COBERTO)

- O brief só mostra "Você pediu uma correção"; sugerir "Você pediu uma remoção". Aceite: teste de componente.

### PUX-C7 — "Última conferência geral" sem conferência (P3, AVALIAR, provável JÁ COBERTO)

- Sem data, omitir a linha ou usar frase neutra. Aceite: teste com paciente sem conferência, sem placeholder.

Sem P0. Sem P1 com evidência.

## 5. Observar no ATV-7

1. Selo "ainda será conferido" ao lado de "Sua informação foi revisada e atualizada": a mudança vale ou não?
2. "Hoje na sua lista" em todos os pedidos decididos: com vários pedidos antigos sobre o mesmo item, a pessoa percebe que mostram o
   estado de hoje?
3. Item rejeitado visível por 30 dias (PUX-C3): é lido como registrado?
4. Aviso de urgência (rascunho clínico): notado e entendido sem alarme, antes do envio?
5. Leitor de tela real: ordem do cartão decidido (estado → resposta → "Hoje na sua lista" → selo), anúncio da troca de pessoa e
   identificação da pessoa nos formulários (PUX-C1).
6. "Quem faz seu acompanhamento" numa clínica com titular e colaboradora: a pessoa sabe a quem escrever?
7. "Sua solicitação está sendo analisada" (NUX-06): tranquiliza ou gera ansiedade quando demora?
8. Texto livre do profissional na resposta: tom e jargão atrapalham?
9. "Não sei dizer" e como aparece depois (PUX-C4).
10. Consulta rápida no celular: acha em poucos segundos o que vale hoje? (estimativa, não medida)

## 6. Perguntas de produto

1. Formulários, diálogos e sucesso mostram o nome da pessoa para o responsável? (PUX-C1)
2. O profissional consegue responder "Alterei" com a correção incompleta, e o que "Hoje na sua lista" mostra? (PUX-C2)
3. O responsável removido deve receber explicação, e de quem? (PUX-C5)

## 7. Conclusão

A P3 está coerente de ponta a ponta para paciente e responsável. Sem P0 nem P1. Restam verificações pontuais (PUX-C1 a C3, P2;
C4 a C7, P3, vários provavelmente já cobertos), como AVALIAR sem bloquear. O ATV-7 continua indispensável.

Chamadas de ferramenta reportadas pelo revisor: 2 leituras (papel e brief) e a entrega.
