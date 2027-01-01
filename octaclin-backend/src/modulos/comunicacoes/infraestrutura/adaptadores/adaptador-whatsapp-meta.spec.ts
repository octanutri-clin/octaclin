import { AdaptadorWhatsAppMeta } from './adaptador-whatsapp-meta';
import { FalhaSemEnvio } from './adaptador-notificacao';

describe('AdaptadorWhatsAppMeta', () => {
  const fetchOriginal = global.fetch;

  beforeEach(() => {
    delete process.env.META_WHATSAPP_TOKEN;
    delete process.env.META_WHATSAPP_PHONE_NUMBER_ID;
    delete process.env.META_WHATSAPP_API_VERSION;
  });

  afterEach(() => {
    global.fetch = fetchOriginal;
    delete process.env.META_WHATSAPP_TOKEN;
    delete process.env.META_WHATSAPP_PHONE_NUMBER_ID;
    delete process.env.META_WHATSAPP_API_VERSION;
  });

  it('deve priorizar META_WHATSAPP_TOKEN quando o canal tambem possui token configurado', async () => {
    process.env.META_WHATSAPP_TOKEN = 'token-env';

    const chamadas: Array<{ url: string; init: RequestInit }> = [];
    global.fetch = jest.fn(async (url: string, init: RequestInit) => {
      chamadas.push({ url, init });
      return {
        ok: true,
        json: jest.fn(async () => ({ messages: [{ id: 'wamid-env' }] }))
      } as unknown as Response;
    }) as jest.Mock;

    const resultado = await new AdaptadorWhatsAppMeta().enviar({
      canal: {
        configuracao: {
          token: 'token-canal',
          phoneNumberId: '1166704896532308',
          apiVersion: 'v25.0'
        }
      } as never,
      template: {
        codigoExterno: 'hello_world',
        nome: 'Hello World',
        conteudo: { idioma: 'en_US' }
      } as never,
      payload: { destino: '5511992362080' }
    });

    expect(resultado.idExterno).toBe('wamid-env');
    expect(chamadas[0].init.headers).toMatchObject({
      Authorization: 'Bearer token-env'
    });
  });

  it('deve usar token do canal como fallback quando a variavel de ambiente nao existir', async () => {
    const chamadas: Array<{ url: string; init: RequestInit }> = [];
    global.fetch = jest.fn(async (url: string, init: RequestInit) => {
      chamadas.push({ url, init });
      return {
        ok: true,
        json: jest.fn(async () => ({ messages: [{ id: 'wamid-canal' }] }))
      } as unknown as Response;
    }) as jest.Mock;

    const resultado = await new AdaptadorWhatsAppMeta().enviar({
      canal: {
        configuracao: {
          token: 'token-canal',
          phoneNumberId: '1166704896532308',
          apiVersion: 'v25.0'
        }
      } as never,
      template: {
        codigoExterno: 'hello_world',
        nome: 'Hello World',
        conteudo: { idioma: 'en_US' }
      } as never,
      payload: { destino: '5511992362080' }
    });

    expect(resultado.idExterno).toBe('wamid-canal');
    expect(chamadas[0].init.headers).toMatchObject({
      Authorization: 'Bearer token-canal'
    });
  });

  it('rejeita versao ou phone number id malformados antes de construir a URL externa', async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock as never;

    await expect(
      new AdaptadorWhatsAppMeta().enviar({
        canal: {
          configuracao: {
            token: 'token-canal',
            phoneNumberId: '../me',
            apiVersion: 'v25.0/../../oauth/access_token'
          }
        } as never,
        template: { nome: 'Aviso', conteudo: {} } as never,
        payload: { destino: '5511999999999' }
      })
    ).rejects.toThrow('Configuracao WhatsApp invalida');

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('impede redirect automatico e limita a duracao da chamada Meta', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: jest.fn(async () => ({ messages: [{ id: 'wamid-seguro' }] }))
    })) as never;

    await new AdaptadorWhatsAppMeta().enviar({
      canal: { configuracao: { token: 'token', phoneNumberId: '1166704896532308', apiVersion: 'v25.0' } } as never,
      template: { nome: 'Aviso', conteudo: {} } as never,
      payload: { destino: '5511999999999' }
    });

    expect(fetch).toHaveBeenCalledWith(
      'https://graph.facebook.com/v25.0/1166704896532308/messages',
      expect.objectContaining({ redirect: 'error', signal: expect.any(AbortSignal) })
    );
  });

  describe('R4-788-16: só a falha que prova que nada saiu permite repetir sozinho', () => {
    const enviar = (configuracao: Record<string, unknown> = { token: 'token-canal', phoneNumberId: '1000000000000001', apiVersion: 'v25.0' }) =>
      new AdaptadorWhatsAppMeta().enviar({
        canal: { configuracao } as never, template: { nome: 'modelo', conteudo: {} } as never, payload: { destino: '5500000000000' }
      }).catch((erro: unknown) => erro);
    const responder = (status: number) => { global.fetch = jest.fn(async () => ({ ok: false, status, json: async () => ({}) })) as never; };

    it.each([400, 401, 404, 429])('recusa HTTP %s', async (status) => {
      responder(status);
      expect(await enviar()).toBeInstanceOf(FalhaSemEnvio);
    });

    it('sem configuração, o provedor nem é chamado', async () => {
      global.fetch = jest.fn();
      expect(await enviar({})).toBeInstanceOf(FalhaSemEnvio);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it.each([408, 500, 502, 504])('HTTP %s pode ter sido aceito', async (status) => {
      responder(status);
      expect(await enviar()).not.toBeInstanceOf(FalhaSemEnvio);
    });

    it('resposta perdida pode ter sido aceita', async () => {
      global.fetch = jest.fn(async () => { throw new TypeError('fetch failed'); }) as never;
      const erro = await enviar();
      expect(erro).toBeInstanceOf(Error);
      expect(erro).not.toBeInstanceOf(FalhaSemEnvio);
    });
  });
});
