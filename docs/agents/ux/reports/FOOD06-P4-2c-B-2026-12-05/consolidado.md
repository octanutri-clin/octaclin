# Consolidado — FOOD06 P4-2c, etapa B (ingredientes e alternativas na conferência da inserção da receita)

- **Modalidade:** um subagente do runtime com o papel `octaclin-nutricionista-ux`, só com `brief.md`. Mesmo modelo do coordenador:
  **não independente**. Sem tela, sem pessoas. Não é validação clínica, jurídica nem R4.
- **Paciente: N/A** — só muda o texto mostrado ao profissional no console; o plano gravado, o portal e o que chega ao paciente não mudam.

| ID | Prioridade | Destino | Como ficou |
| --- | --- | --- | --- |
| NUX-B1 | P2 | BACKLOG (decisão do proprietário) | Restrições visíveis no diálogo de inserção. Hoje a conferência humana fica na publicação (P4-2b) |
| NUX-B2 | P2 | Coberto (verificado no código) | Na prévia, o backend sobrescreve a descrição do item do catálogo pelo nome do catálogo (`servico-porcionamento-receita.ts`, `atualizarItem`); descrição livre só existe em ingrediente sem catálogo |
| NUX-B3 | P2 | APROVAR → aplicado | "Alternativas: Nome, 1 porção · 80 g (liberada ao paciente); …"; Playwright |
| NUX-B4 | P3 | Já atendido | Só a liberada recebe marcação; a interna não tem rótulo |
| NUX-B5 | P3 | APROVAR → aplicado (texto provisório) | "O sistema não comparou estes ingredientes com as restrições do paciente. Confira antes de inserir." |

Pergunta 1 (alternativa interna publicada depois de editada): fora do escopo; a liberação continua decisão explícita do
profissional no editor. Pergunta 3: quantidade, unidade e gramas são obrigatórios na alternativa (schema do item), então sempre há.
