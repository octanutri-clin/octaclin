# Brief — FOOD06 P4-1, etapa A: restrições no editor do plano (NUX-C6)

- **Etapa:** A (planejamento; nada implementado). Base: `main` em `b4876b7a`. Flags desligadas; ninguém real usou. Cenários
  sintéticos. Sem capturas.
- **Origem:** achado NUX-C6 da UX C final da P3 ("restrições ausentes onde a prescrição acontece"). O proprietário aprovou em
  2026-12-03 que a P4 começa por um **painel só de leitura** no editor do plano.

## O problema

As restrições alimentares do paciente ficam na aba "Restrições" da ficha. O plano alimentar é montado na aba "Plano alimentar".
Quem monta o plano não vê as restrições ali e não tem atalho para elas. O aviso "Estes registros ainda não geram alerta
automático no plano alimentar. Confira antes de prescrever." só aparece na aba "Restrições".

## Proposta

No topo da aba "Plano alimentar", acima do editor, um bloco **"Restrições alimentares"**, só de leitura:

- o mesmo aviso fixo da aba: "Estes registros ainda não geram alerta automático no plano alimentar. Confira antes de prescrever.";
- as restrições **confirmadas** e **em reavaliação**, uma por linha: tipo, alimento e gravidade (como na aba), sem observação
  interna e sem botões;
- a contagem das que estão **para conferir**, com o mesmo número que a aba mostra no grupo "Para conferir";
- sem lista vazia enganosa: sem registros, "Nenhuma restrição registrada. Ausência de registro não significa ausência de
  restrição." (texto já existente);
- um link **"Abrir restrições"** que leva direto à aba "Restrições" (um clique). Se o plano tiver alterações não salvas, aparece
  o mesmo diálogo de saída que já existe para trocar de aba;
- profissional sem a permissão clínica de confirmar: vê só o que ele mesmo registrou, com o texto já existente "Você vê só os
  registros que fez. Confirmar ou rejeitar restrições exige profissional com permissão clínica.";
- carregando: esqueleto; falha: "Não foi possível carregar as restrições agora." com "Tentar novamente". A falha não impede de
  usar o editor.

**O que o bloco não faz:** não marca alimentos no plano, não alerta, não bloqueia, não diz que o plano é compatível. Inativas,
rejeitadas e preferências não aparecem (como na aba, onde ficam recolhidas ou fora). Não muda nada no portal.

**Quem vê:** só quem já vê a aba "Plano alimentar" e a área de restrições (profissional). Os dados vêm da mesma leitura da aba
"Restrições"; nenhuma permissão nova. Colaborador não tem acesso ao plano.

**Paciente:** nada muda para o paciente ou o responsável (o bloco é só da tela do profissional).

## Cenários sintéticos

1. **Ana** (autônoma, com a permissão) abre o plano de **Júlia**, que tem alergia a amendoim (confirmada, grave), intolerância à
   lactose (em reavaliação) e duas informações enviadas pelo portal ainda para conferir.
2. **Ana** está no meio de uma alteração do plano, sem salvar, e clica em "Abrir restrições".
3. **Bruno** (titular de clínica, sem a permissão) abre o plano de **Pedro**: vê só o que ele mesmo registrou.
4. **Ana** abre o plano de **Helena**, que não tem nenhum registro.
5. A leitura das restrições falha (rede) enquanto **Ana** abre o plano.

## Perguntas aos revisores

1. O bloco ajuda quem prescreve sem sugerir que o sistema já confere o plano?
2. Mostrar confirmadas e em reavaliação na lista e só a contagem das "para conferir" é o recorte certo?
3. Posição (topo, acima do editor), tamanho e o que acontece com o editor quando a lista é longa.
4. Texto do link, da contagem e da falha.
5. Algo que falte para os cenários 2, 3 e 5.
