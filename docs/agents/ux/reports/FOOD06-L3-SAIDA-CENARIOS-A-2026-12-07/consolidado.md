# Consolidado — FOOD06 L3: sair do editor com cenários (etapa A)

## Contexto e execução

- **Escopo:** L3 da reauditoria de 2026-12-06 (NUX-B-2, P1). O proprietário escolheu a **opção B** em 2026-12-07: perguntar
  antes de sair do editor quando há cenários não aplicados. Branch `claude/food06-l3-confirmar-saida-cenarios`, empilhada na L4
  (#666).
- **Modalidade:** um subagente do runtime, com as instruções de `.codex/agents/octaclin-nutricionista-ux.toml` como prompt. Foi
  uma instância nova, sem o histórico da conversa. Usa o mesmo modelo do coordenador, então **não é independente**.
- **Paciente: N/A.** Os cenários existem só no editor do profissional. Nada muda no portal nem no que o paciente vê. O descarte
  não grava nada.
- **Limitações:** sem pessoas reais, sem leitor de tela real e sem validação clínica.

## Consolidação

| ID | Prioridade | Estado | Motivo |
| --- | --- | --- | --- |
| NUX-01 | P2 | BACKLOG / decisão do proprietário | Muda a decisão da M12 etapa A (descartar ao sair). Não entra sem aprovação |
| NUX-02 | P2 | APROVAR (aplicado) | Com cenários pendentes, o botão vira "Salvar rascunho e sair". Sem cenários, continua "Salvar e sair", e os testes existentes não mudam |
| NUX-03 | P2 | APROVAR (aplicado) | A frase entra nos dois diálogos de saída e no de troca de plano |
| NUX-04 | P2 | SEM AÇÃO | O editor já recusa um cenário repetido, e todo cenário nasce de uma alteração proposta. Um cenário igual ao rascunho só aparece depois de uma edição. Fica como pergunta no backlog |
| NUX-05 | P1 | APROVAR (testado) | A troca de aba usa a guarda existente, que só muda a aba depois de confirmar. A troca de plano para antes de `carregar`. O Playwright confere que, depois de "Continuar comparando", a aba, o plano (`aria-current`, nenhum pedido ao plano B) e o cenário continuam iguais, e que depois de descartar o cenário não volta. A mutação que tira as duas guardas derruba 4 dos 6 testes novos |
| NUX-06 | P2 | APROVAR (testado) | `beforeunload` dispara só com cenários e não dispara depois de remover o último |
| NUX-07 | P2 | Em parte | Esc equivale a continuar, e o foco volta ao botão do plano (testado). O foco inicial cai em "Fechar", o primeiro botão do `ModalConfirmacao` compartilhado e uma ação não destrutiva. Mover o foco para "Continuar comparando" ou trocar para `alertdialog` mexe no modal de todo o console: BACKLOG |
| NUX-08 | P3 | BACKLOG | Fora do escopo |
| NUX-09 | P3 | APROVAR (aplicado) | "aplique-o ao rascunho" usa o mesmo verbo do botão "Aplicar Alternativa N ao rascunho" |

## Textos finais

- Só cenários: título "Descartar cenários". Mensagem "Você tem 1 cenário não aplicado. Ao sair, ele será descartado. O rascunho
  salvo não muda. Para manter um cenário, aplique-o ao rascunho antes de sair." (no plural: "Você tem N cenários não aplicados. Ao
  sair, eles serão descartados."). Botões "Descartar cenários e sair" e "Continuar comparando".
- Rascunho não salvo com cenários: o diálogo "Sair sem salvar" de sempre, com o acréscimo "Os cenários não aplicados também serão
  descartados. Para manter um cenário, aplique-o ao rascunho antes de sair." e o botão "Salvar rascunho e sair".
- Troca de plano: título "Trocar de plano". Mensagem "O cenário deste rascunho será descartado." (ou "Os N cenários deste
  rascunho serão descartados.") seguida de "O rascunho salvo não muda. Para manter um cenário, aplique-o ao rascunho antes de
  sair." Botões "Descartar cenários e trocar" e "Continuar comparando".

## Manifesto

| Item | Valor |
| --- | --- |
| Brief | `brief.md`, sha256 `72c0e94128b9c9ca623df56d14466cb0745c590a3368bcec8cd098aaef1f1578` |
| Papel | `.codex/agents/octaclin-nutricionista-ux.toml`, sha256 `6259b40a98e2c49053cbc6adbc0c59d0312b14e191b228ab73de2f2eac53af6d` |
| Execução | 2026-12-07, uma instância, saída condensada em `nutricionista.md` |
| Paciente | N/A, justificado acima |
