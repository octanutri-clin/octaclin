import { Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { ProcessadorLimpezaFilas } from './processador-limpeza-filas';

/** Limpeza das filas sem Redis: lote, falha parcial, sobreposição e ambiente sem Redis. A remoção real está em `fila-bullmq.redis.integracao.spec.ts`. */
describe('ProcessadorLimpezaFilas', () => {
  const ambienteOriginal = { ...process.env };
  const erros: jest.SpyInstance = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  const registros: jest.SpyInstance = jest.spyOn(Logger.prototype, 'log').mockImplementation();
  const ids = (total: number) => Array.from({ length: total }, (_, i) => String(i));
  const CORTE = 1_000_000;
  const comBackend = (clean: jest.Mock) => {
    const backend = { cleanJobsByState: clean, client: Promise.resolve({ defineCommand: () => undefined, runCommand: async () => String(CORTE) }) };
    return { clean, toKey: (tipo: string) => tipo, getBackend: () => backend } as unknown as Queue & { clean: jest.Mock };
  };
  const novaFila = (...respostas: Array<string[] | Error>) => {
    const clean = jest.fn(async () => {
      const resposta = respostas.shift() ?? [];
      if (resposta instanceof Error) throw resposta;
      return resposta;
    });
    return comBackend(clean);
  };

  beforeEach(() => { jest.clearAllMocks(); process.env = { ...ambienteOriginal, REDIS_URL: 'redis://127.0.0.1:6379' }; });
  afterAll(() => { process.env = ambienteOriginal; jest.restoreAllMocks(); });

  it('repete enquanto o lote vier cheio e soma as três filas', async () => {
    const notificacoes = novaFila(ids(1000), ids(3), ids(2)), google = novaFila(ids(1)), automacoes = novaFila();
    await expect(new ProcessadorLimpezaFilas(notificacoes, google, automacoes).limpar()).resolves.toEqual({ removidas: 1006, filasComErro: 0 });
    expect(notificacoes.clean.mock.calls).toEqual([['completed', CORTE - 1, 1000], ['completed', CORTE - 1, 1000], ['failed', CORTE - 1, 1000]]);
    expect(google.clean).toHaveBeenCalledTimes(2);
    expect(automacoes.clean).toHaveBeenCalledTimes(2);
  });

  it('erro em uma fila não impede as outras e o log não leva o texto do erro', async () => {
    const detalhe = 'detalhe-sintetico-do-erro';
    const automacoes = novaFila(ids(4));
    await expect(new ProcessadorLimpezaFilas(novaFila(new Error(detalhe)), novaFila(ids(2)), automacoes).limpar())
      .resolves.toEqual({ removidas: 6, filasComErro: 1 });
    expect(automacoes.clean).toHaveBeenCalled();
    expect(erros).toHaveBeenCalledTimes(1);
    expect(JSON.stringify([...erros.mock.calls, ...registros.mock.calls])).not.toContain(detalhe);
  });

  it('não acumula rodadas quando o Redis não responde, e volta a limpar depois', async () => {
    let responder: (valor: string[]) => void = () => undefined;
    const presa = comBackend(jest.fn(() => new Promise<string[]>((resolver) => { responder = resolver; })));
    const processador = new ProcessadorLimpezaFilas(presa, novaFila(), novaFila());
    const primeira = processador.executarRodada();
    await processador.executarRodada();
    await new Promise(setImmediate);
    expect(presa.clean).toHaveBeenCalledTimes(1);
    presa.clean.mockImplementation(async () => []);
    responder([]);
    await primeira;
    await processador.executarRodada();
    expect(presa.clean).toHaveBeenCalledTimes(4);
  });

  it('sem Redis configurado não toca nas filas', async () => {
    for (const nome of ['REDIS_URL', 'REDIS_HOST', 'REDIS_PORTA']) delete process.env[nome];
    const fila = novaFila();
    await new ProcessadorLimpezaFilas(fila, fila, fila).executarRodada();
    expect(fila.clean).not.toHaveBeenCalled();
  });
});
