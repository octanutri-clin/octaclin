// Gate da matriz de retencao (CV-03, decisao D15 de 2026-12-17).
//
// A matriz `tasks/food06-cv-03-matriz-retencao.md` diz, familia por familia,
// o que acontece com o dado do paciente quando a ficha e eliminada. Ela so
// vale se estiver completa: uma tabela nova com `paciente_id` que nao aparece
// la fica de fora da decisao de retencao sem ninguem perceber.
//
// Este gate varre as entidades TypeORM do backend, separa cada `@Entity` do
// arquivo e exige que toda tabela com a coluna `paciente_id` esteja citada na
// matriz entre crases. Tabela sem essa coluna (outbox, auditoria, storage)
// continua sendo responsabilidade da propria matriz.
//
// Limite: o gate le o ORM. Uma tabela criada so por migration, sem entidade,
// nao e vista.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const RAIZ_BACKEND = join(RAIZ, 'octaclin-backend', 'src');
export const CAMINHO_MATRIZ = join(RAIZ, 'tasks', 'food06-cv-03-matriz-retencao.md');

const PADRAO_ENTIDADE = /@Entity\(\s*['"]([a-z0-9_]+)['"]/g;
const PADRAO_COLUNA_PACIENTE = /name\s*:\s*['"]paciente_id['"]/;
const PADRAO_TABELA_CITADA = /`([a-z0-9_]+)`/g;

export function listarArquivosOrm(diretorio = RAIZ_BACKEND) {
  const arquivos = [];
  for (const nome of readdirSync(diretorio)) {
    const caminho = join(diretorio, nome);
    if (statSync(caminho).isDirectory()) {
      arquivos.push(...listarArquivosOrm(caminho));
    } else if (nome.endsWith('.orm.ts')) {
      arquivos.push({ caminho: relative(RAIZ, caminho).split('\\').join('/'), fonte: readFileSync(caminho, 'utf8') });
    }
  }
  return arquivos;
}

export function extrairTabelasComPaciente(arquivos) {
  const tabelas = [];
  for (const { caminho, fonte } of arquivos) {
    const entidades = [...fonte.matchAll(PADRAO_ENTIDADE)];
    entidades.forEach((entidade, indice) => {
      const fim = indice + 1 < entidades.length ? entidades[indice + 1].index : fonte.length;
      const bloco = fonte.slice(entidade.index, fim);
      if (PADRAO_COLUNA_PACIENTE.test(bloco)) tabelas.push({ tabela: entidade[1], caminho });
    });
  }
  return tabelas;
}

export function tabelasCitadasNaMatriz(texto) {
  return new Set([...texto.matchAll(PADRAO_TABELA_CITADA)].map((citacao) => citacao[1]));
}

export function executarGate(arquivos, textoMatriz) {
  const tabelas = extrairTabelasComPaciente(arquivos);
  const citadas = tabelasCitadasNaMatriz(textoMatriz);
  const violacoes = tabelas
    .filter(({ tabela }) => !citadas.has(tabela))
    .map(
      ({ tabela, caminho }) =>
        `${tabela} (${caminho}) tem paciente_id e nao esta na matriz de retencao. ` +
        'Inclua a tabela, entre crases, na familia certa de tasks/food06-cv-03-matriz-retencao.md, ' +
        'com o que acontece no DELETED e a pergunta ou decisao de retencao.'
    );
  return { total: tabelas.length, violacoes };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const { total, violacoes } = executarGate(listarArquivosOrm(), readFileSync(CAMINHO_MATRIZ, 'utf8'));
  console.log(`${total} tabelas com paciente_id verificadas.`);
  if (violacoes.length) {
    console.error(`\n${violacoes.length} reprovacoes:\n`);
    for (const violacao of violacoes) console.error(`  - ${violacao}`);
    process.exit(1);
  }
  console.log('Matriz de retencao cobre todas as tabelas com paciente_id.');
}
