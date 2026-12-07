# Parecer paciente — FOOD06 portal: troca com resultado incerto (etapa A)

Transcrição condensada do parecer do subagente (papel `octaclin-paciente-ux`, uma instância, 0 ferramentas, só o `brief.md`).
Mesmo modelo do coordenador: **não independente**. Sem tela, sem leitor de tela real, sem pessoas, sem validação clínica.

**Pontos positivos:** corrige afirmação possivelmente falsa ("não foi registrada" quando foi); tom neutro, sem culpa; aponta onde
está a verdade (a troca que está valendo após recarregar); textos 4xx separados preservam a precisão; repetir a escolha não duplica.

| ID | Cenário | Achado | Tipo | Sugestão | Prioridade |
| --- | --- | --- | --- | --- | --- |
| PUX-01 | Bia no ônibus, sem sinal | "Recarregue a página" sem internet leva à tela de erro do navegador | Risco plausível que exige teste | Variante para falha de rede: "Quando a internet voltar, recarregue a página…" | P2 |
| PUX-02 | Iniciante, pouca familiaridade | "antes de escolher de novo" induz a escolher de novo e não diz o que fazer se a troca já aparecer | Hipótese de fricção | "Recarregue a página: se a troca já aparecer escolhida, está tudo certo. Se não aparecer, escolha de novo." | P2 |
| PUX-03 | Seu Antônio, leitor de tela, 500 | Anúncio `polite` pode ser cortado; aviso precisa persistir e ter botão com nome | Risco plausível que exige teste | Confirmar texto completo na região viva, persistência e "Fechar aviso" | P2 |
| PUX-04 | Usuário experiente, app instalado | Recarregar nem sempre é óbvio em PWA | Sugestão fora do escopo | Botão "Ver troca atual" no aviso | P3 |
| PUX-05 | Dificuldade de leitura | A troca vigente precisa de texto visível, não só cor | Risco plausível que exige teste | Texto "Escolhida" ou equivalente | P2 |
| PUX-06 | Responsável, 503 sem gravação | Texto "não confirmado" quando nada foi gravado | Preferência | Aceitável: a orientação leva a conferir | P3 |
| PUX-07 | 409/422 | "Tente novamente em instantes" não resolve 422 | Hipótese de fricção fora do escopo | Backlog | P3 |

**Conclusão do revisor:** favorável; aplicar PUX-01 e PUX-02 (só texto); PUX-03 e PUX-05 como testes; demais em backlog. Sem P0/P1.
