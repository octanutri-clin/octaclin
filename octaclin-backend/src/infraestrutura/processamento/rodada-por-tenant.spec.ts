import { Logger } from '@nestjs/common';
import { executarPorItem, executarPorTenantAtivo } from './rodada-por-tenant';

function criarFonteDados(tenants: { id: string }[], travas: { obtida?: boolean; consultas?: unknown[][] } = {}) {
  const consultas = travas.consultas ?? [];
  const executor = jest.fn(async (sql: string, parametros: unknown[]) => {
    consultas.push([sql, parametros]);
    if (sql.includes('pg_try_advisory_lock')) return [{ obtida: travas.obtida ?? true }];
    return [];
  });
  return {
    getRepository: jest.fn(() => ({ find: jest.fn(async () => tenants) })),
    createQueryRunner: jest.fn(() => ({
      connect: jest.fn(async () => undefined),
      release: jest.fn(async () => undefined),
      query: executor
    }))
  } as never;
}

function criarLogger() {
  return { warn: jest.fn(), error: jest.fn(), log: jest.fn() } as unknown as Logger;
}

describe('executarPorTenantAtivo', () => {
  it('R4-781-08: sem identificação, o log leva só contadores e o código do erro', async () => {
    const logger = criarLogger();
    const comErro = Object.assign(new Error('chave confirmados/tenant-1/ficha-1'), { code: '57014' });
    await executarPorTenantAtivo(criarFonteDados([{ id: 'tenant-1' }, { id: 'tenant-2' }, { id: 'tenant-3' }]), logger, 'rodada teste', async (tenantId) => {
      if (tenantId === 'tenant-1') throw comErro;
      if (tenantId === 'tenant-2') await new Promise(() => undefined);
    }, { timeoutMs: 5, logSemIdentificacao: true });
    await executarPorTenantAtivo(criarFonteDados([{ id: 'tenant-1' }], { obtida: false }), logger, 'rodada teste', async () => undefined, { logSemIdentificacao: true });
    expect((logger.warn as jest.Mock).mock.calls).toEqual([['rodada teste: rodada incompleta (avaliadas: 3, com falha: 1, sem tempo: 1, em outra instancia: 0; Error, SQLSTATE 57014).']]);
    expect(logger.error).not.toHaveBeenCalled();
    expect(logger.log).not.toHaveBeenCalled();
  });

  it('deve executar a operacao para cada tenant ativo', async () => {
    const visitados: string[] = [];
    const resultado = await executarPorTenantAtivo(
      criarFonteDados([{ id: 'tenant-1' }, { id: 'tenant-2' }]),
      criarLogger(),
      'rodada teste',
      async (tenantId) => {
        visitados.push(tenantId);
      }
    );

    expect(visitados).toEqual(['tenant-1', 'tenant-2']);
    expect(resultado).toEqual({ tenantsAvaliados: 2, tenantsComFalha: 0, tenantsExpirados: 0, tenantsIgnoradosPorTrava: 0 });
  });

  it('nao deve deixar a falha de um tenant impedir os seguintes', async () => {
    const visitados: string[] = [];
    const logger = criarLogger();

    const resultado = await executarPorTenantAtivo(
      criarFonteDados([{ id: 'tenant-1' }, { id: 'tenant-2' }, { id: 'tenant-3' }]),
      logger,
      'rodada teste',
      async (tenantId) => {
        if (tenantId === 'tenant-2') throw new Error('Banco indisponivel.');
        visitados.push(tenantId);
      }
    );

    expect(visitados).toEqual(['tenant-1', 'tenant-3']);
    expect(resultado).toMatchObject({ tenantsAvaliados: 3, tenantsComFalha: 1 });
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('tenant-2'));
  });

  it('nao deve deixar um tenant travado prender a fila inteira', async () => {
    jest.useFakeTimers();
    const visitados: string[] = [];
    const logger = criarLogger();

    const rodada = executarPorTenantAtivo(
      criarFonteDados([{ id: 'tenant-travado' }, { id: 'tenant-2' }]),
      logger,
      'rodada teste',
      async (tenantId) => {
        if (tenantId === 'tenant-travado') return new Promise<void>(() => undefined);
        visitados.push(tenantId);
      },
      { timeoutMs: 1000 }
    );

    await jest.advanceTimersByTimeAsync(1000);
    const resultado = await rodada;

    expect(visitados).toEqual(['tenant-2']);
    expect(resultado).toMatchObject({ tenantsExpirados: 1 });
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('tenant-travado'));
    jest.useRealTimers();
  });

  it('pula o tenant quando outra instancia ja segura a trava da rodada', async () => {
    const visitados: string[] = [];
    const logger = criarLogger();

    const resultado = await executarPorTenantAtivo(
      criarFonteDados([{ id: 'tenant-1' }, { id: 'tenant-2' }], { obtida: false }),
      logger,
      'rodada teste',
      async (tenantId) => {
        visitados.push(tenantId);
      }
    );

    expect(visitados).toEqual([]);
    expect(resultado).toMatchObject({ tenantsAvaliados: 2, tenantsIgnoradosPorTrava: 2 });
  });

  describe('R4-781-04: a trava de uma clinica com problema', () => {
    /** So a primeira conexao aberta tem o defeito; as outras respondem normalmente. */
    function fonteComDefeito(defeito: { conectar?: () => Promise<unknown>; obter?: () => Promise<unknown>; liberar?: () => Promise<unknown> }) {
      const conexoes: Array<{ end: jest.Mock; release: jest.Mock; ordem: string[] }> = [];
      return { conexoes, fonte: {
        getRepository: () => ({ find: async () => [{ id: 'tenant-1' }, { id: 'tenant-2' }, { id: 'tenant-3' }] }),
        createQueryRunner: () => {
          const primeira = !conexoes.length;
          const ordem: string[] = [];
          const end = jest.fn(async () => { ordem.push('end'); }), release = jest.fn(async () => { ordem.push('release'); });
          conexoes.push({ end, release, ordem });
          return {
            release, connect: async () => { if (primeira && defeito.conectar) await defeito.conectar(); return { end }; },
            query: async (sql: string) => {
              if (sql.includes('pg_try_advisory_lock')) { if (primeira && defeito.obter) return defeito.obter(); return [{ obtida: true }]; }
              if (primeira && defeito.liberar) return defeito.liberar();
              return [];
            }
          };
        }
      } as never };
    }
    const nunca = () => new Promise<never>(() => undefined);
    const recusa = () => Promise.reject(Object.assign(new Error('conexao de tenant-1 caiu'), { code: '57P01' }));

    it.each([
      ['conectar', 'falha', false], ['conectar', 'nao responde', false], ['obter', 'falha', false], ['obter', 'nao responde', false],
      ['liberar', 'falha', true], ['liberar', 'nao responde', true]
    ] as const)('ao %s, quando %s: conta a falha, descarta a conexao e segue', async (passo, tipo, operou) => {
      jest.useFakeTimers();
      try {
        const { fonte, conexoes } = fonteComDefeito({ [passo]: tipo === 'falha' ? recusa : nunca });
        const logger = criarLogger(), visitados: string[] = [];
        const rodada = executarPorTenantAtivo(fonte, logger, 'rodada teste', async (tenantId) => { visitados.push(tenantId); }, { logSemIdentificacao: true });
        await jest.advanceTimersByTimeAsync(30_000);
        await expect(rodada).resolves.toEqual({ tenantsAvaliados: 3, tenantsComFalha: 1, tenantsExpirados: 0, tenantsIgnoradosPorTrava: 0 });
        expect(visitados).toEqual([...(operou ? ['tenant-1'] : []), 'tenant-2', 'tenant-3']);
        // A trava e da sessao: derrubada a conexao, ela cai junto. Sem conexao, nao ha o que derrubar.
        if (passo !== 'conectar') expect(conexoes[0].ordem).toEqual(['end', 'release']);
        for (const boa of conexoes.slice(1)) expect(boa.ordem).toEqual(['release']);
        expect(JSON.stringify((logger.warn as jest.Mock).mock.calls)).not.toContain('tenant-1');
      } finally { jest.useRealTimers(); }
    });

    it('conexao que so chega depois do prazo volta para o conjunto', async () => {
      jest.useFakeTimers();
      try {
        let chegar!: () => void;
        const { fonte, conexoes } = fonteComDefeito({ conectar: () => new Promise<void>((ok) => { chegar = ok; }) });
        const rodada = executarPorTenantAtivo(fonte, criarLogger(), 'rodada teste', async () => undefined);
        await jest.advanceTimersByTimeAsync(30_000);
        await rodada;
        expect(conexoes[0].release).not.toHaveBeenCalled();
        chegar();
        await jest.advanceTimersByTimeAsync(0);
        expect(conexoes[0].ordem).toEqual(['release']);
      } finally { jest.useRealTimers(); }
    });
  });

  it('libera a trava mesmo quando a operacao do tenant falha', async () => {
    const consultas: unknown[][] = [];

    await executarPorTenantAtivo(
      criarFonteDados([{ id: 'tenant-1' }], { consultas }),
      criarLogger(),
      'rodada teste',
      async () => {
        throw new Error('Banco indisponivel.');
      }
    );

    const sqls = consultas.map(([sql]) => String(sql));
    expect(sqls.some((sql) => sql.includes('pg_try_advisory_lock'))).toBe(true);
    expect(sqls.some((sql) => sql.includes('pg_advisory_unlock'))).toBe(true);
  });

  it('usa chaves diferentes para rodadas diferentes do mesmo tenant', async () => {
    const consultasA: unknown[][] = [];
    const consultasB: unknown[][] = [];

    await executarPorTenantAtivo(criarFonteDados([{ id: 'tenant-1' }], { consultas: consultasA }), criarLogger(), 'recall', async () => undefined);
    await executarPorTenantAtivo(criarFonteDados([{ id: 'tenant-1' }], { consultas: consultasB }), criarLogger(), 'lembretes', async () => undefined);

    const chave = (consultas: unknown[][]) =>
      (consultas.find(([sql]) => String(sql).includes('pg_try_advisory_lock')) ?? [])[1];

    expect(chave(consultasA)).not.toEqual(chave(consultasB));
  });

  it('nao deve deixar temporizador pendente quando o tenant termina antes do timeout', async () => {
    jest.useFakeTimers();

    await executarPorTenantAtivo(criarFonteDados([{ id: 'tenant-1' }]), criarLogger(), 'rodada teste', async () => undefined, {
      timeoutMs: 60_000
    });

    expect(jest.getTimerCount()).toBe(0);
    jest.useRealTimers();
  });
});

describe('executarPorItem (R4-741-08)', () => {
  it('segue depois da falha e avisa só a contagem e o tipo do erro', async () => {
    const logger = criarLogger();
    const visitados: string[] = [];
    const falhas = await executarPorItem(logger, 'lote teste', ['item-a', 'item-b', 'item-c'], async (item) => {
      if (item === 'item-b') throw Object.assign(new TypeError('valor protegido da linha'), { code: '23514' });
      visitados.push(item);
    });
    expect(falhas).toBe(1);
    expect(visitados).toEqual(['item-a', 'item-c']);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith('lote teste: 1 de 3 itens falharam nesta rodada (TypeError, SQLSTATE 23514).');
  });

  it('código que não é SQLSTATE não vai para o log, e lote sem falha não avisa', async () => {
    const logger = criarLogger();
    await executarPorItem(logger, 'lote teste', ['item-a'], async () => { throw { code: 'conteudo protegido' }; });
    expect(logger.warn).toHaveBeenCalledWith('lote teste: 1 de 1 itens falharam nesta rodada (erro desconhecido).');
    await executarPorItem(logger, 'lote teste', ['item-a'], async () => undefined);
    expect(logger.warn).toHaveBeenCalledTimes(1);
  });
});
