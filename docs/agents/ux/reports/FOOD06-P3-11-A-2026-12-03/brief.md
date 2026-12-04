# Brief — FOOD06 P3-11, etapa A: portal sem ninguém para conferir

- **Etapa:** A (planejamento; nada implementado). Base: `main` em `41959836`. Flags desligadas; ninguém real usou. Cenários
  sintéticos. Sem capturas.
- **Origem:** achado NUX-B2 da P3-9, confirmado no código e aprovado pelo proprietário (2026-12-03) como fatia antes de qualquer
  ativação.

## O problema

O profissional responsável só vê o que o paciente envia pelo portal se tiver a permissão clínica de confirmar restrições
(configurada pela clínica). Sem ela, a informação enviada pelo portal não aparece para ninguém: nem na lista "Restrições do
portal", nem na aba "Restrições" da ficha. O paciente acha que avisou, e ninguém vê.

## Proposta

**Portal (paciente e responsável):** quando o profissional responsável pelo paciente não tem a permissão, o portal:
- continua mostrando a lista de restrições e os pedidos já feitos, como hoje;
- **não oferece** "Informar uma restrição" nem "Pedir correção" / "Pedir remoção";
- continua permitindo cancelar um pedido já feito;
- mostra, no lugar dos botões, um aviso fixo:
  > "No momento, não é possível enviar informações por aqui. Para informar uma restrição ou pedir uma correção, fale com quem
  > faz seu acompanhamento."
- Se a pessoa estava com o formulário aberto e a situação mudou no meio, ao enviar recebe "Esta informação mudou. Recarregue
  para ver a versão atual." (texto já existente) e, ao recarregar, vê o aviso acima. O texto digitado não é guardado.

**O que o portal não diz:** o motivo (configuração da clínica, permissão, nome do profissional). Só que não é possível por aqui.

**Profissional e clínica:** nada muda nesta fatia. Um aviso à clínica sobre titulares sem a permissão fica no BACKLOG.

**Urgência:** o aviso de urgência atual do portal ("Em caso de sintomas…") continua visível, inclusive com o envio indisponível.

## Cenários sintéticos

1. **Júlia** (conta própria) descobre uma alergia nova a camarão e abre o portal; o profissional dela, Bruno, não tem a
   permissão.
2. **Marcos** representa a mãe (profissional com a permissão) e o filho (profissional sem a permissão); troca entre os dois.
3. **Júlia** está escrevendo uma informação quando a clínica retira a permissão de Bruno; ela envia.
4. **Ana** (profissional com a permissão) não percebe diferença nenhuma.

## Perguntas aos revisores

1. O aviso é claro e suficiente? Diz o que fazer sem assustar?
2. Esconder os botões é melhor que mostrá-los desabilitados com o motivo?
3. Algum risco clínico de a pessoa entender que não deve avisar ninguém?
4. Para o profissional e a clínica, falta algo nesta fatia que não possa esperar o BACKLOG?
