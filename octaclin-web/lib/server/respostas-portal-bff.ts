import { NextResponse } from 'next/server';
import { MENSAGEM_FICHA_EM_EXCLUSAO, MENSAGENS_BACKEND_FICHA_EM_EXCLUSAO } from '@/lib/ficha-em-exclusao';
import { ErroSessaoAusente } from '@/lib/server/sessao-bff';

/**
 * Respostas do BFF do portal do paciente. Nenhum texto do backend chega ao paciente:
 * em erro, o BFF responde uma mensagem própria por status ou a tradução de uma
 * mensagem de negócio conhecida. Toda resposta sai sem cache compartilhado.
 */
export const CABECALHOS_PORTAL = Object.freeze({
  'Cache-Control': 'private, no-store',
  Vary: 'Cookie'
});

export const MENSAGENS_ERRO_PORTAL: Readonly<Record<number | 'padrao', string>> = Object.freeze({
  400: 'Confira as informações e tente de novo.',
  401: 'Sua sessão terminou. Entre novamente.',
  403: 'Esta informação não está disponível para a sua conta. Se precisar, fale com quem faz seu acompanhamento.',
  404: 'Este conteúdo não está mais disponível. Atualize a página.',
  409: 'As informações mudaram enquanto você usava a página. Atualize a página e tente de novo.',
  413: 'O conteúdo enviado é grande demais. Reduza e tente de novo.',
  422: 'Confira as informações e tente de novo.',
  429: 'Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.',
  padrao: 'Não foi possível concluir agora. Tente de novo em instantes.'
});

/** Falha do servidor ou da conexão numa ação que altera dados: o resultado é incerto (PUX-01). */
export const MENSAGEM_RESULTADO_INCERTO_PORTAL =
  'Não conseguimos confirmar se a ação foi concluída. Atualize a página para ver a situação atual antes de tentar de novo.';

/**
 * Mensagens de negócio do backend (chave, texto literal do backend) que viram um texto
 * próprio para o paciente. Só valem em 400, 409 e 422. O teste do BFF confere que cada
 * chave ainda existe no código do backend.
 */
export const TRADUCOES_ERRO_PORTAL: Readonly<Record<string, string>> = Object.freeze({
  ...Object.fromEntries(MENSAGENS_BACKEND_FICHA_EM_EXCLUSAO.map((texto) => [texto, MENSAGEM_FICHA_EM_EXCLUSAO])),
  'Informe ao menos um dado para atualizar.': 'Altere ao menos um dado antes de salvar.',
  'Aceite dos termos, política de privacidade e LGPD é obrigatório para registrar consentimento.':
    'Para registrar o consentimento, marque o aceite dos termos e da política de privacidade.',
  'Este item do plano não pode ser concluído pelo portal.': 'Este item não pode ser marcado como concluído pelo portal.',
  'Esta tarefa já foi concluída.': 'Esta tarefa já foi concluída.',
  'Tarefa cancelada não pode ser concluída.': 'Esta tarefa foi cancelada e não pode ser concluída.',
  'Esta conversa foi encerrada.': 'Esta conversa foi encerrada. Atualize a página para ver a situação atual.',
  'Informe uma mensagem.': 'Escreva uma mensagem antes de enviar.',
  'Consulta encerrada nao pode ser cancelada.': 'Esta consulta já foi encerrada e não pode ser desmarcada.',
  'Confirmação obrigatória.': 'Confirme a opção antes de continuar.',
  'Confira o termo de consentimento.': 'Confira o termo de consentimento antes de continuar.',
  'Gestação mudou. Atualize e confira novamente.': 'As informações da gestação mudaram. Atualize a página e confira de novo.',
  'Reabra a gestação antes de registrar.': 'Não é possível registrar neste acompanhamento no momento. Se precisar, fale com quem faz seu acompanhamento.'
});

/** Ignora acentos: durante um deploy, o backend pode ainda responder com o texto antigo. */
const semAcentos = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const TRADUCOES_SEM_ACENTOS = new Map(Object.entries(TRADUCOES_ERRO_PORTAL).map(([texto, propria]) => [semAcentos(texto), propria]));

const STATUS_COM_TRADUCAO = new Set([400, 409, 422]);
const LIMITE_LEITURA_ERRO = 8 * 1024;

async function lerMensagemBackend(resposta: Response): Promise<string | undefined> {
  if (Number(resposta.headers.get('content-length')) > LIMITE_LEITURA_ERRO || !resposta.body) {
    await resposta.body?.cancel().catch(() => undefined);
    return undefined;
  }
  const leitor = resposta.body.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await leitor.read();
      if (done) break;
      total += value.byteLength;
      if (total > LIMITE_LEITURA_ERRO) { await leitor.cancel(); return undefined; }
      partes.push(value);
    }
  } catch {
    return undefined;
  } finally {
    leitor.releaseLock();
  }
  try {
    const corpo = JSON.parse(Buffer.concat(partes).toString('utf8')) as { mensagem?: unknown; message?: unknown };
    const mensagem = corpo.mensagem ?? corpo.message;
    return typeof mensagem === 'string' ? mensagem : undefined;
  } catch {
    return undefined;
  }
}

/** Mensagem própria do erro: tradução de negócio (400/409/422) ou texto fixo do status. */
export function mensagemErroPortal(status: number, mensagemBackend?: string): string {
  const traducao = mensagemBackend !== undefined && STATUS_COM_TRADUCAO.has(status) ? TRADUCOES_SEM_ACENTOS.get(semAcentos(mensagemBackend)) : undefined;
  if (traducao) return traducao;
  return MENSAGENS_ERRO_PORTAL[status] ?? MENSAGENS_ERRO_PORTAL.padrao;
}

export function respostaErroPortal(status: number, mensagem = mensagemErroPortal(status)): NextResponse {
  return NextResponse.json({ mensagem }, { status, headers: CABECALHOS_PORTAL });
}

export interface OpcoesRespostaPortal {
  /** Ação que altera dados: falha 5xx ou de conexão vira resultado incerto. */
  alteraDados?: boolean;
}

function mensagemFalhaServidor(status: number, opcoes: OpcoesRespostaPortal): string {
  return opcoes.alteraDados ? MENSAGEM_RESULTADO_INCERTO_PORTAL : mensagemErroPortal(status);
}

/** Repassa o sucesso do backend sem cache; em erro, responde só a mensagem própria. */
export async function respostaPortal(resposta: Response, opcoes: OpcoesRespostaPortal = {}): Promise<NextResponse> {
  if (resposta.ok) {
    // 204, 205 e 304 não aceitam corpo na Response.
    const semCorpo = resposta.status === 204 || resposta.status === 205 || resposta.status === 304;
    if (semCorpo) await resposta.body?.cancel().catch(() => undefined);
    return new NextResponse(semCorpo ? null : await resposta.text(), {
      status: resposta.status,
      headers: { ...CABECALHOS_PORTAL, 'Content-Type': resposta.headers.get('Content-Type') ?? 'application/json' }
    });
  }
  const mensagemBackend = STATUS_COM_TRADUCAO.has(resposta.status)
    ? await lerMensagemBackend(resposta)
    : (await resposta.body?.cancel().catch(() => undefined), undefined);
  if (resposta.status >= 500) return respostaErroPortal(resposta.status, mensagemFalhaServidor(resposta.status, opcoes));
  return respostaErroPortal(resposta.status, mensagemErroPortal(resposta.status, mensagemBackend));
}

/** Sessão ausente vira 401 com mensagem própria; outras falhas viram 502 sem detalhe. */
export function respostaFalhaPortal(erro: unknown, opcoes: OpcoesRespostaPortal = {}): NextResponse {
  return erro instanceof ErroSessaoAusente ? respostaErroPortal(401) : respostaErroPortal(502, mensagemFalhaServidor(502, opcoes));
}

/** Executa a chamada ao backend e devolve sempre uma resposta saneada do portal. */
export async function encaminharPortal(chamada: () => Promise<Response>, opcoes: OpcoesRespostaPortal = {}): Promise<NextResponse> {
  try {
    return await respostaPortal(await chamada(), opcoes);
  } catch (erro) {
    return respostaFalhaPortal(erro, opcoes);
  }
}
