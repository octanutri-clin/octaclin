import type { EntityManager } from 'typeorm';

const TIMEZONE_CLINICO_PADRAO = 'America/Sao_Paulo';

/**
 * Timezone da clinica, hoje derivado da mesma variavel usada pela
 * integracao com o Google Calendar. Extraido de `ServicoDashboardClinico`
 * (Fase 264.4) para ser compartilhado por qualquer calculo de "hoje" que
 * precise da mesma nocao de dia civil da clinica -- ver
 * `docs/history/phases/PLANO_FASE_273.md`, secao 5.
 */
export function obterTimezoneClinico(valor = process.env.GOOGLE_CALENDAR_TIMEZONE): string {
  const configurado = valor?.trim() || TIMEZONE_CLINICO_PADRAO;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: configurado }).format();
    return configurado;
  } catch {
    return TIMEZONE_CLINICO_PADRAO;
  }
}

/** Server-owned account configuration, scoped by the verified tenant; no browser input. */
export async function obterTimezoneClinicoDoTenant(m: EntityManager, tenantId: string): Promise<string> {
  const [config] = await m.query(`select valor->>'timezone' as timezone from tenant_configuracoes
    where tenant_id=$1 and chave='conta_cliente' for share`, [tenantId]);
  const configurado = typeof config?.timezone === 'string' && config.timezone.trim()
    ? config.timezone : undefined;
  return obterTimezoneClinico(configurado);
}

/** Data corrente (YYYY-MM-DD) no timezone informado, para comparar com colunas `date`. */
export function dataIsoNoTimezoneClinico(timezone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date());
}

/**
 * Instante de um horário local `AAAA-MM-DDTHH:MM:SS` em um fuso IANA; indefinido se o fuso não existir. Na mudança de
 * horário vale a regra do RFC 5545: a hora repetida é a primeira, e a pulada conta com o deslocamento anterior.
 */
export function instanteNoFuso(local: string, fuso: string): Date | undefined {
  // O Intl também aceita `+03:00`, que não é nome de fuso.
  if (!/^[A-Za-z]/.test(fuso)) return undefined;
  let formatador: Intl.DateTimeFormat;
  try {
    formatador = new Intl.DateTimeFormat('en-US', { timeZone: fuso, timeZoneName: 'longOffset' });
  } catch {
    return undefined;
  }
  const alvo = Date.parse(`${local}Z`);
  // O deslocamento vem pronto (`GMT-03:00`, com segundos nas datas antigas), sem remontar a data: `Date.UTC` lê os anos 0 a 99 como 1900.
  const deslocamento = (instante: number) => {
    const nome = formatador.formatToParts(instante).find((parte) => parte.type === 'timeZoneName')?.value ?? '';
    const [, sinal, horas, minutos, segundos = '0'] = /([+-])(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(nome) ?? ['', '+', '0', '0'];
    return Number(`${sinal}1`) * (Number(horas) * 3600 + Number(minutos) * 60 + Number(segundos)) * 1000;
  };
  const DIA_MS = 24 * 60 * 60 * 1000;
  const [antes, depois] = [alvo - deslocamento(alvo - DIA_MS), alvo - deslocamento(alvo + DIA_MS)];
  return new Date([antes, depois].find((instante) => instante + deslocamento(instante) === alvo) ?? antes);
}
