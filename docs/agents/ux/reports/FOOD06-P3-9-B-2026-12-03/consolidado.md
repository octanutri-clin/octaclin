# FOOD06 P3-9 — etapa B, consolidado

- **Base:** branch `claude/food06-p3-9-pendencias-carteira` sobre `main` `548b00b8`, antes do commit. Brief em `brief.md`, parecer em
  `nutricionista.md`.
- **Modalidade:** um subagente do runtime com o papel `octaclin-nutricionista-ux` lido do TOML e só o brief; mesmo modelo, **não
  independente**; sem tela nem pessoas. **Paciente N/A:** só o console do profissional muda.
- **Etapa C:** esta fatia tem uma única superfície e um único papel; a reavaliação de jornada antes de sair do Draft é este
  consolidado com os testes automatizados abaixo. A jornada com pessoas fica no ATV-7.

| ID | Prioridade | Verificação do coordenador | Decisão |
| --- | --- | --- | --- |
| NUX-B1 | P2 hipótese | Título é texto de produto; muda o aprovado no brief A | PERGUNTA AO PROPRIETÁRIO (junto com NUX-A3 e NUX-A4) |
| NUX-B2 | P2 | **Confirmado no código** (`servico-leitura-restricao.listar.spec.ts`, regra Q6): sem a concessão `restricoes.confirmar` o profissional vê na aba só o que ele registrou, e a colaboradora só o que ela registrou. Logo, se o titular não tem a concessão, as declarações e os pedidos do portal desse paciente **não aparecem para ninguém**, nem na lista nem na aba. A lista não cria esse risco (ele já existia na P3), mas não o resolve | CONDIÇÃO DE ATIVAÇÃO (handoff): só ligar a escrita do portal num tenant em que todo titular com pacientes no portal tenha a concessão. BACKLOG: aviso à clínica (ou ao titular) quando há pendência do portal sem ninguém com a concessão. Pergunta ao proprietário se isso precisa virar fatia antes da ativação |
| NUX-B3 | P3 | O backend corta em 51 e não conta o total | BACKLOG |
| NUX-B4 | P3 | O detalhe já diz "enviados pelo portal"; o vazio diz "Nada do portal" | BACKLOG (com o item das pendências da equipe) |
| NUX-B5 | P3 | Não havia teste de teclado | APLICADO: Playwright "só com teclado" (Tab chega ao link com foco visível; Enter abre a aba), desktop e celular. O foco depois do "voltar" é do navegador e do bfcache: SKIPPED, vai para o ATV-7 |

Provas automatizadas da tela: `tests/visual/food06-restricoes-pendencias-carteira.spec.mjs`, 16/16 (8 casos × desktop e celular),
com axe (WCAG 2.2 AA) na região, sem scroll horizontal no celular e nada clínico em Web Storage ou Cache Storage.
