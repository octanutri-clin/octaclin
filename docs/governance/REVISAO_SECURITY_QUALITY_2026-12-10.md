# Revisão SQ — 10/12/2026

## Estado vigente: proposta pendente de ratificação

- **Sintoma:** em 10/12 venceu a causa `SQ-2026-255`, com `revisarEm` em 09/12. O check "Governança de repositório" passou a
  reprovar a `main` e todo PR aberto. As causas `SQ-2026-004`, `SQ-2026-259` e `SQ-2026-260` venceriam em 14/12.
- **Diagnóstico:** não há defeito no validador nem no PR. A `SQ-2026-255` já tinha sido corrigida na `main` em 01/12 (commit
  `e80bbeed`, override de minimatch para 11.0.9), mas o inventário ainda guardava a captura de 30/11.
- **Ratificação:** **PENDENTE.** A proposta abaixo, com revisão até 24/12, foi apresentada ao proprietário em 10/12. Segue a regra
  da [revisão anterior](REVISAO_SECURITY_QUALITY_2026-11-30.md): autorizar a correção do CI não equivale a aceitar o risco. A PR
  fica em Draft até a resposta explícita.

## Evidência autenticada

- **Captura:** [run 48619485624](https://github.com/octanutri-clin/octaclin/actions/runs/48619485624) (workflow_dispatch), job
  "Capturar snapshot" PASS, main `d2d082d16e3c99c3c67c6afdfc1345e9090fe953`, `capturadoEm` `2026-12-10T18:43:16.068Z`.
- **Integridade:** remontada do eco do log do job e conferida contra o SHA-256
  `52b23a52aab55f506bdde652fbdc24c4c3bc9cb2d03deb9a459cce20637043ef` e a contagem de partes declarados (29 partes, 64277 bytes).
- **Bytes:** [`evidencias/2026-12-10/inventario-capturado.json`](evidencias/2026-12-10/inventario-capturado.json).
- **Totais:** 233 alertas de Code Scanning (232 Trivy e 1 Semgrep), 2 de Dependabot e 0 de Secret Scanning.
- **Delta contra 30/11:** 26 novos, 67 fechados e 209 mantidos.
- **Token:**
  - A primeira tentativa do dia ([run 48444762875](https://github.com/octanutri-clin/octaclin/actions/runs/48444762875)) falhou
    com 401, porque o `INVENTARIO_GITHUB_TOKEN` tinha expirado.
  - O proprietário renovou o token e a captura acima passou.
  - A captura agendada de 07/12 (run 47932016850) serviu só para o diagnóstico inicial e não é a base desta revisão.

## Reconciliação proposta

| Causa | Alertas | Disposição | Severidade contextual | Revisão |
| --- | --- | --- | --- | --- |
| `SQ-2026-004`: pacotes Debian da imagem IA sem correção publicada | 187 | aguardando upstream | critical (mantida) | 24/12/2026 |
| `SQ-2026-258`: Semgrep em arquivo de teste | 1 | falso positivo | none | 08/02/2027 (sem mudança) |
| `SQ-2026-261` (nova): busybox Alpine nas imagens backend e Web | 6 | corrigir | high | 24/12/2026 |
| `SQ-2026-262` (nova): OpenSSL Debian com correção na imagem IA | 39 | corrigir | high | 24/12/2026 |
| `SQ-2026-263` (nova): minimatch GHSA-3924-r96c-gp9w (Dependabot) | 2 | corrigir | low | 24/12/2026 |

- **Encerradas, porque todos os alertas saíram da lista de abertos:**
  - `SQ-2026-255`: Dependabot #172 e #173, fechados depois do commit `e80bbeed`.
  - `SQ-2026-259`: 20 alertas de OpenSSL Alpine, fechados depois do bump do node.
  - `SQ-2026-260`: 31 alertas de glibc, libzstd1 e shadow da imagem IA.
  - As causas da 259 e da 260 não foram investigadas além da captura. A saída da lista é o fato registrado.
- **`SQ-2026-004`:**
  - **Saíram da lista de abertos 14 alertas de glibc:** #553, #554, #607 a #610, #628 a #633, #660 e #661. Não há alegação de
    correção técnica.
  - **Entraram 15 novos, todos sem correção:**
    - #687 a #690: libpam, low.
    - #711 a #713: liblzma5, none.
    - #714: libsqlite3-0, none.
    - #715: libsqlite3-0, medium. Era none na captura de 07/12.
    - #718 a #723: libc-bin e libc6, none.
- **`SQ-2026-261`:** #702 a #707, busybox, busybox-binsh e ssl_client 1.37.0-r31, high, corrigidos em 1.37.0-r32. São três
  alertas no backend e três na Web.
- **`SQ-2026-262`:**
  - 36 alertas de OpenSSL que estavam na `SQ-2026-004` passaram a informar a correção 3.5.10-1~deb13u1.
  - Os outros 3 são novos: #708 a #710, CVE-2026-120666, low.
  - A causa sai de "aguardando upstream" pelo mesmo critério aplicado à `SQ-2026-260` em 30/11.
  - Severidades de scanner: 6 high, 18 medium e 15 low. Por isso a contextual é high.
- **`SQ-2026-263`:** Dependabot #191 (backend) e #192 (web), corrigidos em 11.0.10.
- **Correção nesta PR:** o override de minimatch passa para `>=9.0.0 <11.0.10 → 11.0.10` no backend e na web, como no mobile. O
  fechamento de #191 e #192 só se comprova na recaptura da `main` depois do merge.
- **Fora desta PR:** as correções de imagem (busybox e OpenSSL) seguem em PR própria, com build, runtime, SBOM e Trivy.

## Prazo proposto

- **24/12/2026** para as causas tocadas. É o teto do SLA critical da `SQ-2026-004`: 14 dias contados da captura de 10/12.
- Para as causas novas, o SLA permitiria mais tempo (high, 30 dias; low, 180). Mesmo assim, todas foram alinhadas em 24/12 para
  que a próxima revisão aconteça de uma vez só.

## Provas

- **TDD:**
  - O spec atualizado falha em 4 casos contra o inventário anterior: snapshot, cobertura e duas fronteiras de data.
  - Depois da aplicação, `pnpm test:inventario-security-quality` deu **73/73 PASS**.
  - A CLI com o relógio corrente deu PASS com **235 alertas cobertos**.
- **Fronteira:** ancorada na `SQ-2026-004`. 23/12 e 24/12 são válidos; 25/12 é bloqueado.
- **Dependência:**
  - `pnpm audit` no backend e na web acusava GHSA-3924-r96c-gp9w (RED) e, depois do override, não acusa nada (GREEN).
  - Backend: jest PASS (5925 testes), tsc PASS e build PASS.
  - Web: typecheck PASS, lint PASS (0 erros) e build PASS.
- **O que não foi feito:** nenhuma exceção, mudança no validador, supressão ou dispensa de alerta.
- **Escopo:** a ratificação, quando houver, não cobre merge, deploy nem mudança de imagem.
