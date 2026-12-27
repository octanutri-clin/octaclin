import Redis from 'ioredis';
import { Job, Queue, QueueEvents, Worker } from 'bullmq';
import { criarConexaoRedis } from '../../modulos/comunicacoes/aplicacao/configuracao-redis';
import { OPCOES_WORKER_BULLMQ } from './opcoes-worker-bullmq';
import { ProcessadorLimpezaFilas } from './processador-limpeza-filas';
import { ServicoRolloutOperacional } from '../../modulos/operacoes/aplicacao/servico-rollout-operacional';

/**
 * Prova da fila BullMQ e do state OAuth contra um Redis real.
 *
 * Por que existe: o BullMQ roda dezenas de scripts Lua, e o formato do que um
 * script devolve depende do protocolo da conexao (em RESP3, `false` do Lua
 * chega como booleano, e nao como nulo). Antes deste teste nenhuma prova
 * exercitava a fila contra Redis -- o CI verde de uma troca do cliente Redis nao
 * dizia nada sobre ela. Os casos espelham as opcoes que o codigo usa de verdade:
 * `jobId` deterministico (dedupe do outbox), `attempts` + backoff exponencial,
 * `removeOnComplete`/`removeOnFail`, job atrasado, `getJobCounts` (rollout
 * operacional) e as opcoes de worker de producao.
 *
 * A conexao sai de `criarConexaoRedis()`, a mesma fabrica do modulo de
 * processamento, para que o protocolo testado seja o de producao.
 *
 * Dados sinteticos apenas. Roda com `REDIS_PROVA_REAL=true` e Redis descartavel.
 */
const descreverRedisReal = process.env.REDIS_PROVA_REAL === 'true' ? describe : describe.skip;

const TIMEOUT_MS = 20_000;

descreverRedisReal('Fila BullMQ e state OAuth com Redis real', () => {
  const ambienteOriginal = { ...process.env };
  const prefixo = `octaclin-teste-fila-${process.pid}`;
  let conexao: ReturnType<typeof criarConexaoRedis>;
  let redis: Redis;
  const abertos: Array<{ close(): Promise<void> }> = [];

  function abrir<T extends { close(): Promise<void> }>(recurso: T): T {
    abertos.push(recurso);
    return recurso;
  }

  function novaFila(nome: string) {
    const fila = abrir(new Queue(nome, { connection: conexao, prefix: prefixo }));
    const eventos = abrir(new QueueEvents(nome, { connection: conexao, prefix: prefixo }));
    return { fila, eventos };
  }

  function novoWorker(nome: string, processar: (job: Job) => Promise<unknown>) {
    return abrir(
      new Worker(nome, processar, { connection: conexao, prefix: prefixo, ...OPCOES_WORKER_BULLMQ })
    );
  }

  beforeAll(async () => {
    process.env.REDIS_URL = process.env.REDIS_PROVA_URL ?? 'redis://127.0.0.1:6379';
    // R4-700-03: o esquema de REDIS_PROVA_URL decide o TLS da prova; REDIS_TLS herdado nao vale aqui (o afterAll
    // restaura o ambiente original).
    delete process.env.REDIS_TLS;
    conexao = criarConexaoRedis();
    redis = new Redis({ ...conexao, lazyConnect: true, maxRetriesPerRequest: 1 });
    await redis.connect();
  });

  afterEach(async () => {
    while (abertos.length) await abertos.pop()!.close();
    const chaves = await redis.keys(`${prefixo}:*`);
    if (chaves.length) await redis.del(...chaves);
  });

  afterAll(async () => {
    await redis.quit();
    process.env = { ...ambienteOriginal };
  });

  it(
    'processa um job e entrega o valor de retorno',
    async () => {
      const { fila, eventos } = novaFila('processa');
      await eventos.waitUntilReady();
      novoWorker('processa', async (job) => ({ dobro: (job.data as { valor: number }).valor * 2 }));

      const job = await fila.add('sintetico', { valor: 21 });
      await expect(job.waitUntilFinished(eventos, TIMEOUT_MS)).resolves.toEqual({ dobro: 42 });
    },
    TIMEOUT_MS
  );

  it(
    'ignora um segundo add com o mesmo jobId (dedupe do outbox)',
    async () => {
      const { fila } = novaFila('dedupe');

      const primeiro = await fila.add('sintetico', { versao: 1 }, { jobId: 'mensagem-sintetica-1' });
      const segundo = await fila.add('sintetico', { versao: 2 }, { jobId: 'mensagem-sintetica-1' });

      expect(segundo.id).toBe(primeiro.id);
      expect(await fila.getJobCounts('waiting')).toEqual({ waiting: 1 });
      expect((await fila.getJob('mensagem-sintetica-1'))?.data).toEqual({ versao: 1 });
    },
    TIMEOUT_MS
  );

  it(
    'retenta com backoff exponencial e conclui na segunda tentativa',
    async () => {
      const { fila, eventos } = novaFila('retry');
      await eventos.waitUntilReady();
      novoWorker('retry', async (job) => {
        if (job.attemptsMade === 0) throw new Error('falha sintetica');
        return 'ok';
      });

      const job = await fila.add('sintetico', {}, { attempts: 3, backoff: { type: 'exponential', delay: 50 } });
      await expect(job.waitUntilFinished(eventos, TIMEOUT_MS)).resolves.toBe('ok');

      const concluido = await fila.getJob(job.id!);
      expect(concluido?.attemptsMade).toBe(2);
    },
    TIMEOUT_MS
  );

  it(
    'move para falhos depois de esgotar as tentativas e respeita removeOnFail',
    async () => {
      const { fila, eventos } = novaFila('falha');
      await eventos.waitUntilReady();
      novoWorker('falha', async () => {
        throw new Error('falha sintetica permanente');
      });

      const job = await fila.add(
        'sintetico',
        {},
        { attempts: 2, backoff: { type: 'exponential', delay: 50 }, removeOnFail: 5 }
      );
      await expect(job.waitUntilFinished(eventos, TIMEOUT_MS)).rejects.toThrow('falha sintetica permanente');

      const falho = await fila.getJob(job.id!);
      expect(await falho?.getState()).toBe('failed');
      expect(falho?.attemptsMade).toBe(2);
      expect(await fila.getJobCounts('waiting', 'active', 'delayed', 'failed')).toEqual({
        waiting: 0,
        active: 0,
        delayed: 0,
        failed: 1
      });
    },
    TIMEOUT_MS
  );

  it(
    'remove o job concluido quando removeOnComplete manda',
    async () => {
      const { fila, eventos } = novaFila('remocao');
      await eventos.waitUntilReady();

      // R4-700-02: a observacao por id e registrada antes de existir Worker; o job removido ao concluir nao pode
      // sumir antes de a espera comecar a ouvi-lo.
      const job = await fila.add('sintetico', {}, { removeOnComplete: true });
      const concluido = job.waitUntilFinished(eventos, TIMEOUT_MS);
      await new Promise((resolver) => setImmediate(resolver));
      novoWorker('remocao', async () => 'feito');
      await concluido;

      expect(await fila.getJob(job.id!)).toBeUndefined();
    },
    TIMEOUT_MS
  );

  it(
    'segura o job atrasado e processa depois do prazo',
    async () => {
      const { fila, eventos } = novaFila('atraso');
      await eventos.waitUntilReady();

      // R4-700-02: sem Worker ativo, o estado delayed nao depende de ler antes do prazo vencer.
      const inicio = Date.now();
      const job = await fila.add('sintetico', {}, { delay: 300 });
      expect(await job.getState()).toBe('delayed');

      const concluido = job.waitUntilFinished(eventos, TIMEOUT_MS);
      await new Promise((resolver) => setImmediate(resolver));
      novoWorker('atraso', async () => Date.now());
      const processadoEm = await concluido;
      expect(processadoEm - inicio).toBeGreaterThanOrEqual(300);
    },
    TIMEOUT_MS
  );

  describe('limpeza de hora em hora', () => {
    const HORA = 60 * 60 * 1000;
    const CONTAGEM = `${prefixo}:limpeza:falhas-por-hora`;
    const contexto = { contexto: { observacao: 'texto-sintetico' } };
    const limpar = (fila: Queue) =>
      new ProcessadorLimpezaFilas(fila, novaFila('limpeza-b').fila, novaFila('limpeza-c').fila).limpar();
    const falharamNoPainel = async (fila: Queue) => {
      const vazia = novaFila('limpeza-d').fila;
      const rollout = new ServicoRolloutOperacional(
        { obterSnapshot: () => ({ http: { taxaErro5xx: 0, duracaoP95Ms: 0 } }) } as never,
        { verificarDetalhado: async () => ({ status: 'ok', checks: {} }) } as never,
        { listar: async () => ({ configuracaoValida: true, flags: [] }) } as never, fila, vazia, vazia
      );
      const { filas, status } = await rollout.obter('tenant-sintetico');
      return [filas[0].falharam, status];
    };

    it(
      'tarefa encerrada sai em 24 horas, com ou sem falha, mesmo com a fila parada',
      async () => {
        const { fila, eventos } = novaFila('limpeza');
        await eventos.waitUntilReady();
        const worker = novoWorker('limpeza', async (job) => { if (job.data.falha) throw new Error('falha sintetica'); });
        const encerrar = async (id: string, falha: boolean, horas: number) => {
          const job = await fila.add('sintetico', { falha, ...contexto }, { jobId: id, attempts: 1 });
          await job.waitUntilFinished(eventos, TIMEOUT_MS).catch(() => undefined);
          // A data de encerramento e o score do conjunto: envelhece so o registro, sem mexer no relogio.
          await redis.zadd(`${prefixo}:limpeza:${falha ? 'failed' : 'completed'}`, Date.now() - horas * HORA, id);
        };
        await encerrar('concluida-recente', false, 21.9);
        await encerrar('concluida-vencida', false, 23.5);
        await encerrar('falha-recente', true, 21.9);
        await encerrar('falha-vencida', true, 23.5);
        await encerrar('falha-antiga', true, 48);
        await worker.close();
        await fila.add('sintetico', {}, { jobId: 'esperando' });
        await fila.add('sintetico', {}, { jobId: 'atrasada', delay: 60 * 24 * HORA });
        await redis.hset(`${prefixo}:limpeza:esperando`, 'timestamp', Date.now() - 30 * 24 * HORA);

        await expect(limpar(fila)).resolves.toEqual({ removidas: 3, filasComErro: 0 });

        const sobraram = await Promise.all(['concluida-recente', 'concluida-vencida', 'falha-recente', 'falha-vencida', 'falha-antiga', 'esperando', 'atrasada']
          .map(async (id) => ((await fila.getJob(id)) ? id : null)));
        expect(sobraram.filter(Boolean)).toEqual(['concluida-recente', 'falha-recente', 'esperando', 'atrasada']);
        // R4-763-01: o painel continua contando as três falhas, sem o conteúdo das duas que saíram.
        expect(await falharamNoPainel(fila)).toEqual([3, 'atencao']);
        const guardado = await redis.hgetall(CONTAGEM);
        expect(Object.entries(guardado).filter(([campo]) => campo !== 'ate').map(([, total]) => total)).toEqual(['1', '1']);
        expect(JSON.stringify(guardado)).toMatch(/^[\d{}",:ate]+$/);
        expect(await redis.ttl(CONTAGEM)).toBeGreaterThan(7 * 24 * 3600);
        expect(await redis.ttl(CONTAGEM)).toBeLessThanOrEqual(8 * 24 * 3600);
      },
      TIMEOUT_MS
    );

    /** Uma falha encerrada em `quando`, sem worker: só o que a limpeza lê (o conjunto) e o que ela apaga (a tarefa). */
    const falhaEm = async (id: string, quando: number) => {
      await redis.hset(`${prefixo}:limpeza:${id}`, 'name', 'sintetico', 'data', '{}', 'timestamp', quando, 'finishedOn', quando);
      await redis.zadd(`${prefixo}:limpeza:failed`, quando, id);
    };
    const noRelogio = async <T>(agora: number, operacao: () => Promise<T>) => {
      const relogio = jest.spyOn(Date, 'now').mockReturnValue(agora);
      try { return await operacao(); } finally { relogio.mockRestore(); }
    };

    it('R4-763-03: a primeira limpeza não traz falha antiga para a contagem', async () => {
      const { fila } = novaFila('limpeza');
      await falhaEm('de-35-dias', Date.now() - 35 * 24 * HORA);
      expect(await falharamNoPainel(fila)).toEqual([0, 'ok']);
      await falhaEm('de-3-dias', Date.now() - 3 * 24 * HORA);
      await expect(limpar(fila)).resolves.toEqual({ removidas: 2, filasComErro: 0 });
      expect(await falharamNoPainel(fila)).toEqual([1, 'atencao']);
    });

    it.each(['00:05', '23:41'])('R4-763-03: a falha conta por 7 dias a partir de quando ocorreu, inclusive perto da meia-noite UTC (%s)', async (hora) => {
      const { fila } = novaFila('limpeza');
      const falhou = Date.parse(`2030-01-10T${hora}:00Z`);
      await falhaEm('uma', falhou);
      const contagens: Array<{ dias: number; total: number }> = [];
      // Limpeza de hora em hora, no minuto 41, e painel lido logo depois.
      for (let agora = Date.parse('2030-01-11T00:41:00Z'); agora <= falhou + 8 * 24 * HORA + HORA; agora += HORA) {
        await noRelogio(agora, () => limpar(fila));
        contagens.push({ dias: (agora - falhou) / (24 * HORA), total: Number((await noRelogio(agora, () => falharamNoPainel(fila)))[0]) });
      }
      expect(contagens.filter(({ dias }) => dias <= 7).every(({ total }) => total === 1)).toBe(true);
      expect(contagens.filter(({ dias }) => dias > 7 + 1 / 24).map(({ total }) => total)).toContain(0);
      expect(contagens.filter(({ dias }) => dias > 7 + 1 / 24).every(({ total }) => total === 0)).toBe(true);
      expect(Object.keys(await redis.hgetall(CONTAGEM))).toEqual(['ate']);
    }, TIMEOUT_MS);

    it('R4-763-04: comando reenviado pela conexão, rodada repetida e duas instâncias não somam a mesma falha duas vezes', async () => {
      const { fila } = novaFila('limpeza');
      for (const id of ['a', 'b']) await falhaEm(id, Date.now() - 48 * HORA);
      const cliente = await fila.getBackend().client;
      const enviados: string[] = [];
      const reenvio = jest.spyOn(fila, 'getBackend').mockReturnValue({ client: Promise.resolve({
        defineCommand: cliente.defineCommand.bind(cliente),
        runCommand: async (nome: string, args: unknown[]) => {
          enviados.push(nome);
          await cliente.runCommand(nome, args);
          return cliente.runCommand(nome, args);
        }
      }) } as never);
      await Promise.all([limpar(fila), limpar(fila)]);
      expect(enviados).toEqual(['registrarFalhasEncerradas', 'registrarFalhasEncerradas']);
      reenvio.mockRestore();
      await limpar(fila);
      expect((await falharamNoPainel(fila))[0]).toBe(2);
    });

    it('R4-763-04: rodada interrompida depois de contar não perde nem repete a falha', async () => {
      const { fila } = novaFila('limpeza');
      await falhaEm('uma', Date.now() - 48 * HORA);
      const parada = jest.spyOn(fila, 'clean').mockRejectedValueOnce(new Error('conexao sintetica encerrada'));
      await expect(limpar(fila)).resolves.toEqual({ removidas: 0, filasComErro: 1 });
      parada.mockRestore();
      expect((await falharamNoPainel(fila))[0]).toBe(1);
      // A rodada seguinte vem uma hora depois, já com outro corte.
      await noRelogio(Date.now() + HORA, () => limpar(fila));
      expect((await falharamNoPainel(fila))[0]).toBe(1);
      expect(await fila.getJob('uma')).toBeUndefined();
    });

    it('R4-763-04: instância com o relógio atrasado não faz contar de novo', async () => {
      const { fila } = novaFila('limpeza');
      await falhaEm('uma', Date.now() - 30 * HORA);
      const parada = jest.spyOn(fila, 'clean').mockRejectedValue(new Error('conexao sintetica encerrada'));
      await limpar(fila);
      await noRelogio(Date.now() - 12 * HORA, () => limpar(fila));
      parada.mockRestore();
      await limpar(fila);
      expect((await falharamNoPainel(fila))[0]).toBe(1);
    });

    it('R4-763-03: com a limpeza parada, a contagem vence do mesmo jeito', async () => {
      const { fila } = novaFila('limpeza');
      await falhaEm('uma', Date.now() - 48 * HORA);
      await limpar(fila);
      expect((await falharamNoPainel(fila))[0]).toBe(1);
      expect((await noRelogio(Date.now() + 6 * 24 * HORA, () => falharamNoPainel(fila)))[0]).toBe(0);
    });

    it('R4-763-02: evento antigo sai por idade e a rotina sozinha não faz a lista crescer', async () => {
      const { fila } = novaFila('limpeza');
      const eventos = `${prefixo}:limpeza:events`;
      const id = (horas: number) => `${Date.now() - horas * HORA}-0`;
      await redis.xadd(eventos, id(35 * 24), 'event', 'failed', 'jobId', 'antiga', 'failedReason', 'motivo-antigo');
      await redis.xadd(eventos, id(23.5), 'event', 'cleaned', 'count', '0');
      await redis.xadd(eventos, id(21.9), 'event', 'failed', 'jobId', 'recente', 'failedReason', 'motivo-recente');

      await limpar(fila);
      const primeira = JSON.stringify(await redis.xrange(eventos, '-', '+'));
      expect(primeira).toContain('motivo-recente');
      expect(primeira).not.toContain('motivo-antigo');
      expect(await redis.xlen(eventos)).toBe(3);
    });
  });

  it('conecta em RESP2, como fixado na fabrica', async () => {
    expect(await redis.client('INFO')).toMatch(/\bresp=2\b/);
  });

  it('consome o state OAuth uma unica vez (SET NX, GET, DEL)', async () => {
    const chave = `${prefixo}:oauth:state-sintetico`;

    expect(await redis.get(chave)).toBeNull();
    expect(await redis.set(chave, '1', 'PX', 60_000, 'NX')).toBe('OK');
    expect(await redis.set(chave, '1', 'PX', 60_000, 'NX')).toBeNull();
    expect(await redis.get(chave)).toBe('1');
    expect(await redis.del(chave)).toBe(1);
    expect(await redis.get(chave)).toBeNull();
  });
});
