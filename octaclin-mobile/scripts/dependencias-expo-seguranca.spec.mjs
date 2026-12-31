import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import test from 'node:test';

const require = createRequire(import.meta.url);
const requireExpo = createRequire(require.resolve('expo/package.json'));
const requireConfig = createRequire(requireExpo.resolve('@expo/config'));
const requireFingerprint = createRequire(requireExpo.resolve('@expo/fingerprint'));
const { glob, globSync } = requireConfig('glob');
const { minimatch, Minimatch } = requireFingerprint('minimatch');

function projeto(t) {
  const raiz = mkdtempSync(join(tmpdir(), 'octaclin-glob-sintetico-'));
  t.after(() => rmSync(raiz, { recursive: true, force: true }));
  mkdirSync(join(raiz, 'src'));
  for (const arquivo of ['app.json', 'src/a.ts', 'src/b.tsx', 'src/ignorado.txt']) {
    writeFileSync(join(raiz, arquivo), '{}');
  }
  return raiz;
}

test('glob usado pelo config Expo preserva assinaturas sync/async, braces e ignore', async t => {
  const cwd = projeto(t);
  const opcoes = { cwd, nodir: true, ignore: ['**/b.tsx'] };
  assert.deepEqual(globSync('**/*.{ts,tsx}', opcoes), ['src/a.ts']);
  assert.deepEqual(await glob('**/*.{ts,tsx}', opcoes), ['src/a.ts']);
  assert.deepEqual((await glob(['app.json', 'src/*.tsx'], { cwd, nodir: true })).sort(), ['app.json', 'src/b.tsx']);
});

test('glob recusa travessia de projeto quando AbortSignal já está cancelado', async t => {
  const cwd = projeto(t);
  const controller = new AbortController();
  const motivo = new Error('cancelamento-sintetico');
  controller.abort(motivo);
  await assert.rejects(glob('**/*', { cwd, signal: controller.signal }), erro => erro === motivo);
});

// glob 15 (GHSA-ph72-6qx5-m2gq) removeu globStream(). O Expo CLI ainda a cita em anyMatchAsync, que nada chama.
test('nenhum caminho vivo do Expo usa globStream, removida na glob 15', () => {
  const pacotes = [
    ['@expo/cli', dirname(requireExpo.resolve('@expo/cli/package.json'))],
    ['@expo/config', dirname(requireExpo.resolve('@expo/config/package.json'))],
    ['@expo/config-plugins', dirname(requireExpo.resolve('@expo/config-plugins/package.json'))],
    ['@expo/fingerprint', dirname(requireExpo.resolve('@expo/fingerprint/package.json'))],
    ['@expo/metro-config', dirname(requireExpo.resolve('@expo/metro-config/package.json'))],
  ];
  const usam = padrao => pacotes.flatMap(([nome, raiz]) => {
    const arquivos = readdirSync(join(raiz, 'build'), { recursive: true }).filter(arquivo => arquivo.endsWith('.js'));
    assert.ok(arquivos.length > 0, `${nome} sem arquivos para conferir`);
    return arquivos
      .filter(arquivo => padrao.test(readFileSync(join(raiz, 'build', arquivo), 'utf8')))
      .map(arquivo => `${nome}/${relative('.', arquivo).split(sep).join('/')}`);
  });
  assert.ok(usam(/\bglobSync\b/).length > 0, 'a busca precisa enxergar os usos que existem');
  assert.deepEqual(usam(/\bglobStream(?:Sync)?\b|\.stream(?:Sync)?\)\(/), ['@expo/cli/src/utils/glob.js']);
  assert.deepEqual(usam(/\banyMatchAsync\b/), ['@expo/cli/src/utils/glob.js']);
});

test('minimatch usado por fingerprint preserva dot/matchBase/extglob e interface de classe', () => {
  assert.equal(minimatch('src/a.ts', '**/*.{ts,tsx}'), true);
  assert.equal(minimatch('src/a.txt', '**/*.{ts,tsx}'), false);
  assert.equal(minimatch('.expo/config.json', '**/*.json'), false);
  assert.equal(minimatch('.expo/config.json', '**/*.json', { dot: true }), true);
  assert.equal(minimatch('src/app.ts', '*.ts', { matchBase: true }), true);
  assert.equal(minimatch('foo.test.ts', '!(*.spec).ts', { nonegate: true }), true);
  assert.equal(minimatch('foo.spec.ts', '!(*.spec).ts', { nonegate: true }), false);
  const matcher = new Minimatch('src/*.{ts,tsx}');
  assert.equal(matcher.match('src/a.ts'), true);
  assert.equal(matcher.match('src/a.json'), false);
  assert.equal(matcher.pattern, 'src/*.{ts,tsx}');
  assert.equal(matcher.negate, false);
});


test('fingerprint real mantém regras de exclusão, reintrodução por negação e dotfiles', () => {
  const { isIgnoredPath } = requireFingerprint('./utils/Path');
  assert.equal(isIgnoredPath('src/a.ts', ['**/*.ts']), true);
  assert.equal(isIgnoredPath('src/a.tsx', ['**/*.ts']), false);
  assert.equal(isIgnoredPath('src/keep.ts', ['**/*.ts', '!src/keep.ts']), false);
  assert.equal(isIgnoredPath('src/other.ts', ['**/*.ts', '!src/keep.ts']), true);
  assert.equal(isIgnoredPath('.expo/config.json', ['**/*.json']), true);
});

// GHSA-rwwr-mcmf-whxp: plist do toolchain iOS do Expo (xcode > simple-plist > plist).
const requireConfigPlugins = createRequire(requireExpo.resolve('@expo/config-plugins'));
const requireXcode = createRequire(requireConfigPlugins.resolve('xcode'));
const requireSimplePlist = createRequire(requireXcode.resolve('simple-plist'));

test('plist do toolchain Expo está na versão corrigida do GHSA-rwwr-mcmf-whxp', () => {
  // plist 5 restringe `exports`; o manifesto é lido pelo caminho do pacote resolvido.
  const entrada = requireSimplePlist.resolve('plist');
  const raizPacote = entrada.slice(0, entrada.lastIndexOf(`${sep}plist${sep}`) + `${sep}plist`.length);
  const { version } = JSON.parse(readFileSync(join(raizPacote, 'package.json'), 'utf8'));
  const [maior, menor, patch] = version.split('.').map(Number);
  assert.ok(maior > 5 || (maior === 5 && (menor > 0 || patch >= 1)), `plist ${version} ainda vulnerável`);
});

test('simple-plist carrega plist 5 por require e preserva leitura e escrita de XML', t => {
  const simplePlist = requireXcode('simple-plist');
  const dados = { CFBundleName: 'OctaClinSintetico', UIRequiredDeviceCapabilities: ['arm64'], Versao: 3, Ativo: true };
  const xml = simplePlist.stringify(dados);
  assert.match(xml, /<plist version="1\.0">/);
  assert.deepEqual(simplePlist.parse(xml), dados);

  const raiz = mkdtempSync(join(tmpdir(), 'octaclin-plist-sintetico-'));
  t.after(() => rmSync(raiz, { recursive: true, force: true }));
  const arquivo = join(raiz, 'Info.plist');
  simplePlist.writeFileSync(arquivo, dados);
  assert.deepEqual(simplePlist.readFileSync(arquivo), dados);
});
