#!/usr/bin/env node
// Lista os pacotes de uma imagem que ja tem versao corrigida publicada, a partir do
// relatorio JSON do Trivy gerado com --ignore-unfixed. Escreve a tabela no resumo do
// job (GITHUB_STEP_SUMMARY) e no log.
//
// Modo aviso (padrao, usado em PR e push): nunca reprova por achado.
// Modo falhar (--falhar ou FALHAR_FIXED_VERSION=true, usado no agendado e no manual):
// reprova com codigo 1 quando ha pelo menos um pacote corrigivel, para o GitHub avisar.
// Em qualquer modo, relatorio ausente, ilegivel ou fora do formato reprova com codigo 2
// (falha fechada: sem relatorio nao ha prova de que a lista esta vazia).
import { appendFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ORDEM_SEVERIDADE = ['UNKNOWN', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const NOME_IMAGEM = /^[a-z0-9][a-z0-9-]{0,62}$/;

export function agruparComCorrecao(relatorio) {
  const grupos = new Map();
  for (const resultado of relatorio.Results ?? []) {
    for (const vuln of resultado.Vulnerabilities ?? []) {
      if (typeof vuln.FixedVersion !== 'string' || vuln.FixedVersion.trim() === '') continue;
      const chave = `${vuln.PkgName}\u0000${vuln.InstalledVersion}\u0000${vuln.FixedVersion}`;
      const grupo = grupos.get(chave) ?? {
        pacote: String(vuln.PkgName),
        instalada: String(vuln.InstalledVersion),
        corrigida: vuln.FixedVersion,
        severidade: 'UNKNOWN',
        cves: [],
      };
      const severidade = String(vuln.Severity ?? 'UNKNOWN').toUpperCase();
      if (ORDEM_SEVERIDADE.indexOf(severidade) > ORDEM_SEVERIDADE.indexOf(grupo.severidade)) grupo.severidade = severidade;
      if (!grupo.cves.includes(vuln.VulnerabilityID)) grupo.cves.push(String(vuln.VulnerabilityID));
      grupos.set(chave, grupo);
    }
  }
  return [...grupos.values()]
    .map((g) => ({ ...g, cves: [...g.cves].sort() }))
    .sort((a, b) => a.pacote.localeCompare(b.pacote) || a.instalada.localeCompare(b.instalada));
}

// Texto vindo do scanner entra numa celula de tabela: sem quebra de linha, sem pipe e sem crase.
const celula = (texto) => String(texto).replace(/[\r\n]+/g, ' ').replace(/[|`]/g, '/');

export function montarResumo(imagem, grupos) {
  const titulo = `### Fixed version na imagem ${celula(imagem)}\n\n`;
  if (grupos.length === 0) return `${titulo}Nenhum pacote com versao corrigida publicada.\n\n`;
  const linhas = grupos.map(
    (g) => `| ${celula(g.pacote)} | ${celula(g.instalada)} | ${celula(g.corrigida)} | ${celula(g.severidade)} | ${g.cves.map(celula).join(', ')} |`,
  );
  return `${titulo}| Pacote | Instalada | Corrigida | Severidade | CVEs |\n| --- | --- | --- | --- | --- |\n${linhas.join('\n')}\n\n`;
}

function lerArgumentos(argv) {
  const args = { falhar: process.env.FALHAR_FIXED_VERSION === 'true' };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--falhar') args.falhar = true;
    else if (argv[i] === '--imagem') args.imagem = argv[++i];
    else if (argv[i] === '--relatorio') args.relatorio = argv[++i];
    else throw new Error(`argumento desconhecido: ${argv[i]}`);
  }
  if (!args.imagem || !NOME_IMAGEM.test(args.imagem)) throw new Error('informe --imagem com letras minusculas, digitos e hifen');
  if (!args.relatorio) throw new Error('informe --relatorio com o JSON do Trivy');
  return args;
}

function lerRelatorio(caminho) {
  const relatorio = JSON.parse(readFileSync(caminho, 'utf8'));
  if (relatorio?.SchemaVersion !== 2) throw new Error('relatorio fora do formato esperado (SchemaVersion 2)');
  if (relatorio.Results !== undefined && !Array.isArray(relatorio.Results)) throw new Error('Results precisa ser lista');
  for (const r of relatorio.Results ?? []) {
    if (r.Vulnerabilities !== undefined && r.Vulnerabilities !== null && !Array.isArray(r.Vulnerabilities)) {
      throw new Error('Vulnerabilities precisa ser lista');
    }
  }
  return relatorio;
}

function principal() {
  let args;
  let relatorio;
  try {
    args = lerArgumentos(process.argv.slice(2));
    relatorio = lerRelatorio(args.relatorio);
  } catch (erro) {
    console.error(`verificar-fixed-version-trivy: ${erro.message}`);
    return 2;
  }
  const grupos = agruparComCorrecao(relatorio);
  const resumo = montarResumo(args.imagem, grupos);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, resumo);
  for (const g of grupos) console.log(`${g.pacote} ${g.instalada} -> ${g.corrigida} (${g.severidade}; ${g.cves.join(', ')})`);
  if (grupos.length === 0) {
    console.log(`Nenhum pacote com versao corrigida na imagem ${args.imagem}.`);
    return 0;
  }
  const mensagem = `${grupos.length} pacote(s) com versao corrigida na imagem ${args.imagem}.`;
  if (args.falhar) {
    console.error(`${mensagem} Atualize a base compartilhada do Dockerfile.`);
    return 1;
  }
  console.log(`${mensagem} Modo aviso: nao reprova.`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = principal();
