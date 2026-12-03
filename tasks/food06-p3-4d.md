# FOOD06 P3-4d — orientação da reconfirmação depois de tratar a alteração (web)

- **Origem:** decisão do proprietário (2026-12-02) sobre o NUX-02 da UX B da P3-4c: depois de tratar a alteração relatada, a nova
  reconfirmação descreve a lista **atual**. A alteração em si já está na reconfirmação anterior e no histórico da restrição.
- **Escopo:** só web, só texto e associação acessível. Sem backend, sem migration. Flag desligada; ativação bloqueada por ATV-1..9.
  Mobile segue NO-GO. Sem mudança de BFF, autorização ou dados (R1 de interface; a superfície é clínica, então os gates da aba
  rodam inteiros).

## O que entrou

- `DialogoReconfirmacao` recebe `alteracaoPendente`; na conferência geral (nunca na individual), mostra acima do grupo de
  resultados: "Se você já inativou ou corrigiu o que o paciente relatou, escolha o resultado que descreve a lista agora: "Sem
  alteração" se ela está correta, ou "Sem restrições declaradas" se não restou nenhuma. Se ainda não tratou, volte e trate antes de
  registrar." O texto entra no `aria-describedby` do grupo.
- A aba passa `alteracaoSemRegistro(...)` da última versão carregada.

## Provas

- Unitário: `scripts/restricoes-reconfirmacao.spec.ts` (rótulos reais das opções, caso não tratado aponta "Voltar", sem jargão).
- Playwright: `food06-restricoes-prontuario.spec.mjs`, bloco "P3-4d", desktop e mobile, com axe no diálogo; sem a marca e na
  individual não aparece.

## UX B

`docs/agents/ux/reports/FOOD06-P3-4d-B-2026-12-02/`. NUX-01 corrigido. Decisão do proprietário: persistência da marca com
"Pendência mantida" e rótulo "Lista atual correta". BACKLOG: NUX-02.
