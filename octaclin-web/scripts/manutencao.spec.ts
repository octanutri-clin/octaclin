import assert from 'node:assert/strict';
import test, { beforeEach, after } from 'node:test';
import { NextRequest } from 'next/server';
import { middleware } from '../middleware';

const CHAVE = 'chave-sintetica-de-manutencao-com-mais-de-32';
const BASE = 'https://app.octaclin.test';
const SESSAO = 'octaclin_access_token=a; octaclin_refresh_token=r; octaclin_papel=SuperAdmin';
const pedir = (caminho: string, headers: Record<string, string | undefined> = {}, method = 'GET') =>
  middleware(new NextRequest(`${BASE}${caminho}`, { method, headers: headers as Record<string, string> }));
const basic = (senha: string) => ({ authorization: `Basic ${btoa(`qualquer:${senha}`)}` });

beforeEach(() => { process.env.OCTACLIN_MANUTENCAO_CHAVE = CHAVE; });
after(() => { delete process.env.OCTACLIN_MANUTENCAO_CHAVE; });

for (const caminho of ['/', '/login', '/portal', '/agenda', '/formularios/abc', '/healthx', '/manutencao/x']) {
  test(`fechado: ${caminho} mostra a página de manutenção, mesmo com sessão`, async () => {
    for (const headers of [{}, { cookie: SESSAO }]) {
      const r = pedir(caminho, headers);
      assert.equal(r.status, 503);
      assert.equal(r.headers.get('retry-after'), '1800');
      assert.match(r.headers.get('cache-control') ?? '', /no-store/);
      assert.match(r.headers.get('content-type') ?? '', /text\/html/);
      assert.match(await r.text(), /em manutenção/);
    }
  });
}

test('fechado: rota do BFF responde 503 em JSON', async () => {
  for (const [method, headers] of [['GET', {}], ['POST', { origin: BASE, 'sec-fetch-site': 'same-origin', cookie: SESSAO }]] as const) {
    const r = pedir('/api/auth/login', headers, method);
    assert.equal(r.status, 503);
    assert.match(((await r.json()) as { mensagem: string }).mensagem, /manutenção/);
  }
});

test('a sonda de saúde continua aberta', () => assert.equal(pedir('/health').status, 200));

test('a chave entra só por /manutencao e só exata', () => {
  for (const headers of [{}, basic('errada'), basic(''), basic(`${CHAVE}x`), basic(CHAVE.slice(1)), { authorization: 'Basic %%%' }, { authorization: `Bearer ${CHAVE}` }]) {
    const r = pedir('/manutencao', headers);
    assert.equal(r.status, 401);
    assert.match(r.headers.get('www-authenticate') ?? '', /^Basic /);
    assert.equal(r.headers.get('set-cookie'), null);
  }
  const r = pedir('/manutencao', basic(CHAVE));
  assert.equal(r.status, 303);
  assert.equal(r.headers.get('location'), `${BASE}/login`);
  const cookie = r.headers.get('set-cookie') ?? '';
  for (const atributo of [/HttpOnly/i, /Secure/i, /SameSite=strict/i, /Path=\//i]) assert.match(cookie, atributo);
  assert.doesNotMatch(cookie, /Expires|Max-Age/i);
  assert.equal(pedir('/login', basic(CHAVE)).status, 503);
});

test('com o cookie, valem as regras de sempre', () => {
  const cookie = `octaclin_manutencao=${CHAVE}`;
  assert.equal(pedir('/login', { cookie }).status, 200);
  assert.match(pedir('/agenda', { cookie }).headers.get('location') ?? '', /\/login\?redirect=/);
  assert.equal(pedir('/api/auth/login', { cookie, origin: 'https://fora.test' }, 'POST').status, 403);
  assert.equal(pedir('/login', { cookie: 'octaclin_manutencao=errada' }).status, 503);
});

test('sem a variável, nada muda; com valor curto, nem a sonda responde', () => {
  delete process.env.OCTACLIN_MANUTENCAO_CHAVE;
  assert.equal(pedir('/login').status, 200);
  assert.equal(pedir('/manutencao').status, 200);
  process.env.OCTACLIN_MANUTENCAO_CHAVE = 'curta';
  assert.throws(() => pedir('/health'), /32 caracteres/);
});
