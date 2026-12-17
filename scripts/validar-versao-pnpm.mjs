// Gate de versao unica e exata do pnpm (PR 49).
//
// Antes deste PR o repositorio convivia com tres respostas diferentes para
// "qual pnpm?": o CI fixava apenas o major `9`, backend e web declaravam
// `pnpm@9.15.9`, raiz e mobile nao declaravam nada e os Dockerfiles chamavam
// `corepack enable` sem versao. Package manager diferente resolve dependencia
// diferente, entao o gate exige uma unica versao exata em todas as fontes.

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Fonte de verdade da versao. Ao atualizar o pnpm, altere aqui e nas fontes
// abaixo; o gate falha enquanto qualquer uma delas discordar.
export const VERSAO_PNPM_ESPERADA = '12.29.0';

export const FONTES_OBRIGATORIAS = [
  'package.json',
  join('octaclin-backend', 'package.json'),
  join('octaclin-web', 'package.json'),
  join('octaclin-mobile', 'package.json'),
  join('.github', 'workflows', 'ci.yml'),
  join('.github', 'workflows', 'staging-e2e-mutavel.yml'),
  join('octaclin-backend', 'Dockerfile'),
  join('octaclin-web', 'Dockerfile'),
];

const VERSAO_EXATA = /^\d+\.\d+\.\d+$/;
const PACKAGE_MANAGER_PNPM = /^pnpm@(\d+\.\d+\.\d+)\+sha512\.([a-f0-9]{128})$/;

function falhar(mensagem) {
  throw new Error(`Versao do pnpm inconsistente: ${mensagem}`);
}

export function extrairVersoesDeConteudo(origem, conteudo) {
  const encontradas = [];

  if (origem.endsWith('package.json')) {
    let manifesto;
    try {
      manifesto = JSON.parse(conteudo);
    } catch (erro) {
      falhar(`${origem} nao e JSON valido: ${erro.message}`);
    }
    const declarado = manifesto.packageManager;
    if (typeof declarado === 'string' && declarado.startsWith('pnpm@')) {
      const referencia = declarado.match(PACKAGE_MANAGER_PNPM);
      if (!referencia) {
        falhar(
          `${origem} declara packageManager "${declarado}"; use pnpm@X.Y.Z+sha512.<128 caracteres hexadecimais>, no formato gerado pelo Corepack.`
        );
      }
      const versao = referencia[1];
      encontradas.push({ origem, chave: 'packageManager', versao });
    }
    return encontradas;
  }

  if (origem.endsWith('.yml') || origem.endsWith('.yaml')) {
    for (const linha of conteudo.split(/\r?\n/)) {
      const env = linha.match(/^\s*PNPM_VERSION:\s*['"]?([^'"\s#]+)['"]?/);
      if (env) encontradas.push({ origem, chave: 'PNPM_VERSION', versao: env[1] });

      const acao = linha.match(/^\s*version:\s*['"]?(\d[^'"\s#]*)['"]?/);
      if (acao) encontradas.push({ origem, chave: 'pnpm/action-setup version', versao: acao[1] });
    }
    return encontradas;
  }

  if (origem.endsWith('Dockerfile')) {
    for (const linha of conteudo.split(/\r?\n/)) {
      if (!/corepack/.test(linha)) continue;
      const preparado = linha.match(/corepack\s+prepare\s+pnpm@([^\s]+)\s+--activate/);
      if (preparado) {
        encontradas.push({ origem, chave: 'corepack prepare', versao: preparado[1].split('+')[0] });
        continue;
      }
      if (/corepack\s+enable/.test(linha) && !/corepack\s+prepare/.test(conteudo)) {
        falhar(
          `${origem} usa "corepack enable" sem "corepack prepare pnpm@<versao> --activate"; a versao do package manager ficaria implicita.`
        );
      }
    }
    return encontradas;
  }

  return encontradas;
}

export function validarVersoes(versoes, { fontesObrigatorias = [], esperada = VERSAO_PNPM_ESPERADA } = {}) {
  for (const { origem, chave, versao } of versoes) {
    if (!VERSAO_EXATA.test(versao)) {
      falhar(`${origem} (${chave}) declara "${versao}"; e obrigatorio usar versao exata X.Y.Z.`);
    }
    if (versao !== esperada) {
      falhar(
        `${origem} (${chave}) declara ${versao} e a politica exige ${esperada}; as fontes divergem.`
      );
    }
  }

  const declarantes = new Set(versoes.map((entrada) => entrada.origem));
  for (const fonte of fontesObrigatorias) {
    if (!declarantes.has(fonte)) {
      falhar(`${fonte} nao declara a versao do pnpm.`);
    }
  }

  return versoes.length;
}

export function validarFontesDeVersao({ raiz = RAIZ, esperada = VERSAO_PNPM_ESPERADA } = {}) {
  const versoes = [];
  for (const fonte of FONTES_OBRIGATORIAS) {
    let conteudo;
    try {
      conteudo = readFileSync(join(raiz, fonte), 'utf8');
    } catch (erro) {
      falhar(`nao foi possivel ler ${fonte}: ${erro.message}`);
    }
    versoes.push(...extrairVersoesDeConteudo(fonte, conteudo));
  }

  const total = validarVersoes(versoes, { fontesObrigatorias: FONTES_OBRIGATORIAS, esperada });
  return `Versao do pnpm consistente em ${total} declaracoes: ${esperada}.`;
}

// Lockfile de documento unico. O pnpm 12, quando `packageManager` fixa o pnpm
// 12 ou mais novo, grava no inicio do pnpm-lock.yaml um documento YAML extra
// (`packageManagerDependencies`). Trivy le so o primeiro documento e gera SBOM
// e varredura vazios sem erro (aquasecurity/trivy#10859), e o grafo de
// dependencias do GitHub passa a ver 0 dependencias, fechando alertas do
// Dependabot como corrigidos (pnpm/pnpm#13805, dependabot-core#15904). O
// `pmOnFail: ignore` em cada pnpm-workspace.yaml mantem o documento unico;
// este gate impede que ele volte sem sinal.
export const LOCKFILES = [
  'pnpm-lock.yaml',
  join('octaclin-backend', 'pnpm-lock.yaml'),
  join('octaclin-web', 'pnpm-lock.yaml'),
  join('octaclin-mobile', 'pnpm-lock.yaml'),
];

export function validarLockfileDocumentoUnico(origem, conteudo) {
  const documentos = conteudo
    .split(/^---[ \t]*$/m)
    .filter((documento) => documento.trim().length > 0);
  if (documentos.length > 1) {
    falhar(
      `${origem} tem mais de um documento YAML (${documentos.length}); Trivy e o grafo de dependencias do GitHub ` +
        'leriam so o primeiro. Mantenha pmOnFail: ignore no pnpm-workspace.yaml e regenere o lockfile.'
    );
  }
}

export function validarLockfilesDocumentoUnico({ raiz = RAIZ } = {}) {
  for (const lockfile of LOCKFILES) {
    validarLockfileDocumentoUnico(lockfile, readFileSync(join(raiz, lockfile), 'utf8'));
  }
  return `${LOCKFILES.length} lockfiles com documento YAML unico.`;
}

if (process.argv[1] && process.argv[1].endsWith('validar-versao-pnpm.mjs')) {
  console.log(validarFontesDeVersao());
  console.log(validarLockfilesDocumentoUnico());
}
