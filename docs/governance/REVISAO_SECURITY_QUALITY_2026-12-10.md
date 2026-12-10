# Revisão SQ — 10/12/2026

## Estado vigente: proposta pendente de ratificação

- **Sintoma:** em 10/12 venceu a causa `SQ-2026-255`, com `revisarEm` em 09/12. O check "Governança de repositório" passou a
  reprovar a `main` e todo PR aberto. As causas `SQ-2026-004`, `SQ-2026-259` e `SQ-2026-260` venceriam em 14/12.
- **Diagnóstico:** não há defeito no validador nem no PR. A `SQ-2026-255` já tinha sido corrigida na `main` em 01/12 (commit
  `e80bbeed`, override de minimatch para 11.0.9), mas o inventário ainda guardava a captura de 30/11.
- **Ratificação:** **PENDENTE.** A proposta abaixo foi apresentada ao proprietário em 10/12, com revisão até 21/12. Segue a regra da
  [revisão anterior](REVISAO_SECURITY_QUALITY_2026-11-30.md): autorizar a correção do CI não equivale a aceitar o risco. A PR fica
  como Draft até a resposta explícita.

## Evidência autenticada

- **Captura usada:** [run 47932016850](https://github.com/octanutri-clin/octaclin/actions/runs/47932016850) (schedule), job
  "Capturar snapshot" PASS, main `6d17fb2f1d1fb6000efa6ae658b3adfd42d8823d`, `capturadoEm` `2026-12-07T22:15:18.952Z`.
- **Integridade:** remontada do eco do log do job e conferida contra o SHA-256
  `03ec0a68d9365e0b35c7596dd89b73c296989e72121a0e4384d4ffd2eaab617d` e a contagem de partes declarados (30 partes, 66448 bytes).
- **Bytes:** [`evidencias/2026-12-07/inventario-capturado.json`](evidencias/2026-12-07/inventario-capturado.json).
- **Totais:** 241 alertas de Code Scanning (240 Trivy e 1 Semgrep), 2 de Dependabot e 0 de Secret Scanning.
- **Delta contra 30/11:** 20 novos, 53 fechados e 223 mantidos.
- **Limitação:** a recaptura de 10/12 ([run 48444762875](https://github.com/octanutri-clin/octaclin/actions/runs/48444762875),
  workflow_dispatch) falhou com 401 em `branches/main`. O secret `INVENTARIO_GITHUB_TOKEN`, que funcionou em 07/12, expirou ou foi
  revogado. Por decisão do proprietário, a revisão segue com a captura de 07/12. A renovação do token fica pendente com o
  proprietário, e o estado de 10/12 não foi medido.

## Reconciliação proposta

| Causa | Alertas | Disposição | Severidade contextual | Revisão |
| --- | --- | --- | --- | --- |
| `SQ-2026-004`: pacotes Debian da imagem IA sem correção publicada | 195 | aguardando upstream | critical (mantida) | 21/12/2026 |
| `SQ-2026-258`: Semgrep em arquivo de teste | 1 | falso positivo | none | 08/02/2027 (sem mudança) |
| `SQ-2026-261` (nova): busybox Alpine nas imagens backend e Web | 6 | corrigir | high | 21/12/2026 |
| `SQ-2026-262` (nova): OpenSSL Debian com correção na imagem IA | 39 | corrigir | high | 21/12/2026 |
| `SQ-2026-263` (nova): minimatch GHSA-3924-r96c-gp9w (Dependabot) | 2 | corrigir | low | 21/12/2026 |

- **Encerradas, porque todos os alertas saíram da lista de abertos:**
  - `SQ-2026-255`: Dependabot #172 e #173, fechados depois do commit `e80bbeed`.
  - `SQ-2026-259`: 20 alertas de OpenSSL Alpine, fechados depois do bump do node.
  - `SQ-2026-260`: 31 alertas de glibc, libzstd1 e shadow da imagem IA.
  - As causas da 259 e da 260 não foram investigadas além da captura. A saída da lista é o fato registrado.
- **Alertas novos (20):**
  - **Imagem IA, sem correção, para a `SQ-2026-004` (9):**
    - #687 a #690: libpam, CVE-2026-137898, low.
    - #711 a #713: liblzma5, none.
    - #714 e #715: libsqlite3-0, none.
  - **busybox, para a `SQ-2026-261` (6):** #702 a #707, busybox, busybox-binsh e ssl_client 1.37.0-r31, high, corrigidos em
    1.37.0-r32.
  - **OpenSSL da imagem IA, para a `SQ-2026-262` (3):** #708 a #710, CVE-2026-120666, low, corrigidos em 3.5.10-1~deb13u1.
  - **minimatch, para a `SQ-2026-263` (2):** Dependabot #191 (backend) e #192 (web), corrigidos em 11.0.10.
- **Por que a `SQ-2026-262` tem 39 alertas:** 36 alertas de OpenSSL que estavam na `SQ-2026-004` passaram a informar a correção
  3.5.10-1~deb13u1. Saem de "aguardando upstream" pelo mesmo critério aplicado à `SQ-2026-260` em 30/11. As severidades de scanner
  são 6 high, 18 medium e 15 low, por isso a contextual é high.
- **Correção nesta PR:** o override de minimatch passa para `>=9.0.0 <11.0.10 → 11.0.10` no backend e na web, como no mobile. O
  fechamento de #191 e #192 só se comprova na recaptura da `main` depois do merge.
- **Fora desta PR:** as correções de imagem (busybox e OpenSSL) seguem em PR própria, com build, runtime, SBOM e Trivy.

## Prazo proposto

- **21/12/2026** para as causas tocadas. É o teto do SLA critical da `SQ-2026-004`: 14 dias contados da captura de 07/12.
- Para as novas, o SLA permitiria mais tempo (high, 30 dias; low, 180). A data foi alinhada em 21/12 para que a próxima revisão
  aconteça de uma vez só.

## Provas

- **TDD:** o spec do inventário foi atualizado primeiro e falhou em 4 casos: snapshot, cobertura e duas fronteiras de data.
  Depois da aplicação, `pnpm test:inventario-security-quality` deu **73/73 PASS**, e a CLI com o relógio corrente deu PASS com
  **243 alertas cobertos**.
- **Fronteira:** ancorada na `SQ-2026-004`. 20/12 e 21/12 são válidos; 22/12 é bloqueado.
- **Dependência:**
  - `pnpm audit` no backend e na web acusava GHSA-3924-r96c-gp9w (RED) e, depois do override, não acusa nada (GREEN).
  - Backend: jest PASS (5925 testes), tsc PASS e build PASS.
  - Web: typecheck PASS, lint PASS (0 erros) e build PASS.
- **O que não foi feito:** nenhuma exceção, mudança no validador, supressão ou dispensa de alerta.
- **Escopo:** a ratificação, quando houver, não cobre merge, deploy nem mudança de imagem.
