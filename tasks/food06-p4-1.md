# FOOD06 P4-1 — restrições no editor do plano (NUX-C6)

- **Origem:** NUX-C6 da UX C final da P3 ("restrições ausentes onde a prescrição acontece"). Decisão do proprietário de
  2026-12-03: "o acesso às restrições a partir do editor de plano entra na P4, como primeira fatia (painel só de leitura)".
- **Risco:** R4 (PHI na tela do profissional). Só web: sem BFF, rota, backend, migration ou permissão nova. Flags desligadas
  (`restricoes.clinicas` no tenant e `OCTACLIN_WEB_RESTRICOES_CLINICAS` na web); ativação bloqueada por ATV-1..9; mobile NO-GO.
- **Critério:** avança M11-C2 só na exibição ao prescritor. O plano **continua sem consumir** restrições (sem marcação, alerta,
  bloqueio ou compatibilidade); isso é a próxima fatia da P4.

## O que entrou

- `lib/restricoes-prontuario.ts`: `resumirRestricoesPlano`, pura. Usa a mesma separação da aba (`separarRestricoesProntuario`):
  confirmadas e em reavaliação listadas (confirmadas primeiro; dentro, grave, moderada, leve, não informada; empate na ordem da
  API), até 5, e o resto em `restantes`; pendentes só na contagem; `vazio` com o mesmo critério do texto de ausência da aba.
- `lib/textos-restricoes-prontuario.ts`: `TEXTOS_RESTRICOES_PLANO` (provisórios, ver abaixo).
- `components/pacientes/restricoes-no-plano.tsx`: bloco "Restrições alimentares" no topo da aba "Plano alimentar", com o aviso
  fixo da aba em todos os estados, a lista, "E mais N restrições.", a contagem para conferir, os textos de vazio, de escopo
  "autoria" e de falha, "Tentar novamente" e "Abrir restrições". Relê a lista a cada entrada na aba (mesma leitura `no-store` da
  aba); `AbortController` e sequência descartam resposta tardia. Classe `nao-imprimir` e fora da folha de impressão.
- `components/pacientes/prontuario-paciente.tsx`: monta o bloco com a área de restrições ligada; "Abrir restrições" usa
  `solicitarTrocaAba('restricoes')`, o mesmo caminho das abas (diálogo de saída com plano não salvo, "Salvar e sair").
- **Defeito achado no teste e corrigido antes do commit:** com a mesma `key` do editor (irmãos), o bloco aparecia duas vezes e uma
  cópia ficava velha. A `key` do bloco é própria; o Playwright exige um bloco só.

## Textos provisórios (pendentes do proprietário)

"N informações para conferir. Elas não aparecem nesta lista." (singular "1 informação… Ela…"); "E mais N restrições.";
"Nenhuma restrição confirmada ou em reavaliação."; "Você não registrou restrições para este paciente. Pode haver registros de
outros profissionais que você não vê."; "Não foi possível carregar as restrições agora. Confira a aba Restrições antes de
prescrever."; limite de 5 linhas. Os demais textos já existiam na aba.

## Provas (TDD; RED antes do GREEN)

- Unidade (`scripts/restricoes-prontuario.spec.ts`, em `test:restricoes:bff` e `test:authz`): contagem igual à aba, ordem,
  limite, pendentes/inativas/rejeitadas/preferências fora das linhas, `vazio`, textos sem "compatível/ok/verificado/seguro/liberado".
- Playwright (`tests/visual/food06-restricoes-editor-plano.spec.mjs`, desktop e celular, axe WCAG 2.2 AA): área desligada sem
  bloco e sem leitura; bloco único; linha com situação em texto; contagem igual à aba; sem observação, ids, enums e botões por
  linha; "Abrir restrições" abre a aba; ordem e "E mais 2"; vazio, só pendentes, escopo "autoria" e falha (nunca o texto de
  ausência; aviso e link mantidos; tentar de novo carrega); ida e volta depois de confirmar; nada no Web Storage; impressão sem
  o bloco; celular sem rolagem horizontal.
- **SKIPPED:** E2E do diálogo de saída a partir do bloco: o plano sintético do fixture `console-pa06` não abre em edição (o
  rascunho editável é de outro fixture). O bloco chama a mesma função das abas, cujo diálogo é coberto por
  `console-regression.spec.mjs` ("Salvar e sair").

## Revisão R4

(preenchida depois da revisão)

## UX

- A: `docs/agents/ux/reports/FOOD06-P4-1-A-2026-12-04/`. B: `docs/agents/ux/reports/FOOD06-P4-1-B-2026-12-04/`.
- Nutricionista, um subagente por etapa, só com o brief: não independente, sem tela nem pessoas. **Paciente N/A:** o bloco é só
  da tela do profissional; portal e impressão não mudam (impressão provada no Playwright).

## Rollback

Sem dado nem migration. Reverter o commit remove o bloco; a aba "Restrições" continua igual.
