import { Job, Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import { ProcessadorLimpezaFilas } from '../../../infraestrutura/processamento/processador-limpeza-filas';
import { criarConexaoRedis } from './configuracao-redis';
import { ServicoComunicacoes } from './servico-comunicacoes';

/**
 * R4-691-32/33/34 com BullMQ e Redis reais: publicação automática idempotente, retomada explícita do job
 * retido e retenção que remove o job no meio da publicação. Dados sintéticos; sem provedor de envio.
 */
const descreverRedisReal = process.env.REDIS_PROVA_REAL === 'true' ? describe : describe.skip;

descreverRedisReal('Publicação de notificação com BullMQ e Redis real', () => {
  // A conexao sai de `criarConexaoRedis()`, a fabrica de producao (RESP2 fixado), montada no beforeAll.
  let conexao: ReturnType<typeof criarConexaoRedis>;
  const nomeFila = `notificacoes-prova-${process.pid}`;
  const prefix = 'octaclin-teste';
  const ambienteOriginal = { ...process.env };
  let fila: Queue;

  type FilaPublicacao = Pick<Queue, 'getJob' | 'add'>;
  /**
   * R4-691-49/53: a retomada grava a marca explícita no banco antes de tocar na fila. O executor de teste modela
   * só essa linha: mensagem em `falhou` (reprocessável) até ser marcada. A fila e o Redis continuam reais.
   */
  const marcadas = new Set<string>();
  const executorDeTeste = {
    executar: async (_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) => operacao({
      getRepository: () => ({
        update: async (criterio: { id: string }) => { marcadas.add(criterio.id); return { affected: 1 }; },
        findOne: async () => ({ status: 'falhou' })
      })
    })
  };
  const servicoCom = (filaUsada: FilaPublicacao) => {
    const servico = Object.create(ServicoComunicacoes.prototype) as ServicoComunicacoes;
    Object.assign(servico, { filaNotificacoes: filaUsada, executorTenant: executorDeTeste });
    return servico;
  };

  /** Deixa o job `mensagem-<id>` retido em `failed`, com uma tentativa consumida. */
  const jobRetidoEmFalha = async (mensagemId: string) => {
    const jobId = `mensagem-${mensagemId}`;
    await fila.add('enviar', { tenantId: 'tenant-sintetico', mensagemId }, { jobId, attempts: 1, removeOnFail: 5000 });
    const worker = new Worker(nomeFila, async () => { throw new Error('provedor sintetico indisponivel'); }, {
      connection: conexao,
      prefix,
      autorun: false
    });
    const falhou = new Promise<void>((resolve) => worker.on('failed', () => resolve()));
    void worker.run();
    await falhou;
    await worker.close();
    const job = (await fila.getJob(jobId)) as Job;
    expect(await job.getState()).toBe('failed');
    return jobId;
  };

  const estadoDe = async (jobId: string) => {
    const job = await fila.getJob(jobId);
    return job ? job.getState() : 'unknown';
  };

  beforeAll(() => {
    process.env.REDIS_URL = process.env.REDIS_PROVA_URL ?? 'redis://127.0.0.1:6379';
    // R4-700-03: o esquema de REDIS_PROVA_URL decide o TLS da prova; REDIS_TLS herdado nao vale aqui (o afterAll
    // restaura o ambiente original).
    delete process.env.REDIS_TLS;
    conexao = criarConexaoRedis();
    fila = new Queue(nomeFila, { connection: conexao, prefix });
  });

  afterEach(async () => {
    await fila.obliterate({ force: true });
  });

  afterAll(async () => {
    await fila.close();
    process.env = { ...ambienteOriginal };
  });

  it('R4-691-33: publicação automática deixa o job esgotado em failed, sem novas tentativas', async () => {
    const jobId = await jobRetidoEmFalha('mensagem-outbox');
    await servicoCom(fila).publicarEventoNotificacao('tenant-sintetico', 'mensagem-outbox');
    expect(await estadoDe(jobId)).toBe('failed');
    expect(((await fila.getJob(jobId)) as Job).attemptsMade).toBe(1);
  });

  it('R4-691-32: retomada explícita devolve o job retido à fila com as tentativas zeradas', async () => {
    const jobId = await jobRetidoEmFalha('mensagem-central');
    await expect(servicoCom(fila).retomarEventoNotificacao('tenant-sintetico', 'mensagem-central')).resolves.toBe('retomada');
    expect(marcadas.has('mensagem-central')).toBe(true);
    expect(await estadoDe(jobId)).toBe('waiting');
    expect(((await fila.getJob(jobId)) as Job).attemptsMade).toBe(0);
  });

  it('retomadas concorrentes enfileiram o id uma única vez', async () => {
    const jobId = await jobRetidoEmFalha('mensagem-concorrente');
    const servico = servicoCom(fila);
    const resultados = await Promise.allSettled([
      servico.retomarEventoNotificacao('tenant-sintetico', 'mensagem-concorrente'),
      servico.retomarEventoNotificacao('tenant-sintetico', 'mensagem-concorrente')
    ]);
    expect(resultados.map((resultado) => resultado.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(await estadoDe(jobId)).toBe('waiting');
    expect(await fila.getWaitingCount()).toBe(1);
  });

  it('R4-691-34: retenção remove o job entre getJob e getState: o mesmo id volta à fila', async () => {
    const jobId = await jobRetidoEmFalha('mensagem-removida-1');
    let primeira = true;
    const filaComRetencao: FilaPublicacao = {
      add: fila.add.bind(fila),
      getJob: async (id: string) => {
        const job = await fila.getJob(id);
        if (primeira && job) {
          primeira = false;
          await job.remove();
        }
        return job;
      }
    };
    await servicoCom(filaComRetencao).publicarEventoNotificacao('tenant-sintetico', 'mensagem-removida-1');
    expect(await estadoDe(jobId)).toBe('waiting');
  });

  it('R4-691-34: retenção remove o job entre getState e retry: o mesmo id volta à fila', async () => {
    const jobId = await jobRetidoEmFalha('mensagem-removida-2');
    let primeira = true;
    const filaComRetencao: FilaPublicacao = {
      add: fila.add.bind(fila),
      getJob: async (id: string) => {
        const job = await fila.getJob(id);
        if (primeira && job) {
          primeira = false;
          const retryOriginal = job.retry.bind(job);
          job.retry = async (...args: Parameters<Job['retry']>) => {
            await fila.remove(id);
            return retryOriginal(...args);
          };
        }
        return job;
      }
    };
    await servicoCom(filaComRetencao).retomarEventoNotificacao('tenant-sintetico', 'mensagem-removida-2');
    expect(await estadoDe(jobId)).toBe('waiting');
    expect(((await fila.getJob(jobId)) as Job).attemptsMade).toBe(0);
  });

  it('falha removida pela limpeza das filas volta como tarefa nova: o worker exige autorização no banco para reenviar', async () => {
    const jobId = await jobRetidoEmFalha('mensagem-vencida');
    const redis = new Redis({ ...conexao });
    // Um dia depois: a data da falha e o evento dela, que a limpeza confere.
    await redis.zadd(`${prefix}:${nomeFila}:failed`, Date.now() - 24 * 60 * 60 * 1000, jobId);
    await redis.del(`${prefix}:${nomeFila}:events`);
    await redis.quit();
    await expect(new ProcessadorLimpezaFilas(fila, fila, fila).limpar()).resolves.toEqual({ removidas: 1, filasComErro: 0 });
    expect(await estadoDe(jobId)).toBe('unknown');

    await servicoCom(fila).publicarEventoNotificacao('tenant-sintetico', 'mensagem-vencida');
    expect(await estadoDe(jobId)).toBe('waiting');
    // `falhaExigeAutorizacao` do processador vale quando não houve tentativa neste job.
    expect(((await fila.getJob(jobId)) as Job).attemptsMade).toBe(0);
  });

  it('R4-703-10: getState que responde depois do prazo da recuperação não emite retry no job retido', async () => {
    const jobId = await jobRetidoEmFalha('mensagem-recuperada');
    // Linha da mensagem `pendente` sob lock, como na recuperação; a fila e o Redis continuam reais.
    const executorPendente = {
      executar: async (_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) => operacao({
        getRepository: () => ({ findOne: async () => ({ id: 'mensagem-recuperada', status: 'pendente' }) })
      })
    };
    let liberar: () => void = () => undefined;
    const portao = new Promise<void>((resolver) => { liberar = resolver; });
    const filaLenta: FilaPublicacao = {
      add: fila.add.bind(fila),
      getJob: async (id: string) => {
        const job = await fila.getJob(id);
        if (job) {
          const estadoOriginal = job.getState.bind(job);
          job.getState = async () => {
            await portao;
            return estadoOriginal();
          };
        }
        return job;
      }
    };
    const servico = servicoCom(filaLenta);
    Object.assign(servico, { executorTenant: executorPendente, prazoRecuperacaoFilaMs: 50 });
    await expect(servico.recuperarEventoNotificacao('tenant-sintetico', 'mensagem-recuperada'))
      .rejects.toThrow('Fila indisponível; reprocesse para tentar de novo.');
    // Depois do rollback, o Redis responde `failed` à leitura antiga.
    liberar();
    await new Promise((resolver) => setTimeout(resolver, 200));
    expect(await estadoDe(jobId)).toBe('failed');
    expect(((await fila.getJob(jobId)) as Job).attemptsMade).toBe(1);
    expect(await fila.getWaitingCount()).toBe(0);
  });

  it('conecta em RESP2, como o provider de producao', async () => {
    const redis = new Redis({ ...conexao, lazyConnect: true, maxRetriesPerRequest: 1 });
    try {
      await redis.connect();
      expect(await redis.client('INFO')).toMatch(/\bresp=2\b/);
    } finally {
      redis.disconnect();
    }
  });

  it('job ausente desde o início: add pelo mesmo id', async () => {
    await servicoCom(fila).publicarEventoNotificacao('tenant-sintetico', 'mensagem-nova');
    expect(await estadoDe('mensagem-mensagem-nova')).toBe('waiting');
  });
});
