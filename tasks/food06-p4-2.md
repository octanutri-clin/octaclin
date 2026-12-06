# FOOD06 P4-2 — conferência das restrições ao publicar o plano

## Objetivo e decisões do proprietário (2026-12-04)

O sistema ainda não compara alimentos com restrições: não existe ligação entre o texto da restrição ("Amendoim") e o catálogo,
nem regra clínica validada (ATV-1). Por isso a P4-2 não verifica alimentos; ela exige uma **conferência humana** registrada.

Decisões, tomadas depois da UX A (`docs/agents/ux/reports/FOOD06-P4-2-A-2026-12-04/`):

1. **Onde:** na **publicação** do plano, que cobre o editor livre e o simulador. Uma marcação por versão publicada.
2. **Sem a concessão** `restricoes.confirmar` (escopo autoria, Q6): se o paciente tem restrição clínica de outro autor, a
   publicação fica **bloqueada**, com aviso genérico ("peça a quem tem a permissão clínica"), sem conteúdo.
3. **Extras incluídos:** escolhas como linha informativa na conferência; ingredientes da receita na prévia do simulador.

## Fatias

| Fatia | Escopo | Risco | Estado |
| --- | --- | --- | --- |
| **P4-2a** backend | Leitura da conferência (rota sob a flag) e exigência na publicação | R4 | #640, mergeada |
| **P4-2b** web | BFF da conferência, diálogo de publicação com a lista, marcação, destaque do que mudou, falha com "Tentar de novo", escolhas | R4 | #641, mergeada |
| **P4-2c** web | Reduzida (fato novo: a lista já existia): alternativas, aviso de não comparação, nome do catálogo, `id` único — ver `tasks/food06-p4-2c.md` | R3 | #644 |

**Ordem de ativação:** a web da P4-2b precisa estar no ambiente **antes** de ligar a flag `restricoes.clinicas`. Com a flag ligada
e a web antiga, publicar o plano de um paciente com restrição clínica confirmada responde 409 (a web antiga não envia a impressão).
A flag continua desligada; a ativação segue bloqueada por ATV-1..9.

## P4-2a — contrato

- `POST pacientes/:pacienteId/restricoes/conferencia-publicacao`, corpo `{}`. Guardas JWT, papel `Professional`, permissões
  `pacientes.ler` e `planos_alimentares.gerenciar`, flag `restricoes.clinicas`. No serviço, na transação do tenant: read committed,
  carteira provada por `autorizarPendenciaRestricao` (só `profissional`), concessão sob lock, leitura verificada contra o histórico
  (`lerRestricoesVerificadas`, extraída da listagem sem mudar o comportamento dela), uma auditoria `restricoes.conferencia_consultar`
  sem conteúdo. Resposta `private, no-store`:
  `{ escopo, exigeConferencia, registrosNaoVisiveis, clinicas[], escolhas[], paraConferir, impressao }`. Cada item:
  `{ id, estado, alvoDeclarado?, subtipoClinico?, gravidade?, classificacaoPeloPaciente? }`; sem observação, autor, revisão ou origem.
- O que exige conferência: restrição **clínica confirmada**, ativa ou em reavaliação. Escolhas confirmadas são informação.
  Pendentes só contam (`paraConferir`, só as visíveis). Rejeitadas, inativas e preferências ficam fora.
- **Impressão:** sha256 de `[id, revisao, estado, confirmacao, natureza]` das clínicas e escolhas que contam **e que o usuário vê**
  (com a concessão, todas), ordenado por id (comparação binária), com a versão `food06-conferencia-publicacao-v1`. Não depende da
  ordem, da observação nem de pendências novas. Clínica invisível não entra no hash: ela bloqueia por `registrosNaoVisiveis`
  (revisão R4, MÉDIA 1).
- **Publicação** (`POST .../publicacao`, DTO `PublicacaoPlanoDto` = pré-condição + `restricoesConferidas?`, 64 hexadecimais
  minúsculos; `null` recusado; revisar e demais transições não aceitam o campo). A flag é lida antes da transação. Ligada: depois da
  carteira, dos locks do plano e do rascunho, da revisão e do conteúdo, a mesma leitura roda na transação da publicação. O escopo
  (tenant da transação igual ao do usuário, read committed, caixa normalizada, concessão sob lock) é resolvido **antes** de travar o
  paciente, na ordem global de locks. Falha de integridade ou limite na leitura vira "Operação indisponível ou concorrente." Então:
  registros não visíveis → 409 "Há restrições registradas que você não vê. Peça a quem tem a permissão clínica para conferir e
  publicar."; exige conferência (ou impressão enviada) e a impressão difere → 409 "As restrições do paciente mudaram ou não foram
  conferidas. Confira a lista atual antes de publicar." A recusa não altera nada. A auditoria ganha só
  `conferenciaRestricoesAplicada: true` (nem o resultado, que revelaria se o paciente tem restrição clínica, nem a impressão).
- Desligada: publicação idêntica à anterior, sem ler restrições.
- `ConferenciaRestricoesPublicacao` é obrigatória na injeção do `ServicoPlanosAlimentares` (sem `@Optional`): no módulo, a ausência
  do provedor falha no bootstrap. Só construções manuais de teste ficam sem ela.

## Provas (P4-2a)

TDD: RED da conferência (módulo ausente) e da publicação (construtor sem o oitavo parâmetro) antes do GREEN. O teste HTTP da rota
foi escrito logo depois do controlador, não antes; ele cobre guardas reais, flag, papéis, permissão, corpo, projeção e erros sem eco.

| Gate | Resultado |
| --- | --- |
| Testes novos (conferência 20, publicação 4, HTTP 6, DTO/injeção 4) | PASS |
| Suíte backend completa (`jest`) | PASS: 470 suítes, 5.594 testes; 18 suítes/372 testes SKIPPED (integração sem banco) |
| `tsc --noEmit`, `build` | PASS |
| `test:redacao-auditoria`, `audit:redacao-auditoria` | PASS, depois de trocar o resultado na auditoria por booleano de presença e registrar a chave com justificativa |
| `test:guardas-controladores`, `audit:migracoes-fora-de-banda` | PASS |
| Lint backend | NA: o backend não tem configuração de ESLint |
| PostgreSQL/RLS (testcontainers) | SKIPPED: sem daemon Docker nesta sessão. Sem DDL; a leitura usa as tabelas e a RLS existentes |
| Web, Playwright, `test:authz` web | NA nesta fatia |

## Revisão R4 (2026-12-04)

`tenant-security-reviewer`, subagente do mesmo modelo, **não independente**, somente leitura, sobre o commit `194e6211`. Sem achado
ALTO nem vazamento entre tenants ou carteiras.

| Achado | Tratamento |
| --- | --- |
| MÉDIA 1: no escopo autoria, a impressão incluía escolhas de outros autores e permitia inferir que existem ou mudaram (escolha pode ser dado sensível) | Corrigido: impressão só sobre o visível; teste "não muda com escolha alheia nova ou alterada" |
| BAIXA 2: publicação travava paciente e plano antes de usuário e concessão (inverte a ordem global) | Corrigido: `resolverEscopo` antes de `garantirPacienteNoEscopo`; teste de ordem |
| BAIXA 3: tenant da transação e do usuário podiam divergir e dar lista vazia | Corrigido: recusa 403 quando divergem; teste |
| BAIXA 4: publicação não normalizava caixa nem exigia read committed como a consulta | Corrigido em `resolverEscopo`/`lerResumo`; teste |
| BAIXA 5: corrida confirmação × publicação fechada pelo lock do paciente, sem prova em banco real | SKIPPED: sem Docker; fica para a prova PostgreSQL do CI/ATV-8 |
| BAIXA 6: erro de integridade ou limite de linha invisível chegava ao usuário | Corrigido: vira mensagem genérica; erro não HTTP é relançado; teste |
| INFO: `localeCompare` dependente do ICU | Corrigido: comparação binária |
| INFO: flag lida fora da transação; ligar a flag antes da web bloqueia publicações | Aceito e documentado (ordem de ativação) |
| Negativos 1 e 2 (outra carteira/tenant na publicação e na consulta) | Adicionados com mocks; prova com RLS real SKIPPED (Docker) |

Depois das correções: suíte backend completa PASS (470 suítes, 5.600 testes; 18/372 SKIPPED), `tsc`, `build`,
`test:guardas-controladores`, `audit:redacao-auditoria` PASS.

## Rollback

Sem migration nem dado novo. Reverter o commit volta a publicação ao comportamento anterior; com a flag desligada nada muda.

## P4-2b — web

- **BFF** `POST /api/pacientes/:id/restricoes/conferencia-publicacao` (`tratarConferenciaPublicacao`): flag da web, UUID, Origin,
  sessão e as duas permissões grossas do backend (`pacientes.ler` e `planos_alimentares.gerenciar`), corpo exatamente `{}`,
  `private, no-store`, erro com mensagem fixa (sem eco), resposta projetada por allowlist (`lib/restricoes-conferencia.ts`) e
  incoerência (`exigeConferencia` sem clínica, `registrosNaoVisiveis` fora do escopo autoria, item duplicado, enum fora da lista,
  impressão fora de 64 hex minúsculos) vira 503. Papel, carteira e concessão são do backend.
- **Editor:** com a área de restrições disponível (flag da web **e** do tenant), "Publicar" abre o diálogo
  `ConferenciaRestricoesPublicacao` em vez de publicar. Ele lê a lista (graves primeiro, ordem do backend), mostra escolhas como
  informação e a contagem do que aguarda conferência; com clínica, só publica depois da caixa "Conferi este plano em relação às
  restrições acima" e envia `restricoesConferidas` com a impressão da lista mostrada. Sem a permissão clínica e com clínica alheia,
  bloqueia sem lista nem botão. Falha de leitura não publica e permite reler só as restrições.
- **409 na publicação:** relê a conferência; se a impressão mudou (ou há registro que o usuário não vê), o rascunho volta a "salvo",
  sem conflito, e o diálogo reabre com o que é novo ou alterado destacado e a caixa desmarcada. Se a impressão é a mesma, o 409 é do
  rascunho e segue o tratamento de conflito existente.
- Área desligada: publicação idêntica à anterior, sem diálogo e sem ler restrições. Nada é guardado no navegador.

### Revisão R4 da web (P4-2b)

`tenant-security-reviewer` (mesmo modelo do coordenador, **não independente**). Sem ALTA nem MÉDIA.

| # | Severidade | Achado | Tratamento |
| --- | --- | --- | --- |
| 1 | BAIXA | O 409 do backend é único: um 409 de rascunho com a lista também mudada aparece como "as restrições mudaram" | Aceito e documentado: a nova publicação ainda passa pela revisão do rascunho no backend. Discriminador do 409 no backend → BACKLOG |
| 2 | BAIXA | A disponibilidade da área começa `false` até a leitura da flag do tenant | Falha fechada aceita: no intervalo, "Publicar" segue o fluxo antigo e o backend com a flag ligada exige a conferência (409) |
| 3 | BAIXA | `alvoDeclarado` validado com regra diferente do backend | Corrigido: mesma régua `TEXTO_CURTO` (code points, sem caractere de controle); testes com astral e espaço |
| 4 | BAIXA | Ao reabrir o diálogo, a lista anterior com a caixa marcada podia aparecer antes da nova leitura | Corrigido: fechar zera lista e marcação; Playwright com segunda leitura atrasada (sem caixa nem botão até carregar; depois desmarcada e desabilitada) |
| 5–7 | Teste / INFO | Esperas e cobertura negativa | Testes novos: 409 com a mesma lista (fecha, 1 publicação, 2 leituras), 409 + falha na releitura, 409 + registros não visíveis (bloqueio) |

### Provas (P4-2b)

TDD: RED da lib e do BFF (módulos ausentes) antes do GREEN. O diálogo e a ligação no editor foram escritos antes do Playwright.
Achados UX B e R4: asserções novas em RED antes da correção.

| Gate | Resultado |
| --- | --- |
| `test-restricoes-bff.mjs` (inclui `restricoes-conferencia.spec.ts`: projeção, incoerência, comparação, textos, BFF) | PASS (118) |
| Playwright `food06-restricoes-publicacao` + `food06-restricoes-editor-plano`, desktop e mobile, axe WCAG 2.2 AA no diálogo | PASS (39) |
| `typecheck`, `lint`, `test:authz`, `test:linguagem`, `test:seguranca-operacional`, `build` | PASS |
| `test:a11y:matriz` | NA (sem página nova; o script não existe no pacote web) |
| HawkScan | SKIPPED (sem `HAWK_API_KEY`) |
| Backend | NA nesta fatia |
| Leitor de tela real e pessoas | SKIPPED (ATV-7) |
