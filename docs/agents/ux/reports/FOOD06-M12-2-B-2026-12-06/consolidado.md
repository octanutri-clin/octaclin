# FOOD06 M12-2 — consolidação B e R4 web (2026-12-06)

Etapa B: um subagente do runtime (nutricionista), com o papel fornecido como prompt, só com o brief sintético (`brief.md`), sem ver
a tela e sem ferramentas. Revisão R4: subagente `tenant-security-reviewer`. Ambos usam o mesmo modelo do coordenador, então não são
independentes. Paciente: N/A, porque o painel é só do profissional, no editor, e nada muda no portal. Sem P0. As decisões da etapa A
(NUX-A-01..03) não foram reabertas.

## UX B (`nutricionista.md`)

| ID | Prio | Decisão | Prova |
| --- | --- | --- | --- |
| NUX-B-1 | P1 | APLICADO. Um 409 ao aplicar põe o editor em conflito. A mensagem diz que os cenários continuam na lista, aponta "Reconciliar" no topo do editor e avisa que recarregar a página descarta os cenários. Reconciliar ("Descartar e recarregar") preserva os cenários porque o rascunho é o mesmo; o painel pede "Retome a edição nesta aba" e, depois, recalcular habilita aplicar | Playwright "falha ao aplicar mantém os cenários…": 409 na confirmação, Reconciliar, Editar nesta aba, cenários preservados, recalcular, sem eco do backend |
| NUX-B-2 | P1 | BACKLOG, decisão do proprietário. Descartar ao sair foi decidido na etapa A; confirmar antes de sair muda a navegação do prontuário | — |
| NUX-B-3 | P2 | BACKLOG. Isolar a falha por cenário em "Recalcular todos" exige uma chamada por alternativa ou o motivo por alternativa no backend (M12-1 devolve 409 único). Hoje "Recalcular este cenário" resolve um por um | — |
| NUX-B-4 | P2 | BACKLOG. Meta do plano sem virar adequação: pergunta de produto | — |
| NUX-B-5 | P2 | BACKLOG. Desfazer a aplicação | — |
| NUX-B-6 | P2 | BACKLOG. Resumo compacto de todas as alternativas no celular | — |
| NUX-B-7 | P2 | BACKLOG. Gramas equivalentes da porção da receita | — |
| NUX-B-8 | P3 | BACKLOG. Não reutilizar números de "Alternativa N" | — |
| NUX-B-9 | P3 | BACKLOG (é o NUX-A-04 que já está lá). Micronutrientes com maior variação primeiro | — |

## R4 web (`r4.md`)

| ID | Decisão |
| --- | --- |
| P2-1 ordem de merge | Declarado na PR e em `tasks/food06-m12-2.md`: a #645 precisa ser mergeada antes. Sem o backend, o 404 invalida o editor (tratamento atual de 404) |
| P2-2 ruído de ferramenta | `octaclin-web/AGENTS.md` e `octaclin-web/next-env.d.ts` foram revertidos antes do commit |
| P3-1 proxy repassa o corpo de erro | Anterior à PR, vale para todas as rotas de `_proxy.ts`. A UI não exibe esse corpo (testes com canário). Fica registrado como dívida no BACKLOG |
| P3-2 cenários reaparecem ao voltar ao plano | APLICADO. Trocar de plano ou de rascunho zera os cenários; o recarregamento depois de aplicar os preserva |
| P3-3 409 no cálculo não invalida o editor | ACEITO. O 409 de cenário pode ser só de um item, e invalidar impediria o "Recalcular este cenário" (NUX-A-02) |
| P3-4 controlador de aplicar fora de `controle` | ACEITO E DOCUMENTADO. Testei colocar o controlador ali, e o recarregamento depois de aplicar abortou a confirmação já aceita (o Playwright falhou). Mantido como estava, com comentário; o editor confere a base depois de cada await |
| P3-5 lacunas de teste | Adicionados: IndexedDB e Cache Storage sem dado, 403 no cálculo sem eco e sem aplicar, 409 ao aplicar. Troca de plano com cálculo em voo continua sem teste de navegador; a proteção é o descarte por `geracao` e `key` |
