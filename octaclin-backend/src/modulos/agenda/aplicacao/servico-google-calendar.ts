import { createHash } from 'crypto';
import { Injectable, InternalServerErrorException } from '@nestjs/common';
import {
  endpointTokenGoogleSeguro,
  opcoesSegurasFetchExterno
} from '../../../infraestrutura/seguranca/seguranca-integracoes-externas';

export interface CredenciaisGoogleCalendar {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  calendarId: string;
}

interface CriarEventoGoogleEntrada {
  resumo: string;
  descricao: string;
  inicioEm: Date;
  fimEm: Date;
  timezone: string;
  local?: string;
  emailConvidado?: string;
  consultaId: string;
  credenciais?: CredenciaisGoogleCalendar;
  /**
   * R4-691-44: conferência da ficha depois de obter o token OAuth, imediatamente antes de montar o POST ou o PATCH
   * (a espera pelo token pode durar o bastante para a ficha mudar). `false` não chama o Google e devolve
   * `ficha_indisponivel`. Fica a janela residual entre esta leitura e o envio (opção C).
   */
  confirmarNoEnvio?: () => Promise<boolean>;
}

interface AtualizarEventoGoogleEntrada extends CriarEventoGoogleEntrada {
  calendarId: string;
  eventId: string;
  /**
   * R4-691-43: com este callback o PATCH é condicional. A versão (etag) do evento é lida antes, a vigência é
   * conferida depois dessa leitura e o PATCH leva `If-Match`. `false` (o estado local enviado foi superado por uma
   * escrita mais nova) não escreve e devolve `remarcacao_superada`; 412 relê a versão e reconfere a vigência, até
   * `TENTATIVAS_PATCH_CONDICIONAL` vezes. Assim um PATCH atrasado nunca sobrescreve o de uma remarcação posterior:
   * se a posterior escreveu antes da leitura da versão, o commit dela também veio antes da conferência; se escreveu
   * depois, a versão mudou e o PATCH atrasado recebe 412.
   */
  confirmarVigencia?: () => Promise<boolean>;
}

const TENTATIVAS_PATCH_CONDICIONAL = 3;

interface CancelarEventoGoogleEntrada {
  calendarId: string;
  eventId: string;
  credenciais?: CredenciaisGoogleCalendar;
  /**
   * CV-02b lote 2 (R4-691-01): `false` cancela com `sendUpdates=none`, sem o aviso do Google aos convidados.
   * Usado quando a ficha está em eliminação (o paciente não é avisado) e na remoção compensatória.
   * Omitido ou `true`: comportamento normal (`sendUpdates=all`).
   */
  notificarConvidados?: boolean;
  /**
   * R4-691-44: decisão tomada depois de obter o token OAuth, imediatamente antes de montar o DELETE (a espera pelo
   * token pode durar o bastante para a ficha mudar). `silencioso` usa `sendUpdates=none`; `abortar` não chama o
   * Google e devolve `ficha_indisponivel`; `notificar` segue `notificarConvidados`.
   */
  decidirAvisoNoEnvio?: () => Promise<'notificar' | 'silencioso' | 'abortar'>;
}

export type ResultadoGoogleCalendar =
  | {
      sincronizado: true;
      calendarId: string;
      eventId: string;
      htmlLink?: string;
      /**
       * R4-691-07: presente só quando o POST desta chamada criou o evento (2xx). Na recuperação idempotente
       * (POST 409 + GET do mesmo id), o evento pode ser de outra tentativa e não é marcado.
       */
      criadoAgora?: true;
    }
  | {
      sincronizado: false;
      motivo: string;
      erro?: string;
    };

export interface EventoGoogleAlterado {
  id: string;
  status: string;
  octaclinConsultaId?: string;
  inicioEm?: Date;
  fimEm?: Date;
  /**
   * R4-691-43: horário que o OctaClin gravou no evento na última escrita (marcador privado). Igual ao horário atual
   * do evento, o estado do evento é eco de uma escrita do OctaClin, não uma edição feita no Google.
   */
  escritoPeloOctaclin?: { inicioEm: Date; fimEm: Date };
}

const JANELA_INICIAL_SINCRONIZACAO_DIAS = 30;
const HORIZONTE_INICIAL_SINCRONIZACAO_DIAS = 400;

export interface JanelaSincronizacaoGoogleCalendar {
  inicioEm: Date;
  fimEm: Date;
}

interface RespostaTokenGoogle {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface RespostaEventoGoogle {
  id?: string;
  htmlLink?: string;
  error?: { message?: string };
}

interface EventoGoogleBruto {
  id: string;
  status: string;
  htmlLink?: string;
  start?: { dateTime?: string };
  end?: { dateTime?: string };
  etag?: string;
  extendedProperties?: { private?: { octaclinConsultaId?: string; octaclinInicioEm?: string; octaclinFimEm?: string } };
}

interface RespostaListaEventosGoogle {
  items?: EventoGoogleBruto[];
  nextSyncToken?: string;
  nextPageToken?: string;
  error?: { message?: string };
}

export class SyncTokenExpiradoError extends Error {
  constructor() {
    super('Sync token do Google Calendar expirou (410); e necessario resincronizar do zero.');
    this.name = 'SyncTokenExpiradoError';
  }
}

export class TokenRevogadoError extends Error {
  constructor() {
    super('Refresh token do Google Calendar foi revogado pelo usuario.');
    this.name = 'TokenRevogadoError';
  }
}

function textoEnv(valor: unknown): string | undefined {
  return typeof valor === 'string' && valor.trim() ? valor.trim() : undefined;
}

/** Id determinístico do evento que o OctaClin cria para a consulta (o mesmo usado no POST idempotente). */
export function identificadorEventoGoogleDaConsulta(consultaId: string): string {
  return `octaclin${createHash('sha256').update(consultaId).digest('hex')}`;
}

@Injectable()
export class ServicoGoogleCalendar {
  async criarEvento(entrada: CriarEventoGoogleEntrada): Promise<ResultadoGoogleCalendar> {
    const configuracao = this.obterConfiguracao(entrada.credenciais);
    if (!configuracao) return { sincronizado: false, motivo: 'configuracao_ausente' };

    try {
      const accessToken = await this.obterAccessToken(configuracao.clientId, configuracao.clientSecret, configuracao.refreshToken);
      if (entrada.confirmarNoEnvio && !(await entrada.confirmarNoEnvio())) return { sincronizado: false, motivo: 'ficha_indisponivel' };
      const eventId = this.identificadorEvento(entrada.consultaId);
      const resposta = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(configuracao.calendarId)}/events?sendUpdates=all`,
        {
          ...opcoesSegurasFetchExterno(),
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(this.montarCorpoEvento(entrada, eventId))
        }
      );
      if (resposta.status === 409) {
        return await this.recuperarEventoCriado(configuracao.calendarId, eventId, entrada.consultaId, accessToken);
      }
      const criado = await this.lerRespostaEvento(resposta, configuracao.calendarId, 'criar evento');
      return criado.sincronizado ? { ...criado, criadoAgora: true } : criado;
    } catch (erro) {
      return {
        sincronizado: false,
        motivo: 'falha_google_calendar',
        erro: erro instanceof Error ? erro.message : 'Falha desconhecida ao sincronizar Google Calendar.'
      };
    }
  }

  async atualizarEvento(entrada: AtualizarEventoGoogleEntrada): Promise<ResultadoGoogleCalendar> {
    const configuracao = this.obterConfiguracao(entrada.credenciais, entrada.calendarId);
    if (!configuracao) return { sincronizado: false, motivo: 'configuracao_ausente' };

    try {
      const accessToken = await this.obterAccessToken(configuracao.clientId, configuracao.clientSecret, configuracao.refreshToken);
      const urlEvento = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(entrada.calendarId)}/events/${encodeURIComponent(entrada.eventId)}`;
      const condicional = Boolean(entrada.confirmarVigencia);
      for (let tentativa = 1; ; tentativa += 1) {
        const etag = condicional ? await this.lerVersaoEvento(urlEvento, accessToken) : undefined;
        if (entrada.confirmarNoEnvio && !(await entrada.confirmarNoEnvio())) return { sincronizado: false, motivo: 'ficha_indisponivel' };
        if (entrada.confirmarVigencia && !(await entrada.confirmarVigencia())) {
          return { sincronizado: false, motivo: 'remarcacao_superada' };
        }
        const resposta = await fetch(`${urlEvento}?sendUpdates=all`, {
          ...opcoesSegurasFetchExterno(),
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
            ...(etag ? { 'If-Match': etag } : {})
          },
          body: JSON.stringify(this.montarCorpoEvento(entrada))
        });
        if (condicional && resposta.status === 412 && tentativa < TENTATIVAS_PATCH_CONDICIONAL) continue;
        return await this.lerRespostaEvento(resposta, entrada.calendarId, 'atualizar evento');
      }
    } catch (erro) {
      return {
        sincronizado: false,
        motivo: 'falha_google_calendar',
        erro: erro instanceof Error ? erro.message : 'Falha desconhecida ao atualizar Google Calendar.'
      };
    }
  }

  /** R4-691-43: etag atual do evento, para o PATCH condicional. Sem etag, a escrita não é feita. */
  private async lerVersaoEvento(urlEvento: string, accessToken: string): Promise<string> {
    const resposta = await fetch(urlEvento, {
      ...opcoesSegurasFetchExterno(),
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    const corpo = (await resposta.json()) as { etag?: string };
    if (!resposta.ok || typeof corpo.etag !== 'string' || !corpo.etag) {
      throw new InternalServerErrorException(`Falha ao ler versao do evento Google Calendar: HTTP ${resposta.status}.`);
    }
    return corpo.etag;
  }

  async cancelarEvento(entrada: CancelarEventoGoogleEntrada): Promise<ResultadoGoogleCalendar> {
    const configuracao = this.obterConfiguracao(entrada.credenciais, entrada.calendarId);
    if (!configuracao) return { sincronizado: false, motivo: 'configuracao_ausente' };

    try {
      const accessToken = await this.obterAccessToken(configuracao.clientId, configuracao.clientSecret, configuracao.refreshToken);
      const decisao = entrada.decidirAvisoNoEnvio ? await entrada.decidirAvisoNoEnvio() : 'notificar';
      if (decisao === 'abortar') return { sincronizado: false, motivo: 'ficha_indisponivel' };
      const silencioso = decisao === 'silencioso' || entrada.notificarConvidados === false;
      const resposta = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(entrada.calendarId)}/events/${encodeURIComponent(entrada.eventId)}?sendUpdates=${silencioso ? 'none' : 'all'}`,
        {
          ...opcoesSegurasFetchExterno(),
          method: 'DELETE',
          headers: { Authorization: `Bearer ${accessToken}` }
        }
      );
      if (!resposta.ok && resposta.status !== 410) {
        throw new InternalServerErrorException(`Falha ao cancelar evento Google Calendar: HTTP ${resposta.status}.`);
      }
      return { sincronizado: true, calendarId: entrada.calendarId, eventId: entrada.eventId };
    } catch (erro) {
      return {
        sincronizado: false,
        motivo: 'falha_google_calendar',
        erro: erro instanceof Error ? erro.message : 'Falha desconhecida ao cancelar Google Calendar.'
      };
    }
  }

  async listarEventosAlterados(
    credenciais: CredenciaisGoogleCalendar,
    syncToken?: string
  ): Promise<{
    eventos: EventoGoogleAlterado[];
    proximoSyncToken?: string;
    janelaInicial?: JanelaSincronizacaoGoogleCalendar;
  }> {
    const accessToken = await this.obterAccessToken(credenciais.clientId, credenciais.clientSecret, credenciais.refreshToken);
    const eventos: EventoGoogleAlterado[] = [];
    let proximoSyncToken: string | undefined;
    let pageToken: string | undefined;
    const agora = new Date();
    const janelaInicial = syncToken
      ? undefined
      : {
          inicioEm: new Date(agora.getTime() - JANELA_INICIAL_SINCRONIZACAO_DIAS * 24 * 60 * 60 * 1000),
          fimEm: new Date(agora.getTime() + HORIZONTE_INICIAL_SINCRONIZACAO_DIAS * 24 * 60 * 60 * 1000)
        };

    do {
      const parametros = new URLSearchParams({ showDeleted: 'true', singleEvents: 'true' });
      if (syncToken) {
        parametros.set('syncToken', syncToken);
      } else if (janelaInicial) {
        parametros.set('timeMin', janelaInicial.inicioEm.toISOString());
        parametros.set('timeMax', janelaInicial.fimEm.toISOString());
      }
      if (pageToken) parametros.set('pageToken', pageToken);

      const resposta = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(credenciais.calendarId)}/events?${parametros.toString()}`,
        { ...opcoesSegurasFetchExterno(), headers: { Authorization: `Bearer ${accessToken}` } }
      );
      const corpo = (await resposta.json()) as RespostaListaEventosGoogle;

      if (!resposta.ok) {
        if (resposta.status === 410) throw new SyncTokenExpiradoError();
        throw new InternalServerErrorException(`Falha ao listar eventos alterados: HTTP ${resposta.status}.`);
      }

      for (const evento of corpo.items ?? []) {
        eventos.push({
          id: evento.id,
          status: evento.status,
          octaclinConsultaId: evento.extendedProperties?.private?.octaclinConsultaId,
          inicioEm: evento.start?.dateTime ? new Date(evento.start.dateTime) : undefined,
          fimEm: evento.end?.dateTime ? new Date(evento.end.dateTime) : undefined,
          ...this.horarioEscritoPeloOctaclin(evento)
        });
      }

      proximoSyncToken = corpo.nextSyncToken ?? proximoSyncToken;
      pageToken = corpo.nextPageToken;
    } while (pageToken);

    return { eventos, proximoSyncToken, janelaInicial };
  }

  async criarCanalWatch(
    credenciais: CredenciaisGoogleCalendar,
    canalId: string,
    urlWebhook: string,
    token: string
  ): Promise<{ recursoId: string; expiraEm: Date }> {
    const accessToken = await this.obterAccessToken(credenciais.clientId, credenciais.clientSecret, credenciais.refreshToken);
    const resposta = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(credenciais.calendarId)}/events/watch`,
      {
        ...opcoesSegurasFetchExterno(),
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: canalId, type: 'web_hook', address: urlWebhook, token })
      }
    );
    const corpo = (await resposta.json()) as { resourceId?: string; expiration?: string; error?: { message?: string } };
    if (!resposta.ok || !corpo.resourceId) {
      throw new InternalServerErrorException(`Falha ao criar canal de watch: HTTP ${resposta.status}.`);
    }
    return { recursoId: corpo.resourceId, expiraEm: new Date(Number(corpo.expiration ?? Date.now())) };
  }

  async pararCanalWatch(credenciais: CredenciaisGoogleCalendar, canalId: string, recursoId: string): Promise<void> {
    const accessToken = await this.obterAccessToken(credenciais.clientId, credenciais.clientSecret, credenciais.refreshToken);
    await fetch('https://www.googleapis.com/calendar/v3/channels/stop', {
      ...opcoesSegurasFetchExterno(),
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: canalId, resourceId: recursoId })
    });
  }

  private obterConfiguracao(credenciais?: CredenciaisGoogleCalendar, calendarIdPreferencial?: string) {
    if (credenciais) return credenciais;

    const clientId = textoEnv(process.env.GOOGLE_CALENDAR_CLIENT_ID);
    const clientSecret = textoEnv(process.env.GOOGLE_CALENDAR_CLIENT_SECRET);
    const refreshToken = textoEnv(process.env.GOOGLE_CALENDAR_REFRESH_TOKEN);
    const calendarId = calendarIdPreferencial ?? textoEnv(process.env.GOOGLE_CALENDAR_ID) ?? 'primary';

    if (!clientId || !clientSecret || !refreshToken) {
      return undefined;
    }

    return { clientId, clientSecret, refreshToken, calendarId };
  }

  private montarCorpoEvento(entrada: CriarEventoGoogleEntrada, eventId?: string) {
    const emailConvidado = entrada.emailConvidado?.trim();
    return {
      ...(eventId ? { id: eventId } : {}),
      summary: entrada.resumo,
      description: entrada.descricao,
      location: entrada.local,
      ...(emailConvidado ? { attendees: [{ email: emailConvidado }] } : {}),
      start: { dateTime: entrada.inicioEm.toISOString(), timeZone: entrada.timezone },
      end: { dateTime: entrada.fimEm.toISOString(), timeZone: entrada.timezone },
      extendedProperties: {
        private: {
          octaclinConsultaId: entrada.consultaId,
          octaclinInicioEm: entrada.inicioEm.toISOString(),
          octaclinFimEm: entrada.fimEm.toISOString()
        }
      }
    };
  }

  private horarioEscritoPeloOctaclin(evento: EventoGoogleBruto): { escritoPeloOctaclin?: { inicioEm: Date; fimEm: Date } } {
    const privado = evento.extendedProperties?.private;
    const inicioEm = privado?.octaclinInicioEm ? new Date(privado.octaclinInicioEm) : undefined;
    const fimEm = privado?.octaclinFimEm ? new Date(privado.octaclinFimEm) : undefined;
    if (!inicioEm || !fimEm || Number.isNaN(inicioEm.getTime()) || Number.isNaN(fimEm.getTime())) return {};
    return { escritoPeloOctaclin: { inicioEm, fimEm } };
  }

  private identificadorEvento(consultaId: string): string {
    return identificadorEventoGoogleDaConsulta(consultaId);
  }

  private async recuperarEventoCriado(
    calendarId: string,
    eventId: string,
    consultaId: string,
    accessToken: string
  ): Promise<ResultadoGoogleCalendar> {
    const resposta = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      { ...opcoesSegurasFetchExterno(), headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const evento = (await resposta.json()) as EventoGoogleBruto & { error?: { message?: string } };
    if (!resposta.ok) {
      throw new InternalServerErrorException(
        `Falha ao recuperar evento Google Calendar idempotente: HTTP ${resposta.status}.`
      );
    }
    if (evento.extendedProperties?.private?.octaclinConsultaId !== consultaId) {
      throw new InternalServerErrorException(
        'Falha ao recuperar evento Google Calendar idempotente: evento existente nao pertence a consulta.'
      );
    }
    return {
      sincronizado: true,
      calendarId,
      eventId: evento.id,
      htmlLink: evento.htmlLink
    };
  }

  private async lerRespostaEvento(resposta: Response, calendarId: string, acao: string): Promise<ResultadoGoogleCalendar> {
    const corpo = (await resposta.json()) as RespostaEventoGoogle;

    if (!resposta.ok || !corpo.id) {
      throw new InternalServerErrorException(`Falha ao ${acao} Google Calendar: HTTP ${resposta.status}.`);
    }

    return {
      sincronizado: true,
      calendarId,
      eventId: corpo.id,
      htmlLink: corpo.htmlLink
    };
  }

  private async obterAccessToken(clientId: string, clientSecret: string, refreshToken: string): Promise<string> {
    const tokenUri = endpointTokenGoogleSeguro(textoEnv(process.env.GOOGLE_CALENDAR_TOKEN_URI));
    const resposta = await fetch(tokenUri, {
      ...opcoesSegurasFetchExterno(),
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token'
      })
    });
    const corpo = (await resposta.json()) as RespostaTokenGoogle;

    if (!resposta.ok || !corpo.access_token) {
      if (corpo.error === 'invalid_grant') throw new TokenRevogadoError();
      throw new InternalServerErrorException(`Falha ao renovar token Google Calendar: HTTP ${resposta.status}.`);
    }

    return corpo.access_token;
  }
}
