import assert from "node:assert/strict";
import test from "node:test";
import * as nextHeaders from "next/headers";
import {
  alteracaoSemRegistro,
  montarReconfirmacao,
  projetarAvaliacaoProntuario,
  opcoesReconfirmacaoGlobal,
  prazoAvaliacao,
  projetarReconfirmacao,
} from "../lib/restricoes-prontuario";
import { tratarReconfirmarRestricoes } from "../lib/server/restricoes-prontuario-bff";
import { salvarSessaoBff } from "../lib/server/sessao-bff";
import {
  OPCOES_MEIO_RECONFIRMACAO,
  OPCOES_RESULTADO_RECONFIRMACAO,
  rotuloResultadoReconfirmacao,
  TEXTOS_RESTRICOES_PRONTUARIO as T,
  textoPrazoAvaliacao,
  textoSituacaoAvaliacao,
} from "../lib/textos-restricoes-prontuario";

/** FOOD06 P3-4b: reconfirmação de 180 dias (Q10), global e individual. Dados sintéticos; canários provam o que não passa. */
const { __clearCookies } = nextHeaders as typeof nextHeaders & { __clearCookies: () => void };
const PACIENTE = "33333333-3333-4333-8333-333333333333";
const AVALIACAO = "55555555-5555-4555-8555-555555555555";
const R = "11111111-1111-4111-8111-111111111111";
const CHAVE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const global = (sobre: Record<string, unknown> = {}) => ({
  avaliacaoId: AVALIACAO, revisaoAvaliacao: 2, chaveIdempotencia: CHAVE, meio: "teleconsulta", atestacao: true, resultado: "sem_alteracao", ...sobre,
});

test("montar: global exige avaliação, revisão, chave, meio, atestação verdadeira e resultado do contrato", () => {
  assert.deepEqual(montarReconfirmacao(global()), global());
  for (const resultado of ["pendencia_mantida", "alteracao_informada", "sem_alteracao"]) assert.deepEqual(montarReconfirmacao(global({ resultado })), global({ resultado }));
  for (const ruim of [
    global({ atestacao: false }), global({ meio: "whatsapp" }), global({ resultado: "CANARIO" }), global({ revisaoAvaliacao: 0 }),
    global({ chaveIdempotencia: "x" }), global({ avaliacaoId: "x" }), global({ tenantId: "CANARIO" }), global({ pacienteId: PACIENTE }),
    { avaliacaoId: AVALIACAO, revisaoAvaliacao: 2, chaveIdempotencia: CHAVE, meio: "presencial", resultado: "sem_alteracao" },
  ]) assert.equal(montarReconfirmacao(ruim), null);
});

test("montar: ausência exige confirmação explícita e nunca é individual; a confirmação explícita só vale para ausência", () => {
  const ausencia = global({ resultado: "sem_restricoes_declaradas", confirmacaoExplicitaAusencia: true });
  assert.deepEqual(montarReconfirmacao(ausencia), ausencia);
  assert.equal(montarReconfirmacao(global({ resultado: "sem_restricoes_declaradas" })), null);
  assert.equal(montarReconfirmacao(global({ resultado: "sem_restricoes_declaradas", confirmacaoExplicitaAusencia: false })), null);
  assert.equal(montarReconfirmacao(global({ resultado: "sem_alteracao", confirmacaoExplicitaAusencia: true })), null);
  assert.equal(montarReconfirmacao({ ...ausencia, restricaoId: R, revisaoRestricao: 3 }), null);
});

test("montar: individual leva restrição e revisão juntas; id normalizado", () => {
  const individual = global({ restricaoId: R.toUpperCase(), revisaoRestricao: 3 });
  assert.deepEqual(montarReconfirmacao(individual), global({ restricaoId: R, revisaoRestricao: 3 }));
  assert.equal(montarReconfirmacao(global({ restricaoId: R })), null);
  assert.equal(montarReconfirmacao(global({ revisaoRestricao: 3 })), null);
  assert.equal(montarReconfirmacao(global({ restricaoId: "x", revisaoRestricao: 3 })), null);
});

test("projetar: resultado igual ao enviado; individual confere escopo e revisões; nada mais passa", () => {
  const ID = "66666666-6666-4666-8666-666666666666";
  const enviado = montarReconfirmacao(global())!;
  assert.deepEqual(projetarReconfirmacao({ id: ID, resultado: "sem_alteracao", autor: "CANARIO" }, enviado), { id: ID, resultado: "sem_alteracao" });
  assert.equal(projetarReconfirmacao({ id: ID, resultado: "pendencia_mantida" }, enviado), null);
  assert.equal(projetarReconfirmacao({ id: ID, resultado: "sem_alteracao", escopo: "restricao_individual" }, enviado), null);
  const individual = montarReconfirmacao(global({ restricaoId: R, revisaoRestricao: 3 }))!;
  assert.deepEqual(projetarReconfirmacao({ id: ID, resultado: "sem_alteracao", escopo: "restricao_individual", revisaoAvaliacao: 2, revisaoRestricao: 3 }, individual),
    { id: ID, resultado: "sem_alteracao", escopo: "restricao_individual" });
  assert.equal(projetarReconfirmacao({ id: ID, resultado: "sem_alteracao", escopo: "restricao_individual", revisaoAvaliacao: 2, revisaoRestricao: 9 }, individual), null);
  assert.equal(projetarReconfirmacao({ id: "x", resultado: "sem_alteracao" }, enviado), null);
});

test("prazo: vencida, vence em até 30 dias, em dia e sem prazo (contagem em dias de calendário UTC)", () => {
  const agora = new Date("2026-12-02T15:00:00.000Z");
  assert.deepEqual(prazoAvaliacao({ venceEm: "2026-12-01T10:00:00.000Z" }, agora), { tipo: "vencida", dias: 1 });
  assert.deepEqual(prazoAvaliacao({ venceEm: "2026-12-02T10:00:00.000Z" }, agora), { tipo: "vencida", dias: 0 });
  assert.deepEqual(prazoAvaliacao({ venceEm: "2026-12-03T10:00:00.000Z" }, agora), { tipo: "vence_em_breve", dias: 1 });
  assert.deepEqual(prazoAvaliacao({ venceEm: "2027-01-01T10:00:00.000Z" }, agora), { tipo: "vence_em_breve", dias: 30 });
  assert.deepEqual(prazoAvaliacao({ venceEm: "2027-01-02T10:00:00.000Z" }, agora), { tipo: "em_dia", dias: 31 });
  assert.deepEqual(prazoAvaliacao({ venceEm: null }, agora), { tipo: "sem_prazo", dias: null });
  assert.match(textoPrazoAvaliacao({ tipo: "vencida", dias: 1 }, "2026-12-01T10:00:00.000Z"), /venceu em 01\/12\/2026/);
  assert.match(textoPrazoAvaliacao({ tipo: "vence_em_breve", dias: 1 }, "2026-12-03T10:00:00.000Z"), /vence em 1 dia \(03\/12\/2026\)/);
  assert.match(textoPrazoAvaliacao({ tipo: "vence_em_breve", dias: 12 }, "2026-12-14T10:00:00.000Z"), /vence em 12 dias/);
  assert.equal(textoPrazoAvaliacao({ tipo: "em_dia", dias: 40 }, "2027-01-11T10:00:00.000Z"), "");
  // NUX-02/03 (etapa B): o dia-limite diz "vence hoje"; vencida reforça que as restrições confirmadas continuam valendo.
  assert.deepEqual(prazoAvaliacao({ venceEm: "2026-12-02T20:00:00.000Z" }, agora), { tipo: "vence_em_breve", dias: 0 });
  assert.match(textoPrazoAvaliacao({ tipo: "vence_em_breve", dias: 0 }, "2026-12-02T20:00:00.000Z"), /vence hoje \(02\/12\/2026\)/);
  assert.match(textoPrazoAvaliacao({ tipo: "vencida", dias: 1 }, "2026-12-01T10:00:00.000Z"), /restrições confirmadas continuam valendo/);
  assert.match(textoSituacaoAvaliacao({ situacao: "nao_informado", confirmadoEm: null, venceEm: null }), /restrições confirmadas continuam valendo/);
});

test("opções globais espelham o backend: sem alteração, ausência e efeito sobre a conferência, com motivo quando indisponível", () => {
  const op = (situacao: string, confirmadas: number, pendentes: number) =>
    Object.fromEntries(opcoesReconfirmacaoGlobal({ situacao }, { confirmadas, pendentes }).map((o) => [o.resultado, o]));
  // Com restrição confirmada e nada pendente: "sem alteração" vale (inclusive a partir de "não informado", F3).
  assert.equal(op("nao_informado", 1, 0).sem_alteracao.disponivel, true);
  assert.equal(op("restricoes_registradas", 1, 0).sem_alteracao.disponivel, true);
  assert.equal(op("nao_informado", 1, 0).sem_restricoes_declaradas.disponivel, false);
  assert.equal(op("nao_informado", 1, 0).sem_restricoes_declaradas.motivo, T.motivoAusenciaComConfirmadas);
  // Pendência aberta bloqueia sem alteração e ausência.
  assert.equal(op("restricoes_registradas", 1, 1).sem_alteracao.motivo, T.motivoPendentes);
  assert.equal(op("nao_informado", 0, 1).sem_restricoes_declaradas.motivo, T.motivoPendentes);
  // Sem restrições: ausência vale; "sem alteração" só a partir de ausência já conferida.
  assert.equal(op("nao_informado", 0, 0).sem_restricoes_declaradas.disponivel, true);
  assert.equal(op("nao_informado", 0, 0).sem_alteracao.disponivel, false);
  assert.equal(op("nao_informado", 0, 0).sem_alteracao.motivo, T.motivoSemAlteracaoSemConfirmadas);
  assert.equal(op("sem_restricoes_confirmadas", 0, 0).sem_alteracao.disponivel, true);
  assert.equal(op("sem_restricoes_confirmadas", 1, 0).sem_alteracao.disponivel, false);
  // Pendência e alteração sempre podem ser registradas; invalidam a conferência quando ela não está "não informada".
  for (const r of ["pendencia_mantida", "alteracao_informada"]) {
    assert.equal(op("restricoes_registradas", 1, 1)[r].disponivel, true);
    assert.equal(op("restricoes_registradas", 1, 0)[r].invalidaConferencia, true);
    assert.equal(op("nao_informado", 1, 0)[r].invalidaConferencia, false);
  }
});

test("textos: meios e resultados humanos; atestação, ausência explícita e efeito da individual ditos sem termo técnico", () => {
  assert.deepEqual(OPCOES_MEIO_RECONFIRMACAO.map((o) => o.valor), ["presencial", "teleconsulta", "portal", "contato_documentado"]);
  assert.deepEqual(OPCOES_RESULTADO_RECONFIRMACAO.map((o) => o.valor), ["sem_alteracao", "alteracao_informada", "pendencia_mantida", "sem_restricoes_declaradas"]);
  for (const o of [...OPCOES_MEIO_RECONFIRMACAO, ...OPCOES_RESULTADO_RECONFIRMACAO]) assert.doesNotMatch(o.rotulo, /_/);
  assert.match(T.atestacao, /perguntei/);
  assert.match(T.confirmacaoAusencia, /não ter/);
  assert.match(T.individualNaoRenova, /não renova a conferência geral/);
  // PUX-03: a atestação individual nomeia a restrição e não afirma que todas foram perguntadas.
  assert.equal(T.atestacaoIndividual("alergia alimentar: Amendoim"), "Confirmo que perguntei ao paciente ou responsável sobre alergia alimentar: Amendoim por este meio.");
  assert.doesNotMatch(T.atestacaoIndividual("x"), /intolerâncias e outras/);
  assert.match(T.reconfirmadoAlteracao, /Registre ou corrija agora/);
  for (const t of [T.ajudaReconfirmar, T.atestacao, T.confirmacaoAusencia, T.individualNaoRenova, T.avisoInvalidaConferencia])
    assert.doesNotMatch(t, /_|uuid|revis[aã]o \d|409|seguro|liberad/i);
});

// ---------------------------------------------------------------- BFF
const req = (body: unknown = {}, origin = "http://localhost") =>
  new Request("http://localhost/api/restricoes", { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body) });
async function login(permissoes = ["pacientes.ler", "pacientes.gerenciar"]) {
  await salvarSessaoBff({ apiUrl: "http://backend.octaclin.local", tenantSlug: "sintetica", email: "s@example.test" },
    { accessToken: "sintetico", refreshToken: "sintetico", tipoToken: "Bearer", expiraEmSegundos: 3600, papel: "Professional", permissoes });
}
type Chamada = { url: string; init?: RequestInit };
async function comBackend(resposta: (c: Chamada) => Response, corpo: (chamadas: Chamada[]) => Promise<void>, flag = "true") {
  const antigo = global_fetch();
  const flagAntiga = process.env.OCTACLIN_WEB_RESTRICOES_CLINICAS;
  process.env.OCTACLIN_WEB_RESTRICOES_CLINICAS = flag;
  const chamadas: Chamada[] = [];
  globalThis.fetch = (async (url: string, init?: RequestInit) => { const c = { url: String(url), init }; chamadas.push(c); return resposta(c); }) as typeof fetch;
  try { await corpo(chamadas); } finally {
    globalThis.fetch = antigo;
    if (flagAntiga === undefined) delete process.env.OCTACLIN_WEB_RESTRICOES_CLINICAS; else process.env.OCTACLIN_WEB_RESTRICOES_CLINICAS = flagAntiga;
    __clearCookies();
  }
}
function global_fetch() { return globalThis.fetch; }

test("BFF reconfirmar: flag desligada 404; sem sessão 401; Origin hostil 403; exige ler E gerenciar; entrada inválida 400 sem tocar o backend", async () => {
  await comBackend(() => Response.json({}), async (chamadas) => {
    await login();
    assert.equal((await tratarReconfirmarRestricoes(req(global()), PACIENTE)).status, 404);
    assert.equal(chamadas.length, 0);
  }, "false");
  await comBackend(() => Response.json({}), async (chamadas) => {
    assert.equal((await tratarReconfirmarRestricoes(req(global()), PACIENTE)).status, 401);
    await login();
    assert.equal((await tratarReconfirmarRestricoes(req(global(), "https://hostil.example"), PACIENTE)).status, 403);
    __clearCookies();
    await login(["pacientes.ler"]);
    assert.equal((await tratarReconfirmarRestricoes(req(global()), PACIENTE)).status, 403);
    __clearCookies();
    await login();
    assert.equal((await tratarReconfirmarRestricoes(req(global({ atestacao: false })), PACIENTE)).status, 400);
    assert.equal((await tratarReconfirmarRestricoes(req(global()), "nao-e-uuid")).status, 400);
    assert.equal(chamadas.length, 0);
  });
});

test("BFF reconfirmar: caminho e corpo exatos; resposta conferida; erro do backend nunca repassado", async () => {
  const ID = "66666666-6666-4666-8666-666666666666";
  await comBackend(() => Response.json({ id: ID, resultado: "sem_alteracao", autorUsuarioId: "CANARIO" }), async (chamadas) => {
    await login();
    const r = await tratarReconfirmarRestricoes(req(global()), PACIENTE);
    assert.equal(r.status, 200);
    const texto = await r.text();
    assert.doesNotMatch(texto, /CANARIO/);
    assert.deepEqual(JSON.parse(texto), { id: ID, resultado: "sem_alteracao" });
    assert.match(r.headers.get("cache-control") ?? "", /private, no-store/);
    assert.equal(new URL(chamadas[0].url).pathname, `/pacientes/${PACIENTE}/restricoes/reconfirmar`);
    assert.deepEqual(JSON.parse(String(chamadas[0].init!.body)), global());
  });
  await comBackend(() => Response.json({ id: ID, resultado: "pendencia_mantida" }), async () => {
    await login();
    assert.equal((await tratarReconfirmarRestricoes(req(global()), PACIENTE)).status, 503);
  });
  for (const status of [403, 409, 500]) {
    await comBackend(() => Response.json({ message: "CANARIO" }, { status }), async () => {
      await login();
      const r = await tratarReconfirmarRestricoes(req(global()), PACIENTE);
      assert.equal(r.status, status === 500 ? 503 : status);
      assert.doesNotMatch(await r.text(), /CANARIO/);
    });
  }
});

// ---------------------------------------------------------------- P3-4c (NUX-01c)
const AVAL = { id: AVALIACAO, revisao: 4, situacao: "nao_informado", confirmadoEm: null, venceEm: null };
test("P3-4c projeção: última reconfirmação geral só com resultado do contrato e data; ausente vira null; resto falha fechado", () => {
  const u = { resultado: "alteracao_informada", registradaEm: "2026-11-30T14:00:00.000Z" };
  assert.deepEqual(projetarAvaliacaoProntuario({ avaliacao: { ...AVAL, ultimaReconfirmacaoGeral: { ...u, meio: "CANARIO" } } }),
    { avaliacao: { ...AVAL, ultimaReconfirmacaoGeral: u } });
  // Backend anterior à P3-4c (sem o campo): a aba continua funcionando, sem a marca.
  assert.deepEqual(projetarAvaliacaoProntuario({ avaliacao: AVAL }), { avaliacao: { ...AVAL, ultimaReconfirmacaoGeral: null } });
  for (const ruim of [{ resultado: "CANARIO", registradaEm: u.registradaEm }, { resultado: u.resultado, registradaEm: "ontem" }, { resultado: u.resultado }, "CANARIO", []])
    assert.equal(projetarAvaliacaoProntuario({ avaliacao: { ...AVAL, ultimaReconfirmacaoGeral: ruim } }), null);
});

const item = (criadoEm: string, confirmacao = "pendente", natureza = "clinica") => ({ criadoEm, confirmacao, conteudo: { natureza } } as unknown as Parameters<typeof alteracaoSemRegistro>[1][number]);
test("P3-4c regra: marca só quando a última conferência geral foi 'alteração informada' e nada foi registrado depois", () => {
  const alt = { ultimaReconfirmacaoGeral: { resultado: "alteracao_informada" as const, registradaEm: "2026-11-30T14:00:00.000Z" } };
  assert.equal(alteracaoSemRegistro(alt, []), "2026-11-30T14:00:00.000Z");
  assert.equal(alteracaoSemRegistro(alt, [item("2026-11-30T13:59:59.000Z", "confirmada")]), "2026-11-30T14:00:00.000Z");
  // Registrar depois apaga a marca, mesmo pendente; registro rejeitado depois não conta como tratado.
  assert.equal(alteracaoSemRegistro(alt, [item("2026-11-30T14:00:01.000Z")]), null);
  assert.equal(alteracaoSemRegistro(alt, [item("2026-12-01T10:00:00.000Z", "rejeitada")]), "2026-11-30T14:00:00.000Z");
  // Revisão R4 (B2): preferência registrada depois não apaga a marca; escolha alimentar e declaração pelo portal apagam.
  assert.equal(alteracaoSemRegistro(alt, [item("2026-12-01T10:00:00.000Z", "pendente", "preferencia")]), "2026-11-30T14:00:00.000Z");
  assert.equal(alteracaoSemRegistro(alt, [item("2026-12-01T10:00:00.000Z", "pendente", "escolha")]), null);
  for (const resultado of ["sem_alteracao", "pendencia_mantida", "sem_restricoes_declaradas"] as const)
    assert.equal(alteracaoSemRegistro({ ultimaReconfirmacaoGeral: { resultado, registradaEm: alt.ultimaReconfirmacaoGeral.registradaEm } }, []), null);
  assert.equal(alteracaoSemRegistro({ ultimaReconfirmacaoGeral: null }, []), null);
});

test("P3-4c texto: diz a data, o que falta e a saída quando já foi tratado; sem jargão", () => {
  const t = T.alteracaoSemRegistro("2026-11-30T14:00:00.000Z");
  assert.match(t, /30\/11\/2026/);
  assert.match(t, /nenhuma restrição foi registrada depois/);
  assert.match(t, /Se você já inativou ou corrigiu a restrição, registre uma nova reconfirmação\./);
  // UX B NUX-01: a saída usa o mesmo termo do botão "Registrar reconfirmação".
  assert.match(T.botaoReconfirmar, /Registrar reconfirmação/);
  assert.doesNotMatch(t, /_|uuid|409|seguro|liberad/i);
  assert.match(T.botaoRegistrarRelatada, /Registrar/);
});

test("P3-4d texto: orientação depois de tratar a alteração usa os rótulos reais das opções e descreve a lista atual", () => {
  const t = T.orientacaoAposTratarAlteracao;
  assert.match(t, /^Se você já inativou ou corrigiu o que o paciente relatou/);
  assert.ok(t.includes(`"${rotuloResultadoReconfirmacao("sem_alteracao")}"`));
  assert.ok(t.includes(`"${rotuloResultadoReconfirmacao("sem_restricoes_declaradas")}"`));
  assert.match(t, /lista agora/);
  // UX B (NUX-01): cobre o caso ainda não tratado, apontando o botão "Voltar" (e não um resultado que apagaria a marca).
  assert.match(t, /Se ainda não tratou, volte e trate antes de registrar\.$/);
  assert.equal(T.manter, "Voltar");
  assert.doesNotMatch(t, /_|uuid|409|seguro|liberad/i);
});

test("P3-5 (decisão do proprietário): o resultado que renova com restrições se chama \"Lista atual correta\" em todos os textos", () => {
  assert.equal(rotuloResultadoReconfirmacao("sem_alteracao"), "Lista atual correta");
  for (const t of [T.ajudaReconfirmar, T.orientacaoAposTratarAlteracao]) {
    assert.ok(t.includes('"Lista atual correta"'));
    assert.doesNotMatch(t, /Sem alteração/);
  }
});
