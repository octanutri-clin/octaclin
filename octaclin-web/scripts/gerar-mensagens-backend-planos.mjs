// Gera o catálogo fechado de mensagens de erro que o proxy de planos alimentares
// pode repassar ao navegador (L2 da reauditoria FOOD06 de 2026-12-06).
//
// Entram só textos escritos no código do backend que chegam como 400, 409 ou 422:
// - literais de `new BadRequest|Conflict|UnprocessableEntityException('...')`;
// - literais dos erros de domínio repassados com `erro.message` (grupos,
//   alimentos personalizados, equivalências e validação/cálculo do plano);
// - moldes de validação do plano (`Refeicao 2 precisa de ao menos um item.`), em
//   que cada interpolação vira um padrão restrito a índices, limites e nomes de
//   campo do código. Interpolação desconhecida faz o gerador falhar.
// Mensagens do ValidationPipe e qualquer outro texto viram a mensagem fixa do status.
//
// Uso: node scripts/gerar-mensagens-backend-planos.mjs [--check]
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raizWeb = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const modulo = resolve(raizWeb, '..', 'octaclin-backend', 'src', 'modulos', 'planos-alimentares');
const destino = join(raizWeb, 'lib', 'server', 'mensagens-backend-planos.gerado.ts');

const PADROES = [
  /new (?:BadRequest|Conflict|UnprocessableEntity)Exception\('([^'\\]+)'\)/g,
  /new ConflitoAplicacaoGrupo\('([^'\\]+)'\)/g,
  /class (?:ReferenciaCustomConflitanteError|ConflitoEquivalenciaEdicao) extends Error \{ ?constructor\(\) ?\{ ?super\('([^'\\]+)'\)/g,
  /new DocumentoGrupoInvalido\('([^'\\]+)'\)/g
];
// Arquivos cujos erros o serviço repassa como 400 com `erro.message`.
const DOMINIO_REPASSADO = ['plano-alimentar.ts', 'calculo-nutricional.ts', 'decimal-nutricional.ts', 'micronutrientes.ts']
  .map((nome) => join(modulo, 'dominio', nome));
const LITERAL_DOMINIO = /throw new Error\('([^'\\]+)'\)/g;
const MOLDE_DOMINIO = /throw new Error\(`([^`\\]+)`\)/g;
const N = '[1-9][0-9]{0,2}';
// `${campo}` só pode ser uma chave de NutrientesPorcaoPlano.
function camposNutrientes() {
  const fonte = readFileSync(join(modulo, 'dominio', 'plano-alimentar.ts'), 'utf8');
  const bloco = /export interface NutrientesPorcaoPlano \{([^}]+)\}/.exec(fonte)?.[1] ?? '';
  const campos = [...bloco.matchAll(/^\s*([A-Za-z][A-Za-z0-9]*)\??:/gm)].map((m) => m[1]);
  if (campos.length < 4) { console.error('NutrientesPorcaoPlano não encontrado.'); process.exit(1); }
  return campos;
}
const ROTULO = `(?:Refeicao ${N}(?:: nome|, item ${N}(?:: descricao|: unidade)?)|Item ${N}(?:, substituicao ${N}(?:: descricao|: unidade)?|: substituicoes visiveis inicialmente))`;
const INTERPOLACOES = new Map([
  ['indiceRefeicao + 1', N],
  ['indiceItem + 1', N],
  ['maximo', '[1-9][0-9]{0,4}'],
  ['campo', `(?:${camposNutrientes().join('|')})`],
  ['rotulo', ROTULO]
]);
const escapar = (texto) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function arquivos(pasta) {
  return readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
    const caminho = join(pasta, e.name);
    if (e.isDirectory()) return arquivos(caminho);
    return e.name.endsWith('.ts') && !e.name.endsWith('.spec.ts') ? [caminho] : [];
  });
}

const mensagens = new Set();
for (const arquivo of arquivos(modulo)) {
  const fonte = readFileSync(arquivo, 'utf8');
  for (const padrao of PADROES) for (const m of fonte.matchAll(padrao)) mensagens.add(m[1]);
}
const moldes = new Set();
for (const arquivo of DOMINIO_REPASSADO) {
  const fonte = readFileSync(arquivo, 'utf8');
  for (const m of fonte.matchAll(LITERAL_DOMINIO)) mensagens.add(m[1]);
  for (const m of fonte.matchAll(MOLDE_DOMINIO)) {
    const partes = m[1].split(/\$\{([^}]+)\}/);
    moldes.add(partes.map((parte, i) => {
      if (i % 2 === 0) return escapar(parte);
      const padrao = INTERPOLACOES.get(parte.trim());
      if (!padrao) { console.error(`Interpolação desconhecida em ${arquivo}: \${${parte}}`); process.exit(1); }
      return padrao;
    }).join(''));
  }
}
for (const molde of moldes) {
  // O molde vira literal /.../: barra e quebra de linha encerrariam o literal, então falham aqui.
  if (/[\n\r/]/.test(molde)) { console.error(`Molde com barra ou quebra de linha: ${molde}`); process.exit(1); }
}
const ordenar = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const lista = [...mensagens].sort(ordenar);
const listaMoldes = [...moldes].sort(ordenar);
if (lista.length < 50) {
  console.error(`Catálogo suspeito: só ${lista.length} mensagens em ${modulo}.`);
  process.exit(1);
}

const conteudo = `// Arquivo gerado por scripts/gerar-mensagens-backend-planos.mjs. Não edite à mão.
// Textos literais do backend (planos-alimentares) para 400, 409 e 422 que o proxy
// de planos pode repassar. Qualquer outro texto vira a mensagem fixa do status.
export const MENSAGENS_BACKEND_PLANOS: readonly string[] = Object.freeze(${JSON.stringify(lista, null, 2)});

// Moldes (expressões regulares ancoradas) dos textos de validação do plano. Literais,
// para que nenhuma expressão seja montada em tempo de execução.
export const MOLDES_MENSAGENS_BACKEND_PLANOS: readonly RegExp[] = Object.freeze([
${listaMoldes.map((molde) => `  /^(?:${molde})$/`).join(',\n')}
]);
`;

if (process.argv.includes('--check')) {
  let atual = '';
  try { atual = readFileSync(destino, 'utf8'); } catch { /* ausente */ }
  if (atual !== conteudo) {
    console.error('lib/server/mensagens-backend-planos.gerado.ts está desatualizado. Rode: node scripts/gerar-mensagens-backend-planos.mjs');
    process.exit(1);
  }
  console.log(`Catálogo de mensagens do proxy de planos em dia (${lista.length} textos, ${listaMoldes.length} moldes).`);
} else {
  writeFileSync(destino, conteudo);
  console.log(`Catálogo gerado com ${lista.length} textos e ${listaMoldes.length} moldes.`);
}
