<!-- Transcrição literal do parecer do subagente (papel octaclin-nutricionista-ux). Não editado. O próprio parecer se descreve como "simulação sequencial"; pela trilha da sessão, foi um subagente separado, do mesmo modelo, sem ver o parecer da paciente: não independente. -->

**Revisão NUX: FOOD06 P3-11, etapa A**

Persona simulada: nutricionista. Isto não é validação clínica nem revisão R4.

**Contexto e limitações**
- Etapa A, base `main` em `41959836`. Li só o papel e o brief, sem tela, captura ou interação.
- Foi uma simulação sequencial do agente que coordena (fallback), não uma execução independente.
- Passos e efeitos abaixo são hipóteses.

**Pontos positivos**
- A fatia é pequena e fecha uma falha real: o paciente achava que tinha avisado e ninguém via.
- O texto de urgência continua visível.
- Dá para cancelar um pedido já feito.
- Nada muda para a Ana, que tem a permissão.
- O portal não expõe configuração da clínica nem nome de profissional.

**Achados**

- **NUX-A1 — P1, risco plausível que exige teste (cenários 1 e 3)**
  - Pedidos feitos antes de o Bruno perder a permissão continuam aparecendo como pendentes, mas ninguém vai analisá-los.
  - A Júlia acha que o pedido está "em análise". É a mesma falha silenciosa, agora em pedidos já existentes.
  - Recomendação: **AVALIAR**. Pôr junto dos pedidos pendentes um aviso curto: "Este pedido pode não ser analisado por aqui; confirme com quem faz seu acompanhamento."
  - Aceite: um teste com pedido pendente feito antes da retirada da permissão mostra esse aviso.

- **NUX-A2 — P2, hipótese de fricção (cenário 3)**
  - Uma alergia nova a camarão é digitada e o texto se perde ao recarregar. A Júlia pode desistir de avisar.
  - Recomendação: **AVALIAR**. No estado de erro, manter o texto visível só na tela (sem guardar no navegador ou em cache, por ser dado clínico), com a opção "copiar", antes do aviso de recarregar.
  - Aceite: depois do erro, o texto continua na tela até a pessoa sair, e nada é gravado no aparelho.

- **NUX-A3 — P2, risco plausível que exige teste (cenário 2)**
  - O Marcos troca entre a mãe e o filho. O aviso e a presença dos botões têm de seguir o paciente selecionado, sem sobra do estado anterior.
  - Recomendação: **APROVAR**, com um teste de troca nos dois sentidos.

- **NUX-A4 — P2, sugestão de melhoria (pergunta 3)**
  - "Não é possível enviar por aqui" pode ser entendido como "não precisa avisar".
  - Recomendação: **AVALIAR**. Completar a frase: "…fale com quem faz seu acompanhamento na próxima conversa ou pelo canal de contato que você já usa."
  - Manter o tom neutro e o texto de urgência logo perto.

- **NUX-A5 — P3 (pergunta 2)**
  - Esconder os botões é melhor. Botão desabilitado sem motivo frustra, e o motivo não deve ser mostrado.
  - Recomendação: **APROVAR**.

- **NUX-A6 — P2, risco operacional (pergunta 4)**
  - O Bruno e a clínica não ficam sabendo que os pacientes deles ficaram sem canal.
  - Para um profissional com agenda cheia, o paciente vai cobrar na consulta sem contexto.
  - O aviso à clínica pode ficar no BACKLOG, desde que vire condição para ativar a flag, não só um item solto.
  - Recomendação: **BACKLOG**, marcado como pré-requisito de ativação.

**Respostas às perguntas**
1. O aviso é claro e não assusta. Sugiro completá-lo (A4).
2. Sim, esconder os botões é melhor (A5).
3. Há risco moderado de a pessoa entender que não deve avisar ninguém. A mitigação é o texto completo (A4) e o aviso nos pedidos pendentes (A1).
4. O que não pode esperar é o caso dos pedidos pendentes sem ninguém para analisar (A1). O aviso à clínica pode esperar, desde que bloqueie a ativação (A6).

**Perguntas ao proprietário**
- O que fazer com pedidos pendentes quando a permissão é retirada depois do envio?
- O aviso à clínica vira gate formal de ativação?

**Conclusão**
Aprovo a direção da fatia. Peço avaliar A1 antes de implementar, A2 e A4 como ajustes de texto e comportamento, e A6 como condição de ativação. Mudança de escopo fica para decisão do proprietário.
