# Backport temporario do toolchain Expo

`node-forge` nao usa mais backport local: o registro npm publica `1.4.1` e `1.4.2`,
que corrigem os advisories anteriormente reportados para `1.4.0`. O workspace
fixa `node-forge@1.4.2` por override e removeu o patch local de `1.4.0`.

Desde 2026-12-28 o override seleciona `node-forge@1.5.0` (`GHSA-4f24-j528-49r3` e
`GHSA-8vcw-c7rf-mfwq`, severidade baixa). A licenca declarada continua a mesma da `1.4.2`.

Desde 2026-12-30 o override seleciona `ua-parser-js@1.0.42` (`GHSA-xmcr-vgrj-vxj8`, severidade
media). A versao tem provenance, entao a excecao `SC-2026-004` da `1.0.41` foi removida do ledger
e do `trustPolicyExclude`.

Desde 2026-12-30 os overrides de `minimatch` selecionam a `11.0.25` (`GHSA-p9q2-3w37-w9wr`,
severidade media), usada so no toolchain do Expo.

Desde 2026-12-30 os overrides tambem selecionam `ws@8.23.2` e `ws@7.5.15` (`GHSA-rx28-c24h-x234` e
`GHSA-w7p6-25gg-jppr`, severidade alta), `js-yaml@4.3.3` (`GHSA-2xrw-5p2q-h55j`, alta) e `glob@15.0.5`
(`GHSA-ph72-6qx5-m2gq`, media, sem correcao na major 14; cobre tambem `GHSA-hp5p-9wvv-f553` e
`GHSA-c2rc-mfgr-7g6v`). A `glob` 15 remove `globStream()`. Na arvore instalada, so `anyMatchAsync`, do
`@expo/cli`, a chama, e nada chama `anyMatchAsync`; `dependencias-expo-seguranca.spec.mjs` reprova se isso mudar.

Desde 2026-12-31 os overrides selecionam `ws@8.23.4` e `ws@7.5.16` (`GHSA-8862-65x6-997w` e
`GHSA-25qv-j4h4-x525`, severidade alta) e `glob@15.0.14` (`GHSA-w4g8-mp59-hhc3`, baixa), que exige
`minimatch@11.0.26`. Nenhum tem script de instalacao, e as licencas nao mudaram.

## Remediacoes upstream da auditoria Mobile (2026-11-04)

O CI da PR #446 encontrou 12 advisories de `node-forge`, um de `glob` e um de
`minimatch`. O lockfile seleciona releases corrigidas: `node-forge@1.4.2`,
`glob@14.0.2` e `minimatch@11.0.4`. O override de `glob` atravessa a major 14
porque a correcao publicada do advisory exige `>=14.0.2`; o export Expo completo
para Web, iOS e Android e usado como verificacao de compatibilidade. O override
de `minimatch` e restrito ao `@expo/fingerprint@0.20.13`, cujo intervalo
declarado ainda inclui a versao vulneravel.

O advisory `GHSA-gcqx-w48m-w2h4` de `deepmerge@4.3.1` informa que ainda nao ha
release corrigida publicada. A PR #453 ja removeu esse consumidor de
`@expo/config@57.0.9` e substituiu suas chamadas por merge local protegido. Um
override pnpm de remocao mantem essa aresta fora do grafo/lockfile, sem waiver;
testes confirmam que Expo nao resolve `deepmerge` e que a auditoria bruta nao
encontra advisories. Se o patch de `@expo/config` mudar, esses testes e a
resolucao do grafo devem ser reavaliados juntos.

O `Dependency Review` interpreta qualquer termo bloqueado em uma expressao OR
como incompatibilidade e nao permite registrar qual alternativa SPDX foi
escolhida. O proprietario ratificou o uso de `node-forge@1.4.2` sob
`BSD-3-Clause`, alternativa ja permitida pela politica e descrita no LICENSE do
pacote. A politica central registra a selecao; o workflow concede ao Dependency
Review uma permissao apenas para o PURL exato `pkg:npm/node-forge@1.4.2`. A
denylist global continua intacta, e qualquer outra versao volta a exigir a
revisao normal. O teste de licencas confirma a expressao real como permitida
pela alternativa BSD e verifica que o PURL do workflow e versionado.

O lockfile ainda resolve `braces@3.0.3`, atingido pelo advisory abaixo. Seu
patch local continua temporario e nao representa release upstream corrigida.

| Pacote | Advisory | Mitigacao local |
| --- | --- | --- |
| `braces@3.0.3` | [GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm) | Limita a profundidade dos blocos aninhados a 100 antes dos percursos recursivos da AST, conforme a [recomendacao no issue upstream #70](https://github.com/micromatch/braces/issues/70). |

`pnpm test:security` verifica o vetor sintetico de assinatura RSA contra a
release upstream atual de `node-forge` e reproduz o limite de aninhamento do
`braces` corrigido pelo patch local. `pnpm audit:security` aceita somente o
advisory `braces` com pacote/faixa exatos, patch registrado e teste aprovado.
Qualquer outro advisory, supressao, faixa ou pacote continua reprovando o gate.

Remova os patches e essa excecao assim que os mantenedores publicarem releases
corrigidos: atualize as dependencias, retire este documento e a logica de
mitigacao, e confirme que a auditoria bruta nao encontra os advisories.
