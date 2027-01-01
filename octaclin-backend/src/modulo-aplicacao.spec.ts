import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Monta o grafo de injecao real, com todos os modulos. O modo `preview` do Nest
 * resolve cada dependencia como no boot, mas nao executa construtores nem
 * fabricas: nao abre Postgres, Redis nem fila.
 *
 * Existe porque `main.spec.ts` simula o `ModuloAplicacao` e o smoke de telas usa
 * a API de demonstracao. Sem esta prova, uma guarda usada fora do modulo que a
 * declara passa em toda a CI e so derruba o processo no deploy.
 */
describe('grafo de injecao da aplicacao', () => {
  const papelOriginal = process.env.OCTACLIN_PROCESSO;

  afterEach(() => {
    if (papelOriginal === undefined) delete process.env.OCTACLIN_PROCESSO;
    else process.env.OCTACLIN_PROCESSO = papelOriginal;
  });

  // Os processadores entram ou saem da lista de providers no carregamento do
  // modulo, conforme o papel; por isso cada papel recarrega tudo.
  it.each(['web', 'worker', 'all'])('resolve todas as dependencias no papel %s', async (papel) => {
    process.env.OCTACLIN_PROCESSO = papel;

    await jest.isolateModulesAsync(async () => {
      const { NestFactory } = await import('@nestjs/core');
      const { ModuloAplicacao } = await import('./modulo-aplicacao');

      const aplicacao = await NestFactory.create(ModuloAplicacao, {
        preview: true,
        abortOnError: false,
        logger: false
      });

      expect(aplicacao).toBeDefined();
    });
  }, 120_000);

  it.each([[undefined, true], ['chave-sintetica-de-manutencao-com-mais-de-32', false]])('com a chave de manutencao %s, rotinas agendadas: %s', async (chave, ligadas) => {
    if (chave) process.env.OCTACLIN_MANUTENCAO_CHAVE = chave; else delete process.env.OCTACLIN_MANUTENCAO_CHAVE;
    try {
      await jest.isolateModulesAsync(async () => {
        const { ModuloProcessamento } = await import('./infraestrutura/processamento/modulo-processamento');
        const importados = Reflect.getMetadata('imports', ModuloProcessamento) as Array<{ providers?: Array<{ useValue?: { cronJobs?: boolean } }> }>;
        const opcoes = importados.flatMap((m) => m.providers ?? []).map((p) => p.useValue?.cronJobs).filter((v) => v !== undefined);
        expect(opcoes).toEqual([ligadas]);
      });
    } finally { delete process.env.OCTACLIN_MANUTENCAO_CHAVE; }
  });

  // O inventario sai do codigo-fonte: uma rotina nova entra na conta sozinha, e uma classe com `@Cron` que nenhum
  // modulo declara (rotina que nunca roda) derruba o teste. Cada `ScheduleModule.forRoot()` cria outra instancia, e
  // cada instancia agenda todos os `@Cron`; uma classe declarada em dois modulos tambem roda duas vezes.
  it.each([['web', 0], ['worker', 1], ['all', 1]])('no papel %s, cada rotina do codigo e agendada %s vez', async (papel, vezes) => {
    const esperadas = rotinasNoCodigo();
    expect(esperadas.length).toBeGreaterThan(20);
    process.env.OCTACLIN_PROCESSO = papel;

    await jest.isolateModulesAsync(async () => {
      const { ModulesContainer, NestFactory } = await import('@nestjs/core');
      const { ScheduleModule } = await import('@nestjs/schedule');
      const { ModuloAplicacao } = await import('./modulo-aplicacao');
      const aplicacao = await NestFactory.create(ModuloAplicacao, { preview: true, abortOnError: false, logger: false });
      const modulos = [...aplicacao.get(ModulesContainer).values()];

      // O agendador do Nest olha providers e controllers.
      const agendadas = modulos.flatMap((modulo) =>
        [...modulo.providers.values(), ...modulo.controllers.values()].flatMap(({ metatype }) => {
          const prototipo = (metatype as { prototype?: object } | null)?.prototype;
          if (!prototipo) return [];
          return Object.getOwnPropertyNames(prototipo)
            .filter((nome) => {
              const metodo = Object.getOwnPropertyDescriptor(prototipo, nome)?.value as unknown;
              return typeof metodo === 'function' && Reflect.hasMetadata('SCHEDULE_CRON_OPTIONS', metodo);
            })
            .map((nome) => `${metatype?.name}.${nome}`);
        })
      );

      expect(modulos.filter((modulo) => modulo.metatype === ScheduleModule)).toHaveLength(1);
      expect(agendadas.sort()).toEqual(vezes ? esperadas : []);
    });
  }, 120_000);
});

/** `Classe.metodo` de cada `@Cron(` nos arquivos que nao sao teste. */
function rotinasNoCodigo(): string[] {
  const arquivos = (readdirSync(__dirname, { recursive: true }) as string[]).filter((nome) => nome.endsWith('.ts') && !nome.endsWith('.spec.ts'));
  return arquivos
    .flatMap((nome) => {
      const fonte = readFileSync(join(__dirname, nome), 'utf8');
      return [...fonte.matchAll(/^ *@Cron\(/gm)].map(({ index }) => {
        const classe = [...fonte.slice(0, index).matchAll(/^export class (\w+)/gm)].at(-1)?.[1];
        const metodo = /^ *(?:async )?(\w+)\(/m.exec(fonte.slice(fonte.indexOf('\n', index)))?.[1];
        return `${classe}.${metodo}`;
      });
    })
    .sort();
}
