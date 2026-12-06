# Consolidado — FOOD06 P4-2b, etapa B (diálogo de conferência na publicação)

- **Modalidade:** um subagente do runtime desta sessão com o papel `octaclin-nutricionista-ux`, lendo só o papel e o `brief.md`
  (descrição em texto da tela que os testes provam). Mesmo modelo do coordenador: **não independente**. Sem tela, sem pessoas.
  Não é validação clínica, jurídica nem R4.
- **Parecer:** `nutricionista.md` (transcrição resumida fiel).
- **Paciente: N/A** — o diálogo existe só na tela do profissional e nada muda no que o portal mostra; o plano publicado é o mesmo.

| ID | Prioridade | Destino | Como ficou |
| --- | --- | --- | --- |
| NUX-B1 | P1 cond. | APROVAR → aplicado | A contagem "para conferir" aparece em todos os estados; sem clínica e com pendências, o texto genérico "se tiver dúvida" sai. Playwright com 0 clínicas + 1 pendência |
| NUX-B2 | P2 | APROVAR → aplicado | Rótulo "Conferi este plano em relação à restrição clínica acima" / "às N restrições clínicas acima" (escolhas não entram) |
| NUX-B3 | P2 | APROVAR → aplicado | Alteradas mostram "Antes: …"; linha "N restrição(ões) deixou(aram) de valer desde a sua conferência: …" |
| NUX-B4 | P2 | APROVAR → aplicado | Mensagem "O plano não foi publicado: as restrições do paciente mudaram…" com `role="alert"` recebe o foco |
| NUX-B5 | P2 | APROVAR → aplicado / BACKLOG | Bloqueio diz que o rascunho continua salvo e quem pode publicar. Aviso antecipado no editor: BACKLOG (decisão do proprietário) |
| NUX-B6 | P3 | BACKLOG | Atalho para a aba Restrições sem perder o rascunho |
| NUX-B7 | P2 | Coberto (documentado) | O backend confere `rascunhoRevisaoEsperada` antes da conferência; rascunho velho é recusado (P4-2a) |
| NUX-B8 | P3 | Coberto | Sucesso continua "Plano publicado para o paciente.", sem dizer que o sistema validou |

## Perguntas de produto (para o proprietário, sem implementação)

1. Pendências informadas pelo paciente continuam fora do bloqueio (só informadas no diálogo)?
2. Registro visível de quem conferiu e quando (hoje só auditoria no backend)?
