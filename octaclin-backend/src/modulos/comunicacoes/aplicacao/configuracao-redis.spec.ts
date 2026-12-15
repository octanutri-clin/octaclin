import { criarConexaoRedis } from './configuracao-redis';

/**
 * O ioredis 6 conecta com RESP3 por padrao (`HELLO 3`). Em RESP3, um script Lua
 * que devolve `false` chega ao cliente como booleano, e nao como nulo -- e o
 * BullMQ roda dezenas de scripts Lua. O protocolo fica fixado em RESP2, o mesmo
 * fio do ioredis 5, e todo cliente sai desta funcao: filas, protecao contra
 * abuso, state do OAuth e health check. Adotar RESP3 e decisao propria, com
 * prova da fila nos dois protocolos.
 */
describe('criarConexaoRedis', () => {
  const ambienteOriginal = { ...process.env };

  afterEach(() => {
    process.env = { ...ambienteOriginal };
  });

  function limparRedis() {
    for (const nome of ['REDIS_URL', 'REDIS_HOST', 'REDIS_PORTA', 'REDIS_USUARIO', 'REDIS_SENHA', 'REDIS_TLS']) {
      delete process.env[nome];
    }
  }

  it('fixa RESP2 quando a conexao vem de REDIS_URL', () => {
    limparRedis();
    process.env.REDIS_URL = 'rediss://usuario-sintetico:senha-sintetica@redis.exemplo.invalid:6380';

    expect(criarConexaoRedis()).toEqual(
      expect.objectContaining({ protocol: 2, host: 'redis.exemplo.invalid', port: 6380, tls: {} })
    );
  });

  it('fixa RESP2 quando a conexao vem das variaveis soltas', () => {
    limparRedis();
    process.env.REDIS_HOST = 'redis-local';

    expect(criarConexaoRedis()).toEqual(expect.objectContaining({ protocol: 2, host: 'redis-local', port: 6379 }));
  });

  it('fixa RESP2 no padrao sem nenhuma variavel', () => {
    limparRedis();

    expect(criarConexaoRedis()).toEqual(expect.objectContaining({ protocol: 2, host: 'localhost' }));
  });
});
