import { cookies } from 'next/headers';
import { comEsperaDeColdStart, ehStatusColdStart, metodoIdempotente } from './cold-start-bff';
import { sessaoPossuiPermissao } from './permissoes-bff';
import { validarConfiguracaoSegurancaBff } from './seguranca-bff';
import { limparDesafioMfa, limparProvaReautenticacao, obterProvaReautenticacao } from './mfa-bff';
import { cabecalhosCorrelacaoBff, obterRequestIdBff } from './correlacao-requisicao-bff';
import { NOME_CABECALHO_CORRELACAO } from './correlacao-bff';
import { chamarBackendBff } from './chamada-backend-bff';

const nomes = {
  accessToken: 'octaclin_access_token',
  refreshToken: 'octaclin_refresh_token',
  apiUrl: 'octaclin_api_url',
  tenantSlug: 'octaclin_tenant_slug',
  email: 'octaclin_email',
  expiraEm: 'octaclin_access_expira_em',
  papel: 'octaclin_papel',
  permissoes: 'octaclin_permissoes',
  escopoDados: 'octaclin_escopo_dados',
  destinoInicial: 'octaclin_destino_inicial'
};

function obterCookieBase() {
  const { cookieSecure } = validarConfiguracaoSegurancaBff();
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: cookieSecure,
    path: '/'
  };
}

export interface RespostaToken {
  accessToken: string;
  refreshToken: string;
  tipoToken: 'Bearer';
  expiraEmSegundos: number;
  renovacaoExpiraEmSegundos?: number;
  papel?: string;
  permissoes?: string[];
  escopoDados?: string;
  destinoInicial?: string;
}

export interface SessaoBff {
  apiUrl: string;
  tenantSlug: string;
  email: string;
  accessToken: string;
  refreshToken: string;
  expiraEm: string;
  papel?: string;
  permissoes?: string[];
  escopoDados?: string;
  destinoInicial?: string;
}

export class ErroSessaoAusente extends Error {
  constructor() {
    super('Sessão ausente ou expirada.');
    this.name = 'ErroSessaoAusente';
  }
}

export class ErroApiUrlInvalida extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'ErroApiUrlInvalida';
  }
}

function codificar(valor: string) {
  return encodeURIComponent(valor);
}

function decodificar(valor: string) {
  return decodeURIComponent(valor);
}

function expiraEm(resposta: RespostaToken) {
  return new Date(Date.now() + resposta.expiraEmSegundos * 1000).toISOString();
}

export class ErroPermissaoAusente extends Error {
  constructor() {
    super('Usuário sem permissão para esta ação.');
    this.name = 'ErroPermissaoAusente';
  }
}

function codificarJson(valor: unknown) {
  return codificar(JSON.stringify(valor));
}

function decodificarJson<T>(valor: string | undefined): T | undefined {
  if (!valor) return undefined;
  try {
    return JSON.parse(decodificar(valor)) as T;
  } catch {
    return undefined;
  }
}

export function normalizarApiUrlBff(apiUrl: string): string {
  const { origensApiPermitidas } = validarConfiguracaoSegurancaBff();
  let url: URL;

  try {
    url = new URL(apiUrl);
  } catch {
    throw new ErroApiUrlInvalida('O campo API precisa ser uma URL completa, como http://localhost:3001.');
  }

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new ErroApiUrlInvalida('O campo API aceita apenas URLs HTTP ou HTTPS.');
  }

  if (url.username || url.password) {
    throw new ErroApiUrlInvalida('O campo API nao pode conter usuario ou senha na URL.');
  }

  if (url.search || url.hash) {
    throw new ErroApiUrlInvalida('O campo API deve conter apenas origem e caminho base, sem query string ou hash.');
  }

  if (origensApiPermitidas.length && !origensApiPermitidas.includes(url.origin)) {
    throw new ErroApiUrlInvalida('A origem informada no campo API nao esta autorizada para este ambiente.');
  }

  const caminhoBase = url.pathname === '/' ? '' : url.pathname.replace(/\/+$/, '');
  return `${url.origin}${caminhoBase}`;
}

export async function salvarSessaoBff(
  entrada: { apiUrl: string; tenantSlug: string; email: string },
  resposta: RespostaToken
) {
  const jar = await cookies();
  // A validade do cookie acompanha a do refresh token emitido pelo backend: um
  // cookie mais longo que o token deixaria o navegador com sessao morta.
  const maxAge = resposta.renovacaoExpiraEmSegundos ?? 60 * 60 * 24 * 30;
  const apiUrlNormalizada = normalizarApiUrlBff(entrada.apiUrl);
  const cookieBase = obterCookieBase();
  jar.set(nomes.accessToken, resposta.accessToken, { ...cookieBase, maxAge: resposta.expiraEmSegundos });
  jar.set(nomes.refreshToken, resposta.refreshToken, { ...cookieBase, maxAge });
  jar.set(nomes.apiUrl, codificar(apiUrlNormalizada), { ...cookieBase, maxAge });
  jar.set(nomes.tenantSlug, codificar(entrada.tenantSlug), { ...cookieBase, maxAge });
  jar.set(nomes.email, codificar(entrada.email), { ...cookieBase, maxAge });
  jar.set(nomes.expiraEm, expiraEm(resposta), { ...cookieBase, maxAge });
  if (resposta.papel) jar.set(nomes.papel, codificar(resposta.papel), { ...cookieBase, maxAge });
  if (resposta.permissoes) jar.set(nomes.permissoes, codificarJson(resposta.permissoes), { ...cookieBase, maxAge });
  if (resposta.escopoDados) jar.set(nomes.escopoDados, codificar(resposta.escopoDados), { ...cookieBase, maxAge });
  if (resposta.destinoInicial) jar.set(nomes.destinoInicial, codificar(resposta.destinoInicial), { ...cookieBase, maxAge });
}

export async function obterSessaoBff(): Promise<SessaoBff | null> {
  const jar = await cookies();
  const accessToken = jar.get(nomes.accessToken)?.value;
  const refreshToken = jar.get(nomes.refreshToken)?.value;
  const apiUrl = jar.get(nomes.apiUrl)?.value;
  const tenantSlug = jar.get(nomes.tenantSlug)?.value;
  const email = jar.get(nomes.email)?.value;
  const expiraEmValor = jar.get(nomes.expiraEm)?.value;
  const papel = jar.get(nomes.papel)?.value;
  const permissoes = decodificarJson<string[]>(jar.get(nomes.permissoes)?.value);
  const escopoDados = jar.get(nomes.escopoDados)?.value;
  const destinoInicial = jar.get(nomes.destinoInicial)?.value;

  if (!accessToken || !refreshToken || !apiUrl || !tenantSlug || !email || !expiraEmValor) return null;

  return {
    accessToken,
    refreshToken,
    apiUrl: decodificar(apiUrl),
    tenantSlug: decodificar(tenantSlug),
    email: decodificar(email),
    expiraEm: expiraEmValor,
    papel: papel ? decodificar(papel) : undefined,
    permissoes,
    escopoDados: escopoDados ? decodificar(escopoDados) : undefined,
    destinoInicial: destinoInicial ? decodificar(destinoInicial) : undefined
  };
}

export async function limparSessaoBff() {
  const jar = await cookies();
  Object.values(nomes).forEach((nome) => jar.delete(nome));
  await limparProvaReautenticacao();
}

function sessaoExpiraEmBreve(sessao: SessaoBff, margemMs = 60_000) {
  return new Date(sessao.expiraEm).getTime() <= Date.now() + margemMs;
}

/** Mensagens fixas escritas pelo próprio BFF; proxies podem repassá-las sem risco de eco do backend. */
export const MENSAGEM_BFF_CAMINHO_INVALIDO = 'Solicitação inválida.';
export const MENSAGEM_BFF_SEM_CONEXAO = 'Não foi possível conectar ao backend configurado para esta sessão.';
export const MENSAGEM_BFF_COLD_START = 'O backend do OctaClin esta iniciando. Tente novamente em alguns segundos.';
export const MENSAGEM_BFF_REAUTENTICAR = 'Confirme sua senha novamente para continuar.';
export const MENSAGENS_PROPRIAS_BFF: readonly string[] = Object.freeze([
  MENSAGEM_BFF_CAMINHO_INVALIDO, MENSAGEM_BFF_SEM_CONEXAO, MENSAGEM_BFF_COLD_START, MENSAGEM_BFF_REAUTENTICAR
]);

function respostaJsonBff(status: number, mensagem: string) {
  return new Response(JSON.stringify({ mensagem }), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store'
    }
  });
}

async function normalizarRespostaBackend(resposta: Response, contexto: string): Promise<Response> {
  const tipoConteudo = resposta.headers.get('Content-Type') ?? '';
  if (!tipoConteudo.includes('text/html')) return resposta;

  await resposta.text();
  return respostaJsonBff(
    502,
    `${contexto}: backend retornou HTML em vez de JSON. Verifique se o campo API aponta para o backend OctaClin.`
  );
}

async function renovarSessao(sessao: SessaoBff): Promise<SessaoBff | null> {
  let resposta: Response;
  const correlacao = await cabecalhosCorrelacaoBff();

  try {
    resposta = await chamarBackendBff(`${normalizarApiUrlBff(sessao.apiUrl)}/auth/renovar`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...correlacao },
      body: JSON.stringify({ refreshToken: sessao.refreshToken }),
      cache: 'no-store'
    });
  } catch {
    await limparSessaoBff();
    return null;
  }

  if (!resposta.ok) {
    await limparSessaoBff();
    return null;
  }

  const tokens = (await resposta.json()) as RespostaToken;
  await salvarSessaoBff(
    { apiUrl: sessao.apiUrl, tenantSlug: sessao.tenantSlug, email: sessao.email },
    tokens
  );

  return {
    ...sessao,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiraEm: expiraEm(tokens),
    papel: tokens.papel,
    permissoes: tokens.permissoes,
    escopoDados: tokens.escopoDados,
    destinoInicial: tokens.destinoInicial
  };
}

export async function obterSessaoValidaBff(): Promise<SessaoBff> {
  const sessao = await obterSessaoBff();
  if (!sessao) throw new ErroSessaoAusente();
  if (!sessaoExpiraEmBreve(sessao)) return sessao;

  const renovada = await renovarSessao(sessao);
  if (!renovada) throw new ErroSessaoAusente();
  return renovada;
}

export async function exigirPermissaoBff(permissao: string): Promise<SessaoBff> {
  const sessao = await obterSessaoValidaBff();
  if (!sessaoPossuiPermissao(sessao, permissao)) {
    throw new ErroPermissaoAusente();
  }
  return sessao;
}

/**
 * Caminho relativo seguro para o backend: começa com uma barra e não tem segmento
 * `.`/`..` (nem a forma `%2e`), que o `fetch` resolveria e levaria a outra rota.
 * `encodeURIComponent` não escapa pontos, então um parâmetro de rota `..` montado
 * em `/pacientes/${id}/...` subiria um nível. Revisão R4 da #455.
 */
export function caminhoBackendSeguro(caminho: string): boolean {
  if (typeof caminho !== 'string' || !caminho.startsWith('/') || caminho.startsWith('//')) return false;
  const semConsulta = caminho.split(/[?#]/, 1)[0];
  return semConsulta.split('/').every((segmento) => !/^(?:\.|%2e){1,2}$/i.test(segmento));
}

export async function requisitarBackendAutenticado(caminho: string, init?: RequestInit): Promise<Response> {
  if (!caminhoBackendSeguro(caminho)) return respostaJsonBff(400, MENSAGEM_BFF_CAMINHO_INVALIDO);
  let sessao = await obterSessaoValidaBff();
  let apiUrl: string;

  try {
    apiUrl = normalizarApiUrlBff(sessao.apiUrl);
  } catch {
    await limparSessaoBff();
    throw new ErroSessaoAusente();
  }

  // Ponto unico de saida das chamadas autenticadas ao backend: e aqui que o id
  // de correlacao atravessa a fronteira e passa a poder ser ligado a linha
  // gravada em `user_action_logs`. Lido uma vez so: a repeticao apos renovacao
  // de sessao precisa sair com o MESMO id da tentativa original.
  const requestId = await obterRequestIdBff();

  // Montado com `Headers`, e nao com objeto literal, por causa da caixa do
  // nome. Em objeto literal `X-Request-Id` e `x-request-id` sao duas chaves
  // distintas: o spread do chamador nao seria sobrescrito pelo nosso, e o
  // `fetch` juntaria as duas com virgula. O backend sanitiza removendo a
  // virgula e gravaria na trilha IMUTAVEL uma string comecando com texto
  // escolhido por quem chamou. `Headers.set` e case-insensitive e substitui
  // qualquer grafia, entao a ordem abaixo realmente decide o valor final.
  // Os cabecalhos sao remontados a cada tentativa porque `sessao.accessToken`
  // muda quando a renovacao acontece entre a primeira e a segunda chamada.
  const executar = () => {
    const cabecalhos = new Headers({
      Authorization: `Bearer ${sessao.accessToken}`,
      Accept: 'application/json',
      'Content-Type': 'application/json'
    });
    // `new Headers(init?.headers)` aceita as tres formas de `HeadersInit`; o
    // spread de objeto silenciaria os cabecalhos de um chamador que passasse
    // uma instancia de `Headers`, que nao tem propriedade enumeravel propria.
    for (const [nome, valor] of new Headers(init?.headers)) cabecalhos.set(nome, valor);
    cabecalhos.set(NOME_CABECALHO_CORRELACAO, requestId);

    return chamarBackendBff(`${apiUrl}${caminho}`, { ...init, headers: cabecalhos, cache: 'no-store' });
  };

  // Backend hibernado leva ~30s para subir; sem isto a espera vira 500 na tela.
  const podeRepetir = metodoIdempotente(init);

  let resposta: Response;
  try {
    resposta = await comEsperaDeColdStart(executar, podeRepetir);
  } catch {
    return respostaJsonBff(502, MENSAGEM_BFF_SEM_CONEXAO);
  }

  if (resposta.status === 401) {
    const renovada = await renovarSessao(sessao);
    if (!renovada) throw new ErroSessaoAusente();
    sessao = renovada;
    try {
      resposta = await comEsperaDeColdStart(executar, podeRepetir);
    } catch {
      return respostaJsonBff(502, MENSAGEM_BFF_SEM_CONEXAO);
    }
  }

  // Metodo que muda estado nao e repetido: devolve aviso honesto em vez do HTML
  // da borda, que a interface exibiria como falha definitiva.
  if (ehStatusColdStart(resposta.status)) {
    return respostaJsonBff(503, MENSAGEM_BFF_COLD_START);
  }

  return normalizarRespostaBackend(resposta, `Proxy BFF ${caminho}`);
}

export async function requisitarBackendReautenticado(caminho: string, init?: RequestInit): Promise<Response> {
  // Preserve a fronteira de autenticacao: cliente anonimo recebe 401 antes de
  // qualquer avaliacao da prova adicional, e uma sessao valida sem prova recebe 403.
  await obterSessaoValidaBff();
  const prova = await obterProvaReautenticacao();
  if (!prova) {
    return respostaJsonBff(403, MENSAGEM_BFF_REAUTENTICAR);
  }
  // `Headers` em vez de literal pela mesma razao do C3 acima: spread de objeto e
  // sensivel a caixa e descarta em silencio os cabecalhos de um chamador que
  // entregue uma instancia de `Headers`. Aqui nao ha risco de correlacao -- o
  // resultado passa por `requisitarBackendAutenticado`, que normaliza --, mas
  // deixar as duas formas convivendo no mesmo arquivo e o convite para a proxima
  // prova de reautenticacao ser perdida no caminho.
  const cabecalhos = new Headers(init?.headers);
  cabecalhos.set('x-octaclin-reauth', prova);

  return requisitarBackendAutenticado(caminho, { ...init, headers: cabecalhos });
}

export async function revogarSessaoAtual() {
  const sessao = await obterSessaoBff();
  if (sessao) {
    try {
      await chamarBackendBff(`${normalizarApiUrlBff(sessao.apiUrl)}/auth/sair`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(await cabecalhosCorrelacaoBff()) },
        body: JSON.stringify({ refreshToken: sessao.refreshToken }),
        cache: 'no-store'
      });
    } catch {
      // O logout local continua sendo a fonte de verdade para a interface web.
    }
  }

  await limparSessaoBff();
  await limparDesafioMfa();
}
