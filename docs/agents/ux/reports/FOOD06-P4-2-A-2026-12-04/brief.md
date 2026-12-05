# Brief — FOOD06 P4-2, etapa A: restrições na confirmação de alterações do plano

- **Etapa:** A (planejamento; nada implementado). Base: `main` em `f8790b27`. Flags desligadas; ninguém real usou. Cenários
  sintéticos. Sem capturas.
- **Origem:** a P4-1 (já integrada) pôs um painel só de leitura "Restrições alimentares" no topo da aba "Plano alimentar", com o
  aviso fixo "Estes registros ainda não geram alerta automático no plano alimentar. Confira antes de prescrever.". A P4-2 é o
  primeiro passo em que as restrições passam a **participar** de uma gravação do plano.

## Como o plano é alterado hoje (fatos do código)

1. **Editor livre:** o profissional digita alimentos e porções direto nas refeições; salva o rascunho (também por salvamento
   automático). Não há prévia nem confirmação por item.
2. **"Simular alteração alimentar":** um diálogo para trocar um alimento por outro do catálogo, mudar uma porção ou inserir uma
   receita. Mostra uma prévia (antes/depois de nutrientes) e só grava no rascunho quando o profissional clica em "Confirmar
   alteração no rascunho". Se o plano mudou entre a prévia e a confirmação, a confirmação é recusada e pede nova prévia.

## O que o sistema sabe das restrições hoje

- Cada restrição tem tipo (alergia, intolerância, doença ou condição, outra clínica, escolha), alimento escrito em texto livre
  ("Amendoim"), gravidade e situação (para conferir, confirmada, em reavaliação).
- **Não existe ligação entre o texto "Amendoim" e os alimentos do catálogo**, nem regras clínicas validadas de "o que fazer" com
  alergia, intolerância etc. Isso depende de validação clínica que ainda não aconteceu. Por isso o sistema **não consegue dizer**
  se "Paçoca" ou "Pão de forma" têm amendoim. Para qualquer alimento, a resposta honesta é sempre: **"não verificado"**.

## Proposta (P4-2)

Só no diálogo **"Simular alteração alimentar"** (caminho 2):

- Quando o paciente tem restrição clínica **confirmada ou em reavaliação**, a prévia mostra, logo acima do botão de confirmar,
  um bloco **"Restrições não verificadas nesta alteração"**: "O sistema ainda não compara alimentos com restrições. Confira se
  {alimento ou receita} é adequado para estas restrições:" e a lista (alimento, tipo, gravidade), graves primeiro, mais o número
  de informações para conferir.
- Para confirmar, o profissional marca **"Conferi as restrições para esta alteração"**. Sem marcar, o botão "Confirmar alteração
  no rascunho" fica desabilitado, com o motivo escrito ao lado.
- Se uma restrição mudar entre a prévia e a confirmação (por exemplo, alguém confirma uma alergia nova), a confirmação é recusada
  com "As restrições do paciente mudaram depois desta prévia. Calcule a prévia de novo." e a marcação é desfeita.
- Paciente sem nenhuma restrição clínica confirmada ou em reavaliação: nada muda no diálogo (escolha, preferência e itens só
  "para conferir" não exigem a marcação; o número dos "para conferir" aparece como informação).
- A marcação fica registrada na auditoria da alteração (quem, quando, quais restrições estavam na tela), sem texto livre.
- A falha ao ler as restrições **impede** confirmar a alteração ("Não foi possível carregar as restrições. Tente de novo."), porque
  confirmar sem ver seria pior que esperar.

**O que a P4-2 não faz:**
- Não verifica alimentos (não diz "contém", "compatível", "seguro").
- **Não cobre o editor livre (caminho 1):** quem digita direto no editor continua só com o painel do topo. Proteger esse caminho é
  uma decisão à parte (aviso ao salvar? marcação por salvamento? nada até haver verificação real?).
- Não muda o portal.

## Pontos em aberto (o proprietário vai decidir; queremos sua opinião)

- **A. A marcação obrigatória:** com as regras ainda não validadas, toda alteração simulada de um paciente com alergia vai pedir a
  marcação. Isso protege ou vira clique automático?
- **B. Profissional que só vê o que registrou** (sem a permissão clínica): para ele, o bloco mostra só as restrições que ele vê. A
  alternativa é o sistema considerar todas as restrições do paciente e dizer só "Há restrições registradas por outros
  profissionais que você não vê. Peça a quem tem a permissão para conferir." (revela que existem outros registros, sem conteúdo).
- **C. Editor livre sem cobertura** na P4-2.

## Cenários sintéticos

1. **Ana** (autônoma, com a permissão) simula trocar "Pão francês" por "Pão de forma" no café da manhã de **Júlia**, que tem
   alergia a amendoim (confirmada, grave) e intolerância à lactose (em reavaliação).
2. **Ana** simula inserir a receita "Bolo de cenoura" para **Júlia**; enquanto a prévia está aberta, outra pessoa confirma uma
   alergia a ovo enviada pelo portal; Ana clica em confirmar.
3. **Ana** simula uma alteração para **Helena**, que só tem "Escolha: não come carne vermelha" e uma informação do portal para
   conferir.
4. **Bruno** (sem a permissão) simula uma alteração para **Pedro**, que tem uma alergia registrada por outra profissional que
   Bruno não vê.
5. **Ana** faz dez trocas seguidas no plano de **Júlia** numa consulta.
6. **Ana** adiciona "Paçoca" pelo editor livre, sem simular.

## Perguntas aos revisores

1. O bloco e a marcação ajudam quem prescreve sem sugerir que o sistema já conferiu o alimento?
2. A marcação obrigatória (A) é proporcional? Há uma forma melhor com o sistema ainda sem verificação real?
3. Qual opção para B é mais segura e clara?
4. Deixar o editor livre sem cobertura (C) é aceitável nesta fase? O que mínimo seria necessário?
5. Textos: algum sugere "verificado", "compatível" ou "seguro"? Algum é ambíguo para quem está com pressa?
