import assert from "node:assert/strict";
import test from "node:test";
import * as nextHeaders from "next/headers";
import { compararConferencias, projetarConferenciaPublicacao, type ConferenciaPublicacao } from "../lib/restricoes-conferencia";
import { TEXTOS_CONFERENCIA_RESTRICOES as T, linhaItemConferencia } from "../lib/textos-conferencia-restricoes";
import { tratarConferenciaPublicacao } from "../lib/server/restricoes-prontuario-bff";
import { salvarSessaoBff } from "../lib/server/sessao-bff";

/** FOOD06 P4-2b: conferência das restrições na publicação do plano. Dados sintéticos. O BFF não decide nada: quem nega é o backend simulado. */
const { __clearCookies } = nextHeaders as typeof nextHeaders & { __clearCookies: () => void };
const PACIENTE = "33333333-3333-4333-8333-333333333333";
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "44444444-4444-4444-8444-444444444444";
const IMP = "a".repeat(64);

const grave = { id: A, estado: "ativa", alvoDeclarado: "Amendoim", subtipoClinico: "alergia_alimentar", gravidade: "grave" };
const resposta = (extra: Record<string, unknown> = {}) => ({
  escopo: "completo", exigeConferencia: true, registrosNaoVisiveis: false,
  clinicas: [grave, { id: B, estado: "em_reavaliacao", alvoDeclarado: "Leite", classificacaoPeloPaciente: "nao_sabe" }],
  escolhas: [{ id: C, estado: "ativa", alvoDeclarado: "Carne vermelha" }], paraConferir: 2, impressao: IMP, ...extra,
});

test("projeção: aceita o contrato e descarta campos fora da allowlist", () => {
  const p = projetarConferenciaPublicacao({ ...resposta(), tenantId: "CANARIO", observacao: "CANARIO" });
  assert.ok(p);
  assert.doesNotMatch(JSON.stringify(p), /CANARIO|tenantId|observacao/);
  assert.deepEqual(p.clinicas.map((i) => i.id), [A, B]);
  assert.equal(p.escolhas[0].alvoDeclarado, "Carne vermelha");
  const comCanario = projetarConferenciaPublicacao(resposta({ clinicas: [{ ...grave, observacao: "CANARIO", autorUsuarioId: "CANARIO" }] }));
  assert.doesNotMatch(JSON.stringify(comCanario), /CANARIO/);
});

test("projeção: forma errada falha fechado (null)", () => {
  for (const ruim of [
    null, [], "x", resposta({ impressao: "A".repeat(64) }), resposta({ impressao: "a".repeat(63) }), resposta({ escopo: "outro" }),
    resposta({ exigeConferencia: "sim" }), resposta({ registrosNaoVisiveis: 1 }), resposta({ paraConferir: -1 }), resposta({ paraConferir: 1.5 }),
    resposta({ clinicas: [{ ...grave, id: "x" }] }), resposta({ clinicas: [{ ...grave, estado: "inativa" }] }),
    resposta({ clinicas: [{ ...grave, gravidade: "fatal" }] }), resposta({ clinicas: [{ ...grave, subtipoClinico: "outro" }] }),
    resposta({ clinicas: [{ ...grave, alvoDeclarado: "x".repeat(201) }] }), resposta({ clinicas: [grave, grave] }),
    resposta({ clinicas: Array.from({ length: 201 }, (_, i) => ({ ...grave, id: `11111111-1111-4111-8111-${String(i).padStart(12, "0")}` })) }),
    resposta({ exigeConferencia: false }), // diz que não exige e manda clínica: incoerente
    resposta({ exigeConferencia: true, clinicas: [], registrosNaoVisiveis: false }), // exige sem nada para conferir: incoerente
  ]) assert.equal(projetarConferenciaPublicacao(ruim), null, JSON.stringify(ruim)?.slice(0, 80));
  assert.ok(projetarConferenciaPublicacao(resposta({ exigeConferencia: false, clinicas: [] })));
  assert.ok(projetarConferenciaPublicacao(resposta({ exigeConferencia: true, clinicas: [], registrosNaoVisiveis: true, escopo: "autoria" })));
});

test("comparação: marca novas e alteradas desde a última conferência; sem anterior, nada", () => {
  const anterior = projetarConferenciaPublicacao(resposta()) as ConferenciaPublicacao;
  assert.equal(compararConferencias(null, anterior).size, 0);
  const atual = projetarConferenciaPublicacao(resposta({
    clinicas: [{ ...grave, gravidade: "moderada" }, { id: B, estado: "em_reavaliacao", alvoDeclarado: "Leite", classificacaoPeloPaciente: "nao_sabe" },
      { id: "55555555-5555-4555-8555-555555555555", estado: "ativa", alvoDeclarado: "Ovo", subtipoClinico: "alergia_alimentar", gravidade: "leve" }],
    escolhas: [{ id: C, estado: "em_reavaliacao", alvoDeclarado: "Carne vermelha" }], impressao: "b".repeat(64),
  })) as ConferenciaPublicacao;
  const m = compararConferencias(anterior, atual);
  assert.equal(m.get(A), "alterada");
  assert.equal(m.get(B), undefined);
  assert.equal(m.get("55555555-5555-4555-8555-555555555555"), "nova");
  assert.equal(m.get(C), "alterada");
});

test("textos: dizem que o sistema não comparou; nada de seguro, liberado ou compatível; linha sem enum", () => {
  const todos = JSON.stringify(Object.values(T).map((v) => (typeof v === "function" ? v(2) : v)));
  assert.match(T.naoComparou, /não comparou/);
  assert.doesNotMatch(todos, /segur|liberad|compatív|aprovad/i);
  const p = projetarConferenciaPublicacao(resposta()) as ConferenciaPublicacao;
  const l1 = linhaItemConferencia(p.clinicas[0]);
  assert.match(l1, /Alergia alimentar/);
  assert.match(l1, /Grave/);
  const l2 = linhaItemConferencia(p.clinicas[1]);
  assert.doesNotMatch(l2, /Gravidade/);
  assert.match(l2, /Em reavaliação/);
  for (const l of [l1, l2]) assert.doesNotMatch(l, /_|nao_sabe|em_reavaliacao|alergia_alimentar/);
});

const req = (body: unknown = {}, origin = "http://localhost") =>
  new Request("http://localhost/api/restricoes", { method: "POST", headers: { origin, "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body) });
async function login(permissoes = ["pacientes.ler", "planos_alimentares.gerenciar"], papel = "Professional") {
  await salvarSessaoBff({ apiUrl: "http://backend.octaclin.local", tenantSlug: "sintetica", email: "s@example.test" },
    { accessToken: "sintetico", refreshToken: "sintetico", tipoToken: "Bearer", expiraEmSegundos: 3600, papel, permissoes });
}
type Chamada = { url: string; init?: RequestInit };
async function comBackend(r: (c: Chamada) => Response, corpo: (chamadas: Chamada[]) => Promise<void>, flag = "true") {
  const antigo = global.fetch;
  const flagAntiga = process.env.OCTACLIN_WEB_RESTRICOES_CLINICAS;
  process.env.OCTACLIN_WEB_RESTRICOES_CLINICAS = flag;
  const chamadas: Chamada[] = [];
  global.fetch = (async (url: string, init?: RequestInit) => { const c = { url: String(url), init }; chamadas.push(c); return r(c); }) as typeof fetch;
  try { await corpo(chamadas); } finally {
    global.fetch = antigo;
    if (flagAntiga === undefined) delete process.env.OCTACLIN_WEB_RESTRICOES_CLINICAS; else process.env.OCTACLIN_WEB_RESTRICOES_CLINICAS = flagAntiga;
    __clearCookies();
  }
}

test("BFF: flag da web desligada 404; sem sessão 401; sem as duas permissões 403; Origin hostil 403; nada chega ao backend", async () => {
  await comBackend(() => Response.json(resposta()), async (chamadas) => {
    await login();
    assert.equal((await tratarConferenciaPublicacao(req(), PACIENTE)).status, 404);
    assert.equal(chamadas.length, 0);
  }, "false");
  await comBackend(() => Response.json(resposta()), async (chamadas) => {
    assert.equal((await tratarConferenciaPublicacao(req(), PACIENTE)).status, 401);
    await login(["pacientes.ler"]);
    assert.equal((await tratarConferenciaPublicacao(req(), PACIENTE)).status, 403);
    await login(["planos_alimentares.gerenciar"]);
    assert.equal((await tratarConferenciaPublicacao(req(), PACIENTE)).status, 403);
    await login();
    assert.equal((await tratarConferenciaPublicacao(req({}, "https://attacker.invalid"), PACIENTE)).status, 403);
    assert.equal((await tratarConferenciaPublicacao(req({ tenantId: "x" }), PACIENTE)).status, 400);
    assert.equal((await tratarConferenciaPublicacao(req(), "x")).status, 400);
    assert.equal(chamadas.length, 0);
  });
});

test("BFF: repassa corpo vazio ao caminho exato, sem cache; o papel é decidido pelo backend (colaborador também é repassado)", async () => {
  await comBackend(() => Response.json(resposta()), async (chamadas) => {
    await login();
    const r = await tratarConferenciaPublicacao(req(), PACIENTE.toUpperCase());
    assert.equal(r.status, 200);
    assert.match(r.headers.get("cache-control") ?? "", /no-store/);
    assert.deepEqual(chamadas.map((c) => new URL(c.url).pathname), [`/pacientes/${PACIENTE}/restricoes/conferencia-publicacao`]);
    assert.equal(chamadas[0].init?.body, "{}");
    assert.equal(((await r.json()) as { impressao: string }).impressao, IMP);
    await login(["pacientes.ler", "planos_alimentares.gerenciar"], "Collaborator");
    assert.equal((await tratarConferenciaPublicacao(req(), PACIENTE)).status, 200);
  });
});

test("BFF: erro do backend com mensagem fixa (sem eco); resposta malformada vira 503", async () => {
  for (const status of [403, 409, 500]) {
    await comBackend(() => Response.json({ message: "CANARIO" }, { status }), async () => {
      await login();
      const r = await tratarConferenciaPublicacao(req(), PACIENTE);
      assert.equal(r.status, status === 500 ? 503 : status);
      assert.doesNotMatch(await r.text(), /CANARIO/);
    });
  }
  await comBackend(() => Response.json(resposta({ impressao: "CANARIO" })), async () => {
    await login();
    const r = await tratarConferenciaPublicacao(req(), PACIENTE);
    assert.equal(r.status, 503);
    assert.doesNotMatch(await r.text(), /CANARIO/);
  });
});
