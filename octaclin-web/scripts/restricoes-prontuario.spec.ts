import assert from "node:assert/strict";
import test from "node:test";
import {
  montarConfirmacaoRestricao,
  montarRegistroProntuario,
  montarRejeicaoRestricao,
  projetarAcaoRestricao,
  projetarAvaliacaoInicial,
  projetarAvaliacaoProntuario,
  projetarListaProntuario,
  projetarRegistroProntuario,
  resumirRestricoesPlano,
  separarRestricoesProntuario,
} from "../lib/restricoes-prontuario";
import {
  TEXTOS_RESTRICOES_PLANO as TP,
  TEXTOS_RESTRICOES_PRONTUARIO as T,
  rotuloEstadoRestricao,
  rotuloGravidade,
  rotuloOrigem,
  rotuloTipoRestricao,
  textoSituacaoAvaliacao,
} from "../lib/textos-restricoes-prontuario";

/** FOOD06 P3-3: aba "Restrições" do prontuário. Dados sintéticos; canários provam o que nunca passa. */
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const CHAVE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ISO = "2026-11-10T10:00:00.000Z";

const item = (sobre: Record<string, unknown> = {}) => ({
  id: A, revisao: 2, origem: "profissional", estado: "ativa", confirmacao: "pendente", criadoEm: ISO,
  conteudo: { schemaVersao: 1, natureza: "clinica", subtipoClinico: "alergia_alimentar", alvo: { tipo: "nao_catalogado" },
    alvoDeclarado: "Amendoim", gravidade: "grave", observacao: "Observação sintética" },
  ...sobre,
});

test("lista: allowlist do item e do conteúdo; escopo obrigatório; item inválido derruba a lista (falha fechado)", () => {
  const r = projetarListaProntuario({ escopo: "completo", itens: [item({ autor: "CANARIO", conteudo: { ...item().conteudo, extra: "CANARIO" } })], tenantId: "CANARIO" });
  assert.ok(r);
  assert.deepEqual(Object.keys(r!).sort(), ["escopo", "itens"]);
  assert.deepEqual(Object.keys(r!.itens[0]).sort(), ["confirmacao", "conteudo", "criadoEm", "estado", "id", "origem", "revisao"]);
  assert.deepEqual(Object.keys(r!.itens[0].conteudo).sort(), ["alvo", "alvoDeclarado", "gravidade", "natureza", "observacao", "subtipoClinico"]);
  assert.ok(!JSON.stringify(r).includes("CANARIO"));
  assert.equal(projetarListaProntuario({ escopo: "outro", itens: [] }), null);
  assert.equal(projetarListaProntuario({ escopo: "autoria", itens: [item({ id: "x" })] }), null);
  assert.equal(projetarListaProntuario({ escopo: "autoria", itens: [item({ estado: "CANARIO" })] }), null);
  assert.equal(projetarListaProntuario({ escopo: "autoria", itens: [item({ revisao: 0 })] }), null);
  assert.deepEqual(projetarListaProntuario({ escopo: "autoria", itens: [] }), { escopo: "autoria", itens: [] });
  // NUX-24: a marca do paciente passa só com o valor fechado.
  const marcado = projetarListaProntuario({ escopo: "completo", itens: [item({ origem: "declaracao_paciente", conteudo: {
    schemaVersao: 1, natureza: "clinica", subtipoClinico: "outra_restricao_clinica", alvo: { tipo: "nao_catalogado" }, alvoDeclarado: "Leite",
    classificacaoPeloPaciente: "nao_sabe" } })] });
  assert.equal(marcado!.itens[0].conteudo.classificacaoPeloPaciente, "nao_sabe");
  assert.equal(projetarListaProntuario({ escopo: "completo", itens: [item({ conteudo: { ...item().conteudo, classificacaoPeloPaciente: "CANARIO" } })] }), null);
});

test("separação: pendentes primeiro, depois confirmadas, em reavaliação, e recolhidas (inativas e rejeitadas)", () => {
  const lista = [
    item({ id: "a", estado: "ativa", confirmacao: "confirmada" }),
    item({ id: "b", estado: "inativa", confirmacao: "confirmada" }),
    item({ id: "c", estado: "ativa", confirmacao: "pendente" }),
    item({ id: "d", estado: "em_reavaliacao", confirmacao: "confirmada" }),
    item({ id: "e", estado: "ativa", confirmacao: "rejeitada" }),
  ] as never;
  const s = separarRestricoesProntuario(lista);
  assert.deepEqual(s.pendentes.map((i) => i.id), ["c"]);
  assert.deepEqual(s.confirmadas.map((i) => i.id), ["a"]);
  assert.deepEqual(s.emReavaliacao.map((i) => i.id), ["d"]);
  assert.deepEqual(s.recolhidas.map((i) => i.id).sort(), ["b", "e"]);
});

test("avaliação: null é válida; vencimento coerente com a situação; quem confirmou nunca passa", () => {
  assert.deepEqual(projetarAvaliacaoProntuario({ avaliacao: null }), { avaliacao: null });
  const a = { id: A, revisao: 3, situacao: "restricoes_registradas", confirmadoEm: ISO, venceEm: "2027-05-09T10:00:00.000Z", confirmadoPor: "CANARIO" };
  assert.deepEqual(projetarAvaliacaoProntuario({ avaliacao: a }), { avaliacao: { id: A, revisao: 3, situacao: "restricoes_registradas", confirmadoEm: ISO, venceEm: "2027-05-09T10:00:00.000Z", ultimaReconfirmacaoGeral: null } });
  assert.equal(projetarAvaliacaoProntuario({ avaliacao: { ...a, situacao: "CANARIO" } }), null);
  assert.equal(projetarAvaliacaoProntuario({}), null);
  assert.deepEqual(projetarAvaliacaoInicial({ id: A, revisao: 1, situacao: "nao_informado", x: "CANARIO" }), { id: A, revisao: 1, situacao: "nao_informado" });
  assert.equal(projetarAvaliacaoInicial({ id: A, revisao: 0, situacao: "nao_informado" }), null);
});

test("registro: tipo simples vira o conteúdo do contrato; gravidade padrão explícita em clínica; nunca em escolha", () => {
  const base = { chaveCriacao: CHAVE, tipo: "alergia", alimento: "  Amendoim ", gravidade: "", observacao: "" };
  assert.deepEqual(montarRegistroProntuario(base), { chaveCriacao: CHAVE, conteudo: { schemaVersao: 1, natureza: "clinica",
    subtipoClinico: "alergia_alimentar", alvo: { tipo: "nao_catalogado" }, alvoDeclarado: "Amendoim", gravidade: "nao_informada" } });
  assert.deepEqual(montarRegistroProntuario({ ...base, tipo: "condicao", gravidade: "grave", observacao: "linha 1\nlinha 2" })!.conteudo,
    { schemaVersao: 1, natureza: "clinica", subtipoClinico: "doenca_ou_condicao_com_restricao", alvo: { tipo: "nao_catalogado" },
      alvoDeclarado: "Amendoim", gravidade: "grave", observacao: "linha 1 linha 2" });
  assert.deepEqual(montarRegistroProntuario({ ...base, tipo: "escolha", gravidade: "" })!.conteudo,
    { schemaVersao: 1, natureza: "escolha", alvo: { tipo: "nao_catalogado" }, alvoDeclarado: "Amendoim" });
  for (const ruim of [
    { ...base, tipo: "preferencia" }, { ...base, chaveCriacao: "x" }, { ...base, alimento: " " }, { ...base, alimento: "a".repeat(201) },
    { ...base, gravidade: "CANARIO" }, { ...base, tipo: "escolha", gravidade: "grave" }, { ...base, observacao: "a".repeat(1001) },
    { ...base, tenantId: B }, { ...base, classificacaoPeloPaciente: "nao_sabe" },
  ]) assert.equal(montarRegistroProntuario(ruim), null, JSON.stringify(ruim).slice(0, 80));
});

test("confirmar e rejeitar: corpo exato com revisão; justificativa obrigatória e limitada", () => {
  assert.deepEqual(montarConfirmacaoRestricao({ revisao: 2 }), { revisao: 2 });
  for (const ruim of [{}, { revisao: 0 }, { revisao: 1.5 }, { revisao: "2" }, { revisao: 2, x: 1 }]) assert.equal(montarConfirmacaoRestricao(ruim), null);
  assert.deepEqual(montarRejeicaoRestricao({ revisao: 2, justificativa: " Registro feito no paciente errado.\nConferido. " }),
    { revisao: 2, justificativa: "Registro feito no paciente errado.\nConferido." });
  for (const ruim of [{ revisao: 2, justificativa: " " }, { revisao: 2, justificativa: "a".repeat(4001) }, { revisao: 2 }, { revisao: 2, justificativa: "ok", motivo: "x" }])
    assert.equal(montarRejeicaoRestricao(ruim), null);
});

test("respostas de ação: id e revisão conferidos; registro com allowlist", () => {
  assert.deepEqual(projetarAcaoRestricao({ id: A, revisao: 3, confirmacao: "confirmada", x: "CANARIO" }, A, 2, "confirmada"), { id: A, revisao: 3, confirmacao: "confirmada" });
  assert.equal(projetarAcaoRestricao({ id: B, revisao: 3, confirmacao: "confirmada" }, A, 2, "confirmada"), null);
  assert.equal(projetarAcaoRestricao({ id: A, revisao: 5, confirmacao: "confirmada" }, A, 2, "confirmada"), null);
  assert.deepEqual(projetarRegistroProntuario({ id: A, revisao: 1, estado: "ativa", confirmacao: "pendente", chaveCriacao: "CANARIO" }),
    { id: A, revisao: 1, estado: "ativa", confirmacao: "pendente" });
  assert.equal(projetarRegistroProntuario({ id: A, revisao: 1, estado: "x", confirmacao: "pendente" }), null);
});

test("textos: rótulos humanos para cada valor, sem termo técnico; desconhecido neutro; aviso de que não há alerta automático", () => {
  for (const [natureza, subtipo] of [["clinica", "alergia_alimentar"], ["clinica", "intolerancia_alimentar"], ["clinica", "doenca_ou_condicao_com_restricao"],
    ["clinica", "outra_restricao_clinica"], ["escolha", undefined]] as const) assert.doesNotMatch(rotuloTipoRestricao(natureza, subtipo), /_/);
  for (const g of ["leve", "moderada", "grave", "nao_informada", undefined]) assert.doesNotMatch(rotuloGravidade(g), /_/);
  for (const o of ["profissional", "colaborador", "declaracao_paciente", "questionario_legado", "CANARIO"]) assert.doesNotMatch(rotuloOrigem(o), /_|CANARIO/);
  for (const [e, c] of [["ativa", "pendente"], ["ativa", "confirmada"], ["em_reavaliacao", "confirmada"], ["inativa", "confirmada"], ["ativa", "rejeitada"]])
    assert.doesNotMatch(rotuloEstadoRestricao(e, c), /_/);
  assert.equal(rotuloTipoRestricao("CANARIO" as never, undefined), "Tipo não reconhecido");
  assert.match(T.avisoSemAlerta, /não geram alerta automático/);
  assert.match(T.vazioAutoria, /Outros registros podem existir/);
  assert.match(textoSituacaoAvaliacao({ situacao: "restricoes_registradas", confirmadoEm: ISO, venceEm: "2027-05-09T10:00:00.000Z" }), /09\/05\/2027/);
  assert.doesNotMatch(textoSituacaoAvaliacao({ situacao: "nao_informado", confirmadoEm: null, venceEm: null }), /_/);
  const todos = Object.values(T).map((v) => (typeof v === "function" ? (v as (a: string, b?: string) => string)("x", "y") : v));
  for (const t of todos) assert.doesNotMatch(t, /uuid|tenant|revis[aã]o \d|409|403|nao_catalogado|declaracao_paciente|seguro|liberad/i, t);
});

test("R4 (BAIXA): conteúdo espelha as invariantes do backend; preferência é aceita mas nunca mostrada", () => {
  const base = item().conteudo;
  for (const ruim of [
    { ...base, alvoDeclarado: undefined },                                   // não catalogado sem texto
    { ...base, alvo: { tipo: "alergeno", id: "alergeno.x" } },              // catalogado com texto declarado
    { natureza: "escolha", alvo: { tipo: "nao_catalogado" }, alvoDeclarado: "x", gravidade: "leve" }, // gravidade em escolha
    { natureza: "clinica", subtipoClinico: "alergia_alimentar", alvo: { tipo: "categoria_escolha", id: "c.x" } }, // categoria fora de escolha
  ]) assert.equal(projetarListaProntuario({ escopo: "completo", itens: [item({ conteudo: ruim })] }), null, JSON.stringify(ruim));
  const pref = projetarListaProntuario({ escopo: "completo", itens: [item({ conteudo: { natureza: "preferencia", alvo: { tipo: "alimento", id: "a.x" } } })] });
  assert.ok(pref, "preferência não derruba a lista");
  const s = separarRestricoesProntuario(pref!.itens);
  assert.equal([...s.pendentes, ...s.confirmadas, ...s.emReavaliacao, ...s.recolhidas].length, 0);
});

test("C-01 (UX C final da P3): o aviso da rejeição descreve o que o portal mostra (30 dias como Revisada)", () => {
  // O portal mostra a rejeitada por 30 dias com o selo "Revisada" (projecao-portal-restricoes.ts, PUX-01/05 de 2026-11-20).
  assert.equal(
    T.avisoRejeicaoPaciente,
    'O paciente não é avisado automaticamente. No portal, ele verá esta informação por 30 dias como "Revisada", sem a sua justificativa. Combine como avisá-lo.',
  );
  assert.doesNotMatch(T.avisoRejeicaoPaciente, /deixa de aparecer/);
});

// FOOD06 P4-1 (NUX-C6): bloco só de leitura no editor do plano. Mesma leitura e mesma separação da aba.
test("P4-1: resumo do plano conta igual à aba, ordena por gravidade e situação, nunca corta grave, limita a 5 e nunca lista o que espera conferência", () => {
  // IDs sintéticos em UUID (a projeção derruba a lista com id fora do formato); o nome do item fica em `alvoDeclarado`.
  let n = 0;
  const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
  const c = (nome: string, gravidade: string, sobre: Record<string, unknown> = {}) =>
    item({ id: uuid(), confirmacao: "confirmada", conteudo: { ...item().conteudo, alvoDeclarado: nome, gravidade }, ...sobre });
  const itens = [
    c("leve1", "leve"),
    c("reav-grave", "grave", { estado: "em_reavaliacao" }),
    c("grave1", "grave"),
    c("moderada1", "moderada"),
    c("sem-gravidade", "nao_informada"),
    c("grave2", "grave"),
    item({ id: uuid() }),
    item({ id: uuid(), origem: "declaracao_paciente" }),
    c("inativa", "grave", { estado: "inativa" }),
    c("rejeitada", "grave", { confirmacao: "rejeitada" }),
    item({ id: uuid(), confirmacao: "confirmada", conteudo: { schemaVersao: 1, natureza: "preferencia", alvo: { tipo: "nao_catalogado" }, alvoDeclarado: "Coentro" } }),
  ];
  const lista = projetarListaProntuario({ escopo: "completo", itens })!;
  const r = resumirRestricoesPlano(lista);
  const aba = separarRestricoesProntuario(lista.itens);
  assert.equal(r.paraConferir, aba.pendentes.length);
  assert.equal(r.paraConferir, 2);
  assert.equal(r.linhas.length + r.restantes, aba.confirmadas.length + aba.emReavaliacao.length);
  // NUX-B1: gravidade antes da situação; graves nunca ficam de fora; o resto completa até 5.
  assert.deepEqual(r.linhas.map((i) => i.conteudo.alvoDeclarado), ["grave1", "grave2", "reav-grave", "moderada1", "leve1"]);
  assert.equal(r.restantes, 1);
  assert.ok(r.linhas.every((i) => i.confirmacao !== "pendente" && i.estado !== "inativa" && i.conteudo.natureza !== "preferencia"));
  assert.equal(r.vazio, false);
  assert.equal(r.escopo, "completo");
  const todas = resumirRestricoesPlano(lista, 99).linhas.map((i) => i.conteudo.alvoDeclarado);
  assert.equal(todas.at(-1), "sem-gravidade");
  // Mais graves que o limite: todas as graves aparecem; só as não graves ficam em "restantes".
  const graves = projetarListaProntuario({ escopo: "completo", itens: [c("leve", "leve"), ...Array.from({ length: 6 }, (_, k) => c(`g${k}`, "grave", k === 5 ? { estado: "em_reavaliacao" } : {}))] })!;
  const rg = resumirRestricoesPlano(graves);
  assert.deepEqual(rg.linhas.map((i) => i.conteudo.alvoDeclarado), ["g0", "g1", "g2", "g3", "g4", "g5"]);
  assert.equal(rg.restantes, 1);
});

test("P4-1: vazio só quando a aba também não mostra nada; só recolhidas ou só para conferir não é vazio", () => {
  const vazio = resumirRestricoesPlano({ escopo: "completo", itens: [] });
  assert.deepEqual([vazio.vazio, vazio.linhas.length, vazio.restantes, vazio.paraConferir], [true, 0, 0, 0]);
  const soPendente = resumirRestricoesPlano(projetarListaProntuario({ escopo: "completo", itens: [item()] })!);
  assert.deepEqual([soPendente.vazio, soPendente.linhas.length, soPendente.paraConferir], [false, 0, 1]);
  const soInativa = resumirRestricoesPlano(projetarListaProntuario({ escopo: "autoria", itens: [item({ estado: "inativa" })] })!);
  assert.deepEqual([soInativa.vazio, soInativa.linhas.length, soInativa.paraConferir, soInativa.escopo], [false, 0, 0, "autoria"]);
});

test("P4-1: textos do bloco no editor sem promessa de conferência automática", () => {
  assert.equal(TP.titulo, "Restrições alimentares");
  assert.equal(TP.abrir, "Abrir restrições");
  assert.equal(TP.paraConferir(1), "1 informação para conferir. Ela não aparece nesta lista.");
  assert.equal(TP.paraConferir(3), "3 informações para conferir. Elas não aparecem nesta lista.");
  assert.equal(TP.mais(1), "E mais 1 restrição, não grave.");
  assert.equal(TP.mais(4), "E mais 4 restrições, nenhuma grave.");
  assert.equal(TP.semAtivas, "Ainda não há restrições confirmadas ou em reavaliação.");
  assert.equal(TP.carregando, "Carregando restrições…");
  assert.equal(TP.vazioAutoria, "Você não registrou restrições para este paciente. Pode haver registros de outros profissionais que você não vê.");
  assert.equal(TP.falha, "Não foi possível carregar as restrições agora. Confira a aba Restrições antes de prescrever.");
  const todos = [TP.titulo, TP.abrir, TP.carregando, TP.paraConferir(2), TP.mais(2), TP.semAtivas, TP.vazioAutoria, TP.falha].join(" ");
  assert.doesNotMatch(todos, /compat[ií]vel|\bok\b|verificad|seguro|liberad/i);
});
