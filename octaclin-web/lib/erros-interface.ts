export type TipoFalhaInterface =
  | 'sessao'
  | 'permissao'
  | 'nao_encontrado'
  | 'validacao'
  | 'conflito'
  | 'indisponivel';

export interface FalhaInterface {
  tipo: TipoFalhaInterface;
  mensagem: string;
  recuperavel: boolean;
  status?: number;
  /**
   * Identificador de correlacao (`x-request-id`) para o usuario reportar ao
   * suporte. Nao contem PHI: e um UUID gerado pelo middleware, sem relacao
   * com sessao, tenant ou conteudo clinico.
   */
  requestId?: string;
}

interface ErroComStatus {
  status?: unknown;
  statusCode?: unknown;
  requestId?: unknown;
}

const PADRAO_TECNICO = /(?:internal server error|falha http|http\s*\d{3}|cannot\s+(?:get|post|put|patch|delete)|failed to fetch|networkerror|syntaxerror|typeerror|load failed|network connection was lost|connection appears to be offline|statuscode|stack trace|\/interno\/|<!doctype|<html)/i;

function statusDoErro(erro: unknown): number | undefined {
  if (!erro || typeof erro !== 'object') return undefined;
  const candidato = erro as ErroComStatus;
  const status = candidato.status ?? candidato.statusCode;
  return typeof status === 'number' && Number.isInteger(status) ? status : undefined;
}

function requestIdDoErro(erro: unknown): string | undefined {
  if (!erro || typeof erro !== 'object') return undefined;
  const candidato = (erro as ErroComStatus).requestId;
  return typeof candidato === 'string' && candidato.trim() ? candidato.trim() : undefined;
}

function mensagemDeObjeto(valor: unknown): string | undefined {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return undefined;
  const objeto = valor as Record<string, unknown>;
  for (const chave of ['mensagem', 'message', 'erro', 'error']) {
    const candidato = objeto[chave];
    if (typeof candidato === 'string' && candidato.trim()) return candidato.trim();
    const mensagemAninhada = mensagemDeObjeto(candidato);
    if (mensagemAninhada) return mensagemAninhada;
  }
  return undefined;
}

const QUEDA_DE_CONEXAO = /failed to fetch|fetch failed|load failed|networkerror|network connection was lost|connection appears to be offline/i;

/** O `fetch` que não chega ao servidor lança `TypeError` com o texto do navegador, em inglês. */
export function ehQuedaDeConexao(erro: unknown): boolean {
  return erro instanceof TypeError && QUEDA_DE_CONEXAO.test(erro.message);
}

function mensagemDoErro(erro: unknown): string | undefined {
  // Queda de conexão ou erro de programação: o texto é do navegador, nunca do servidor.
  if (erro instanceof TypeError) return undefined;
  const original = erro instanceof Error ? erro.message : typeof erro === 'string' ? erro : undefined;
  if (!original?.trim()) return undefined;
  const texto = original.trim();

  try {
    const mensagemJson = mensagemDeObjeto(JSON.parse(texto));
    return mensagemJson ?? texto;
  } catch {
    return texto;
  }
}

function mensagemEhSegura(mensagem?: string): mensagem is string {
  if (!mensagem) return false;
  const texto = mensagem.trim();
  return Boolean(texto) && texto.length <= 280 && !PADRAO_TECNICO.test(texto) && !/^[{[]/.test(texto);
}

function comTentativa(mensagemPadrao: string) {
  return `${mensagemPadrao.trim().replace(/[.!?]+$/, '')}. Tente novamente.`;
}

export function classificarFalhaInterface(erro: unknown, mensagemPadrao: string): FalhaInterface {
  const requestId = requestIdDoErro(erro);
  const resultado = classificarSemRequestId(erro, mensagemPadrao);
  return requestId ? { ...resultado, requestId } : resultado;
}

function classificarSemRequestId(erro: unknown, mensagemPadrao: string): FalhaInterface {
  const status = statusDoErro(erro);
  const mensagemRecebida = mensagemDoErro(erro);
  const mensagemSegura = mensagemEhSegura(mensagemRecebida) ? mensagemRecebida : undefined;

  if (status === 401) {
    return {
      tipo: 'sessao',
      status,
      recuperavel: true,
      mensagem: 'Sua sessão expirou. Entre novamente para continuar.'
    };
  }
  if (status === 403) {
    return {
      tipo: 'permissao',
      status,
      recuperavel: false,
      mensagem: 'Seu perfil não possui permissão para acessar este conteúdo.'
    };
  }
  if (status === 404) {
    return {
      tipo: 'nao_encontrado',
      status,
      recuperavel: false,
      mensagem: 'Este conteúdo não está mais disponível.'
    };
  }
  if (status === 400 || status === 422) {
    return {
      tipo: 'validacao',
      status,
      recuperavel: true,
      mensagem: mensagemSegura ?? 'Confira os dados informados e tente novamente.'
    };
  }
  if (status === 409) {
    return {
      tipo: 'conflito',
      status,
      recuperavel: true,
      mensagem: mensagemSegura ?? 'Os dados foram alterados em outra operação. Atualize e tente novamente.'
    };
  }

  if (status === undefined && mensagemSegura) {
    return { tipo: 'validacao', recuperavel: true, mensagem: mensagemSegura };
  }

  return {
    tipo: 'indisponivel',
    status,
    recuperavel: true,
    mensagem: comTentativa(mensagemPadrao)
  };
}

export function mensagemFalhaInterface(erro: unknown, mensagemPadrao: string): string {
  return classificarFalhaInterface(erro, mensagemPadrao).mensagem;
}

function mensagemDoServidor(erro: unknown, mensagemPadrao: string): string {
  const mensagem = erro instanceof Error ? mensagemDoErro(erro) : undefined;
  return mensagem && !PADRAO_TECNICO.test(mensagem) ? mensagem : mensagemPadrao;
}

/** Falha ao carregar: a mensagem do servidor, ou a da tela quando a internet caiu. */
export function mensagemErro(erro: unknown, mensagemPadrao: string): string {
  if (ehQuedaDeConexao(erro)) return `${mensagemPadrao.split(/[.!?]/)[0].trim()}. Confira sua internet e tente novamente.`;
  return mensagemDoServidor(erro, mensagemPadrao);
}

/** Falha ao salvar ou enviar: sem resposta, a ação pode ter sido concluída no servidor. */
export function mensagemErroAcao(erro: unknown, mensagemPadrao: string): string {
  if (ehQuedaDeConexao(erro)) return 'A conexão falhou e não sabemos se a ação foi concluída. Confira antes de repetir.';
  return mensagemDoServidor(erro, mensagemPadrao);
}
