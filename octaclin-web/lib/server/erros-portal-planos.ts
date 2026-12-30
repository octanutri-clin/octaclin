import { NextResponse } from 'next/server';
import { ErroSessaoAusente } from '@/lib/server/sessao-bff';
import { respostaErroPortal, respostaPortal } from '@/lib/server/respostas-portal-bff';

/**
 * Mensagens próprias do BFF para os planos alimentares do portal do paciente. Nenhum
 * texto do backend chega ao paciente (resíduo da L2 da reauditoria FOOD06 de
 * 2026-12-06). Textos revisados na etapa A UX paciente FOOD06-PORTAL-ERROS-A-2026-12-06.
 * Cabeçalhos e sucesso vêm do helper compartilhado do portal (`respostas-portal-bff`);
 * aqui ficam só os textos próprios dos planos.
 */
/** Listar e abrir plano: a tela mostra textos próprios; estes só evitam eco. */
export const MENSAGENS_ERRO_PORTAL_PLANOS: Readonly<Record<number | 'padrao', string>> = Object.freeze({
  401: 'Sua sessão terminou. Entre novamente.',
  404: 'Este plano não está mais disponível.',
  padrao: 'Não foi possível carregar o plano alimentar agora.'
});

/** Registrar troca, recusa (4xx): a tela mostra este texto ao paciente, com o botão “Atualizar plano” logo abaixo. Todos dizem que nada foi registrado. */
export const MENSAGENS_ERRO_TROCA_PORTAL: Readonly<Record<number | 'padrao', string>> = Object.freeze({
  400: 'Sua troca não foi registrada. Seu plano foi atualizado: toque em “Atualizar plano” para ver as trocas disponíveis.',
  401: 'Sua sessão terminou e a troca não foi registrada. Entre novamente e escolha a troca outra vez.',
  403: 'Sua troca não foi registrada. Esta opção não está mais liberada no seu plano. Toque em “Atualizar plano” para ver as trocas disponíveis.',
  404: 'Sua troca não foi registrada. Esta opção não está mais disponível no seu plano. Toque em “Atualizar plano” para ver as trocas disponíveis.',
  413: 'Sua troca não foi registrada. Toque em “Atualizar plano” e escolha a troca outra vez.',
  429: 'Sua troca não foi registrada. Muitas tentativas seguidas: aguarde um pouco e tente de novo.',
  padrao: 'Sua troca não foi registrada. Tente novamente em instantes.'
});

/**
 * Registrar troca com falha do servidor (5xx) ou da conexão (502/503): o pedido pode ter sido
 * gravado, então o texto não afirma nada e diz o que fazer nos dois desfechos (etapa A UX
 * paciente FOOD06-PORTAL-TROCA-INCERTA-A-2026-12-07, PUX-02).
 */
export const MENSAGEM_TROCA_RESULTADO_INCERTO =
  'Não conseguimos confirmar se sua troca foi registrada. Toque em “Atualizar plano”: se a troca já aparecer escolhida, está tudo certo. Se não aparecer, escolha de novo.';

type MensagensPortalPlanos = Readonly<Record<number | 'padrao', string>>;

export interface OpcoesPortalPlanos {
  /** Ação que altera dados: texto para 5xx e falha de conexão, quando o resultado é incerto. */
  mensagemFalhaServidor?: string;
}

/** Responde erro com mensagem própria; o corpo do backend, se houver, é descartado sem ser lido. */
export async function respostaErroPortalPlanos(
  status: number,
  mensagens: MensagensPortalPlanos,
  resposta?: Response,
  opcoes: OpcoesPortalPlanos = {}
): Promise<NextResponse> {
  await resposta?.body?.cancel().catch(() => undefined);
  const mensagem = status >= 500 && opcoes.mensagemFalhaServidor ? opcoes.mensagemFalhaServidor : mensagens[status] ?? mensagens.padrao;
  return respostaErroPortal(status, mensagem);
}

/**
 * Executa a chamada ao backend: sucesso pelo helper do portal (sem cache, 204 sem corpo);
 * erro só com a mensagem própria; sessão ausente vira 401; qualquer outra falha vira 502
 * próprio, nunca uma exceção que o Next devolveria como 500 sem `no-store`.
 */
export async function encaminharPortalPlanos(
  chamada: () => Promise<Response>,
  mensagens: MensagensPortalPlanos,
  opcoes: OpcoesPortalPlanos = {}
): Promise<NextResponse> {
  try {
    const resposta = await chamada();
    // O corpo de erro do backend nunca chega ao paciente.
    if (!resposta.ok) return await respostaErroPortalPlanos(resposta.status, mensagens, resposta, opcoes);
    return await respostaPortal(resposta);
  } catch (erro) {
    return respostaErroPortalPlanos(erro instanceof ErroSessaoAusente ? 401 : 502, mensagens, undefined, opcoes);
  }
}
