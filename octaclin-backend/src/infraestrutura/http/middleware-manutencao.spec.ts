import { ExpressAdapter } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { chaveManutencao, criarMiddlewareManutencao } from './middleware-manutencao';

const CHAVE = 'chave-sintetica-de-manutencao-com-mais-de-32';

describe('manutenção do backend', () => {
  let servidor: Server, base: string;
  const chegou = jest.fn();

  beforeAll(async () => {
    const app = new ExpressAdapter();
    app.use(criarMiddlewareManutencao(CHAVE));
    app.use((req: Request, res: Response) => { chegou(req.path); res.json({ ok: true }); });
    app.initHttpServer({});
    servidor = app.getHttpServer();
    await new Promise<void>((pronto) => { servidor.listen(0, '127.0.0.1', pronto); });
    base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise((fim) => servidor.close(fim)));
  beforeEach(() => chegou.mockClear());

  it.each([
    ['GET', '/pacientes'], ['POST', '/auth/login'], ['POST', '/comunicacoes/webhooks/meta'], ['OPTIONS', '/auth/login'],
    ['GET', '/health/outra'], ['GET', '/healthx'], ['GET', '//health/../pacientes'], ['GET', '/']
  ])('fecha %s %s com 503, sem chegar à aplicação', async (method, caminho) => {
    const r = await fetch(base + caminho, { method });
    expect(r.status).toBe(503);
    expect(r.headers.get('retry-after')).toBe('1800');
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(chegou).not.toHaveBeenCalled();
  });

  it.each(['/health', '/health/pronto', '/health/detalhado'])('mantém %s aberta', async (caminho) => {
    expect((await fetch(base + caminho)).status).toBe(200);
  });

  it('passa só com a chave exata', async () => {
    const com = (valor: string) => fetch(`${base}/pacientes`, { headers: { 'x-octaclin-manutencao': valor } }).then((r) => r.status);
    expect(await com(CHAVE)).toBe(200);
    for (const errada of ['', 'curta', CHAVE.slice(1), `${CHAVE}x`]) expect(await com(errada)).toBe(503);
  });

  it('sem valor fica desligada; valor curto é erro', () => {
    expect([undefined, '', '  '].map((v) => chaveManutencao(v ?? ''))).toEqual([undefined, undefined, undefined]);
    expect(chaveManutencao(` ${CHAVE} `)).toBe(CHAVE);
    expect(() => chaveManutencao('curta')).toThrow('32 caracteres');
  });
});
