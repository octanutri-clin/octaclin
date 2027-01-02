// Gera o texto dos guias mostrado em "Ajuda" e copia as imagens, a partir de docs/product.
// O documento é a única fonte: mude lá e rode de novo.
//
// Uso: node scripts/gerar-guias.mjs [--check]
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raizWeb = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const docs = resolve(raizWeb, '..', 'docs', 'product');
const destino = join(raizWeb, 'lib', 'guias.gerado.ts');
const pastaImagens = join(raizWeb, 'public', 'guia');

/** Largura e altura ficam nos bytes 16 a 23 de todo PNG. */
function tamanhoDaImagem(arquivo) {
  const cabecalho = readFileSync(join(docs, 'imagens-guia', arquivo)).subarray(16, 24);
  return { largura: cabecalho.readUInt32BE(0), altura: cabecalho.readUInt32BE(4) };
}

/** Só o que os guias usam: títulos, parágrafos, listas, listas numeradas e imagens. Outra marcação faz o gerador falhar. */
export function lerGuia(texto) {
  const blocos = [];
  for (const trecho of texto.trim().split(/\n{2,}/)) {
    const linhas = trecho.split('\n');
    const imagem = /^!\[([^\]]+)\]\(imagens-guia\/([a-z-]+\.png)\)$/.exec(trecho);
    if (imagem) blocos.push({ tipo: 'imagem', texto: imagem[1], arquivo: imagem[2], ...tamanhoDaImagem(imagem[2]) });
    else if (trecho.startsWith('# ')) blocos.push({ tipo: 'titulo', texto: trecho.slice(2) });
    else if (trecho.startsWith('## ')) blocos.push({ tipo: 'secao', texto: trecho.slice(3) });
    else if (linhas.every((linha) => linha.startsWith('- '))) blocos.push({ tipo: 'lista', itens: linhas.map((linha) => linha.slice(2)) });
    else if (linhas.every((linha) => /^\d+\. /.test(linha))) blocos.push({ tipo: 'passos', itens: linhas.map((linha) => linha.replace(/^\d+\. /, '')) });
    else if (/^[#>|`!]|^\d+\. |^- |\]\(/m.test(trecho)) throw new Error(`Marcação não prevista no guia: ${trecho.slice(0, 60)}`);
    else blocos.push({ tipo: 'texto', texto: linhas.join(' ') });
  }
  return blocos;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const conferir = process.argv.includes('--check');
  const clinica = lerGuia(readFileSync(join(docs, 'GUIA_RAPIDO_CLINICA.md'), 'utf8'));
  const paciente = lerGuia(readFileSync(join(docs, 'GUIA_RAPIDO_PACIENTE.md'), 'utf8'));
  const gerado = `// Gerado por scripts/gerar-guias.mjs a partir de docs/product. Não edite à mão.
export type BlocoGuia =
  | { tipo: 'titulo' | 'secao' | 'texto'; texto: string }
  | { tipo: 'imagem'; texto: string; arquivo: string; largura: number; altura: number }
  | { tipo: 'lista' | 'passos'; itens: string[] };

export const GUIA_CLINICA: BlocoGuia[] = ${JSON.stringify(clinica, null, 2)};

export const GUIA_PACIENTE: BlocoGuia[] = ${JSON.stringify(paciente, null, 2)};
`;
  const imagens = [...clinica, ...paciente].filter((bloco) => bloco.tipo === 'imagem').map((bloco) => bloco.arquivo);
  const origem = (arquivo) => join(docs, 'imagens-guia', arquivo);
  if (conferir) {
    const atrasados = [
      ...(existsSync(destino) && readFileSync(destino, 'utf8') === gerado ? [] : ['lib/guias.gerado.ts']),
      ...imagens.filter((arquivo) => !existsSync(join(pastaImagens, arquivo)) || !readFileSync(origem(arquivo)).equals(readFileSync(join(pastaImagens, arquivo))))
    ];
    if (atrasados.length) {
      console.error(`Guias fora de dia com docs/product: ${atrasados.join(', ')}. Rode node scripts/gerar-guias.mjs.`);
      process.exit(1);
    }
    console.log('Guias em dia com docs/product.');
  } else {
    mkdirSync(pastaImagens, { recursive: true });
    for (const arquivo of imagens) copyFileSync(origem(arquivo), join(pastaImagens, arquivo));
    writeFileSync(destino, gerado);
    console.log(`Guias gerados (${clinica.length + paciente.length} blocos, ${imagens.length} imagens).`);
  }
}
