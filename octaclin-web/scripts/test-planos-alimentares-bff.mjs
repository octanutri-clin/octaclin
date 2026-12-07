import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const temporaria = mkdtempSync(join(tmpdir(), 'octaclin-planos-alimentares-bff-'));
const arquivos = [
  'app/api/planos-alimentares/catalogo/teor-micronutriente/consulta/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/analises-factuais/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/analises-factuais/relatorio/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/analises-factuais/listar/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/analises-factuais/historico/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/analises-factuais/consultar/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/analises-factuais/comparar/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/analises-factuais/_proxy.ts',
  'app/api/pacientes/[id]/planos-alimentares/[planoId]/equivalencias/previa/route.ts',
  'app/api/profissionais/me/preferencias-equivalencia/route.ts',
  'app/api/planos-alimentares/grupos-substituicoes-administracao/alimentos/consulta/route.ts',
  'app/api/planos-alimentares/grupos-substituicoes/consulta/route.ts',
  'app/api/planos-alimentares/grupos-substituicoes/route.ts',
  'app/api/planos-alimentares/grupos-substituicoes/[grupoId]/route.ts',
  'app/api/planos-alimentares/grupos-substituicoes/[grupoId]/duplicar/route.ts',
  'app/api/planos-alimentares/grupos-substituicoes/[grupoId]/favorito/route.ts',
  'app/api/planos-alimentares/grupos-substituicoes-administracao/consulta/route.ts',
  'app/api/planos-alimentares/grupos-substituicoes-administracao/[grupoId]/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/[planoId]/rascunho/previa-micronutrientes/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/[planoId]/rascunho/previa-micronutrientes/confirmar/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/[planoId]/rascunho/cenarios/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/[planoId]/rascunho/cenarios/aplicar/route.ts',
  'scripts/planos-alimentares-bff.spec.ts',
  'lib/ativacao-plano.ts',
  'app/api/pacientes/[id]/planos-alimentares/[planoId]/ativacao/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/[planoId]/selecao-calculo/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/calculo-combinado/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/analise-micronutrientes/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/analise-micronutrientes/contribuicoes/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/[planoId]/refeicoes/[identidadeId]/ativacao/route.ts',
  'app/api/portal/paciente/planos-alimentares/route.ts',
  'app/api/portal/paciente/planos-alimentares/[planoId]/route.ts',
  'app/api/portal/paciente/plano-alimentar/itens/[itemId]/escolha/route.ts',
  'lib/server/erros-portal-planos.ts',
  'lib/server/respostas-portal-bff.ts',
  'app/api/pacientes/[id]/planos-alimentares/[planoId]/rascunho/edicao/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/[planoId]/versoes/[numero]/apresentacao-paciente/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/_proxy.ts',
  'app/api/pacientes/[id]/planos-alimentares/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/[planoId]/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/[planoId]/escolhas-paciente/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/alimentos/route.ts',
  'app/api/planos-alimentares/alimentos/route.ts',
  'app/api/planos-alimentares/favoritos/route.ts',
  'app/api/planos-alimentares/favoritos/[origem]/[alimentoId]/route.ts',
  'app/api/planos-alimentares/alimentos/[alimentoId]/medidas-caseiras/route.ts',
  'app/api/planos-alimentares/alimentos/[alimentoId]/medidas-caseiras/[medidaId]/route.ts',
  'app/api/planos-alimentares/alimentos-personalizados/_proxy.ts',
  'app/api/planos-alimentares/alimentos-personalizados/route.ts',
  'app/api/planos-alimentares/alimentos-personalizados/busca/route.ts',
  'app/api/planos-alimentares/alimentos-personalizados/[alimentoId]/route.ts',
  'app/api/planos-alimentares/alimentos-personalizados/[alimentoId]/medidas-caseiras/route.ts',
  'app/api/planos-alimentares/alimentos-personalizados/[alimentoId]/medidas-caseiras/[medidaId]/route.ts',
  'app/api/planos-alimentares/modelos/route.ts',
  'app/api/planos-alimentares/modelos/[modeloId]/route.ts',
  'app/api/planos-alimentares/modelos/[modeloId]/versoes/route.ts',
  'app/api/planos-alimentares/modelos/[modeloId]/versoes/[numero]/route.ts',
  'app/api/planos-alimentares/modelos/[modeloId]/versoes/[numero]/restaurar/route.ts',
  'app/api/planos-alimentares/receitas/compartilhamentos/route.ts',
  'app/api/planos-alimentares/receitas/consulta/route.ts',
  'app/api/planos-alimentares/receitas/[receitaId]/previa-porcionamento/route.ts',
  'app/api/planos-alimentares/receitas/route.ts',
  'app/api/planos-alimentares/receitas/[receitaId]/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/[planoId]/rascunho/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/[planoId]/publicacao/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/[planoId]/revisao/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/[planoId]/nova-versao/route.ts',
  'app/api/pacientes/[id]/planos-alimentares/[planoId]/arquivamento/route.ts',
  'lib/server/cold-start-bff.ts',
  'lib/server/erros-backend-planos.ts',
  'lib/server/permissoes-bff.ts',
  'lib/server/sessao-bff.ts'
];

function executar(comando, args, cwd = raiz) {
  const resultado = spawnSync(comando, args, { cwd, stdio: 'inherit' });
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

// L2: o catálogo de mensagens repassáveis precisa estar em dia com o backend.
executar(process.execPath, [join(raiz, 'scripts', 'gerar-mensagens-backend-planos.mjs'), '--check']);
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
executar(process.execPath, ['--test', join(temporaria, 'scripts', 'planos-alimentares-bff.spec.js')], temporaria);
rmSync(temporaria, { recursive: true, force: true });
