# Brief sintético — FOOD06 L3: confirmar antes de sair do editor com cenários (etapa A)

Base: `main` 6d17fb2f. Só dados sintéticos. Nada implementado.

## Propósito

No editor do plano alimentar, a nutricionista monta até três cenários ("Alternativa 1", "Alternativa 2"…) e compara com o
rascunho, sem gravar. Hoje, ao sair do editor, os cenários são descartados **sem aviso** (decisão da etapa A da M12). A revisão B
apontou isso como P1 (NUX-B-2: perda de trabalho). O proprietário decidiu: **perguntar antes de sair** (opção B).

## Comportamento atual (lido no código)

- Os cenários vivem só na memória da tela. Não são salvos nem vão para o navegador (nada em armazenamento local).
- O prontuário já tem um aviso de saída para alterações não salvas (rascunho do plano, evolução, tarefa, material, anexo): ao
  trocar de aba do prontuário, voltar à lista de pacientes, ir à agenda ou aos representantes, abre o diálogo:
  - título "Sair sem salvar";
  - texto "Você tem alterações clínicas não salvas. Salve o rascunho antes de sair ou descarte as alterações desta tela.";
  - botões "Sair sem salvar", "Continuar editando" e, quando só o rascunho do plano está pendente, "Salvar e sair".
  - Fechar a aba ou recarregar o navegador mostra o aviso padrão do navegador (texto do próprio navegador).
- Trocar de plano na lista "Planos alimentares" do editor: o botão fica desabilitado enquanto há alteração não salva no
  rascunho; com cenários e rascunho salvo, a troca acontece na hora e os cenários somem.
- Cenários só existem com o rascunho salvo e conferido (comparar exige rascunho salvo).

## Proposta (para avaliar)

1. **Cenários contam como trabalho pendente** no aviso de saída do prontuário e no aviso do navegador.
2. Quando **só há cenários** (rascunho salvo), o diálogo do prontuário muda:
   - título "Descartar cenários";
   - texto "Você tem 2 cenários não aplicados. Ao sair, eles serão descartados. O rascunho salvo não muda."
     (singular: "1 cenário não aplicado");
   - botões "Descartar cenários e sair" e "Continuar comparando" (foco inicial em "Continuar comparando"). Sem "Salvar e sair":
     cenário não se salva; para manter, a nutricionista aplica um deles ao rascunho antes.
3. Quando há **rascunho não salvo e cenários**, o diálogo atual ganha uma frase: "Os cenários não aplicados também serão
   descartados." "Salvar e sair" salva o rascunho e descarta os cenários (a frase avisa).
4. **Trocar de plano** na lista do editor com cenários: abre diálogo "Trocar de plano" com "Os 2 cenários deste rascunho serão
   descartados. O rascunho salvo não muda." e botões "Descartar cenários e trocar" / "Continuar comparando".
5. Fora do escopo: publicar a versão e "Recarregar rascunho" (ações explícitas que já trocam o rascunho; mantêm o comportamento
   atual) e guardar cenários entre sessões.

## Cenários sintéticos

1. Nutricionista autônoma, consulta online, compara "arroz 150 g" e "arroz 200 g"; o paciente pede para ver o histórico de peso e
   ela clica na aba "Avaliações".
2. Clínica com agenda cheia: nutricionista monta três cenários, a recepção chama, ela clica em "Agenda" no topo do prontuário.
3. Nutricionista iniciante troca para o "Plano B" do mesmo paciente para copiar uma ideia, com dois cenários abertos no "Plano A".
4. Nutricionista experiente quer descartar rápido: sabe que os cenários são temporários e não quer um passo a mais.

## Limites

- Só planejamento. Sem tela, sem pessoas, sem leitor de tela real. Não é validação clínica.
- O aviso de fechar/recarregar a aba é o do navegador; o texto não pode ser personalizado.
