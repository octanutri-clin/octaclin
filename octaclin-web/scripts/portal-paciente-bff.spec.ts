import assert from 'node:assert/strict';
import { MENSAGEM_FICHA_EM_EXCLUSAO } from '../lib/ficha-em-exclusao';
import { ErroFormularioPublico, mensagemSeguraOuGenerica } from '../lib/formularios-publicos-api';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import * as nextHeaders from 'next/headers';
import { GET as obterPortal } from '../app/api/portal/paciente/route';
import { PATCH as atualizarPerfil } from '../app/api/portal/paciente/perfil/route';
import { POST as registrarCheckin } from '../app/api/portal/paciente/checkins/route';
import { GET as obterConversa } from '../app/api/portal/paciente/conversa/route';
import { POST as enviarMensagem } from '../app/api/portal/paciente/conversa/mensagens/route';
import { GET as obterFormulario } from '../app/api/portal/paciente/formularios-respondidos/[respostaId]/route';
import { GET as listarGestacoes } from '../app/api/portal/paciente/gestacoes/[[...caminho]]/route';
import { POST as desmarcarConsulta } from '../app/api/portal/paciente/consultas/[consultaId]/desmarcar/route';
import { PATCH as marcarMaterial } from '../app/api/portal/paciente/materiais/[envioId]/visualizacao/route';
import { PATCH as concluirTarefa } from '../app/api/portal/paciente/tarefas/[tarefaId]/concluir/route';
import { GET as listarReceitas } from '../app/api/portal/paciente/receitas/route';
import { GET as obterReceita } from '../app/api/portal/paciente/receitas/[compartilhamentoId]/route';
import { GET as obterPreferencias, PUT as salvarPreferencias } from '../app/api/portal/paciente/preferencias/receitas/route';
import { POST as criarPush, DELETE as revogarPush } from '../app/api/portal/paciente/preferencias/receitas/push-subscription/route';
import { GET as obterChavePush } from '../app/api/portal/paciente/preferencias/receitas/push-public-key/route';
import { POST as registrarConsentimento } from '../app/api/portal/paciente/lgpd/consentimentos/route';
import { POST as registrarSolicitacaoLgpd } from '../app/api/portal/paciente/lgpd/solicitacoes/route';
import { GET as exportarLgpd } from '../app/api/portal/paciente/lgpd/exportacao/route';
import { MENSAGEM_RESULTADO_INCERTO_PORTAL, MENSAGENS_ERRO_PORTAL, TRADUCOES_ERRO_PORTAL } from '../lib/server/respostas-portal-bff';

const { __setCookies, __clearCookies } = nextHeaders as typeof nextHeaders & {
  __setCookies: (cookies: Record<string, string>) => void;
  __clearCookies: () => void;
};

const UUID = '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
const URL_BASE = 'http://localhost/api/portal/paciente';
const params = <T extends Record<string, unknown>>(valor: T) => ({ params: Promise.resolve(valor) });
const corpo = (metodo: string, texto = '{}') => new Request(URL_BASE, { method: metodo, body: texto, headers: { 'content-type': 'application/json' } });

// As 18 rotas do portal fora dos planos alimentares (estes ficam na própria PR).
const ROTAS: Array<[string, () => Promise<Response>]> = [
  ['portal', () => obterPortal()],
  ['perfil', () => atualizarPerfil(corpo('PATCH') as never)],
  ['checkins', () => registrarCheckin(corpo('POST') as never)],
  ['conversa', () => obterConversa()],
  ['conversa/mensagens', () => enviarMensagem(corpo('POST') as never)],
  ['formulario', () => obterFormulario(new Request(URL_BASE), params({ respostaId: UUID }))],
  ['gestacoes', () => listarGestacoes(Object.assign(new Request(`${URL_BASE}/gestacoes`), { nextUrl: new URL(`${URL_BASE}/gestacoes`) }) as never, params({ caminho: [] }))],
  ['desmarcar', () => desmarcarConsulta(new Request(URL_BASE, { method: 'POST' }), params({ consultaId: UUID }))],
  ['material', () => marcarMaterial(new Request(URL_BASE, { method: 'PATCH' }), params({ envioId: UUID }))],
  ['tarefa', () => concluirTarefa(new Request(URL_BASE, { method: 'PATCH' }), params({ tarefaId: UUID }))],
  ['receitas', () => listarReceitas()],
  ['receita', () => obterReceita(new Request(URL_BASE), params({ compartilhamentoId: UUID }))],
  ['preferencias GET', () => obterPreferencias()],
  ['preferencias PUT', () => salvarPreferencias(corpo('PUT'))],
  ['push POST', () => criarPush(corpo('POST'))],
  ['push DELETE', () => revogarPush(corpo('DELETE'))],
  ['push chave', () => obterChavePush()],
  ['lgpd consentimentos', () => registrarConsentimento(corpo('POST') as never)],
  ['lgpd solicitacoes', () => registrarSolicitacaoLgpd(corpo('POST') as never)],
  ['lgpd exportacao', () => exportarLgpd()]
];

// Ações que alteram dados: falha do servidor ou da conexão não afirma que nada aconteceu (PUX-01).
const MUTACOES = new Set(['perfil', 'checkins', 'conversa/mensagens', 'desmarcar', 'material', 'tarefa', 'preferencias PUT', 'push POST', 'push DELETE', 'lgpd consentimentos', 'lgpd solicitacoes']);
const esperadaPorStatus = (nome: string, status: number) =>
  status >= 500 && MUTACOES.has(nome) ? MENSAGEM_RESULTADO_INCERTO_PORTAL : MENSAGENS_ERRO_PORTAL[status] ?? MENSAGENS_ERRO_PORTAL.padrao;

function cookiesSessaoValida() {
  return {
    octaclin_access_token: 'access-token-valido',
    octaclin_refresh_token: 'refresh-token-valido',
    octaclin_api_url: encodeURIComponent('http://backend.octaclin.local'),
    octaclin_tenant_slug: encodeURIComponent('octaclin-admin'),
    octaclin_email: encodeURIComponent('paciente@octaclin.local'),
    octaclin_access_expira_em: '2030-08-08T15:00:00.000Z',
    octaclin_permissoes: encodeURIComponent(JSON.stringify(['portal.acessar']))
  };
}

function restaurarFetch(original: typeof global.fetch | undefined) {
  if (original) global.fetch = original;
  else Reflect.deleteProperty(globalThis, 'fetch');
}

async function conferirErro(nome: string, resposta: Response, status: number, mensagem: string) {
  const texto = await resposta.text();
  assert.doesNotMatch(texto, /CANARIO_PRIVADO/, `${nome} ${status}`);
  assert.equal(resposta.status, status, `${nome} ${status}`);
  assert.equal(resposta.headers.get('Cache-Control'), 'private, no-store', `${nome} ${status}`);
  assert.equal(resposta.headers.get('Vary'), 'Cookie', `${nome} ${status}`);
  assert.deepEqual(JSON.parse(texto), { mensagem }, `${nome} ${status}`);
}

test('portal do paciente: erro do backend nunca chega ao paciente; mensagem própria e no-store em todas as rotas', async () => {
  const original = global.fetch;
  __setCookies(cookiesSessaoValida());
  try {
    for (const status of [400, 403, 404, 409, 422, 429, 500]) {
      for (const [nome, chamar] of ROTAS) {
        let chamadas = 0;
        global.fetch = (async () => {
          chamadas++;
          return Response.json({ message: 'CANARIO_PRIVADO', mensagem: 'CANARIO_PRIVADO', stack: 'CANARIO_PRIVADO' }, { status });
        }) as typeof fetch;
        const resposta = await chamar();
        assert.equal(chamadas, 1, `${nome} ${status}: precisa chegar ao backend`);
        await conferirErro(nome, resposta, status, esperadaPorStatus(nome, status));
      }
    }
  } finally { restaurarFetch(original); __clearCookies(); }
});

test('portal do paciente: mensagem de negócio conhecida vira texto próprio só em 400, 409 e 422', async () => {
  const original = global.fetch;
  __setCookies(cookiesSessaoValida());
  try {
    for (const [backend, propria] of Object.entries(TRADUCOES_ERRO_PORTAL)) {
      // O texto sem acentos é o da versão anterior do backend: vale enquanto as duas convivem num deploy.
      for (const message of [backend, backend.normalize('NFD').replace(/[\u0300-\u036f]/g, '')]) for (const status of [400, 409, 422]) {
        global.fetch = (async () => Response.json({ message, statusCode: status }, { status })) as typeof fetch;
        await conferirErro('tarefa', await concluirTarefa(new Request(URL_BASE, { method: 'PATCH' }), params({ tarefaId: UUID })), status, propria);
      }
      // Fora de 400/409/422 a mensagem conhecida também vira o texto fixo do status.
      global.fetch = (async () => Response.json({ message: backend }, { status: 500 })) as typeof fetch;
      await conferirErro('tarefa', await concluirTarefa(new Request(URL_BASE, { method: 'PATCH' }), params({ tarefaId: UUID })), 500, MENSAGEM_RESULTADO_INCERTO_PORTAL);
    }
    // Lista do ValidationPipe e texto parecido, mas não idêntico, viram o texto fixo.
    for (const message of [['texto must be shorter than or equal to 5000 characters'], 'Esta tarefa já foi concluída. CANARIO_PRIVADO', 'constructor', '__proto__']) {
      global.fetch = (async () => Response.json({ message }, { status: 400 })) as typeof fetch;
      await conferirErro('mensagem', await enviarMensagem(corpo('POST') as never), 400, MENSAGENS_ERRO_PORTAL[400]);
    }
    // Corpo de erro grande ou não JSON não é repassado.
    global.fetch = (async () => new Response('CANARIO_PRIVADO'.repeat(1000), { status: 409 })) as typeof fetch;
    await conferirErro('perfil', await atualizarPerfil(corpo('PATCH') as never), 409, MENSAGENS_ERRO_PORTAL[409]);
  } finally { restaurarFetch(original); __clearCookies(); }
});

test('portal do paciente: ficha em eliminação explica o bloqueio, sem pedir para tentar de novo', async () => {
  const original = global.fetch;
  __setCookies(cookiesSessaoValida());
  try {
    for (const message of ['Ficha em processo de eliminação: novas alterações estão bloqueadas.', 'Ficha em processo de eliminação: novas alterações clínicas estão bloqueadas.']) {
      global.fetch = (async () => Response.json({ message }, { status: 409 })) as typeof fetch;
      await conferirErro('perfil', await atualizarPerfil(corpo('PATCH') as never), 409,
        MENSAGEM_FICHA_EM_EXCLUSAO);
      // Formulário público: a tela mostra a mensagem 4xx do backend, menos esta.
      assert.equal(mensagemSeguraOuGenerica(new ErroFormularioPublico(message, 409), 'genérica'), MENSAGEM_FICHA_EM_EXCLUSAO);
    }
    assert.equal(mensagemSeguraOuGenerica(new ErroFormularioPublico('Formulário expirado.', 400), 'genérica'), 'Formulário expirado.');
  } finally { restaurarFetch(original); __clearCookies(); }
});

test('portal do paciente: cada mensagem de negócio traduzida ainda existe no backend', () => {
  const raiz = process.env.OCTACLIN_BACKEND_SRC;
  assert.ok(raiz && statSync(raiz, { throwIfNoEntry: false })?.isDirectory(), 'código do backend não encontrado');
  const textos: string[] = [];
  const percorrer = (pasta: string) => {
    for (const nome of readdirSync(pasta)) {
      const caminho = join(pasta, nome);
      if (statSync(caminho).isDirectory()) percorrer(caminho);
      else if (nome.endsWith('.ts') && !nome.endsWith('.spec.ts')) textos.push(readFileSync(caminho, 'utf8'));
    }
  };
  percorrer(raiz);
  const fonte = textos.join('\n');
  for (const chave of Object.keys(TRADUCOES_ERRO_PORTAL)) {
    assert.ok(fonte.includes(`'${chave}'`), `mensagem não encontrada no backend: ${chave}`);
  }
});

test('portal do paciente: sucesso repassa o corpo sem cache e falhas do BFF não vazam detalhe', async () => {
  const original = global.fetch;
  __setCookies(cookiesSessaoValida());
  try {
    for (const [nome, chamar] of ROTAS) {
      global.fetch = (async () => Response.json({ id: 'resultado-sintetico' })) as typeof fetch;
      const ok = await chamar();
      assert.equal(ok.status, 200, nome);
      assert.equal(ok.headers.get('Cache-Control'), 'private, no-store', nome);
      assert.equal(ok.headers.get('Vary'), 'Cookie', nome);
      assert.deepEqual(await ok.json(), { id: 'resultado-sintetico' }, nome);
    }
    // 204 sem corpo segue 204, sem virar falha.
    global.fetch = (async () => new Response(null, { status: 204 })) as typeof fetch;
    const semConteudo = await concluirTarefa(new Request(URL_BASE, { method: 'PATCH' }), params({ tarefaId: UUID }));
    assert.equal(semConteudo.status, 204);
    assert.equal(semConteudo.headers.get('Cache-Control'), 'private, no-store');
    // Corpo de erro com Content-Length acima de 8 KiB nem é lido.
    global.fetch = (async () => new Response(JSON.stringify({ message: 'Esta tarefa já foi concluída.' }), { status: 409, headers: { 'content-length': '9000' } })) as typeof fetch;
    await conferirErro('tarefa', await concluirTarefa(new Request(URL_BASE, { method: 'PATCH' }), params({ tarefaId: UUID })), 409, MENSAGENS_ERRO_PORTAL[409]);
    // Stream que falha no meio e JSON nulo ou em lista viram o texto fixo.
    for (const corpoErro of [
      () => new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('{"message":')); c.error(new Error('CANARIO_PRIVADO')); } }),
      () => 'null',
      () => '["Esta tarefa ja foi concluida."]'
    ]) {
      global.fetch = (async () => new Response(corpoErro(), { status: 409 })) as typeof fetch;
      await conferirErro('tarefa', await concluirTarefa(new Request(URL_BASE, { method: 'PATCH' }), params({ tarefaId: UUID })), 409, MENSAGENS_ERRO_PORTAL[409]);
    }
    // HTML do backend e falha de conexão viram mensagem própria (erros sintéticos do BFF).
    for (const falha of [
      async () => new Response('<html>CANARIO_PRIVADO</html>', { status: 200, headers: { 'Content-Type': 'text/html' } }),
      async () => { throw new Error('CANARIO_PRIVADO'); }
    ]) {
      global.fetch = falha as typeof fetch;
      for (const [nome, chamar] of [ROTAS[0], ROTAS[9], ROTAS[19]]) {
        const resposta = await chamar();
        const texto = await resposta.text();
        assert.ok(resposta.status >= 500, `${nome} ${resposta.status}`);
        assert.doesNotMatch(texto, /CANARIO_PRIVADO/, nome);
        assert.equal(resposta.headers.get('Cache-Control'), 'private, no-store', nome);
        assert.equal((JSON.parse(texto) as { mensagem: string }).mensagem, MUTACOES.has(nome) ? MENSAGEM_RESULTADO_INCERTO_PORTAL : MENSAGENS_ERRO_PORTAL.padrao, nome);
      }
    }
  } finally { restaurarFetch(original); __clearCookies(); }
});

test('portal do paciente: sem sessão responde 401 próprio sem chamar o backend', async () => {
  const original = global.fetch;
  let chamadas = 0;
  global.fetch = (async () => { chamadas++; return Response.json({}); }) as typeof fetch;
  __clearCookies();
  try {
    for (const [nome, chamar] of ROTAS) {
      await conferirErro(nome, await chamar(), 401, MENSAGENS_ERRO_PORTAL[401]);
    }
    assert.equal(chamadas, 0);
  } finally { restaurarFetch(original); }
});

test('portal do paciente: identificadores do caminho seguem codificados até o backend', async () => {
  const original = global.fetch;
  const urls: string[] = [];
  global.fetch = (async (url: unknown) => { urls.push(String(url)); return Response.json({}); }) as typeof fetch;
  __setCookies(cookiesSessaoValida());
  try {
    await concluirTarefa(new Request(URL_BASE, { method: 'PATCH' }), params({ tarefaId: 'a b' }));
    await marcarMaterial(new Request(URL_BASE, { method: 'PATCH' }), params({ envioId: 'a b' }));
    await desmarcarConsulta(new Request(URL_BASE, { method: 'POST' }), params({ consultaId: 'a b' }));
    await obterFormulario(new Request(URL_BASE), params({ respostaId: 'a b' }));
    assert.equal(urls.length, 4);
    for (const url of urls) assert.match(url, /\/a%20b(\/|$)/, url);
  } finally { restaurarFetch(original); __clearCookies(); }
});
