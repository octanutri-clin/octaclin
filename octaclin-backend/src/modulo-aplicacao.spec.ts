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
});
