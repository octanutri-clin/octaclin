import { EntityManager, In, LessThanOrEqual } from 'typeorm';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import { RegistroFinanceiroOrm } from '../infraestrutura/registro-financeiro.orm';
import { envioGoogleIncerto, resumoGoogleDaConsulta } from './escrita-google';

/** Tabelas do prontuário que apontam a consulta: com uma linha delas, a consulta aconteceu. */
export const TABELAS_CLINICAS_DA_CONSULTA = [
  'avaliacoes_antropometricas',
  'coletas_exames_laboratoriais',
  'condutas_terapeuticas_versoes',
  'documentos_emitidos',
  'evolucoes_clinicas'
] as const;

const EM_ABERTO = ['agendada', 'reagendada'];
const APAGAVEIS = ['cancelada', 'falta', ...EM_ABERTO];

/**
 * Decisões 7 e 8 (2026-12-24): o relacionamento acaba quando a ficha é arquivada, e restaurar zera a contagem. A ficha em
 * eliminação ou eliminada tem fluxo próprio. `$1` clínica, `$2` agora.
 */
const FICHA_VENCIDA = `p.tenant_id = $1 and p.status_ciclo_vida not in ('DELETION_PENDING', 'DELETED')
  and p.arquivado_em <= ($2::timestamptz at time zone 'UTC' - interval '12 months') at time zone 'UTC'`;

export const SQL_FICHAS_COM_AGENDA_VENCIDA = `select p.id from pacientes p where ${FICHA_VENCIDA} and (
    exists (select 1 from agenda_consultas c where c.tenant_id = $1 and c.paciente_id = p.id and c.status <> 'concluida' and c.fim_em <= $2)
    or exists (select 1 from agenda_solicitacoes s where s.tenant_id = $1 and s.paciente_id = p.id)
    or exists (select 1 from agenda_recorrencias r where r.tenant_id = $1 and r.paciente_id = p.id))
  order by p.id`;

export interface ResultadoLimpezaFicha {
  consultasApagadas: number;
  consultasMantidas: number;
  registrosFinanceiros: number;
  seriesApagadas: number;
  solicitacoesApagadas: number;
}

/**
 * Apaga a agenda administrativa de uma ficha arquivada há 12 meses. Deve rodar numa transação só dela: a cópia
 * financeira e a exclusão valem juntas ou não valem. Trava a ficha antes da consulta, como os escritores da agenda, e
 * confere de novo o prazo sob o lock. `undefined`: a ficha deixou de se enquadrar.
 */
export async function limparAgendaDaFicha(
  gerenciador: EntityManager,
  criptografia: CriptografiaDadosSensiveis,
  tenantId: string,
  pacienteId: string,
  agora: Date
): Promise<ResultadoLimpezaFicha | undefined> {
  const ficha = await gerenciador.query<unknown[]>(
    `select p.id from pacientes p where ${FICHA_VENCIDA} and p.id = $3 for no key update`, [tenantId, agora, pacienteId]
  );
  if (!ficha.length) return undefined;

  const solicitacoesApagadas = await apagar(gerenciador, `delete from agenda_solicitacoes where tenant_id = $1 and (paciente_id = $2
    or consulta_id in (select id from agenda_consultas where tenant_id = $1 and paciente_id = $2))`, [tenantId, pacienteId]);

  const consultas = await gerenciador.getRepository(AgendaConsultaOrm).find({
    where: { tenantId, pacienteId, status: In(APAGAVEIS), fimEm: LessThanOrEqual(agora) },
    order: { inicioEm: 'ASC' },
    lock: { mode: 'pessimistic_write' }
  });
  const presas = await consultasPresas(gerenciador, tenantId, pacienteId);
  const vencidas = consultas.filter((consulta) =>
    !presas.has(consulta.id)
    // Paga e sem desfecho: pode ter acontecido. Nada diz que "nunca aconteceu".
    && !(EM_ABERTO.includes(consulta.status) && consulta.statusPagamento === 'pago')
    && semEventoNoGoogle(consulta));

  const comDinheiro = vencidas.filter((consulta) => consulta.valorCentavos > 0 || consulta.statusPagamento !== 'pendente');
  if (comDinheiro.length) {
    const codigoPagador = criptografia.gerarCodigoPagador(tenantId, pacienteId);
    await gerenciador.getRepository(RegistroFinanceiroOrm).insert(comDinheiro.map((consulta) => ({
      tenantId, origem: 'consulta' as const, situacao: consulta.status, referenciaEm: consulta.inicioEm,
      profissionalId: consulta.profissionalId ?? null, codigoPagador, valorCentavos: consulta.valorCentavos,
      formaPagamento: consulta.formaPagamento ?? null, statusPagamento: consulta.statusPagamento, pagoEm: consulta.pagoEm ?? null
    })));
  }
  const consultasApagadas = vencidas.length ? await apagar(
    gerenciador, 'delete from agenda_consultas where tenant_id = $1 and id = any($2::uuid[])', [tenantId, vencidas.map(({ id }) => id)]
  ) : 0;
  // As linhas estão travadas: diferença aqui significa cópia sem exclusão. Desfaz tudo.
  if (consultasApagadas !== vencidas.length) throw new Error('Limpeza da agenda inconsistente.');

  // A concluída segue o prontuário; a série é só o agrupador da marcação.
  await gerenciador.query(`update agenda_consultas set recorrencia_id = null
    where tenant_id = $1 and paciente_id = $2 and status = 'concluida' and recorrencia_id is not null`, [tenantId, pacienteId]);
  const seriesApagadas = await apagar(gerenciador, `delete from agenda_recorrencias r where r.tenant_id = $1 and r.paciente_id = $2
    and not exists (select 1 from agenda_consultas c where c.tenant_id = $1 and c.recorrencia_id = r.id)`, [tenantId, pacienteId]);

  return {
    consultasApagadas, consultasMantidas: consultas.length - vencidas.length, registrosFinanceiros: comDinheiro.length,
    seriesApagadas, solicitacoesApagadas
  };
}

/** Pedido público de quem não virou paciente: sai 12 meses depois de decidido ou vencido. */
export function apagarSolicitacoesSemFicha(gerenciador: EntityManager, tenantId: string, agora: Date): Promise<number> {
  return apagar(gerenciador, `delete from agenda_solicitacoes where tenant_id = $1 and paciente_id is null and consulta_id is null
    and greatest(expira_em, coalesce(decidida_em, expira_em)) <= ($2::timestamptz at time zone 'UTC' - interval '12 months') at time zone 'UTC'`,
  [tenantId, agora]);
}

async function apagar(gerenciador: EntityManager, sql: string, parametros: unknown[]): Promise<number> {
  const [, total] = await gerenciador.query<[unknown[], number]>(sql, parametros);
  return total;
}

/**
 * Consultas que não podem sair:
 * - ligadas a um registro do prontuário;
 * - em aberto, com registro clínico do paciente no mesmo dia (a clínica atendeu e não marcou como concluída);
 * - falta em pacote não cancelado: ela é a prova da sessão consumida.
 */
async function consultasPresas(gerenciador: EntityManager, tenantId: string, pacienteId: string): Promise<Set<string>> {
  const ligadas = TABELAS_CLINICAS_DA_CONSULTA
    .map((tabela) => `exists (select 1 from ${tabela} x where x.tenant_id = $1 and x.consulta_id = c.id)`).join(' or ');
  const linhas = await gerenciador.query<Array<{ id: string }>>(`
    select c.id from agenda_consultas c
    where c.tenant_id = $1 and c.paciente_id = $2 and c.status <> 'concluida' and (
      ${ligadas}
      or (c.status in ('agendada', 'reagendada') and (c.inicio_em at time zone c.timezone)::date in (
        select (criado_em at time zone c.timezone)::date from evolucoes_clinicas where tenant_id = $1 and paciente_id = $2
        union all select (emitido_em at time zone c.timezone)::date from documentos_emitidos where tenant_id = $1 and paciente_id = $2
        union all select avaliada_em from avaliacoes_antropometricas where tenant_id = $1 and paciente_id = $2
        union all select coletada_em from coletas_exames_laboratoriais where tenant_id = $1 and paciente_id = $2))
      or (c.status = 'falta' and exists (
        select 1 from pacotes_sessao p where p.tenant_id = $1 and p.id = c.pacote_id and p.cancelado_em is null)))`,
  [tenantId, pacienteId]);
  return new Set(linhas.map(({ id }) => id));
}

/**
 * Sem a linha da consulta ninguém mais acharia o evento no Google. Só passa quando nada pode estar lá: última escrita
 * respondida e, com vínculo, cancelamento confirmado. O resto espera a remoção dos eventos (CV-04).
 */
function semEventoNoGoogle(consulta: AgendaConsultaOrm): boolean {
  if ((consulta.googleEscritaSeq ?? '0') !== (consulta.googleResumoSeq ?? '0')) return false;
  const resumo = resumoGoogleDaConsulta(consulta);
  if (consulta.googleEventId) {
    return consulta.status === 'cancelada' && consulta.googleResumoSeq !== '0' && resumo?.sincronizado === true;
  }
  if (envioGoogleIncerto(consulta)) return false;
  // Falha anterior à numeração das escritas: não dá para saber se o evento chegou a ser criado.
  return !(consulta.googleResumoSeq === '0' && resumo && !resumo.sincronizado && resumo.motivo === 'falha_google_calendar');
}
