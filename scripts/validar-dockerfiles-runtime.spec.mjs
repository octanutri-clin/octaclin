import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const dockerfiles = [
  'octaclin-backend/Dockerfile',
  'octaclin-web/Dockerfile',
  'octaclin-ai-service/Dockerfile',
];

// SQ-2026-259 (2026-12-01): a base node 22.23.5-alpine3.24 ainda traz libssl3/libcrypto3 3.5.9-r0;
// o Alpine v3.24/main publica a correcao (3.5.9-r1 em diante). Versao minima, sem pin exato: o build
// falha se o repositorio nao entregar a correcao e vira no-op quando a base ja a trouxer.
test('Node usa uma base compartilhada com zlib e OpenSSL corrigidos antes dos estagios de aplicacao', () => {
  for (const caminho of dockerfiles.slice(0, 2)) {
    const conteudo = readFileSync(caminho, 'utf8');
    // SQ-2026-261 (2026-12-11): busybox, busybox-binsh e ssl_client 1.37.0-r31 -> correcao 1.37.0-r32 (CVE-2026-140044).
    assert.match(conteudo, /^FROM node:[^\n]+ AS base\nRUN apk add --no-cache --upgrade zlib=1\.4-r0 'libssl3>=3\.5\.9-r1' 'libcrypto3>=3\.5\.9-r1' 'busybox>=1\.37\.0-r32' 'busybox-binsh>=1\.37\.0-r32' 'ssl_client>=1\.37\.0-r32'$/m);
    assert.equal((conteudo.match(/^FROM .+ AS base$/gm) ?? []).length, 1);
    for (const [origem, estagio] of [['base', 'ferramentas'], ['ferramentas', 'deps'], ['ferramentas', 'build'], ['ferramentas', 'deps-prod'], ['base', 'runtime']]) {
      assert.match(conteudo, new RegExp(`^FROM ${origem} AS ${estagio}$`, 'm'));
    }
  }
});

// O Node 26 nao traz o Corepack. Ele vem do registro oficial, e sem versao exata e hash o build aceitaria qualquer conteudo.
test('o Corepack entra em versao exata e conferido por SHA-512, so no estagio de ferramentas', () => {
  for (const caminho of dockerfiles.slice(0, 2)) {
    const conteudo = readFileSync(caminho, 'utf8').replace(/\r\n/g, '\n');
    const estagios = conteudo.split(/^(?=FROM )/m).slice(1);
    const ferramentas = estagios.find((estagio) => /^FROM base AS ferramentas$/m.test(estagio)) ?? '';
    assert.match(ferramentas, /wget -qO \/tmp\/corepack\.tgz https:\/\/registry\.npmjs\.org\/corepack\/-\/corepack-\d+\.\d+\.\d+\.tgz \\\n {2}&& echo "[0-9a-f]{128} {2}\/tmp\/corepack\.tgz" \| sha512sum -c - \\\n {2}&& npm install --global --ignore-scripts /);
    assert.equal(estagios.filter((estagio) => /corepack (?:enable|prepare)|\bnpm install/.test(estagio)).length, 1, caminho);
  }
});

function estagioFinal(conteudo) {
  const normalizado = conteudo.replace(/\r\n/g, '\n');
  const indice = normalizado.lastIndexOf('\nFROM ');
  return indice >= 0 ? normalizado.slice(indice + 1) : normalizado;
}

// Um `FROM` referencia uma imagem remota (que precisa de digest) OU um estagio
// local ja definido (`FROM build AS runtime`), que nao deve exigir digest. Para
// nao marcar estagio local como imagem remota, coletamos os aliases `AS <nome>`
// na ordem em que aparecem e so exigimos digest quando a referencia nao e um
// alias conhecido ate aquele ponto.
function instrucoesFrom(conteudo) {
  const aliases = new Set();
  const remotas = [];
  for (const linha of conteudo.split('\n')) {
    const m = linha.match(/^\s*FROM\s+(--platform=\S+\s+)?(\S+)(?:\s+AS\s+(\S+))?/i);
    if (!m) continue;
    const referencia = m[2];
    const alias = m[3];
    if (!aliases.has(referencia.toLowerCase())) {
      remotas.push({ referencia, linha: linha.trim() });
    }
    if (alias) aliases.add(alias.toLowerCase());
  }
  return remotas;
}

test('os tres artefatos finais executam sem root e declaram healthcheck', () => {
  for (const caminho of dockerfiles) {
    const runtime = estagioFinal(readFileSync(caminho, 'utf8'));
    const usuario = runtime.match(/^USER\s+([^\s#]+)/m)?.[1];

    assert.ok(usuario, `${caminho}: estagio final precisa declarar USER.`);
    assert.notEqual(usuario.toLowerCase(), 'root', `${caminho}: USER root nao e permitido.`);
    assert.notEqual(usuario, '0', `${caminho}: USER 0 (root numerico) nao e permitido.`);
    assert.match(runtime, /^HEALTHCHECK\s+/m, `${caminho}: estagio final precisa declarar HEALTHCHECK.`);
  }
});

// PR 50: imutabilidade. Toda imagem remota deve ser fixada por digest sha256; a
// tag humana pode permanecer como legibilidade, mas o digest e a ancora real.
test('toda imagem base remota e fixada por digest sha256 imutavel', () => {
  for (const caminho of dockerfiles) {
    const conteudo = readFileSync(caminho, 'utf8');
    for (const { referencia, linha } of instrucoesFrom(conteudo)) {
      assert.match(
        referencia,
        /@sha256:[0-9a-f]{64}$/,
        `${caminho}: base remota sem digest imutavel -> "${linha}". Fixe com @sha256:<64 hex>.`,
      );
    }
  }
});

test('nenhuma base remota usa a tag mutavel latest', () => {
  for (const caminho of dockerfiles) {
    const conteudo = readFileSync(caminho, 'utf8');
    for (const { referencia, linha } of instrucoesFrom(conteudo)) {
      assert.doesNotMatch(referencia, /:latest(@|$)/, `${caminho}: tag latest e proibida -> "${linha}".`);
    }
  }
});

// PR 50: reducao de superficie. Ferramenta de build/instalacao nao deve rodar no
// estagio final. Cada base traz o gerenciador (pnpm/pip) so no estagio de deps.
test('o estagio final nao executa gerenciador de pacotes nem instalacao', () => {
  const proibidos = [
    /\bpnpm\s+install\b/,
    /\bnpm\s+(?:ci|install)\b/,
    /\bcorepack\s+(?:enable|prepare)\b/,
    /\bpip\s+install\b/,
    /\bapk\s+add\b/,
    /\bapt-get\s+install\b/,
  ];
  for (const caminho of dockerfiles) {
    const runtime = estagioFinal(readFileSync(caminho, 'utf8'));
    for (const padrao of proibidos) {
      assert.doesNotMatch(
        runtime,
        padrao,
        `${caminho}: estagio final nao deve executar "${padrao}". Resolva em estagio anterior e copie o artefato.`,
      );
    }
  }
});

// PR 50: sem secrets em layer/history. Bloqueia os vetores obvios de secret
// persistido: ARG/ENV de token/senha, COPY de .env e download-and-run.
test('os Dockerfiles nao introduzem secrets nem download inseguro', () => {
  for (const caminho of dockerfiles) {
    const conteudo = readFileSync(caminho, 'utf8');
    assert.doesNotMatch(
      conteudo,
      /^\s*(?:ARG|ENV)\s+\w*(?:TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|PRIVATE_?KEY)\b/im,
      `${caminho}: nao declare secret via ARG/ENV; use BuildKit secret mount se necessario.`,
    );
    assert.doesNotMatch(conteudo, /^\s*COPY\s+[^\n]*\.env\b/im, `${caminho}: nao copie .env para a imagem.`);
    assert.doesNotMatch(conteudo, /curl\s+[^\n|]*\|\s*(?:sh|bash)\b/i, `${caminho}: "curl | sh" e proibido.`);
    assert.doesNotMatch(conteudo, /^\s*ADD\s+https?:\/\//im, `${caminho}: ADD remoto inseguro; use COPY versionado.`);
  }
});

test('healthchecks usam runtimes ja presentes nas imagens, sem instalar curl', () => {
  const backend = estagioFinal(readFileSync('octaclin-backend/Dockerfile', 'utf8'));
  const web = estagioFinal(readFileSync('octaclin-web/Dockerfile', 'utf8'));
  const ia = estagioFinal(readFileSync('octaclin-ai-service/Dockerfile', 'utf8'));

  assert.match(backend, /HEALTHCHECK[^\n]*CMD \["node", "-e"/);
  assert.match(web, /HEALTHCHECK[^\n]*CMD \["node", "-e"/);
  assert.match(ia, /HEALTHCHECK[^\n]*CMD \["python", "-c"/);

  for (const [caminho, runtime] of [
    ['octaclin-backend/Dockerfile', backend],
    ['octaclin-web/Dockerfile', web],
    ['octaclin-ai-service/Dockerfile', ia],
  ]) {
    assert.doesNotMatch(runtime, /\b(?:apk|apt-get)\b[^\n]*\bcurl\b/, `${caminho}: curl nao deve ser adicionado so para o probe.`);
  }
});

test('o runtime web nao depende do cache Corepack preparado como root', () => {
  const web = estagioFinal(readFileSync('octaclin-web/Dockerfile', 'utf8'));

  assert.doesNotMatch(web, /^CMD \["pnpm"/m);
  assert.match(web, /^CMD \["node", "node_modules\/next\/dist\/bin\/next", "start"\]/m);
});

test('o runtime web remove o npm global e as interfaces de package manager', () => {
  const web = estagioFinal(readFileSync('octaclin-web/Dockerfile', 'utf8'));
  const inicioLimpeza = web.indexOf('RUN rm -rf \\\n');
  assert.notEqual(inicioLimpeza, -1, 'octaclin-web/Dockerfile: runtime precisa declarar a limpeza da base oficial.');

  const proximaCopia = web.indexOf('\nCOPY ', inicioLimpeza);
  assert.notEqual(proximaCopia, -1, 'octaclin-web/Dockerfile: limpeza deve ocorrer antes da copia dos artefatos.');
  const limpeza = web.slice(inicioLimpeza, proximaCopia);

  for (const caminho of [
    '/usr/local/lib/node_modules/npm',
    '/usr/local/lib/node_modules/corepack',
    '/usr/local/bin/npm',
    '/usr/local/bin/npx',
    '/usr/local/bin/pnpm',
    '/usr/local/bin/pnpx',
    '/usr/local/bin/corepack',
  ]) {
    assert.ok(limpeza.includes(caminho), `octaclin-web/Dockerfile: runtime ainda nao remove ${caminho}.`);
  }
});

test('o runtime backend remove o npm global e as interfaces de package manager', () => {
  const backend = estagioFinal(readFileSync('octaclin-backend/Dockerfile', 'utf8'));
  const inicioLimpeza = backend.indexOf('RUN rm -rf \\\n');
  assert.notEqual(inicioLimpeza, -1, 'octaclin-backend/Dockerfile: runtime precisa declarar a limpeza da base oficial.');

  const proximaCopia = backend.indexOf('\nCOPY ', inicioLimpeza);
  assert.notEqual(proximaCopia, -1, 'octaclin-backend/Dockerfile: limpeza deve ocorrer antes da copia dos artefatos.');
  const limpeza = backend.slice(inicioLimpeza, proximaCopia);

  for (const caminho of [
    '/usr/local/lib/node_modules/npm',
    '/usr/local/lib/node_modules/corepack',
    '/usr/local/bin/npm',
    '/usr/local/bin/npx',
    '/usr/local/bin/pnpm',
    '/usr/local/bin/pnpx',
    '/usr/local/bin/corepack',
  ]) {
    assert.ok(limpeza.includes(caminho), `octaclin-backend/Dockerfile: runtime ainda nao remove ${caminho}.`);
  }
});

// A limpeza do pip da imagem IA depende do diretorio versionado da base
// (`/usr/local/lib/python3.X/...`). Depois do bump para 3.15 (#481) o Dockerfile e
// o harness continuaram apontando para 3.14: o `test ! -e` do harness passava por
// o caminho nem existir e o pip vendorizado (certifi, urllib3, msgpack, setuptools)
// voltou a imagem sem nenhum gate perceber. Por isso a versao e derivada da tag da
// propria base, nunca digitada de novo.
function pythonMenorDaBaseIa() {
  const dockerfile = readFileSync('octaclin-ai-service/Dockerfile', 'utf8');
  const bases = [...dockerfile.matchAll(/^FROM python:(\d+\.\d+)\.\d+[\w.-]*@sha256:/gm)].map((m) => m[1]);
  assert.ok(bases.length >= 1, 'octaclin-ai-service/Dockerfile: base python:X.Y.Z nao encontrada.');
  assert.match(dockerfile, /^FROM base AS build$/m, 'octaclin-ai-service/Dockerfile: build precisa derivar da base compartilhada.');
  assert.match(dockerfile, /^FROM base AS runtime$/m, 'octaclin-ai-service/Dockerfile: runtime precisa derivar da base compartilhada.');
  assert.equal(new Set(bases).size, 1, 'octaclin-ai-service/Dockerfile: estagios com versoes de Python diferentes.');
  return bases[0];
}

test('o runtime IA remove o pip global e os componentes vendorizados da imagem base', () => {
  const ia = estagioFinal(readFileSync('octaclin-ai-service/Dockerfile', 'utf8'));
  const inicioLimpeza = ia.indexOf('RUN rm -rf \\\n');
  assert.notEqual(inicioLimpeza, -1, 'octaclin-ai-service/Dockerfile: runtime precisa declarar a limpeza do pip da base.');

  const proximaCopia = ia.indexOf('\nCOPY ', inicioLimpeza);
  assert.notEqual(proximaCopia, -1, 'octaclin-ai-service/Dockerfile: limpeza deve ocorrer antes da copia das dependencias.');
  const limpeza = ia.slice(inicioLimpeza, proximaCopia);

  const menor = pythonMenorDaBaseIa();
  for (const caminho of [
    '/usr/local/bin/pip',
    '/usr/local/bin/pip3',
    `/usr/local/bin/pip${menor}`,
    `/usr/local/lib/python${menor}/site-packages/pip`,
    `/usr/local/lib/python${menor}/site-packages/pip-*.dist-info`,
  ]) {
    assert.ok(limpeza.includes(caminho), `octaclin-ai-service/Dockerfile: runtime ainda nao remove ${caminho}.`);
  }
});

test('o CI prova nos containers que comandos e diretorios globais estao ausentes', () => {
  const harness = readFileSync('scripts/harness-runtime-containers.sh', 'utf8');
  const workflow = readFileSync('.github/workflows/trivy.yml', 'utf8');

  assert.ok(harness.includes('COMANDOS_AUSENTES'), 'harness precisa consumir a lista de comandos ausentes.');
  assert.ok(harness.includes('CAMINHOS_AUSENTES'), 'harness precisa consumir a lista de caminhos ausentes.');
  assert.ok(
    harness.includes(`sh -c 'command -v "$1" >/dev/null 2>&1' sh "$comando"`),
    'harness deve passar o comando como argumento posicional, sem interpolar codigo de shell.',
  );
  assert.ok(
    harness.includes(`sh -c 'test ! -e "$1"' sh "$caminho"`),
    'harness deve passar o caminho como argumento posicional, sem interpolar codigo de shell.',
  );

  const inicioBackend = workflow.indexOf('- nome: backend');
  const inicioWeb = workflow.indexOf('- nome: web', inicioBackend);
  const inicioIa = workflow.indexOf('- nome: ia-service', inicioWeb);
  const fimMatriz = workflow.indexOf('\n    steps:', inicioIa);
  assert.notEqual(inicioBackend, -1, 'matriz backend nao encontrada no workflow Trivy.');
  assert.notEqual(inicioWeb, -1, 'matriz web nao encontrada no workflow Trivy.');
  assert.notEqual(inicioIa, -1, 'limite da matriz web nao encontrado no workflow Trivy.');
  assert.notEqual(fimMatriz, -1, 'limite da matriz IA nao encontrado no workflow Trivy.');
  const backend = workflow.slice(inicioBackend, inicioWeb);
  const web = workflow.slice(inicioWeb, inicioIa);
  const ia = workflow.slice(inicioIa, fimMatriz);
  for (const [nome, matriz] of [['backend', backend], ['web', web]]) {
    assert.ok(matriz.includes('comandos_ausentes: "npm npx pnpm corepack"'), `${nome}: comandos proibidos nao configurados.`);
    assert.ok(
      matriz.includes('caminhos_ausentes: "/usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack"'),
      `${nome}: caminhos proibidos nao configurados.`,
    );
  }
  assert.ok(ia.includes('comandos_ausentes: "pip pip3"'), 'ia-service: comandos pip proibidos nao configurados.');
  assert.ok(
    ia.includes(`caminhos_ausentes: "/usr/local/lib/python${pythonMenorDaBaseIa()}/site-packages/pip"`),
    'ia-service: pacote global do pip nao configurado como caminho proibido (versao do Python da base).',
  );
  assert.ok(workflow.includes('COMANDOS_AUSENTES: ${{ matrix.comandos_ausentes }}'));
  assert.ok(workflow.includes('CAMINHOS_AUSENTES: ${{ matrix.caminhos_ausentes }}'));
});

test('builds Node nao desativam a referencia de package manager verificada', () => {
  for (const caminho of ['octaclin-backend/Dockerfile', 'octaclin-web/Dockerfile']) {
    const conteudo = readFileSync(caminho, 'utf8');
    assert.doesNotMatch(
      conteudo,
      /COREPACK_ENABLE_PROJECT_SPEC\s*=\s*0/,
      `${caminho}: nao deve ignorar o packageManager verificado do projeto.`,
    );
  }
});

// O job "AI FastAPI" testava em 3.12 enquanto a imagem rodava 3.14: o código nunca era
// testado na versão que vai para produção, e um bump da imagem (ex.: #481, 3.15) passava
// verde sem teste algum na versão nova. Trava: major.minor do CI igual ao da imagem.
test('CI testa o servico de IA no mesmo Python da imagem', () => {
  const dockerfile = readFileSync('octaclin-ai-service/Dockerfile', 'utf8');
  const versoesImagem = [...dockerfile.matchAll(/^FROM python:(\d+\.\d+)[.\w-]*@sha256:[0-9a-f]{64}/gm)].map((m) => m[1]);
  assert.ok(versoesImagem.length > 0, 'Dockerfile do servico de IA sem FROM python fixado');
  assert.equal(new Set(versoesImagem).size, 1, 'estagios do servico de IA com Python diferentes');
  const ci = readFileSync('.github/workflows/ci.yml', 'utf8');
  const inicio = ci.indexOf('\n  ai-service:');
  assert.ok(inicio >= 0, 'job ai-service ausente no CI');
  const proximoJob = ci.slice(inicio + 1).search(/\n  [a-z0-9-]+:\n/);
  const job = proximoJob < 0 ? ci.slice(inicio) : ci.slice(inicio, inicio + 1 + proximoJob);
  const versaoCi = job.match(/python-version:\s*"(\d+\.\d+)"/)?.[1];
  assert.equal(versaoCi, versoesImagem[0], `CI do servico de IA em ${versaoCi}, imagem em ${versoesImagem[0]}`);
});

// SQ-2026-004: a base python:3.15.2-slim traz zlib1g 1:1.3.dfsg+really1.3.1-1+b1, anterior a
// 1:1.3.dfsg+really1.3.1-1+deb13u1 (trixie-security). A base compartilhada (nao o estagio final,
// que nao executa gerenciador de pacotes) atualiza so o zlib1g e falha o build se a versao
// instalada ficar abaixo da corrigida, sem pin exato (um pin exato quebraria quando a base
// passar a trazer a correcao ou uma posterior).
test('servico de IA atualiza o zlib1g na base compartilhada e falha fechado abaixo da versao corrigida', () => {
  const dockerfile = readFileSync('octaclin-ai-service/Dockerfile', 'utf8').replace(/\r\n/g, '\n');
  const base = dockerfile.match(/^FROM python:[^\n]+ AS base\n(?:RUN[\s\S]*?)(?=\n\n|\nFROM |(?![\s\S]))/m)?.[0] ?? '';
  assert.notEqual(base, '', 'base compartilhada com o passo de zlib1g ausente');
  assert.equal((dockerfile.match(/^FROM .+ AS base$/gm) ?? []).length, 1);
  // SQ-2026-260 (2026-12-01): glibc, libzstd1 e shadow (passwd, login.defs) tambem tem correcao no Debian.
  // SQ-2026-262 (2026-12-11): OpenSSL (libssl3t64, openssl, openssl-provider-legacy) 3.5.10-1~deb13u1.
  assert.match(base, /apt-get install -y --no-install-recommends --only-upgrade zlib1g libzstd1 libc6 libc-bin passwd login\.defs libssl3t64 openssl openssl-provider-legacy(?!=)/, 'atualiza so os pacotes com correcao, sem pin exato');
  for (const [pacote, versao] of [
    ['zlib1g', '1:1.3.dfsg+really1.3.1-1+deb13u1'],
    ['libzstd1', '1.5.7+dfsg-1+deb13u1'],
    ['libc6', '2.41-12+deb13u5'],
    ['libc-bin', '2.41-12+deb13u5'],
    ['passwd', '1:4.17.4-2+deb13u1'],
    ['login.defs', '1:4.17.4-2+deb13u1'],
    ['libssl3t64', '3.5.10-1~deb13u1'],
    ['openssl', '3.5.10-1~deb13u1'],
    ['openssl-provider-legacy', '3.5.10-1~deb13u1'],
  ]) {
    const esperado = `dpkg --compare-versions "$(dpkg-query -W -f='\${Version}' ${pacote})" ge '${versao}'`;
    assert.ok(base.includes(esperado), `reprova se ${pacote} ficar abaixo de ${versao}`);
  }
  assert.match(base, /rm -rf \/var\/lib\/apt\/lists\/\*/, 'nao deixa o indice do apt na imagem');
  assert.doesNotMatch(base, /apt-get (upgrade|dist-upgrade)/, 'nao atualiza o sistema inteiro');
  // Os estagios de aplicacao derivam da base; nenhum repete a atualizacao nem usa outra imagem.
  for (const estagio of ['build', 'runtime']) assert.match(dockerfile, new RegExp(`^FROM base AS ${estagio}$`, 'm'));
});
