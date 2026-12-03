# Brief sintético — FOOD06 P3-5, etapa B

Seção "Solicitações do paciente" na aba "Restrições" do prontuário: o profissional com permissão clínica vê os pedidos de correção
ou remoção feitos pelo portal, inicia a análise e registra a resposta. Inclui também a troca do rótulo "Sem alteração" por "Lista
atual correta" na reconfirmação (decisão do proprietário de 2026-12-03, só texto). Base: branch `claude/food06-p3-5-solicitacoes`
sobre `main` (`e60fd5a3`), mudanças não commitadas. Dados sintéticos; BFF simulado; flag desligada.

Regras que não se reabrem por gosto (contrato do backend e decisões aprovadas):
- O pedido nunca altera a restrição. Para atender, o profissional altera a restrição na lista (corrigir, inativar, reavaliar) e
  depois registra a resposta. O backend recusa "alterei" se a restrição não teve nova revisão depois do pedido.
- O resultado não é escolhido à parte: decorre do que foi feito com cada item do pedido (todo alterado = atendido; nada alterado =
  sem alteração; misto = em parte). Pelo portal, hoje, cada pedido tem um item só.
- Resposta ao paciente e anotação da equipe são campos separados (NUX-03 da etapa A); o paciente nunca vê a anotação.
- 409 é genérico no backend (não diz se foi concorrência ou falta de alteração na restrição).

Evidência (textos exatos; dados sintéticos):

---

## Na aba, abaixo das restrições

**Solicitações do paciente**
Pedidos de correção ou remoção feitos pelo portal. O pedido não muda a restrição: altere-a na lista acima e depois registre a
resposta aqui.

### Esperando resposta (2)   ← as mais antigas primeiro

[cartão 1]
Pedido de correção · Em análise
Sobre: intolerância alimentar: Lactose
Recebido em 20/11/2026
O que o paciente escreveu
  "A intolerância à lactose foi descartada
   no exame (sintético)."
Para atender, altere primeiro a restrição na lista (corrigir, inativar ou reavaliar). Depois registre a resposta ao paciente.
[Ir para a restrição] [Registrar resposta]

[cartão 2]
Pedido de remoção · Novo
Sobre: escolha alimentar: Carne vermelha
Recebido em 22/11/2026
O que o paciente escreveu: "Não evito mais carne vermelha (sintético)."
O paciente passa a ver que o pedido está sendo analisado.
[Iniciar análise]

▸ Respondidas ou canceladas (2)   ← recolhido; abre com:
  Pedido de correção · Respondido sem alteração — Recebido em 15/11/2026 · Respondido em 16/11/2026
  Resposta ao paciente: Resposta sintética ao paciente.
  Anotação para a equipe: Anotação sintética da equipe.
  Pedido de remoção · Cancelado pelo paciente — Recebido em 25/11/2026

Vazio: "Nenhuma solicitação do paciente até agora." Sem abertas: "Nenhuma solicitação esperando resposta." Com 100: "Mostrando as 100
mais recentes." Sem permissão de gerenciar: lê os cartões sem botões. Colaborador: a seção não aparece.

"Ir para a restrição" abre o grupo recolhido (se for o caso) e leva o foco ao item da restrição.

Anúncio após iniciar: "Análise iniciada. O paciente já vê que o pedido está sendo analisado."

## Diálogo "Responder ao pedido do paciente"

Pedido de correção · Sobre: intolerância alimentar: Lactose

O que foi feito com este pedido   (grupo de opções)
  "A intolerância à lactose foi descartada no exame (sintético)."
  ( ) Alterei a restrição
  ( ) Não alterei

Se a restrição certamente não mudou depois do pedido, "Alterei a restrição" fica indisponível com: "Indisponível: altere a
restrição na lista antes de registrar que ela foi alterada." Se a restrição não aparece mais: "Indisponível: a restrição deste
pedido não aparece mais na lista."

Resposta ao paciente  [texto, obrigatório, até 4000]
  ajuda: "O paciente verá este texto no portal."
Anotação para a equipe (opcional)  [texto]
  ajuda: "Fica só no prontuário: não aparece para o paciente."

Prévia do que o paciente verá no portal
  Sua informação foi atualizada            ← ou "Sua solicitação foi analisada e não houve alteração" / "...atualizada parcialmente"
  Resposta de quem faz seu acompanhamento: {texto digitado}
  (antes de escolher: "Escolha o que foi feito para ver a prévia."; sem texto: "A resposta aparece aqui.")

[Voltar] [Registrar resposta]

Validação: sem opção → foco na primeira opção e "Escolha o que foi feito com o pedido."; sem resposta → foco no campo e "Escreva
a resposta ao paciente."

Erros:
- 409 com o pedido ainda em análise: o diálogo fica aberto, com o texto e a escolha mantidos: "Não foi possível registrar a
  resposta. O pedido mudou, ou a restrição não foi alterada depois do pedido. A lista foi recarregada; o texto digitado foi mantido."
- Resultado incerto (rede/5xx), depois de recarregar: se o pedido já aparece respondido, fecha e anuncia "Não conseguimos confirmar
  o registro, mas o pedido já aparece como respondido. Confira a resposta na lista."; se ainda espera, fica aberto com "Não
  conseguimos confirmar o registro. A lista foi recarregada e o pedido ainda espera resposta: confira e registre de novo." (a
  revisão impede resposta dupla).
- Sucesso: "Resposta registrada. O paciente já pode vê-la no portal."

## Rótulo renomeado na reconfirmação geral

Opções: ( ) Lista atual correta ( ) Alteração informada ( ) Pendência mantida (...) ( ) Sem restrições declaradas
Ajuda: Só "Lista atual correta" e "Sem restrições declaradas" renovam a conferência por 180 dias.

---

Perguntas:
1. A orientação "altere primeiro, depois responda" é clara no cartão e no diálogo? A nutricionista entende por que "Alterei" pode
   estar indisponível e o que fazer?
2. A separação resposta ao paciente × anotação da equipe evita vazamento? A prévia ajuda?
3. O que o paciente lê no portal (título + "Resposta de quem faz seu acompanhamento: ...") é compreensível e não promete o que não
   foi feito?
4. "Respondido sem alteração", "Atendido em parte", "Lista atual correta": nomes claros?
