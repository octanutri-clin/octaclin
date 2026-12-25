import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
import { decidirTipoBackup } from "./backup-catalogo.mjs";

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
const scriptBanco = readFileSync(new URL("./backup-banco.sh", import.meta.url), "utf8");
assert.match(scriptBanco, /--exclude-extension=timescaledb/);
// Backup leve: desligado por padrao; o workflow usa o plano, refaz a conferencia de cada copia e ensaia um parcial.
assert.match(workflow, /OCTACLIN_BACKUP_MODO: \$\{\{ vars\.OCTACLIN_BACKUP_MODO \|\| 'completo' \}\}/);
assert.doesNotMatch(workflow, /pg_dump/, "O dump passa sempre pelo script ensaiado.");
for (const chamada of [
  /backup-banco\.sh impressao\b/, /backup-publicar\.sh/, /backup-banco\.sh restaurar-completo /, /backup-banco\.sh restaurar-parcial /,
  /backup-banco\.sh impressao-restore/, /backup-catalogo\.mjs planejar /,
  /backup-catalogo\.mjs conferir-copias /, /backup-catalogo\.mjs localizar-parcial/, /backup-catalogo\.mjs conferir-parciais/,
]) assert.match(workflow, chamada);
{
  const posicao = (texto) => { const i = workflow.indexOf(texto); assert(i > 0, texto); return i; };
  assert(posicao("enviar para bucket privado B2") < posicao("Ensaiar restore do parcial"), "O ensaio nunca antecede o envio.");
  assert(posicao("Validar destino de restore") < posicao("Ensaiar restore do parcial"));
  assert(posicao("Ensaiar restore do parcial") < posicao("Baixar, conferir e restaurar objeto"), "O banco dedicado termina com o completo.");
  const etapa = (nome) => workflow.slice(posicao(`- name: ${nome}`), workflow.indexOf("\n\n", posicao(`- name: ${nome}`)));
  const ensaio = etapa("Ensaiar restore do parcial");
  assert.match(ensaio, /continue-on-error: true/, "A falha do parcial nao pode cancelar a prova do completo (R4-749-06).");
  assert.match(ensaio, /--version-id "\$2"/, "O ensaio usa a versao registrada, e nao a corrente (R4-749-02).");
  assert.match(ensaio, /-e RESTORE_ROLE_EXPECTED/);
  assert.equal(workflow.match(/continue-on-error/g).length, 1);
  assert.match(etapa("Conferir pendencias"), /steps\.ensaio_parcial\.outcome/, "A falha tolerada precisa ser cobrada no fim.");
  assert.match(etapa("Conferir pendencias"), /metadadosInvalidos == 0/);
  assert.match(etapa("Planejar tipo"), /LOCK_DIAS: \$\{\{ steps\.armazenamento\.outputs\.object_lock_dias \}\}/);
  // Todo restore passa pelo script, que prova a identidade do destino e esconde o diagnostico nativo (R4-749-07 e 10).
  assert.doesNotMatch(workflow, /pg_restore/);
  assert.match(etapa("Baixar, conferir e restaurar objeto"), /"\$TIPO" != "completo"[\s\S]*aws s3 cp/, "Parcial nao restaura sozinho (R4-749-12).");
}
const scriptPublicar = readFileSync(new URL("./backup-publicar.sh", import.meta.url), "utf8");
assert.match(scriptPublicar, /aws s3 cp [^\n]*--sse AES256/);
assert.match(scriptPublicar, /pg_restore --list [^\n]*>\/dev\/null 2>&1/);
assert.doesNotMatch(scriptPublicar, /pg_dump/, "O dump passa sempre pelo script ensaiado.");
assert.match(workflow, /if: always\(\)/);
assert.doesNotMatch(workflow, /upload-artifact/);
assert.doesNotMatch(workflow, /neondb_owner.*OCTACLIN_BACKUP_DATABASE_URL/);
const trechoDecisaoRestore = workflow.match(/- name: Decidir restore recorrente\n[\s\S]*?run: \|\n([\s\S]+?)\n\n/)[1];
const dirRestore = mkdtempSync(join(tmpdir(), "decisao-restore-"));
try {
  // 2027-01-10 e domingo. O relogio do runner nao decide (R4-749-12): 02:59 UTC de segunda ainda e domingo aqui.
  for (const [evento, disparar, snapshot, esperado] of [
    ["workflow_dispatch", "false", "2027-01-10T12:00:00Z", "false"],
    ["workflow_dispatch", "true", "2027-01-11T12:00:00Z", "true"],
    ["schedule", "false", "2027-01-10T03:00:00Z", "true"],
    ["schedule", "false", "2027-01-11T02:59:59Z", "true"],
    ["schedule", "false", "2027-01-10T02:59:59Z", "false"],
    ["schedule", "false", "2027-01-11T03:00:00Z", "false"],
  ]) {
    const saida = join(dirRestore, "saida");
    writeFileSync(saida, "");
    const r = spawnSync("bash", ["-c", trechoDecisaoRestore], {
      encoding: "utf8",
      env: { PATH: process.env.PATH, GITHUB_OUTPUT: saida, GITHUB_EVENT_NAME: evento, FORCAR_RESTORE: disparar, SNAPSHOT_AT: snapshot },
    });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(readFileSync(saida, "utf8").trim(), `executar=${esperado}`, snapshot);
    // O plano e o restore nunca discordam sobre o domingo.
    const plano = decidirTipoBackup({ modo: "economico", restoreManual: disparar === "true", impressao: "indisponivel", snapshotEm: snapshot });
    if (evento === "schedule") assert.equal(plano.motivo === "domingo", esperado === "true", snapshot);
  }
} finally {
  rmSync(dirRestore, { recursive: true, force: true });
}
{
  // Publicacao da rodada com docker e aws falsos: o prazo efetivo do parcial decide se ele fica (R4-749-01).
  const dir = mkdtempSync(join(tmpdir(), "publicar-"));
  const A = "a".repeat(64);
  const base = "weekly/2027/octaclin-postgres-20270103T031700Z.dump";
  const arquivo = "octaclin-postgres-20270106T031700Z.dump";
  const falso = (nome, corpo) => { writeFileSync(join(dir, nome), `#!/usr/bin/env bash\n${corpo}\n`); chmodSync(join(dir, nome), 0o755); };
  falso("docker", `case "$*" in
    *"backup-banco.sh gerar "*)
      set -- "\${@: -3}"; tipo="$1"; [ -z "$GERA" ] || tipo="$GERA"
      echo "gerar $1" >> "$PASTA/chamadas"; echo "dump $tipo" > "$BACKUP_DIR/$BACKUP_FILE"
      manifesto=indisponivel; [ "$tipo" = completo ] || manifesto=$IMPRESSAO
      printf 'tipo=%s\\nimpressao=%s\\nmanifesto=%s\\nbytes_texto=%s\\n' "$tipo" "$IMPRESSAO" "$manifesto" 10 ;;
    *"pg_restore --list"*) [ -z "$INDICE_RUIM" ] ;;
    *) exit 9 ;;
  esac`);
  falso("aws", `valor() { while [ "$1" != "$OPCAO" ]; do shift; done; echo "$2"; }
  case "$1 $2" in
    "s3 cp") echo "enviar $4" >> "$PASTA/chamadas"; [ -z "$FALHA_ENVIO" ] || [[ "$4" != *"$FALHA_ENVIO" ]] ;;
    "s3api head-object")
      if [ "$(OPCAO=--key valor "$@")" = "${base}" ]; then echo '{"VersionId":"v1","LastModified":"2027-01-03T03:20:00Z"}'; else
      chave="$(OPCAO=--key valor "$@")"; echo "ler $chave" >> "$PASTA/chamadas"
      case "$chave" in *.sha256) lock="$LOCK" ;; *) lock="\${LOCK_DUMP:-$LOCK}" ;; esac
      printf '{"VersionId":"p1","LastModified":"2027-01-06T03:20:00Z"%s}' "$lock"; fi ;;
    "s3api list-object-versions")
      printf '{"IsTruncated":false,"Versions":[{"Key":"${base}","VersionId":"v1","IsLatest":%s,"LastModified":"2027-01-03T03:20:00Z"}]}' "\${BASE_ATUAL:-true}" ;;
    *) exit 9 ;;
  esac`);
  const publicar = (extra = {}) => {
    const saida = join(dir, "saida");
    writeFileSync(saida, "");
    writeFileSync(join(dir, "chamadas"), "");
    const r = spawnSync("bash", [new URL("./backup-publicar.sh", import.meta.url).pathname], {
      encoding: "utf8",
      env: { PATH: `${dir}:${process.env.PATH}`, PASTA: dir, BACKUP_DIR: dir, BACKUP_FILE: arquivo, GITHUB_OUTPUT: saida,
        SNAPSHOT_AT: "2027-01-06T03:17:00Z", TIPO: "parcial", IMPRESSAO: A, OCTACLIN_BACKUP_MODO: "economico", LOCK_DIAS: "0",
        B2_BACKUP_BUCKET: "bucket-sintetico", B2_BACKUP_ENDPOINT: "https://s3.us-east-005.backblazeb2.com",
        COMPLETO: base, COMPLETO_SHA256: A, COMPLETO_VERSAO: "v1", COMPLETO_DESDE: "2027-01-03T03:17:00.000Z",
        LOCK: "", LOCK_DUMP: "", FALHA_ENVIO: "", GERA: "", INDICE_RUIM: "", ...extra },
    });
    const linhas = readFileSync(saida, "utf8").trim().split("\n").filter(Boolean);
    return { status: r.status, erro: r.stderr, saida: Object.fromEntries(linhas.map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)])),
      chamadas: readFileSync(join(dir, "chamadas"), "utf8").trim().split("\n") };
  };
  try {
    const diario = `daily/2027/01/${arquivo}`;
    const envio = (chave) => [`enviar s3://bucket-sintetico/${chave}`, `enviar s3://bucket-sintetico/${chave}.sha256`];
    // A sonda sobe antes do parcial e recebe o mesmo bloqueio padrao: sem janela, o parcial nem chega ao bucket.
    const [dump, soma] = envio(diario);
    const sondagem = ["gerar parcial", soma, `ler ${diario}.sha256`];
    const normal = publicar();
    assert.equal(normal.status, 0, normal.erro);
    assert.deepEqual(normal.chamadas, [...sondagem, dump, `ler ${diario}`]);
    assert.equal(normal.saida.tipo, "parcial");
    assert.equal(normal.saida.substituido, "false");
    assert.equal(normal.saida.daily_key, diario);
    assert.match(normal.saida.metadados, /,completoversao=v1,/);

    const completoDoDia = ["gerar completo", dump, envio(`weekly/2027/${arquivo}`)[0], soma, envio(`weekly/2027/${arquivo}`)[1]];
    const longo = ',"ObjectLockMode":"COMPLIANCE","ObjectLockRetainUntilDate":"2027-02-02T03:20:00Z"';
    for (const [nome, extra, tarde = []] of [
      ["bloqueio aumentou depois do plano", { LOCK: longo }],
      ["bloqueio esperado sem leitura", { LOCK_DIAS: "7" }],
      ["prazo do bucket desconhecido", { LOCK_DIAS: "" }],
      ["base regravada depois do plano (R4-749-13)", { BASE_ATUAL: "false" }],
      // O bloqueio mudou entre a sonda e o dump: o completo do dia sai, e o inventario acusa o parcial que ficou por baixo.
      ["bloqueio aumentou depois da sonda", { LOCK_DUMP: longo }, [dump, `ler ${diario}`]],
    ]) {
      const r = publicar(extra);
      assert.equal(r.status, 0, r.erro);
      assert.deepEqual(r.chamadas, [...sondagem, ...tarde, ...completoDoDia], nome);
      assert.equal(r.saida.tipo, "completo", nome);
      assert.equal(r.saida.substituido, "true", nome);
      assert.equal(r.saida.copia, "duravel", nome);
      assert.doesNotMatch(r.saida.metadados, /completoversao/, nome);
    }
    // Modo completo: publica uma vez, sem consultar retencao de parcial nem gravar copia semanal extra.
    const completo = publicar({ TIPO: "completo", OCTACLIN_BACKUP_MODO: "completo" });
    assert.deepEqual(completo.chamadas, ["gerar completo", ...envio(diario)]);
    assert.equal(completo.saida.copia, "padrao");
    // Envio que falha encerra a rodada: nada e publicado como se tivesse subido.
    for (const [falha, chamadas] of [[".sha256", ["gerar parcial", soma]], [".dump", [...sondagem, dump]]]) {
      const r = publicar({ FALHA_ENVIO: falha });
      assert.equal(r.status, 1, falha);
      assert.deepEqual(r.chamadas, chamadas, falha);
      assert.deepEqual(r.saida, {}, falha);
    }
    // Dump ilegivel nao e enviado nem publica saida.
    const ruim = publicar({ INDICE_RUIM: "1" });
    assert.equal(ruim.status, 1);
    assert.deepEqual(ruim.chamadas, ["gerar parcial"]);
    assert.deepEqual(ruim.saida, {});
    assert.equal(publicar({ GERA: "parcial", LOCK_DIAS: "" }).status, 1, "A troca precisa mesmo gerar um completo.");
    assert(existsSync(join(dir, `${arquivo}.sha256`)));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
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
const ACL_PRIVADA = JSON.stringify({ Owner: { ID: "dono-sintetico" }, Grants: [{ Grantee: { Type: "CanonicalUser", ID: "dono-sintetico" }, Permission: "FULL_CONTROL" }] });
const ACL_PUBLICA = JSON.stringify({ ...JSON.parse(ACL_PRIVADA), Grants: [
  ...JSON.parse(ACL_PRIVADA).Grants,
  { Grantee: { Type: "Group", URI: "http://acs.amazonaws.com/groups/global/AllUsers" }, Permission: "READ" },
] });
const lock = (dias, extra = {}) => JSON.stringify({ ObjectLockConfiguration: { ObjectLockEnabled: "Enabled", Rule: { DefaultRetention: { Mode: "COMPLIANCE", Days: dias, ...extra } } } });
function executarRetencao(modo, respostas, ambiente = {}, arquivos = []) {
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
        `if [ "$c" = put-bucket-lifecycle-configuration ] && [ "$(cat "$d/$c.rc")" = 0 ] && [ -f "$d/apos-put.out" ]; then cp "$d/apos-put.out" "$d/get-bucket-lifecycle-configuration.out"; printf '0' > "$d/get-bucket-lifecycle-configuration.rc"; rm -f "$d/get-bucket-lifecycle-configuration.err"; fi\n` +
        `[ -f "$d/$c.out" ] && cat "$d/$c.out"; [ -f "$d/$c.err" ] && cat "$d/$c.err" >&2\nexit "$(cat "$d/$c.rc" 2>/dev/null || echo 254)"\n`,
    );
    chmodSync(join(dir, "aws"), 0o755);
    const simularNative = join(dir, "simular-native.mjs");
    writeFileSync(simularNative, `
      globalThis.fetch = async (url) => {
        const requisicao = new URL(url);
        if (requisicao.href === "https://api.backblazeb2.com/b2api/v4/b2_authorize_account") {
          return Response.json({ accountId: "conta-sintetica", authorizationToken: "sessao-sintetica",
            apiInfo: { storageApi: { apiUrl: "https://api000.backblazeb2.com", s3ApiUrl: "${base.B2_BACKUP_ENDPOINT}",
              allowed: { buckets: [{ id: "id-sintetico", name: "bucket-sintetico" }],
                capabilities: ["listFiles", "readFileRetentions", "readFileLegalHolds"], namePrefix: null } } } });
        }
        if (requisicao.origin === "https://api000.backblazeb2.com" && requisicao.pathname === "/b2api/v4/b2_list_file_versions"
          && requisicao.searchParams.get("bucketId") === "id-sintetico") {
          return Response.json({ files: ${JSON.stringify(arquivos)}, nextFileName: null, nextFileId: null });
        }
        throw new Error("Requisicao sem fixture.");
      };
    `);
    if (respostas.aposPut) writeFileSync(join(dir, "apos-put.out"), respostas.aposPut.saida);
    const saidas = join(dir, "github-output");
    writeFileSync(saidas, "");
    const argumentos = Array.isArray(modo) ? modo : [modo];
    const r = spawnSync("bash", [scriptRetencao, ...argumentos], {
      encoding: "utf8",
      env: {
        PATH: `${dir}:${process.env.PATH}`,
        B2_BACKUP_BUCKET: "bucket-sintetico",
        B2_BACKUP_ENDPOINT: base.B2_BACKUP_ENDPOINT,
        AWS_ACCESS_KEY_ID: "id-sintetico",
        AWS_SECRET_ACCESS_KEY: "segredo-sintetico",
        GITHUB_OUTPUT: saidas,
        NODE_OPTIONS: `--import=${simularNative}`,
        OCTACLIN_BACKUP_IMUTABILIDADE_OBRIGATORIA: "false",
        ...ambiente,
      },
    });
    let chamadas = [];
    try { chamadas = readFileSync(join(dir, "chamadas"), "utf8").trim().split("\n"); } catch { /* nenhuma */ }
    return { status: r.status, stdout: r.stdout, stderr: r.stderr, chamadas, saidas: readFileSync(saidas, "utf8") };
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
const comRegraExtra = JSON.stringify({ Rules: [
  ...lifecycle.Rules,
  { ID: "regra-raiz", Status: "Enabled", Filter: { Prefix: "" }, Expiration: { Days: 1 } },
] });
const comCondicaoExtra = JSON.stringify({ Rules: lifecycle.Rules.map((regra) =>
  regra.ID === "octaclin-weekly" ? { ...regra, Filter: { ...regra.Filter, ObjectSizeGreaterThan: 100 } } : regra) });
const semMarcadores = JSON.stringify({ Rules: lifecycle.Rules.filter((regra) => !regra.Expiration?.ExpiredObjectDeleteMarker) });
const ordemInvertida = JSON.stringify({ Rules: [...lifecycle.Rules].reverse() });
const regraLegada = JSON.stringify({ Rules: lifecycle.Rules.map(({ ID, Filter, ...regra }, indice) =>
  ({ ...regra, ID: `b2-${indice}`, Prefix: Filter.Prefix })) });
const semCancelarMultipart = JSON.stringify({ Rules: lifecycle.Rules.filter((regra) => !regra.AbortIncompleteMultipartUpload) });
const regraSeparada = JSON.stringify({ Rules: lifecycle.Rules.flatMap(({ ID, Filter, Status, ...acoes }, indice) =>
  Object.entries(acoes).map(([acao, valor]) => ({ Filter, Status, ID: `b2-${indice}-${acao}`, [acao]: valor }))) });
const casos = [
  ["politica efetiva e sem Object Lock", basico(), {}, 0, "imutabilidade=nao_comprovada"],
  ["lifecycle sem expiracao de versao nao corrente", basico({ "get-bucket-lifecycle-configuration": { saida: semNoncurrent } }), {}, 1],
  ["lifecycle com 90 dias para versao nao corrente", basico({ "get-bucket-lifecycle-configuration": { saida: noncurrent90 } }), {}, 1],
  ["lifecycle com regra extra de expiracao", basico({ "get-bucket-lifecycle-configuration": { saida: comRegraExtra } }), {}, 1],
  ["lifecycle com filtro adicional", basico({ "get-bucket-lifecycle-configuration": { saida: comCondicaoExtra } }), {}, 1],
  ["lifecycle sem limpeza de marcadores", basico({ "get-bucket-lifecycle-configuration": { saida: semMarcadores } }), {}, 1],
  ["lifecycle com regras equivalentes fora de ordem", basico({ "get-bucket-lifecycle-configuration": { saida: ordemInvertida } }), {}, 0],
  ["lifecycle com acoes separadas e IDs diferentes do B2", basico({ "get-bucket-lifecycle-configuration": { saida: regraSeparada } }), {}, 0],
  ["lifecycle com prefixo fora de Filter", basico({ "get-bucket-lifecycle-configuration": { saida: regraLegada } }), {}, 1],
  ["lifecycle sem cancelamento de multipart", basico({ "get-bucket-lifecycle-configuration": { saida: semCancelarMultipart } }), {}, 1],
  ["AccessDenied no Object Lock, imutabilidade opcional", basico({ "get-object-lock-configuration": { rc: 254, erro: "An error occurred (AccessDenied)" } }), {}, 1],
  ["resposta invalida do Object Lock", basico({ "get-object-lock-configuration": { saida: "nao-json" } }), {}, 1],
  ["Object Lock de 31 dias", basico({ "get-object-lock-configuration": { saida: lock(31) } }), {}, 1],
  ["Object Lock de 30 dias (mais a rodada diaria)", basico({ "get-object-lock-configuration": { saida: lock(30) } }), {}, 1],
  ["Object Lock de 1 ano", basico({ "get-object-lock-configuration": { saida: JSON.stringify({ ObjectLockConfiguration: { ObjectLockEnabled: "Enabled", Rule: { DefaultRetention: { Mode: "COMPLIANCE", Years: 1 } } } }) } }), {}, 1],
  ["Object Lock de 31 dias sem o envelope", basico({ "get-object-lock-configuration": { saida: JSON.stringify(JSON.parse(lock(31)).ObjectLockConfiguration) } }), {}, 1],
  ["Object Lock habilitado sem regra padrao", basico({ "get-object-lock-configuration": { saida: '{"ObjectLockConfiguration":{"ObjectLockEnabled":"Enabled"}}' } }), {}, 0, "imutabilidade=nao_comprovada"],
  ["Object Lock de 29 dias, ocultacao apos lock", basico({ "get-object-lock-configuration": { saida: lock(29) } }), {}, 1],
  ["Object Lock de 28 dias, ocultacao apos lock", basico({ "get-object-lock-configuration": { saida: lock(28) } }), {}, 1],
  ["Object Lock COMPLIANCE de 27 dias", basico({ "get-object-lock-configuration": { saida: lock(27) } }), { OCTACLIN_BACKUP_IMUTABILIDADE_OBRIGATORIA: "true" }, 0, "imutabilidade=object_lock_compliance"],
  ["imutabilidade obrigatoria sem Object Lock", basico(), { OCTACLIN_BACKUP_IMUTABILIDADE_OBRIGATORIA: "true" }, 1],
  ["ACL publica", basico({ "get-bucket-acl": { saida: ACL_PUBLICA } }), {}, 1],
];
for (const [nome, respostas, ambiente, esperado, saida] of casos) {
  const r = executarRetencao("verificar", respostas, ambiente);
  assert.equal(r.status, esperado, `verificar: ${nome} (stderr: ${r.stderr.trim()})`);
  if (saida) assert.match(r.stdout, new RegExp(saida));
  assert(!r.chamadas.includes("put-bucket-lifecycle-configuration"), `verificar nunca grava: ${nome}`);
}
// O prazo do bloqueio alimenta a conta de quanto um parcial pode durar (R4-749-01).
for (const [resposta, dias] of [
  [{}, 0],
  [{ "get-object-lock-configuration": { saida: lock(9) } }, 9],
  [{ "get-object-lock-configuration": { saida: lock(5, { Mode: "GOVERNANCE" }) } }, 5],
  [{ "get-object-lock-configuration": { saida: '{"ObjectLockConfiguration":{"ObjectLockEnabled":"Enabled"}}' } }, 0],
]) {
  const r = executarRetencao("verificar", basico(resposta));
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.saidas, new RegExp(`^object_lock_dias=${dias}$`, "m"));
}

for (const acl of [
  '{"Grants":[]}',
  '{"Owner":{"ID":"dono-sintetico"},"Grants":[]}',
  '{"Grants":[{"Grantee":{"Type":"CanonicalUser","ID":"dono-sintetico"},"Permission":"FULL_CONTROL"}]}',
  '{"Owner":{"ID":"dono-sintetico"},"Grants":[{"Grantee":{"Type":"CanonicalUser","ID":"outra-conta"},"Permission":"FULL_CONTROL"}]}',
  '{"Owner":{"ID":"dono-sintetico"},"Grants":[{"Grantee":{"Type":"Group","URI":"http://acs.amazonaws.com/groups/global/AuthenticatedUsers"},"Permission":"READ"}]}',
]) {
  const r = executarRetencao("aplicar", basico({ "get-bucket-acl": { saida: acl }, "put-bucket-lifecycle-configuration": { saida: "" } }));
  assert.equal(r.status, 1);
  assert(!r.chamadas.includes("put-bucket-lifecycle-configuration"), "ACL sem prova de privacidade barra o PUT.");
}

// R4-724-04: so uma resposta completa ou a ausencia explicita permitem seguir.
for (const resposta of [
  { saida: "{}" },
  { saida: '{"ObjectLockConfiguration":{}}' },
  { saida: '{"ObjectLockConfiguration":{"Rule":{"DefaultRetention":{"Mode":"COMPLIANCE","Days":90}}}}' },
  { saida: '{"ObjectLockConfiguration":{"ObjectLockEnabled":"Disabled"}}' },
  { saida: '{"ObjectLockConfiguration":null,"ObjectLockEnabled":"Enabled"}' },
  { saida: '{"ObjectLockConfiguration":{"ObjectLockEnabled":"Enabled","Rule":{}}}' },
  { saida: lock("29") },
  { saida: lock(-1) },
  { saida: lock(0) },
  { saida: lock(1.5) },
  { saida: lock(29, { Mode: "DESCONHECIDO" }) },
  { saida: lock(29, { Years: 0 }) },
  { saida: lock(29, { DefaultEventHold: { Days: -1 } }) },
  { saida: lock(7, { DefaultEventHold: { Days: 7 } }) },
  { saida: '{"ObjectLockConfiguration":{"ObjectLockEnabled":"Enabled","Rule":{"DefaultRetention":{"DefaultEventHold":{"Days":7}}}}}' },
  { saida: `{}\n${lock(29)}` },
  { rc: 254, erro: "An error occurred (AccessDenied) when calling the GetObjectLockConfiguration operation: ObjectLockConfigurationNotFoundError" },
]) {
  for (const modo of ["verificar", "aplicar"]) {
    const r = executarRetencao(modo, basico({ "get-object-lock-configuration": resposta, "put-bucket-lifecycle-configuration": { saida: "" } }));
    assert.equal(r.status, 1, `Object Lock invalido em ${modo}.`);
    assert(!r.chamadas.includes("put-bucket-lifecycle-configuration"));
  }
}

// R4-724-09: o preflight da CLI usa o mesmo contrato de destino do workflow.
for (const endpoint of [
  "https://s3.exemplo.invalid",
  "http://s3.us-east-005.backblazeb2.com",
  "https://operador@s3.us-east-005.backblazeb2.com",
  "https://s3.us-east-005.backblazeb2.com:8443",
  "https://s3.us-east-005.backblazeb2.com/extra",
  "https://s3.us-east-005.backblazeb2.com?extra=1",
  "https://s3.us--east-005.backblazeb2.com",
]) {
  assert.equal(validarConfiguracaoBackup({ ...base, B2_BACKUP_ENDPOINT: endpoint }).ok, false);
  const r = executarRetencao("aplicar", basico(), { B2_BACKUP_ENDPOINT: endpoint });
  assert.equal(r.status, 1);
  assert.deepEqual(r.chamadas, []);
}

for (const modo of ["verificar", "aplicar"]) {
  const r = executarRetencao(modo, basico(), { OCTACLIN_BACKUP_IMUTABILIDADE_OBRIGATORIA: "TRUE" });
  assert.equal(r.status, 1);
  assert.deepEqual(r.chamadas, []);
}

// R4-724-03: aplicar so grava depois do preflight e confere a regra efetiva depois da gravacao.
const lifecycleAntigo = JSON.stringify({ Rules: [{ ID: "octaclin-weekly", Filter: { Prefix: "weekly/" }, Status: "Enabled", Expiration: { Days: 93 } }] });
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
// R4-724-07: somente a ausencia explicita do lifecycle anterior permite aplicar sem politica para ler.
for (const resposta of [
  { saida: "nao-json" },
  { saida: "{}" },
  { saida: '{"Rules":[]}' },
  { saida: '{"Rules":[{}]}' },
  { saida: '{"Rules":[{"Status":"Enabled","Expiration":{}}]}' },
  { saida: '{"Rules":[{"Status":"Enabled","Filter":{"Prefix":1},"Expiration":{"Days":93}}]}' },
  { saida: '{"Rules":[{"Status":"Enabled","Filter":{"Prefix":"weekly/"},"Transitions":[{}]}]}' },
  { rc: 254, erro: "An error occurred (AccessDenied) when calling the GetBucketLifecycleConfiguration operation: NoSuchLifecycleConfiguration" },
  { rc: 254, erro: "falha de rede" },
]) {
  const r = executarRetencao("aplicar", basico({ "get-bucket-lifecycle-configuration": resposta, "put-bucket-lifecycle-configuration": { saida: "" } }));
  assert.equal(r.status, 1);
  assert(!r.chamadas.includes("put-bucket-lifecycle-configuration"), "Preflight ilegivel barra o PUT.");
}
{
  const r = executarRetencao("aplicar", basico({
    "get-bucket-lifecycle-configuration": { rc: 254, erro: "An error occurred (NoSuchLifecycleConfiguration) when calling the GetBucketLifecycleConfiguration operation: No lifecycle configuration" },
    "put-bucket-lifecycle-configuration": { saida: "" },
    aposPut: { saida: politicaVersionada },
  }));
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.chamadas.slice(-3), ["get-bucket-lifecycle-configuration", "put-bucket-lifecycle-configuration", "get-bucket-lifecycle-configuration"]);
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

// R4-724-05: inventario do fluxo real separa pendencia legada de bloqueios que impedem a gravacao.
const versaoLegada = {
  bucketId: "id-sintetico", fileId: "versao-sintetica", fileName: "monthly/versao-sintetica.dump", action: "upload",
  uploadTimestamp: Date.now() - 31 * 86_400_000,
  fileRetention: { isClientAuthorizedToRead: true, value: { mode: null } },
  legalHold: { isClientAuthorizedToRead: true, value: null },
};
{
  const resposta = basico({ "put-bucket-lifecycle-configuration": { saida: "" } });
  const pendencia = executarRetencao("aplicar", resposta, {}, [versaoLegada]);
  assert.equal(pendencia.status, 0, pendencia.stderr);
  assert.match(pendencia.saidas, /^retencao=pendencia_expiracao_legada$/m);
  assert.match(pendencia.saidas, /^versoes_pendentes_expiracao=1$/m);
  assert(pendencia.chamadas.includes("put-bucket-lifecycle-configuration"));
  const hold = executarRetencao("aplicar", resposta, {}, [{ ...versaoLegada, legalHold: { ...versaoLegada.legalHold, value: "on" } }]);
  assert.equal(hold.status, 1);
  assert(!hold.chamadas.includes("put-bucket-lifecycle-configuration"));
  assert.doesNotMatch(hold.stderr, /versao-sintetica/);
}
{
  const instante = Date.now() - 60_000;
  const snapshot = new Date(instante).toISOString();
  const arquivo = "octaclin-postgres-20261220T080000Z.dump";
  const destinos = calcularDestinosBackup(arquivo, new Date(instante)).destinos;
  const versoes = destinos.flatMap((chave) => [chave, `${chave}.sha256`].map((fileName) =>
    ({ ...versaoLegada, fileName, uploadTimestamp: instante + 1000 })));
  const argumentos = ["verificar-pos-upload", arquivo, snapshot, "nao_comprovada", "padrao"];
  const r = executarRetencao(argumentos, {}, {}, versoes);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.saidas, /^retencao=comprovado_no_inventario$/m);
  assert.deepEqual(r.chamadas, []);
  const incompleto = executarRetencao(argumentos, {}, {}, versoes.slice(1));
  assert.equal(incompleto.status, 1);
  assert.equal(incompleto.saidas, "");
  assert.equal(executarRetencao(argumentos.slice(0, 4), {}, {}, versoes).status, 1, "O tipo de copia e obrigatorio.");
  assert.equal(executarRetencao([...argumentos.slice(0, 4), "outro"], {}, {}, versoes).status, 1);
}
{
  // Completo do modo economico em dia util: a copia semanal precisa aparecer no inventario.
  let instante = Date.now() - 60_000;
  while (calcularDestinosBackup("octaclin-postgres-20261220T080000Z.dump", new Date(instante)).semanal) instante -= 86_400_000;
  const snapshot = new Date(instante).toISOString();
  const arquivo = "octaclin-postgres-20261220T080000Z.dump";
  const versoes = calcularDestinosBackup(arquivo, new Date(instante), { duravel: true }).destinos
    .flatMap((chave) => [chave, `${chave}.sha256`])
    .map((fileName) => ({ ...versaoLegada, fileName, uploadTimestamp: instante + 1000 }));
  assert.equal(versoes.length, 4);
  const argumentos = ["verificar-pos-upload", arquivo, snapshot, "nao_comprovada", "duravel"];
  assert.equal(executarRetencao(argumentos, {}, {}, versoes).status, 0);
  assert.equal(executarRetencao(argumentos, {}, {}, versoes.slice(0, 2)).status, 1);
}
assert.match(workflow, /bash scripts\/backup-retencao-b2\.sh verificar/);
assert.match(workflow, /backup-retencao-b2\.sh verificar-pos-upload/);
assert.doesNotMatch(workflow, /put-bucket-lifecycle-configuration/, "O workflow operacional nunca grava o lifecycle.");
assert.doesNotMatch(workflow, /configurar_retencao/);

console.log("Contrato de backup de producao validado.");
