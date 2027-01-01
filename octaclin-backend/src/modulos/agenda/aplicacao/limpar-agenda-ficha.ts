import { EntityManager, In, LessThanOrEqual } from 'typeorm';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import { PacoteSessaoOrm } from '../infraestrutura/pacote-sessao.orm';
import { RegistroFinanceiroOrm } from '../infraestrutura/registro-financeiro.orm';
import { SQL_APAGAR_ENVIOS_DA_FICHA } from './envios-google';
import { SQL_SEM_EVENTO_NO_GOOGLE } from './escrita-google';

/** Tabelas do prontuário que apontam a consulta: com uma linha delas, a consulta aconteceu. */
export const TABELAS_CLINICAS_DA_CONSULTA = [
  'avaliacoes_antropometricas',
  'coletas_exames_laboratoriais',
  'condutas_terapeuticas_versoes',
  'documentos_emitidos',
  'evolucoes_clinicas'
] as const;

/** Publicada ou descartada, a versão não é mais editada. */
const EDICAO_DA_VERSAO = ['v.criado_em', 'coalesce(v.publicada_em, v.descartada_em, v.atualizado_em)'] as const;

/**
 * Registro clínico que o profissional fez, sem precisar apontar a consulta (R4-756-03): origem e datas que contam.
 * Toda data ligada à ficha está aqui ou tem motivo declarado na suíte de integração (R4-756-04 e 05).
 * `timestamptz` vira o dia no fuso da consulta; a versão chega à ficha pelo registro que ela versiona.
 *
 * `periodos`: o banco guarda só a última edição, que cobre as anteriores. Qualquer dia entre a criação e ela pode ter
 * tido atendimento, então a consulta fica (R4-756-05).
 */
export const PROVAS_DO_DIA: ReadonlyArray<{
  origem: string; instantes?: readonly string[]; dias?: readonly string[]; periodos?: ReadonlyArray<readonly [string, string]>;
}> = [
  { origem: 'evolucoes_clinicas r', periodos: [['r.criado_em', 'r.atualizado_em']] },
  { origem: 'anotacoes_voz r', instantes: ['r.criado_em'] },
  { origem: 'documentos_emitidos r', instantes: ['r.emitido_em', 'r.enviado_em', 'r.cancelado_em'] },
  {
    origem: 'avaliacoes_antropometricas r',
    instantes: ['r.excluida_em'], dias: ['r.avaliada_em'], periodos: [['r.criado_em', 'r.atualizado_em']]
  },
  { origem: 'coletas_exames_laboratoriais r', instantes: ['r.criado_em', 'r.excluida_em'], dias: ['r.coletada_em', 'r.recebida_em'] },
  {
    origem: 'coletas_exames_laboratoriais r join marcadores_exames_laboratoriais m on m.tenant_id = r.tenant_id and m.coleta_id = r.id',
    instantes: ['m.criado_em', 'm.excluido_em']
  },
  { origem: 'evolucoes_fotograficas r', instantes: ['r.criado_em', 'r.excluida_em'], dias: ['r.capturada_em'] },
  { origem: 'condutas_terapeuticas r', instantes: ['r.arquivada_em'] },
  {
    origem: 'condutas_terapeuticas r join condutas_terapeuticas_versoes v on v.tenant_id = r.tenant_id and v.conduta_terapeutica_id = r.id',
    instantes: ['v.revisada_em', 'v.descartada_em'], periodos: [EDICAO_DA_VERSAO]
  },
  { origem: 'planos_alimentares r', instantes: ['r.arquivado_em'] },
  {
    origem: 'planos_alimentares r join plano_alimentar_versoes v on v.tenant_id = r.tenant_id and v.plano_id = r.id',
    instantes: ['v.revisada_em', 'v.descartada_em'], periodos: [EDICAO_DA_VERSAO]
  },
  {
    origem: 'planos_alimentares r join plano_alimentar_ativacao_eventos e on e.tenant_id = r.tenant_id and e.plano_id = r.id',
    instantes: ['e.criado_em']
  },
  // Escritos pelo paciente: conta a leitura do profissional, não o envio.
  { origem: 'logs_diario_rapido r', instantes: ['r.revisado_em'] },
  { origem: 'envios_questionario r', instantes: ['r.revisado_em'] },
  // O anexo não diz quem enviou; na dúvida, a consulta fica.
  { origem: "(select * from arquivos_midia where categoria in ('exame', 'documento')) r", instantes: ['r.confirmado_em'] },
  { origem: 'registros_analises_factuais r', instantes: ['r.criado_em'] },
  { origem: 'restricoes_pacientes_revisoes r', instantes: ['r.criado_em'] },
  { origem: 'avaliacoes_restricoes_revisoes r', instantes: ['r.criado_em'] },
  { origem: 'reconfirmacoes_restricoes r', instantes: ['r.atestado_em'] },
  // Decisão que mantém todos os itens não cria revisão da restrição (R4-756-04). O início da análise não tem data própria:
  // está entre o pedido e o último movimento. Pedido intocado, ou cancelado pelo paciente antes da análise (cada passo
  // soma uma revisão: cancelado na 2 não passou por ela), é só do paciente e não conta (R4-756-06).
  {
    origem: 'solicitacoes_restricoes_pacientes r', instantes: ['r.decidido_em'],
    periodos: [['r.criado_em', `case when r.revisao > case r.estado when 'cancelada_pelo_paciente' then 2 else 1 end
      then coalesce(r.decidido_em, r.atualizado_em) end`]]
  },
  { origem: 'gestacoes_pacientes r', instantes: ['r.compartilhada_em'], periodos: [['r.criado_em', 'r.atualizado_em']] },
  { origem: 'referencias_gestacao r', instantes: ['r.criado_em'] }
];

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

const SQL_APAGAR_SOLICITACOES_DA_FICHA = `delete from agenda_solicitacoes where tenant_id = $1 and (paciente_id = $2
  or consulta_id in (select id from agenda_consultas where tenant_id = $1 and paciente_id = $2))`;

/** Ficha eliminada com agenda ou pacote para sair: eliminada com a chave desligada, ou retida pelo evento no Google. */
export const SQL_FICHAS_ELIMINADAS_COM_AGENDA = `select p.id from pacientes p where p.tenant_id = $1 and p.status_ciclo_vida = 'DELETED' and (
    exists (select 1 from agenda_consultas c where c.tenant_id = $1 and c.paciente_id = p.id and c.status <> 'concluida')
    or exists (select 1 from pacotes_sessao s where s.tenant_id = $1 and s.paciente_id = p.id)
    or exists (select 1 from agenda_recorrencias r where r.tenant_id = $1 and r.paciente_id = p.id))
  order by p.id`;

/**
 * Decisão 10: apagar consulta ou pacote cria registro financeiro, e isso espera o aval do contador. A mesma chave vale para
 * a rotina diária e para a eliminação (R4-758-02).
 */
export const limpezaAgendaHabilitada = (): boolean => process.env.OCTACLIN_LIMPEZA_AGENDA_HABILITADA === 'true';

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

  const solicitacoesApagadas = await apagar(gerenciador, SQL_APAGAR_SOLICITACOES_DA_FICHA, [tenantId, pacienteId]);

  const consultas = await gerenciador.getRepository(AgendaConsultaOrm).find({
    where: { tenantId, pacienteId, status: In(APAGAVEIS), fimEm: LessThanOrEqual(agora) },
    order: { inicioEm: 'ASC' },
    lock: { mode: 'pessimistic_write' }
  });
  const presas = await consultasPresas(gerenciador, tenantId, pacienteId);
  const vencidas = consultas.filter((consulta) =>
    !presas.has(consulta.id)
    // Paga e sem desfecho: pode ter acontecido. Nada diz que "nunca aconteceu".
    && !(EM_ABERTO.includes(consulta.status) && consulta.statusPagamento === 'pago'));

  const registrosFinanceiros = await copiarEApagarConsultas(gerenciador, criptografia, tenantId, pacienteId, vencidas);

  // A concluída segue o prontuário; a série é só o agrupador da marcação.
  await gerenciador.query(`update agenda_consultas set recorrencia_id = null
    where tenant_id = $1 and paciente_id = $2 and status = 'concluida' and recorrencia_id is not null`, [tenantId, pacienteId]);
  const seriesApagadas = await apagar(gerenciador, `delete from agenda_recorrencias r where r.tenant_id = $1 and r.paciente_id = $2
    and not exists (select 1 from agenda_consultas c where c.tenant_id = $1 and c.recorrencia_id = r.id)`, [tenantId, pacienteId]);

  return {
    consultasApagadas: vencidas.length, consultasMantidas: consultas.length - vencidas.length, registrosFinanceiros,
    seriesApagadas, solicitacoesApagadas
  };
}

/**
 * Decisão 9: a ficha chegou a DELETED. Sai a agenda administrativa, inclusive a futura, e saem os pacotes; o dinheiro vai
 * antes para o registro financeiro. Só chamar na transação da eliminação, com a ficha travada. Ficam a concluída e a ligada
 * ao prontuário, que saem com ele, e a que ainda pode ter evento no Google (CV-04), todas sem pacote e sem série.
 * Com a chave desligada só saem os pedidos de horário, que não têm dinheiro: consultas, pacotes e séries ficam inteiros, e
 * `terminarAgendaEliminada` conclui depois. Os eventos do Google por apagar são registrados com a chave ligada ou não.
 */
export async function eliminarAgendaDaFicha(
  gerenciador: EntityManager,
  criptografia: CriptografiaDadosSensiveis,
  tenantId: string,
  pacienteId: string
): Promise<void> {
  const daFicha = [tenantId, pacienteId];
  await gerenciador.query(SQL_APAGAR_SOLICITACOES_DA_FICHA, daFicha);
  await registrarRemocoesGoogle(gerenciador, tenantId, pacienteId);
  if (!limpezaAgendaHabilitada()) return;

  const consultas = await gerenciador.getRepository(AgendaConsultaOrm).find({
    where: { tenantId, pacienteId, status: In(APAGAVEIS) }, order: { inicioEm: 'ASC' }, lock: { mode: 'pessimistic_write' }
  });
  // A falta de um pacote não prende: o pacote sai junto.
  const presas = await consultasPresas(gerenciador, tenantId, pacienteId, false);
  await copiarEApagarConsultas(gerenciador, criptografia, tenantId, pacienteId,
    consultas.filter((consulta) => !presas.has(consulta.id)));

  const pacotes = await gerenciador.getRepository(PacoteSessaoOrm).find({
    where: { tenantId, pacienteId }, order: { criadoEm: 'ASC' }, lock: { mode: 'pessimistic_write' }
  });
  await registrarPagamentos(gerenciador, criptografia, tenantId, pacienteId, pacotes.map((pacote) => ({
    origem: 'pacote', situacao: pacote.canceladoEm ? 'cancelado' : 'ativo', referenciaEm: pacote.criadoEm,
    profissionalId: pacote.profissionalId, valorCentavos: pacote.valorTotalCentavos,
    formaPagamento: pacote.formaPagamento, statusPagamento: pacote.statusPagamento, pagoEm: pacote.pagoEm
  })));
  await gerenciador.query(`update agenda_consultas set pacote_id = null
    where tenant_id = $1 and pacote_id in (select id from pacotes_sessao where tenant_id = $1 and paciente_id = $2)`, daFicha);
  await gerenciador.query('delete from pacotes_sessao where tenant_id = $1 and paciente_id = $2', daFicha);
  await gerenciador.query(`update agenda_consultas set recorrencia_id = null
    where tenant_id = $1 and recorrencia_id in (select id from agenda_recorrencias where tenant_id = $1 and paciente_id = $2)`, daFicha);
  await gerenciador.query('delete from agenda_recorrencias where tenant_id = $1 and paciente_id = $2', daFicha);
}

/**
 * CV-04 fatia 3a: uma tarefa por consulta que ainda pode ter evento no Google, de qualquer situação e data. Grava na
 * transação da eliminação: sem a tarefa, a ficha não é eliminada. Quem escreve o vínculo trava a ficha antes, então a
 * adoção em curso termina primeiro e a seguinte já encontra a ficha eliminada. Repetir não duplica. Devolve quantas gravou.
 */
async function registrarRemocoesGoogle(gerenciador: EntityManager, tenantId: string, pacienteId: string): Promise<number> {
  await gerenciador.query('select 1 from agenda_consultas where tenant_id = $1 and paciente_id = $2 order by inicio_em, id for no key update', [tenantId, pacienteId]);
  // CV-04 fatia 4b: o pedido de envio sai, e a remoção assume. Quem estava enviando não acha mais a ficha nem o pedido.
  await gerenciador.query(SQL_APAGAR_ENVIOS_DA_FICHA, [tenantId, pacienteId]);
  // R4-779-06: com a ficha travada nenhum envio novo começa. `now()` seria o início da transação, anterior à espera pela trava.
  const novas = await gerenciador.query<unknown[]>(`insert into agenda_remocoes_google (tenant_id, consulta_id, criado_em)
    select c.tenant_id, c.id, clock_timestamp() from agenda_consultas c where c.tenant_id = $1 and c.paciente_id = $2 and not ${SQL_SEM_EVENTO_NO_GOOGLE}
    on conflict (tenant_id, consulta_id) do nothing returning id`, [tenantId, pacienteId]);
  return novas.length;
}

/**
 * R4-779-07: fichas eliminadas com consulta que ainda pode ter evento e não está na fila, de qualquer situação. Eliminadas por uma
 * versão que não grava a tarefa, ou antes da 1097. `$2`: a última ficha do lote anterior, tenha ela dado certo ou não.
 */
export const FICHAS_FORA_DA_FILA_POR_LOTE = 200;
export const SQL_FICHAS_ELIMINADAS_FORA_DA_FILA = `select distinct c.paciente_id as id from agenda_consultas c
  join pacientes p on p.tenant_id = c.tenant_id and p.id = c.paciente_id and p.status_ciclo_vida = 'DELETED'
  where c.tenant_id = $1 and ($2::uuid is null or c.paciente_id > $2) and not ${SQL_SEM_EVENTO_NO_GOOGLE}
    and not exists (select 1 from agenda_remocoes_google t where t.tenant_id = c.tenant_id and t.consulta_id = c.id)
  order by 1 limit ${FICHAS_FORA_DA_FILA_POR_LOTE}`;

/** Põe na fila os eventos de uma ficha já eliminada, numa transação só dela. */
export async function recomporRemocoesGoogle(gerenciador: EntityManager, tenantId: string, pacienteId: string): Promise<number> {
  return (await travarEliminada(gerenciador, tenantId, pacienteId)) ? registrarRemocoesGoogle(gerenciador, tenantId, pacienteId) : 0;
}

async function travarEliminada(gerenciador: EntityManager, tenantId: string, pacienteId: string): Promise<boolean> {
  const ficha = await gerenciador.query<unknown[]>(
    `select id from pacientes where tenant_id = $1 and id = $2 and status_ciclo_vida = 'DELETED' for no key update`, [tenantId, pacienteId]
  );
  return ficha.length > 0;
}

/** Conclui, numa transação só dela, a agenda de uma ficha já DELETED. Falso: a ficha não está eliminada. */
export async function terminarAgendaEliminada(
  gerenciador: EntityManager, criptografia: CriptografiaDadosSensiveis, tenantId: string, pacienteId: string
): Promise<boolean> {
  if (!(await travarEliminada(gerenciador, tenantId, pacienteId))) return false;
  await eliminarAgendaDaFicha(gerenciador, criptografia, tenantId, pacienteId);
  return true;
}

type Pagamento = Omit<RegistroFinanceiroOrm, 'id' | 'tenantId' | 'codigoPagador' | 'criadoEm'>;

/** Só vira registro o que tem dinheiro: valor, ou situação diferente de pendente. Devolve quantos gravou. */
async function registrarPagamentos(
  gerenciador: EntityManager, criptografia: CriptografiaDadosSensiveis, tenantId: string, pacienteId: string, pagamentos: Pagamento[]
): Promise<number> {
  const comDinheiro = pagamentos.filter(({ valorCentavos, statusPagamento }) => valorCentavos > 0 || statusPagamento !== 'pendente');
  if (!comDinheiro.length) return 0;
  const codigoPagador = criptografia.gerarCodigoPagador(tenantId, pacienteId);
  await gerenciador.getRepository(RegistroFinanceiroOrm).insert(comDinheiro.map((pagamento) => ({ tenantId, codigoPagador, ...pagamento })));
  return comDinheiro.length;
}

/** As consultas precisam estar travadas. Diferença no total apagado significa cópia sem exclusão, e desfaz tudo. */
async function copiarEApagarConsultas(
  gerenciador: EntityManager, criptografia: CriptografiaDadosSensiveis, tenantId: string, pacienteId: string, consultas: AgendaConsultaOrm[]
): Promise<number> {
  if (!consultas.length) return 0;
  const registros = await registrarPagamentos(gerenciador, criptografia, tenantId, pacienteId, consultas.map((consulta) => ({
    origem: 'consulta', situacao: consulta.status, referenciaEm: consulta.inicioEm, profissionalId: consulta.profissionalId,
    valorCentavos: consulta.valorCentavos, formaPagamento: consulta.formaPagamento, statusPagamento: consulta.statusPagamento, pagoEm: consulta.pagoEm
  })));
  const apagadas = await apagar(gerenciador, 'delete from agenda_consultas where tenant_id = $1 and id = any($2::uuid[])',
    [tenantId, consultas.map(({ id }) => id)]);
  if (apagadas !== consultas.length) throw new Error('Limpeza da agenda inconsistente.');
  return registros;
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
 * - com envio ao Google na fila (CV-04 fatia 4b), ou com evento possível lá: sem a linha da consulta ninguém mais o acharia. Espera a remoção dos eventos (CV-04);
 * - ligadas a um registro do prontuário;
 * - em aberto, com registro clínico do paciente no mesmo dia, ou que podia estar sendo editado nele (a clínica atendeu e
 *   não marcou como concluída);
 * - falta em pacote não cancelado: ela é a prova da sessão consumida.
 */
async function consultasPresas(
  gerenciador: EntityManager, tenantId: string, pacienteId: string, faltaDePacotePrende = true
): Promise<Set<string>> {
  const ligadas = TABELAS_CLINICAS_DA_CONSULTA
    .map((tabela) => `exists (select 1 from ${tabela} x where x.tenant_id = $1 and x.consulta_id = c.id)`).join(' or ');
  const diaDaConsulta = '(c.inicio_em at time zone c.timezone)::date';
  const dia = (instante: string) => `(${instante} at time zone c.timezone)::date`;
  const noMesmoDia = PROVAS_DO_DIA.map(({ origem, instantes = [], dias = [], periodos = [] }) => {
    const datas = [...instantes.map(dia), ...dias].map((data) => `${diaDaConsulta} = ${data}`);
    const intervalos = periodos.map(([inicio, fim]) => `${diaDaConsulta} between ${dia(inicio)} and ${dia(fim)}`);
    return `exists (select 1 from ${origem} where r.tenant_id = $1 and r.paciente_id = $2
        and (${[...datas, ...intervalos].join(' or ')}))`;
  }).join(' or ');
  const linhas = await gerenciador.query<Array<{ id: string }>>(`
    select c.id from agenda_consultas c
    where c.tenant_id = $1 and c.paciente_id = $2 and c.status <> 'concluida' and (
      not ${SQL_SEM_EVENTO_NO_GOOGLE}
      or exists (select 1 from agenda_envios_google e where e.tenant_id = $1 and e.consulta_id = c.id)
      or ${ligadas}
      or (c.status in ('agendada', 'reagendada') and (${noMesmoDia}))
      or ($3 and c.status = 'falta' and exists (
        select 1 from pacotes_sessao p where p.tenant_id = $1 and p.id = c.pacote_id and p.cancelado_em is null)))`,
  [tenantId, pacienteId, faltaDePacotePrende]);
  return new Set(linhas.map(({ id }) => id));
}
