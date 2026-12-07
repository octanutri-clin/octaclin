import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const temporaria = mkdtempSync(join(tmpdir(), 'octaclin-portal-paciente-bff-'));
const arquivos = [
  'scripts/portal-paciente-bff.spec.ts',
  'lib/server/respostas-portal-bff.ts',
  'app/api/portal/paciente/route.ts',
  'app/api/portal/paciente/perfil/route.ts',
  'app/api/portal/paciente/checkins/route.ts',
  'app/api/portal/paciente/conversa/route.ts',
  'app/api/portal/paciente/conversa/mensagens/route.ts',
  'app/api/portal/paciente/formularios-respondidos/[respostaId]/route.ts',
  'app/api/portal/paciente/gestacoes/[[...caminho]]/route.ts',
  'app/api/portal/paciente/consultas/[consultaId]/desmarcar/route.ts',
  'app/api/portal/paciente/materiais/[envioId]/visualizacao/route.ts',
  'app/api/portal/paciente/tarefas/[tarefaId]/concluir/route.ts',
  'app/api/portal/paciente/receitas/route.ts',
  'app/api/portal/paciente/receitas/[compartilhamentoId]/route.ts',
  'app/api/portal/paciente/preferencias/receitas/route.ts',
  'app/api/portal/paciente/preferencias/receitas/push-subscription/route.ts',
  'app/api/portal/paciente/preferencias/receitas/push-public-key/route.ts',
  'app/api/portal/paciente/lgpd/consentimentos/route.ts',
  'app/api/portal/paciente/lgpd/solicitacoes/route.ts',
  'app/api/portal/paciente/lgpd/exportacao/route.ts',
  'lib/server/cold-start-bff.ts',
  'lib/server/permissoes-bff.ts',
  'lib/server/sessao-bff.ts'
];

function executar(comando, args, cwd = raiz) {
  const resultado = spawnSync(comando, args, { cwd, stdio: 'inherit', env: { ...process.env, OCTACLIN_BACKEND_SRC: resolve(raiz, '..', 'octaclin-backend', 'src') } });
  if (resultado.error) console.error(resultado.error.message);
  if (resultado.status !== 0) {
    rmSync(temporaria, { recursive: true, force: true });
    process.exit(resultado.status ?? 1);
  }
}

writeFileSync(join(temporaria, 'tsconfig.json'), JSON.stringify({
  extends: join(raiz, 'tsconfig.json'),
  compilerOptions: {
    noEmit: false,
    incremental: false,
    outDir: temporaria,
    tsBuildInfoFile: join(temporaria, 'tsconfig.tsbuildinfo'),
    rootDir: raiz,
    module: 'commonjs',
    moduleResolution: 'node',
    ignoreDeprecations: '6.0',
    target: 'ES2022'
  },
  // O gate geral typecheck/build valida a aplicação. Este harness compila somente
  // as entradas declaradas e seus imports, sem herdar o include de toda a UI.
  include: [],
  files: arquivos.map((arquivo) => join(raiz, arquivo))
}, null, 2));

executar(process.execPath, [join(raiz, 'node_modules', 'typescript', 'bin', 'tsc'), '-p', join(temporaria, 'tsconfig.json')]);

const pastaNext = join(temporaria, 'node_modules', 'next');
mkdirSync(pastaNext, { recursive: true });
writeFileSync(join(pastaNext, 'server.js'), `
class NextResponse extends Response {
  static json(data, init = {}) {
    const headers = new Headers(init.headers ?? {});
    if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    return new NextResponse(JSON.stringify(data), { ...init, headers });
  }
}
module.exports = { NextResponse };
`);
writeFileSync(join(pastaNext, 'headers.js'), `
const armazenamento = new Map();
function cookies() {
  return {
    get(nome) { const valor = armazenamento.get(nome); return valor === undefined ? undefined : { name: nome, value: valor }; },
    set(nome, valor) { armazenamento.set(nome, String(valor)); },
    delete(nome) { armazenamento.delete(nome); }
  };
}
function __setCookies(entrada) { armazenamento.clear(); for (const [nome, valor] of Object.entries(entrada)) armazenamento.set(nome, String(valor)); }
function __clearCookies() { armazenamento.clear(); }
async function headers() { return new Headers(); }
module.exports = { cookies, headers, __setCookies, __clearCookies };
`);

const alias = join(temporaria, 'node_modules', '@', 'lib');
mkdirSync(dirname(alias), { recursive: true });
cpSync(join(temporaria, 'lib'), alias, { recursive: true });
executar(process.execPath, ['--test', join(temporaria, 'scripts', 'portal-paciente-bff.spec.js')], temporaria);
rmSync(temporaria, { recursive: true, force: true });
