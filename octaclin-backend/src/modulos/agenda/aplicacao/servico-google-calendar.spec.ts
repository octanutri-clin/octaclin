import { createHash } from 'crypto';
import { ServicoGoogleCalendar, SyncTokenExpiradoError } from './servico-google-calendar';

describe('ServicoGoogleCalendar', () => {
  const ambienteOriginal = process.env;

  beforeEach(() => {
    process.env = { ...ambienteOriginal };
    delete process.env.GOOGLE_CALENDAR_CLIENT_ID;
    delete process.env.GOOGLE_CALENDAR_CLIENT_SECRET;
    delete process.env.GOOGLE_CALENDAR_REFRESH_TOKEN;
    delete process.env.GOOGLE_CALENDAR_ID;
    delete process.env.GOOGLE_CALENDAR_TOKEN_URI;
    global.fetch = jest.fn() as never;
  });

  afterAll(() => {
    process.env = ambienteOriginal;
    jest.restoreAllMocks();
  });

  it('deve sinalizar configuracao ausente sem chamar a API Google', async () => {
    const servico = new ServicoGoogleCalendar();

    const resultado = await servico.criarEvento({
      resumo: 'Consulta OctaClin - Ana',
      descricao: 'Consulta agendada pelo OctaClin.',
      inicioEm: new Date('2026-07-22T12:00:00.000Z'),
      fimEm: new Date('2026-07-22T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      local: 'Consultorio central',
      emailConvidado: 'ana@example.com',
      consultaId: 'consulta-1'
    });

    expect(resultado).toEqual({ sincronizado: false, motivo: 'configuracao_ausente' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('deve renovar o token e criar evento no calendario configurado', async () => {
    process.env.GOOGLE_CALENDAR_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CALENDAR_CLIENT_SECRET = 'client-secret';
    process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'refresh-token';
    process.env.GOOGLE_CALENDAR_ID = 'octaclinsys@gmail.com';
    process.env.GOOGLE_CALENDAR_TOKEN_URI = 'https://oauth2.test/token';

    (fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: jest.fn(async () => ({ access_token: 'access-token' }))
      })
      .mockResolvedValueOnce({
        ok: true,
        json: jest.fn(async () => ({ id: 'google-event-1', htmlLink: 'https://calendar.google/event' }))
      });

    const servico = new ServicoGoogleCalendar();
    const resultado = await servico.criarEvento({
      resumo: 'Consulta OctaClin - Ana',
      descricao: 'Consulta agendada pelo OctaClin.',
      inicioEm: new Date('2026-07-22T12:00:00.000Z'),
      fimEm: new Date('2026-07-22T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      local: 'Consultorio central',
      emailConvidado: 'ana@example.com',
      consultaId: 'consulta-1'
    });

    expect(fetch).toHaveBeenNthCalledWith(
      1,
      'https://oauth2.test/token',
      expect.objectContaining({
        method: 'POST',
        body: expect.any(URLSearchParams)
      })
    );
    expect(fetch).toHaveBeenNthCalledWith(
      2,
      'https://www.googleapis.com/calendar/v3/calendars/octaclinsys%40gmail.com/events?sendUpdates=all',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer access-token' }),
        body: JSON.stringify({
          id: `octaclin${createHash('sha256').update('consulta-1').digest('hex')}`,
          summary: 'Consulta OctaClin - Ana',
          description: 'Consulta agendada pelo OctaClin.',
          location: 'Consultorio central',
          attendees: [{ email: 'ana@example.com' }],
          start: { dateTime: '2026-07-22T12:00:00.000Z', timeZone: 'America/Sao_Paulo' },
          end: { dateTime: '2026-07-22T13:00:00.000Z', timeZone: 'America/Sao_Paulo' },
          extendedProperties: { private: { octaclinConsultaId: 'consulta-1', octaclinInicioEm: '2026-07-22T12:00:00.000Z', octaclinFimEm: '2026-07-22T13:00:00.000Z' } }
        })
      })
    );
    // R4-691-07: só a criação efetiva (POST 2xx) é marcada como desta tentativa.
    expect(resultado).toEqual({
      sincronizado: true,
      calendarId: 'octaclinsys@gmail.com',
      eventId: 'google-event-1',
      htmlLink: 'https://calendar.google/event',
      criadoAgora: true
    });
  });

  it('recupera o mesmo evento quando a criacao idempotente recebe HTTP 409', async () => {
    process.env.GOOGLE_CALENDAR_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CALENDAR_CLIENT_SECRET = 'client-secret';
    process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'refresh-token';
    process.env.GOOGLE_CALENDAR_TOKEN_URI = 'https://oauth2.test/token';
    const eventId = `octaclin${createHash('sha256').update('consulta-1').digest('hex')}`;

    (fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: jest.fn(async () => ({ access_token: 'access-token' }))
      })
      .mockResolvedValueOnce({ ok: false, status: 409 })
      .mockResolvedValueOnce({
        ok: true,
        json: jest.fn(async () => ({
          id: eventId,
          htmlLink: 'https://calendar.google/evento-idempotente',
          extendedProperties: { private: { octaclinConsultaId: 'consulta-1' } }
        }))
      });

    const resultado = await new ServicoGoogleCalendar().criarEvento({
      resumo: 'Consulta OctaClin - Ana',
      descricao: 'Consulta agendada pelo OctaClin.',
      inicioEm: new Date('2026-07-22T12:00:00.000Z'),
      fimEm: new Date('2026-07-22T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      consultaId: 'consulta-1'
    });

    expect(fetch).toHaveBeenNthCalledWith(
      3,
      `https://www.googleapis.com/calendar/v3/calendars/primary/events/${eventId}`,
      expect.objectContaining({
        headers: { Authorization: 'Bearer access-token' },
        redirect: 'error',
        signal: expect.any(AbortSignal)
      })
    );
    expect(resultado).toEqual({
      sincronizado: true,
      calendarId: 'primary',
      eventId,
      htmlLink: 'https://calendar.google/evento-idempotente'
    });
  });

  it('nao vincula um evento 409 que pertence a outra consulta', async () => {
    process.env.GOOGLE_CALENDAR_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CALENDAR_CLIENT_SECRET = 'client-secret';
    process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'refresh-token';
    process.env.GOOGLE_CALENDAR_TOKEN_URI = 'https://oauth2.test/token';
    const eventId = `octaclin${createHash('sha256').update('consulta-1').digest('hex')}`;

    (fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: jest.fn(async () => ({ access_token: 'access-token' }))
      })
      .mockResolvedValueOnce({ ok: false, status: 409 })
      .mockResolvedValueOnce({
        ok: true,
        json: jest.fn(async () => ({
          id: eventId,
          extendedProperties: { private: { octaclinConsultaId: 'consulta-de-outro-fluxo' } }
        }))
      });

    const resultado = await new ServicoGoogleCalendar().criarEvento({
      resumo: 'Consulta OctaClin - Ana',
      descricao: 'Consulta agendada pelo OctaClin.',
      inicioEm: new Date('2026-07-22T12:00:00.000Z'),
      fimEm: new Date('2026-07-22T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      consultaId: 'consulta-1'
    });

    expect(resultado).toEqual(
      expect.objectContaining({
        sincronizado: false,
        motivo: 'falha_google_calendar',
        erro: expect.stringContaining('evento existente nao pertence a consulta')
      })
    );
  });

  it('deve atualizar evento existente no Google Calendar', async () => {
    process.env.GOOGLE_CALENDAR_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CALENDAR_CLIENT_SECRET = 'client-secret';
    process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'refresh-token';
    process.env.GOOGLE_CALENDAR_TOKEN_URI = 'https://oauth2.test/token';

    (fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: jest.fn(async () => ({ access_token: 'access-token' }))
      })
      .mockResolvedValueOnce({
        ok: true,
        json: jest.fn(async () => ({ id: 'google-event-1', htmlLink: 'https://calendar.google/event-editado' }))
      });

    const servico = new ServicoGoogleCalendar();
    const resultado = await servico.atualizarEvento({
      calendarId: 'octaclinsys@gmail.com',
      eventId: 'google-event-1',
      resumo: 'Consulta OctaClin - Ana',
      descricao: 'Consulta remarcada pelo OctaClin.',
      inicioEm: new Date('2026-07-23T14:00:00.000Z'),
      fimEm: new Date('2026-07-23T14:45:00.000Z'),
      timezone: 'America/Sao_Paulo',
      local: 'Sala 2',
      emailConvidado: 'ana@example.com',
      consultaId: 'consulta-1'
    });

    expect(fetch).toHaveBeenNthCalledWith(
      2,
      'https://www.googleapis.com/calendar/v3/calendars/octaclinsys%40gmail.com/events/google-event-1?sendUpdates=all',
      expect.objectContaining({
        method: 'PATCH',
        headers: expect.objectContaining({ Authorization: 'Bearer access-token' }),
        body: JSON.stringify({
          summary: 'Consulta OctaClin - Ana',
          description: 'Consulta remarcada pelo OctaClin.',
          location: 'Sala 2',
          attendees: [{ email: 'ana@example.com' }],
          start: { dateTime: '2026-07-23T14:00:00.000Z', timeZone: 'America/Sao_Paulo' },
          end: { dateTime: '2026-07-23T14:45:00.000Z', timeZone: 'America/Sao_Paulo' },
          extendedProperties: { private: { octaclinConsultaId: 'consulta-1', octaclinInicioEm: '2026-07-23T14:00:00.000Z', octaclinFimEm: '2026-07-23T14:45:00.000Z' } }
        })
      })
    );
    expect(resultado).toEqual({
      sincronizado: true,
      calendarId: 'octaclinsys@gmail.com',
      eventId: 'google-event-1',
      htmlLink: 'https://calendar.google/event-editado'
    });
  });

  it('deve cancelar evento existente no Google Calendar', async () => {
    process.env.GOOGLE_CALENDAR_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CALENDAR_CLIENT_SECRET = 'client-secret';
    process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'refresh-token';
    process.env.GOOGLE_CALENDAR_TOKEN_URI = 'https://oauth2.test/token';

    (fetch as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        json: jest.fn(async () => ({ access_token: 'access-token' }))
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 204
      });

    const servico = new ServicoGoogleCalendar();
    const resultado = await servico.cancelarEvento({
      calendarId: 'octaclinsys@gmail.com',
      eventId: 'google-event-1'
    });

    expect(fetch).toHaveBeenNthCalledWith(
      2,
      'https://www.googleapis.com/calendar/v3/calendars/octaclinsys%40gmail.com/events/google-event-1?sendUpdates=all',
      expect.objectContaining({
        method: 'DELETE',
        headers: expect.objectContaining({ Authorization: 'Bearer access-token' })
      })
    );
    expect(resultado).toEqual({
      sincronizado: true,
      calendarId: 'octaclinsys@gmail.com',
      eventId: 'google-event-1'
    });
  });

  it('R4-691-01: cancela sem avisar convidados quando notificarConvidados é false', async () => {
    process.env.GOOGLE_CALENDAR_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CALENDAR_CLIENT_SECRET = 'client-secret';
    process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'refresh-token';
    process.env.GOOGLE_CALENDAR_TOKEN_URI = 'https://oauth2.test/token';

    (fetch as jest.Mock)
      .mockResolvedValueOnce({ ok: true, json: jest.fn(async () => ({ access_token: 'access-token' })) })
      .mockResolvedValueOnce({ ok: true, status: 204 });

    const servico = new ServicoGoogleCalendar();
    await servico.cancelarEvento({ calendarId: 'octaclinsys@gmail.com', eventId: 'google-event-1', notificarConvidados: false });

    expect(fetch).toHaveBeenNthCalledWith(
      2,
      'https://www.googleapis.com/calendar/v3/calendars/octaclinsys%40gmail.com/events/google-event-1?sendUpdates=none',
      expect.objectContaining({ method: 'DELETE' })
    );
  });

  describe('R4-691-44: o aviso do cancelamento é decidido depois do token, imediatamente antes do DELETE', () => {
    function configurar() {
      process.env.GOOGLE_CALENDAR_CLIENT_ID = 'client-id';
      process.env.GOOGLE_CALENDAR_CLIENT_SECRET = 'client-secret';
      process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'refresh-token';
      process.env.GOOGLE_CALENDAR_TOKEN_URI = 'https://oauth2.test/token';
      (fetch as jest.Mock)
        .mockResolvedValueOnce({ ok: true, json: jest.fn(async () => ({ access_token: 'access-token' })) })
        .mockResolvedValueOnce({ ok: true, status: 204 });
    }
    const url = (sendUpdates: string) =>
      `https://www.googleapis.com/calendar/v3/calendars/octaclinsys%40gmail.com/events/google-event-1?sendUpdates=${sendUpdates}`;

    it('ficha que entrou em eliminação durante o OAuth: DELETE sem aviso', async () => {
      configurar();
      const chamadasNoMomento: number[] = [];
      const decidirAvisoNoEnvio = jest.fn(async () => {
        chamadasNoMomento.push((fetch as jest.Mock).mock.calls.length);
        return 'silencioso' as const;
      });
      await new ServicoGoogleCalendar().cancelarEvento({ calendarId: 'octaclinsys@gmail.com', eventId: 'google-event-1', decidirAvisoNoEnvio });
      expect(chamadasNoMomento).toEqual([1]);
      expect(fetch).toHaveBeenNthCalledWith(2, url('none'), expect.objectContaining({ method: 'DELETE' }));
    });

    it('ficha eliminada durante o OAuth: nenhum DELETE', async () => {
      configurar();
      const resultado = await new ServicoGoogleCalendar().cancelarEvento({
        calendarId: 'octaclinsys@gmail.com', eventId: 'google-event-1', decidirAvisoNoEnvio: async () => 'abortar'
      });
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(resultado).toEqual({ sincronizado: false, motivo: 'ficha_indisponivel' });
    });

    it('controle: ficha que segue ativa avisa os convidados', async () => {
      configurar();
      await new ServicoGoogleCalendar().cancelarEvento({
        calendarId: 'octaclinsys@gmail.com', eventId: 'google-event-1', decidirAvisoNoEnvio: async () => 'notificar'
      });
      expect(fetch).toHaveBeenNthCalledWith(2, url('all'), expect.objectContaining({ method: 'DELETE' }));
    });
  });

  describe('R4-691-44: POST e PATCH conferem a ficha depois do token, imediatamente antes da requisição', () => {
    function configurar() {
      process.env.GOOGLE_CALENDAR_CLIENT_ID = 'client-id';
      process.env.GOOGLE_CALENDAR_CLIENT_SECRET = 'client-secret';
      process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'refresh-token';
      process.env.GOOGLE_CALENDAR_TOKEN_URI = 'https://oauth2.test/token';
      (fetch as jest.Mock)
        .mockResolvedValueOnce({ ok: true, json: jest.fn(async () => ({ access_token: 'access-token' })) })
        .mockResolvedValueOnce({ ok: true, status: 200, json: jest.fn(async () => ({ id: 'google-event-1' })) });
    }
    const entrada = {
      resumo: 'Consulta sintetica', descricao: 'Sintetico', inicioEm: new Date('2026-07-22T12:00:00.000Z'),
      fimEm: new Date('2026-07-22T13:00:00.000Z'), timezone: 'America/Sao_Paulo', emailConvidado: 'sintetico@example.test',
      consultaId: 'consulta-1'
    };

    it.each([
      ['criarEvento', (servico: ServicoGoogleCalendar, confirmarNoEnvio: () => Promise<boolean>) =>
        servico.criarEvento({ ...entrada, confirmarNoEnvio })],
      ['atualizarEvento', (servico: ServicoGoogleCalendar, confirmarNoEnvio: () => Promise<boolean>) =>
        servico.atualizarEvento({ ...entrada, calendarId: 'octaclinsys@gmail.com', eventId: 'google-event-1', confirmarNoEnvio })]
    ])('%s: ficha que deixou de aceitar escrita durante o OAuth não chega ao Google', async (_nome, chamar) => {
      configurar();
      const chamadasNoMomento: number[] = [];
      const confirmarNoEnvio = jest.fn(async () => {
        chamadasNoMomento.push((fetch as jest.Mock).mock.calls.length);
        return false;
      });
      const resultado = await chamar(new ServicoGoogleCalendar(), confirmarNoEnvio);
      expect(chamadasNoMomento).toEqual([1]);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(resultado).toEqual({ sincronizado: false, motivo: 'ficha_indisponivel' });
    });

    it.each([
      ['criarEvento', 'POST', (servico: ServicoGoogleCalendar, confirmarNoEnvio: () => Promise<boolean>) =>
        servico.criarEvento({ ...entrada, confirmarNoEnvio })],
      ['atualizarEvento', 'PATCH', (servico: ServicoGoogleCalendar, confirmarNoEnvio: () => Promise<boolean>) =>
        servico.atualizarEvento({ ...entrada, calendarId: 'octaclinsys@gmail.com', eventId: 'google-event-1', confirmarNoEnvio })]
    ])('controle %s: ficha que segue ativa é conferida depois do OAuth e envia o %s', async (_nome, metodo, chamar) => {
      configurar();
      // R4-701-02: o callback é chamado uma vez, depois do token (1 fetch) e antes da requisição do Calendar.
      const chamadasNoMomento: number[] = [];
      const confirmarNoEnvio = jest.fn(async () => {
        chamadasNoMomento.push((fetch as jest.Mock).mock.calls.length);
        return true;
      });
      await chamar(new ServicoGoogleCalendar(), confirmarNoEnvio);
      expect(confirmarNoEnvio).toHaveBeenCalledTimes(1);
      expect(chamadasNoMomento).toEqual([1]);
      expect(fetch).toHaveBeenNthCalledWith(2, expect.any(String), expect.objectContaining({ method: metodo }));
    });
  });

  it('inclui extendedProperties.private.octaclinConsultaId ao criar evento', async () => {
    process.env.GOOGLE_CALENDAR_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CALENDAR_CLIENT_SECRET = 'client-secret';
    process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'refresh-token';

    const chamadas: Array<{ url: string; body?: string }> = [];
    global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
      chamadas.push({ url: String(url), body: init?.body as string | undefined });
      if (String(url).includes('/token')) {
        return new Response(JSON.stringify({ access_token: 'token-1' }), { status: 200 });
      }
      return new Response(JSON.stringify({ id: 'evento-1', htmlLink: 'https://calendar.google.com/evento-1' }), { status: 200 });
    }) as unknown as typeof fetch;

    const servico = new ServicoGoogleCalendar();
    await servico.criarEvento({
      resumo: 'Consulta',
      descricao: 'desc',
      inicioEm: new Date('2026-08-01T10:00:00Z'),
      fimEm: new Date('2026-08-01T10:50:00Z'),
      timezone: 'America/Sao_Paulo',
      consultaId: 'consulta-123'
    });

    const chamadaEvento = chamadas.find((chamada) => !chamada.url.includes('/token'));
    const corpo = JSON.parse(chamadaEvento?.body ?? '{}');
    expect(corpo.extendedProperties.private.octaclinConsultaId).toBe('consulta-123');
  });

  it('usa credenciais por profissional quando fornecidas, ignorando as variaveis de ambiente', async () => {
    delete process.env.GOOGLE_CALENDAR_CLIENT_ID;
    delete process.env.GOOGLE_CALENDAR_CLIENT_SECRET;
    delete process.env.GOOGLE_CALENDAR_REFRESH_TOKEN;

    const chamadas: string[] = [];
    global.fetch = jest.fn(async (url: string) => {
      chamadas.push(String(url));
      if (String(url).includes('/token')) {
        return new Response(JSON.stringify({ access_token: 'token-2' }), { status: 200 });
      }
      return new Response(JSON.stringify({ id: 'evento-2' }), { status: 200 });
    }) as unknown as typeof fetch;

    const servico = new ServicoGoogleCalendar();
    const resultado = await servico.criarEvento({
      resumo: 'Consulta',
      descricao: 'desc',
      inicioEm: new Date('2026-08-01T10:00:00Z'),
      fimEm: new Date('2026-08-01T10:50:00Z'),
      timezone: 'America/Sao_Paulo',
      consultaId: 'consulta-456',
      credenciais: {
        clientId: 'prof-client',
        clientSecret: 'prof-secret',
        refreshToken: 'prof-refresh',
        calendarId: 'profissional-calendar-id'
      }
    });

    expect(resultado).toEqual({
      sincronizado: true,
      calendarId: 'profissional-calendar-id',
      eventId: 'evento-2',
      htmlLink: undefined,
      criadoAgora: true
    });
    expect(chamadas.some((url) => url.includes('profissional-calendar-id'))).toBe(true);
  });

  it('listarEventosAlterados retorna eventos e o proximo syncToken', async () => {
    global.fetch = jest.fn(async (url: string) => {
      if (String(url).includes('/token')) {
        return new Response(JSON.stringify({ access_token: 'token-3' }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          items: [
            {
              id: 'evento-a',
              status: 'confirmed',
              start: { dateTime: '2026-08-01T10:00:00Z' },
              end: { dateTime: '2026-08-01T10:50:00Z' },
              extendedProperties: { private: { octaclinConsultaId: 'consulta-abc' } }
            },
            { id: 'evento-b', status: 'cancelled' }
          ],
          nextSyncToken: 'sync-token-novo'
        }),
        { status: 200 }
      );
    }) as unknown as typeof fetch;

    const servico = new ServicoGoogleCalendar();
    const resultado = await servico.listarEventosAlterados({
      clientId: 'c',
      clientSecret: 's',
      refreshToken: 'r',
      calendarId: 'cal-1'
    });

    expect(resultado.proximoSyncToken).toBe('sync-token-novo');
    expect(resultado.eventos).toEqual([
      {
        id: 'evento-a',
        status: 'confirmed',
        octaclinConsultaId: 'consulta-abc',
        inicioEm: new Date('2026-08-01T10:00:00Z'),
        fimEm: new Date('2026-08-01T10:50:00Z')
      },
      { id: 'evento-b', status: 'cancelled', octaclinConsultaId: undefined, inicioEm: undefined, fimEm: undefined }
    ]);
  });

  it('limita apenas a sincronizacao inicial e nao combina timeMin com syncToken', async () => {
    const urlsEventos: string[] = [];
    global.fetch = jest.fn(async (url: string) => {
      if (String(url).includes('/token')) {
        return new Response(JSON.stringify({ access_token: 'token-janela' }), { status: 200 });
      }
      urlsEventos.push(String(url));
      return new Response(JSON.stringify({ items: [], nextSyncToken: 'sync-novo' }), { status: 200 });
    }) as unknown as typeof fetch;

    const servico = new ServicoGoogleCalendar();
    const credenciais = { clientId: 'c', clientSecret: 's', refreshToken: 'r', calendarId: 'cal-1' };
    await servico.listarEventosAlterados(credenciais);
    await servico.listarEventosAlterados(credenciais, 'sync-existente');

    const urlInicial = new URL(urlsEventos[0]);
    const urlIncremental = new URL(urlsEventos[1]);
    expect(urlInicial.searchParams.get('timeMin')).toBeTruthy();
    expect(urlInicial.searchParams.get('timeMax')).toBeTruthy();
    expect(urlInicial.searchParams.has('syncToken')).toBe(false);
    expect(urlIncremental.searchParams.get('syncToken')).toBe('sync-existente');
    expect(urlIncremental.searchParams.has('timeMin')).toBe(false);
    expect(urlIncremental.searchParams.has('timeMax')).toBe(false);
  });

  it('listarEventosAlterados percorre todas as paginas via nextPageToken e so usa o nextSyncToken da ultima pagina', async () => {
    let chamada = 0;
    global.fetch = jest.fn(async (url: string) => {
      if (String(url).includes('/token')) {
        return new Response(JSON.stringify({ access_token: 'token-4' }), { status: 200 });
      }
      chamada += 1;
      if (chamada === 1) {
        expect(String(url)).not.toContain('pageToken');
        return new Response(
          JSON.stringify({ items: [{ id: 'evento-pagina-1', status: 'confirmed' }], nextPageToken: 'pagina-2' }),
          { status: 200 }
        );
      }
      expect(String(url)).toContain('pageToken=pagina-2');
      return new Response(
        JSON.stringify({ items: [{ id: 'evento-pagina-2', status: 'confirmed' }], nextSyncToken: 'sync-final' }),
        { status: 200 }
      );
    }) as unknown as typeof fetch;

    const servico = new ServicoGoogleCalendar();
    const resultado = await servico.listarEventosAlterados({ clientId: 'c', clientSecret: 's', refreshToken: 'r', calendarId: 'cal-1' });

    expect(resultado.eventos.map((evento) => evento.id)).toEqual(['evento-pagina-1', 'evento-pagina-2']);
    expect(resultado.proximoSyncToken).toBe('sync-final');
  });

  it('listarEventosAlterados lanca SyncTokenExpiradoError quando o Google responde 410', async () => {
    global.fetch = jest.fn(async (url: string) => {
      if (String(url).includes('/token')) {
        return new Response(JSON.stringify({ access_token: 'token-5' }), { status: 200 });
      }
      return new Response(JSON.stringify({ error: { message: 'Sync token is no longer valid' } }), { status: 410 });
    }) as unknown as typeof fetch;

    const servico = new ServicoGoogleCalendar();
    await expect(
      servico.listarEventosAlterados({ clientId: 'c', clientSecret: 's', refreshToken: 'r', calendarId: 'cal-1' }, 'token-antigo')
    ).rejects.toThrow(SyncTokenExpiradoError);
  });

  it('obterAccessToken (via criarEvento) lanca TokenRevogadoError quando o Google responde invalid_grant', async () => {
    process.env.GOOGLE_CALENDAR_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CALENDAR_CLIENT_SECRET = 'client-secret';
    process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'refresh-token-revogado';

    global.fetch = jest.fn(async () =>
      new Response(JSON.stringify({ error: 'invalid_grant', error_description: 'Token has been expired or revoked.' }), { status: 400 })
    ) as unknown as typeof fetch;

    const servico = new ServicoGoogleCalendar();
    const resultado = await servico.criarEvento({
      resumo: 'Consulta',
      descricao: 'desc',
      inicioEm: new Date('2026-08-01T10:00:00Z'),
      fimEm: new Date('2026-08-01T10:50:00Z'),
      timezone: 'America/Sao_Paulo',
      consultaId: 'consulta-1'
    });

    expect(resultado).toEqual({ sincronizado: false, motivo: 'falha_google_calendar', erro: expect.stringContaining('revogado') });
  });

  it('nao propaga detalhes externos quando a renovacao Google falha', async () => {
    process.env.GOOGLE_CALENDAR_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CALENDAR_CLIENT_SECRET = 'client-secret';
    process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'refresh-token';

    global.fetch = jest.fn(async () =>
      new Response(JSON.stringify({ error: 'temporarily_unavailable', error_description: 'segredo-sintetico-do-provider' }), {
        status: 503
      })
    ) as unknown as typeof fetch;

    const resultado = await new ServicoGoogleCalendar().criarEvento({
      resumo: 'Consulta',
      descricao: 'desc',
      inicioEm: new Date('2026-08-01T10:00:00Z'),
      fimEm: new Date('2026-08-01T10:50:00Z'),
      timezone: 'America/Sao_Paulo',
      consultaId: 'consulta-1'
    });

    expect(resultado).toEqual({ sincronizado: false, motivo: 'falha_google_calendar', erro: expect.stringContaining('HTTP 503') });
    expect('erro' in resultado ? resultado.erro : '').not.toContain('segredo-sintetico-do-provider');
  });

  describe('R4-691-43: PATCH condicional à versão do evento e à vigência do estado local', () => {
    const entrada = {
      calendarId: 'primary', eventId: 'event-1', consultaId: 'consulta-1', resumo: 'Consulta sintetica',
      descricao: 'Sintetico', inicioEm: new Date('2026-07-22T16:00:00.000Z'), fimEm: new Date('2026-07-22T17:00:00.000Z'),
      timezone: 'America/Sao_Paulo', credenciais: { clientId: 'c', clientSecret: 's', refreshToken: 'r', calendarId: 'primary' }
    };
    type Requisicao = { metodo: string; url: string; ifMatch?: string; corpo?: Record<string, unknown> };

    function googleFalso(respostasPatch: number[]) {
      const requisicoes: Requisicao[] = [];
      let versao = 0;
      global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
        const metodo = init?.method ?? 'GET';
        const cabecalhos = (init?.headers ?? {}) as Record<string, string>;
        requisicoes.push({
          metodo, url: String(url), ifMatch: cabecalhos['If-Match'],
          corpo: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
        });
        if (String(url).includes('/token')) return new Response(JSON.stringify({ access_token: 'token-1' }), { status: 200 });
        if (metodo === 'GET') {
          versao += 1;
          return new Response(JSON.stringify({ id: 'event-1', etag: `"v${versao}"` }), { status: 200 });
        }
        const status = respostasPatch.shift() ?? 200;
        return new Response(JSON.stringify(status === 200 ? { id: 'event-1', etag: '"final"' } : { error: { message: 'x' } }), { status });
      }) as unknown as typeof fetch;
      return requisicoes;
    }

    it('lê a versão do evento, confere a vigência depois e envia o PATCH com If-Match', async () => {
      const requisicoes = googleFalso([200]);
      const ordem: string[] = [];
      const resultado = await new ServicoGoogleCalendar().atualizarEvento({
        ...entrada,
        confirmarNoEnvio: async () => { ordem.push(`ficha@${requisicoes.length}`); return true; },
        confirmarVigencia: async () => { ordem.push(`vigencia@${requisicoes.length}`); return true; }
      });
      expect(requisicoes.map((r) => r.metodo)).toEqual(['POST', 'GET', 'PATCH']);
      expect(ordem).toEqual(['ficha@2', 'vigencia@2']);
      expect(requisicoes[2].ifMatch).toBe('"v1"');
      expect(resultado).toEqual(expect.objectContaining({ sincronizado: true, eventId: 'event-1' }));
    });

    it('412: relê a versão, reconfere a vigência e repete com a versão nova', async () => {
      const requisicoes = googleFalso([412, 200]);
      const confirmarVigencia = jest.fn(async () => true);
      const resultado = await new ServicoGoogleCalendar().atualizarEvento({ ...entrada, confirmarVigencia });
      expect(requisicoes.map((r) => r.metodo)).toEqual(['POST', 'GET', 'PATCH', 'GET', 'PATCH']);
      expect(requisicoes.filter((r) => r.metodo === 'PATCH').map((r) => r.ifMatch)).toEqual(['"v1"', '"v2"']);
      expect(confirmarVigencia).toHaveBeenCalledTimes(2);
      expect(resultado.sincronizado).toBe(true);
    });

    it('412 depois de uma remarcação local mais nova: não repete e não escreve o horário velho', async () => {
      const requisicoes = googleFalso([412]);
      const confirmarVigencia = jest.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
      const resultado = await new ServicoGoogleCalendar().atualizarEvento({ ...entrada, confirmarVigencia });
      expect(requisicoes.map((r) => r.metodo)).toEqual(['POST', 'GET', 'PATCH', 'GET']);
      expect(resultado).toEqual({ sincronizado: false, motivo: 'remarcacao_superada' });
    });

    it('estado local já superado antes do primeiro PATCH: nada é escrito', async () => {
      const requisicoes = googleFalso([]);
      const resultado = await new ServicoGoogleCalendar().atualizarEvento({ ...entrada, confirmarVigencia: async () => false });
      expect(requisicoes.map((r) => r.metodo)).toEqual(['POST', 'GET']);
      expect(resultado).toEqual({ sincronizado: false, motivo: 'remarcacao_superada' });
    });

    it('412 persistente: desiste depois de 3 tentativas com falha sanitizada', async () => {
      const requisicoes = googleFalso([412, 412, 412, 412]);
      const resultado = await new ServicoGoogleCalendar().atualizarEvento({ ...entrada, confirmarVigencia: async () => true });
      expect(requisicoes.filter((r) => r.metodo === 'PATCH')).toHaveLength(3);
      expect(resultado).toEqual({ sincronizado: false, motivo: 'falha_google_calendar', erro: expect.stringContaining('HTTP 412') });
    });

    it('o corpo grava em extendedProperties.private o horário escrito pelo OctaClin (POST e PATCH)', async () => {
      const requisicoes = googleFalso([200]);
      await new ServicoGoogleCalendar().atualizarEvento({ ...entrada, confirmarVigencia: async () => true });
      await new ServicoGoogleCalendar().criarEvento({ ...entrada });
      const corpos = requisicoes.filter((r) => r.metodo !== 'GET' && !r.url.includes('/token')).map((r) => r.corpo);
      for (const corpo of corpos) {
        expect(corpo?.extendedProperties).toEqual({
          private: {
            octaclinConsultaId: 'consulta-1',
            octaclinInicioEm: '2026-07-22T16:00:00.000Z',
            octaclinFimEm: '2026-07-22T17:00:00.000Z'
          }
        });
      }
    });

    it('listarEventosAlterados devolve o horário marcado pelo OctaClin junto do horário atual do evento', async () => {
      global.fetch = jest.fn(async (url: string) => {
        if (String(url).includes('/token')) return new Response(JSON.stringify({ access_token: 't' }), { status: 200 });
        return new Response(JSON.stringify({
          nextSyncToken: 'sync-2',
          items: [{
            id: 'event-1', status: 'confirmed',
            start: { dateTime: '2026-07-22T16:00:00.000Z' }, end: { dateTime: '2026-07-22T17:00:00.000Z' },
            extendedProperties: { private: {
              octaclinConsultaId: 'consulta-1', octaclinInicioEm: '2026-07-22T16:00:00.000Z', octaclinFimEm: '2026-07-22T17:00:00.000Z'
            } }
          }]
        }), { status: 200 });
      }) as unknown as typeof fetch;
      const { eventos } = await new ServicoGoogleCalendar().listarEventosAlterados(entrada.credenciais, 'sync-1');
      expect(eventos[0]).toEqual(expect.objectContaining({
        escritoPeloOctaclin: { inicioEm: new Date('2026-07-22T16:00:00.000Z'), fimEm: new Date('2026-07-22T17:00:00.000Z') }
      }));
    });
  });
});
