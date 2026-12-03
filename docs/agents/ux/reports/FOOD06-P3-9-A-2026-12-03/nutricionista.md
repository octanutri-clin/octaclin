# NUX — persona nutricionista, FOOD06 P3-9, etapa A

Transcrição da saída do subagente (papel `octaclin-nutricionista-ux`), com ajustes de formatação. O conteúdo é do revisor; a
análise do coordenador está no `consolidado.md`.

## Contexto e limitações

- Etapa A, base `main` em `548b00b8` (não verificada pelo revisor, que não leu código). Entradas: o papel e o `brief.md`.
- Subagente separado, mesmo modelo do coordenador: não independente nem humano. Sem tela. Passos citados são estimativas.
- Paciente N/A aceito: a lista só aparece no console do profissional. Brief sem PII, PHI ou segredo.

## Pontos positivos

- Resolve NUX-C1: a descoberta vira uma leitura e cada paciente fica a 1 clique (estimativa).
- Mais antigas primeiro evita esquecer uma alergia antiga.
- Só nome, quantidade e data é discreto para uma tela que pode estar visível em consulta.
- "Abrir restrições" leva direto à aba. O bloco respeita a permissão. Vazio, falha e limite de 50 previstos.

## Achados

| ID | Achado | Prioridade | Estado recomendado |
| --- | --- | --- | --- |
| NUX-A1 | Cenário 2: Bruno vê "Nada para conferir" com uma pendência registrada pela colaboradora. Sugestão: vazio "Nada do portal para conferir"; pendências da equipe no BACKLOG | P2 | AVALIAR (texto) + BACKLOG (escopo) |
| NUX-A2 | Lista desatualizada ao voltar da ficha. Reler sempre que "Hoje" voltar a ser exibida | P2 | APROVAR |
| NUX-A3 | "{n} itens" não distingue informação e pedido. Sugestão: "1 informação · 1 pedido" (só categoria). Muda a decisão do proprietário | P3 | AVALIAR |
| NUX-A4 | Data absoluta exige conta. Sugestão: "há 21 dias (12/11)" | P3 | AVALIAR |
| NUX-A5 | "Conferir" não descreve pedidos. Detalhe: "Informações para conferir e pedidos para responder, enviados pelo portal." | P3 | AVALIAR |
| NUX-A6 | Paciente arquivado fica de fora: se ainda consegue enviar pelo portal, o envio some de todas as listas | P2 se consegue enviar; senão N/A | AVALIAR |
| NUX-A7 | Sem a permissão clínica o bloco não aparece | — | JÁ COBERTO |

## Respostas às perguntas do brief

1. "Hoje" > "Pendentes" é onde procuraria. Marcador discreto na lista de pacientes: BACKLOG P3.
2. "{n} itens" basta para ordenar (a data cuida da urgência), não para estimar esforço (NUX-A3, opcional).
3. Deixar de fora as pendências da colaboradora não é perigoso por si só; fica perigoso com vazio ambíguo (NUX-A1).
4. Textos claros; ajustar o vazio (NUX-A1) e o detalhe (NUX-A5).

## Perguntas de produto

- Mostrar a categoria (informação ou pedido) na contagem, ou só a quantidade?
- Um paciente arquivado consegue enviar pelo portal?

## Conclusão

Proporcional; resolve NUX-C1. Seguir para B com NUX-A1, A2 e A6 tratados ou testados; P3 dependem do proprietário. Não é
validação clínica nem R4. Chamadas de ferramenta reportadas: 2 leituras e a entrega.
