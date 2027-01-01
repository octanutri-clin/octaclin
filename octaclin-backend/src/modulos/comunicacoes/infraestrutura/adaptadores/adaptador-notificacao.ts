import { InternalServerErrorException } from '@nestjs/common';
import { ResultadoEnvioNotificacao } from '../../dominio/canal-notificacao';
import { CanalNotificacaoOrm } from '../canal-notificacao.orm';
import { TemplateMensagemOrm } from '../template-mensagem.orm';

export interface ContextoEnvioNotificacao {
  canal: CanalNotificacaoOrm;
  template: TemplateMensagemOrm;
  payload: Record<string, unknown>;
}

export interface AdaptadorNotificacao {
  enviar(contexto: ContextoEnvioNotificacao): Promise<ResultadoEnvioNotificacao>;
}

/**
 * R4-788-16: falha que prova que nada saiu para o destinatário (configuração, credencial ou recusa do provedor). Só ela
 * permite repetir sozinho; qualquer outro erro do adaptador pode esconder um envio aceito.
 */
export class FalhaSemEnvio extends InternalServerErrorException {}

/** Resposta 4xx é recusa. 408 fica de fora: o provedor pode ter recebido o pedido. */
export function provedorRecusou(status: number): boolean {
  return status >= 400 && status < 500 && status !== 408;
}
