import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pasta = mkdtempSync(join(tmpdir(), 'octaclin-manutencao-'));

// O middleware compilado roda com o `next/server` de verdade, e nao com um simulado: cookies e redirecionamento sao dele.
try {
  writeFileSync(join(pasta, 'tsconfig.json'), JSON.stringify({
    extends: join(raiz, 'tsconfig.json'),
    compilerOptions: { noEmit: false, outDir: pasta, rootDir: raiz, module: 'commonjs', moduleResolution: 'node', ignoreDeprecations: '6.0', target: 'ES2022' },
    files: [join(raiz, 'scripts/manutencao.spec.ts')]
  }));
  mkdirSync(join(pasta, 'node_modules'));
  symlinkSync(realpathSync(join(raiz, 'node_modules/next')), join(pasta, 'node_modules/next'), 'junction');
  for (const args of [
    [join(raiz, 'node_modules/typescript/bin/tsc'), '-p', join(pasta, 'tsconfig.json')],
    ['--test', join(pasta, 'scripts/manutencao.spec.js')]
  ]) {
    const { status } = spawnSync(process.execPath, args, { cwd: raiz, stdio: 'inherit' });
    if (status !== 0) { process.exitCode = status ?? 1; break; }
  }
} finally {
  rmSync(pasta, { recursive: true, force: true });
}
