import assert from 'node:assert/strict';
import test from 'node:test';
import * as nextHeaders from 'next/headers';
import { POST } from '../app/api/pacientes/[id]/exportacao/route';

const { __clearCookies, __setCookies } = nextHeaders as typeof nextHeaders & { __clearCookies: () => void; __setCookies: (cookies: Record<string, string>) => void };
const ID = '11111111-1111-4111-8111-111111111111';

function sessao({ permissoes = ['pacientes.gerenciar'], prova = 'prova-sintetica' }: { permissoes?: string[]; prova?: string | null } = {}) {
  return {
    octaclin_access_token: 'access-sintetico', octaclin_refresh_token: 'refresh-sintetico',
    octaclin_api_url: encodeURIComponent('http://backend.octaclin.local'), octaclin_tenant_slug: 'clinica', octaclin_email: 'pro@example.com',
    octaclin_access_expira_em: '2030-08-08T15:00:00.000Z', octaclin_permissoes: encodeURIComponent(JSON.stringify(permissoes)),
    ...(prova ? { octaclin_reauth_prova: prova } : {})
  };
}
function pedido(origin = 'http://localhost', signal?: AbortSignal) {
  return new Request(`http://localhost/api/pacientes/${ID}/exportacao`, { method: 'POST', headers: { origin }, signal });
}
async function comBackend<T>(responder: (url: string, init: RequestInit) => Response | Promise<Response>, corpo: (chamadas: Array<{ url: string; init: RequestInit }>) => Promise<T>) {
  const original = global.fetch;
  const chamadas: Array<{ url: string; init: RequestInit }> = [];
  global.fetch = (async (entrada: string | URL | Request, init: RequestInit = {}) => { chamadas.push({ url: String(entrada), init }); return responder(String(entrada), init); }) as typeof global.fetch;
  try { return await corpo(chamadas); } finally { global.fetch = original; }
}
const exportar = (r = pedido(), id = ID) => POST(r, { params: Promise.resolve({ id }) });
const zip = (corpo: BodyInit, tipo = 'application/zip') => new Response(corpo, { headers: { 'Content-Type': tipo, 'Content-Disposition': 'attachment; filename="vindo-do-backend.zip"' } });

test('recusa sem chamar o backend: sessão, permissão, origem, id e senha não confirmada', async () => {
  for (const [cookies, r, id, status] of [
    [null, pedido(), ID, 401],
    [sessao({ permissoes: ['pacientes.ler'] }), pedido(), ID, 403],
    [sessao(), pedido('https://ataque.example'), ID, 403],
    [sessao(), pedido(), '../operacoes', 400],
    [sessao(), pedido(), 'paciente-1', 400],
    [sessao({ prova: null }), pedido(), ID, 403]
  ] as const) {
    if (cookies) __setCookies(cookies as unknown as Record<string, string>); else __clearCookies();
    await comBackend(() => zip('x'), async (chamadas) => {
      const resposta = await exportar(r, id);
      assert.equal(resposta.status, status);
      assert.equal(chamadas.length, 0);
      assert.match(resposta.headers.get('Cache-Control') ?? '', /private, no-store/);
    });
  }
});

test('entrega o ZIP do backend sem guardar, com a prova de senha no cabeçalho', async () => {
  __setCookies(sessao());
  await comBackend(() => zip(new Uint8Array([80, 75, 3, 4])), async (chamadas) => {
    const resposta = await exportar();
    assert.equal(resposta.status, 200);
    assert.deepEqual([...new Uint8Array(await resposta.arrayBuffer())], [80, 75, 3, 4]);
    assert.equal(resposta.headers.get('Content-Type'), 'application/zip');
    assert.equal(resposta.headers.get('Content-Disposition'), 'attachment; filename="ficha-paciente.zip"');
    assert.equal(resposta.headers.get('Cache-Control'), 'private, no-store');
    assert.equal(resposta.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(chamadas[0].url, `http://backend.octaclin.local/pacientes/${ID}/exportacao`);
    assert.equal(chamadas[0].init.method, 'POST');
    assert.equal(new Headers(chamadas[0].init.headers).get('x-octaclin-reauth'), 'prova-sintetica');
  });
});

test('repassa em partes: não espera o arquivo terminar para começar a entregar', async () => {
  __setCookies(sessao());
  let fonte!: ReadableStreamDefaultController<Uint8Array>;
  await comBackend(() => zip(new ReadableStream<Uint8Array>({ start(c) { fonte = c; } })), async () => {
    const leitor = (await exportar()).body!.getReader();
    fonte.enqueue(new Uint8Array([1]));
    assert.deepEqual([...(await leitor.read()).value!], [1]);
    fonte.error(new Error('queda no meio'));
    // Quem baixa recebe erro, e não um arquivo cortado que parece inteiro.
    await assert.rejects(leitor.read());
  });
});

test('desistir no navegador encerra o pedido ao backend', async () => {
  __setCookies(sessao());
  const controle = new AbortController();
  await comBackend(() => zip('x'), async (chamadas) => {
    await exportar(pedido('http://localhost', controle.signal));
    assert.equal(chamadas[0].init.signal?.aborted, false);
    controle.abort();
    assert.equal(chamadas[0].init.signal?.aborted, true);
  });
});

test('erro do backend vira mensagem própria, sem repassar o texto recebido', async () => {
  __setCookies(sessao());
  for (const [recebido, status, texto] of [
    [403, 403, /não permite/], [404, 404, /não foi encontrad/], [413, 413, /anexos/], [503, 503, /alguns minutos/], [500, 502, /Não foi possível/], [418, 502, /Não foi possível/]
  ] as const) {
    await comBackend(() => Response.json({ message: 'detalhe interno SQL' }, { status: recebido }), async () => {
      const resposta = await exportar();
      assert.equal(resposta.status, status);
      const { mensagem } = await resposta.json() as { mensagem: string };
      assert.match(mensagem, texto);
      assert.doesNotMatch(mensagem, /SQL/);
      // O 503 não diz o motivo: ele também vem de falha do banco (R4-760-02).
      assert.doesNotMatch(mensagem, /outra ficha|iniciando/);
    });
  }
  await comBackend(() => zip('{}', 'application/json'), async () => assert.equal((await exportar()).status, 502));
});
