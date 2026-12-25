import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  listarDegradacoesAceitas,
  listarProblemas,
  monitorarProducao,
  validarBaseUrl,
  validarHealthDetalhado,
  validarHealthPronto,
} from "./monitor-producao.mjs";

const pronto = {
  status: "ok",
  checks: { banco: { status: "ok" }, migracoes: { status: "ok" } },
};
const detalhado = {
  status: "ok",
  checks: Object.fromEntries(
    [
      "backend",
      "banco",
      "migracoes",
      "redis",
      "email",
      "whatsapp",
      "googleCalendar",
    ].map((nome) => [nome, { status: "ok" }]),
  ),
};

assert.equal(
  validarBaseUrl("https://octaclin-backend-producao.onrender.com", "backend"),
  "https://octaclin-backend-producao.onrender.com",
);
assert.throws(
  () => validarBaseUrl("http://127.0.0.1:3000", "backend"),
  /Render oficial/,
);
assert.throws(
  () => validarBaseUrl("https://usuario:senha@exemplo.onrender.com", "backend"),
  /sem credenciais/,
);
assert.equal(validarHealthPronto(pronto), true);
assert.equal(validarHealthPronto({ ...pronto, status: "falha" }), false);
assert.equal(validarHealthDetalhado(detalhado), true);
assert.equal(
  validarHealthDetalhado({
    ...detalhado,
    checks: { ...detalhado.checks, redis: { status: "falha" } },
  }),
  false,
);

// ClamAV ausente e risco aceito e registrado: deixa a saude geral "degradado"
// para sempre. Se isso contar como queda, o alerta fica aberto e nao avisa mais.
const comDegradacao = (nome, status = "degradado") => ({
  ...detalhado,
  status,
  checks: {
    ...detalhado.checks,
    antimalware: { status: "ok" },
    ia: { status: "ok" },
    [nome]: { status },
  },
});
assert.equal(validarHealthDetalhado(comDegradacao("antimalware")), true);
assert.deepEqual(listarProblemas(comDegradacao("antimalware")), []);
assert.deepEqual(listarDegradacoesAceitas(comDegradacao("antimalware")), [
  "antimalware",
]);
assert.deepEqual(listarDegradacoesAceitas(detalhado), []);
assert.deepEqual(listarProblemas(comDegradacao("antimalware", "falha")), [
  "antimalware",
]);
for (const nome of ["redis", "email", "whatsapp", "googleCalendar"]) {
  assert.deepEqual(listarProblemas(comDegradacao(nome)), [nome]);
}
assert.deepEqual(listarProblemas(comDegradacao("checkNovo", "falha")), [
  "checkNovo",
]);
assert.deepEqual(listarProblemas({ ...detalhado, status: "falha" }), ["geral"]);
assert.deepEqual(
  listarProblemas({
    ...detalhado,
    checks: { ...detalhado.checks, redis: undefined },
  }),
  ["redis"],
);
for (const invalido of [undefined, null, {}, { status: "ok" }, "ok"]) {
  assert.equal(validarHealthDetalhado(invalido), false);
}

const chamadas = [];
const fetchImpl = async (url) => {
  chamadas.push(url);
  if (url.endsWith("/health/pronto"))
    return new Response(JSON.stringify(pronto), { status: 200 });
  if (url.endsWith("/health/detalhado"))
    return new Response(JSON.stringify(detalhado), { status: 200 });
  return new Response("<html><title>OctaClin</title></html>", { status: 200 });
};
const resultado = await monitorarProducao(
  {
    OCTACLIN_MONITOR_BACKEND_URL: "https://backend.onrender.com",
    OCTACLIN_MONITOR_WEB_URL: "https://web.onrender.com",
  },
  { fetchImpl, tentativas: 1, timeoutMs: 1000 },
);
assert.equal(resultado.status, "ok");
assert.deepEqual(chamadas, [
  "https://backend.onrender.com/health/pronto",
  "https://backend.onrender.com/health/detalhado",
  "https://web.onrender.com/login",
]);

const responderCom = (payload) => async (url) => {
  if (url.endsWith("/health/pronto"))
    return new Response(JSON.stringify(pronto), { status: 200 });
  if (url.endsWith("/health/detalhado"))
    return new Response(JSON.stringify(payload), { status: 200 });
  return new Response("<title>OctaClin</title>", { status: 200 });
};
const ambiente = {
  OCTACLIN_MONITOR_BACKEND_URL: "https://backend.onrender.com",
  OCTACLIN_MONITOR_WEB_URL: "https://web.onrender.com",
};
const degradado = await monitorarProducao(ambiente, {
  fetchImpl: responderCom(comDegradacao("antimalware")),
  tentativas: 1,
});
assert.deepEqual(degradado.degradacoesAceitas, ["antimalware"]);
await assert.rejects(
  () =>
    monitorarProducao(ambiente, {
      fetchImpl: responderCom({
        ...comDegradacao("redis", "falha"),
        "<b>corpo</b>": "nao pode aparecer",
      }),
      tentativas: 1,
    }),
  { message: "Health detalhado retornou dependencia nao saudavel: redis." },
);

let tentativas = 0;
await assert.rejects(
  () =>
    monitorarProducao(
      {
        OCTACLIN_MONITOR_BACKEND_URL: "https://backend.onrender.com",
        OCTACLIN_MONITOR_WEB_URL: "https://web.onrender.com",
      },
      {
        tentativas: 2,
        timeoutMs: 1000,
        sleepImpl: async () => {},
        fetchImpl: async () => {
          tentativas += 1;
          return new Response("falha", { status: 503 });
        },
      },
    ),
  /Falha apos 2 tentativas/,
);
assert.equal(tentativas, 2);

const workflow = await readFile(
  new URL("../.github/workflows/monitor-producao.yml", import.meta.url),
  "utf8",
);
assert.match(workflow, /OCTACLIN_MONITOR_AUTOMATICO_HABILITADO == 'true'/);
assert.match(workflow, /permissions:\s+contents: read\s+issues: write/);
assert.doesNotMatch(workflow, /pull-requests: write|actions: write/);

// Sem checkout, o gh nao descobre o repositorio e falha ("not a git
// repository"). Foi assim que nenhuma falha de backup abriu alerta.
for (const nome of [
  "monitor-producao.yml",
  "verificacao-seguranca-producao.yml",
]) {
  const texto = await readFile(
    new URL(`../.github/workflows/${nome}`, import.meta.url),
    "utf8",
  );
  const [cabecalho] = texto.split(/^jobs:/m);
  assert.match(
    cabecalho,
    /^env:\n(?: {2}.*\n)*? {2}GH_REPO: \$\{\{ github\.repository \}\}$/m,
    `${nome} deve informar o repositorio ao gh.`,
  );
}

console.log("Contrato do monitor externo de producao validado.");
