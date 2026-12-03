import assert from "node:assert/strict";
import test from "node:test";
import * as nextHeaders from "next/headers";
import { LIMITE_PENDENCIAS_CARTEIRA, descreverPendencia, projetarPendenciasCarteira } from "../lib/restricoes-pendencias-carteira";
import { TEXTOS_PENDENCIAS_CARTEIRA } from "../lib/textos-pendencias-carteira";
import { tratarListarPendenciasCarteira } from "../lib/server/restricoes-pendencias-carteira-bff";
import { salvarSessaoBff } from "../lib/server/sessao-bff";

/** FOOD06 P3-9: lista de pendências da carteira. Só nome, quantidade e data; o BFF não decide concessão nem carteira. */
const { __clearCookies } = nextHeaders as typeof nextHeaders & { __clearCookies: () => void };
const P1 = "33333333-3333-4333-8333-333333333333";
const P2 = "44444444-4444-4444-8444-444444444444";
const item = (pacienteId = P1, extra: Record<string, unknown> = {}) =>
  ({ pacienteId, nome: "Júlia Sintética", informacoes: 1, pedidos: 1, maisAntigaEm: "2026-11-12T10:00:00.000Z", ...extra });
const ORIGEM = "http://localhost";
const req = (body: unknown = {}, origin = ORIGEM) =>
  new Request("http://localhost/api/profissional/restricoes/pendencias", {
    method: "POST", headers: { origin, "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body),
  });
async function login(papel = "Professional", permissoes = ["pacientes.ler"]) {
  await salvarSessaoBff(
    { apiUrl: "http://backend.octaclin.local", tenantSlug: "sintetica", email: "s@example.test" },
    { accessToken: "sintetico", refreshToken: "sintetico", tipoToken: "Bearer", expiraEmSegundos: 3600, papel, permissoes },
  );
}
type Chamada = { url: string; init?: RequestInit };
async function comBackend(resposta: (c: Chamada) => Response, corpo: (chamadas: Chamada[]) => Promise<void>, flag = "true") {
  const antigo = global.fetch;
  const flagAntiga = process.env.OCTACLIN_WEB_RESTRICOES_CLINICAS;
  process.env.OCTACLIN_WEB_RESTRICOES_CLINICAS = flag;
  const chamadas: Chamada[] = [];
  global.fetch = (async (url: string, init?: RequestInit) => { const c = { url: String(url), init }; chamadas.push(c); return resposta(c); }) as typeof fetch;
  try { await corpo(chamadas); } finally {
    global.fetch = antigo;
    if (flagAntiga === undefined) delete process.env.OCTACLIN_WEB_RESTRICOES_CLINICAS; else process.env.OCTACLIN_WEB_RESTRICOES_CLINICAS = flagAntiga;
    __clearCookies();
  }
}
const json = async (r: Response) => JSON.parse(await r.text());
const semCache = (r: Response) => assert.match(r.headers.get("cache-control") ?? "", /private, no-store/);

test("pendências: projeção só com id, nome, informações, pedidos e data; falha fechado em qualquer item fora do formato", () => {
  assert.deepEqual(projetarPendenciasCarteira({ pacientes: [item(P1, { conteudo: "CANARIO", tenantId: "CANARIO" }), item(P2)], maisPacientes: true, extra: 1 }),
    { pacientes: [item(P1), item(P2)], maisPacientes: true });
  assert.deepEqual(projetarPendenciasCarteira({ pacientes: [], maisPacientes: false }), { pacientes: [], maisPacientes: false });
  for (const ruim of [null, [], { pacientes: "x", maisPacientes: false }, { pacientes: [], maisPacientes: "false" },
    { pacientes: [item(P1, { pacienteId: "CANARIO" })], maisPacientes: false }, { pacientes: [item(P1, { nome: " " })], maisPacientes: false },
    { pacientes: [item(P1, { nome: 1 })], maisPacientes: false }, { pacientes: [item(P1, { informacoes: 0, pedidos: 0 })], maisPacientes: false },
    { pacientes: [item(P1, { pedidos: 1.5 })], maisPacientes: false }, { pacientes: [item(P1, { informacoes: -1 })], maisPacientes: false },
    { pacientes: [item(P1, { pedidos: "1" })], maisPacientes: false }, { pacientes: [item(P1, { quantidade: 2, informacoes: undefined })], maisPacientes: false }, { pacientes: [item(P1, { maisAntigaEm: "ontem" })], maisPacientes: false },
    { pacientes: [item(P1), item(P1)], maisPacientes: false },
    { pacientes: Array.from({ length: LIMITE_PENDENCIAS_CARTEIRA + 1 }, (_, i) => item(`55555555-5555-4555-8555-${String(i).padStart(12, "0")}`)), maisPacientes: true }]) {
    assert.equal(projetarPendenciasCarteira(ruim), null, JSON.stringify(ruim)?.slice(0, 80));
  }
});

test("pendências: textos aprovados (etapa A; título NUX-B1) e descrição com informações e pedidos à parte (NUX-A3)", () => {
  assert.equal(TEXTOS_PENDENCIAS_CARTEIRA.titulo, "Restrições do portal");
  assert.equal(TEXTOS_PENDENCIAS_CARTEIRA.detalhe, "Informações para conferir e pedidos para responder, enviados pelo portal.");
  assert.equal(TEXTOS_PENDENCIAS_CARTEIRA.vazioTitulo, "Nada do portal para conferir");
  assert.equal(TEXTOS_PENDENCIAS_CARTEIRA.vazioDescricao, "Informações e pedidos enviados pelo portal aparecerão aqui.");
  assert.equal(TEXTOS_PENDENCIAS_CARTEIRA.falha, "Não foi possível carregar as restrições do portal.");
  assert.equal(TEXTOS_PENDENCIAS_CARTEIRA.falhaDescricao, "Tente de novo em instantes.");
  assert.equal(TEXTOS_PENDENCIAS_CARTEIRA.acao, "Abrir restrições");
  assert.equal(TEXTOS_PENDENCIAS_CARTEIRA.maisPacientes, "Mostrando os 50 pacientes com pendências mais antigas.");
  assert.equal(TEXTOS_PENDENCIAS_CARTEIRA.carregando, "Carregando restrições do portal");
  const d = "2026-11-12T10:00:00.000Z";
  assert.equal(descreverPendencia(1, 1, d), "1 informação · 1 pedido · o mais antigo chegou em 12/11/2026");
  assert.equal(descreverPendencia(2, 3, d), "2 informações · 3 pedidos · o mais antigo chegou em 12/11/2026");
  assert.equal(descreverPendencia(2, 0, d), "2 informações · a mais antiga chegou em 12/11/2026");
  assert.equal(descreverPendencia(0, 2, d), "2 pedidos · o mais antigo chegou em 12/11/2026");
  assert.equal(descreverPendencia(1, 0, "2026-11-12T23:30:00.000Z"), "1 informação · chegou em 12/11/2026");
  assert.equal(descreverPendencia(0, 1, d), "1 pedido · chegou em 12/11/2026");
  for (const t of Object.values(TEXTOS_PENDENCIAS_CARTEIRA)) assert.doesNotMatch(t, /declaracao_paciente|em_analise|criada|pendente|seguro|liberad/i);
});

test("pendências BFF: flag da web desligada 404 sem backend; sem sessão 401; origem hostil e sem pacientes.ler 403; corpo não vazio 400", async () => {
  await comBackend(() => Response.json({}), async (chamadas) => {
    await login();
    const r = await tratarListarPendenciasCarteira(req()); assert.equal(r.status, 404); semCache(r);
    assert.equal(chamadas.length, 0);
  }, "false");
  await comBackend(() => Response.json({}), async (chamadas) => {
    __clearCookies();
    assert.equal((await tratarListarPendenciasCarteira(req())).status, 401);
    await login();
    assert.equal((await tratarListarPendenciasCarteira(req({}, "https://hostil.example"))).status, 403);
    for (const body of [{ profissionalId: P1 }, { tenantId: P1 }, [], "{x"]) assert.equal((await tratarListarPendenciasCarteira(req(body))).status, 400);
    await login("Professional", ["pacientes.gerenciar"]);
    assert.equal((await tratarListarPendenciasCarteira(req())).status, 403);
    assert.equal(chamadas.length, 0);
  });
});

test("pendências BFF: repassa {} à rota do backend, projeta a resposta e não decide papel (quem nega é o backend)", async () => {
  await comBackend(() => Response.json({ pacientes: [item(P1, { conteudo: "CANARIO_PRIVADO" })], maisPacientes: false }), async (chamadas) => {
    await login("Collaborator", ["pacientes.ler"]);
    const r = await tratarListarPendenciasCarteira(req());
    assert.equal(r.status, 200); semCache(r);
    const corpo = await json(r);
    assert.deepEqual(corpo, { pacientes: [item(P1)], maisPacientes: false });
    assert.doesNotMatch(JSON.stringify(corpo), /CANARIO/);
    assert.deepEqual(chamadas.map((c) => new URL(c.url).pathname), ["/profissional/restricoes/pendencias/listar"]);
    assert.equal(chamadas[0].init?.body, "{}");
  });
  for (const [status, esperado] of [[403, 403], [409, 409], [500, 503], [404, 503]] as const) {
    await comBackend(() => Response.json({ message: "CANARIO_BACKEND" }, { status }), async () => {
      await login();
      const r = await tratarListarPendenciasCarteira(req());
      assert.equal(r.status, esperado); semCache(r);
      assert.doesNotMatch(await r.text(), /CANARIO/);
    });
  }
  await comBackend(() => Response.json({ pacientes: [item(P1, { informacoes: 0, pedidos: 0 })], maisPacientes: false }), async () => {
    await login();
    const r = await tratarListarPendenciasCarteira(req());
    assert.equal(r.status, 503); assert.doesNotMatch(await r.text(), /Júlia/);
  });
});
