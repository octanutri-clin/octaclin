# Brief — FOOD06 P3-9, etapa A: lista de pendências da carteira

- **Etapa:** A (planejamento; nada implementado). Base: `main` em `548b00b8`.
- **Escopo autorizado pelo proprietário (2026-12-03, NUX-26 / NUX-C1):** a escrita do portal só liga com uma **lista de
  pendências da carteira**. Fatia própria, backend e web: pacientes da carteira com informação esperando conferência ou pedido
  aberto; **só nome, quantidade e data da mais antiga; mais antigas primeiro**.
- **O que não está em execução:** flags desligadas; ninguém real usou nenhuma tela; sem capturas. Cenários sintéticos.
- **Paciente: N/A.** A lista só existe no console do profissional. Não muda o que o paciente ou o representante veem, os textos
  do portal, notificações nem documentos.

## Contexto (já entregue na P3)

- O paciente ou o responsável informam uma restrição pelo portal ("Informar uma restrição") ou pedem correção/remoção de uma
  restrição. A informação fica "Pendente de conferência" até o profissional confirmar ou rejeitar na aba "Restrições" da ficha.
- O pedido fica em "Solicitações do paciente", na mesma aba, até o profissional iniciar a análise e responder.
- Hoje o profissional só descobre essas pendências abrindo a ficha de cada paciente (achado NUX-C1 da UX C final).
- Só o profissional responsável pelo paciente, com a permissão clínica de confirmar restrições, confirma, rejeita e responde
  pedidos. A colaboradora não confirma.

## Proposta

**Onde:** na página "Hoje" (painel clínico), seção "Pendentes", um bloco novo ao lado de "Formulários pendentes" e "Tarefas
vencidas".

**Quem vê:** só o profissional responsável, com a permissão clínica, e só com a área de restrições ligada. Para quem não tem a
permissão, o bloco não aparece. Colaboradora não vê.

**O que entra:** pacientes da carteira do profissional (não arquivados) com pelo menos um de:
- informação enviada pelo portal esperando conferência;
- pedido de correção ou remoção não respondido (aberto ou em análise).

Pendências registradas pela colaboradora (não vêm do portal) **não** entram nesta fatia.

**Textos propostos:**

- Título: "Restrições para conferir"
- Detalhe: "Informações e pedidos enviados pelo portal que esperam a sua conferência."
- Linha por paciente: **{nome}**; abaixo: "{n} itens · o mais antigo chegou em {data}" ("1 item" no singular).
- Ação por linha: "Abrir restrições" → abre a ficha do paciente direto na aba "Restrições".
- Vazio: "Nada para conferir" / "Informações e pedidos enviados pelo portal aparecerão aqui."
- Falha: "Não foi possível carregar as restrições para conferir." com "Tentar de novo".
- Muitos pacientes (mais de 50): mostra os 50 com a pendência mais antiga e o aviso "Mostrando os 50 pacientes com pendências
  mais antigas."

**Ordem:** pela data da pendência mais antiga de cada paciente, mais antigas primeiro.

**O que não aparece:** o conteúdo da restrição, o tipo, a gravidade, o texto do pedido, quem enviou (paciente ou responsável).
Só nome, quantidade e data, por decisão do proprietário.

**Atualização:** a lista é lida ao abrir a página "Hoje". Não há aviso em tempo real nem notificação.

## Cenários sintéticos

1. **Ana** (autônoma, 40 pacientes): Júlia informou "Alergia: camarão" há 3 semanas; Marcos pediu correção de um item há 2
   dias e informou outra restrição ontem. Ana abre "Hoje".
2. **Bruno** (titular) e **Carla** (colaboradora delegada): Carla registrou uma pendência na ficha de um paciente de Bruno;
   nenhum paciente usou o portal. Bruno abre "Hoje".
3. **Ana** confirma a alergia de Júlia na aba e volta para "Hoje".
4. **Ana** sem a permissão clínica (configuração da clínica).

## Perguntas ao revisor

1. O lugar ("Hoje" > "Pendentes") é onde você procuraria? Faz falta também na lista de pacientes?
2. "{n} itens" sem separar informação e pedido é suficiente para decidir por onde começar?
3. Deixar de fora as pendências da colaboradora deixa um buraco perigoso?
4. Os textos são claros? "Conferir" e "conferência" combinam com a aba?
