import type { EntityManager } from 'typeorm';
import { STATUS_CONSULTA_TERMINAIS } from '../dominio/aviso-consulta';
import type { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import type { NotificacoesConsultaAgenda, ResultadoNotificacaoAgenda } from './dtos';

/**
 * CV-04 fatia 4a (R4-788-16/17): situação dos avisos na hora em que a agenda responde. O resumo gravado na consulta só muda em
 * uma conferência; o worker envia, falha ou suprime depois. Aqui o canal que o resumo mostra em aberto acompanha a mensagem.
 * Só lê: a mensagem e a outbox não mudam, e o resumo gravado também não.
 */
const CANAIS = ['email', 'whatsapp', 'cancelamentoEmail', 'cancelamentoWhatsapp'] as const;
type Canal = (typeof CANAIS)[number];

interface SituacaoDaMensagem {
  id: string;
  status: string;
  erro: string | null;
  /** O provedor foi chamado, com ou sem resposta. */
  tentou: boolean;
  /** Na fila há mais de 10 minutos, sem entrega criada nem publicada nesse tempo. */
  parado: boolean;
  /** R4-788-19: em envio há mais de 10 minutos, sem resultado gravado. */
  semResultado: boolean;
}

const SQL_SITUACAO = `with recentes as (
    select payload->>'mensagemId' as mensagem from outbox_eventos
    where tenant_id = $1 and tipo = 'notificacao.enviar'
      and (processado_em > now() - interval '10 minutes'
        or status in ('pendente', 'processando') and criado_em > now() - interval '10 minutes'))
  select m.id, m.status, m.erro, m.tentativa_externa_em is not null as tentou,
    m.status = 'pendente' and m.criado_em < now() - interval '10 minutes'
      and m.id::text not in (select mensagem from recentes where mensagem is not null) as parado,
    m.status = 'processando' and m.tentativa_externa_em < now() - interval '10 minutes' as "semResultado"
  from mensagens_notificacao m where m.tenant_id = $1 and m.id = any($2::uuid[])`;

const NAO_CONFIRMADO = 'O envio não foi confirmado e pode ter chegado. Confirme com o paciente antes de tentar de novo.';

/** Só o canal em aberto acompanha a mensagem; enviado e ignorado são definitivos no resumo. */
const emAberto = (canal: ResultadoNotificacaoAgenda | undefined) =>
  (canal?.status === 'pendente' || canal?.status === 'falhou') && canal.mensagemId ? canal.mensagemId : undefined;

export async function comSituacaoDosAvisos(
  gerenciador: EntityManager,
  tenantId: string,
  consultas: AgendaConsultaOrm[],
  { mostrarParado = true } = {}
): Promise<AgendaConsultaOrm[]> {
  const resumoDe = (consulta: AgendaConsultaOrm) => (consulta.notificacoes ?? {}) as NotificacoesConsultaAgenda;
  const ids = consultas.flatMap((consulta) => CANAIS.map((canal) => emAberto(resumoDe(consulta)[canal]))).filter((id): id is string => Boolean(id));
  if (!ids.length) return consultas;
  const linhas = await gerenciador.query<SituacaoDaMensagem[]>(SQL_SITUACAO, [tenantId, ids]);
  const mensagens = new Map(linhas.map((linha) => [linha.id, linha]));
  return consultas.map((consulta) => {
    const resumo = { ...resumoDe(consulta) };
    for (const canal of CANAIS) {
      const mensagem = mensagens.get(emAberto(resumo[canal]) ?? '');
      if (mensagem) resumo[canal] = situacaoDoAviso(resumo[canal]!, mensagem, consulta, canal, mostrarParado);
    }
    return { ...consulta, notificacoes: resumo as AgendaConsultaOrm['notificacoes'] };
  });
}

function situacaoDoAviso(
  gravado: ResultadoNotificacaoAgenda,
  { id, status, erro, tentou, parado, semResultado }: SituacaoDaMensagem,
  consulta: AgendaConsultaOrm,
  canal: Canal,
  mostrarParado: boolean
): ResultadoNotificacaoAgenda {
  const falhou = (texto: string): ResultadoNotificacaoAgenda => ({ status: 'falhou', mensagemId: id, erro: texto });
  const agendamento = canal === 'email' || canal === 'whatsapp';
  if (status === 'enviado') return { status, mensagemId: id };
  if (status === 'cancelado' && erro === 'consulta_passada' && !tentou) return { status: 'ignorado', motivo: erro };
  // R4-788-20: a tentativa sem confirmação vale mais do que uma falha gravada antes dela, como a da fila.
  if (semResultado || (tentou && (status === 'falhou' || status === 'cancelado'))) return falhou(NAO_CONFIRMADO);
  if (status === 'processando') return { status: 'pendente', mensagemId: id };
  // Sem tentativa, a falha gravada ainda explica o que a clínica pediu; só o envio ou o fim do prazo a substituem.
  if (gravado.status === 'falhou') return gravado;
  if (status === 'falhou') return falhou('Envio anterior falhou; reprocesse para tentar de novo.');
  if (status === 'cancelado') {
    if (erro === 'aviso_ja_entregue') return falhou(NAO_CONFIRMADO);
    if (erro === 'aviso_explicito_pendente') return gravado;
    if (erro === 'ficha_indisponivel' || erro === 'preferencia_desativada') return { status: 'ignorado', motivo: erro };
    if (agendamento && STATUS_CONSULTA_TERMINAIS.includes(consulta.status as never)) return { status: 'ignorado', motivo: 'consulta_encerrada' };
    return falhou('Não enviado: a consulta, o contato ou o modelo mudou. Tente de novo para enviar o aviso atual.');
  }
  if (status !== 'pendente' || !parado) return gravado;
  if (agendamento && STATUS_CONSULTA_TERMINAIS.includes(consulta.status as never)) return { status: 'ignorado', motivo: 'consulta_encerrada' };
  if (agendamento && consulta.inicioEm <= new Date()) return { status: 'ignorado', motivo: 'consulta_passada' };
  return mostrarParado ? { status: 'pendente', mensagemId: id, motivo: 'envio_parado' } : gravado;
}
