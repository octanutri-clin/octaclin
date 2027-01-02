import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { compararComLimites, medirMaiorArquivo, medirPaginas } from './validar-peso-paginas.mjs';

/** Bytes ao acaso não comprimem: o arquivo de teste pesa o que o tamanho diz. */
const conteudo = (kb) => randomBytes(kb * 1024);

test('soma o que a página baixa ao abrir, sem repetir arquivo e sem contar o que vem depois', () => {
  const raiz = mkdtempSync(join(tmpdir(), 'peso-'));
  const gravar = (caminho, dados) => {
    mkdirSync(dirname(join(raiz, caminho)), { recursive: true });
    writeFileSync(join(raiz, caminho), dados);
  };
  try {
    gravar('build-manifest.json', JSON.stringify({ rootMainFiles: ['static/chunks/main.js'] }));
    gravar('static/chunks/main.js', conteudo(10));
    gravar('static/chunks/app/x/[id]/page.js', conteudo(20));
    gravar('static/chunks/depois.js', conteudo(90));
    const manifesto = { clientModules: {
      a: { chunks: ['77', 'static/chunks/app/x/%5Bid%5D/page.js'] },
      b: { chunks: ['77', 'static/chunks/app/x/%5Bid%5D/page.js', '1', 'static/chunks/main.js'] }
    } };
    gravar('server/app/x/[id]/page_client-reference-manifest.js', `globalThis.__RSC_MANIFEST=(globalThis.__RSC_MANIFEST||{});globalThis.__RSC_MANIFEST["/x/[id]/page"]=${JSON.stringify(manifesto)};`);

    const medidas = medirPaginas(raiz);
    assert.deepEqual(medidas, { '/x/[id]': 30 });
    assert.equal(medirMaiorArquivo(raiz).arquivo, 'depois.js');
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
});

test('acusa página, arquivo e limite de página que não existe mais', () => {
  const limites = { padrao: 100, maiorArquivo: 50, paginas: { '/pesada': 150, '/sumiu': 90 } };
  assert.deepEqual(compararComLimites({ '/leve': 100, '/pesada': 150 }, { arquivo: 'a.js', peso: 50 }, { ...limites, paginas: { '/pesada': 150 } }), []);
  const problemas = compararComLimites({ '/leve': 101, '/pesada': 151 }, { arquivo: 'a.js', peso: 51 }, limites);
  assert.equal(problemas.length, 4);
  assert.match(problemas.join('\n'), /a\.js: 51 KB, limite 50 KB[\s\S]*\/leve: 101 KB, limite 100 KB[\s\S]*\/pesada: 151 KB, limite 150 KB[\s\S]*\/sumiu/);
});
