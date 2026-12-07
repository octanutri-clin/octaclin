import { NextResponse } from 'next/server';

/**
 * Mensagens próprias do BFF para os planos alimentares do portal do paciente. Nenhum
 * texto do backend chega ao paciente (resíduo da L2 da reauditoria FOOD06 de
 * 2026-12-06). Textos revisados na etapa A UX paciente FOOD06-PORTAL-ERROS-A-2026-12-06.
 */
export const CABECALHOS_PORTAL_PLANOS = Object.freeze({
  'Content-Type': 'application/json',
  'Cache-Control': 'private, no-store',
  Vary: 'Cookie'
});

/** Listar e abrir plano: a tela mostra textos próprios; estes só evitam eco. */
export const MENSAGENS_ERRO_PORTAL_PLANOS: Readonly<Record<number | 'padrao', string>> = Object.freeze({
  401: 'Sua sessão terminou. Entre novamente.',
  404: 'Este plano não está mais disponível.',
  padrao: 'Não foi possível carregar o plano alimentar agora.'
});

/** Registrar troca: a tela mostra este texto ao paciente. Todos dizem que nada foi registrado. */
export const MENSAGENS_ERRO_TROCA_PORTAL: Readonly<Record<number | 'padrao', string>> = Object.freeze({
  400: 'Sua troca não foi registrada. Seu plano foi atualizado: recarregue a página para ver as trocas disponíveis.',
  401: 'Sua sessão terminou e a troca não foi registrada. Entre novamente e escolha a troca outra vez.',
  403: 'Sua troca não foi registrada. Esta opção não está mais liberada no seu plano. Recarregue a página para ver as trocas disponíveis.',
  404: 'Sua troca não foi registrada. Esta opção não está mais disponível no seu plano. Recarregue a página para ver o plano atualizado.',
  413: 'Sua troca não foi registrada. Recarregue a página e escolha a troca outra vez.',
  429: 'Sua troca não foi registrada. Muitas tentativas seguidas: aguarde um pouco e tente de novo.',
  padrao: 'Sua troca não foi registrada. Tente novamente em instantes.'
});

/** Responde erro com mensagem própria; o corpo do backend, se houver, é descartado sem ser lido. */
export async function respostaErroPortalPlanos(
  status: number,
  mensagens: Readonly<Record<number | 'padrao', string>>,
  resposta?: Response
): Promise<NextResponse> {
  await resposta?.body?.cancel().catch(() => undefined);
  return NextResponse.json({ mensagem: mensagens[status] ?? mensagens.padrao }, { status, headers: CABECALHOS_PORTAL_PLANOS });
}
