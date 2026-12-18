import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  OBJETIVOS_RECUPERACAO,
  RETENCAO_MAXIMA_BACKUP_DIAS,
  avaliarMedicaoRecuperacao,
  calcularDestinosBackup,
  validarManifestosRestore,
  validarConfiguracaoBackup,
  validarConfiguracaoRestore,
} from "./backup-producao.mjs";

function urlPostgres(role, host, banco) {
  return [
    "postgresql://",
    role,
    ":",
    "credencial-sintetica",
    "@",
    host,
    "/",
    banco,
    "?sslmode=verify-full",
  ].join("");
}

const base = {
  OCTACLIN_BACKUP_DATABASE_URL: urlPostgres(
    "octaclin_backup_producao",
    "ep-prod.neon.tech",
    "Octaclin-db-producao",
  ),
  OCTACLIN_BACKUP_DATABASE_EXPECTED: "Octaclin-db-producao",
  OCTACLIN_BACKUP_ROLE_EXPECTED: "octaclin_backup_producao",
  B2_BACKUP_ENDPOINT: "https://s3.us-east-005.backblazeb2.com",
  B2_BACKUP_REGION: "us-east-005",
  B2_BACKUP_BUCKET: "octaclin-backups-private",
  B2_BACKUP_KEY_ID: "id-sintetico",
  B2_BACKUP_APPLICATION_KEY: "segredo-sintetico",
};

assert.equal(validarConfiguracaoBackup(base).ok, true);
assert(!JSON.stringify(validarConfiguracaoBackup(base)).includes("segredo"));

const owner = validarConfiguracaoBackup({
  ...base,
  OCTACLIN_BACKUP_DATABASE_URL: base.OCTACLIN_BACKUP_DATABASE_URL.replace(
    "octaclin_backup_producao",
    "neondb_owner",
  ),
});
assert.equal(owner.ok, false);
assert(
  owner.erros.includes("A URL de backup nao usa a role dedicada esperada."),
);

assert.equal(
  validarConfiguracaoBackup({
    ...base,
    B2_BACKUP_ENDPOINT: "http://127.0.0.1:9000",
  }).ok,
  false,
);

assert.deepEqual(OBJETIVOS_RECUPERACAO, {
  rpoHoras: 24,
  toleranciaAlertaRpoHoras: 2,
  rtoRestoreMinutos: 30,
});

const tabelasTenant = [
  {
    tabela: "pacientes",
    rls: true,
    rlsForcada: true,
    policyCompleta: true,
  },
  {
    tabela: "usuarios",
    rls: true,
    rlsForcada: true,
    policyCompleta: true,
  },
];
const manifestoOrigem = {
  banco: "Octaclin-db-producao",
  role: "octaclin_backup_producao",
  migrations: ["CriarSessoesUsuario1720000001036", "TornarTrilhaAuditoriaImutavel1720000001038"],
  tabelasPublicas: ["migrations", "pacientes", "tenants", "usuarios"],
  tabelasTenant,
  contagensCriticas: { pacientes: "7", tenants: "2", usuarios: "4" },
};
const manifestoDestino = {
  ...manifestoOrigem,
  banco: "octaclin_restore_fase219",
  role: "neondb_owner",
};

assert.equal(
  validarManifestosRestore({
    origem: manifestoOrigem,
    destino: manifestoDestino,
    bancoOrigemEsperado: "Octaclin-db-producao",
    bancoDestinoEsperado: "octaclin_restore_fase219",
    roleOrigemEsperada: "octaclin_backup_producao",
    roleDestinoEsperada: "neondb_owner",
  }).ok,
  true,
);
assert.equal(
  validarManifestosRestore({
    origem: manifestoOrigem,
    destino: {
      ...manifestoDestino,
      tabelasTenant: [{ ...tabelasTenant[0], rlsForcada: false }],
    },
    bancoOrigemEsperado: "Octaclin-db-producao",
    bancoDestinoEsperado: "octaclin_restore_fase219",
    roleOrigemEsperada: "octaclin_backup_producao",
    roleDestinoEsperada: "neondb_owner",
  }).ok,
  false,
);
assert.equal(
  validarManifestosRestore({
    origem: manifestoOrigem,
    destino: {
      ...manifestoDestino,
      contagensCriticas: { ...manifestoDestino.contagensCriticas, tenants: "invalido" },
    },
    bancoOrigemEsperado: "Octaclin-db-producao",
    bancoDestinoEsperado: "octaclin_restore_fase219",
    roleOrigemEsperada: "octaclin_backup_producao",
    roleDestinoEsperada: "neondb_owner",
  }).ok,
  false,
);

assert.deepEqual(
  avaliarMedicaoRecuperacao({
    snapshotEm: "2026-09-08T08:00:00.000Z",
    restoreIniciadoEm: "2026-09-08T08:01:00.000Z",
    restoreConcluidoEm: "2026-09-08T08:04:00.000Z",
  }),
  {
    idadeSnapshotSegundos: 240,
    restoreSegundos: 180,
    rpoDentroObjetivo: true,
    rtoDentroObjetivo: true,
  },
);
assert.equal(
  avaliarMedicaoRecuperacao({
    snapshotEm: "2026-09-07T05:00:00.000Z",
    restoreIniciadoEm: "2026-09-08T08:01:00.000Z",
    restoreConcluidoEm: "2026-09-08T08:40:00.000Z",
  }).rtoDentroObjetivo,
  false,
);
assert.equal(
  validarConfiguracaoBackup({ ...base, OCTACLIN_BACKUP_DATABASE_URL: "" }).ok,
  false,
);

const nome = "octaclin-postgres-20260809T031700Z.dump";
assert.deepEqual(
  calcularDestinosBackup(nome, new Date("2026-08-09T03:17:00.000Z")).destinos,
  [`daily/2026/08/${nome}`, `weekly/2026/${nome}`],
);
assert.deepEqual(
  calcularDestinosBackup(
    "octaclin-postgres-20261101T031700Z.dump",
    new Date("2026-11-01T03:17:00.000Z"),
  ).destinos,
  [
    "daily/2026/11/octaclin-postgres-20261101T031700Z.dump",
    "weekly/2026/octaclin-postgres-20261101T031700Z.dump",
  ],
  "Politica de retencao v1: sem copia mensal; nenhum backup passa de 30 dias.",
);
assert.throws(
  () => calcularDestinosBackup("../producao.dump"),
  /fora do contrato/,
);

assert.equal(
  validarConfiguracaoRestore({
    ...base,
    OCTACLIN_RESTORE_DATABASE_URL: urlPostgres(
      "neondb_owner",
      "ep-restore.neon.tech",
      "octaclin_restore_fase219",
    ),
    OCTACLIN_RESTORE_DATABASE_EXPECTED: "octaclin_restore_fase219",
    OCTACLIN_RESTORE_ROLE_EXPECTED: "neondb_owner",
  }).ok,
  true,
);
assert.equal(
  validarConfiguracaoRestore({
    ...base,
    OCTACLIN_RESTORE_DATABASE_URL: base.OCTACLIN_BACKUP_DATABASE_URL,
    OCTACLIN_RESTORE_DATABASE_EXPECTED: "Octaclin-db-producao",
    OCTACLIN_RESTORE_ROLE_EXPECTED: "octaclin_backup_producao",
  }).ok,
  false,
);

const workflow = readFileSync(
  new URL("../.github/workflows/backup-producao.yml", import.meta.url),
  "utf8",
);
const lifecycle = JSON.parse(
  readFileSync(
    new URL("../.github/backblaze-backup-lifecycle.json", import.meta.url),
    "utf8",
  ),
);
assert.match(
  workflow,
  /github\.event_name == 'workflow_dispatch' \|\| vars\.OCTACLIN_BACKUP_AUTOMATICO_HABILITADO == 'true'/,
);
assert.match(
  workflow,
  /OCTACLIN_BACKUP_ROLE_EXPECTED: octaclin_backup_producao/,
);
assert.match(workflow, /OCTACLIN_RESTORE_ROLE_EXPECTED: neondb_owner/);
assert.match(workflow, /manifesto-restore-producao\.sql/);
assert.match(workflow, /validar-manifestos/);
assert.match(workflow, /medir-recuperacao/);
assert.match(workflow, /ObjectLockMode/);
assert.match(workflow, /ObjectLockRetainUntilDate/);
assert.match(workflow, /OCTACLIN_BACKUP_IMUTABILIDADE_OBRIGATORIA/);
assert.match(workflow, /--exclude-extension=timescaledb/);
assert.match(workflow, /--sse AES256/);
assert.match(workflow, /if: always\(\)/);
assert.doesNotMatch(workflow, /upload-artifact/);
assert.doesNotMatch(workflow, /neondb_owner.*OCTACLIN_BACKUP_DATABASE_URL/);
const sqlManifesto = readFileSync(
  new URL("./manifesto-restore-producao.sql", import.meta.url),
  "utf8",
);
assert.match(sqlManifesto, /a\.attname = 'tenant_id'/);
assert.match(sqlManifesto, /c\.relrowsecurity/);
assert.match(sqlManifesto, /c\.relforcerowsecurity/);
assert.match(sqlManifesto, /current_setting\(''app\.tenant_id/);
assert.match(sqlManifesto, /from public\.migrations/);
assert.match(
  sqlManifesto,
  /p\.cmd in \('ALL', 'SELECT', 'INSERT', 'UPDATE', 'DELETE'\)/,
  'O manifesto deve reconhecer politicas tenant-aware separadas por comando.',
);
assert.match(
  sqlManifesto,
  /'public' = any\(p\.roles\)/,
  'As politicas tenant-aware precisam abranger o papel public.',
);
assert.match(
  sqlManifesto,
  /p\.cmd not in \('ALL', 'SELECT', 'UPDATE', 'DELETE'\)[\s\S]*p\.qual/,
  'SELECT/UPDATE/DELETE precisam validar o predicado de leitura por tenant.',
);
assert.match(
  sqlManifesto,
  /p\.cmd not in \('ALL', 'INSERT', 'UPDATE'\)[\s\S]*p\.with_check/,
  'INSERT/UPDATE precisam validar o predicado de escrita por tenant.',
);

const runbookRansomware = readFileSync(
  new URL("../RUNBOOK_RECUPERACAO_RANSOMWARE.md", import.meta.url),
  "utf8",
);
assert.match(runbookRansomware, /RPO[^\n]*24 horas/i);
assert.match(runbookRansomware, /RTO[^\n]*30 minutos/i);
assert.match(runbookRansomware, /Object Lock[^\n]*nao comprovad/i);
assert.match(runbookRansomware, /Nao restaurar[^\n]*producao/i);
for (const prefixo of ["daily", "weekly", "monthly"]) {
  assert(
    lifecycle.Rules.some(
      (regra) =>
        regra.ID === `octaclin-${prefixo}-delete-markers` &&
        regra.Filter?.Prefix === `${prefixo}/` &&
        regra.Expiration?.ExpiredObjectDeleteMarker === true,
    ),
  );
}

// Politica de retencao v1 (CV-03, decisao P2): backups por ate 30 dias.
assert.equal(RETENCAO_MAXIMA_BACKUP_DIAS, 30);
for (const regra of lifecycle.Rules) {
  if (regra.Expiration?.Days !== undefined) {
    assert(
      regra.Expiration.Days <= RETENCAO_MAXIMA_BACKUP_DIAS,
      `Regra ${regra.ID} expira em ${regra.Expiration.Days} dias; o limite e ${RETENCAO_MAXIMA_BACKUP_DIAS}.`,
    );
  }
}
const regraPorId = (id) => lifecycle.Rules.find((regra) => regra.ID === id);
assert.equal(regraPorId("octaclin-daily")?.Expiration?.Days, 8);
assert.equal(regraPorId("octaclin-weekly")?.Expiration?.Days, 27);
assert.equal(
  regraPorId("octaclin-monthly")?.Expiration?.Days,
  27,
  "A regra monthly/ continua para expirar as copias mensais antigas.",
);
assert.match(runbookRansomware, /27 dias para `weekly\/`/);
assert.match(runbookRansomware, /teto de 30 dias desde a gravacao/);
assert.doesNotMatch(runbookRansomware, /configurar_retencao/);
assert.doesNotMatch(runbookRansomware, /93 dias/);
const runbookBackup = readFileSync(
  new URL("../RUNBOOK_BACKUP_RESTORE.md", import.meta.url),
  "utf8",
);
assert.doesNotMatch(runbookBackup, /3 mensais/);
assert.match(runbookBackup, /ate 30 dias/i);
assert.match(runbookBackup, /bash scripts\/backup-retencao-b2\.sh aplicar/);
assert.match(runbookBackup, /readBucketRetentions/);
assert.doesNotMatch(runbookBackup, /configurar_retencao/);


// R4-724-01: teto contado da gravacao. O B2 aplica o lifecycle uma vez por dia; cada prazo pode atrasar 1 dia.
// Inventario sintetico: versoes gravadas em horarios variados, rodadas diarias, idade maxima ate a exclusao.
const CADENCIA_LIFECYCLE_DIAS = 1;
function idadeMaximaAteExclusao(regra) {
  let maxima = 0;
  for (let gravacao = 0; gravacao < 1; gravacao += 1 / 24) {
    let ocultada;
    let excluida;
    for (let rodada = 1; excluida === undefined; rodada += CADENCIA_LIFECYCLE_DIAS) {
      if (ocultada === undefined && rodada - gravacao >= regra.Expiration.Days) ocultada = rodada;
      else if (ocultada !== undefined && rodada - ocultada >= regra.NoncurrentVersionExpiration.NoncurrentDays) excluida = rodada;
    }
    maxima = Math.max(maxima, excluida - gravacao);
  }
  return maxima;
}
for (const regra of lifecycle.Rules.filter((r) => r.Expiration?.Days !== undefined)) {
  assert.equal(
    typeof regra.NoncurrentVersionExpiration?.NoncurrentDays,
    "number",
    `Regra ${regra.ID} precisa expirar versoes nao correntes.`,
  );
  assert(
    idadeMaximaAteExclusao(regra) <= RETENCAO_MAXIMA_BACKUP_DIAS,
    `Regra ${regra.ID}: versao recuperavel por ate ${idadeMaximaAteExclusao(regra).toFixed(2)} dias.`,
  );
}
assert(idadeMaximaAteExclusao({ Expiration: { Days: 29 }, NoncurrentVersionExpiration: { NoncurrentDays: 1 } }) > 30);

// R4-724-01/02/03: script unico de retencao, exercitado com AWS CLI simulada e jq real.
const politicaVersionada = readFileSync(new URL("../.github/backblaze-backup-lifecycle.json", import.meta.url), "utf8");
const scriptRetencao = new URL("./backup-retencao-b2.sh", import.meta.url).pathname;
const ACL_PRIVADA = JSON.stringify({ Grants: [{ Grantee: { Type: "CanonicalUser" }, Permission: "FULL_CONTROL" }] });
const ACL_PUBLICA = JSON.stringify({ Grants: [{ Grantee: { URI: "http://acs.amazonaws.com/groups/global/AllUsers" } }] });
const lock = (dias, extra = {}) => JSON.stringify({ ObjectLockConfiguration: { ObjectLockEnabled: "Enabled", Rule: { DefaultRetention: { Mode: "COMPLIANCE", Days: dias, ...extra } } } });
function executarRetencao(modo, respostas, ambiente = {}) {
  const dir = mkdtempSync(join(tmpdir(), "retencao-b2-"));
  try {
    for (const [comando, resposta] of Object.entries(respostas)) {
      if (resposta.saida !== undefined) writeFileSync(join(dir, `${comando}.out`), resposta.saida);
      if (resposta.erro !== undefined) writeFileSync(join(dir, `${comando}.err`), resposta.erro);
      writeFileSync(join(dir, `${comando}.rc`), String(resposta.rc ?? 0));
    }
    writeFileSync(
      join(dir, "aws"),
      `#!/usr/bin/env bash\nd="${dir}"; c="$2"; echo "$c" >> "$d/chamadas"\n` +
        `if [ "$c" = put-bucket-lifecycle-configuration ] && [ -f "$d/$c.rc" ] && [ "$(cat "$d/$c.rc")" = 0 ]; then cp "$d/apos-put.out" "$d/get-bucket-lifecycle-configuration.out" 2>/dev/null || true; fi\n` +
        `[ -f "$d/$c.out" ] && cat "$d/$c.out"; [ -f "$d/$c.err" ] && cat "$d/$c.err" >&2\nexit "$(cat "$d/$c.rc" 2>/dev/null || echo 254)"\n`,
    );
    chmodSync(join(dir, "aws"), 0o755);
    if (respostas.aposPut) writeFileSync(join(dir, "apos-put.out"), respostas.aposPut.saida);
    const r = spawnSync("bash", [scriptRetencao, modo], {
      encoding: "utf8",
      env: { PATH: `${dir}:${process.env.PATH}`, B2_BACKUP_BUCKET: "bucket-sintetico", B2_BACKUP_ENDPOINT: "https://s3.exemplo.invalid", OCTACLIN_BACKUP_IMUTABILIDADE_OBRIGATORIA: "false", ...ambiente },
    });
    let chamadas = [];
    try { chamadas = readFileSync(join(dir, "chamadas"), "utf8").trim().split("\n"); } catch { /* nenhuma */ }
    return { status: r.status, stdout: r.stdout, stderr: r.stderr, chamadas };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const SEM_LOCK = { rc: 254, erro: "An error occurred (ObjectLockConfigurationNotFoundError) when calling the GetObjectLockConfiguration operation" };
const basico = (sobrescrever = {}) => ({
  "get-bucket-acl": { saida: ACL_PRIVADA },
  "get-object-lock-configuration": SEM_LOCK,
  "get-bucket-lifecycle-configuration": { saida: politicaVersionada },
  ...sobrescrever,
});
const semNoncurrent = JSON.stringify({ Rules: JSON.parse(politicaVersionada).Rules.map(({ NoncurrentVersionExpiration, ...r }) => r) });
const noncurrent90 = JSON.stringify({ Rules: JSON.parse(politicaVersionada).Rules.map((r) => r.NoncurrentVersionExpiration ? { ...r, NoncurrentVersionExpiration: { NoncurrentDays: 90 } } : r) });
const casos = [
  ["politica efetiva e sem Object Lock", basico(), {}, 0, "imutabilidade=nao_comprovada"],
  ["lifecycle sem expiracao de versao nao corrente", basico({ "get-bucket-lifecycle-configuration": { saida: semNoncurrent } }), {}, 1],
  ["lifecycle com 90 dias para versao nao corrente", basico({ "get-bucket-lifecycle-configuration": { saida: noncurrent90 } }), {}, 1],
  ["AccessDenied no Object Lock, imutabilidade opcional", basico({ "get-object-lock-configuration": { rc: 254, erro: "An error occurred (AccessDenied)" } }), {}, 1],
  ["resposta invalida do Object Lock", basico({ "get-object-lock-configuration": { saida: "nao-json" } }), {}, 1],
  ["Object Lock de 31 dias", basico({ "get-object-lock-configuration": { saida: lock(31) } }), {}, 1],
  ["Object Lock de 30 dias (mais a rodada diaria)", basico({ "get-object-lock-configuration": { saida: lock(30) } }), {}, 1],
  ["Object Lock de 1 ano", basico({ "get-object-lock-configuration": { saida: JSON.stringify({ ObjectLockConfiguration: { ObjectLockEnabled: "Enabled", Rule: { DefaultRetention: { Mode: "COMPLIANCE", Years: 1 } } } }) } }), {}, 1],
  ["Object Lock de 31 dias sem o envelope", basico({ "get-object-lock-configuration": { saida: JSON.stringify(JSON.parse(lock(31)).ObjectLockConfiguration) } }), {}, 1],
  ["Object Lock COMPLIANCE de 29 dias", basico({ "get-object-lock-configuration": { saida: lock(29) } }), { OCTACLIN_BACKUP_IMUTABILIDADE_OBRIGATORIA: "true" }, 0, "imutabilidade=object_lock_compliance"],
  ["imutabilidade obrigatoria sem Object Lock", basico(), { OCTACLIN_BACKUP_IMUTABILIDADE_OBRIGATORIA: "true" }, 1],
  ["ACL publica", basico({ "get-bucket-acl": { saida: ACL_PUBLICA } }), {}, 1],
];
for (const [nome, respostas, ambiente, esperado, saida] of casos) {
  const r = executarRetencao("verificar", respostas, ambiente);
  assert.equal(r.status, esperado, `verificar: ${nome} (stderr: ${r.stderr.trim()})`);
  if (saida) assert.match(r.stdout, new RegExp(saida));
  assert(!r.chamadas.includes("put-bucket-lifecycle-configuration"), `verificar nunca grava: ${nome}`);
}
// R4-724-03: aplicar so grava depois do preflight e confere a regra efetiva depois da gravacao.
const lifecycleAntigo = JSON.stringify({ Rules: [{ ID: "octaclin-weekly", Filter: { Prefix: "weekly/" }, Status: "Enabled", Expiration: { Days: 29 } }] });
{
  const r = executarRetencao("aplicar", basico({ "get-object-lock-configuration": { saida: lock(31) }, "put-bucket-lifecycle-configuration": { saida: "" } }));
  assert.equal(r.status, 1);
  assert(!r.chamadas.includes("put-bucket-lifecycle-configuration"), "Object Lock acima do teto barra a gravacao.");
}
{
  const r = executarRetencao("aplicar", basico({ "get-bucket-acl": { saida: ACL_PUBLICA }, "put-bucket-lifecycle-configuration": { saida: "" } }));
  assert.equal(r.status, 1);
  assert(!r.chamadas.includes("put-bucket-lifecycle-configuration"), "ACL publica barra a gravacao.");
}
{
  const r = executarRetencao("aplicar", basico({ "get-bucket-lifecycle-configuration": { saida: lifecycleAntigo }, "put-bucket-lifecycle-configuration": { saida: "" }, aposPut: { saida: politicaVersionada } }));
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.chamadas.slice(-2), ["put-bucket-lifecycle-configuration", "get-bucket-lifecycle-configuration"]);
  assert.match(r.stderr, /Lifecycle gravado\.[\s\S]*Lifecycle efetivo conferido\./);
}
{
  const r = executarRetencao("aplicar", basico({ "get-bucket-lifecycle-configuration": { saida: lifecycleAntigo }, "put-bucket-lifecycle-configuration": { saida: "" }, aposPut: { saida: lifecycleAntigo } }));
  assert.equal(r.status, 1, "Gravacao que nao reflete a politica versionada falha na conferencia.");
}
{
  const r = executarRetencao("aplicar", basico({ "put-bucket-lifecycle-configuration": { rc: 254, erro: "AccessDenied" } }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /escrita nas configuracoes do bucket/);
}
assert.match(workflow, /bash scripts\/backup-retencao-b2\.sh verificar/);
assert.doesNotMatch(workflow, /put-bucket-lifecycle-configuration/, "O workflow operacional nunca grava o lifecycle.");
assert.doesNotMatch(workflow, /configurar_retencao/);

console.log("Contrato de backup de producao validado.");
