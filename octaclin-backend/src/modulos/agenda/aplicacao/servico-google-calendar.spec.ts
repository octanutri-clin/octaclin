import { createHash } from 'crypto';
import { identificadorEventoGoogleDaConsulta, marcaDestinoGoogle, ServicoGoogleCalendar, SyncTokenExpiradoError } from './servico-google-calendar';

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
          extendedProperties: { private: { octaclinConsultaId: 'consulta-1' } }
        })
      })
    );
    // R4-691-07: só a criação efetiva (POST 2xx) é marcada como desta tentativa.
    expect(resultado).toEqual({
      sincronizado: true,
      calendarId: 'octaclinsys@gmail.com',
      eventId: 'google-event-1',
      htmlLink: 'https://calendar.google/event',
      criadoAgora: true,
      destinoComEvento: null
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
          summary: 'Consulta OctaClin - Ana',
          description: 'Consulta agendada pelo OctaClin.',
          start: { dateTime: '2026-07-22T09:00:00-03:00', timeZone: 'America/Sao_Paulo' },
          end: { dateTime: '2026-07-22T10:00:00-03:00', timeZone: 'America/Sao_Paulo' },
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
      htmlLink: 'https://calendar.google/evento-idempotente',
      destinoComEvento: null
    });
  });

  it.each([
    ['horário diferente do pedido', { start: { dateTime: '2026-07-22T12:00:00.000Z' }, end: { dateTime: '2026-07-22T13:00:00.000Z' } }],
    ['sem horário legível', {}],
    ['fim diferente do pedido', { start: { dateTime: '2026-07-22T15:00:00.000Z' }, end: { dateTime: '2026-07-22T15:50:00.000Z' } }]
  ])('R4-709-15: 409 com evento recuperado de %s devolve o vínculo marcado como divergente', async (_caso, horario) => {
    process.env.GOOGLE_CALENDAR_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CALENDAR_CLIENT_SECRET = 'client-secret';
    process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'refresh-token';
    process.env.GOOGLE_CALENDAR_TOKEN_URI = 'https://oauth2.test/token';
    const eventId = `octaclin${createHash('sha256').update('consulta-1').digest('hex')}`;
    (fetch as jest.Mock)
      .mockResolvedValueOnce({ ok: true, json: jest.fn(async () => ({ access_token: 'access-token' })) })
      .mockResolvedValueOnce({ ok: false, status: 409 })
      .mockResolvedValueOnce({
        ok: true,
        json: jest.fn(async () => ({
          id: eventId,
          htmlLink: 'https://calendar.google/evento-idempotente',
          ...horario,
          extendedProperties: { private: { octaclinConsultaId: 'consulta-1' } }
        }))
      });
    const resultado = await new ServicoGoogleCalendar().criarEvento({
      resumo: 'Consulta OctaClin - Ana',
      descricao: 'Consulta agendada pelo OctaClin.',
      inicioEm: new Date('2026-07-22T15:00:00.000Z'),
      fimEm: new Date('2026-07-22T16:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      consultaId: 'consulta-1'
    });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(resultado).toEqual({
      sincronizado: true,
      calendarId: 'primary',
      eventId,
      htmlLink: 'https://calendar.google/evento-idempotente',
      conteudoDivergente: true,
      destinoComEvento: null
    });
  });

  it('R4-709-24: 409 com o evento recuperado cancelado no Google não vira sucesso nem vínculo, mesmo com o intervalo pedido', async () => {
    process.env.GOOGLE_CALENDAR_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CALENDAR_CLIENT_SECRET = 'client-secret';
    process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'refresh-token';
    process.env.GOOGLE_CALENDAR_TOKEN_URI = 'https://oauth2.test/token';
    const eventId = `octaclin${createHash('sha256').update('consulta-1').digest('hex')}`;
    (fetch as jest.Mock)
      .mockResolvedValueOnce({ ok: true, json: jest.fn(async () => ({ access_token: 'access-token' })) })
      .mockResolvedValueOnce({ ok: false, status: 409 })
      .mockResolvedValueOnce({
        ok: true,
        json: jest.fn(async () => ({
          id: eventId,
          status: 'cancelled',
          htmlLink: 'https://calendar.google/evento-cancelado',
          start: { dateTime: '2026-07-22T15:00:00.000Z' },
          end: { dateTime: '2026-07-22T16:00:00.000Z' },
          extendedProperties: { private: { octaclinConsultaId: 'consulta-1' } }
        }))
      });
    const resultado = await new ServicoGoogleCalendar().criarEvento({
      resumo: 'Consulta OctaClin - Ana',
      descricao: 'Consulta agendada pelo OctaClin.',
      inicioEm: new Date('2026-07-22T15:00:00.000Z'),
      fimEm: new Date('2026-07-22T16:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      consultaId: 'consulta-1'
    });
    expect(fetch).toHaveBeenCalledTimes(3);
    // R4-709-29: resultado próprio e não reprocessável (repetir o POST com o mesmo id só repete o 409).
    expect(resultado).toEqual({ sincronizado: false, motivo: 'evento_google_cancelado' });
    expect(JSON.stringify(resultado)).not.toContain('evento-cancelado');
  });

  describe('R4-709-49 (v11): envio incerto e conferência do evento da consulta cancelada sem vínculo', () => {
    const eventId = `octaclin${createHash('sha256').update('consulta-1').digest('hex')}`;
    const entrada = {
      resumo: 'Consulta sintetica', descricao: 'Instrucoes sinteticas', local: 'Sala sintetica',
      inicioEm: new Date('2026-07-22T15:00:00.000Z'), fimEm: new Date('2026-07-22T16:00:00.000Z'),
      timezone: 'America/Sao_Paulo', emailConvidado: 'sintetico@example.test', consultaId: 'consulta-1'
    };
    const token = { ok: true, json: jest.fn(async () => ({ access_token: 'access-token' })) };
    function configurar() {
      process.env.GOOGLE_CALENDAR_CLIENT_ID = 'client-id';
      process.env.GOOGLE_CALENDAR_CLIENT_SECRET = 'client-secret';
      process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'refresh-token';
      process.env.GOOGLE_CALENDAR_TOKEN_URI = 'https://oauth2.test/token';
    }
    const ativo = { etag: '"v1"', id: eventId, status: 'confirmed', htmlLink: 'https://calendar.google/sintetico', extendedProperties: { private: { octaclinConsultaId: 'consulta-1' } } };
    const metodos = () => (fetch as jest.Mock).mock.calls.map(([, opcoes]) => (opcoes as { method?: string } | undefined)?.method ?? 'GET');

    it('resposta do POST perdida (rede) → falha com envio incerto', async () => {
      configurar();
      (fetch as jest.Mock).mockResolvedValueOnce(token).mockRejectedValueOnce(new Error('conexao interrompida'));
      expect(await new ServicoGoogleCalendar().criarEvento(entrada)).toEqual(
        expect.objectContaining({ sincronizado: false, motivo: 'falha_google_calendar', envioIncerto: true })
      );
    });

    it('POST com erro 5xx → falha com envio incerto', async () => {
      configurar();
      (fetch as jest.Mock).mockResolvedValueOnce(token).mockResolvedValueOnce({ ok: false, status: 503, json: jest.fn(async () => ({})) });
      expect(await new ServicoGoogleCalendar().criarEvento(entrada)).toEqual(expect.objectContaining({ envioIncerto: true }));
    });

    it('R4-709-65: falha incerta carrega o instante em que o POST saiu (relógio do servidor), não o da resposta', async () => {
      configurar();
      jest.useFakeTimers({ now: Date.parse('2026-12-18T10:00:00.000Z'), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
      try {
        (fetch as jest.Mock).mockResolvedValueOnce(token).mockImplementationOnce(async () => {
          jest.setSystemTime(Date.parse('2026-12-18T12:00:00.000Z'));
          throw new Error('conexao interrompida');
        });
        expect(await new ServicoGoogleCalendar().criarEvento(entrada)).toEqual(
          expect.objectContaining({ envioIncerto: true, envioIniciadoEm: '2026-12-18T10:00:00.000Z' })
        );
      } finally {
        jest.useRealTimers();
      }
    });

    it('controle — falha antes do envio (OAuth) não é incerta', async () => {
      configurar();
      (fetch as jest.Mock).mockRejectedValueOnce(new Error('oauth indisponivel'));
      const resultado = await new ServicoGoogleCalendar().criarEvento(entrada);
      expect(resultado).not.toHaveProperty('envioIncerto');
      expect(resultado).not.toHaveProperty('envioIniciadoEm');
    });

    it('controle — POST superado pela decisão não é incerto', async () => {
      configurar();
      (fetch as jest.Mock).mockResolvedValueOnce(token);
      const resultado = await new ServicoGoogleCalendar().criarEvento({ ...entrada, confirmarVigencia: async () => 'superada' as const });
      expect(resultado).toEqual({ sincronizado: false, motivo: 'remarcacao_superada' });
    });

    it('conferência: evento ativo da consulta → DELETE do id determinístico e resultado sincronizado', async () => {
      configurar();
      (fetch as jest.Mock)
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: true, status: 200, json: jest.fn(async () => ativo) })
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: true, status: 204 });
      const resultado = await new ServicoGoogleCalendar().cancelarEventoDaConsultaSemVinculo({ consultaId: 'consulta-1', decidirAvisoNoEnvio: async () => 'notificar' });
      expect(resultado).toEqual({ sincronizado: true, calendarId: 'primary', eventId });
      expect(metodos()[1]).toBe('GET');
      expect((fetch as jest.Mock).mock.calls[1][0]).toContain(`/calendars/primary/events/${eventId}`);
      expect(metodos()[3]).toBe('DELETE');
      const urlDelete = (fetch as jest.Mock).mock.calls[3][0] as string;
      expect(urlDelete).toContain(`/calendars/primary/events/${eventId}?sendUpdates=all`);
      expect(((fetch as jest.Mock).mock.calls[3][1] as { headers: Record<string, string> }).headers['If-Match']).toBe('"v1"');
    });

    describe('R4-798-01: com as agendas possíveis, a desta credencial é identificada antes de qualquer conferência', () => {
      const agenda = { ok: true, status: 200, json: jest.fn(async () => ({ id: 'conta@exemplo.test' })) };
      const marca = marcaDestinoGoogle('consulta-1', 'conta@exemplo.test');
      const conferir = (agendas: string[]) =>
        new ServicoGoogleCalendar().cancelarEventoDaConsultaSemVinculo({ consultaId: 'consulta-1', agendas, envioIncertoDesde: '2026-07-01T12:00:00.000Z' });

      it('fora da lista: nada é conferido nem apagado, e a falha não prova nada', async () => {
        configurar();
        (fetch as jest.Mock).mockResolvedValueOnce(token).mockResolvedValueOnce(agenda);
        const resultado = await conferir(['outra-marca']);
        expect(resultado).toEqual({ sincronizado: false, motivo: 'falha_google_calendar', erro: expect.stringContaining('outra conta'), outraAgenda: true });
        expect(metodos()).toHaveLength(2);
      });

      it('na lista e sem o evento: a ausência diz em que agenda foi conferida', async () => {
        configurar();
        (fetch as jest.Mock).mockResolvedValueOnce(token).mockResolvedValueOnce(agenda)
          .mockResolvedValueOnce({ ok: false, status: 404 })
          .mockResolvedValueOnce({ ok: true, status: 200, json: jest.fn(async () => ({ items: [], nextSyncToken: 'fim' })) });
        expect(await conferir(['outra-marca', marca])).toMatchObject({ conferidoNoGoogle: true, eventoNaoEncontrado: true, agendaConferida: marca });
      });

      it('agenda que o Google não identifica: falha, sem conferência', async () => {
        configurar();
        (fetch as jest.Mock).mockResolvedValueOnce(token).mockResolvedValueOnce({ ok: false, status: 503 });
        const resultado = await conferir([marca]);
        expect(resultado).toMatchObject({ sincronizado: false, motivo: 'falha_google_calendar' });
        expect(resultado).not.toHaveProperty('conferidoNoGoogle');
        expect(metodos()).toHaveLength(2);
      });
    });

    it('R4-779-08: evento mudou depois da conferência (412) → falha que continua incerta', async () => {
      configurar();
      (fetch as jest.Mock)
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: true, status: 200, json: jest.fn(async () => ativo) })
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: false, status: 412 });
      const resultado = await new ServicoGoogleCalendar().cancelarEventoDaConsultaSemVinculo({ consultaId: 'consulta-1' });
      expect(resultado).toEqual(expect.objectContaining({ sincronizado: false, motivo: 'falha_google_calendar', envioIncerto: true }));
      expect(metodos()).toEqual(['POST', 'GET', 'POST', 'DELETE', 'GET']);
      // R4-779-11: o evento foi visto ativo; sem identificar a agenda, isso também fica dito.
      expect(resultado).toMatchObject({ destinoComEvento: null });
    });

    it.each([['ausente', undefined], ['vazia', ''], ['que não é texto', 7]])('R4-779-08: versão %s na conferência, pelo id ou pela lista → sem DELETE', async (_caso, etag) => {
      for (const respostas of [[{ ok: true, status: 200, json: async () => ({ ...ativo, etag }) }], [{ ok: false, status: 404 }, { ok: true, status: 200, json: async () => ({ items: [{ ...ativo, etag }] }) }]]) {
        configurar();
        (fetch as jest.Mock).mockReset().mockResolvedValueOnce(token);
        for (const resposta of respostas) (fetch as jest.Mock).mockResolvedValueOnce(resposta);
        const resultado = await new ServicoGoogleCalendar().cancelarEventoDaConsultaSemVinculo({ consultaId: 'consulta-1', envioIncertoDesde: '2026-12-16T12:00:00.000Z' });
        expect(resultado).toEqual(expect.objectContaining({ sincronizado: false, envioIncerto: true }));
        expect(metodos()).not.toContain('DELETE');
      }
    });

    // R4-709-60: a ausência é vista na listagem de tudo que mudou no calendário desde antes do envio incerto
    // (updatedMin, com excluídos), que cobre o id independentemente do marcador.
    const desde = '2026-12-16T12:00:00.000Z';
    const updatedMin = encodeURIComponent('2026-12-16T11:00:00.000Z');
    const urlListagem = (calendario = 'primary') =>
      `/calendars/${calendario}/events?updatedMin=${updatedMin}&showDeleted=true&maxResults=250`;
    const lista = (corpo: unknown) => ({ ok: true, status: 200, json: jest.fn(async () => corpo) });
    const outro = { id: 'octaclinoutroid', status: 'confirmed' };
    const conferir = (extra: Record<string, unknown> = {}) =>
      new ServicoGoogleCalendar().cancelarEventoDaConsultaSemVinculo({ consultaId: 'consulta-1', envioIncertoDesde: desde, ...extra });

    it('R4-709-54/58/60: 404 e listagem completa desde o envio sem o id → "ausente" conferido, com o instante da listagem', async () => {
      configurar();
      const instante = '2026-12-16T12:15:00.000Z';
      const agoraReal = Date.now;
      (fetch as jest.Mock)
        .mockResolvedValueOnce(token)
        .mockImplementationOnce(async () => { Date.now = () => Date.parse(instante) - 6_000; return { ok: false, status: 404 }; })
        .mockImplementationOnce(async () => { Date.now = () => Date.parse(instante); return lista({ items: [outro] }); });
      try {
        const resultado = await conferir();
        expect(resultado).toEqual({
          sincronizado: false, motivo: 'evento_google_ausente', conferidoNoGoogle: true, eventoNaoEncontrado: true, naoEncontradoEm: instante
        });
      } finally {
        Date.now = agoraReal;
      }
      expect((fetch as jest.Mock).mock.calls[2][0]).toContain(urlListagem());
      expect((fetch as jest.Mock).mock.calls[2][0]).not.toContain('privateExtendedProperty');
      expect(metodos()).toEqual(['POST', 'GET', 'GET']);
    });

    it('R4-709-60: listagem em várias páginas sem o id → ausente com o instante da primeira página; páginas seguem o token', async () => {
      configurar();
      const instante = '2026-12-16T12:15:00.000Z';
      const agoraReal = Date.now;
      (fetch as jest.Mock)
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: false, status: 404 })
        .mockImplementationOnce(async () => { Date.now = () => Date.parse(instante); return lista({ items: [outro], nextPageToken: 'pagina-2' }); })
        .mockImplementationOnce(async () => { Date.now = () => Date.parse(instante) + 5_000; return lista({ items: [] }); });
      try {
        const resultado = await conferir();
        expect(resultado).toEqual(expect.objectContaining({ eventoNaoEncontrado: true, naoEncontradoEm: instante }));
      } finally {
        Date.now = agoraReal;
      }
      expect((fetch as jest.Mock).mock.calls[3][0]).toContain(`${urlListagem()}&pageToken=pagina-2`);
    });

    it('R4-709-60: o id aparece numa página seguinte, ativo e da consulta → DELETE', async () => {
      configurar();
      (fetch as jest.Mock)
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: false, status: 404 })
        .mockResolvedValueOnce(lista({ items: [outro], nextPageToken: 'pagina-2' }))
        .mockResolvedValueOnce(lista({ items: [ativo] }))
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: true, status: 204 });
      const resultado = await conferir({ decidirAvisoNoEnvio: async () => 'notificar' });
      expect(resultado).toEqual({ sincronizado: true, calendarId: 'primary', eventId });
      expect(metodos()[5]).toBe('DELETE');
    });

    it('R4-779-11: um item quebrado na página não esconde o evento ativo que está nela', async () => {
      configurar();
      (fetch as jest.Mock)
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: false, status: 404 })
        .mockResolvedValueOnce(lista({ items: [null, ativo] }))
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: true, status: 204 });
      await expect(conferir({ decidirAvisoNoEnvio: async () => 'notificar' })).resolves.toMatchObject({ sincronizado: true, eventId });
    });

    it('R4-779-11: o evento excluído numa página com item quebrado continua sem provar nada', async () => {
      configurar();
      (fetch as jest.Mock)
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: false, status: 404 })
        .mockResolvedValueOnce(lista({ items: [null, { id: eventId, status: 'cancelled' }] }));
      await expect(conferir()).resolves.toMatchObject({ sincronizado: false, motivo: 'falha_google_calendar', envioIncerto: true });
    });

    it('R4-709-60: listagem com mais páginas que o teto → inconclusivo, sem DELETE', async () => {
      configurar();
      (fetch as jest.Mock).mockResolvedValueOnce(token).mockResolvedValueOnce({ ok: false, status: 404 });
      for (let i = 0; i < 8; i += 1) (fetch as jest.Mock).mockResolvedValueOnce(lista({ items: [outro], nextPageToken: `p${i + 2}` }));
      const resultado = await conferir();
      expect(resultado).toEqual(expect.objectContaining({ sincronizado: false, motivo: 'falha_google_calendar', envioIncerto: true }));
      expect(resultado).not.toHaveProperty('eventoNaoEncontrado');
      expect((fetch as jest.Mock).mock.calls).toHaveLength(10);
    });

    it.each([
      ['sem marcador', { id: eventId, status: 'confirmed' }],
      ['com marcador de outra consulta', { ...ativo, extendedProperties: { private: { octaclinConsultaId: 'outra' } } }]
    ])('R4-709-60: listagem traz o id ativo %s → falha que preserva a pendência, sem DELETE', async (_caso, item) => {
      configurar();
      (fetch as jest.Mock).mockResolvedValueOnce(token).mockResolvedValueOnce({ ok: false, status: 404 }).mockResolvedValueOnce(lista({ items: [item] }));
      const resultado = await conferir();
      expect(resultado).toEqual(expect.objectContaining({ sincronizado: false, motivo: 'falha_google_calendar' }));
      expect(resultado).not.toHaveProperty('eventoNaoEncontrado');
      expect(resultado).not.toHaveProperty('conferidoNoGoogle');
      expect(metodos()).not.toContain('DELETE');
    });

    it('R4-709-59: acesso volta entre o GET 404 e a listagem, que traz o evento ativo da consulta → DELETE', async () => {
      configurar();
      (fetch as jest.Mock)
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: false, status: 404 })
        .mockResolvedValueOnce(lista({ items: [ativo] }))
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: true, status: 204 });
      const resultado = await conferir({ decidirAvisoNoEnvio: async () => 'notificar' });
      expect(resultado).toEqual({ sincronizado: true, calendarId: 'primary', eventId });
      expect(metodos()[4]).toBe('DELETE');
      expect((fetch as jest.Mock).mock.calls[4][0]).toContain(`/calendars/primary/events/${eventId}?sendUpdates=all`);
    });

    it('R4-709-59: listagem traz o evento ativo, mas a ficha está indisponível no envio → sem DELETE, continua incerta', async () => {
      configurar();
      (fetch as jest.Mock)
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: false, status: 404 })
        .mockResolvedValueOnce(lista({ items: [ativo] }))
        .mockResolvedValueOnce(token);
      const resultado = await conferir({ decidirAvisoNoEnvio: async () => 'abortar' });
      expect(resultado).toEqual(expect.objectContaining({ sincronizado: false, motivo: 'ficha_indisponivel', envioIncerto: true }));
      expect(metodos()).not.toContain('DELETE');
    });

    it('R4-709-59: listagem traz o evento já excluído (só o id) → nada a apagar, sem marca de 404', async () => {
      configurar();
      (fetch as jest.Mock)
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: false, status: 404 })
        .mockResolvedValueOnce(lista({ items: [{ id: eventId, status: 'cancelled' }] }));
      const resultado = await conferir();
      expect(resultado).toEqual({ sincronizado: false, motivo: 'evento_google_ausente', conferidoNoGoogle: true });
      expect(metodos()).not.toContain('DELETE');
    });

    it.each([
      ['ilegível', { ok: true, status: 200, json: jest.fn(async () => { throw new SyntaxError('Unexpected end of JSON input'); }) }],
      ['sem items', lista({})],
      ['com items que não é lista', lista({ items: 'x' })],
      ['com item sem id (R4-709-61)', lista({ items: [outro, { status: 'confirmed', extendedProperties: { private: { octaclinConsultaId: 'consulta-1' } } }] })],
      ['com item de id vazio (R4-709-61)', lista({ items: [{ id: '', status: 'confirmed' }] })],
      ['com item que não é objeto (R4-709-61)', lista({ items: [outro, null] })]
    ])('R4-709-59/61: listagem %s → inconclusivo, sem DELETE', async (_caso, resposta) => {
      configurar();
      (fetch as jest.Mock).mockResolvedValueOnce(token).mockResolvedValueOnce({ ok: false, status: 404 }).mockResolvedValueOnce(resposta);
      const resultado = await conferir();
      expect(resultado).toEqual(expect.objectContaining({ sincronizado: false, motivo: 'falha_google_calendar', envioIncerto: true }));
      expect(resultado).not.toHaveProperty('eventoNaoEncontrado');
      expect(metodos()).not.toContain('DELETE');
    });

    it('R4-709-60: token de página vazio → inconclusivo, mesmo com a releitura seguinte vazia', async () => {
      configurar();
      (fetch as jest.Mock)
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: false, status: 404 })
        .mockResolvedValueOnce(lista({ items: [], nextPageToken: '' }))
        .mockResolvedValueOnce(lista({ items: [] }));
      const resultado = await conferir();
      expect(resultado).toEqual(expect.objectContaining({ sincronizado: false, motivo: 'falha_google_calendar', envioIncerto: true }));
      expect(resultado).not.toHaveProperty('eventoNaoEncontrado');
    });

    it.each([
      ['sem o momento do envio', {}],
      ['com o momento do envio inválido', { envioIncertoDesde: 'ontem' }],
      ['só com o último envio (sem o início da cobertura)', { envioIncertoEm: desde }]
    ])('R4-709-60: 404 %s → inconclusivo sem listar, sem DELETE', async (_caso, extra) => {
      configurar();
      (fetch as jest.Mock).mockResolvedValueOnce(token).mockResolvedValueOnce({ ok: false, status: 404 });
      const resultado = await new ServicoGoogleCalendar().cancelarEventoDaConsultaSemVinculo({ consultaId: 'consulta-1', ...extra });
      expect(resultado).toEqual(expect.objectContaining({ sincronizado: false, motivo: 'falha_google_calendar', envioIncerto: true }));
      expect((fetch as jest.Mock).mock.calls).toHaveLength(2);
    });

    // R4-709-63: updatedMin antigo demais (o Google responde 410 updatedMinTooLongAgo) → listagem completa do mesmo
    // calendário, com excluídos, com o mesmo teto de páginas. Qualquer outro 410 é inconclusivo.
    const urlCompleta = (calendario = 'primary') => `/calendars/${calendario}/events?showDeleted=true&maxResults=250`;
    const updatedMinAntigo = {
      ok: false,
      status: 410,
      json: jest.fn(async () => ({ error: { code: 410, errors: [{ domain: 'calendar', reason: 'updatedMinTooLongAgo', location: 'updatedMin' }] } }))
    };

    it('R4-709-63: updatedMin antigo demais (410 updatedMinTooLongAgo) → listagem completa do calendário; sem o id → ausente', async () => {
      configurar();
      const instante = '2026-12-16T12:15:00.000Z';
      const agoraReal = Date.now;
      (fetch as jest.Mock)
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: false, status: 404 })
        .mockImplementationOnce(async () => { Date.now = () => Date.parse(instante) - 3_000; return updatedMinAntigo; })
        .mockImplementationOnce(async () => { Date.now = () => Date.parse(instante); return lista({ items: [outro] }); });
      try {
        const resultado = await conferir();
        expect(resultado).toEqual(expect.objectContaining({ eventoNaoEncontrado: true, naoEncontradoEm: instante }));
      } finally {
        Date.now = agoraReal;
      }
      const url = (fetch as jest.Mock).mock.calls[3][0] as string;
      expect(url).toContain(urlCompleta());
      expect(url).not.toContain('updatedMin');
    });

    it('R4-709-63: na listagem completa, o id ativo da consulta → DELETE', async () => {
      configurar();
      (fetch as jest.Mock)
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: false, status: 404 })
        .mockResolvedValueOnce(updatedMinAntigo)
        .mockResolvedValueOnce(lista({ items: [outro], nextPageToken: 'pagina-2' }))
        .mockResolvedValueOnce(lista({ items: [ativo] }))
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: true, status: 204 });
      const resultado = await conferir({ decidirAvisoNoEnvio: async () => 'notificar' });
      expect(resultado).toEqual({ sincronizado: true, calendarId: 'primary', eventId });
      expect((fetch as jest.Mock).mock.calls[4][0]).toContain(`${urlCompleta()}&pageToken=pagina-2`);
      expect(metodos()[6]).toBe('DELETE');
    });

    it.each([
      ['410 de outro motivo', { ok: false, status: 410, json: jest.fn(async () => ({ error: { code: 410, errors: [{ reason: 'fullSyncRequired' }] } })) }],
      ['410 ilegível', { ok: false, status: 410, json: jest.fn(async () => { throw new SyntaxError('x'); }) }],
      ['410 sem corpo', { ok: false, status: 410 }]
    ])('R4-709-63: %s na listagem → inconclusivo, sem listagem completa', async (_caso, resposta) => {
      configurar();
      (fetch as jest.Mock).mockResolvedValueOnce(token).mockResolvedValueOnce({ ok: false, status: 404 }).mockResolvedValueOnce(resposta);
      const resultado = await conferir();
      expect(resultado).toEqual(expect.objectContaining({ sincronizado: false, envioIncerto: true }));
      expect(resultado).not.toHaveProperty('eventoNaoEncontrado');
      expect((fetch as jest.Mock).mock.calls).toHaveLength(3);
    });

    it('R4-709-63: 410 updatedMinTooLongAgo numa página seguinte → inconclusivo, sem recomeçar', async () => {
      configurar();
      (fetch as jest.Mock)
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: false, status: 404 })
        .mockResolvedValueOnce(lista({ items: [outro], nextPageToken: 'pagina-2' }))
        .mockResolvedValueOnce(updatedMinAntigo)
        .mockResolvedValueOnce(lista({ items: [] }));
      const resultado = await conferir();
      expect(resultado).toEqual(expect.objectContaining({ sincronizado: false, envioIncerto: true }));
      expect((fetch as jest.Mock).mock.calls).toHaveLength(4);
    });

    it('R4-709-63: listagem completa maior que o teto, ou que também devolve 410 → inconclusivo', async () => {
      configurar();
      (fetch as jest.Mock).mockResolvedValueOnce(token).mockResolvedValueOnce({ ok: false, status: 404 }).mockResolvedValueOnce(updatedMinAntigo);
      for (let i = 0; i < 8; i += 1) (fetch as jest.Mock).mockResolvedValueOnce(lista({ items: [outro], nextPageToken: `p${i + 2}` }));
      const longa = await conferir();
      expect(longa).toEqual(expect.objectContaining({ sincronizado: false, envioIncerto: true }));
      expect(longa).not.toHaveProperty('eventoNaoEncontrado');
      expect((fetch as jest.Mock).mock.calls).toHaveLength(11);
      (fetch as jest.Mock).mockReset();
      configurar();
      (fetch as jest.Mock)
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: false, status: 404 })
        .mockResolvedValueOnce(updatedMinAntigo)
        .mockResolvedValueOnce(updatedMinAntigo)
        .mockResolvedValueOnce(lista({ items: [] }));
      const repetida = await conferir();
      expect(repetida).toEqual(expect.objectContaining({ sincronizado: false, envioIncerto: true }));
      expect((fetch as jest.Mock).mock.calls).toHaveLength(4);
    });

    it.each([
      ['404 (calendário inacessível)', { ok: false, status: 404 }],
      ['403', { ok: false, status: 403 }],
      ['500', { ok: false, status: 500 }],
      ['403 com corpo de lista vazia', { ok: false, status: 403, json: jest.fn(async () => ({ items: [] })) }]
    ])('R4-709-58: 404 do evento com a listagem em %s → inconclusivo, sem DELETE', async (_caso, acesso) => {
      configurar();
      (fetch as jest.Mock).mockResolvedValueOnce(token).mockResolvedValueOnce({ ok: false, status: 404 }).mockResolvedValueOnce(acesso);
      const resultado = await conferir();
      expect(resultado).toEqual(expect.objectContaining({ sincronizado: false, motivo: 'falha_google_calendar', envioIncerto: true }));
      expect(resultado).not.toHaveProperty('eventoNaoEncontrado');
      expect(metodos()).not.toContain('DELETE');
    });

    it('R4-709-58: segunda página não-ok → inconclusivo', async () => {
      configurar();
      (fetch as jest.Mock)
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: false, status: 404 })
        .mockResolvedValueOnce(lista({ items: [outro], nextPageToken: 'pagina-2' }))
        .mockResolvedValueOnce({ ok: false, status: 403 });
      const resultado = await conferir();
      expect(resultado).toEqual(expect.objectContaining({ sincronizado: false, envioIncerto: true }));
      expect(resultado).not.toHaveProperty('eventoNaoEncontrado');
    });

    it('R4-709-58: com calendário compartilhado, a listagem lê o mesmo calendário do evento', async () => {
      const credenciais = { clientId: 'client-id', clientSecret: 'client-secret', refreshToken: 'refresh-token', calendarId: 'agenda-sintetica@group.calendar.google.com' };
      process.env.GOOGLE_CALENDAR_TOKEN_URI = 'https://oauth2.test/token';
      (fetch as jest.Mock)
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: false, status: 404 })
        .mockResolvedValueOnce(lista({ items: [] }));
      const resultado = await conferir({ credenciais });
      expect(resultado).toEqual(expect.objectContaining({ eventoNaoEncontrado: true }));
      const calendario = encodeURIComponent(credenciais.calendarId);
      expect((fetch as jest.Mock).mock.calls[1][0]).toContain(`/calendars/${calendario}/events/${eventId}`);
      expect((fetch as jest.Mock).mock.calls[2][0]).toContain(urlListagem(calendario));
    });

    it('R4-709-58: listagem que falha na rede → inconclusivo', async () => {
      configurar();
      (fetch as jest.Mock).mockResolvedValueOnce(token).mockResolvedValueOnce({ ok: false, status: 404 }).mockRejectedValueOnce(new Error('rede'));
      const resultado = await conferir();
      expect(resultado).toEqual(expect.objectContaining({ sincronizado: false, envioIncerto: true }));
    });

    it.each([
      ['corpo truncado', { ok: true, status: 200, json: jest.fn(async () => { throw new SyntaxError('Unexpected end of JSON input'); }) }],
      ['corpo vazio', { ok: true, status: 200, json: jest.fn(async () => undefined) }],
      ['corpo sem o id do evento', { ok: true, status: 200, json: jest.fn(async () => ({ status: 'confirmed' })) }]
    ])('R4-709-53: conferência com %s é inconclusiva (continua incerta), sem DELETE', async (_caso, resposta) => {
      configurar();
      (fetch as jest.Mock).mockResolvedValueOnce(token).mockResolvedValueOnce(resposta);
      const resultado = await new ServicoGoogleCalendar().cancelarEventoDaConsultaSemVinculo({ consultaId: 'consulta-1' });
      expect(resultado).toEqual(expect.objectContaining({ sincronizado: false, motivo: 'falha_google_calendar', envioIncerto: true }));
      expect(metodos()).not.toContain('DELETE');
    });

    it.each([
      ['410', { ok: false, status: 410 }],
      ['cancelado', { ok: true, status: 200, json: jest.fn(async () => ({ ...ativo, status: 'cancelled' })) }]
    ])('conferência: %s → nenhum evento a apagar ("ausente" conferido), sem DELETE', async (_caso, resposta) => {
      configurar();
      (fetch as jest.Mock).mockResolvedValueOnce(token).mockResolvedValueOnce(resposta);
      const resultado = await new ServicoGoogleCalendar().cancelarEventoDaConsultaSemVinculo({ consultaId: 'consulta-1' });
      expect(resultado).toEqual({ sincronizado: false, motivo: 'evento_google_ausente', conferidoNoGoogle: true });
      expect(metodos()).not.toContain('DELETE');
    });

    it('conferência: evento de outra consulta → falha sem DELETE', async () => {
      configurar();
      (fetch as jest.Mock).mockResolvedValueOnce(token).mockResolvedValueOnce({
        ok: true, status: 200, json: jest.fn(async () => ({ ...ativo, extendedProperties: { private: { octaclinConsultaId: 'outra' } } }))
      });
      const resultado = await new ServicoGoogleCalendar().cancelarEventoDaConsultaSemVinculo({ consultaId: 'consulta-1' });
      expect(resultado).toEqual(expect.objectContaining({ sincronizado: false, motivo: 'falha_google_calendar' }));
      expect(resultado).not.toHaveProperty('envioIncerto');
      expect(metodos()).not.toContain('DELETE');
    });

    it('conferência: leitura com 5xx → falha que continua incerta, sem DELETE', async () => {
      configurar();
      (fetch as jest.Mock).mockResolvedValueOnce(token).mockResolvedValueOnce({ ok: false, status: 500 });
      const resultado = await new ServicoGoogleCalendar().cancelarEventoDaConsultaSemVinculo({ consultaId: 'consulta-1' });
      expect(resultado).toEqual(expect.objectContaining({ sincronizado: false, envioIncerto: true }));
      expect(metodos()).not.toContain('DELETE');
    });

    it('conferência: DELETE que falha → falha que continua incerta', async () => {
      configurar();
      (fetch as jest.Mock)
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: true, status: 200, json: jest.fn(async () => ativo) })
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: false, status: 500 });
      const resultado = await new ServicoGoogleCalendar().cancelarEventoDaConsultaSemVinculo({ consultaId: 'consulta-1' });
      expect(resultado).toEqual(expect.objectContaining({ sincronizado: false, envioIncerto: true }));
    });

    it('conferência: ficha indisponível no envio → sem DELETE', async () => {
      configurar();
      (fetch as jest.Mock)
        .mockResolvedValueOnce(token)
        .mockResolvedValueOnce({ ok: true, status: 200, json: jest.fn(async () => ativo) })
        .mockResolvedValueOnce(token);
      const resultado = await new ServicoGoogleCalendar().cancelarEventoDaConsultaSemVinculo({ consultaId: 'consulta-1', decidirAvisoNoEnvio: async () => 'abortar' });
      expect(resultado).toEqual(expect.objectContaining({ sincronizado: false, motivo: 'ficha_indisponivel', envioIncerto: true }));
      expect(metodos()).not.toContain('DELETE');
    });
  });

  describe('R4-709-45/46 (v10): recuperação 409 confere o conteúdo e reconhece exclusão sem marcador', () => {
    const eventId = `octaclin${createHash('sha256').update('consulta-1').digest('hex')}`;
    const entrada = {
      resumo: 'Consulta sintetica', descricao: 'Instrucoes sinteticas', local: 'Sala sintetica',
      inicioEm: new Date('2026-07-22T15:00:00.000Z'), fimEm: new Date('2026-07-22T16:00:00.000Z'),
      timezone: 'America/Sao_Paulo', emailConvidado: 'sintetico@example.test', consultaId: 'consulta-1'
    };
    const eventoIgual = {
      id: eventId, htmlLink: 'https://calendar.google/sintetico', summary: 'Consulta sintetica',
      description: 'Instrucoes sinteticas', location: 'Sala sintetica', attendees: [{ email: 'Sintetico@example.test' }],
      start: { dateTime: '2026-07-22T15:00:00.000Z', timeZone: 'America/Sao_Paulo' }, end: { dateTime: '2026-07-22T16:00:00.000Z', timeZone: 'America/Sao_Paulo' },
      extendedProperties: { private: { octaclinConsultaId: 'consulta-1' } }
    };
    function recuperar(evento: Record<string, unknown>) {
      process.env.GOOGLE_CALENDAR_CLIENT_ID = 'client-id';
      process.env.GOOGLE_CALENDAR_CLIENT_SECRET = 'client-secret';
      process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'refresh-token';
      process.env.GOOGLE_CALENDAR_TOKEN_URI = 'https://oauth2.test/token';
      (fetch as jest.Mock)
        .mockResolvedValueOnce({ ok: true, json: jest.fn(async () => ({ access_token: 'access-token' })) })
        .mockResolvedValueOnce({ ok: false, status: 409 })
        .mockResolvedValueOnce({ ok: true, json: jest.fn(async () => evento) });
      return new ServicoGoogleCalendar().criarEvento(entrada);
    }

    it('controle: mesmo conteúdo (horário, título, local, instruções e convidado) não é divergente', async () => {
      expect(await recuperar(eventoIgual)).toEqual({
        sincronizado: true, calendarId: 'primary', eventId, htmlLink: 'https://calendar.google/sintetico', destinoComEvento: null
      });
    });

    it('R4-779-15: o mesmo horário, com o fuso no campo separado, não é divergente', async () => {
      const noFuso = (dateTime: string) => ({ dateTime, timeZone: 'America/Sao_Paulo' });
      expect(await recuperar({ ...eventoIgual, start: noFuso('2026-07-22T12:00:00'), end: noFuso('2026-07-22T13:00:00') })).not.toHaveProperty('conteudoDivergente');
    });

    it.each([
      ['relógio igual em outro fuso', { start: { dateTime: '2026-07-22T15:00:00', timeZone: 'America/Sao_Paulo' }, end: { dateTime: '2026-07-22T16:00:00', timeZone: 'America/Sao_Paulo' } }],
      ['outro fuso só no início, mesmo instante (R4-798-10)', { start: { dateTime: '2026-07-22T15:00:00.000Z', timeZone: 'America/Manaus' } }],
      ['outro fuso só no fim, mesmo instante (R4-798-10)', { end: { dateTime: '2026-07-22T16:00:00.000Z', timeZone: 'America/Manaus' } }],
      ['sem o fuso na resposta (R4-798-10)', { start: { dateTime: '2026-07-22T15:00:00.000Z' } }],
      ['local diferente', { location: 'Outra sala sintetica' }],
      ['sem local', { location: undefined }],
      ['instruções diferentes', { description: 'Link antigo sintetico' }],
      ['sem o convidado', { attendees: [] }]
    ])('R4-709-45: %s → vínculo marcado como divergente', async (_caso, diferenca) => {
      expect(await recuperar({ ...eventoIgual, ...diferenca })).toEqual(expect.objectContaining({ sincronizado: true, conteudoDivergente: true }));
    });

    it('R4-709-45: título formatado de outro modo (criação × reprocessamento) não é divergência', async () => {
      expect(await recuperar({ ...eventoIgual, summary: 'Consulta OctaClin - sintetico' })).not.toHaveProperty('conteudoDivergente');
    });

    it('R4-709-46: exclusão devolvida só com id e status (sem marcador) é reconhecida como exclusão', async () => {
      expect(await recuperar({ id: eventId, status: 'cancelled' })).toEqual({ sincronizado: false, motivo: 'evento_google_cancelado' });
    });

    it('R4-709-46: exclusão com marcador de outra consulta continua falha de titularidade', async () => {
      const resultado = await recuperar({ id: eventId, status: 'cancelled', extendedProperties: { private: { octaclinConsultaId: 'outra' } } });
      expect(resultado).toEqual(expect.objectContaining({ sincronizado: false, motivo: 'falha_google_calendar' }));
    });

    it('R4-709-46: exclusão sem marcador com id diferente do determinístico continua falha', async () => {
      const resultado = await recuperar({ id: 'outro-id', status: 'cancelled' });
      expect(resultado).toEqual(expect.objectContaining({ sincronizado: false, motivo: 'falha_google_calendar' }));
    });

    it('controle: evento ativo sem marcador continua falha de titularidade', async () => {
      const { extendedProperties: _m, ...semMarcador } = eventoIgual;
      expect(await recuperar(semMarcador)).toEqual(expect.objectContaining({ sincronizado: false, motivo: 'falha_google_calendar' }));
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
      })
      .mockResolvedValueOnce({ ok: true, json: jest.fn(async () => ({ id: 'conta@exemplo.test' })) });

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
          extendedProperties: { private: { octaclinConsultaId: 'consulta-1' } }
        })
      })
    );
    expect(resultado).toEqual({
      sincronizado: true,
      calendarId: 'octaclinsys@gmail.com',
      eventId: 'google-event-1',
      htmlLink: 'https://calendar.google/event-editado',
      destinoComEvento: marcaDestinoGoogle('consulta-1', 'conta@exemplo.test')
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

  it('R4-779-01: apagar um evento adotado, com outro id, não diz nada sobre o da consulta naquela agenda', async () => {
    process.env.GOOGLE_CALENDAR_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CALENDAR_CLIENT_SECRET = 'client-secret';
    process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'refresh-token';
    process.env.GOOGLE_CALENDAR_TOKEN_URI = 'https://oauth2.test/token';
    (fetch as jest.Mock).mockImplementation(async (url: string, opcoes?: { method?: string }) => (
      { ok: true, status: opcoes?.method === 'DELETE' ? 204 : 200, json: async () => (String(url).includes('oauth2') ? { access_token: 'access-token' } : { id: 'agenda@exemplo.test' }) }));
    const servico = new ServicoGoogleCalendar();
    const cancelar = (eventId: string) => servico.cancelarEvento({ calendarId: 'primary', eventId, consultaId: 'consulta-1' });
    await expect(cancelar('evento-adotado')).resolves.toEqual({ sincronizado: true, calendarId: 'primary', eventId: 'evento-adotado' });
    await expect(cancelar(identificadorEventoGoogleDaConsulta('consulta-1'))).resolves.toMatchObject({ destinoSemEvento: marcaDestinoGoogle('consulta-1', 'agenda@exemplo.test') });
  });

  it('R4-798-01: 404 no DELETE do evento vinculado é falha marcada, e não prova de exclusão', async () => {
    process.env.GOOGLE_CALENDAR_CLIENT_ID = 'c';
    process.env.GOOGLE_CALENDAR_CLIENT_SECRET = 's';
    process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'r';
    global.fetch = jest.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ access_token: 'token-1' }) })
      .mockResolvedValueOnce({ ok: false, status: 404 }) as unknown as typeof fetch;
    expect(await new ServicoGoogleCalendar().cancelarEvento({ consultaId: 'consulta-1', calendarId: 'primary', eventId: 'event-1' })).toEqual({
      sincronizado: false, motivo: 'falha_google_calendar', erro: 'Falha ao cancelar evento Google Calendar: HTTP 404.', eventoNaoEncontrado: true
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

  describe('R4-709-38: o POST decide a vigência sob lock depois do token OAuth', () => {
    const entrada = {
      resumo: 'Consulta sintetica', descricao: 'Sintetico', inicioEm: new Date('2026-07-22T12:00:00.000Z'),
      fimEm: new Date('2026-07-22T13:00:00.000Z'), timezone: 'America/Sao_Paulo', emailConvidado: 'sintetico@example.test',
      consultaId: 'consulta-1'
    };
    function configurar() {
      process.env.GOOGLE_CALENDAR_CLIENT_ID = 'client-id';
      process.env.GOOGLE_CALENDAR_CLIENT_SECRET = 'client-secret';
      process.env.GOOGLE_CALENDAR_REFRESH_TOKEN = 'refresh-token';
      process.env.GOOGLE_CALENDAR_TOKEN_URI = 'https://oauth2.test/token';
      (fetch as jest.Mock)
        .mockResolvedValueOnce({ ok: true, json: jest.fn(async () => ({ access_token: 'access-token' })) })
        // R4-779-04: a agenda é identificada antes da decisão.
        .mockResolvedValueOnce({ ok: true, status: 200, json: jest.fn(async () => ({ id: 'conta@exemplo.test' })) })
        .mockResolvedValueOnce({ ok: true, status: 200, json: jest.fn(async () => ({ id: 'google-event-1' })) });
    }

    it.each([
      ['superada', { sincronizado: false, motivo: 'remarcacao_superada' }],
      ['ficha_indisponivel', { sincronizado: false, motivo: 'ficha_indisponivel' }]
    ] as const)('decisão "%s" depois do OAuth: nenhum POST', async (decisao, esperado) => {
      configurar();
      const momentos: number[] = [];
      const confirmarNoEnvio = jest.fn(async () => true);
      const resultado = await new ServicoGoogleCalendar().criarEvento({
        ...entrada,
        confirmarNoEnvio,
        confirmarVigencia: async () => {
          momentos.push((fetch as jest.Mock).mock.calls.length);
          return decisao;
        }
      });
      expect(momentos).toEqual([2]);
      expect(fetch).toHaveBeenCalledTimes(2);
      expect((fetch as jest.Mock).mock.calls.some(([url]) => String(url).includes('/events'))).toBe(false);
      expect(confirmarNoEnvio).toHaveBeenCalledTimes(1);
      expect(resultado).toEqual(esperado);
    });

    it('R4-709-48: estado que muda durante a releitura da ficha é visto pela decisão (nenhum POST)', async () => {
      configurar();
      let excluidoPorOutraTentativa = false;
      const resultado = await new ServicoGoogleCalendar().criarEvento({
        ...entrada,
        confirmarNoEnvio: async () => { excluidoPorOutraTentativa = true; return true; },
        confirmarVigencia: async () => (excluidoPorOutraTentativa ? 'superada' : 'vigente')
      });
      expect(resultado).toEqual({ sincronizado: false, motivo: 'remarcacao_superada' });
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('R4-709-48: com decisão, ela é a última espera antes do POST (ficha relida antes)', async () => {
      configurar();
      const ordem: string[] = [];
      await new ServicoGoogleCalendar().criarEvento({
        ...entrada,
        confirmarVigencia: async () => { ordem.push(`vigencia@${(fetch as jest.Mock).mock.calls.length}`); return 'vigente'; },
        confirmarNoEnvio: async () => { ordem.push(`ficha@${(fetch as jest.Mock).mock.calls.length}`); return true; }
      });
      expect(ordem).toEqual(['ficha@2', 'vigencia@2']);
      expect(fetch).toHaveBeenNthCalledWith(3, expect.any(String), expect.objectContaining({ method: 'POST' }));
    });

    it.each([
      ['identificada', { ok: true, status: 200, json: async () => ({ id: 'conta@exemplo.test' }) }, marcaDestinoGoogle('consulta-1', 'conta@exemplo.test')],
      ['sem permissão', { ok: false, status: 403, json: async () => ({}) }, null],
      ['com o apelido no lugar do id', { ok: true, status: 200, json: async () => ({ id: 'primary' }) }, null],
      ['com resposta ilegível', { ok: true, status: 200, json: async () => { throw new Error('x'); } }, null]
    ])('R4-779-04: agenda %s: a decisão recebe a marca, ou nulo, e o POST sai do mesmo jeito', async (_nome, agenda, esperado) => {
      configurar();
      (fetch as jest.Mock).mockReset()
        .mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: 'access-token' }) })
        .mockResolvedValueOnce(agenda)
        .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ id: 'google-event-1' }) });
      const confirmarVigencia = jest.fn(async (_destino?: string | null) => 'vigente' as const);
      await expect(new ServicoGoogleCalendar().criarEvento({ ...entrada, confirmarVigencia })).resolves.toMatchObject({ sincronizado: true });
      expect(confirmarVigencia.mock.calls).toEqual([[esperado]]);
      expect((fetch as jest.Mock).mock.calls[1][0]).toBe('https://www.googleapis.com/calendar/v3/calendars/primary');
      expect(JSON.stringify(confirmarVigencia.mock.calls)).not.toContain('exemplo.test');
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
      destinoComEvento: null,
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
              htmlLink: 'https://calendar.google/evento-a',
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
        fimEm: new Date('2026-08-01T10:50:00Z'),
        htmlLink: 'https://calendar.google/evento-a'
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
          JSON.stringify({ items: [{ id: 'evento-pagina-1', status: 'confirmed', start: { date: '2026-08-01' }, end: { date: '2026-08-02' } }], nextPageToken: 'pagina-2' }),
          { status: 200 }
        );
      }
      expect(String(url)).toContain('pageToken=pagina-2');
      return new Response(
        JSON.stringify({ items: [{ id: 'evento-pagina-2', status: 'confirmed', start: { date: '2026-08-01' }, end: { date: '2026-08-02' } }], nextSyncToken: 'sync-final' }),
        { status: 200 }
      );
    }) as unknown as typeof fetch;

    const servico = new ServicoGoogleCalendar();
    const resultado = await servico.listarEventosAlterados({ clientId: 'c', clientSecret: 's', refreshToken: 'r', calendarId: 'cal-1' });

    expect(resultado.eventos.map((evento) => evento.id)).toEqual(['evento-pagina-1', 'evento-pagina-2']);
    expect(resultado.proximoSyncToken).toBe('sync-final');
  });

  describe('R4-779-13: a lista só é entregue se todas as páginas forem válidas', () => {
    const credenciais = { clientId: 'c', clientSecret: 's', refreshToken: 'r', calendarId: 'cal-1' };
    const listar = async (paginas: unknown[], vistos: unknown[] = []) => {
      global.fetch = jest.fn(async (url: string) =>
        new Response(JSON.stringify(String(url).includes('/token') ? { access_token: 't' } : paginas.shift()), { status: 200 })) as unknown as typeof fetch;
      return new ServicoGoogleCalendar().listarEventosAlterados(credenciais, 'token', async (pagina) => { vistos.push(...pagina); });
    };
    const [h10, h11] = [{ dateTime: '2031-01-01T10:00:00-03:00' }, { dateTime: '2031-01-01T11:00:00-03:00' }];
    const [dia1, dia2] = [{ date: '2031-01-01' }, { date: '2031-01-02' }];
    const bom = { id: 'bom', status: 'confirmed', start: h10, end: h11 };

    it.each<[string, unknown]>([
      ['nula', null], ['sem a lista de itens', { nextSyncToken: 's' }], ['com itens que não são lista', { items: {}, nextSyncToken: 's' }],
      ['com token de página vazio', { items: [], nextPageToken: '' }], ['com token de página numérico', { items: [], nextPageToken: 7 }],
      ['com token de sincronização vazio', { items: [], nextSyncToken: '' }], ['com token de sincronização numérico', { items: [], nextSyncToken: 7 }],
      ['com os dois tokens', { items: [], nextPageToken: 'p3', nextSyncToken: 's' }], ['sem nenhum dos dois tokens', { items: [] }]
    ])('página %s: recusada', async (_nome, pagina) => {
      await expect(listar([{ items: [bom], nextPageToken: 'p2' }, pagina])).rejects.toThrow('Listagem');
    });

    it('página com token inválido ainda entrega o que mostrou, antes de ser recusada', async () => {
      const vistos: unknown[] = [];
      await expect(listar([{ items: [bom], nextPageToken: 7 }], vistos)).rejects.toThrow('Listagem');
      expect(vistos).toEqual([expect.objectContaining({ id: 'bom' })]);
    });

    it.each<[string, Record<string, unknown>]>([
      ['início ausente', { start: undefined }], ['início nulo', { start: null }], ['início em texto', { start: '2031-01-01' }], ['início em lista', { start: [h10] }],
      ['início vazio', { start: {} }], ['fim ausente', { end: undefined }], ['fim vazio', { end: {} }], ['início sem fuso', { start: { dateTime: '2031-01-01T10:00:00' } }],
      ['início numérico', { start: { dateTime: 7 } }], ['início nulo por dentro', { start: { dateTime: null } }], ['dia que não existe', { start: { dateTime: '2031-02-30T10:00:00Z' }, end: { dateTime: '2031-03-05T10:00:00Z' } }],
      ['dia inteiro que não existe', { start: { date: '2031-02-30' }, end: { date: '2031-03-05' } }], ['dia inteiro com hora', { start: { date: '2031-01-01T10:00:00Z' }, end: dia2 }],
      ['hora e dia no mesmo campo', { start: { ...h10, ...dia1 } }], ['início com hora e fim de dia inteiro', { end: dia2 }], ['início de dia inteiro e fim com hora', { start: dia1 }], ['hora que não existe', { start: { dateTime: '2031-01-01T25:00:00Z' } }], ['dia sem zeros', { start: { date: '2031-1-1' }, end: dia2 }], ['só o mês', { start: { date: '2031-01' }, end: dia2 }],
      ['fim antes do início', { start: h11, end: h10 }], ['dia inteiro com o fim antes do início', { start: dia2, end: dia1 }],
      ['fim antes do início no mesmo milissegundo', { start: { dateTime: '2031-01-01T10:00:00.0009Z' }, end: { dateTime: '2031-01-01T10:00:00.0001Z' } }],
      ['fim sem fração, antes do início', { start: { dateTime: '2031-01-01T10:00:00.0001Z' }, end: { dateTime: '2031-01-01T10:00:00Z' } }],
      ['fim antes do início no mesmo milissegundo, com casas diferentes', { start: { dateTime: '2031-01-01T10:00:00.00020Z' }, end: { dateTime: '2031-01-01T10:00:00.00019Z' } }],
      ['fim antes do início no mesmo milissegundo, em fusos diferentes', { start: { dateTime: '2031-01-01T10:00:00.0009Z' }, end: { dateTime: '2031-01-01T07:00:00.0001', timeZone: 'America/Sao_Paulo' } }],
      ['24:00', { start: { dateTime: '2031-01-01T24:00:00Z' }, end: { dateTime: '2031-01-02T01:00:00Z' } }], ['minuto 60', { start: { dateTime: '2031-01-01T10:60:00Z' }, end: { dateTime: '2031-01-02T01:00:00Z' } }],
      ['segundo 60', { start: { dateTime: '2031-01-01T10:00:60Z' }, end: { dateTime: '2031-01-02T01:00:00Z' } }],
      ['deslocamento de 24 horas', { start: { dateTime: '2031-01-01T10:00:00+24:00' } }], ['deslocamento de 60 minutos', { start: { dateTime: '2031-01-01T10:00:00+03:60' } }],
      ['fuso inexistente', { start: { dateTime: '2031-01-01T10:00:00', timeZone: 'Nao/Existe' } }], ['minuto 60 com fuso separado', { start: { dateTime: '2031-01-01T10:60:00', timeZone: 'Asia/Kolkata' } }], ['fuso vazio', { start: { dateTime: '2031-01-01T10:00:00', timeZone: '' } }],
      ['fuso numérico', { start: { dateTime: '2031-01-01T10:00:00', timeZone: 3 } }], ['deslocamento no lugar do nome do fuso', { start: { dateTime: '2031-01-01T10:00:00', timeZone: '+03:00' } }],
      ['fuso informado só no outro horário', { start: { dateTime: '2031-01-01T10:00:00' }, end: { dateTime: '2031-01-01T11:00:00', timeZone: 'America/Sao_Paulo' } }],
      ['fim antes do início por causa dos fusos', { start: { dateTime: '2031-01-01T10:00:00', timeZone: 'America/Sao_Paulo' }, end: { dateTime: '2031-01-01T11:00:00', timeZone: 'Asia/Kolkata' } }],
      ['situação desconhecida', { status: 'outra' }], ['situação em outra caixa', { status: 'Cancelled' }], ['situação numérica', { status: 7 }]
    ])('evento com %s: é visto, e a lista é recusada', async (_nome, extra) => {
      const vistos: unknown[] = [];
      await expect(listar([{ items: [{ ...bom, ...extra }], nextSyncToken: 's' }], vistos)).rejects.toThrow('Listagem');
      expect(vistos).toEqual([expect.objectContaining({ id: 'bom' })]);
    });

    it.each<[string, Record<string, unknown>]>([
      ['hora marcada', {}], ['provisório', { status: 'tentative' }], ['sem duração', { end: h10 }], ['com fração de segundo', { start: { dateTime: '2031-01-01T10:00:00.000Z', timeZone: 'UTC' }, end: { dateTime: '2031-01-01T10:30:00.000Z' } }],
      ['dia inteiro', { start: dia1, end: dia2 }], ['início e fim iguais, escritos com casas diferentes', { start: { dateTime: '2031-01-01T10:00:00.00010Z' }, end: { dateTime: '2031-01-01T10:00:00.0001Z' } }],
      ['início e fim iguais, um deles sem fração', { end: { dateTime: '2031-01-01T10:00:00.0-03:00' } }],
      ['fim depois do início no mesmo milissegundo', { start: { dateTime: '2031-01-01T10:00:00.0001Z' }, end: { dateTime: '2031-01-01T10:00:00.00011Z' } }],
      ['fim depois do início, com menos casas', { start: { dateTime: '2031-01-01T10:00:00.0019Z' }, end: { dateTime: '2031-01-01T10:00:00.002Z' } }],
      ['dia inteiro com o fim no mesmo dia', { start: dia1, end: dia1 }], ['excluído sem horário', { status: 'cancelled', start: undefined, end: undefined }], ['excluído com horário', { status: 'cancelled' }]
    ])('evento %s: aceito', async (_nome, extra) => {
      await expect(listar([{ items: [{ ...bom, ...extra }], nextSyncToken: 's' }])).resolves.toMatchObject({ eventos: [{ id: 'bom' }], proximoSyncToken: 's' });
    });

    it.each<[string, Record<string, unknown>, string, string]>([
      ['fuso no campo separado', { start: { dateTime: '2031-01-01T10:00:00', timeZone: 'Asia/Kolkata' }, end: { dateTime: '2031-01-01T11:00:00.500', timeZone: 'Asia/Kolkata' } }, '2031-01-01T04:30:00.000Z', '2031-01-01T05:30:00.500Z'],
      ['um fuso em cada ponta', { start: { dateTime: '2031-01-01T10:00:00', timeZone: 'Asia/Kolkata' }, end: { dateTime: '2031-01-01T10:00:00', timeZone: 'America/Sao_Paulo' } }, '2031-01-01T04:30:00.000Z', '2031-01-01T13:00:00.000Z'],
      ['deslocamento e fuso: vale o deslocamento', { start: { dateTime: '2031-01-01T10:00:00Z', timeZone: 'Asia/Kolkata' }, end: { dateTime: '2031-01-01T11:00:00Z', timeZone: 'Nao/Existe' } }, '2031-01-01T10:00:00.000Z', '2031-01-01T11:00:00.000Z'],
      ['letras minúsculas', { start: { dateTime: '2031-01-01t10:00:00z' }, end: { dateTime: '2031-01-01T11:00:00Z' } }, '2031-01-01T10:00:00.000Z', '2031-01-01T11:00:00.000Z'],
      ['último segundo do dia', { start: { dateTime: '2031-01-01T23:59:59Z' }, end: { dateTime: '2031-01-02T00:00:00Z' } }, '2031-01-01T23:59:59.000Z', '2031-01-02T00:00:00.000Z']
    ])('R4-779-15: evento com %s é lido no instante certo', async (_nome, extra, inicio, fim) => {
      await expect(listar([{ items: [{ ...bom, ...extra }], nextSyncToken: 's' }])).resolves.toMatchObject({ eventos: [{ inicioEm: new Date(inicio), fimEm: new Date(fim) }] });
    });

    it.each([[410, SyncTokenExpiradoError], [503, 'HTTP 503']])('HTTP %s com corpo que não é JSON é reconhecido pelo código', async (status, erro) => {
      global.fetch = jest.fn(async (url: string) => String(url).includes('/token') ? new Response(JSON.stringify({ access_token: 't' })) : new Response('<html>', { status })) as unknown as typeof fetch;
      await expect(new ServicoGoogleCalendar().listarEventosAlterados(credenciais, 'token')).rejects.toThrow(erro as string);
    });

    it('campo de tipo inesperado que não decide nada vira ausente; evento de dia inteiro continua aceito', async () => {
      const { eventos } = await listar([{
        items: [{ ...bom, htmlLink: 7, extendedProperties: { private: { octaclinConsultaId: 7 } }, start: dia1, end: dia2 }],
        nextSyncToken: 's'
      }]);
      expect(eventos).toEqual([{ id: 'bom', status: 'confirmed', octaclinConsultaId: undefined, inicioEm: undefined, fimEm: undefined }]);
    });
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

    expect(resultado).toEqual({ sincronizado: false, motivo: 'falha_google_calendar', erro: expect.stringContaining('revogado'), conexaoRevogada: true });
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

  describe('R4-691-43 / R4-709: PATCH condicional à versão do evento e à vigência do estado local', () => {
    const entrada = {
      calendarId: 'primary', eventId: 'event-1', consultaId: 'consulta-1', resumo: 'Consulta sintetica',
      descricao: 'Sintetico', inicioEm: new Date('2026-07-22T16:00:00.000Z'), fimEm: new Date('2026-07-22T17:00:00.000Z'),
      timezone: 'America/Sao_Paulo', credenciais: { clientId: 'c', clientSecret: 's', refreshToken: 'r', calendarId: 'primary' }
    };
    const visto = { destinoComEvento: marcaDestinoGoogle('consulta-1', 'conta@exemplo.test') };
    type Requisicao = { metodo: string; url: string; ifMatch?: string; corpo?: Record<string, unknown> };
    type RespostaFalsa = number | { status: number; texto: string };

    // O SyntaxError do Response nativo nasce em outro realm (falha no instanceof Error do jest); o JSON.parse do
    // teste produz o erro real, com a amostra do corpo na mensagem.
    function respostaTexto({ status, texto }: { status: number; texto: string }): Response {
      const resposta = new Response(texto, { status });
      Object.defineProperty(resposta, 'json', { value: async () => JSON.parse(texto) });
      return resposta;
    }

    function googleFalso(respostasPatch: RespostaFalsa[], respostaGet?: { status: number; texto: string }) {
      const requisicoes: Requisicao[] = [];
      let versao = 0;
      global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
        const metodo = init?.method ?? 'GET';
        // R4-779-11: a leitura que identifica a agenda, depois do evento visto ativo.
        if (/\/calendars\/[^/]+$/.test(String(url))) return new Response(JSON.stringify({ id: 'conta@exemplo.test' }), { status: 200 });
        const cabecalhos = (init?.headers ?? {}) as Record<string, string>;
        requisicoes.push({
          metodo, url: String(url), ifMatch: cabecalhos['If-Match'],
          corpo: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
        });
        if (String(url).includes('/token')) return new Response(JSON.stringify({ access_token: 'token-1' }), { status: 200 });
        if (metodo === 'GET') {
          if (respostaGet) return respostaTexto(respostaGet);
          versao += 1;
          return new Response(JSON.stringify({ id: 'event-1', etag: `"v${versao}"` }), { status: 200 });
        }
        const resposta = respostasPatch.shift() ?? 200;
        if (typeof resposta === 'object') return respostaTexto(resposta);
        return new Response(
          JSON.stringify(resposta === 200 ? { id: 'event-1', etag: `"escrito-v${versao}"` } : { error: { message: 'x' } }),
          { status: resposta }
        );
      }) as unknown as typeof fetch;
      return requisicoes;
    }

    it('R4-709-48: lê a versão, confere a ficha, decide a vigência por último e envia o PATCH com If-Match', async () => {
      const requisicoes = googleFalso([200]);
      const ordem: string[] = [];
      const resultado = await new ServicoGoogleCalendar().atualizarEvento({
        ...entrada,
        confirmarNoEnvio: async () => { ordem.push(`ficha@${requisicoes.length}`); return true; },
        confirmarVigencia: async () => { ordem.push(`vigencia@${requisicoes.length}`); return 'vigente'; }
      });
      expect(requisicoes.map((r) => r.metodo)).toEqual(['POST', 'GET', 'PATCH']);
      expect(ordem).toEqual(['ficha@2', 'vigencia@2']);
      expect(requisicoes[2].ifMatch).toBe('"v1"');
      expect(resultado).toEqual({
        sincronizado: true, calendarId: 'primary', eventId: 'event-1', htmlLink: undefined, ...visto
      });
    });

    describe('R4-798-03: o evento que já está como o PATCH o deixaria não é escrito de novo', () => {
      const igual = {
        id: 'event-1', etag: '"v1"', status: 'confirmed', summary: 'Consulta sintetica', description: 'Sintetico',
        htmlLink: 'https://calendar.exemplo.test/e', attendees: [{ email: 'Paciente@exemplo.test' }],
        start: { dateTime: '2026-07-22T13:00:00-03:00', timeZone: 'America/Sao_Paulo' }, end: { dateTime: '2026-07-22T14:00:00-03:00', timeZone: 'America/Sao_Paulo' },
        extendedProperties: { private: { octaclinConsultaId: 'consulta-1' } }
      };
      const atualizar = async (evento: Record<string, unknown>, mais: Record<string, unknown> = {}) => {
        const requisicoes = googleFalso([200], { status: 200, texto: JSON.stringify(evento) });
        const confirmarVigencia = jest.fn(async () => 'vigente' as const);
        const resultado = await new ServicoGoogleCalendar().atualizarEvento({ ...entrada, emailConvidado: 'paciente@exemplo.test', confirmarVigencia, ...mais });
        return { resultado, metodos: requisicoes.map((r) => r.metodo), decisoes: confirmarVigencia.mock.calls.length };
      };

      it('igual: sincronizado com o link do evento, sem PATCH e sem decisão de envio', async () => {
        expect(await atualizar(igual)).toEqual({
          resultado: { sincronizado: true, calendarId: 'primary', eventId: 'event-1', htmlLink: igual.htmlLink, ...visto }, metodos: ['POST', 'GET'], decisoes: 0
        });
      });

      it.each<[string, Record<string, unknown>]>([
        ['cancelado', { status: 'cancelled' }],
        ['sem marcador da consulta', { extendedProperties: undefined }],
        ['outro título', { summary: 'Outro' }],
        ['outra descrição', { description: 'Outra' }],
        ['outro horário', { start: { dateTime: '2026-07-22T12:00:00-03:00', timeZone: 'America/Sao_Paulo' } }],
        ['outro fuso, mesmo instante (R4-798-10)', { start: { dateTime: '2026-07-22T13:00:00-03:00', timeZone: 'America/Manaus' } }],
        ['sem o fuso na resposta (R4-798-10)', { end: { dateTime: '2026-07-22T14:00:00-03:00' } }],
        ['outro local', { location: 'Sala 2' }],
        ['sem o convidado', { attendees: undefined }],
        ['um convidado a mais', { attendees: [...igual.attendees, { email: 'outro@exemplo.test' }] }]
      ])('controle, %s: o PATCH sai', async (_nome, diferenca) => {
        expect((await atualizar({ ...igual, ...diferenca })).metodos).toEqual(['POST', 'GET', 'PATCH']);
      });

      it('controle, convidado que a consulta não tem mais: o PATCH sai', async () => {
        expect((await atualizar(igual, { emailConvidado: undefined })).metodos).toEqual(['POST', 'GET', 'PATCH']);
      });
    });

    it('R4-709-03/48: ficha que deixa de aceitar escrita durante a releitura é vista pela decisão (sem PATCH)', async () => {
      const requisicoes = googleFalso([200]);
      let fichaAceita = true;
      const resultado = await new ServicoGoogleCalendar().atualizarEvento({
        ...entrada,
        confirmarNoEnvio: async () => { const aceita = fichaAceita; fichaAceita = false; return aceita; },
        confirmarVigencia: async () => (fichaAceita ? 'vigente' : 'ficha_indisponivel')
      });
      expect(requisicoes.map((r) => r.metodo)).toEqual(['POST', 'GET']);
      expect(resultado).toEqual({ sincronizado: false, motivo: 'ficha_indisponivel', ...visto });
    });

    it('R4-709-03: depois de um 412, a ficha é reconferida antes do novo PATCH', async () => {
      const requisicoes = googleFalso([412, 200]);
      const fichas = [true, false];
      const resultado = await new ServicoGoogleCalendar().atualizarEvento({
        ...entrada,
        confirmarNoEnvio: async () => fichas.shift() as boolean,
        confirmarVigencia: async () => 'vigente'
      });
      expect(requisicoes.map((r) => r.metodo)).toEqual(['POST', 'GET', 'PATCH', 'GET']);
      expect(resultado).toEqual({ sincronizado: false, motivo: 'ficha_indisponivel', ...visto });
    });

    it('decisão sob lock com ficha indisponível não chega ao PATCH', async () => {
      const requisicoes = googleFalso([]);
      const resultado = await new ServicoGoogleCalendar().atualizarEvento({ ...entrada, confirmarVigencia: async () => 'ficha_indisponivel' });
      expect(requisicoes.map((r) => r.metodo)).toEqual(['POST', 'GET']);
      expect(resultado).toEqual({ sincronizado: false, motivo: 'ficha_indisponivel', ...visto });
    });

    it('412: relê a versão, decide de novo e repete com a versão nova', async () => {
      const requisicoes = googleFalso([412, 200]);
      const confirmarVigencia = jest.fn(async () => 'vigente' as const);
      const resultado = await new ServicoGoogleCalendar().atualizarEvento({ ...entrada, confirmarVigencia });
      expect(requisicoes.map((r) => r.metodo)).toEqual(['POST', 'GET', 'PATCH', 'GET', 'PATCH']);
      expect(requisicoes.filter((r) => r.metodo === 'PATCH').map((r) => r.ifMatch)).toEqual(['"v1"', '"v2"']);
      expect(confirmarVigencia).toHaveBeenCalledTimes(2);
      expect(resultado).toEqual({ sincronizado: true, calendarId: 'primary', eventId: 'event-1', htmlLink: undefined, ...visto });
    });

    it('412 depois de uma remarcação local mais nova: não repete e não escreve o horário velho', async () => {
      const requisicoes = googleFalso([412]);
      const confirmarVigencia = jest.fn().mockResolvedValueOnce('vigente').mockResolvedValueOnce('superada');
      const resultado = await new ServicoGoogleCalendar().atualizarEvento({ ...entrada, confirmarVigencia });
      expect(requisicoes.map((r) => r.metodo)).toEqual(['POST', 'GET', 'PATCH', 'GET']);
      expect(resultado).toEqual({ sincronizado: false, motivo: 'remarcacao_superada', ...visto });
    });

    it('estado local já superado antes do primeiro PATCH: nada é escrito', async () => {
      const requisicoes = googleFalso([]);
      const resultado = await new ServicoGoogleCalendar().atualizarEvento({ ...entrada, confirmarVigencia: async () => 'superada' });
      expect(requisicoes.map((r) => r.metodo)).toEqual(['POST', 'GET']);
      expect(resultado).toEqual({ sincronizado: false, motivo: 'remarcacao_superada', ...visto });
    });

    it('412 persistente: desiste depois de 3 tentativas com falha sanitizada', async () => {
      const requisicoes = googleFalso([412, 412, 412, 412]);
      const resultado = await new ServicoGoogleCalendar().atualizarEvento({ ...entrada, confirmarVigencia: async () => 'vigente' });
      expect(requisicoes.filter((r) => r.metodo === 'PATCH')).toHaveLength(3);
      expect(resultado).toEqual({ sincronizado: false, motivo: 'falha_google_calendar', erro: expect.stringContaining('HTTP 412'), ...visto });
    });

    describe('R4-779-11: o resultado diz em que agenda o evento foi visto ativo', () => {
      const ativo = { id: 'event-1', etag: '"v1"', status: 'confirmed' };
      type Passo = [number, unknown];
      const pedir = (passos: Passo[], agenda: Passo = [200, { id: 'conta@exemplo.test' }], extra: Record<string, unknown> = {}) => {
        global.fetch = jest.fn(async (url: string) => {
          const [status, corpo] = String(url).includes('/token') ? [200, { access_token: 't' }] : String(url).includes('/events/') ? passos.shift() as Passo : agenda;
          return new Response(JSON.stringify(corpo), { status });
        }) as unknown as typeof fetch;
        return new ServicoGoogleCalendar().atualizarEvento({ ...entrada, confirmarVigencia: async () => 'vigente', ...extra });
      };

      it.each<[string, Passo[], Record<string, unknown>]>([
        ['PATCH confirmado', [[200, ativo], [200, ativo]], {}],
        ['PATCH recusado', [[200, ativo], [503, {}]], {}],
        ['PATCH com resposta ilegível', [[200, ativo], [200, {}]], {}],
        ['versão ausente', [[200, { ...ativo, etag: undefined }]], {}],
        ['três conflitos de versão', [[200, ativo], [412, {}], [200, ativo], [412, {}], [200, ativo], [412, {}]], {}],
        ['escrita superada', [[200, ativo]], { confirmarVigencia: async () => 'superada' }],
        ['ficha indisponível', [[200, ativo]], { confirmarNoEnvio: async () => false }],
        ['releitura incompleta', [[200, ativo], [412, {}], [200, {}]], {}],
        ['releitura nula', [[200, ativo], [412, {}], [200, null]], {}],
        ['releitura com o id e sem versão', [[200, ativo], [412, {}], [200, { id: 'event-1' }]], {}],
        ['releitura de outro evento, excluído', [[200, ativo], [412, {}], [200, { ...ativo, id: 'outro', status: 'cancelled' }], [503, {}]], {}],
        ['releitura que falha', [[200, ativo], [412, {}], [404, {}]], {}],
        ['resposta do PATCH sobre outro evento', [[200, ativo], [200, { ...ativo, id: 'outro', status: 'cancelled' }]], {}],
        ['decisão que falha', [[200, ativo]], { confirmarVigencia: async () => { throw new Error('banco'); } }],
        ['envio sem leitura antes', [[200, ativo]], { confirmarVigencia: undefined }]
      ])('%s: diz a agenda; sem identificá-la, nula', async (_nome, passos, extra) => {
        await expect(pedir([...passos], undefined, extra)).resolves.toHaveProperty('destinoComEvento', visto.destinoComEvento);
        await expect(pedir([...passos], [403, {}], extra)).resolves.toHaveProperty('destinoComEvento', null);
      });

      it.each<[string, Passo[]]>([
        ['excluído na leitura, e o PATCH falha', [[200, { ...ativo, status: 'cancelled' }], [503, {}]]],
        ['excluído na resposta do PATCH', [[200, ativo], [200, { ...ativo, status: 'cancelled' }]]],
        ['ativo e depois excluído na releitura', [[200, ativo], [412, {}], [200, { ...ativo, status: 'cancelled' }], [503, {}]]],
        ['ativo e depois excluído, sem versão', [[200, ativo], [412, {}], [200, { id: 'event-1', status: 'cancelled' }]]],
        ['excluído e depois releitura incompleta', [[200, { ...ativo, status: 'cancelled' }], [412, {}], [200, {}]]],
        ['não encontrado', [[404, {}]]],
        ['resposta de outro evento', [[200, { ...ativo, id: 'outro' }], [503, {}]]]
      ])('%s: não diz nada', async (_nome, passos) => {
        await expect(pedir(passos)).resolves.not.toHaveProperty('destinoComEvento');
      });

      it('POST que encontra um evento ativo com outro marcador também diz a agenda', async () => {
        const id = identificadorEventoGoogleDaConsulta('consulta-1');
        global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
          if (String(url).includes('/token')) return new Response(JSON.stringify({ access_token: 't' }), { status: 200 });
          if (init?.method === 'POST') return new Response('{}', { status: 409 });
          return new Response(JSON.stringify(String(url).includes('/events/') ? { id, status: 'confirmed' } : { id: 'conta@exemplo.test' }), { status: 200 });
        }) as unknown as typeof fetch;
        const resultado = await new ServicoGoogleCalendar().criarEvento({ ...entrada, confirmarVigencia: async () => 'vigente' });
        expect(resultado).toMatchObject({ sincronizado: false, envioIncerto: true, ...visto });
      });
    });

    describe('R4-798-21: ver o evento ativo numa agenda não se perde porque a outra decidiu o resultado', () => {
      const marca = (agenda: string) => marcaDestinoGoogle('consulta-1', agenda);
      const RECUSA = { error: { errors: [{ reason: 'forbidden' }] } };
      type Passo = [number, unknown?];
      // Dois locais: a agenda do vínculo e a configurada, cada uma com o que responde à leitura do evento e ao DELETE.
      async function conferir(porAgenda: Record<'vinculada' | 'primary', { evento: Passo; apagar?: Passo; identificar?: number }>, id = (agenda: string) => `${agenda}@exemplo.test`) {
        global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
          const agenda = String(url).includes('/calendars/vinculada') ? 'vinculada' as const : 'primary' as const;
          const passo: Passo = String(url).includes('/token') ? [200, { access_token: 't' }]
            : !String(url).includes('/events/') ? [porAgenda[agenda].identificar ?? 200, { id: id(agenda) }]
            : init?.method === 'DELETE' ? porAgenda[agenda].apagar ?? [204] : porAgenda[agenda].evento;
          return new Response(passo[0] === 204 ? null : JSON.stringify(passo[1] ?? {}), { status: passo[0] });
        }) as unknown as typeof fetch;
        const vistos: Array<string | null> = [];
        const resultado = await new ServicoGoogleCalendar().cancelarEventoDaConsultaSemVinculo({
          consultaId: 'consulta-1', vinculo: { calendarId: 'vinculada', eventId: 'event-1' }, credenciais: entrada.credenciais,
          agendas: [marca(id('vinculada')), marca(id('primary'))], envioIncertoDesde: '2026-07-22T10:00:00.000Z',
          decidirAvisoNoEnvio: async () => 'silencioso', aoVerAtivo: async (destino) => { vistos.push(destino); }
        });
        return { resultado, vistos };
      }
      const ativo = (id: string) => ({ id, etag: '"v1"', status: 'confirmed', extendedProperties: { private: { octaclinConsultaId: 'consulta-1' } } });
      const idDaConsulta = identificadorEventoGoogleDaConsulta('consulta-1');

      it('vista ativa na primeira, que não deixou apagar; resolvida a segunda: a primeira é registrada', async () => {
        const { resultado, vistos } = await conferir({ vinculada: { evento: [200, ativo('event-1')], apagar: [503] }, primary: { evento: [410] } });
        expect(resultado).toMatchObject({ agendaResolvida: marca('primary@exemplo.test') });
        expect(vistos).toEqual([marca('vinculada@exemplo.test')]);
      });

      it('falha passageira na primeira; vista ativa na segunda, sem permissão: a segunda é registrada, e o resultado é tentar de novo', async () => {
        const { resultado, vistos } = await conferir({ vinculada: { evento: [503] }, primary: { evento: [200, ativo(idDaConsulta)], apagar: [403, RECUSA] } });
        expect(resultado).toMatchObject({ sincronizado: false, motivo: 'falha_google_calendar' });
        expect(resultado).not.toHaveProperty('outraAgenda');
        expect(vistos).toEqual([marca('primary@exemplo.test')]);
      });

      it('sem permissão na primeira e falha passageira na segunda: tenta de novo com a mesma conta, e a primeira é registrada', async () => {
        const { resultado, vistos } = await conferir({ vinculada: { evento: [200, ativo('event-1')], apagar: [403, RECUSA] }, primary: { evento: [503] } });
        expect(resultado).toMatchObject({ sincronizado: false, motivo: 'falha_google_calendar', erro: expect.stringContaining('HTTP 503') });
        expect(resultado).not.toHaveProperty('outraAgenda');
        expect(vistos).toEqual([marca('vinculada@exemplo.test')]);
      });

      it('vista ativa na primeira, e o Google não diz qual é a segunda: a primeira é registrada mesmo assim', async () => {
        const { resultado, vistos } = await conferir({ vinculada: { evento: [200, ativo('event-1')], apagar: [403, RECUSA] }, primary: { evento: [404], identificar: 503 } });
        expect(resultado).toMatchObject({ sincronizado: false, motivo: 'falha_google_calendar' });
        expect(resultado).not.toHaveProperty('outraAgenda');
        expect(vistos).toEqual([marca('vinculada@exemplo.test')]);
      });

      it.each(['forbidden', 'requiredAccessLevel', 'forbiddenForNonOrganizer'])('403 com o motivo %s, na leitura ou na exclusão, pede a outra conta', async (reason) => {
        const recusa: Passo = [403, { error: { errors: [{ reason }] } }];
        const naLeitura = await conferir({ vinculada: { evento: recusa }, primary: { evento: recusa } });
        expect(naLeitura.resultado).toMatchObject({ sincronizado: false, outraAgenda: true });
        expect(naLeitura.vistos).toEqual([]);
        const naExclusao = await conferir({ vinculada: { evento: [200, ativo('event-1')], apagar: recusa }, primary: { evento: recusa } });
        expect(naExclusao.resultado).toMatchObject({ sincronizado: false, outraAgenda: true });
      });

      it('esta conta não pode nem identificar a agenda do vínculo: é falta de alcance, e não dúvida a repetir', async () => {
        const identificar = (recusa: Passo) => {
          global.fetch = jest.fn(async (url: string) => {
            const passo: Passo = String(url).includes('/token') ? [200, { access_token: 't' }]
              : String(url).includes('/calendars/vinculada') ? recusa : [200, { id: 'outra-conta@exemplo.test' }];
            return new Response(JSON.stringify(passo[1] ?? {}), { status: passo[0] });
          }) as unknown as typeof fetch;
          return new ServicoGoogleCalendar().alcancaAlgumaAgenda({
            consultaId: 'consulta-1', vinculo: { calendarId: 'vinculada', eventId: 'event-1' }, credenciais: entrada.credenciais, agendas: [marca('vinculada@exemplo.test')]
          });
        };
        await expect(identificar([403, RECUSA])).resolves.toBe(false);
        await expect(identificar([404])).resolves.toBe(false);
        await expect(identificar([403])).rejects.toThrow('HTTP 403');
      });

      it('a agenda configurada recusa dizer qual é: também é falta de alcance, menos no limite de uso e sem motivo (R4-798-25)', async () => {
        const identificar = (recusa: Passo) => {
          global.fetch = jest.fn(async (url: string) => {
            const [status, corpo]: Passo = String(url).includes('/token') ? [200, { access_token: 't' }] : recusa;
            return new Response(JSON.stringify(corpo ?? {}), { status });
          }) as unknown as typeof fetch;
          return new ServicoGoogleCalendar().alcancaAlgumaAgenda({ consultaId: 'consulta-1', credenciais: entrada.credenciais, agendas: [marca('primary@exemplo.test')] });
        };
        await expect(identificar([403, RECUSA])).resolves.toBe(false);
        await expect(identificar([403, { error: { errors: [{ reason: 'rateLimitExceeded' }] } }])).rejects.toThrow('HTTP 403');
        await expect(identificar([404])).rejects.toThrow('HTTP 404');
      });

      it('atualizar: o evento não aparece, e a conta é recusada ao dizer qual é a agenda: pede a outra conta (R4-798-25)', async () => {
        const atualizar = (recusa: Passo) => {
          global.fetch = jest.fn(async (url: string) => {
            const [status, corpo]: Passo = String(url).includes('/token') ? [200, { access_token: 't' }] : String(url).includes('/events/') ? [404] : recusa;
            return new Response(JSON.stringify(corpo ?? {}), { status });
          }) as unknown as typeof fetch;
          return new ServicoGoogleCalendar().atualizarEvento({ ...entrada, calendarId: 'primary', agendas: [marca('primary@exemplo.test')], confirmarVigencia: async () => 'vigente' });
        };
        await expect(atualizar([403, RECUSA])).resolves.toMatchObject({ sincronizado: false, outraAgenda: true });
        await expect(atualizar([403])).resolves.not.toHaveProperty('outraAgenda');
        await expect(atualizar([404])).resolves.not.toHaveProperty('outraAgenda');
      });

      it.each<[string, Passo]>([['410', [410]], ['evento já cancelado', [200, { ...ativo('event-1'), status: 'cancelled' }]]])(
        '%s: com vínculo, o cancelamento está cumprido; sem vínculo, nada havia a apagar', async (_nome, evento) => {
          const comVinculo = await conferir({ vinculada: { evento }, primary: { evento: [503] } });
          expect(comVinculo.resultado).toMatchObject({ sincronizado: true, calendarId: 'vinculada', eventId: 'event-1', agendaResolvida: marca('vinculada@exemplo.test') });
          global.fetch = jest.fn(async (url: string) => new Response(JSON.stringify(
            String(url).includes('/token') ? { access_token: 't' } : String(url).includes('/events/') ? evento[1] === undefined ? {} : { ...ativo(idDaConsulta), status: 'cancelled' } : { id: 'primary@exemplo.test' }
          ), { status: String(url).includes('/events/') ? evento[0] : 200 })) as unknown as typeof fetch;
          await expect(new ServicoGoogleCalendar().cancelarEventoDaConsultaSemVinculo({ consultaId: 'consulta-1', credenciais: entrada.credenciais }))
            .resolves.toMatchObject({ sincronizado: false, motivo: 'evento_google_ausente', conferidoNoGoogle: true });
        });

      it('atualizar: a conta que não pode nem ler o evento pede a outra conta; recusa sem motivo tenta de novo', async () => {
        const atualizar = (recusa: Passo) => {
          global.fetch = jest.fn(async (url: string) => String(url).includes('/token')
            ? new Response(JSON.stringify({ access_token: 't' }), { status: 200 })
            : new Response(JSON.stringify(recusa[1] ?? {}), { status: recusa[0] })) as unknown as typeof fetch;
          return new ServicoGoogleCalendar().atualizarEvento({ ...entrada, confirmarVigencia: async () => 'vigente' });
        };
        await expect(atualizar([403, RECUSA])).resolves.toMatchObject({ sincronizado: false, outraAgenda: true });
        await expect(atualizar([403])).resolves.not.toHaveProperty('outraAgenda');
      });

      it('os dois nomes são da mesma agenda: a falha na do vínculo não vira "resolvida" por causa do outro id', async () => {
        const { resultado } = await conferir({ vinculada: { evento: [503] }, primary: { evento: [410] } }, () => 'conta@exemplo.test');
        expect(resultado).toMatchObject({ sincronizado: false, motivo: 'falha_google_calendar' });
        expect(resultado).not.toHaveProperty('agendaResolvida');
      });
    });

    it('R4-709-05: GET de versão com corpo não JSON vira mensagem fixa, sem conteúdo remoto', async () => {
      googleFalso([], { status: 502, texto: '<html>CANARIO_REMOTO_GET</html>' });
      const resultado = await new ServicoGoogleCalendar().atualizarEvento({ ...entrada, confirmarVigencia: async () => 'vigente' });
      expect(resultado).toEqual({ sincronizado: false, motivo: 'falha_google_calendar', erro: expect.stringContaining('HTTP 502') });
      expect(JSON.stringify(resultado)).not.toContain('CANARIO_REMOTO_GET');
    });

    it('R4-709-05: GET 200 sem JSON válido e 412 final sem JSON viram mensagem fixa', async () => {
      googleFalso([], { status: 200, texto: 'CANARIO_REMOTO_200' });
      const semJson = await new ServicoGoogleCalendar().atualizarEvento({ ...entrada, confirmarVigencia: async () => 'vigente' });
      expect(JSON.stringify(semJson)).not.toContain('CANARIO_REMOTO_200');
      expect(semJson).toEqual(expect.objectContaining({ sincronizado: false, motivo: 'falha_google_calendar' }));

      const texto = { status: 412, texto: 'CANARIO_REMOTO_412' };
      googleFalso([texto, texto, texto]);
      const final = await new ServicoGoogleCalendar().atualizarEvento({ ...entrada, confirmarVigencia: async () => 'vigente' });
      expect(final).toEqual({ sincronizado: false, motivo: 'falha_google_calendar', erro: expect.stringContaining('HTTP 412'), ...visto });
      expect(JSON.stringify(final)).not.toContain('CANARIO_REMOTO_412');
    });
  });
});
