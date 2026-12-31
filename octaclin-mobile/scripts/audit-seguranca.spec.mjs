import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

import { avaliarAuditoria } from './audit-seguranca-lib.mjs';

const totaisZerados = { info: 0, low: 0, moderate: 0, high: 0, critical: 0 };

test('lockfile Expo resolve releases upstream corrigidos para node-forge, glob, minimatch, cross-spawn, ws, terser e ua-parser-js', () => {
  const lock = readFileSync(new URL('../pnpm-lock.yaml', import.meta.url), 'utf8');
  // GHSA-4f24-j528-49r3 e GHSA-8vcw-c7rf-mfwq: node-forge vulneravel antes de 1.5.0.
  assert.ok(/^  node-forge@1\.(?:[5-9]|[1-9][0-9]+)\.\d+:/m.test(lock), 'node-forge upstream corrigido (>=1.5.0) deve estar no lockfile');
  // GHSA-ph72-6qx5-m2gq: glob vulneravel de 10.4.0 a 15.0.4, corrigido em 15.0.5.
  // GHSA-w4g8-mp59-hhc3: glob vulneravel de 9.2.0 a 15.0.13, corrigido em 15.0.14.
  assert.ok(/^  glob@15\.0\.(?:1[4-9]|[2-9][0-9]):/m.test(lock), 'glob upstream corrigido (>=15.0.14) deve estar no lockfile');
  assert.ok(!/^  glob@1[0-4]\./m.test(lock), 'nenhum glob vulneravel deve sobrar no lockfile');
  assert.ok(!/^  glob@15\.0\.(?:[0-9]|1[0-3]):/m.test(lock), 'nenhum glob 15 vulneravel deve sobrar no lockfile');
  // GHSA-2xrw-5p2q-h55j: js-yaml 4 vulneravel ate 4.3.2, corrigido em 4.3.3.
  assert.ok(/^  js-yaml@4\.(?:3\.(?:[3-9]|[1-9][0-9]+)|[4-9]\.\d+):/m.test(lock), 'js-yaml corrigido (>=4.3.3) deve estar no lockfile');
  // GHSA-cf2h-pxjq-68xw, GHSA-c859-jr93-m5j4 e GHSA-hqmv-qgp3-jx75: minimatch 11 corrigido em 11.0.8;
  // GHSA-3924-r96c-gp9w: vulneravel de 11.0.6 a 11.0.9, corrigido em 11.0.10.
  // GHSA-p9q2-3w37-w9wr: vulneravel ate 11.0.24, corrigido em 11.0.25.
  assert.ok(/^  minimatch@11\.0\.(?:2[5-9]|[3-9][0-9]):/m.test(lock), 'minimatch upstream corrigido (>=11.0.25) deve estar no lockfile');
  // GHSA-rx28-c24h-x234 e GHSA-w7p6-25gg-jppr: ws corrigido em 8.23.2 (linha 8) e 7.5.15 (linha 7).
  // GHSA-8862-65x6-997w e GHSA-25qv-j4h4-x525: ws corrigido em 8.23.4 e 7.5.16.
  assert.ok(/^  ws@8\.(?:23\.(?:[4-9]|[1-9][0-9]+)|2[4-9]\.\d+|[3-9][0-9]\.\d+):/m.test(lock), 'ws 8 corrigido (>=8.23.4) deve estar no lockfile');
  assert.ok(/^  ws@7\.5\.(?:1[6-9]|[2-9][0-9]):/m.test(lock), 'ws 7 corrigido (>=7.5.16) deve estar no lockfile');
  // GHSA-6jpm-p5cq-9q44: terser corrigido em 5.51.3.
  assert.ok(/^  terser@5\.(?:51\.(?:[3-9]|[1-9][0-9]+)|5[2-9]\.\d+|[6-9][0-9]\.\d+):/m.test(lock), 'terser corrigido (>=5.51.3) deve estar no lockfile');
  // GHSA-ghv9-86vm-4v8m: cross-spawn vulneravel de 7.0.0 a 7.0.x, corrigido em 7.1.0.
  assert.ok(/^  cross-spawn@7\.(?:[1-9]|[1-9][0-9]+)\.\d+:/m.test(lock), 'cross-spawn upstream corrigido (>=7.1.0) deve estar no lockfile');
  // GHSA-xmcr-vgrj-vxj8: ua-parser-js 1.x vulneravel ate 1.0.41, corrigido em 1.0.42.
  assert.ok(/^  ua-parser-js@1\.0\.(?:4[2-9]|[5-9][0-9]):/m.test(lock), 'ua-parser-js corrigido (>=1.0.42) deve estar no lockfile');
  assert.ok(
    !/node-forge@1\.[0-4]\.|glob@13\.0\.(?:[5-9]|[1-9][0-9]+)\b|glob@14\.0\.[0-5]\b|cross-spawn@7\.0\.|minimatch@10\.2\.6|minimatch@11\.0\.(?:[0-9]|1[0-9]|2[0-4])\b|ws@8\.(?:[0-9]|1[0-9]|2[0-2])\.\d+\b|ws@8\.23\.[0-3]\b|ws@7\.(?:[0-4]\.\d+|5\.(?:[0-9]|1[0-5]))\b|terser@5\.(?:[0-9]|[1-4][0-9]|50)\.\d+\b|terser@5\.51\.[0-2]\b|deepmerge@4\.3\.1/.test(lock),
    'lockfile nao deve incluir releases vulneraveis nem deepmerge removido do consumidor Expo',
  );
});

test('aprova auditoria sem vulnerabilidades nem supressoes', () => {
  const resultado = avaliarAuditoria({
    advisories: {},
    muted: [],
    metadata: { vulnerabilities: totaisZerados },
  });

  assert.deepEqual(resultado, {
    aprovado: true,
    excecoes: [],
    mensagem: 'Auditoria sem vulnerabilidades.',
  });
});

test('reprova relatorio malformado ou erro de rede', () => {
  assert.equal(avaliarAuditoria({ advisories: {} }).aprovado, false);
  assert.equal(avaliarAuditoria({ error: { message: 'indisponivel' } }).aprovado, false);
});

test('reprova qualquer advisory e informa seu identificador', () => {
  const resultado = avaliarAuditoria({
    advisories: {
      1138808: {
        id: 1138808,
        github_advisory_id: 'GHSA-w3rx-r6r6-pgpr',
        module_name: 'image-size',
        severity: 'high',
      },
    },
    muted: [],
    metadata: { vulnerabilities: { ...totaisZerados, high: 1 } },
  });

  assert.equal(resultado.aprovado, false);
  assert.deepEqual(resultado.excecoes, []);
  assert.match(resultado.mensagem, /GHSA-w3rx-r6r6-pgpr/);
});

test('reprova contadores divergentes mesmo sem advisory correspondente', () => {
  const resultado = avaliarAuditoria({
    advisories: {},
    muted: [],
    metadata: { vulnerabilities: { ...totaisZerados, high: 1 } },
  });

  assert.equal(resultado.aprovado, false);
  assert.match(resultado.mensagem, /metadados divergentes/);
});

test('reprova avisos silenciados mesmo com contadores zerados', () => {
  const resultado = avaliarAuditoria({
    advisories: {},
    muted: [{ id: 123 }],
    metadata: { vulnerabilities: totaisZerados },
  });

  assert.equal(resultado.aprovado, false);
  assert.match(resultado.mensagem, /avisos silenciados/);
});

test('so aceita o advisory braces com backport local validado e escopo exato', () => {
  const resultado = avaliarAuditoria(
    {
      advisories: {
        braces: {
          github_advisory_id: 'GHSA-vfj7-8cjw-p6xm',
          module_name: 'braces',
          severity: 'high',
          vulnerable_versions: '<=3.0.3',
        },
      },
      muted: [],
      metadata: { vulnerabilities: { ...totaisZerados, high: 1 } },
    },
    { backportsValidados: true },
  );

  assert.equal(resultado.aprovado, true);
  assert.match(resultado.mensagem, /backports locais verificados/i);
  assert.match(resultado.mensagem, /aguardando correcoes upstream/i);
});

test('node-forge upstream vulneravel nao e coberto pelo backport de braces', () => {
  const resultado = avaliarAuditoria(
    {
      advisories: {
        forge: {
          github_advisory_id: 'GHSA-86w9-cpqp-85rv',
          module_name: 'node-forge',
          severity: 'high',
          vulnerable_versions: '<=1.4.0',
        },
        braces: {
          github_advisory_id: 'GHSA-vfj7-8cjw-p6xm',
          module_name: 'braces',
          severity: 'high',
          vulnerable_versions: '<=3.0.3',
        },
      },
      muted: [],
      metadata: { vulnerabilities: { ...totaisZerados, high: 2 } },
    },
    { backportsValidados: true },
  );

  assert.equal(resultado.aprovado, false);
  assert.match(resultado.mensagem, /GHSA-86w9-cpqp-85rv/);
});

test('reprova qualquer advisory fora dos backports locais mesmo quando validados', () => {
  const resultado = avaliarAuditoria(
    {
      advisories: {
        nodeForge: {
          github_advisory_id: 'GHSA-86w9-cpqp-85rv',
          module_name: 'node-forge',
          severity: 'high',
          vulnerable_versions: '<=1.4.0',
        },
        naoMitigado: {
          github_advisory_id: 'GHSA-unknown-unknown-unknown',
          module_name: 'pacote-exemplo',
          severity: 'high',
          vulnerable_versions: '*',
        },
      },
      muted: [],
      metadata: { vulnerabilities: { ...totaisZerados, high: 2 } },
    },
    { backportsValidados: true },
  );

  assert.equal(resultado.aprovado, false);
  assert.match(resultado.mensagem, /GHSA-unknown-unknown-unknown/);
});

test('reprova contadores criticos adicionais junto dos backports locais', () => {
  const resultado = avaliarAuditoria(
    {
      advisories: {
        braces: {
          github_advisory_id: 'GHSA-vfj7-8cjw-p6xm',
          module_name: 'braces',
          severity: 'high',
          vulnerable_versions: '<=3.0.3',
        },
      },
      muted: [],
      metadata: { vulnerabilities: { ...totaisZerados, high: 1, critical: 1 } },
    },
    { backportsValidados: true },
  );

  assert.equal(resultado.aprovado, false);
});

// Exceção temporária GHSA-fc5q-39xc-vjpf (picomatch, ReDoS): sem versão corrigida publicada em 2026-11-18.
// Aceita só o advisory exato, dentro do prazo, sem avisos silenciados e sem nenhum outro advisory.
const advisoryPicomatch = {
  id: 9000001,
  github_advisory_id: 'GHSA-fc5q-39xc-vjpf',
  module_name: 'picomatch',
  severity: 'high',
  vulnerable_versions: '<=4.0.7',
};
const relatorioPicomatch = (extra = {}, totais = { ...totaisZerados, high: 1 }) => ({
  advisories: { 9000001: advisoryPicomatch, ...extra },
  muted: [],
  metadata: { vulnerabilities: totais },
});
const dentroDoPrazo = new Date('2026-11-18T12:00:00Z');

test('exceção temporária do picomatch aprova com aviso enquanto o prazo vale', () => {
  const resultado = avaliarAuditoria(relatorioPicomatch(), { agora: dentroDoPrazo });
  assert.equal(resultado.aprovado, true);
  assert.deepEqual(resultado.excecoes, ['GHSA-fc5q-39xc-vjpf']);
  assert.match(resultado.mensagem, /excecao temporaria/i);
  assert.match(resultado.mensagem, /2026-12-18/);
});

test('exceção do picomatch vence no prazo e volta a reprovar', () => {
  const resultado = avaliarAuditoria(relatorioPicomatch(), { agora: new Date('2026-12-19T00:00:00Z') });
  assert.equal(resultado.aprovado, false);
  assert.match(resultado.mensagem, /GHSA-fc5q-39xc-vjpf/);
});

test('exceção do picomatch não cobre faixa, pacote ou gravidade diferentes (correção publicada exige atualizar)', () => {
  for (const alterado of [
    { vulnerable_versions: '<4.0.8' },
    { module_name: 'micromatch' },
    { severity: 'critical' },
  ]) {
    const relatorio = relatorioPicomatch();
    relatorio.advisories[9000001] = { ...advisoryPicomatch, ...alterado };
    if (alterado.severity === 'critical') relatorio.metadata.vulnerabilities = { ...totaisZerados, critical: 1 };
    assert.equal(avaliarAuditoria(relatorio, { agora: dentroDoPrazo }).aprovado, false, JSON.stringify(alterado));
  }
});

test('exceção do picomatch não encobre outro advisory, aviso silenciado nem totais divergentes', () => {
  const outro = { 1: { id: 1, github_advisory_id: 'GHSA-xxxx-yyyy-zzzz', module_name: 'outro', severity: 'high', vulnerable_versions: '<1.0.0' } };
  assert.equal(avaliarAuditoria(relatorioPicomatch(outro, { ...totaisZerados, high: 2 }), { agora: dentroDoPrazo }).aprovado, false);
  assert.equal(avaliarAuditoria({ ...relatorioPicomatch(), muted: [{ id: 1 }] }, { agora: dentroDoPrazo }).aprovado, false);
  assert.equal(avaliarAuditoria(relatorioPicomatch({}, { ...totaisZerados, high: 1, moderate: 1 }), { agora: dentroDoPrazo }).aprovado, false);
  assert.equal(avaliarAuditoria(relatorioPicomatch({}, { ...totaisZerados, high: 3 }), { agora: dentroDoPrazo }).aprovado, false);
});
