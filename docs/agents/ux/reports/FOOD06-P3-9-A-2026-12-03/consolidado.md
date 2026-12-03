# FOOD06 P3-9 — etapa A, consolidado

- **Base:** `main` em `548b00b8`. Etapa A antes de implementar; brief em `brief.md`.
- **Modalidade:** um subagente do runtime desta sessão, com o papel `octaclin-nutricionista-ux` lido do TOML e o brief. Reportou 2
  leituras. Mesmo modelo do coordenador: **não independente**. Sem tela nem pessoas.
- **Paciente: N/A.** A lista só existe no console do profissional; não muda texto, visibilidade, notificação nem documento do
  portal. O revisor concordou.
- Isto não substitui CI, acessibilidade automatizada, R4, validação clínica (ATV-1) nem teste com pessoas (ATV-7).

| ID | Achado | Prioridade | Verificação do coordenador | Decisão |
| --- | --- | --- | --- | --- |
| NUX-A1 | Vazio ambíguo quando só há pendência registrada pela equipe | P2 | Confirmado: por decisão de escopo, só entram itens do portal | APLICADO: vazio "Nada do portal para conferir". Pendências da equipe na lista: BACKLOG |
| NUX-A2 | Lista velha ao voltar da ficha | P2 | Navegação interna monta o bloco de novo; troca de aba do navegador e volta pelo histórico (bfcache) não | APLICADO: relê em `visibilitychange` (visível) e `pageshow` persistido; teste Playwright |
| NUX-A3 | "{n} itens" não separa informação e pedido | P3 | Muda a decisão do proprietário ("só quantidade") | PERGUNTA AO PROPRIETÁRIO; não implementado |
| NUX-A4 | Data absoluta exige conta | P3 | Melhoria de leitura | PERGUNTA AO PROPRIETÁRIO; não implementado |
| NUX-A5 | "Conferir" não descreve pedidos | P3 | Texto | APLICADO: detalhe "Informações para conferir e pedidos para responder, enviados pelo portal." |
| NUX-A6 | Paciente arquivado fica de fora | P2 se puder enviar | **JÁ COBERTO**: o seletor do portal exclui ficha arquivada ou excluída (`servico-portal-restricoes.ts`, consulta de pacientes); a lista usa a mesma regra | — |
| NUX-A7 | Sem a concessão o bloco não aparece | — | Coberto por teste (403 esconde) | JÁ COBERTO |

Marcador na lista de pacientes: BACKLOG P3 (resposta 1 do revisor).
