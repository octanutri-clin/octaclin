# Consolidado — FOOD06 M12-3b, etapa B e revisão R4 web

- **Modalidade:**
  - um subagente do runtime com o papel `octaclin-nutricionista-ux` como prompt, só com o brief (`brief.md`) e sem ferramentas;
  - um revisor R4 (`tenant-security-reviewer`) com leitura do diff e execução dos testes da lib e do BFF.
- **Independência:** os dois usam o mesmo modelo do coordenador e **não são independentes**.
- **Paciente:** N/A. Só o editor do profissional muda.
- **Limitações:** sem pessoas reais e sem leitor de tela manual (ATV-7).
- **Falha de processo registrada:** o primeiro envio ao revisor UX saiu sem o brief, porque o placeholder não foi expandido. O
  revisor devolveu SKIPPED com motivo, e esse retorno foi descartado. O parecer válido (`nutricionista.md`) foi feito com o brief
  completo.

## UX B (nutricionista)

Sem P0 nem P1.

| ID | Prior. | Destino |
| --- | --- | --- |
| NUX-B-01 | P2 | Aplicado. O diálogo lista "Conteúdo das alternativas" com as alterações de cada alternativa, coberto no Playwright |
| NUX-B-02 | P2 | BACKLOG. "Cenário" e "alternativa" convivem desde a M12-2; unificar exige revisar todos os textos do painel e dos diálogos |
| NUX-B-03 | P2 | Aplicado. "Aplicadas nesta ordem" saiu e ficou "gravadas juntas". O backend resolve os itens antes das receitas, então a ordem não muda os totais; ela só entra no fingerprint |
| NUX-B-04 | P2 | BACKLOG prioritário: remover uma alteração da alternativa |
| NUX-B-05 | P2 | BACKLOG, igual ao NUX-04 da etapa A: indicar qual alteração falhou depende do índice no backend |
| NUX-B-06 | P2 | BACKLOG. A lista fica no item da alternativa, junto do botão "Aplicar", e o cabeçalho da coluna repete as alterações. Repetir a lista na confirmação fica para depois |
| NUX-B-07 | P3 | Coberto. Sem alternativa receptora e com o painel cheio, vale o texto da M12-2: "Remova um cenário no painel…" |
| NUX-B-08 | P3 | Aplicado: "alterações da Alternativa N" |
| NUX-B-09 | P3 | BACKLOG: atalho do diálogo para o painel |

## R4 web

Veredito: aprovável, sem P0 nem P1.

| ID | Prior. | Destino |
| --- | --- | --- |
| P2-1 | P2 | Aplicado. Um resultado só é preso à alternativa se a lista de alterações for a mesma (mesma referência) usada no cálculo; senão é descartado. `adicionarCenario` usa atualização funcional. Teste RED → GREEN: "M12-3 resultado que chega depois de adicionar uma alteração é descartado", em desktop e celular |
| P3-1 | P3 | Comentário da rota corrigido. A dívida do proxy (corpo de erro repassado na resposta HTTP) continua registrada para a reauditoria de lacunas |
| P3-2 | P3 | Aplicado. Um 200 que não é JSON vira 502 ao comparar e ao aplicar. Teste RED → GREEN |
| P3-3 | P3 | Aplicado. Depois de aplicar, só sai da lista a alternativa com a mesma lista aplicada; uma alteração adicionada durante a aplicação fica na lista |
