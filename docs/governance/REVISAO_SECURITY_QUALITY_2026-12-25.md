# Revisão SQ — 25/12/2026

## Estado vigente: ratificação e aplicação

- **Sintoma:** em 25/12 venceram as causas `SQ-2026-004`, `SQ-2026-261`, `SQ-2026-262` e `SQ-2026-263`, com `revisarEm` em
  24/12. O check "Governança de repositório" passou a reprovar a `main` e todo PR aberto.
- **Diagnóstico:** não há defeito no validador nem nos PRs. O aviso agendado de 21/12
  ([run 50868100534](https://github.com/octanutri-clin/octaclin/actions/runs/50868100534)) já apontava o vencimento.
- **Ratificação:** o proprietário respondeu **"Ratifico até 08/01"** em 25/12, depois de receber a proposta explícita abaixo.
  Segue a regra da [revisão anterior](REVISAO_SECURITY_QUALITY_2026-12-10.md): autorizar merges ou a correção do CI não
  equivale a aceitar o risco.

## Evidência autenticada

- **Captura:** [run 51693561123](https://github.com/octanutri-clin/octaclin/actions/runs/51693561123) (workflow_dispatch), job
  "Capturar snapshot" PASS, main `4706dca6e976a1be2b170cd9541cae42919a11b8`, `capturadoEm` `2026-12-25T00:24:52.394Z`.
- **Integridade:** remontada do eco do log do job e conferida contra o SHA-256
  `91fafda5f3350e549e79bbf29612d4f44b669eb3e6e0648b253329f41257a346` e a contagem declarada (27 partes, 58516 bytes).
- **Bytes:** [`evidencias/2026-12-25/inventario-capturado.json`](evidencias/2026-12-25/inventario-capturado.json).
- **Totais:** 215 alertas de Code Scanning (214 Trivy e 1 Semgrep), 0 de Dependabot e 0 de Secret Scanning.
- **Delta de Code Scanning contra 10/12:** 27 novos, 45 fechados e 188 mantidos. Os 2 do Dependabot também fecharam.

## Reconciliação

| Causa | Alertas | Disposição | Severidade contextual | Revisão |
| --- | --- | --- | --- | --- |
| `SQ-2026-004`: pacotes Debian da imagem IA sem correção publicada | 214 | aguardando upstream | critical (mantida) | 08/01/2027 |
| `SQ-2026-258`: Semgrep em arquivo de teste | 1 | falso positivo | none | 08/02/2027 (sem mudança) |

- **Encerradas, porque todos os alertas saíram da lista de abertos:**
  - `SQ-2026-261`: 6 alertas de busybox Alpine (backend e web).
  - `SQ-2026-262`: 39 alertas de OpenSSL da imagem IA. A imagem varrida agora traz 3.5.10-1~deb13u1, a versão corrigida.
  - `SQ-2026-263`: Dependabot #191 e #192, minimatch.
- **`SQ-2026-004`: entram 27, todos da imagem IA e sem versão corrigida:**
  - `libsqlite3-0`: #557, #748 e #749 (high); #747, #750 e #751 (medium); #752 a #760 (none).
  - `perl-base`: #724 e #728 a #733 (medium).
  - `libc-bin` e `libc6`: #726 e #727 (medium).
  - OpenSSL, CVE-2026-120664: #761 a #763 (medium).
- **Nenhum alerta saiu da `SQ-2026-004`.** Oito mudaram de severidade no scanner:
  - para high: #611 (dpkg), #720 e #723 (libc);
  - para medium: #714 (sqlite), #718, #719, #721 e #722 (libc).
- **Severidades de scanner na imagem IA:** 53 high (eram 47), 74 medium, 68 low e 19 none. Nenhum critical.
- Não há hoje alerta aberto com versão corrigida publicada.

## Prazo ratificado

- **08/01/2027** para a `SQ-2026-004`: é o teto do SLA critical, 14 dias contados da captura.
- A ratificação significa conviver com esses 214 alertas até essa data, sem corrigir, porque o fornecedor ainda não
  publicou correção.

## Provas

- **TDD:** o spec atualizado falha em 4 casos contra o inventário anterior. Depois da aplicação,
  `pnpm test:inventario-security-quality` deu **73/73 PASS**, com 215 alertas cobertos no relógio corrente.
- **Fronteira:** 07/01 e 08/01 são válidos; 09/01 é bloqueado.
- **O que não foi feito:** nenhuma exceção, mudança no validador, supressão ou dispensa de alerta.
- **Escopo:** a ratificação não cobre deploy nem mudança de imagem.
