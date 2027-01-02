import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ResultadoEnvioNotificacao } from '../../dominio/canal-notificacao';
import { AdaptadorNotificacao, ContextoEnvioNotificacao, FalhaSemEnvio, provedorRecusou } from './adaptador-notificacao';
import {
  opcoesSegurasFetchExterno,
  validarSegmentosMeta
} from '../../../../infraestrutura/seguranca/seguranca-integracoes-externas';

export function resolverPhoneNumberIdWhatsappMeta(configuracao: Record<string, unknown>): string {
  return String(configuracao.phoneNumberId ?? process.env.META_WHATSAPP_PHONE_NUMBER_ID ?? '');
}

@Injectable()
export class AdaptadorWhatsAppMeta implements AdaptadorNotificacao {
  async enviar(contexto: ContextoEnvioNotificacao): Promise<ResultadoEnvioNotificacao> {
    const token = String(process.env.META_WHATSAPP_TOKEN ?? contexto.canal.configuracao.token ?? '');
    const phoneNumberId = resolverPhoneNumberIdWhatsappMeta(contexto.canal.configuracao);
    const versao = String(contexto.canal.configuracao.apiVersion ?? process.env.META_WHATSAPP_API_VERSION ?? 'v21.0');
    const destino = String(contexto.payload.destino ?? '');
    const template = String(contexto.template.codigoExterno ?? contexto.template.nome);
    const idioma = String(contexto.payload.idioma ?? contexto.template.conteudo.idioma ?? 'pt_BR');

    if (!token || !phoneNumberId || !destino) {
      throw new FalhaSemEnvio('Configuração WhatsApp incompleta.');
    }
    validarSegmentosMeta(versao, phoneNumberId);

    const resposta = await fetch(`https://graph.facebook.com/${versao}/${phoneNumberId}/messages`, {
      ...opcoesSegurasFetchExterno(),
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: destino,
        type: 'template',
        template: {
          name: template,
          language: { code: idioma },
          components: contexto.payload.components ?? contexto.template.conteudo.components ?? []
        }
      })
    });

    const corpo = (await resposta.json().catch(() => ({}))) as { messages?: Array<{ id?: string }>; error?: unknown };
    if (!resposta.ok) {
      const texto = `Falha Meta Cloud API: HTTP ${resposta.status}.`;
      throw provedorRecusou(resposta.status) ? new FalhaSemEnvio(texto) : new InternalServerErrorException(texto);
    }

    return {
      idExterno: corpo.messages?.[0]?.id,
      metadados: corpo as Record<string, unknown>
    };
  }
}
