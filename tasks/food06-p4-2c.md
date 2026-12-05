# FOOD06 P4-2c — ingredientes e alternativas da receita na conferência da inserção

Parte da P4-2 (`tasks/food06-p4-2.md`), decisão do proprietário de 2026-12-04 (extras: NUX-A4). Risco **R3**: só interface, sem
BFF, authz, gravação, cálculo nem portal. Flag `restricoes.clinicas` continua desligada; mobile segue NO-GO.

## Fato novo e escopo aprovado (2026-12-05)

O diálogo **"Conferir inserção da receita"** (`components/pacientes/biblioteca-receitas-nutricionais.tsx`) **já listava** os
"Ingredientes ajustados" com nome, quantidade, unidade e gramas. A observação NUX-A4 partiu de um brief que olhou para o diálogo
"Simular alteração alimentar", que só trata de itens. O backend já devolve o nome do catálogo em `descricao`
(`servico-porcionamento-receita.ts`, `atualizarItem`). O proprietário aprovou a **P4-2c reduzida**:

1. Texto fixo, provisório: "O sistema não comparou estes ingredientes com as restrições do paciente. Confira antes de inserir."
2. Linha "Alternativas: …" por ingrediente, com quantidade, unidade e gramas, marcando "(liberada ao paciente)"; sem a linha quando
   não há alternativa.
3. Nome resolvido pelo catálogo (com preparo) quando o ingrediente não tem descrição, em vez de "Ingrediente N".
4. Acessibilidade: título e lista compartilhavam o mesmo `id`; a lista passa a ser nomeada pelo título (`aria-labelledby`).

Nada muda no que é gravado, no cálculo ou no portal. Não há comparação automática com restrições (ATV-1).

## UX B

Um subagente do runtime com o papel `octaclin-nutricionista-ux` (mesmo modelo, **não independente**), só com o brief; sem tela nem
pessoas. Paciente **N/A**: a mudança só altera o texto mostrado ao profissional no console; o plano gravado, o portal e o que o
paciente recebe não mudam. Relatório em `docs/agents/ux/reports/FOOD06-P4-2c-B-2026-12-05/`.

## Provas

TDD: Playwright novo em RED (texto e nome do catálogo ausentes; depois quantidade das alternativas e texto com a ação) antes do GREEN.

| Gate | Resultado |
| --- | --- |
| Playwright `food06-receita-ingredientes` (novo) + `food06-receita-previa` + `food07-metadados-receitas`, desktop e mobile, axe WCAG 2.2 AA no diálogo, ids únicos | PASS (42) |
| `typecheck`, `lint`, `test:linguagem` | PASS |
| `build` | PASS |
| `test:authz` | NA (sem BFF nem permissão alterados) |
| Backend | NA |
| Revisão R4 | NA (R3; sem authz, tenant, PHI novo ou gravação) |
| Leitor de tela real e pessoas | SKIPPED (ATV-7) |
| HawkScan | SKIPPED (sem `HAWK_API_KEY`) |

## Rollback

Reverter o commit. Sem dado persistente, migration ou flag.
