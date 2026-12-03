# Parecer octaclin-paciente-ux — FOOD06 P3-5, etapa B (2026-12-03)

Transcrição do parecer do subagente (papel `octaclin-paciente-ux.toml` + `brief.md`; só leitura). Sem tela do portal, sem teste
visual, teclado ou leitor de tela. **Sem P0 nem P1.**

Pontos positivos: o título decorre do que foi feito (não é escolha livre); resposta obrigatória (nunca só status); "Resposta de quem
faz seu acompanhamento" é acolhedor e sem jargão; a prévia mostra ao profissional o que o paciente verá; a revisão evita resposta
duplicada.

| ID | Prioridade | Achado | Recomendação |
| --- | --- | --- | --- |
| PUX-01 | P2 | "Sua informação foi atualizada" depois de uma revisão que não é a mudança pedida (ex.: reavaliou e manteve) | Título "Sua informação foi revisada e atualizada. Veja abaixo como ela ficou." e mostrar o estado atual do item junto da resposta |
| PUX-02 | P2 | O texto livre pode contradizer o título ("Já removi" com "não houve alteração") | Ajuda no diálogo: "Confira se a resposta combina com o que foi feito. O paciente verá o título e o texto juntos." |
| PUX-03 | P2 | A garantia de que o paciente não vê a anotação é a resposta do portal | Evidência de teste negativo (campo ausente, nem vazio) |
| PUX-04 | P3 | "…analisada e não houve alteração" pode soar como "ignoraram" | "Sua solicitação foi analisada. Sua informação continua como estava." |
| PUX-05 | P3 | Resposta longa emendada depois dos dois-pontos, no celular | Rótulo como título curto e texto em parágrafo, com quebras preservadas |

N/A: "atualizada parcialmente" (hoje o portal cria pedidos de um item só); "Lista atual correta" (texto do profissional).
Perguntas de produto: o paciente recebe aviso quando a resposta é registrada? O portal mostra o item atualizado junto da resposta?
