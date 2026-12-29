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
    formatador = new Intl.DateTimeFormat('en-US', {
      timeZone: fuso, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric'
    });
  } catch {
    return undefined;
  }
  const alvo = Date.parse(`${local}Z`);
  const deslocamento = (instante: number) => {
    const segundoCheio = Math.floor(instante / 1000) * 1000;
    const p = Object.fromEntries(formatador.formatToParts(segundoCheio).map((parte) => [parte.type, Number(parte.value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - segundoCheio;
  };
  const DIA_MS = 24 * 60 * 60 * 1000;
  const [antes, depois] = [alvo - deslocamento(alvo - DIA_MS), alvo - deslocamento(alvo + DIA_MS)];
  return new Date([antes, depois].find((instante) => instante + deslocamento(instante) === alvo) ?? antes);
}
