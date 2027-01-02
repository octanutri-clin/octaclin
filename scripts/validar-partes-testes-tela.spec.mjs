import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/** O job de testes de tela, sem o resto do workflow. */
const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const job = workflow.match(/\n {2}demo-smoke:\n([\s\S]*?)(?=\n {2}[a-z-]+:\n)/)?.[1] ?? '';
const passos = job.split('\n      - ').slice(1);

test('as partes vao de 1 ao total, sem pular nem repetir', () => {
  const partes = job.match(/\n {8}parte: \[([^\]]+)\]/)?.[1].split(',').map((n) => Number(n.trim())) ?? [];
  assert.ok(partes.length > 1);
  assert.deepEqual(partes, partes.map((_, i) => i + 1));
  assert.match(job, /\n {6}fail-fast: false\n/);
  // Outra dimensao mudaria job-total sem mudar as partes, e testes ficariam de fora.
  const matriz = job.match(/\n {6}matrix:\n((?: {8}.*\n)+)/)?.[1] ?? '';
  assert.equal(matriz.trim().split('\n').length, 1);
});

test('os testes de tela rodam em todas as partes, com o total da propria lista', () => {
  const visual = passos.filter((passo) => passo.includes('pnpm smoke:visual'));
  assert.equal(visual.length, 1);
  assert.match(visual[0], /PARTE: \$\{\{ matrix\.parte \}\}/);
  assert.match(visual[0], /TOTAL: \$\{\{ strategy\.job-total \}\}/);
  assert.match(visual[0], /run: pnpm smoke:visual --shard="\$PARTE\/\$TOTAL"/);
  assert.doesNotMatch(visual[0], /\n {8}if:/);
  assert.doesNotMatch(job, /continue-on-error/);
});

test('o que nao e dividido roda na primeira parte', () => {
  for (const comando of ['smoke-ui-regression.mjs', 'smoke-e2e-bff.mjs', 'pnpm test:linguagem']) {
    const passo = passos.filter((item) => item.includes(comando));
    assert.equal(passo.length, 1, comando);
    assert.match(passo[0], /\n {8}if: matrix\.parte == 1\n/, comando);
  }
});
