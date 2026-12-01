# Revisão das exceções de supply chain — 01/12/2026

## Estado e decisão

- **Sintoma:** as quatro exceções do `trustPolicy` do pnpm (`SC-2026-001` a `SC-2026-004`, aprovadas na PR 49 em 01/09/2026,
  ver [relatório](RELATORIO_SEGURANCA_PR49_2026-09-01.md)) venceram em 01/12/2026. O Trivy e a "Governança de repositório"
  passaram a reprovar a `main` e todo PR aberto (o primeiro sinal veio na #608).
- **Decisão:** o proprietário aprovou **renovar por 90 dias, até 01/03/2027**, depois de receber a nova análise abaixo. O teto do
  validador é 180 dias.
- **O que não muda:** nenhum controle foi afrouxado, e o validador e o `trustPolicyExclude` dos `pnpm-workspace.yaml` ficam iguais.

## Nova análise (main de 01/12/2026)

| Exceção | Pacote | Onde está hoje | Quem puxa hoje |
| --- | --- | --- | --- |
| `SC-2026-001` | `chokidar@4.0.3` | lock do backend | `fork-ts-checker-webpack-plugin@9.1.0`, via `@nestjs/cli` (dev) |
| `SC-2026-002` | `semver@6.3.1` | locks do backend, web e mobile | `@babel/core` e `@babel/helper-compilation-targets`; na web, também `eslint-plugin-import`, `eslint-plugin-react` e `node-exports-info` |
| `SC-2026-003` | `eslint-import-resolver-typescript@3.10.1` | lock da web | `eslint-config-next@16.4.5` e `eslint-module-utils@2.14.0` (lint) |
| `SC-2026-004` | `ua-parser-js@1.0.41` | lock do mobile | `fbjs@3.0.5` (cadeia `react-native-web`); mobile NO-GO |

- **Fato novo:** a `chokidar` 4 já não vem de `@angular-devkit/core`, como dizia a exceção original, e sim do
  `fork-ts-checker-webpack-plugin`. O texto de alcance foi atualizado. Continua sendo só de build.
- **PRs de grupo abertas:** a #603 (web) e a #604 (backend) não removem nenhum dos quatro pacotes. Foi conferido no lock de cada uma.
- **Alcance:** os quatro continuam só em build, lint ou no mobile, que segue NO-GO. Nenhum executa lifecycle script
  (`strictDepBuilds`), e `verifyStoreIntegrity`, `strictStorePkgContentCheck` e o lock congelado no CI seguem ativos.
- **Condição de remoção:** a mesma de cada exceção. Remover quando a cadeia passar a resolver uma versão com atestado de proveniência.

## Provas

- **TDD:** o teste "o ledger real do repositório é válido e nenhuma exceção está vencida" falhava antes da mudança (RED). Depois,
  `pnpm test:excecoes-supply-chain` deu **15/15 PASS**.
- **Escopo:** a renovação não cobre merge, deploy nem troca de dependência.
