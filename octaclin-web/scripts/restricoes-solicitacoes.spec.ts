import assert from "node:assert/strict";
import test from "node:test";
import * as nextHeaders from "next/headers";
import {
  estadoFinalDasRespostas,
  montarDecisaoSolicitacao,
  montarInicioAnaliseSolicitacao,
  ordenarSolicitacoes,
  projetarAcaoSolicitacao,
  projetarSolicitacoesProntuario,
  situacaoAlteracaoSolicitacao,
  type SolicitacaoProntuario,
} from "../lib/restricoes-solicitacoes";
import type { RestricaoProntuario } from "../lib/restricoes-prontuario";
import {
  tratarDecidirSolicitacao,
  tratarIniciarAnaliseSolicitacao,
  tratarListarSolicitacoes,
} from "../lib/server/restricoes-prontuario-bff";
import { salvarSessaoBff } from "../lib/server/sessao-bff";
import { TEXTOS_SOLICITACOES as T, rotuloEstadoSolicitacao, rotuloTipoSolicitacao, textoResultadoParaPaciente } from "../lib/textos-solicitacoes-restricoes";
import { textoPedidoPortal } from "../lib/textos-restricoes";

/** FOOD06 P3-5: solicitações do paciente vistas pelo profissional. Dados sintéticos; canários provam o que não passa. */
const { __clearCookies } = nextHeaders as typeof nextHeaders & { __clearCookies: () => void };
const PACIENTE = "33333333-3333-4333-8333-333333333333";
const S1 = "11111111-1111-4111-8111-111111111111";
const S2 = "22222222-2222-4222-8222-222222222222";
const R = "44444444-4444-4444-8444-444444444444";

const aberta = (sobre: Record<string, unknown> = {}) => ({
  id: S1, tipo: "correcao", estado: "criada", revisao: 1, restricaoId: R, criadoEm: "2026-11-20T10:00:00.000Z",
  pedido: { itens: [{ item: "descricao", texto: "Texto sintético do pedido" }] }, ...sobre,
});
const decidida = (sobre: Record<string, unknown> = {}) => aberta({
  id: S2, estado: "atendida", revisao: 3, decididoEm: "2026-11-21T10:00:00.000Z", explicacaoPaciente: "Explicação sintética",
  justificativaInterna: "Interna sintética", desfecho: { estadoFinal: "atendida", alterados: [{ item: "descricao", restricaoId: R, revisaoResultante: 4 }], inalterados: [] },
  ...sobre,
});

// ---------------------------------------------------------------- projeção
test("projeção: allowlist de campos; aberta sem decisão; decidida com explicação, interna e itens do desfecho; canário não passa", () => {
  const p = projetarSolicitacoesProntuario({ itens: [aberta({ autorUsuarioId: "CANARIO" }), decidida({ tenantId: "CANARIO" })] });
  assert.ok(p);
  assert.doesNotMatch(JSON.stringify(p), /CANARIO/);
  assert.deepEqual(p!.itens[0], {
    id: S1, tipo: "correcao", estado: "criada", revisao: 1, restricaoId: R, criadoEm: "2026-11-20T10:00:00.000Z",
    itens: [{ item: "descricao", texto: "Texto sintético do pedido" }], decisao: null,
  });
  assert.deepEqual(p!.itens[1].decisao, {
    decididoEm: "2026-11-21T10:00:00.000Z", explicacaoPaciente: "Explicação sintética", justificativaInterna: "Interna sintética",
    alterados: ["descricao"], inalterados: [],
  });
  // A revisão resultante e o id da restrição citados no desfecho não vão ao navegador (não são exibidos).
  assert.doesNotMatch(JSON.stringify(p!.itens[1].decisao), /revisaoResultante|4444/);
  assert.equal(projetarSolicitacoesProntuario({ itens: [decidida({ justificativaInterna: undefined })] })!.itens[0].decisao!.justificativaInterna, null);
});

test("projeção falha fechado: qualquer solicitação fora do contrato derruba a lista (nunca esconder um pedido)", () => {
  for (const ruim of [
    aberta({ id: "x" }), aberta({ tipo: "outro" }), aberta({ estado: "aberta" }), aberta({ revisao: 0 }), aberta({ criadoEm: "ontem" }),
    aberta({ pedido: { itens: [] } }), aberta({ pedido: { itens: [{ item: "descricao", texto: "" }] } }),
    aberta({ pedido: { itens: [{ item: "descricao", texto: "a", extra: 1 }] } }), aberta({ restricaoId: undefined }),
    aberta({ decididoEm: "2026-11-21T10:00:00.000Z" }), aberta({ explicacaoPaciente: "x" }),
    decidida({ desfecho: undefined }), decidida({ explicacaoPaciente: "" }), decidida({ decididoEm: undefined }),
    decidida({ desfecho: { estadoFinal: "recusada", alterados: [], inalterados: ["descricao"] } }),
    decidida({ desfecho: { estadoFinal: "atendida", alterados: [{ item: "outro", restricaoId: R, revisaoResultante: 2 }], inalterados: [] } }),
    decidida({ desfecho: { estadoFinal: "atendida", alterados: [{ item: "descricao", restricaoId: R, revisaoResultante: 2, extra: "CANARIO" }], inalterados: [] } }),
  ]) assert.equal(projetarSolicitacoesProntuario({ itens: [aberta({ id: S2 }), ruim] }), null, JSON.stringify(ruim));
  assert.equal(projetarSolicitacoesProntuario({ itens: "x" }), null);
  assert.equal(projetarSolicitacoesProntuario(null), null);
  // Inclusão pode vir sem restrição; cancelada e em análise não têm decisão.
  assert.ok(projetarSolicitacoesProntuario({ itens: [aberta({ tipo: "inclusao", restricaoId: undefined }), aberta({ id: S2, estado: "cancelada_pelo_paciente" })] }));
});

test("ordem: não decididas primeiro, da mais antiga para a mais nova; depois as encerradas, da mais nova para a mais antiga", () => {
  const base = projetarSolicitacoesProntuario({ itens: [aberta()] })!.itens[0];
  const s = (id: string, estado: SolicitacaoProntuario["estado"], criadoEm: string): SolicitacaoProntuario => ({ ...base, id, estado, criadoEm });
  const lista = [s("a", "atendida", "2026-11-25T00:00:00.000Z"), s("b", "criada", "2026-11-24T00:00:00.000Z"), s("c", "em_analise", "2026-11-20T00:00:00.000Z"),
    s("d", "cancelada_pelo_paciente", "2026-11-26T00:00:00.000Z"), s("e", "recusada", "2026-11-10T00:00:00.000Z")];
  const o = ordenarSolicitacoes(lista);
  assert.deepEqual(o.abertas.map((x) => x.id), ["c", "b"]);
  assert.deepEqual(o.encerradas.map((x) => x.id), ["d", "a", "e"]);
});

// ---------------------------------------------------------------- desfecho guiado
test("resultado derivado das respostas por item: tudo alterado atende; nada alterado recusa; misto é parcial", () => {
  assert.equal(estadoFinalDasRespostas({ descricao: "alterado" }), "atendida");
  assert.equal(estadoFinalDasRespostas({ descricao: "inalterado" }), "recusada");
  assert.equal(estadoFinalDasRespostas({ a: "alterado", b: "inalterado" }), "parcial");
  assert.equal(estadoFinalDasRespostas({ a: "alterado", b: undefined }), null);
  assert.equal(estadoFinalDasRespostas({}), null);
});

test("alteração: só cita a restrição do próprio pedido, na revisão atual; nunca uma revisão anterior ao pedido", () => {
  const s = projetarSolicitacoesProntuario({ itens: [aberta({ estado: "em_analise", revisao: 2 })] })!.itens[0];
  const r = (sobre: Partial<RestricaoProntuario>): RestricaoProntuario => ({
    id: R, revisao: 3, origem: "profissional", estado: "inativa", confirmacao: "confirmada", criadoEm: "2026-11-01T00:00:00.000Z",
    conteudo: { natureza: "clinica", subtipoClinico: "alergia_alimentar", alvo: { tipo: "nao_catalogado" }, alvoDeclarado: "Alimento sintético" }, ...sobre,
  });
  assert.deepEqual(situacaoAlteracaoSolicitacao(s, [r({})]), { tipo: "possivel", restricao: r({}) });
  assert.deepEqual(situacaoAlteracaoSolicitacao(s, []), { tipo: "restricao_ausente" });
  // Revisão 1 criada antes do pedido: a restrição certamente não mudou depois dele.
  assert.deepEqual(situacaoAlteracaoSolicitacao(s, [r({ revisao: 1 })]), { tipo: "sem_alteracao_depois" });
  assert.deepEqual(situacaoAlteracaoSolicitacao({ ...s, tipo: "inclusao", restricaoId: null }, [r({})]), { tipo: "inclusao" });
});

// ---------------------------------------------------------------- montadores
const decisao = (sobre: Record<string, unknown> = {}) => ({
  revisao: 2, explicacaoPaciente: "Explicação ao paciente", justificativaInterna: "",
  alterados: [{ item: "descricao", restricaoId: R, revisaoResultante: 3 }], inalterados: [], ...sobre,
});

test("montar decisão: o estado final é derivado dos itens (o navegador não escolhe); texto aparado; interna vazia some", () => {
  assert.deepEqual(montarDecisaoSolicitacao(decisao()), {
    revisao: 2, estadoFinal: "atendida", explicacaoPaciente: "Explicação ao paciente",
    alterados: [{ item: "descricao", restricaoId: R, revisaoResultante: 3 }], inalterados: [],
  });
  assert.deepEqual(montarDecisaoSolicitacao(decisao({ alterados: [], inalterados: ["descricao"], justificativaInterna: "  Só equipe \r\n linha 2 " })), {
    revisao: 2, estadoFinal: "recusada", explicacaoPaciente: "Explicação ao paciente", justificativaInterna: "Só equipe \n linha 2",
    alterados: [], inalterados: ["descricao"],
  });
  assert.equal(montarDecisaoSolicitacao(decisao({ alterados: [{ item: "a", restricaoId: R, revisaoResultante: 3 }], inalterados: ["b"] }))!.estadoFinal, "parcial");
});

test("montar decisão: entrada fechada; textos obrigatórios e limitados; itens únicos; nada de estado, tenant ou paciente do navegador", () => {
  for (const ruim of [
    decisao({ estadoFinal: "atendida" }), decisao({ tenantId: "x" }), decisao({ pacienteId: PACIENTE }), decisao({ revisao: 0 }),
    decisao({ explicacaoPaciente: "   " }), decisao({ explicacaoPaciente: "x".repeat(4001) }), decisao({ explicacaoPaciente: "a\u0000b" }),
    decisao({ justificativaInterna: "x".repeat(4001) }), decisao({ justificativaInterna: 1 }),
    decisao({ alterados: [], inalterados: [] }), decisao({ inalterados: ["descricao"] }),
    decisao({ alterados: [{ item: "descricao", restricaoId: "x", revisaoResultante: 3 }] }),
    decisao({ alterados: [{ item: "descricao", restricaoId: R, revisaoResultante: 0 }] }),
    decisao({ alterados: [{ item: "descricao", restricaoId: R, revisaoResultante: 3, extra: 1 }] }),
    decisao({ alterados: [], inalterados: ["descricao", "descricao"] }), decisao({ alterados: [], inalterados: ["com espaço"] }),
    { ...decisao(), justificativaInterna: undefined },
  ]) assert.equal(montarDecisaoSolicitacao(ruim), null, JSON.stringify(ruim));
});

test("iniciar análise: só a revisão; resposta conferida (mesma solicitação, revisão seguinte, estado esperado)", () => {
  assert.deepEqual(montarInicioAnaliseSolicitacao({ revisao: 1 }), { revisao: 1 });
  assert.equal(montarInicioAnaliseSolicitacao({ revisao: 1, estado: "em_analise" }), null);
  assert.deepEqual(projetarAcaoSolicitacao({ id: S1, revisao: 2, estado: "em_analise", autor: "CANARIO" }, S1, 1, "em_analise"), { id: S1, revisao: 2, estado: "em_analise" });
  assert.equal(projetarAcaoSolicitacao({ id: S2, revisao: 2, estado: "em_analise" }, S1, 1, "em_analise"), null);
  assert.equal(projetarAcaoSolicitacao({ id: S1, revisao: 3, estado: "em_analise" }, S1, 1, "em_analise"), null);
  assert.equal(projetarAcaoSolicitacao({ id: S1, revisao: 2, estado: "recusada" }, S1, 1, "atendida"), null);
});

// ---------------------------------------------------------------- textos
test("textos: estado e tipo humanos; prévia usa o mesmo título que o portal mostra; nenhum termo interno", () => {
  assert.equal(rotuloEstadoSolicitacao("criada"), "Novo");
  assert.equal(rotuloEstadoSolicitacao("em_analise"), "Em análise");
  assert.equal(rotuloEstadoSolicitacao("cancelada_pelo_paciente"), "Cancelado pelo paciente");
  assert.equal(rotuloTipoSolicitacao("correcao"), "Pedido de correção");
  assert.equal(rotuloTipoSolicitacao("remocao"), "Pedido de remoção");
  for (const estado of ["atendida", "parcial", "recusada"] as const) {
    const portal = textoPedidoPortal({ chaveTexto: `restricoes.solicitacao.${estado}`, tipo: "correcao", podeCancelar: false }, { nome: "Você", representante: false });
    assert.equal(textoResultadoParaPaciente(estado), portal.titulo);
  }
  const todos = (Object.values(T) as unknown[]).filter((v): v is string => typeof v === "string");
  for (const t of todos) assert.doesNotMatch(t, /_|uuid|revis[aã]o \d|409|seguro|liberad/i, t);
  assert.match(T.somenteEquipeAjuda, /não aparece para o paciente/i);
  assert.match(T.alterarAntes, /antes/);
});

// ---------------------------------------------------------------- BFF
const req = (body: unknown = {}, origin = "http://localhost") =>
  new Request("http://localhost/api/solicitacoes", { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body) });
async function login(permissoes = ["pacientes.ler", "pacientes.gerenciar"]) {
  await salvarSessaoBff({ apiUrl: "http://backend.octaclin.local", tenantSlug: "sintetica", email: "s@example.test" },
    { accessToken: "sintetico", refreshToken: "sintetico", tipoToken: "Bearer", expiraEmSegundos: 3600, papel: "Professional", permissoes });
}
type Chamada = { url: string; init?: RequestInit };
async function comBackend(resposta: (c: Chamada) => Response, corpo: (chamadas: Chamada[]) => Promise<void>, flag = "true") {
  const antigo = globalThis.fetch;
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

test("BFF solicitações: flag desligada 404; sem sessão 401; Origin hostil 403; escrita exige ler E gerenciar; entrada inválida 400 sem backend", async () => {
  await comBackend(() => Response.json({}), async (chamadas) => {
    await login();
    assert.equal((await tratarListarSolicitacoes(req({}), PACIENTE)).status, 404);
    assert.equal((await tratarIniciarAnaliseSolicitacao(req({ revisao: 1 }), PACIENTE, S1)).status, 404);
    assert.equal((await tratarDecidirSolicitacao(req(decisao()), PACIENTE, S1)).status, 404);
    assert.equal(chamadas.length, 0);
  }, "false");
  await comBackend(() => Response.json({}), async (chamadas) => {
    assert.equal((await tratarListarSolicitacoes(req({}), PACIENTE)).status, 401);
    await login();
    assert.equal((await tratarDecidirSolicitacao(req(decisao(), "https://hostil.example"), PACIENTE, S1)).status, 403);
    __clearCookies();
    await login(["pacientes.ler"]);
    assert.equal((await tratarIniciarAnaliseSolicitacao(req({ revisao: 1 }), PACIENTE, S1)).status, 403);
    assert.equal((await tratarDecidirSolicitacao(req(decisao()), PACIENTE, S1)).status, 403);
    __clearCookies();
    await login();
    assert.equal((await tratarListarSolicitacoes(req({ tenantId: "x" }), PACIENTE)).status, 400);
    assert.equal((await tratarDecidirSolicitacao(req(decisao({ estadoFinal: "atendida" })), PACIENTE, S1)).status, 400);
    assert.equal((await tratarDecidirSolicitacao(req(decisao()), PACIENTE, "nao-e-uuid")).status, 400);
    assert.equal((await tratarIniciarAnaliseSolicitacao(req({ revisao: 1 }), "nao-e-uuid", S1)).status, 400);
    assert.equal(chamadas.length, 0);
  });
});

test("BFF listar: só ler; caminho exato; projeção sem canário; no-store; lista fora do contrato vira 503", async () => {
  await comBackend(() => Response.json({ itens: [aberta({ autorUsuarioId: "CANARIO" })] }), async (chamadas) => {
    await login(["pacientes.ler"]);
    const r = await tratarListarSolicitacoes(req({}), PACIENTE.toUpperCase());
    assert.equal(r.status, 200);
    const texto = await r.text();
    assert.doesNotMatch(texto, /CANARIO/);
    assert.match(r.headers.get("cache-control") ?? "", /private, no-store/);
    assert.equal(new URL(chamadas[0].url).pathname, `/pacientes/${PACIENTE}/restricoes/solicitacoes/listar`);
    assert.deepEqual(JSON.parse(String(chamadas[0].init!.body)), {});
  });
  await comBackend(() => Response.json({ itens: [aberta({ estado: "CANARIO" })] }), async () => {
    await login();
    const r = await tratarListarSolicitacoes(req({}), PACIENTE);
    assert.equal(r.status, 503);
    assert.doesNotMatch(await r.text(), /CANARIO/);
  });
});

test("BFF listar: 100 pedidos com textos longos acentuados cabem na resposta (limite próprio desta lista)", async () => {
  const longo = "ação ".repeat(800);
  const itens = Array.from({ length: 100 }, (_, i) => decidida({
    id: `${String(i).padStart(8, "0")}-2222-4222-8222-222222222222`, pedido: { itens: [{ item: "descricao", texto: longo.slice(0, 1000) }] },
    explicacaoPaciente: longo.slice(0, 4000), justificativaInterna: longo.slice(0, 4000),
  }));
  await comBackend(() => Response.json({ itens }), async () => {
    await login();
    const r = await tratarListarSolicitacoes(req({}), PACIENTE);
    assert.equal(r.status, 200);
    assert.equal((await r.json()).itens.length, 100);
  });
});

test("BFF iniciar análise e decidir: caminho e corpo exatos; resposta conferida; erro do backend nunca repassado", async () => {
  await comBackend(() => Response.json({ id: S1, revisao: 2, estado: "em_analise", autor: "CANARIO" }), async (chamadas) => {
    await login();
    const r = await tratarIniciarAnaliseSolicitacao(req({ revisao: 1 }), PACIENTE, S1.toUpperCase());
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { id: S1, revisao: 2, estado: "em_analise" });
    assert.equal(new URL(chamadas[0].url).pathname, `/pacientes/${PACIENTE}/restricoes/solicitacoes/${S1}/iniciar-analise`);
    assert.deepEqual(JSON.parse(String(chamadas[0].init!.body)), { revisao: 1 });
  });
  await comBackend(() => Response.json({ id: S1, revisao: 3, estado: "atendida" }), async (chamadas) => {
    await login();
    const r = await tratarDecidirSolicitacao(req(decisao()), PACIENTE, S1);
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { id: S1, revisao: 3, estado: "atendida" });
    assert.equal(new URL(chamadas[0].url).pathname, `/pacientes/${PACIENTE}/restricoes/solicitacoes/${S1}/decidir`);
    assert.deepEqual(JSON.parse(String(chamadas[0].init!.body)), montarDecisaoSolicitacao(decisao()));
  });
  // Resposta com outro estado (ou outra revisão) não é aceita.
  await comBackend(() => Response.json({ id: S1, revisao: 3, estado: "recusada" }), async () => {
    await login();
    assert.equal((await tratarDecidirSolicitacao(req(decisao()), PACIENTE, S1)).status, 503);
  });
  for (const status of [400, 403, 409, 500]) {
    await comBackend(() => Response.json({ message: "CANARIO" }, { status }), async () => {
      await login();
      const r = await tratarDecidirSolicitacao(req(decisao()), PACIENTE, S1);
      assert.equal(r.status, status === 500 ? 503 : status);
      assert.doesNotMatch(await r.text(), /CANARIO/);
    });
  }
});

test("UX B (NUX-01/03/07, PUX-01/02): estado atual da restrição, coerência da resposta, nomes uniformes e leitura sem permissão", () => {
  assert.equal(rotuloEstadoSolicitacao("atendida"), "Respondido com alteração");
  assert.equal(rotuloEstadoSolicitacao("parcial"), "Respondido com alteração parcial");
  assert.equal(rotuloEstadoSolicitacao("recusada"), "Respondido sem alteração");
  assert.equal(T.situacaoAtual("intolerância alimentar: Lactose", "Inativa"), "Situação atual na lista: intolerância alimentar: Lactose (Inativa).");
  assert.match(T.confiraSituacao, /corresponde ao que o paciente pediu/);
  assert.equal(T.coerenciaResposta, "Confira se a resposta combina com o que foi feito: o paciente verá o título e o texto juntos.");
  assert.equal(T.somenteLeitura, "Somente profissional com permissão clínica pode responder a estas solicitações.");
});
