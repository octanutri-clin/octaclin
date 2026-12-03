# Parecer octaclin-nutricionista-ux — FOOD06 P3-5, etapa B (2026-12-03)

Transcrição do parecer do subagente (papel `octaclin-nutricionista-ux.toml` + `brief.md`; só leitura). Sem tela, sem interação, sem
screenshot; hipóteses a testar; não é validação clínica nem R4. **Sem P0 nem P1.**

Pontos positivos: ordem "altere primeiro, depois responda" clara no cartão e no diálogo; "Ir para a restrição" leva ao item; motivos
de indisponibilidade específicos; aviso antes de iniciar a análise; separação resposta × anotação com ajuda e prévia sem a
anotação; 409 e incerto mantêm o texto, sem culpar o usuário.

| ID | Prioridade | Achado | Recomendação |
| --- | --- | --- | --- |
| NUX-01 | P2 | Reavaliar e manter gera revisão nova: "Alterei" fica disponível e o paciente lê "atualizada" sem mudança real | Mostrar no diálogo a situação atual da restrição antes de registrar |
| NUX-02 | P2 | Com "Alterei" indisponível, sair do diálogo para alterar; o rascunho se mantém? | "Ir para a restrição" junto do diálogo; rascunho mantido ao reabrir |
| NUX-03 | P2 | "Atendido"/"Respondido sem alteração" misturam verbos; "atendido" sugere que o pedido estava certo | "Respondido com alteração", "… com alteração parcial", "… sem alteração" |
| NUX-04 | P2 | Não diz quem iniciou a análise nem quem respondeu (clínica com equipe) | Mostrar o autor de cada ação, conforme autorização |
| NUX-05 | P2 | Seção abaixo da lista: pedidos novos passam despercebidos | Contador na aba ou no topo do prontuário |
| NUX-06 | P3 | "Novo" exige um clique a mais ("Iniciar análise") | Pergunta: responder direto de "Novo", iniciando a análise implicitamente? |
| NUX-07 | P3 | Leitura sem permissão: cartões sem botões, sem explicação | "Somente profissionais com permissão clínica podem responder a estas solicitações." |
| NUX-08 | P3 | Anotação para a equipe ao lado da resposta: risco de digitar no campo errado | Campo recolhido por padrão e com aparência distinta |

"Lista atual correta": claro, sem objeção.
