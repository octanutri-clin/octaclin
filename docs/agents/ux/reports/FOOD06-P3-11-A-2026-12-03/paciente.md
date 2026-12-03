<!-- Transcrição literal do parecer do subagente (papel octaclin-paciente-ux). Não editado. -->

**PUX — FOOD06 P3-11, etapa A (perspectiva paciente)**

**Contexto e limitações:** etapa A, base `main` `41959836`. Li apenas o papel e o brief. Fui um subagente separado, em modalidade somente plano: não vi telas, não interagi com nada, não testei leitor de tela nem teclado. Os achados são hipóteses ou riscos plausíveis, e todos os cenários são sintéticos.

**Pontos positivos:** o aviso não tem jargão nem culpa e diz o que fazer. Continuar mostrando a lista e manter a opção de cancelar preserva a autonomia da pessoa. O aviso de urgência continua visível. A paciente Ana não percebe nenhuma diferença.

**Achados**

- **PUX-A1 — P1 — risco plausível que exige teste.** Cenário: Júlia já tinha um pedido em aberto antes de Bruno perder a permissão. Pelo próprio brief, ninguém vê esse pedido, mas o portal continua mostrando "pedidos já feitos" como se alguém fosse analisá-los. Impacto: ela acha que avisou, que é exatamente o problema que a fatia quer resolver. Sugestão: quando o envio estiver indisponível, mostrar perto dos pedidos pendentes o mesmo direcionamento ("fale com quem faz seu acompanhamento"). Aceite: um pedido pendente sem ninguém para conferir nunca aparece sem esse aviso. **AVALIAR.**
- **PUX-A2 — P2 — hipótese de fricção.** Cenário 3: Júlia digita a alergia nova a camarão, envia e recebe "Esta informação mudou. Recarregue…". A mensagem fala de "informação", não de envio, e o texto se perde. Ela pode achar que o envio deu certo depois de recarregar, ou desistir. Sugestão: quando a causa for o envio ficar indisponível, mostrar o aviso fixo direto no erro e manter o texto na tela para ela copiar, sem gravar nada. A forma de fazer isso cabe à engenharia, por causa do cuidado com PHI no cliente. Aceite: depois da falha, a pessoa vê o motivo prático e ainda consegue ler o que escreveu. **AVALIAR.**
- **PUX-A3 — P2 — risco plausível.** "Fale com quem faz seu acompanhamento" pressupõe que a pessoa sabe como fazer isso. Uma pessoa iniciante ou com pouca familiaridade com tecnologia pode não ter outro canal à mão. Sugestão: se o portal já mostra algum contato da clínica, apontar para ele. Se não mostra, manter o texto como está, sem inventar canal. Aceite: o aviso indica onde agir ou, no mínimo, não se contradiz. **AVALIAR.**
- **PUX-A4 — P2 — hipótese.** Cenário 2: Marcos troca de pessoa e os botões somem só para o filho. Sem indicar de quem se trata, ele pode achar que o portal quebrou. Sugestão: deixar claro no aviso ou no cabeçalho a quem a tela se refere. Aceite: ao trocar de pessoa, a diferença aparece ligada ao dependente certo. **AVALIAR.**
- **PUX-A5 — P3 — sugestão.** "No momento" sugere que é temporário e pode levar a pessoa a só tentar de novo depois. Sugestão: deixar explícito que, se o assunto é uma alergia ou reação, vale avisar logo. Isso não é conselho alimentar. **BACKLOG/AVALIAR.**
- **PUX-A6 — P3 — acessibilidade, ainda sem prova.** O aviso que substitui os botões precisa ser texto legível, com contraste e na ordem de foco no lugar dos botões, e não um rodapé cinza. Aceite: verificar isso na etapa B. **AVALIAR.**

**Respostas às perguntas**

1. O aviso é claro e não assusta. Ainda não basta em dois pontos: os pedidos pendentes (PUX-A1) e o caminho prático para falar com alguém (PUX-A3).
2. Esconder os botões e pôr o aviso no mesmo lugar é melhor para o paciente do que mostrá-los desabilitados. Botão desabilitado convida a tentar de novo e exigiria explicar um motivo que, pela decisão do brief, não deve aparecer. Concordo com a escolha, desde que o aviso esteja exatamente onde os botões estavam.
3. Há risco moderado: alguém pode ler "não é possível enviar" como "não precisa avisar". Com um assunto como alergia nova, a frase "avise logo" (PUX-A5) e a urgência visível reduzem esse risco. O PUX-A1 é o risco mais concreto.
4. N/A para a minha persona, que não cobre o profissional nem a clínica. Registro só que, se os pedidos órfãos do PUX-A1 existem, cabe ao proprietário decidir se o aviso à clínica pode mesmo esperar o BACKLOG.

**Conclusão:** a direção está aprovável para o paciente. Os pontos a decidir antes da etapa B são o PUX-A1 e o PUX-A2. Esta avaliação não é validação clínica nem revisão R4.
