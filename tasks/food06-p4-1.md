# FOOD06 P4-1 — restrições no editor do plano (NUX-C6)

- **Origem:** NUX-C6 da UX C final da P3 ("restrições ausentes onde a prescrição acontece"). Decisão do proprietário de
  2026-12-03: "o acesso às restrições a partir do editor de plano entra na P4, como primeira fatia (painel só de leitura)".
- **Risco:** R4 (PHI na tela do profissional). Só web: sem BFF, rota, backend, migration ou permissão nova. Flags desligadas
  (`restricoes.clinicas` no tenant e `OCTACLIN_WEB_RESTRICOES_CLINICAS` na web); ativação bloqueada por ATV-1..9; mobile NO-GO.
- **Critério:** avança M11-C2 só na exibição ao prescritor. O plano **continua sem consumir** restrições (sem marcação, alerta,
  bloqueio ou compatibilidade); isso é a próxima fatia da P4.

## O que entrou

- `lib/restricoes-prontuario.ts`: `resumirRestricoesPlano`, pura. Usa a mesma separação da aba (`separarRestricoesProntuario`):
  confirmadas e em reavaliação listadas por gravidade (grave, moderada, leve, não informada ou escolha), depois confirmadas antes de
  em reavaliação, depois a ordem da API; **as graves nunca ficam de fora** (NUX-B1) e as demais completam até 5; o resto (nunca
  grave) em `restantes`; pendentes só na contagem; `vazio` com o mesmo critério do texto de ausência da aba.
- `lib/textos-restricoes-prontuario.ts`: `TEXTOS_RESTRICOES_PLANO` (provisórios, ver abaixo).
- `components/pacientes/restricoes-no-plano.tsx`: bloco "Restrições alimentares" no topo da aba "Plano alimentar", com o aviso
  fixo da aba em todos os estados, a contagem para conferir antes da lista (NUX-B3), a lista, "E mais N restrições, nenhuma
  grave.", "Carregando restrições…" só para leitor de tela enquanto carrega (NUX-B4), os textos de vazio, de escopo
  "autoria" e de falha, "Tentar novamente" e "Abrir restrições". Relê a lista a cada entrada na aba (mesma leitura `no-store` da
  aba); `AbortController` e sequência descartam resposta tardia. Classe `nao-imprimir` e fora da folha de impressão.
- `components/pacientes/prontuario-paciente.tsx`: monta o bloco com a área de restrições ligada e `pacientes.ler` (como a aba
  "Restrições"); "Abrir restrições" usa
  `solicitarTrocaAba('restricoes')`, o mesmo caminho das abas (diálogo de saída com plano não salvo, "Salvar e sair").
- **Defeito achado no teste e corrigido antes do commit:** com a mesma `key` do editor (irmãos), o bloco aparecia duas vezes e uma
  cópia ficava velha. A `key` do bloco é própria; o Playwright exige um bloco só.

## Textos provisórios (pendentes do proprietário)

"N informações para conferir. Elas não aparecem nesta lista." (singular "1 informação… Ela…"); "E mais 1 restrição, não grave." /
"E mais N restrições, nenhuma grave."; "Ainda não há restrições confirmadas ou em reavaliação."; "Você não registrou restrições
para este paciente. Pode haver registros de outros profissionais que você não vê."; "Não foi possível carregar as restrições
agora. Confira a aba Restrições antes de prescrever."; "Carregando restrições…"; limite de 5 linhas (fora as graves). Os demais
textos já existiam na aba.

## Provas (TDD; RED antes do GREEN)

- Unidade (`scripts/restricoes-prontuario.spec.ts`, em `test:restricoes:bff` e `test:authz`): contagem igual à aba, ordem por
  gravidade, graves nunca cortadas, limite, pendentes/inativas/rejeitadas/preferências fora das linhas, `vazio`, textos sem "compatível/ok/verificado/seguro/liberado".
- Playwright (`tests/visual/food06-restricoes-editor-plano.spec.mjs`, desktop e celular, axe WCAG 2.2 AA): área desligada sem
  bloco e sem leitura; bloco único; linha com situação em texto; contagem igual à aba; sem observação, ids, enums e botões por
  linha; "Abrir restrições" abre a aba; grave em reavaliação na 1ª linha e "E mais 1 restrição, não grave."; vazio, só pendentes
  (contagem primeiro, nada começa com "Nenhuma restrição"), escopo "autoria" e falha (nunca o texto de ausência; aviso e link
  mantidos; tentar de novo carrega); carregando devagar sem texto de ausência; ida e volta depois de confirmar; nada no Web Storage; impressão sem
  o bloco; celular sem rolagem horizontal.
- **SKIPPED:** E2E do diálogo de saída a partir do bloco: o plano sintético do fixture `console-pa06` não abre em edição (o
  rascunho editável é de outro fixture). O bloco chama a mesma função das abas, cujo diálogo é coberto por
  `console-regression.spec.mjs` ("Salvar e sair").

- Regressão do prontuário (`console-regression.spec.mjs -g prontuario`, desktop e celular): 139/142 na primeira rodada, feita em
  paralelo com outras execuções e com edições do código. Repetida isolada: "combina respostas históricas…" passa; "reordena
  refeições pela alça de teclado…" **falha também com o `prontuario-paciente.tsx` da `main`** (botão de arrastar ainda
  `aria-disabled`), então é falha anterior a esta fatia neste ambiente, não causada por ela. Fica registrada para investigação
  separada; o CI é a prova.

## Revisão R4

`tenant-security-reviewer`, mesmo modelo: **não independente**. Sem ALTA e sem MÉDIA. Confirmados: o bloco só monta com a aba do
plano e a área de restrições; usa a rota existente (BFF com `pacientes.ler`, flag web, UUID e projeção; escopo, carteira e
concessão no backend); `colaborador=false` correto (Collaborator não tem `planos_alimentares.ler`); resposta tardia descartada
por `key`, abort e sequência; nada em Web Storage, Cache Storage, console ou telemetria; nenhum texto do backend; fora da impressão
por duas barreiras; falha fechado (lista inválida vira falha, nunca vazio); `key` corrigida.

- INFO aplicada: o bloco também exige `pacientes.ler` no cliente, como a aba "Restrições" (só esconde; quem decide é o backend).
- BAIXA (arquivos gerados pelo `next dev`, `AGENTS.md` e `next-env.d.ts`): conferido que ficaram fora dos commits.
- INFO sem mudança: "Tentar novamente" sem `signal` (descartado pela sequência); o cliente confia na projeção do BFF, como a aba.

## UX

- A: `docs/agents/ux/reports/FOOD06-P4-1-A-2026-12-04/`. B: `docs/agents/ux/reports/FOOD06-P4-1-B-2026-12-04/`.
- Nutricionista, um subagente por etapa, só com o brief: não independente, sem tela nem pessoas. **Paciente N/A:** o bloco é só
  da tela do profissional; portal e impressão não mudam (impressão provada no Playwright).

## Rollback

Sem dado nem migration. Reverter o commit remove o bloco; a aba "Restrições" continua igual.

## Aprovação do proprietário (2026-12-04)

Textos provisórios e o limite de 5 linhas (graves sempre mostradas) aprovados pelo proprietário depois do merge da #636.
Registro feito na PR da P4-2a, porque a #636 já estava integrada.
