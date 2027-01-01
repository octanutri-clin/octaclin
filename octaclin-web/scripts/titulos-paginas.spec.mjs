import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const raiz = path.join(import.meta.dirname, '..', 'app');
const TITULO = /export const metadata(?:: Metadata)? = \{\s*title: '([^']+) \| OctaClin'/;

function paginas(diretorio) {
  return fs.readdirSync(diretorio, { withFileTypes: true }).flatMap((item) => {
    const destino = path.join(diretorio, item.name);
    if (item.isDirectory()) return paginas(destino);
    return item.name === 'page.tsx' ? [destino] : [];
  });
}

function titulo(arquivo) {
  // Página de cliente não exporta metadados; o título dela fica no layout ao lado.
  for (const candidato of [arquivo, path.join(path.dirname(arquivo), 'layout.tsx')]) {
    const achado = fs.existsSync(candidato) && fs.readFileSync(candidato, 'utf8').match(TITULO);
    if (achado) return achado[1];
  }
  return undefined;
}

test('toda pagina tem titulo proprio na aba, sem repetir dentro da mesma area', () => {
  const vistos = new Map();
  const semTitulo = [];
  for (const arquivo of paginas(raiz)) {
    const nome = path.relative(raiz, arquivo);
    const texto = titulo(arquivo);
    if (!texto) { semTitulo.push(nome); continue; }
    const chave = `${nome.startsWith('portal') ? 'portal' : 'console'}: ${texto}`;
    assert.equal(vistos.get(chave), undefined, `${nome} repete o titulo de ${vistos.get(chave)}`);
    vistos.set(chave, nome);
  }
  assert.deepEqual(semTitulo, []);
});
