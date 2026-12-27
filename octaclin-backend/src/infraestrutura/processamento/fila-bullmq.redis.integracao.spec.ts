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
    const EVENTOS = `${prefixo}:limpeza:events`;
    const contexto = { contexto: { observacao: 'texto-sintetico' } };
    let vazia: Queue;
    beforeEach(() => { vazia = abrir(new Queue('limpeza-vazia', { connection: conexao, prefix: prefixo })); });
    const limpar = (fila: Queue) => new ProcessadorLimpezaFilas(fila, vazia, vazia).limpar();
    const falharamNoPainel = async (fila: Queue) => {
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
          // A data de encerramento e o score do conjunto: envelhece so o registro, sem mexer no relogio. Os eventos saem no fim.
          await redis.zadd(`${prefixo}:limpeza:${falha ? 'failed' : 'completed'}`, Date.now() - horas * HORA, id);
        };
        await encerrar('concluida-recente', false, 20.9);
        await encerrar('concluida-vencida', false, 23.5);
        await encerrar('falha-recente', true, 20.9);
        await encerrar('falha-vencida', true, 23.5);
        await encerrar('falha-antiga', true, 48);
        await worker.close();
        await redis.del(EVENTOS);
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
        expect(Object.values(guardado)).toEqual(['1', '1']);
        // Só hora cheia: o instante de cada falha não fica.
        expect(Object.keys(guardado).every((campo) => Number(campo) % HORA === 0)).toBe(true);
        expect(JSON.stringify(guardado)).toMatch(/^[\d{}",:]+$/);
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
    /** Relógio da aplicação fora de hora; o do Redis não muda. */
    const comRelogioDoWorker = async <T>(diferenca: number, operacao: () => Promise<T>) => {
      const real = Date.now;
      const relogio = jest.spyOn(Date, 'now').mockImplementation(() => real() + diferenca);
      try { return await operacao(); } finally { relogio.mockRestore(); }
    };
    /** Faz passar horas cheias para o Redis: tudo o que está guardado fica mais velho. */
    const passarHoras = async (horas: number) => {
      for (const conjunto of ['completed', 'failed'].map((estado) => `${prefixo}:limpeza:${estado}`)) {
        for (const id of await redis.zrange(conjunto, 0, -1)) {
          if (Number(await redis.zscore(conjunto, id)) > 1) await redis.zincrby(conjunto, -horas * HORA, id);
        }
      }
      const eventos = await redis.xrange(EVENTOS, '-', '+');
      await redis.del(EVENTOS);
      for (const [id, campos] of eventos) {
        const [quando, ordem] = id.split('-');
        await redis.xadd(EVENTOS, `${Number(quando) - horas * HORA}-${ordem}`, ...campos);
      }
      const guardado = Object.entries(await redis.hgetall(CONTAGEM));
      await redis.del(CONTAGEM);
      for (const [campo, valor] of guardado) {
        await redis.hset(CONTAGEM, Number(campo) - horas * HORA, valor);
      }
    };

    it('R4-763-03: a primeira limpeza não traz falha antiga para a contagem', async () => {
      const { fila } = novaFila('limpeza');
      await falhaEm('de-35-dias', Date.now() - 35 * 24 * HORA);
      expect(await falharamNoPainel(fila)).toEqual([0, 'ok']);
      await falhaEm('de-3-dias', Date.now() - 3 * 24 * HORA);
      expect(await falharamNoPainel(fila)).toEqual([1, 'atencao']);
      await expect(limpar(fila)).resolves.toEqual({ removidas: 2, filasComErro: 0 });
      expect(await falharamNoPainel(fila)).toEqual([1, 'atencao']);
    });

    it('R4-763-03: a falha conta por 7 dias a partir de quando ocorreu e some na hora seguinte', async () => {
      const { fila } = novaFila('limpeza');
      await falhaEm('uma', Date.now());
      const naFila: boolean[] = [], contagens: number[] = [];
      for (let hora = 0; hora <= 7 * 24 + 2; hora += 1) {
        await limpar(fila);
        naFila.push(Boolean(await redis.zcard(`${prefixo}:limpeza:failed`)));
        contagens.push(Number((await falharamNoPainel(fila))[0]));
        await passarHoras(1);
      }
      expect(naFila.indexOf(false)).toBe(22);
      expect(contagens).toEqual([...Array(7 * 24 + 1).fill(1), 0, 0]);
      expect(await redis.exists(CONTAGEM)).toBe(0);
    }, TIMEOUT_MS);

    it('R4-763-04: comando reenviado pela conexão, rodada repetida e duas instâncias não somam a mesma falha duas vezes', async () => {
      const { fila } = novaFila('limpeza');
      for (const id of ['a', 'b']) await falhaEm(id, Date.now() - 48 * HORA);
      const backend = fila.getBackend(), cliente = await backend.client;
      const enviados: string[] = [];
      const reenvio = jest.spyOn(fila, 'getBackend').mockReturnValue({ cleanJobsByState: backend.cleanJobsByState.bind(backend), client: Promise.resolve({
        defineCommand: cliente.defineCommand.bind(cliente),
        runCommand: async (nome: string, args: unknown[]) => {
          enviados.push(nome);
          await cliente.runCommand(nome, args);
          return cliente.runCommand(nome, args);
        }
      }) } as never);
      await Promise.all([limpar(fila), limpar(fila)]);
      expect(enviados).toEqual(['marcarVencidas', 'marcarVencidas']);
      reenvio.mockRestore();
      await limpar(fila);
      expect((await falharamNoPainel(fila))[0]).toBe(2);
    });

    it('R4-763-04: rodada interrompida depois de contar não perde nem repete a falha', async () => {
      const { fila } = novaFila('limpeza');
      await falhaEm('uma', Date.now() - 48 * HORA);
      const parada = jest.spyOn(fila.getBackend(), 'cleanJobsByState').mockRejectedValueOnce(new Error('conexao sintetica encerrada'));
      await expect(limpar(fila)).resolves.toEqual({ removidas: 0, filasComErro: 1 });
      parada.mockRestore();
      expect((await falharamNoPainel(fila))[0]).toBe(1);
      // A rodada seguinte vem uma hora depois, já com outro corte.
      await passarHoras(1);
      await limpar(fila);
      expect((await falharamNoPainel(fila))[0]).toBe(1);
      expect(await fila.getJob('uma')).toBeUndefined();
    });

    it('R4-763-04: relógio do Redis que volta algumas horas não faz contar de novo', async () => {
      const { fila } = novaFila('limpeza');
      await falhaEm('uma', Math.floor(Date.now() / HORA) * HORA - 21.5 * HORA);
      const parada = jest.spyOn(fila.getBackend(), 'cleanJobsByState').mockRejectedValue(new Error('conexao sintetica encerrada'));
      await limpar(fila);
      await passarHoras(-2);
      await limpar(fila);
      await passarHoras(2);
      parada.mockRestore();
      await limpar(fila);
      expect((await falharamNoPainel(fila))[0]).toBe(1);
      expect(await fila.getJob('uma')).toBeUndefined();
    });

    it.each([-30, -1, 1, 30])('R4-763-05 e 06: worker com o relógio fora %s h não muda o corte nem a contagem', async (horas) => {
      const { fila } = novaFila('limpeza');
      const agora = Date.now();
      // Quase saindo do painel, já contada pela instância com o relógio certo.
      await falhaEm('quase-7-dias', agora - (7 * 24 - 0.1) * HORA);
      await limpar(fila);
      await falhaEm('recente', agora - 20.9 * HORA);
      await comRelogioDoWorker(horas * HORA, () => limpar(fila));
      expect(await redis.zrange(`${prefixo}:limpeza:failed`, 0, -1)).toEqual(['recente']);
      expect((await falharamNoPainel(fila))[0]).toBe(2);
      expect((await comRelogioDoWorker(horas * HORA, () => falharamNoPainel(fila)))[0]).toBe(2);
      await limpar(fila);
      expect((await falharamNoPainel(fila))[0]).toBe(2);
    });

    /** Uma tarefa encerrada por um worker de verdade com o relógio fora de hora. */
    const encerrarComRelogio = async (horas: number, falha: boolean) => {
      const { fila, eventos } = novaFila('limpeza');
      await eventos.waitUntilReady();
      await comRelogioDoWorker(horas * HORA, async () => {
        const worker = novoWorker('limpeza', async () => { if (falha) throw new Error('falha sintetica'); });
        const job = await fila.add('sintetico', contexto, { jobId: 'uma', attempts: 1 });
        await job.waitUntilFinished(eventos, TIMEOUT_MS).catch(() => undefined);
        await worker.close();
      });
      return fila;
    };

    it.each([[10, true], [10, false], [30, true], [30, false]])(
      'R4-763-08: depois de 26 horas sem limpeza, tarefa de worker %s h adiantado (falha: %s) sai na primeira rodada',
      async (horas, falha) => {
        const fila = await encerrarComRelogio(horas, falha);
        await passarHoras(26);
        await expect(limpar(fila)).resolves.toEqual({ removidas: 1, filasComErro: 0 });
        expect(await redis.keys(`${prefixo}:limpeza:uma*`)).toEqual([]);
        expect((await falharamNoPainel(fila))[0]).toBe(falha ? 1 : 0);
      },
      TIMEOUT_MS
    );

    it('R4-763-08: tarefa de worker 30 h atrasado não sai antes da hora nem some do painel', async () => {
      const fila = await encerrarComRelogio(-30, true);
      await limpar(fila);
      expect(await fila.getJob('uma')).toBeDefined();
      expect((await falharamNoPainel(fila))[0]).toBe(1);
      await passarHoras(22);
      await limpar(fila);
      expect(await fila.getJob('uma')).toBeUndefined();
      expect((await falharamNoPainel(fila))[0]).toBe(1);
    }, TIMEOUT_MS);

    it.each([-30, 0])('R4-763-09: tarefa encerrada no meio da limpeza por worker com o relógio fora %s h não sai junto', async (horas) => {
      const { fila, eventos } = novaFila('limpeza');
      await eventos.waitUntilReady();
      await falhaEm('vencida', Date.now() - 48 * HORA);
      await falhaEm('voltou', Date.now() - 48 * HORA);
      const backend = fila.getBackend(), apagar = backend.cleanJobsByState.bind(backend);
      const meio = jest.spyOn(backend, 'cleanJobsByState').mockImplementationOnce(async (...args) => {
        // A contagem já passou. Duas tarefas terminam e uma falha já contada é reenviada e falha de novo.
        await comRelogioDoWorker(horas * HORA, async () => {
          await redis.zrem(`${prefixo}:limpeza:failed`, 'voltou');
          await redis.del(`${prefixo}:limpeza:voltou`);
          const worker = novoWorker('limpeza', async (job) => { if (job.data.falha) throw new Error('falha sintetica'); });
          for (const [jobId, falha] of [['ok', false], ['falhou', true], ['voltou', true]] as const) {
            const job = await fila.add('sintetico', { falha, ...contexto }, { jobId, attempts: 1 });
            await job.waitUntilFinished(eventos, TIMEOUT_MS).catch(() => undefined);
          }
          await worker.close();
        });
        return apagar(...args);
      });
      await expect(limpar(fila)).resolves.toEqual({ removidas: 1, filasComErro: 0 });
      meio.mockRestore();
      const existem = async () => (await Promise.all(['vencida', 'ok', 'falhou', 'voltou'].map(async (id) => ((await fila.getJob(id)) ? id : null)))).filter(Boolean);
      expect(await existem()).toEqual(['ok', 'falhou', 'voltou']);
      await limpar(fila);
      expect(await existem()).toEqual(['ok', 'falhou', 'voltou']);
      // As duas contadas na primeira rodada e as duas novas.
      expect((await falharamNoPainel(fila))[0]).toBe(4);
      await passarHoras(22);
      await limpar(fila);
      expect(await existem()).toEqual([]);
      expect((await falharamNoPainel(fila))[0]).toBe(4);
    }, TIMEOUT_MS);

    it('R4-763-08: tarefa que terminou mais de uma vez vale pelo último encerramento', async () => {
      const { fila } = novaFila('limpeza');
      const agora = Date.now();
      await falhaEm('uma', agora + 30 * HORA);
      await redis.xadd(EVENTOS, `${agora - 26 * HORA}-0`, 'event', 'failed', 'jobId', 'uma', 'failedReason', 'x', 'prev', 'active');
      await redis.xadd(EVENTOS, `${agora - 5 * HORA}-0`, 'event', 'failed', 'jobId', 'uma', 'failedReason', 'x', 'prev', 'active');
      // Já removida: o evento não a traz de volta.
      await redis.xadd(EVENTOS, `${agora - 4 * HORA}-0`, 'event', 'completed', 'jobId', 'outra', 'returnvalue', 'x', 'prev', 'active');
      await limpar(fila);
      expect(Number(await redis.zscore(`${prefixo}:limpeza:failed`, 'uma'))).toBe(agora - 5 * HORA);
      expect(await redis.exists(`${prefixo}:limpeza:completed`)).toBe(0);
    });

    it('R4-763-08: relógio do Redis que voltou 2 horas não faz a falha recente sair como vencida', async () => {
      const { fila } = novaFila('limpeza');
      const agora = Date.now();
      await falhaEm('uma', agora + 2 * HORA);
      await redis.xadd(EVENTOS, `${agora + 2 * HORA}-0`, 'event', 'failed', 'jobId', 'uma', 'failedReason', 'x', 'prev', 'active');
      await limpar(fila);
      const quando = Number(await redis.zscore(`${prefixo}:limpeza:failed`, 'uma'));
      expect(quando).toBeGreaterThanOrEqual(agora);
      expect(quando).toBeLessThanOrEqual(Date.now());
    });

    it('R4-763-08: tarefa no futuro sem evento guardado não ganha idade nova', async () => {
      const { fila } = novaFila('limpeza');
      await falhaEm('antiga', Date.now() - 48 * HORA);
      await limpar(fila);
      await falhaEm('sem-evento', Date.now() + 30 * HORA);
      await limpar(fila);
      await passarHoras(1);
      await limpar(fila);
      expect(await redis.zcard(`${prefixo}:limpeza:failed`)).toBe(0);
      expect((await falharamNoPainel(fila))[0]).toBe(2);
    });

    it.each([[1, true], [1, false], [30, true], [30, false]])(
      'R4-763-07: tarefa encerrada por worker %s h adiantado (falha: %s) sai em 24 horas e do painel no prazo',
      async (horas, falha) => {
        const fila = await encerrarComRelogio(horas, falha);
        const conjunto = `${prefixo}:limpeza:${falha ? 'failed' : 'completed'}`;
        expect(Number(await redis.zscore(conjunto, 'uma'))).toBeGreaterThan(Date.now() + 0.9 * HORA);

        await limpar(fila);
        expect(Number(await redis.zscore(conjunto, 'uma'))).toBeLessThanOrEqual(Date.now());
        await passarHoras(21);
        await limpar(fila);
        expect(await fila.getJob('uma')).toBeDefined();
        await passarHoras(1);
        await limpar(fila);
        expect(await fila.getJob('uma')).toBeUndefined();
        expect(await redis.keys(`${prefixo}:limpeza:uma*`)).toEqual([]);
        await passarHoras(6 * 24 + 2);
        expect((await falharamNoPainel(fila))[0]).toBe(falha ? 1 : 0);
        await passarHoras(1);
        expect((await falharamNoPainel(fila))[0]).toBe(0);
      },
      TIMEOUT_MS
    );

    it('R4-763-05: apaga só o que foi contado, com o corte exato, mesmo se o worker pausar no meio', async () => {
      const { fila } = novaFila('limpeza');
      const corte = Math.floor(Date.now() / HORA) * HORA - 21 * HORA;
      await falhaEm('antes', corte - 1);
      await falhaEm('no-corte', corte);
      await falhaEm('depois', corte + 300);
      // Cada leitura do relógio do worker anda 1,5 segundo.
      const real = Date.now;
      let leituras = 0;
      const relogio = jest.spyOn(Date, 'now').mockImplementation(() => real() + (leituras += 1) * 1500);
      await expect(limpar(fila).finally(() => relogio.mockRestore())).resolves.toEqual({ removidas: 1, filasComErro: 0 });
      expect(await redis.zrange(`${prefixo}:limpeza:failed`, 0, -1)).toEqual(['no-corte', 'depois']);
      expect((await falharamNoPainel(fila))[0]).toBe(3);
      await passarHoras(1);
      await expect(limpar(fila)).resolves.toEqual({ removidas: 2, filasComErro: 0 });
      expect((await falharamNoPainel(fila))[0]).toBe(3);
    });

    it('R4-763-03: com a limpeza parada, a contagem vence do mesmo jeito', async () => {
      const { fila } = novaFila('limpeza');
      await falhaEm('uma', Date.now() - 48 * HORA);
      await limpar(fila);
      expect((await falharamNoPainel(fila))[0]).toBe(1);
      await passarHoras(6 * 24);
      expect((await falharamNoPainel(fila))[0]).toBe(0);
    });

    it('R4-763-02: evento antigo sai por idade e a rotina sozinha não faz a lista crescer', async () => {
      const { fila } = novaFila('limpeza');
      const eventos = EVENTOS;
      const id = (horas: number) => `${Date.now() - horas * HORA}-0`;
      await redis.xadd(eventos, id(35 * 24), 'event', 'failed', 'jobId', 'antiga', 'failedReason', 'motivo-antigo');
      await redis.xadd(eventos, id(23.5), 'event', 'cleaned', 'count', '0');
      await redis.xadd(eventos, id(20.9), 'event', 'failed', 'jobId', 'recente', 'failedReason', 'motivo-recente');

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
