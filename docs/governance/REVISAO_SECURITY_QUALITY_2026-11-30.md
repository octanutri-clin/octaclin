# Revisão SQ — 30/11/2026

## Estado vigente: ratificação e aplicação

- **Sintoma:** em 28/11 venceram as causas `SQ-2026-004` e `SQ-2026-259`. O check "Governança de repositório" passou a reprovar a
  `main` e todo PR aberto (o primeiro sinal veio na #575).
- **Diagnóstico:** não há defeito no validador nem no PR. As regras, as severidades e o relógio foram preservados.
- **Ratificação:** o proprietário respondeu **"Ratifico até 14/12"** depois de receber a proposta explícita abaixo. Isso segue a
  regra da [revisão anterior](REVISAO_SECURITY_QUALITY_2026-11-21.md): autorizar a correção do CI não equivale a aceitar o risco.

## Evidência autenticada

- **Captura:** [run 46435352304](https://github.com/octanutri-clin/octaclin/actions/runs/46435352304) (workflow_dispatch), job
  "Capturar snapshot" PASS, main `e43107dbb278eba345d41399dd3fc2d29f015923`, `capturadoEm` `2026-11-30T14:07:01.097Z`.
- **Integridade:** remontada do eco do log do job e conferida contra o SHA-256
  `dc9878288bbf07ffd6d8dbba2a265d39192cebe2161bf244ad52350702f60640` e a contagem de partes declarados (34 partes, 74969 bytes).
- **Bytes:** [`evidencias/2026-11-30/inventario-capturado.json`](evidencias/2026-11-30/inventario-capturado.json).
- **Totais:** 274 alertas de Code Scanning (273 Trivy e 1 Semgrep), 2 de Dependabot e 0 de Secret Scanning.
- **Delta contra 21/11:** 23 novos, 2 fechados e 251 mantidos.

## Reconciliação aplicada

| Causa | Alertas | Disposição | Severidade contextual | Revisão |
| --- | --- | --- | --- | --- |
| `SQ-2026-004`: pacotes Debian da imagem IA sem correção publicada | 222 | aguardando upstream | critical (mantida) | 14/12/2026 |
| `SQ-2026-260` (nova): pacotes Debian da imagem IA com correção publicada (glibc, libzstd1, shadow) | 31 | corrigir | high | 14/12/2026 |
| `SQ-2026-259`: OpenSSL Alpine nas imagens backend e Web | 20 | corrigir | medium (mantida) | 14/12/2026 |
| `SQ-2026-255`: minimatch (Dependabot) | 2 | aguardando upstream | medium | 09/12/2026 (sem mudança) |
| `SQ-2026-258`: Semgrep em arquivo de teste | 1 | falso positivo | none | 08/02/2027 (sem mudança) |

- **Alertas novos:** os 23 são da imagem IA.
  - **OpenSSL 3.5.7, sem correção:** #662 a #667, #675, #677, #678, #680, #683 e #684.
  - **libseccomp2, sem correção:** #668 a #674.
  - **perl-base, sem correção:** #686.
  - **Com correção publicada:** #681 (libzstd1, high) e #682/#685 (shadow).
- **Saída de alertas:** #238 e #247 (systemd) saíram da lista de abertos. Isso não é registrado como correção técnica.
- **Por que a `SQ-2026-260` existe:**
  - Desde 21/11, 28 alertas de glibc (`libc6`/`libc-bin`, corrigidos em `2.41-12+deb13u5`) que já estavam na `SQ-2026-004` passaram
    a informar versão corrigida.
  - O validador não aceita "aguardando upstream" com correção disponível sem `bloqueioUpstream`, e não há bloqueio real a declarar.
  - Por isso esses alertas e os três novos corrigíveis foram para uma causa "corrigir", como em 21/11 com o OpenSSL Alpine.
  - A correção da imagem fica para uma PR própria, com build, runtime, SBOM e Trivy.
- **`SQ-2026-259`:** as PRs do Dependabot #576 e #578 (node 22.23.5-alpine3.24) não rodam Trivy na PR. O efeito sobre os 20 alertas só
  se comprova na varredura da `main` depois do merge. Se não fecharem, a correção segue em PR própria de imagem.

## Provas

- **TDD:** o spec do inventário foi atualizado primeiro e falhou em 5 casos (snapshot, cobertura e as três fronteiras de data).
  Depois da aplicação, `pnpm test:inventario-security-quality` deu **73/73 PASS**, e a CLI com o relógio corrente deu PASS com **276
  alertas cobertos**.
- **Fronteira:** ancorada na `SQ-2026-255`: 08/12 e 09/12 válidos, 10/12 bloqueado.
- **O que não foi feito:** nenhuma exceção, mudança no validador, supressão ou dispensa de alerta.
- **Escopo:** a ratificação não cobre merge, deploy nem mudança de imagem.
