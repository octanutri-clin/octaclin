import assert from 'node:assert/strict';
import test from 'node:test';
import * as nextHeaders from 'next/headers';
import { POST } from '../app/api/operacoes/lgpd/eventos-google/[id]/encerrar/route';
import { GET } from '../app/api/operacoes/lgpd/eventos-google/route';

const { __clearCookies, __setCookies } = nextHeaders as typeof nextHeaders & { __clearCookies: () => void; __setCookies: (cookies: Record<string, string>) => void };
const ID = '11111111-1111-4111-8111-111111111111';
const VERSAO = '22222222-2222-4222-8222-222222222222';
const POSICAO = 'Aa0_-'.repeat(50);
const LER = 'operacoes.auditoria.ler', ENCERRAR = 'operacoes.outbox.reprocessar';

const entrar = (permissoes: string[]) => __setCookies({
  octaclin_access_token: 'access-sintetico', octaclin_refresh_token: 'refresh-sintetico',
  octaclin_api_url: encodeURIComponent('http://backend.octaclin.local'), octaclin_tenant_slug: 'clinica', octaclin_email: 'admin@example.com',
  octaclin_access_expira_em: '2030-08-08T15:00:00.000Z', octaclin_permissoes: encodeURIComponent(JSON.stringify(permissoes))
});
async function comBackend(resposta: () => Response, corpo: (chamadas: string[]) => Promise<void>) {
  const original = global.fetch;
  const chamadas: string[] = [];
  global.fetch = (async (entrada: string | URL | Request, init: RequestInit = {}) => { chamadas.push(`${init.method ?? 'GET'} ${String(entrada)}${init.body ? ` ${String(init.body)}` : ''}`); return resposta(); }) as typeof global.fetch;
  try { await corpo(chamadas); } finally { global.fetch = original; }
}
const listar = (busca = '') => GET(new Request(`http://localhost/api/operacoes/lgpd/eventos-google${busca}`));
const encerrar = (id = ID, origin = 'http://localhost', corpo: unknown = { versao: VERSAO, motivo: 'ignorado' }) =>
  POST(new Request(`http://localhost/api/operacoes/lgpd/eventos-google/${ID}/encerrar`, { method: 'POST', headers: { origin }, body: typeof corpo === 'string' ? corpo : JSON.stringify(corpo) }), { params: Promise.resolve({ id }) });
const semCache = (resposta: Response) => assert.equal(resposta.headers.get('Cache-Control'), 'private, no-store');

test('recusa sem chamar o backend: sessão, permissão, origem e id', async () => {
  for (const [permissoes, chamar, status] of [
    [null, () => listar(), 401],
    [null, () => encerrar(), 401],
    [[ENCERRAR], () => listar(), 403],
    [[LER], () => encerrar(), 403],
    [[LER, ENCERRAR], () => encerrar(ID, 'https://ataque.example'), 403],
    [[LER, ENCERRAR], () => encerrar('../../tenants'), 400],
    [[LER, ENCERRAR], () => encerrar(ID, undefined, {}), 400],
    [[LER, ENCERRAR], () => encerrar(ID, undefined, { versao: '1 or 1' }), 400],
    [[LER, ENCERRAR], () => encerrar(ID, undefined, { versao: '1798458698121000' }), 400],
    [[LER, ENCERRAR], () => encerrar(ID, undefined, 'nao é json'), 400],
    [[LER, ENCERRAR], () => listar('?depoisDe='), 400],
    [[LER, ENCERRAR], () => listar(`?depoisDe=${POSICAO}%26x=2`), 400],
    [[LER, ENCERRAR], () => listar(`?depoisDe=${'a'.repeat(401)}`), 400],
    // R4-780-07: a posição legível, com profissional, horário e tarefa, não passa.
    [[LER, ENCERRAR], () => listar(`?depoisDe=x_1_y`), 400]
  ] as const) {
    if (permissoes) entrar([...permissoes]); else __clearCookies();
    await comBackend(() => Response.json({}), async (chamadas) => {
      const resposta = await chamar();
      assert.equal(resposta.status, status);
      assert.deepEqual(chamadas, []);
      semCache(resposta);
    });
  }
});

test('repassa a lista e a confirmação para a rota certa, sem cache, com o status do backend', async () => {
  entrar([LER, ENCERRAR]);
  await comBackend(() => Response.json({ aguardando: 1, total: 0, itens: [] }), async (chamadas) => {
    await listar();
    const resposta = await listar(`?depoisDe=${POSICAO}&tenantId=outro`);
    assert.deepEqual(await resposta.json(), { aguardando: 1, total: 0, itens: [] });
    assert.deepEqual(chamadas, ['GET http://backend.octaclin.local/operacoes/lgpd/eventos-google', `GET http://backend.octaclin.local/operacoes/lgpd/eventos-google?depoisDe=${POSICAO}`]);
    semCache(resposta);
  });
  await comBackend(() => Response.json({ message: 'O OctaClin voltou a tentar apagar este evento. Atualize a lista.' }, { status: 409 }), async (chamadas) => {
    const resposta = await encerrar();
    assert.equal(resposta.status, 409);
    assert.deepEqual(chamadas, [`POST http://backend.octaclin.local/operacoes/lgpd/eventos-google/${ID}/encerrar {"versao":"${VERSAO}"}`]);
    semCache(resposta);
  });
});
