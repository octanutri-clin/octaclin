import { createHash } from 'node:crypto';
import { normalizarModalidadeConsulta } from '../dominio/teleconsulta';
import type { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';

/** R4-691-43: campos do evento do Google derivados da consulta (o mesmo conteúdo no envio e na vigência). */
export function conteudoEventoGoogle(consulta: AgendaConsultaOrm) {
  const { pacienteNome, profissionalNome, emailContatoConfirmado, emailContato } = (consulta.payload ?? {}) as Record<string, unknown>;
  const texto = (valor: unknown) => (typeof valor === 'string' ? valor : undefined);
  return {
    resumo: consulta.titulo,
    descricao: [
      `Paciente: ${texto(pacienteNome) ?? consulta.titulo}`,
      texto(profissionalNome) ? `Profissional: ${profissionalNome}` : undefined,
      consulta.local ? `Local: ${consulta.local}` : undefined,
      normalizarModalidadeConsulta(consulta.modalidade) === 'online' && consulta.linkTeleconsulta ? `Sala online: ${consulta.linkTeleconsulta}` : undefined,
      consulta.observacoes ? `Observacoes: ${consulta.observacoes}` : undefined,
      '',
      'Evento criado automaticamente pelo OctaClin.'
    ].filter((parte) => parte !== undefined).join('\n'),
    inicioEm: consulta.inicioEm,
    fimEm: consulta.fimEm,
    timezone: consulta.timezone,
    local: consulta.local,
    emailConvidado: texto(emailContatoConfirmado ?? emailContato)
  };
}

/**
 * R4-798-26: identifica o conteúdo que o evento da consulta deve ter, para saber depois se ele mudou desde o que o Google confirmou. Leva a
 * consulta no hash: não serve para comparar uma com outra. Campo vazio e campo ausente são o mesmo conteúdo.
 */
export function marcaDoConteudoGoogle(consulta: AgendaConsultaOrm): string {
  const conteudo = JSON.stringify(conteudoEventoGoogle(consulta), (_campo, valor: unknown) => (valor === null || valor === '' ? undefined : valor));
  return createHash('sha256').update(`${consulta.id}:${conteudo}`).digest('hex');
}
