import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const temporaria = mkdtempSync(join(tmpdir(), 'octaclin-pa06-selecao-'));
function executar(comando, args) {
  const resultado = spawnSync(comando, args, { cwd: raiz, stdio: 'inherit' });
  if (resultado.status !== 0) { rmSync(temporaria, { recursive: true, force: true }); process.exit(resultado.status ?? 1); }
}
executar(process.execPath, [join(raiz, 'node_modules/typescript/bin/tsc'), '--ignoreConfig', '--target', 'ES2022', '--module', 'commonjs', '--moduleResolution', 'node', '--ignoreDeprecations', '6.0', '--types', 'node', '--esModuleInterop', '--skipLibCheck', '--outDir', temporaria,
  'scripts/relatorio-factual.spec.ts', 'scripts/registro-analise-factual.spec.ts', 'scripts/previa-micronutrientes-plano.spec.ts', 'scripts/cenarios-rascunho.spec.ts', 'scripts/calculo-combinado-planos.spec.ts', 'scripts/micronutrientes-factuais.spec.ts', 'scripts/contribuicoes-micronutrientes.spec.ts', 'scripts/historico-micronutrientes-factuais.spec.ts', 'scripts/comparacao-versoes-factuais.spec.ts', 'scripts/food06-m01-contrato.spec.ts', 'scripts/referencias-dieteticas-factuais.spec.ts', 'scripts/consistencia-saidas-factuais.spec.ts', 'lib/historico-micronutrientes-factuais.ts', 'lib/calculo-combinado-planos-api.ts', 'lib/calculo-combinado-planos.ts', 'lib/plano-alimentar-api.ts']);
executar(process.execPath, ['--test', join(temporaria, 'scripts/relatorio-factual.spec.js'), join(temporaria, 'scripts/registro-analise-factual.spec.js'), join(temporaria, 'scripts/previa-micronutrientes-plano.spec.js'), join(temporaria, 'scripts/cenarios-rascunho.spec.js'), join(temporaria, 'scripts/calculo-combinado-planos.spec.js'), join(temporaria, 'scripts/micronutrientes-factuais.spec.js'), join(temporaria, 'scripts/contribuicoes-micronutrientes.spec.js'), join(temporaria, 'scripts/historico-micronutrientes-factuais.spec.js'), join(temporaria, 'scripts/comparacao-versoes-factuais.spec.js'), join(temporaria, 'scripts/food06-m01-contrato.spec.js'), join(temporaria, 'scripts/referencias-dieteticas-factuais.spec.js'), join(temporaria, 'scripts/consistencia-saidas-factuais.spec.js')]);
rmSync(temporaria, { recursive: true, force: true });
