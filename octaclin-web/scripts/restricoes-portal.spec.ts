import assert from "node:assert/strict";
import test from "node:test";
import {
  ERROS_RESTRICOES,
  TIPOS_DECLARACAO_PORTAL,
  TEXTOS_PORTAL_RESTRICOES,
  textoPedidoPortal,
  textoSeloPortal,
  tituloGrupoPortal,
  type ContextoPessoaPortal,
} from "../lib/textos-restricoes";
import {
  CHAVES_SELO_PORTAL,
  CHAVES_SOLICITACAO_PORTAL,
  projetarPedidosPortal,
  projetarResumoPortal,
  projetarSeletorPortal,
} from "../lib/restricoes-portal";

const propria: ContextoPessoaPortal = { representante: false, nome: "Júlia Sintética" };
const representada: ContextoPessoaPortal = { representante: true, nome: "Ana Sintética" };
const UUID_A = "11111111-1111-4111-8111-111111111111";
const UUID_B = "22222222-2222-4222-8222-222222222222";

// Termos que nunca podem chegar ao paciente (critérios 24 e 28 do contrato v3; Q11).
const PROIBIDOS = [
  /criada|em_analise|cancelada_pelo_paciente|nao_catalogado|declaracao_paciente|pendente|confirmada\b/i,
  // "escolha" também é palavra do texto aprovado ("evita por escolha"); barra-se só a forma técnica.
  /\b(clinica|preferencia|categoria_escolha|alergia_alimentar|intolerancia_alimentar|outra_restricao_clinica)\b/,
  /restricoes\.(portal|solicitacao)\./,
  /seguro|liberad|permitid/i,
  /religi/i,
  /revis[aã]o \d|revisao|tenant|uuid|409|403/i,
];

function todosOsTextos(ctx: ContextoPessoaPortal): string[] {
  const textos: string[] = [];
  for (const chave of CHAVES_SELO_PORTAL) textos.push(textoSeloPortal(chave, ctx));
  for (const chaveTexto of CHAVES_SOLICITACAO_PORTAL)
    for (const tipo of ["correcao", "remocao"] as const)
      for (const podeCancelar of [true, false]) {
        const t = textoPedidoPortal({ chaveTexto, tipo, podeCancelar }, ctx);
        textos.push(t.titulo, t.apoio ?? "");
      }
  for (const grupo of ["alergias", "intolerancias", "outras", "escolhas"] as const)
    textos.push(tituloGrupoPortal(grupo, ctx));
  for (const valor of Object.values(TEXTOS_PORTAL_RESTRICOES))
    textos.push(typeof valor === "function" ? (valor as (c: ContextoPessoaPortal, d: string) => string)(ctx, "12/09/2026") : valor);
  textos.push(...Object.values(ERROS_RESTRICOES));
  for (const t of TIPOS_DECLARACAO_PORTAL) textos.push(t.rotulo, t.ajuda);
  return textos;
}

test("toda chave do backend tem texto próprio e nenhum texto expõe estado interno ou código", () => {
  for (const ctx of [propria, representada]) {
    const textos = todosOsTextos(ctx);
    for (const texto of textos)
      for (const proibido of PROIBIDOS)
        assert.doesNotMatch(texto, proibido, `texto proibido: ${texto}`);
  }
  const estados = new Set(
    CHAVES_SOLICITACAO_PORTAL.map(
      (chaveTexto) => textoPedidoPortal({ chaveTexto, tipo: "correcao", podeCancelar: false }, propria).titulo,
    ),
  );
  assert.equal(estados.size, CHAVES_SOLICITACAO_PORTAL.length, "cada estado tem texto distinto");
});

test("textos decididos pelo proprietário (D7-a, Q11, Q-D1, Q-D2)", () => {
  assert.equal(textoSeloPortal("restricoes.portal.registrada", propria), "Restrição registrada no seu acompanhamento");
  assert.equal(
    textoSeloPortal("restricoes.portal.registrada", representada),
    "Restrição registrada no acompanhamento de Ana Sintética",
  );
  assert.equal(
    textoSeloPortal("restricoes.portal.informada_por_voce", propria),
    "Informação enviada pelo portal; ainda será conferida",
  );
  assert.equal(
    textoSeloPortal("restricoes.portal.anotada_pela_equipe", propria),
    "Anotado por quem faz seu acompanhamento; ainda será conferido",
  );
  const p = (chaveTexto: string, podeCancelar = false) =>
    textoPedidoPortal({ chaveTexto, tipo: "correcao", podeCancelar }, propria).titulo;
  assert.equal(p("restricoes.solicitacao.enviada", true), "Você pediu uma correção");
  assert.equal(p("restricoes.solicitacao.analisando", true), "Sua solicitação está sendo analisada");
  // P3-5b (PUX-01/PUX-04, aprovados em 2026-12-03): "revisada" não promete a mudança pedida; a lista fica acima dos pedidos.
  assert.equal(p("restricoes.solicitacao.atendida"), "Sua informação foi revisada e atualizada");
  assert.equal(textoPedidoPortal({ chaveTexto: "restricoes.solicitacao.atendida", tipo: "correcao", podeCancelar: false }, propria).apoio, "Veja na lista acima como ela ficou.");
  assert.equal(p("restricoes.solicitacao.parcial"), "Sua informação foi atualizada parcialmente");
  assert.equal(p("restricoes.solicitacao.recusada"), "Sua solicitação foi analisada. Sua informação continua como estava.");
  assert.match(TEXTOS_PORTAL_RESTRICOES.ultimaConfirmacao(propria, "12/09/2026"), /ainda não foram confirmados/);
});

test("'Você pediu' só para o autor com o pedido aberto; pedido alheio não é atribuído", () => {
  const alheio = textoPedidoPortal(
    { chaveTexto: "restricoes.solicitacao.enviada", tipo: "remocao", podeCancelar: false },
    representada,
  );
  assert.doesNotMatch(alheio.titulo, /Você/);
  assert.match(alheio.titulo, /outra pessoa que acompanha Ana Sintética/);
  const decidido = textoPedidoPortal(
    { chaveTexto: "restricoes.solicitacao.cancelada", tipo: "correcao", podeCancelar: false },
    propria,
  );
  assert.doesNotMatch(decidido.titulo, /Você/);
});

test("chave desconhecida falha fechado com texto neutro, sem eco da chave", () => {
  const selo = textoSeloPortal("restricoes.portal.inexistente_CANARIO", propria);
  assert.doesNotMatch(selo, /CANARIO|restricoes\./);
  const pedido = textoPedidoPortal({ chaveTexto: "x.CANARIO", tipo: "correcao", podeCancelar: true }, propria);
  assert.doesNotMatch(pedido.titulo, /CANARIO|Você/);
});

test("representante lê o nome da pessoa no lugar de 'você'", () => {
  assert.equal(tituloGrupoPortal("escolhas", propria), "Alimentos que você evita por escolha");
  assert.equal(tituloGrupoPortal("escolhas", representada), "Alimentos que Ana Sintética evita por escolha");
});

const itemBackend = (sobrescrever: Record<string, unknown> = {}) => ({
  id: UUID_A,
  selo: "restricoes.portal.registrada",
  natureza: "clinica",
  subtipoClinico: "alergia_alimentar",
  alvo: { tipo: "nao_catalogado" },
  alvoDeclarado: "Amendoim",
  gravidade: "leve",
  observacao: "CANARIO_OBSERVACAO",
  justificativa: "CANARIO_JUSTIFICATIVA",
  revisao: 7,
  origem: "profissional",
  autor: "CANARIO_AUTOR",
  ...sobrescrever,
});

test("resumo do portal: só id, grupo, alimento e selo; nunca gravidade, observação, autor, revisão ou origem", () => {
  const r = projetarResumoPortal({
    restricoes: [
      itemBackend(),
      itemBackend({ id: UUID_B, natureza: "escolha", subtipoClinico: undefined, alvo: { tipo: "categoria_escolha", id: "carne.vermelha" }, alvoDeclarado: undefined, selo: "restricoes.portal.informada_por_voce" }),
    ],
    ultimaConfirmacaoEm: "2026-09-12T10:00:00.000Z",
    tenantId: "CANARIO_TENANT",
  });
  assert.ok(r);
  assert.deepEqual(Object.keys(r!).sort(), ["envioDisponivel", "itens", "ultimaConfirmacaoEm"]);
  assert.deepEqual(r!.itens[0], { id: UUID_A, grupo: "alergias", alimento: "Amendoim", chaveSelo: "restricoes.portal.registrada" });
  assert.equal(r!.itens[1].grupo, "escolhas");
  assert.doesNotMatch(r!.itens[1].alimento, /carne\.vermelha/);
  const serializado = JSON.stringify(r);
  for (const proibido of ["CANARIO", "leve", "gravidade", "revisao", "origem", "clinica", "alergia_alimentar", "carne.vermelha"])
    assert.ok(!serializado.includes(proibido), `vazou ${proibido}`);
});

test("resumo do portal: formato inválido falha fechado (null), item inválido é descartado só se o id for inválido", () => {
  assert.equal(projetarResumoPortal(null), null);
  assert.equal(projetarResumoPortal({ restricoes: "x" }), null);
  const r = projetarResumoPortal({ restricoes: [itemBackend({ id: "../x" }), itemBackend({ selo: "restricoes.portal.CANARIO" })] });
  assert.ok(r);
  assert.equal(r!.itens.length, 1);
  assert.equal(r!.itens[0].chaveSelo, "desconhecido");
  assert.equal(r!.ultimaConfirmacaoEm, undefined);
});

test("pedidos do portal: allowlist, explicação só quando decidido, chave desconhecida neutra", () => {
  const r = projetarPedidosPortal({
    itens: [
      { id: UUID_A, tipo: "correcao", chaveTexto: "restricoes.solicitacao.atendida", criadoEm: "2026-11-01T10:00:00.000Z", decididoEm: "2026-11-02T10:00:00.000Z", explicacao: "Atualizamos o registro.", podeCancelar: false, justificativaInterna: "CANARIO_INTERNA", estado: "atendida", desfecho: { alterados: [] } },
      { id: UUID_B, tipo: "remocao", chaveTexto: "restricoes.solicitacao.enviada", criadoEm: "2026-11-03T10:00:00.000Z", explicacao: "CANARIO_SEM_DECISAO", podeCancelar: true },
    ],
    maisAntigos: true,
  });
  assert.ok(r);
  assert.equal(r!.maisAntigos, true);
  assert.deepEqual(Object.keys(r!.itens[0]).sort(), ["chaveTexto", "criadoEm", "decididoEm", "explicacao", "id", "podeCancelar", "tipo"]);
  assert.equal(r!.itens[1].explicacao, undefined);
  assert.ok(!JSON.stringify(r).includes("CANARIO"));
  assert.equal(projetarPedidosPortal({ itens: {} }), null);
});

test("seletor do portal: só pacienteId, via e nome; corta e avisa acima de 101", () => {
  const itens = Array.from({ length: 101 }, (_, i) => ({
    pacienteId: `${String(i).padStart(8, "0")}-1111-4111-8111-111111111111`,
    via: i === 0 ? "propria" : "representante",
    nome: `Pessoa ${i}`,
    cpf: "CANARIO_CPF",
  }));
  const r = projetarSeletorPortal({ itens });
  assert.ok(r);
  assert.equal(r!.itens.length, 101);
  assert.equal(r!.noLimite, true);
  assert.deepEqual(Object.keys(r!.itens[0]).sort(), ["nome", "pacienteId", "via"]);
  assert.ok(!JSON.stringify(r).includes("CANARIO"));
  assert.equal(projetarSeletorPortal({ itens: [{ pacienteId: UUID_A, via: "outra", nome: "x" }] })!.itens.length, 0);
});

// ---------------------------------------------------------------------------------------------------------------
// P3-2: escrita do portal. O navegador manda só a escolha simples; o BFF monta o conteúdo do contrato.
import {
  montarDeclaracaoPortal,
  montarPedidoPortal,
  projetarDeclaracaoPortal,
  projetarPedidoUnicoPortal,
} from "../lib/restricoes-portal";

const CHAVE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

test("declaração: cada tipo vira o conteúdo do contrato, sem gravidade nem observação", () => {
  const esperado: Record<string, Record<string, unknown>> = {
    alergia: { natureza: "clinica", subtipoClinico: "alergia_alimentar" },
    intolerancia: { natureza: "clinica", subtipoClinico: "intolerancia_alimentar" },
    outra: { natureza: "clinica", subtipoClinico: "doenca_ou_condicao_com_restricao" },
    // NUX-24 (backend na #559): "Não sei dizer" leva a marca fechada para a equipe ver "Tipo não informado pelo paciente".
    nao_sei: { natureza: "clinica", subtipoClinico: "outra_restricao_clinica", classificacaoPeloPaciente: "nao_sabe" },
    escolha: { natureza: "escolha" },
  };
  for (const [tipo, parte] of Object.entries(esperado)) {
    const r = montarDeclaracaoPortal({ chaveCriacao: CHAVE, tipo, alimento: "  Amendoim  " });
    assert.deepEqual(r, {
      chaveCriacao: CHAVE,
      conteudo: { schemaVersao: 1, ...parte, alvo: { tipo: "nao_catalogado" }, alvoDeclarado: "Amendoim" },
    }, tipo);
  }
});

test("declaração: entrada fora do formato é recusada (null)", () => {
  const base = { chaveCriacao: CHAVE, tipo: "alergia", alimento: "Amendoim" };
  for (const ruim of [
    { ...base, tipo: "preferencia" },
    { ...base, chaveCriacao: "x" },
    { ...base, alimento: "" },
    { ...base, alimento: "   " },
    { ...base, alimento: "a".repeat(201) },
    { ...base, alimento: "linha\nquebrada" },
    { ...base, gravidade: "leve" },
    { ...base, observacao: "x" },
    { ...base, tenantId: "x" },
    null,
    [],
  ])
    assert.equal(montarDeclaracaoPortal(ruim), null, JSON.stringify(ruim));
});

test("pedido: correção ou remoção com um item de texto; recusa o resto", () => {
  const base = { chaveCriacao: CHAVE, tipo: "correcao", restricaoId: UUID_A, texto: "Não sou alérgica.\nFiz exame." };
  assert.deepEqual(montarPedidoPortal(base), {
    chaveCriacao: CHAVE,
    tipo: "correcao",
    restricaoId: UUID_A,
    itens: [{ item: "descricao", texto: "Não sou alérgica.\nFiz exame." }],
  });
  assert.equal(montarPedidoPortal({ ...base, tipo: "remocao" })!.tipo, "remocao");
  for (const ruim of [
    { ...base, tipo: "inclusao" },
    { ...base, restricaoId: "../x" },
    { ...base, texto: "" },
    { ...base, texto: "a".repeat(1001) },
    { ...base, itens: [] },
    { ...base, pacienteId: UUID_B },
  ])
    assert.equal(montarPedidoPortal(ruim), null, JSON.stringify(ruim));
});

test("respostas da escrita: declaração devolve só id e selo; pedido único passa pela mesma allowlist", () => {
  assert.deepEqual(projetarDeclaracaoPortal({ id: UUID_A, selo: "restricoes.portal.informada_por_voce", revisao: 1, desfecho: "CANARIO" }), {
    id: UUID_A,
    chaveSelo: "restricoes.portal.informada_por_voce",
  });
  assert.equal(projetarDeclaracaoPortal({ id: "x" }), null);
  const p = projetarPedidoUnicoPortal({ id: UUID_B, tipo: "correcao", chaveTexto: "restricoes.solicitacao.enviada", criadoEm: "2026-11-18T10:00:00.000Z", podeCancelar: true, justificativaInterna: "CANARIO" });
  assert.deepEqual(p, { id: UUID_B, tipo: "correcao", chaveTexto: "restricoes.solicitacao.enviada", criadoEm: "2026-11-18T10:00:00.000Z", podeCancelar: true });
  assert.equal(projetarPedidoUnicoPortal({ itens: [] }), null);
});

test("pedidos de inclusão não somem da lista (achado da revisão R4)", () => {
  const r = projetarPedidosPortal({ itens: [{ id: UUID_A, tipo: "inclusao", chaveTexto: "restricoes.solicitacao.enviada", criadoEm: "2026-11-18T10:00:00.000Z", podeCancelar: false }], maisAntigos: false });
  assert.equal(r!.itens.length, 1);
  assert.match(textoPedidoPortal(r!.itens[0], propria).titulo, /inclusão/);
});

test("com o pedido disponível, a abertura volta ao texto aprovado (P3-2)", () => {
  assert.match(TEXTOS_PORTAL_RESTRICOES.abertura(propria), /Solicite uma correção se alguma informação estiver desatualizada\./);
});

test("NUX-27: aviso de urgência com o 192 e o nome da pessoa para representante", () => {
  assert.match(TEXTOS_PORTAL_RESTRICOES.urgencia(propria), /você tiver uma reação forte agora.*192 \(SAMU\)/);
  assert.match(TEXTOS_PORTAL_RESTRICOES.urgencia(representada), /Ana Sintética tiver uma reação forte agora/);
});

test("PUX-03 (decisão de 2026-11-20): registrar uma restrição não muda o plano automaticamente, com variante do responsável", () => {
  assert.equal(TEXTOS_PORTAL_RESTRICOES.planoNaoMuda(propria),
    "Registrar uma restrição aqui não muda seu plano alimentar automaticamente. Se algo mudou, fale com quem faz seu acompanhamento.");
  assert.equal(TEXTOS_PORTAL_RESTRICOES.planoNaoMuda(representada),
    "Registrar uma restrição aqui não muda o plano alimentar de Ana Sintética automaticamente. Se algo mudou, fale com quem faz o acompanhamento.");
});

test("PUX-01/05: selo neutro de informação revisada, com variante do responsável, sem motivo nem termo interno", () => {
  assert.equal(textoSeloPortal("restricoes.portal.revisada", propria),
    "Revisada por quem faz seu acompanhamento. Se tiver dúvida, converse na próxima consulta.");
  assert.equal(textoSeloPortal("restricoes.portal.revisada", representada),
    "Revisada por quem faz o acompanhamento de Ana Sintética. Se tiver dúvida, converse na próxima consulta.");
  assert.ok((CHAVES_SELO_PORTAL as readonly string[]).includes("restricoes.portal.revisada"));
  const r = projetarResumoPortal({ restricoes: [itemBackend({ selo: "restricoes.portal.revisada" })] });
  assert.equal(r!.itens[0].chaveSelo, "restricoes.portal.revisada");
});

// P3-5c (PUX-01 parte 2, aprovado em 2026-12-03): a resposta mostra como a restrição pedida está agora.
test("pedido decidido guarda a restrição referida; aberto com ela ou id malformado é descartado", () => {
  const decidido = { id: UUID_A, tipo: "correcao", chaveTexto: "restricoes.solicitacao.atendida", criadoEm: "2026-11-01T10:00:00.000Z",
    decididoEm: "2026-11-02T10:00:00.000Z", explicacao: "Atualizamos o registro.", podeCancelar: false };
  const r = projetarPedidosPortal({
    itens: [
      { ...decidido, restricaoId: UUID_B },
      { ...decidido, id: "33333333-3333-4333-8333-333333333333", restricaoId: "CANARIO_ID" },
      { id: "44444444-4444-4444-8444-444444444444", tipo: "remocao", chaveTexto: "restricoes.solicitacao.enviada", criadoEm: "2026-11-03T10:00:00.000Z", podeCancelar: true, restricaoId: UUID_B },
      { ...decidido, id: "55555555-5555-4555-8555-555555555555" },
    ],
    maisAntigos: false,
  });
  assert.ok(r);
  assert.deepEqual(r!.itens.map((p) => [p.id, p.restricaoId]), [[UUID_A, UUID_B], ["55555555-5555-4555-8555-555555555555", undefined]]);
  assert.ok(!JSON.stringify(r).includes("CANARIO"));
});

test("textos de como a restrição está hoje, para a própria pessoa e para quem representa", () => {
  assert.equal(TEXTOS_PORTAL_RESTRICOES.hojeNaLista(propria, "Lactose"), "Hoje na sua lista: Lactose");
  assert.equal(TEXTOS_PORTAL_RESTRICOES.hojeNaLista(representada, "Lactose"), "Hoje na lista de Ana Sintética: Lactose");
  assert.equal(TEXTOS_PORTAL_RESTRICOES.naoApareceMais(propria), "Esta informação não aparece mais na sua lista. A resposta acima explica o que foi feito.");
  assert.equal(TEXTOS_PORTAL_RESTRICOES.naoApareceMais(representada), "Esta informação não aparece mais na lista de Ana Sintética. A resposta acima explica o que foi feito.");
  assert.equal(TEXTOS_PORTAL_RESTRICOES.itemSemNome, "um item da lista");
});

test("R4 P3-5c (BAIXA-2): ids do resumo e do pedido saem na mesma caixa, para a ligação não depender da grafia", () => {
  const maiusculo = "ABCDEF01-2345-4678-89AB-CDEF01234567";
  const resumo = projetarResumoPortal({ restricoes: [itemBackend({ id: maiusculo })] });
  const pedidos = projetarPedidosPortal({ itens: [{ id: UUID_A, tipo: "correcao", chaveTexto: "restricoes.solicitacao.recusada", criadoEm: "2026-11-01T10:00:00.000Z",
    decididoEm: "2026-11-02T10:00:00.000Z", explicacao: "Mantivemos.", podeCancelar: false, restricaoId: maiusculo }], maisAntigos: false });
  assert.equal(resumo!.itens[0].id, pedidos!.itens[0].restricaoId);
});

// P3-11 (NUX-B2): o envio pelo portal só é oferecido quando o backend diz que há quem confira. Sem o campo booleano
// (versão misturada ou resposta estranha), a escrita fica escondida e a leitura continua: falha fechado para escrever.
test("P3-11: envioDisponivel só é true com o booleano true; qualquer outra coisa vira false, sem motivo", () => {
  const com = projetarResumoPortal({ restricoes: [itemBackend()], envioDisponivel: true, motivo: "CANARIO_MOTIVO" });
  assert.equal(com!.envioDisponivel, true);
  assert.ok(!JSON.stringify(com).includes("CANARIO"));
  assert.deepEqual(Object.keys(com!).sort(), ["envioDisponivel", "itens"]);
  for (const valor of [false, undefined, "true", 1, null, {}]) {
    const r = projetarResumoPortal({ restricoes: [], envioDisponivel: valor });
    assert.ok(r, `resumo legível com ${String(valor)}`);
    assert.equal(r!.envioDisponivel, false, `com ${String(valor)}`);
  }
});

// P3-11 (NUX-B2; UX A: PUX-A1/NUX-A1, PUX-A2/NUX-A2, PUX-A3, NUX-A4/PUX-A5). Textos aprovados pelo proprietário em 2026-12-03
// ("o quanto antes" segue sujeito à validação clínica, ATV-1/ATV-7). Nunca citam permissão, clínica, profissional ou configuração.
test("P3-11: aviso de envio indisponível, nota dos pendentes e falha de envio, sem motivo interno", () => {
  // UX B (PUX-B1/NUX-B1): "por esta área", e não "por aqui", porque o link leva às mensagens, que são lidas.
  assert.equal(TEXTOS_PORTAL_RESTRICOES.envioIndisponivel(propria),
    "No momento, não é possível enviar informações por esta área. Para informar uma restrição ou pedir uma correção, escreva para quem faz seu acompanhamento ou fale na próxima conversa. Se for uma alergia ou reação nova, escreva o quanto antes, sem esperar a próxima conversa.");
  assert.equal(TEXTOS_PORTAL_RESTRICOES.envioIndisponivel(representada),
    "No momento, não é possível enviar informações sobre Ana Sintética por esta área. Para informar uma restrição ou pedir uma correção, escreva para quem faz o acompanhamento de Ana Sintética ou fale na próxima conversa. Se for uma alergia ou reação nova, escreva o quanto antes, sem esperar a próxima conversa.");
  // PUX-B3/NUX-B4: factual, sem "pode".
  assert.equal(TEXTOS_PORTAL_RESTRICOES.podeNaoSerConferido(propria), "Ainda não foi conferido. Para ter certeza, confirme com quem faz seu acompanhamento.");
  assert.equal(TEXTOS_PORTAL_RESTRICOES.podeNaoSerConferido(representada), "Ainda não foi conferido. Para ter certeza, confirme com quem faz o acompanhamento de Ana Sintética.");
  // PUX-B5/NUX-B5: avisa que atualizar apaga o texto e diz para onde levar.
  assert.equal(TEXTOS_PORTAL_RESTRICOES.envioMudou,
    "Não foi possível enviar. O que você escreveu continua abaixo. Se quiser guardar, copie antes de atualizar a página, porque ao atualizar o texto some, e envie para quem faz seu acompanhamento. Depois, atualize a página para ver a situação atual.");
  const todos = [TEXTOS_PORTAL_RESTRICOES.envioIndisponivel(propria), TEXTOS_PORTAL_RESTRICOES.envioIndisponivel(representada),
    TEXTOS_PORTAL_RESTRICOES.podeNaoSerConferido(propria), TEXTOS_PORTAL_RESTRICOES.envioMudou].join(" ");
  assert.doesNotMatch(todos, /permiss|concess|configura|clínica|profissional|nutricionista|restricoes\.|seguro|liberad|por aqui/i);
});
