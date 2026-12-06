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
  // R4 (BAIXA 3): mesma régua do backend para o nome (code points, sem caractere de controle). Senão a publicação travaria em 503.
  const astral = "🥜".repeat(150);
  assert.equal(projetarConferenciaPublicacao(resposta({ clinicas: [{ ...grave, alvoDeclarado: astral }] }))?.clinicas[0].alvoDeclarado, astral);
  assert.ok(projetarConferenciaPublicacao(resposta({ clinicas: [{ ...grave, alvoDeclarado: "   " }] })));
  assert.equal(projetarConferenciaPublicacao(resposta({ clinicas: [{ ...grave, alvoDeclarado: "🥜".repeat(201) }] })), null);
  assert.equal(projetarConferenciaPublicacao(resposta({ clinicas: [{ ...grave, alvoDeclarado: "a\nb" }] })), null);
  assert.equal(projetarConferenciaPublicacao(resposta({ clinicas: [{ ...grave, alvoDeclarado: "" }] })), null);
  assert.ok(projetarConferenciaPublicacao(resposta({ exigeConferencia: true, clinicas: [], registrosNaoVisiveis: true, escopo: "autoria" })));
});

test("comparação: novas, alteradas (com o item anterior) e removidas desde a última conferência; sem anterior, nada (NUX-B3)", () => {
  const anterior = projetarConferenciaPublicacao(resposta()) as ConferenciaPublicacao;
  const vazio = compararConferencias(null, anterior);
  assert.equal(vazio.novidades.size, 0);
  assert.deepEqual(vazio.removidas, []);
  const atual = projetarConferenciaPublicacao(resposta({
    clinicas: [{ ...grave, gravidade: "moderada" },
      { id: "55555555-5555-4555-8555-555555555555", estado: "ativa", alvoDeclarado: "Ovo", subtipoClinico: "alergia_alimentar", gravidade: "leve" }],
    escolhas: [{ id: C, estado: "em_reavaliacao", alvoDeclarado: "Carne vermelha" }], impressao: "b".repeat(64),
  })) as ConferenciaPublicacao;
  const m = compararConferencias(anterior, atual);
  assert.equal(m.novidades.get(A), "alterada");
  assert.equal(m.anteriores.get(A)?.gravidade, "grave");
  assert.equal(m.novidades.get("55555555-5555-4555-8555-555555555555"), "nova");
  assert.equal(m.novidades.get(C), "alterada");
  assert.deepEqual(m.removidas.map((i) => i.id), [B]);
});

test("textos: dizem que o sistema não comparou; nada de seguro, liberado ou compatível; linha sem enum", () => {
  const chamar = (k: string, v: unknown) => (typeof v !== "function" ? v : k === "removidas" ? v(["Leite", "Ovo"]) : k === "antes" ? v("linha") : k === "semClinicas" ? [v(true), v(false)] : v(2));
  const todos = JSON.stringify(Object.entries(T).map(([k, v]) => chamar(k, v)));
  // NUX-B2: a marcação diz quantas restrições clínicas assume; NUX-B1: sem clínica e com pendências, sem o "se tiver dúvida" genérico.
  assert.equal(T.marcacao(1), "Conferi este plano em relação à restrição clínica acima");
  assert.equal(T.marcacao(3), "Conferi este plano em relação às 3 restrições clínicas acima");
  assert.doesNotMatch(T.semClinicas(true), /se tiver dúvida/);
  assert.match(T.semClinicas(false), /se tiver dúvida/);
  // NUX-B4: a recusa diz que não publicou; NUX-B5: o bloqueio diz que o rascunho continua salvo; NUX-B3: removidas e antes.
  assert.match(T.mudou, /não foi publicado/);
  assert.match(T.bloqueado, /rascunho continua salvo/);
  assert.equal(T.removidas(["Leite"]), "1 restrição deixou de valer desde a sua conferência: Leite.");
  assert.equal(T.removidas(["Leite", "Ovo"]), "2 restrições deixaram de valer desde a sua conferência: Leite, Ovo.");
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
  // R4: 404 (flag do tenant desligada ou paciente de outro tenant) vira 503 sem eco; 429 é repassado.
  for (const [status, esperado] of [[404, 503], [429, 429]] as const) {
    await comBackend(() => Response.json({ message: "CANARIO" }, { status }), async () => {
      await login();
      const r = await tratarConferenciaPublicacao(req(), PACIENTE);
      assert.equal(r.status, esperado);
      assert.doesNotMatch(await r.text(), /CANARIO/);
    });
  }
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
