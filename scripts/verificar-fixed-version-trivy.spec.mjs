import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { agruparComCorrecao, montarResumo } from './verificar-fixed-version-trivy.mjs';

const SCRIPT = 'scripts/verificar-fixed-version-trivy.mjs';

// Relatorio JSON sintetico no formato do Trivy (SchemaVersion 2).
function relatorio(vulnerabilidades) {
  return {
    SchemaVersion: 2,
    ArtifactName: 'octaclin-exemplo:pr50',
    Results: [{ Target: 'octaclin-exemplo:pr50 (alpine 3.24.0)', Class: 'os-pkgs', Vulnerabilities: vulnerabilidades }],
  };
}

const v = (id, pacote, instalada, corrigida, severidade) => ({
  VulnerabilityID: id,
  PkgName: pacote,
  InstalledVersion: instalada,
  FixedVersion: corrigida,
  Severity: severidade,
});

function executar(args, env = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'fixed-version-'));
  const resumo = join(dir, 'resumo.md');
  writeFileSync(resumo, '');
  const r = spawnSync(process.execPath, [SCRIPT, ...args], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH, GITHUB_STEP_SUMMARY: resumo, ...env },
  });
  return { ...r, resumo: readFileSync(resumo, 'utf8') };
}

function gravar(conteudo) {
  const dir = mkdtempSync(join(tmpdir(), 'fixed-version-'));
  const caminho = join(dir, 'relatorio.json');
  writeFileSync(caminho, typeof conteudo === 'string' ? conteudo : JSON.stringify(conteudo));
  return caminho;
}

test('agrupa por pacote, versao instalada e corrigida, com a maior severidade e as CVEs', () => {
  const grupos = agruparComCorrecao(
    relatorio([
      v('CVE-2026-0001', 'openssl', '3.5.9-1', '3.5.10-1', 'LOW'),
      v('CVE-2026-0002', 'openssl', '3.5.9-1', '3.5.10-1', 'HIGH'),
      v('CVE-2026-0003', 'busybox', '1.37.0-r31', '1.37.0-r32', 'MEDIUM'),
      v('CVE-2026-0002', 'openssl', '3.5.9-1', '3.5.10-1', 'HIGH'),
    ]),
  );
  assert.deepEqual(grupos, [
    { pacote: 'busybox', instalada: '1.37.0-r31', corrigida: '1.37.0-r32', severidade: 'MEDIUM', cves: ['CVE-2026-0003'] },
    { pacote: 'openssl', instalada: '3.5.9-1', corrigida: '3.5.10-1', severidade: 'HIGH', cves: ['CVE-2026-0001', 'CVE-2026-0002'] },
  ]);
});

test('ignora vulnerabilidade sem versao corrigida, mesmo se o filtro do scanner falhar', () => {
  const grupos = agruparComCorrecao(
    relatorio([v('CVE-2026-0004', 'libc6', '2.41-12', '', 'HIGH'), { ...v('CVE-2026-0005', 'perl-base', '5.40', undefined, 'LOW') }]),
  );
  assert.deepEqual(grupos, []);
});

test('relatorio sem Results ou sem Vulnerabilities vale como zero', () => {
  assert.deepEqual(agruparComCorrecao({ SchemaVersion: 2 }), []);
  assert.deepEqual(agruparComCorrecao({ SchemaVersion: 2, Results: [{ Target: 'x' }] }), []);
});

test('resumo em markdown lista imagem, pacote, versoes, severidade e CVEs', () => {
  const md = montarResumo('backend', [
    { pacote: 'busybox', instalada: '1.37.0-r31', corrigida: '1.37.0-r32', severidade: 'HIGH', cves: ['CVE-2026-0003'] },
  ]);
  assert.match(md, /backend/);
  assert.match(md, /\| busybox \| 1\.37\.0-r31 \| 1\.37\.0-r32 \| HIGH \| CVE-2026-0003 \|/);
  assert.match(montarResumo('web', []), /Nenhum pacote com versao corrigida/);
});

test('modo aviso: encontra correcao, escreve o resumo e nao falha', () => {
  const caminho = gravar(relatorio([v('CVE-2026-0003', 'busybox', '1.37.0-r31', '1.37.0-r32', 'HIGH')]));
  const r = executar(['--imagem', 'backend', '--relatorio', caminho]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.resumo, /\| busybox \| 1\.37\.0-r31 \| 1\.37\.0-r32 \| HIGH \|/);
  assert.match(r.stdout, /busybox 1\.37\.0-r31 -> 1\.37\.0-r32/);
});

test('modo falhar: reprova quando ha pacote com versao corrigida', () => {
  const caminho = gravar(relatorio([v('CVE-2026-0003', 'busybox', '1.37.0-r31', '1.37.0-r32', 'HIGH')]));
  const r = executar(['--imagem', 'backend', '--relatorio', caminho, '--falhar']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /1 pacote\(s\) com versao corrigida na imagem backend/);
});

test('modo falhar: passa quando nao ha nada corrigivel', () => {
  const caminho = gravar(relatorio([v('CVE-2026-0004', 'libc6', '2.41-12', '', 'HIGH')]));
  const r = executar(['--imagem', 'ia-service', '--relatorio', caminho, '--falhar']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.resumo, /Nenhum pacote com versao corrigida/);
});

test('falha fechado com relatorio ausente, ilegivel ou fora do formato, mesmo no modo aviso', () => {
  assert.equal(executar(['--imagem', 'web', '--relatorio', '/nao/existe.json']).status, 2);
  assert.equal(executar(['--imagem', 'web', '--relatorio', gravar('{nao e json')]).status, 2);
  assert.equal(executar(['--imagem', 'web', '--relatorio', gravar({ SchemaVersion: 1 })]).status, 2);
  assert.equal(executar(['--imagem', 'web', '--relatorio', gravar({ SchemaVersion: 2, Results: {} })]).status, 2);
});

test('exige imagem e relatorio e recusa nome de imagem fora do padrao', () => {
  assert.equal(executar(['--relatorio', gravar(relatorio([]))]).status, 2);
  assert.equal(executar(['--imagem', 'web']).status, 2);
  assert.equal(executar(['--imagem', 'web`|x', '--relatorio', gravar(relatorio([]))]).status, 2);
});

test('texto vindo do relatorio nao quebra a tabela markdown', () => {
  const md = montarResumo('web', [
    { pacote: 'pac|ote', instalada: '1\n2', corrigida: '3', severidade: 'LOW', cves: ['CVE-1'] },
  ]);
  assert.doesNotMatch(md, /pac\|ote/);
  assert.doesNotMatch(md, /1\n2/);
});

test('workflow Trivy roda o verificador em cada imagem e so reprova no agendado ou manual', () => {
  const wf = readFileSync('.github/workflows/trivy.yml', 'utf8');
  assert.match(wf, /scan-type: image\n\s+image-ref: octaclin-\$\{\{ matrix\.nome \}\}:pr50\n\s+scanners: vuln\n\s+ignore-unfixed: true\n\s+format: json\n\s+output: trivy-fixed-\$\{\{ matrix\.nome \}\}\.json\n\s+exit-code: "0"/);
  assert.match(wf, /FALHAR_FIXED_VERSION: \$\{\{ github\.event_name == 'schedule' \|\| github\.event_name == 'workflow_dispatch' \}\}/);
  assert.match(wf, /node scripts\/verificar-fixed-version-trivy\.mjs --imagem "\$IMAGEM" --relatorio "trivy-fixed-\$IMAGEM\.json"/);
  // O verificador e o ultimo passo, para o SARIF e o SBOM sairem mesmo quando ele reprova.
  const passos = wf.slice(wf.indexOf('validar-imagens:'), wf.indexOf('atestar-sbom:'));
  const ultimo = passos.lastIndexOf('- name:');
  assert.match(passos.slice(ultimo), /Verificar pacotes com versao corrigida/);
});

test('FALHAR_FIXED_VERSION=true liga o modo falhar sem a flag', () => {
  const caminho = gravar(relatorio([v('CVE-2026-0003', 'busybox', '1.37.0-r31', '1.37.0-r32', 'HIGH')]));
  assert.equal(executar(['--imagem', 'web', '--relatorio', caminho], { FALHAR_FIXED_VERSION: 'true' }).status, 1);
  assert.equal(executar(['--imagem', 'web', '--relatorio', caminho], { FALHAR_FIXED_VERSION: 'false' }).status, 0);
});
