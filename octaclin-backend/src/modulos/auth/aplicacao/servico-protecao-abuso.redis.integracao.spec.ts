import Redis from 'ioredis';
import { HttpException, HttpStatus } from '@nestjs/common';
import { ServicoProtecaoAbuso } from './servico-protecao-abuso';
import { criarConexaoRedis } from '../../comunicacoes/aplicacao/configuracao-redis';

const descreverRedisReal = process.env.REDIS_PROVA_REAL === 'true' ? describe : describe.skip;

descreverRedisReal('ServicoProtecaoAbuso com Redis real', () => {
  const prefixo = `octaclin:teste:abuso:${process.pid}`;
  let redis: Redis;
  let servico: ServicoProtecaoAbuso;

  beforeAll(async () => {
    // R4-700-01: o cliente sai da mesma fabrica do provider de producao (protocolo fixado), apontada para o
    // Redis descartavel da prova; o ambiente da suite e restaurado logo depois.
    // R4-700-03: o esquema de REDIS_PROVA_URL decide o TLS da prova (rediss:// negocia TLS, redis:// nao); um
    // REDIS_TLS herdado do ambiente nao vale para o endpoint descartavel.
    const urlOriginal = process.env.REDIS_URL;
    const tlsOriginal = process.env.REDIS_TLS;
    process.env.REDIS_URL = process.env.REDIS_PROVA_URL ?? 'redis://127.0.0.1:6379';
    delete process.env.REDIS_TLS;
    try {
      redis = new Redis({ ...criarConexaoRedis(), lazyConnect: true, maxRetriesPerRequest: 1 });
    } finally {
      if (urlOriginal === undefined) delete process.env.REDIS_URL;
      else process.env.REDIS_URL = urlOriginal;
      if (tlsOriginal !== undefined) process.env.REDIS_TLS = tlsOriginal;
    }
    await redis.connect();
    servico = new ServicoProtecaoAbuso(redis);
  });

  afterEach(async () => {
    const chaves = await redis.keys(`${prefixo}:*`);
    if (chaves.length) await redis.del(...chaves);
  });

  afterAll(async () => {
    await redis.quit();
  });

  it('conecta em RESP2, como o provider de producao', async () => {
    expect(await redis.client('INFO')).toMatch(/\bresp=2\b/);
  });

  it('admite exatamente o limite e rejeita o excedente sob concorrencia', async () => {
    const politica = {
      maxTentativas: 10,
      janelaMs: 60_000,
      bloqueioMs: 120_000,
      mensagemBloqueio: 'Bloqueado.'
    };

    const resultados = await Promise.allSettled(
      Array.from({ length: 40 }, () => servico.consumirTentativa(`${prefixo}:limite`, politica, 1_000))
    );
    const aceitas = resultados.filter((resultado) => resultado.status === 'fulfilled');
    const rejeitadas = resultados.filter((resultado) => resultado.status === 'rejected');

    expect(aceitas).toHaveLength(politica.maxTentativas);
    expect(rejeitadas).toHaveLength(30);
    for (const resultado of rejeitadas) {
      expect(resultado.status).toBe('rejected');
      if (resultado.status === 'rejected') {
        expect(resultado.reason).toBeInstanceOf(HttpException);
        expect((resultado.reason as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
      }
    }
  });

  it('concede uma unica reserva de idempotencia em chamadas concorrentes', async () => {
    const resultados = await Promise.all(
      Array.from({ length: 40 }, () => servico.reservarIdempotencia(`${prefixo}:replay`, 60_000))
    );

    expect(resultados.filter(Boolean)).toHaveLength(1);
    await expect(servico.obterEstadoIdempotencia(`${prefixo}:replay`)).resolves.toBe('processando');
    await servico.concluirIdempotencia(`${prefixo}:replay`, 60_000);
    await expect(servico.obterEstadoIdempotencia(`${prefixo}:replay`)).resolves.toBe('concluido');
  });
});
