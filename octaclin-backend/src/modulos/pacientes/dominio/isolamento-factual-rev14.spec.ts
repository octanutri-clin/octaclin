import { readFileSync } from 'node:fs';
import path, { resolve, relative, sep } from 'node:path';
import ts from 'typescript';

/** Inclui imports de tipos e exports conservadoramente. */
function dependencias(raiz: string, carregar: (arquivo: string) => string | undefined, resolver: (nome: string, arquivo: string) => string | undefined): Set<string> {
  const visitados = new Set<string>();
  const visitar = (arquivo: string) => {
    if (visitados.has(arquivo)) return;
    visitados.add(arquivo);
    const conteudo = carregar(arquivo);
    if (conteudo === undefined) throw new Error('Fonte local da fronteira de produção não encontrada.');
    for (const entrada of ts.preProcessFile(conteudo, true, true).importedFiles) {
      const destino = resolver(entrada.fileName, arquivo);
      if (destino) visitar(destino);
    }
  };
  visitar(raiz);
  return visitados;
}

/** Destino dentro de src, no formato de caminho da plataforma; o TypeScript devolve `/` também no Windows. */
function destinoNaFronteira(src: string, destino: string | undefined, caminho: typeof path = path): string | undefined {
  const alvo = destino && caminho.resolve(destino);
  return alvo && alvo.startsWith(src + caminho.sep) ? alvo : undefined;
}

describe('REV14: entrega factual sem consumidores assistenciais de classificadores', () => {
  it('reconhece destino do TypeScript com barras normais no Windows e recusa o que está fora de src', () => {
    const src = path.win32.resolve('C:\\repo\\octaclin-backend\\src');
    expect(destinoNaFronteira(src, 'C:/repo/octaclin-backend/src/modulos/a.ts', path.win32)).toBe('C:\\repo\\octaclin-backend\\src\\modulos\\a.ts');
    expect(destinoNaFronteira(src, 'C:/repo/octaclin-backend/node_modules/x/index.d.ts', path.win32)).toBeUndefined();
    expect(destinoNaFronteira(src, 'C:/repo/octaclin-backend/src-outra/a.ts', path.win32)).toBeUndefined();
    expect(destinoNaFronteira(path.posix.resolve('/repo/src'), '/repo/src/a.ts', path.posix)).toBe('/repo/src/a.ts');
  });
  it('inspeciona dependências transitivas, ciclos e import dinâmico', () => {
    const fontes: Record<string, string> = { main: "import './servico';", servico: "export * from './apoio';", apoio: "import('./classificador'); import './servico';", classificador: 'export const x = 1;' };
    const r = dependencias('main', f => fontes[f], n => n.replace('./', ''));
    expect([...r]).toEqual(['main', 'servico', 'apoio', 'classificador']);
  });
  it('grafo real de main não importa núcleos experimentais ou pesquisas', () => {
    const raiz = resolve(__dirname, '../../../..');
    const config = ts.readConfigFile(resolve(raiz, 'tsconfig.json'), ts.sys.readFile);
    const opcoes = ts.parseJsonConfigFileContent(config.config, ts.sys, raiz).options;
    const r = dependencias(resolve(raiz, 'src/main.ts'), f => ts.sys.readFile(f), (nome, arquivo) => {
      const destino = ts.resolveModuleName(nome, arquivo, opcoes, ts.sys).resolvedModule?.resolvedFileName;
      return destinoNaFronteira(resolve(raiz, 'src'), destino);
    });
    const nomes = [...r].map(f => relative(raiz, f).split(sep).join('/'));
    expect(nomes).toContain('src/modulos/pacientes/aplicacao/servico-pacientes.ts');
    expect(nomes.some(n => /classificador-pediatrico-isolado|indicadores-pediatricos-candidatos|politica-prematuridade-candidata|protocolo-pediatrico-rev9|intergrowth-investigacao|validacao-rev11-investigacao/.test(n))).toBe(false);
    expect(readFileSync(resolve(raiz, 'src/modulos/pacientes/dominio/antropometria-pediatrica.ts'), 'utf8')).not.toMatch(/process\.env|escoreZ:|percentil:/);
  });
});
