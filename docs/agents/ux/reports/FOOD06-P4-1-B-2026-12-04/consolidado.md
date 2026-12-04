# Consolidado — FOOD06 P4-1, etapa B (restrições no editor do plano, NUX-C6)

- **Modalidade:** um subagente do runtime desta sessão com o papel `octaclin-nutricionista-ux`, lendo só o papel e o `brief.md`
  (descrição em texto da tela que os testes provam). Mesmo modelo do coordenador: **não independente**. Sem tela, sem pessoas.
  Não é validação clínica, jurídica nem R4.
- **Parecer:** `nutricionista.md` (conteúdo integral, com ajustes só de formatação Markdown).
- **Paciente: N/A** (mesma justificativa da etapa A: o bloco é só da tela do profissional; impressão provada no Playwright).

| ID | Prioridade | Destino | Como ficou |
| --- | --- | --- | --- |
| NUX-B1 | P1 | AVALIAR → aplicado | Ordem por gravidade antes da situação (grave em reavaliação vem antes de moderada confirmada); **as graves nunca ficam de fora** do limite de 5. Teste de unidade e Playwright com o cenário do revisor (Camarão grave em reavaliação + 5 não graves: Camarão na 1ª linha) |
| NUX-B2 | P2 | AVALIAR → aplicado (texto) | "E mais 1 restrição, não grave." / "E mais N restrições, nenhuma grave." (verdade por construção, porque as graves sempre aparecem). Expandir no lugar → BACKLOG |
| NUX-B3 | P2 | APROVAR → aplicado | A contagem "para conferir" vem antes da lista; o texto passou a "Ainda não há restrições confirmadas ou em reavaliação." Teste: depois do aviso, a primeira linha é a contagem; nenhuma linha começa com "Nenhuma restrição" |
| NUX-B4 | P2 | APROVAR → aplicado | Carregando: esqueleto com "Carregando restrições…" para leitor de tela; teste com resposta atrasada sem "Nenhuma", "Ainda não há" nem "Ausência" antes da resposta |
| NUX-B5 | P3 | BACKLOG | "Confirmada por profissional" |
| NUX-B6 | P3 | BACKLOG / limitação | Anúncio ao voltar para leitor de tela: depende de teste com tecnologia assistiva real (ATV-7) |

## Para o proprietário

Os textos novos continuam provisórios (lista em `tasks/food06-p4-1.md`), agora com os ajustes de B2, B3 e B4.
