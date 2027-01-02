/**
 * Impede que uma página volte a ficar pesada. Roda depois do `pnpm build` e soma, comprimido, o JavaScript que cada tela baixa
 * para abrir. O que entra sob demanda (abas, editores) não conta: é esse o jeito de aliviar uma página que passar do limite.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const LIMITES_KB = JSON.parse(readFileSync(new URL('./limites-peso-paginas.json', import.meta.url), 'utf8'));

function arquivos(pasta) {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    return statSync(caminho).isDirectory() ? arquivos(caminho) : [caminho];
  });
}

/** Lê o manifesto que o Next grava para cada página: quais arquivos ela pede ao abrir. */
function lerManifesto(caminho) {
  const texto = readFileSync(caminho, 'utf8');
  const marca = '"]=';
  const inicio = texto.indexOf(marca) + marca.length;
  return JSON.parse(texto.slice(inicio).replace(/;?\s*$/, ''));
}

export function medirPaginas(raiz) {
  const pastaApp = join(raiz, 'server', 'app');
  const comuns = JSON.parse(readFileSync(join(raiz, 'build-manifest.json'), 'utf8')).rootMainFiles;
  const pesos = new Map();
  const pesar = (arquivo) => {
    if (!pesos.has(arquivo)) pesos.set(arquivo, gzipSync(readFileSync(join(raiz, arquivo))).length);
    return pesos.get(arquivo);
  };
  return Object.fromEntries(arquivos(pastaApp)
    .filter((caminho) => caminho.endsWith('page_client-reference-manifest.js'))
    .map((caminho) => {
      const rota = `/${relative(pastaApp, caminho).replaceAll('\\', '/').replace(/\/?page_client-reference-manifest\.js$/, '')}`;
      const js = new Set([...comuns, ...Object.values(lerManifesto(caminho).clientModules).flatMap(({ chunks }) => chunks.filter((parte) => parte.startsWith('static/')))].map((arquivo) => decodeURIComponent(arquivo)));
      return [rota, Math.round([...js].reduce((total, arquivo) => total + pesar(arquivo), 0) / 1024)];
    })
    .sort(([a], [b]) => a.localeCompare(b)));
}

/** O maior arquivo de JavaScript do site, para uma parte sob demanda também não crescer sem ninguém ver. */
export function medirMaiorArquivo(raiz) {
  const pasta = join(raiz, 'static', 'chunks');
  const pesos = arquivos(pasta).filter((caminho) => caminho.endsWith('.js'))
    .map((caminho) => ({ arquivo: relative(pasta, caminho), peso: Math.round(gzipSync(readFileSync(caminho)).length / 1024) }));
  return pesos.sort((a, b) => b.peso - a.peso)[0];
}

export function compararComLimites(medidas, maior, limites) {
  const problemas = [];
  if (maior && maior.peso > limites.maiorArquivo) problemas.push(`arquivo ${maior.arquivo}: ${maior.peso} KB, limite ${limites.maiorArquivo} KB`);
  for (const [rota, peso] of Object.entries(medidas)) {
    const limite = limites.paginas[rota] ?? limites.padrao;
    if (peso > limite) problemas.push(`${rota}: ${peso} KB, limite ${limite} KB`);
  }
  for (const rota of Object.keys(limites.paginas)) if (!(rota in medidas)) problemas.push(`${rota}: tem limite, mas a página não existe mais`);
  return problemas;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const raiz = fileURLToPath(new URL('../.next', import.meta.url));
  if (!existsSync(join(raiz, 'build-manifest.json'))) {
    console.error('Rode `pnpm build` antes de medir as páginas.');
    process.exit(1);
  }
  const medidas = medirPaginas(raiz);
  for (const [rota, peso] of Object.entries(medidas)) console.log(`${String(peso).padStart(5)} KB  ${rota}`);
  const maior = medirMaiorArquivo(raiz);
  if (maior) console.log(`${String(maior.peso).padStart(5)} KB  maior arquivo (${maior.arquivo})`);
  const problemas = compararComLimites(medidas, maior, LIMITES_KB);
  if (!Object.keys(medidas).length) problemas.push('nenhuma página encontrada no build');
  if (problemas.length) {
    console.error(`\nAcima do limite:\n- ${problemas.join('\n- ')}\nCarregue a parte pesada com parteSobDemanda ou explique na PR por que o limite sobe.`);
    process.exit(1);
  }
  console.log(`\n${Object.keys(medidas).length} páginas dentro do limite.`);
}
