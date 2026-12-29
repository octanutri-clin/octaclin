import { dataIsoNoTimezoneClinico, obterTimezoneClinico, obterTimezoneClinicoDoTenant, instanteNoFuso } from './timezone-clinico';
import type { EntityManager } from 'typeorm';

describe('timezone-clinico', () => {
  const original = process.env.GOOGLE_CALENDAR_TIMEZONE;

  afterEach(() => {
    if (original === undefined) delete process.env.GOOGLE_CALENDAR_TIMEZONE;
    else process.env.GOOGLE_CALENDAR_TIMEZONE = original;
  });

  describe('obterTimezoneClinico', () => {
    it('usa America/Sao_Paulo como padrao quando a variavel nao esta configurada', () => {
      delete process.env.GOOGLE_CALENDAR_TIMEZONE;
      expect(obterTimezoneClinico()).toBe('America/Sao_Paulo');
    });

    it('usa a variavel configurada quando e um timezone valido', () => {
      process.env.GOOGLE_CALENDAR_TIMEZONE = 'America/New_York';
      expect(obterTimezoneClinico()).toBe('America/New_York');
    });

    // Fail-closed para o padrao conhecido: um valor invalido nao pode
    // quebrar o calculo de "hoje" em produção.
    it('cai para o padrao quando a variavel configurada e invalida', () => {
      process.env.GOOGLE_CALENDAR_TIMEZONE = 'Nao/Existe';
      expect(obterTimezoneClinico()).toBe('America/Sao_Paulo');
    });
  });

  describe('dataIsoNoTimezoneClinico', () => {
    it('formata a data corrente como YYYY-MM-DD no timezone informado', () => {
      const resultado = dataIsoNoTimezoneClinico('America/Sao_Paulo');
      expect(resultado).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
  });
  it('le somente a configuracao do tenant verificado e prioriza seu fuso',async()=>{
    process.env.GOOGLE_CALENDAR_TIMEZONE='America/Sao_Paulo';
    const query=jest.fn(async()=>[{timezone:'America/Rio_Branco'}]);
    expect(await obterTimezoneClinicoDoTenant({query} as unknown as EntityManager,'tenant-sintetico')).toBe('America/Rio_Branco');
    expect(query).toHaveBeenCalledWith(expect.stringContaining("chave='conta_cliente'"),['tenant-sintetico']);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('tenant_id=$1'),['tenant-sintetico']);
  });
  it('mantem o resolvedor canonico quando nao ha configuracao da clinica',async()=>{
    process.env.GOOGLE_CALENDAR_TIMEZONE='America/New_York';
    const query=jest.fn(async()=>[]);
    expect(await obterTimezoneClinicoDoTenant({query} as unknown as EntityManager,'tenant-sintetico')).toBe('America/New_York');
  });
});

describe('instanteNoFuso', () => {
  it.each([
    ['fuso sem horário de verão', '2031-01-01T10:00:00', 'Asia/Kolkata', '2031-01-01T04:30:00.000Z'],
    ['inverno', '2031-01-15T10:00:00.250', 'America/New_York', '2031-01-15T15:00:00.250Z'],
    ['verão', '2031-07-15T10:00:00', 'America/New_York', '2031-07-15T14:00:00.000Z'],
    ['antes da mudança, no mesmo dia', '2031-03-09T01:59:59', 'America/New_York', '2031-03-09T06:59:59.000Z'],
    ['depois da mudança, no mesmo dia', '2031-03-09T03:00:00', 'America/New_York', '2031-03-09T07:00:00.000Z'],
    ['hora pulada: conta com o deslocamento anterior', '2031-03-09T02:30:00', 'America/New_York', '2031-03-09T07:30:00.000Z'],
    ['hora repetida: a primeira', '2031-11-02T01:30:00', 'America/New_York', '2031-11-02T05:30:00.000Z'],
    ['depois da hora repetida', '2031-11-02T02:00:00', 'America/New_York', '2031-11-02T07:00:00.000Z'],
    ['hora pulada em fuso à frente de UTC', '2031-03-30T02:30:00', 'Europe/Berlin', '2031-03-30T01:30:00.000Z'],
    ['hora repetida em fuso à frente de UTC', '2031-10-26T02:30:00', 'Europe/Berlin', '2031-10-26T00:30:00.000Z'],
    ['ano 0000', '0000-01-01T00:00:00', 'Etc/UTC', '0000-01-01T00:00:00.000Z'],
    ['ano 0001', '0001-01-01T00:00:00', 'Asia/Kolkata', '0000-12-31T18:06:32.000Z'],
    ['ano 0099', '0099-01-01T10:00:00', 'Etc/UTC', '0099-01-01T10:00:00.000Z'],
    ['último segundo do ano 0099', '0099-12-31T23:59:59', 'Etc/UTC', '0099-12-31T23:59:59.000Z'],
    ['começo do ano 0100', '0100-01-01T00:00:00', 'Etc/UTC', '0100-01-01T00:00:00.000Z'],
    ['fim do ano 9999', '9999-12-31T23:59:59', 'Etc/UTC', '9999-12-31T23:59:59.000Z'],
    ['fuso mais adiantado, à meia-noite', '2031-01-01T00:00:00', 'Pacific/Kiritimati', '2030-12-31T10:00:00.000Z'],
    ['fuso mais atrasado', '2031-01-01T23:00:00', 'Pacific/Pago_Pago', '2031-01-02T10:00:00.000Z']
  ])('%s', (_nome, local, fuso, esperado) => {
    expect(instanteNoFuso(local, fuso)?.toISOString()).toBe(esperado);
  });

  it.each(['Nao/Existe', '', '+03:00'])('fuso "%s" não é nome IANA: sem instante', (fuso) => {
    expect(instanteNoFuso('2031-01-01T10:00:00', fuso)).toBeUndefined();
  });
});
