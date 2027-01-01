const consultas: string[] = [];
const encerrar = jest.fn().mockResolvedValue(undefined);
let cluster: { marca: string | null; bancos: string[]; roles: string[]; relacoes: number };

jest.mock('pg', () => ({
  ...jest.requireActual<object>('pg'),
  Client: class {
    connect = jest.fn().mockResolvedValue(undefined);
    end = encerrar;
    query(sql: string) {
      consultas.push(sql);
      if (sql.includes('shobj_description')) return Promise.resolve({ rows: [{ marca: cluster.marca }] });
      if (sql.startsWith('select datname')) return Promise.resolve({ rows: cluster.bancos.map((datname) => ({ datname })) });
      if (sql.startsWith('select rolname')) return Promise.resolve({ rows: cluster.roles.map((rolname) => ({ rolname })) });
      if (sql.startsWith('select count')) return Promise.resolve({ rows: [{ total: cluster.relacoes }] });
      return Promise.resolve({ rows: [] });
    }
  }
}));

interface Shim {
  MARCA: string;
  marcarCluster: () => Promise<void>;
  GenericContainer: new () => { withEnvironment(env: Record<string, string>): { start(): Promise<{ getMappedPort(): number }> } };
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const shim = require('../../../scripts/testcontainers-pg-local-shim.cjs') as Shim;
const iniciar = (env: Record<string, string> = {}) => new shim.GenericContainer().withEnvironment(env).start();
const escritas = () => consultas.filter((sql) => !/^select /i.test(sql));

/** Issue #512: o shim local apaga o cluster inteiro, e por isso precisa de prova de que ele é descartável. */
describe('shim local do PostgreSQL', () => {
  const portaOriginal = process.env.PG_LOCAL_PORTA;

  beforeEach(() => {
    consultas.length = 0;
    encerrar.mockClear();
    process.env.PG_LOCAL_PORTA = '55999';
    cluster = { marca: shim.MARCA, bancos: [], roles: [], relacoes: 0 };
  });
  afterAll(() => {
    if (portaOriginal === undefined) delete process.env.PG_LOCAL_PORTA; else process.env.PG_LOCAL_PORTA = portaOriginal;
  });

  it.each([null, 'default administrative connection database', 'octaclin:restore-dedicado', 'octaclin:cluster-descartavel '])(
    'com a marca %p não apaga nada e fecha a conexão',
    async (marca) => {
      cluster = { marca, bancos: ['banco_alheio'], roles: ['role_alheia'], relacoes: 0 };
      await expect(iniciar({ POSTGRES_USER: 'dono' })).rejects.toThrow('não está marcado como descartável');
      expect(escritas()).toEqual([]);
      expect(encerrar).toHaveBeenCalledTimes(1);
    }
  );

  it.each([undefined, '', '0', '-1', '5432a', '65536', ' 55432'])('com a porta %p nem conecta', async (porta) => {
    if (porta === undefined) delete process.env.PG_LOCAL_PORTA; else process.env.PG_LOCAL_PORTA = porta;
    await expect(iniciar()).rejects.toThrow('PG_LOCAL_PORTA');
    expect(() => shim.marcarCluster()).toThrow('PG_LOCAL_PORTA');
    expect(consultas).toEqual([]);
  });

  it('no cluster marcado, limpa e recria com os nomes protegidos', async () => {
    cluster.bancos = ['a"; drop role postgres; --'];
    cluster.roles = ['o"brien'];
    const banco = await iniciar({ POSTGRES_USER: 'do"no', POSTGRES_DB: 'meu banco', POSTGRES_PASSWORD: "se'nha" });
    expect(banco.getMappedPort()).toBe(55999);
    expect(escritas()).toEqual([
      'drop database "a""; drop role postgres; --" with (force)',
      'drop role "o""brien"',
      `create role "do""no" login superuser password 'se''nha'`,
      'create database "meu banco" owner "do""no"'
    ]);
    expect(encerrar).toHaveBeenCalledTimes(1);
  });

  it('só marca um cluster vazio', async () => {
    cluster.marca = null;
    await shim.marcarCluster();
    expect(escritas()).toEqual([`comment on database postgres is '${shim.MARCA}'`]);
  });

  it.each([{ bancos: ['banco_alheio'] }, { roles: ['role_alheia'] }, { relacoes: 1 }])('recusa marcar um cluster com %p', async (conteudo) => {
    cluster = { marca: null, bancos: [], roles: [], relacoes: 0, ...conteudo };
    await expect(shim.marcarCluster()).rejects.toThrow('não está vazio');
    expect(escritas()).toEqual([]);
    expect(encerrar).toHaveBeenCalledTimes(1);
  });
});
