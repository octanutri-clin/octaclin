import { MENSAGENS_BACKEND_PLANOS, MOLDES_MENSAGENS_BACKEND_PLANOS } from './mensagens-backend-planos.gerado';
import { MENSAGENS_PROPRIAS_BFF } from './sessao-bff';

/**
 * Mensagens fixas que o proxy de planos alimentares devolve em erro (L2 da
 * reauditoria FOOD06 de 2026-12-06). Para 400, 409 e 422 elas coincidem com o
 * padrão de `classificarFalhaInterface`, então a tela fica igual quando o texto
 * do backend não é aproveitado.
 */
export const MENSAGENS_FIXAS_ERRO_PLANOS: Readonly<Record<number | 'padrao', string>> = Object.freeze({
  400: 'Confira os dados informados e tente novamente.',
  401: 'Sessão necessária.',
  403: 'Operação não autorizada.',
  404: 'Conteúdo indisponível.',
  409: 'Os dados foram alterados em outra operação. Atualize e tente novamente.',
  413: 'Solicitação acima do limite.',
  422: 'Confira os dados informados e tente novamente.',
  429: 'Muitas solicitações. Tente novamente em instantes.',
  padrao: 'Serviço temporariamente indisponível.'
});

const CATALOGO = new Set(MENSAGENS_BACKEND_PLANOS);
const MOLDES = MOLDES_MENSAGENS_BACKEND_PLANOS.map(fonte => new RegExp(`^(?:${fonte})$`));
const PROPRIAS_BFF = new Set(MENSAGENS_PROPRIAS_BFF);
const LIMITE_MENSAGEM = 300;
const STATUS_COM_MENSAGEM_DO_BACKEND = new Set([400, 409, 422]);

/** Limite de leitura do corpo de erro do backend antes de projetar. */
export const LIMITE_CORPO_ERRO_PLANOS = 8 * 1024;

/**
 * Projeta o corpo de erro do backend numa mensagem segura. O texto do backend só
 * passa em 400, 409 e 422, e só se for idêntico a um literal do catálogo gerado
 * a partir do código do backend, ou, em 400, se casar com um molde de validação
 * do plano (índices, limites e campos do código). As mensagens fixas do próprio BFF (conexão,
 * cold start) passam em qualquer status. Todo o resto vira a mensagem fixa.
 */
export function projetarMensagemErroPlanos(status: number, corpo: string): string {
  const fixa = MENSAGENS_FIXAS_ERRO_PLANOS[status] ?? MENSAGENS_FIXAS_ERRO_PLANOS.padrao;
  let candidata: unknown;
  try {
    const dados: unknown = JSON.parse(corpo);
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return fixa;
    const registro = dados as Record<string, unknown>;
    candidata = typeof registro.mensagem === 'string' ? registro.mensagem : registro.message;
  } catch {
    return fixa;
  }
  if (typeof candidata !== 'string') return fixa;
  if (PROPRIAS_BFF.has(candidata)) return candidata;
  if (!STATUS_COM_MENSAGEM_DO_BACKEND.has(status) || candidata.length > LIMITE_MENSAGEM) return fixa;
  if (CATALOGO.has(candidata)) return candidata;
  // Moldes de validação do plano chegam como 400.
  return status === 400 && MOLDES.some(molde => molde.test(candidata)) ? candidata : fixa;
}
