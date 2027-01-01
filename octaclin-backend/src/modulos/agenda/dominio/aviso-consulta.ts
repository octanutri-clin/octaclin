import { createHash } from 'node:crypto';
import { normalizarLinkTeleconsulta, normalizarModalidadeConsulta } from './teleconsulta';

/**
 * R4-691-20/21/22: versão do aviso de consulta (agendamento ou cancelamento) enviado ao paciente.
 *
 * A agenda grava a versão no payload cifrado da mensagem. O worker de comunicações recalcula a versão a partir
 * da consulta atual antes de chamar o provedor e suprime o aviso que não corresponde mais a ela. O
 * reprocessamento manual usa a mesma versão para decidir entre republicar e substituir. A versão cobre tudo o
 * que a agenda usa para montar o conteúdo enviado: horário, fuso, modalidade, link de sala (só no agendamento),
 * local, nomes e contatos lidos da consulta.
 */
export type TipoAvisoConsulta = 'agendamento' | 'cancelamento';

export const STATUS_CONSULTA_TERMINAIS = ['concluida', 'falta', 'cancelada'] as const;

export const ASSUNTO_AVISO_CONSULTA: Record<TipoAvisoConsulta, string> = {
  agendamento: 'Consulta agendada - OctaClin',
  cancelamento: 'Consulta cancelada - OctaClin'
};


export interface ConsultaDoAviso {
  id: string;
  pacienteId: string;
  status: string;
  inicioEm: Date;
  fimEm: Date;
  timezone?: string | null;
  modalidade?: string | null;
  linkTeleconsulta?: string | null;
  local?: string | null;
  titulo?: string | null;
  payload?: Record<string, unknown> | null;
}

export interface MarcaAvisoConsulta {
  consultaId: string;
  tipo: TipoAvisoConsulta;
  versao: string;
}

function textoOuNulo(valor: unknown): string | null {
  return typeof valor === 'string' ? valor : null;
}

function consultaEncerrada(status: string): boolean {
  return (STATUS_CONSULTA_TERMINAIS as readonly string[]).includes(status);
}

/** Link só acompanha eventos que ainda vão acontecer: cancelamento não leva sala. */
export function linkTeleconsultaDoAviso(consulta: ConsultaDoAviso, tipo: TipoAvisoConsulta): string | undefined {
  if (tipo === 'cancelamento') return undefined;
  if (normalizarModalidadeConsulta(consulta.modalidade) !== 'online') return undefined;
  return normalizarLinkTeleconsulta(consulta.linkTeleconsulta);
}

/**
 * R4-788-29: o lembrete (o de 24 horas ou uma etapa do calendário) foi escrito para a consulta como ela é agora: horário, modalidade
 * e sala. O payload dele guarda esses campos; a etapa do calendário não traz o fim, que também não aparece no texto.
 */
export function lembreteAtual(consulta: ConsultaDoAviso, payload: Record<string, unknown>): boolean {
  return payload.consultaInicioEm === consulta.inicioEm.toISOString() &&
    (payload.consultaFimEm === undefined || payload.consultaFimEm === consulta.fimEm.toISOString()) &&
    normalizarModalidadeConsulta(payload.modalidade) === normalizarModalidadeConsulta(consulta.modalidade) &&
    (payload.linkTeleconsulta ?? undefined) === linkTeleconsultaDoAviso(consulta, 'agendamento');
}

export function versaoAvisoConsulta(consulta: ConsultaDoAviso, tipo: TipoAvisoConsulta): string {
  const payload = consulta.payload ?? {};
  const partes = [
    'aviso-consulta:v1',
    tipo,
    consulta.id,
    consulta.pacienteId,
    consulta.inicioEm.toISOString(),
    consulta.fimEm.toISOString(),
    consulta.timezone ?? null,
    normalizarModalidadeConsulta(consulta.modalidade),
    linkTeleconsultaDoAviso(consulta, tipo) ?? null,
    // O texto do agendamento usa o link bruto da consulta; a versão acompanha os dois.
    tipo === 'agendamento' ? consulta.linkTeleconsulta ?? null : null,
    consulta.local ?? null,
    textoOuNulo(payload.pacienteNome) ?? consulta.titulo ?? null,
    textoOuNulo(payload.profissionalNome),
    textoOuNulo(payload.emailContato),
    textoOuNulo(payload.whatsappContato)
  ];
  return createHash('sha256').update(JSON.stringify(partes)).digest('hex');
}

/** Agendamento vale para consulta aberta; cancelamento, para consulta cancelada. Os dois exigem a mesma versão. */
export function avisoConsultaVigente(
  consulta: ConsultaDoAviso | null | undefined,
  pacienteId: string | null | undefined,
  tipo: TipoAvisoConsulta,
  versao: string
): boolean {
  if (!consulta || !pacienteId || consulta.pacienteId !== pacienteId) return false;
  if (tipo === 'agendamento' ? consultaEncerrada(consulta.status) : consulta.status !== 'cancelada') return false;
  return versaoAvisoConsulta(consulta, tipo) === versao;
}

export function lerAvisoConsulta(payload: Record<string, unknown>): MarcaAvisoConsulta | undefined {
  const { consultaId, avisoConsulta, versaoAviso } = payload;
  if (typeof consultaId !== 'string' || typeof versaoAviso !== 'string') return undefined;
  if (avisoConsulta !== 'agendamento' && avisoConsulta !== 'cancelamento') return undefined;
  return { consultaId, tipo: avisoConsulta, versao: versaoAviso };
}

/** Tipo de aviso de uma mensagem gravada antes da marca de versão, identificado pelo assunto. */
export function tipoAvisoConsultaLegado(payload: Record<string, unknown>): TipoAvisoConsulta | undefined {
  if (typeof payload.consultaId !== 'string') return undefined;
  if (payload.assunto === ASSUNTO_AVISO_CONSULTA.agendamento) return 'agendamento';
  if (payload.assunto === ASSUNTO_AVISO_CONSULTA.cancelamento) return 'cancelamento';
  return undefined;
}

/**
 * R4-788-22/25: a consulta usa o contato da ficha neste canal, e os avisos dela só valem enquanto esse for o contato de lá. A marca
 * fica na consulta (`emailContatoConfirmado` e `whatsappContatoConfirmado`), fora da versão do aviso.
 */
export function contatoSegueFicha(consulta: { payload?: Record<string, unknown> | null }, tipo: 'email' | 'whatsapp'): boolean {
  return consulta.payload?.[`${tipo}ContatoConfirmado`] !== undefined;
}
