import { createHash } from 'node:crypto';
import { NotFoundException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { normalizarModalidadeConsulta } from '../dominio/teleconsulta';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import type { ProfissionalGoogleConexaoOrm } from '../infraestrutura/profissional-google-conexao.orm';
import {
  alocarSeqEscritaGoogle, conteudoVigente, decidirEscritaGoogle, destinosGoogleConhecidos, envioGoogleIncerto, envioIncertoDesdeDaConsulta, EscritaGoogle,
  eventoGoogleExcluido, iniciarCancelamentoGoogle, iniciarEscritaGoogle, observarEventoDoResultado, registrarResultadoGoogle, resumoGoogleDaConsulta,
  SQL_SEM_EVENTO_NO_GOOGLE
} from './escrita-google';
import { lerEstadoFichaParaEfeitos, OpcoesTravarConsultaComFicha, travarConsultaComFicha } from './ficha-da-consulta';
import type { ServicoConexaoGoogleCalendar } from './servico-conexao-google-calendar';
import type { ResultadoGoogleCalendar, ServicoGoogleCalendar } from './servico-google-calendar';

/** Espera depois da 1ª, 2ª... falha. A falha seguinte à última bloqueia o pedido: cerca de um dia e meio (decisão 5). */
const ESPERAS_MINUTOS = [1, 5, 30, 120, 360, 1440];
/** Quem reservou e caiu devolve o pedido depois disto. Maior que a tentativa mais longa e que a janela de um POST sem resposta. */
const RESERVA_MINUTOS = 15;
/** A consulta pode mudar durante o envio: quem a enviou repete, no máximo estas vezes. O resto fica para a rotina. */
const REPETICOES_NA_HORA = 3;

/**
 * Um pedido por consulta. Renovar soma 1 ao `pedido` e recomeça as tentativas. A reserva em curso não é tomada: quem está enviando vê
 * o número novo ao terminar e devolve o pedido para outro envio. Assim, dois envios da mesma consulta nunca andam juntos.
 */
const RENOVAR = `pedido = e.pedido + 1, estado = 'pendente', tentativas = 0, ultimo_erro = null, atualizado_em = clock_timestamp(),
  proxima_tentativa_em = case when e.reserva is not null and e.proxima_tentativa_em > clock_timestamp() then e.proxima_tentativa_em else clock_timestamp() end`;
const SQL_PEDIR = `insert into agenda_envios_google as e (tenant_id, consulta_id, escrita_seq_vista)
    select tenant_id, id, google_escrita_seq from agenda_consultas where tenant_id = $1 and id = $2
  on conflict (tenant_id, consulta_id) do update set escrita_seq_vista = excluded.escrita_seq_vista, ${RENOVAR}`;
/** Sem conexão: nada entra na fila (decisão 4), mas o pedido que já estava nela passa a valer pelo estado novo. */
const SQL_RENOVAR_SEM_CONEXAO = `update agenda_envios_google e set pedido = e.pedido + 1, atualizado_em = clock_timestamp()
  where e.tenant_id = $1 and e.consulta_id = $2`;

/** Ficha em eliminação: criação e atualização esperam; cancelamento sai, e a consulta que já começou só precisa deixar a fila. */
const SQL_RESERVAR = `update agenda_envios_google set tentativas = tentativas + 1, reserva = gen_random_uuid(),
    proxima_tentativa_em = clock_timestamp() + ${RESERVA_MINUTOS} * interval '1 minute', atualizado_em = clock_timestamp()
  where id = (select e.id from agenda_envios_google e
      join agenda_consultas c on c.tenant_id = e.tenant_id and c.id = e.consulta_id
      join pacientes p on p.tenant_id = c.tenant_id and p.id = c.paciente_id
    where e.tenant_id = $1 and e.estado = 'pendente' and e.proxima_tentativa_em <= clock_timestamp() and ($2::uuid is null or e.consulta_id = $2)
      and (p.status_ciclo_vida <> 'DELETION_PENDING' or c.status = 'cancelada' or c.inicio_em <= clock_timestamp())
    order by e.proxima_tentativa_em, e.id limit 1 for update of e skip locked)
  returning id, consulta_id as "consultaId", reserva, tentativas`;

/**
 * Pedido bloqueado que volta à fila, do começo: há uma credencial ativa que não é a que a última tentativa leu, ou não há mais o que
 * enviar (a consulta já começou, ou foi cancelada sem nada no Google) e quem decide sob trava precisa tirá-lo.
 * `$2`: versão da agenda compartilhada, usada por quem não tem conexão própria ativa. `$3`: o servidor tem como usar a conexão própria.
 * `skip locked`: reabre vários de uma vez, e a eliminação da ficha também trava vários. Sem esperar, não há impasse; fica para a próxima.
 */
const SQL_REABRIR = `update agenda_envios_google set estado = 'pendente', tentativas = 0, proxima_tentativa_em = clock_timestamp(), atualizado_em = clock_timestamp()
  where id in (select e.id from agenda_envios_google e
      join agenda_consultas c on c.tenant_id = e.tenant_id and c.id = e.consulta_id
      left join profissionais_google_conexao x on x.tenant_id = c.tenant_id and x.profissional_id = c.profissional_id and x.desconectado_em is null
    where e.tenant_id = $1 and e.estado = 'bloqueado' and (coalesce(case when $3 then sha256(x.refresh_token_criptografado) end, $2::bytea) <> coalesce(e.conexao_vista, '')
      or (c.status <> 'cancelada' and c.inicio_em <= clock_timestamp()) or (c.status = 'cancelada' and ${SQL_SEM_EVENTO_NO_GOOGLE}))
    for update of e skip locked)`;

/** Apaga os pedidos da ficha eliminada: a fila de remoção assume. Roda na transação da eliminação, com as consultas travadas. */
export const SQL_APAGAR_ENVIOS_DA_FICHA = `delete from agenda_envios_google e using agenda_consultas c
  where e.tenant_id = $1 and c.tenant_id = e.tenant_id and c.id = e.consulta_id and c.paciente_id = $2`;

interface Reserva { id: string; consultaId: string; reserva: string; tentativas: number }
/** O que sair da decisão tomada sob trava, para usar fora dela. */
interface Envio { consulta: AgendaConsultaOrm; escrita: EscritaGoogle; pedido: string; conexao?: ProfissionalGoogleConexaoOrm; conexaoVista: Buffer }
/** `repetir`: a consulta mudou durante o envio (ou falta atualizar o evento achado), e o pedido continua na fila para já. */
export type SituacaoEnvio = 'enviado' | 'dispensado' | 'adiado' | 'bloqueado' | 'repetir' | 'sem_reserva';
type Bloqueio = 'google_desconectado' | 'google_revogado' | 'falha_google_calendar';

const vinculada = (consulta: AgendaConsultaOrm) => Boolean(consulta.googleCalendarId && consulta.googleEventId);
/** Consulta cancelada que nunca teve envio não chama o Google: quem diz é a lista de agendas, gravada antes de cada criação. */
const podeTerEvento = (consulta: AgendaConsultaOrm) =>
  vinculada(consulta) || envioGoogleIncerto(consulta) || destinosGoogleConhecidos(consulta)?.length !== 0;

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
 * CV-04 fatia 4b: dono único da criação, atualização e exclusão do evento de uma consulta de ficha que não foi eliminada.
 * O pedido é gravado na transação da consulta. O envio reserva o pedido, decide pelo estado atual sob as travas ficha → consulta →
 * pedido, chama o Google fora de transação e registra com a precedência de `escrita-google.ts`. A tentativa na hora e a rotina usam o
 * mesmo caminho. Ficha eliminada: o pedido sai na mesma transação e a fila de remoção (`ProcessadorRemocoesGoogle`) assume.
 */
export class EnviosGoogle {
  constructor(
    private readonly executorTenant: ExecutorTenant,
    private readonly google: ServicoGoogleCalendar,
    private readonly conexoes: ServicoConexaoGoogleCalendar
  ) {}

  /**
   * Grava o pedido na transação de quem mudou a consulta, que já a travou. Sem conexão com o Google não há pedido: fica o resumo de
   * sempre, com um número alocado e respondido aqui mesmo.
   */
  async pedir(g: EntityManager, tenantId: string, consulta: AgendaConsultaOrm): Promise<void> {
    if (await this.conexaoEmUso(g, tenantId, consulta.profissionalId)) {
      await g.query(SQL_PEDIR, [tenantId, consulta.id]);
      return;
    }
    const [, renovados] = await g.query<[unknown[], number]>(SQL_RENOVAR_SEM_CONEXAO, [tenantId, consulta.id]);
    const cancelada = consulta.status === 'cancelada';
    if (renovados || (!cancelada && eventoGoogleExcluido(consulta))) return;
    const nadaASair = cancelada && !vinculada(consulta) && !envioGoogleIncerto(consulta);
    await this.responderSemEnviar(g, tenantId, consulta, nadaASair ? 'evento_google_ausente' : 'configuracao_ausente');
  }

  /** Tentativa na hora, depois do commit. Nunca lança: o pedido está gravado, e a rotina retoma o que ficar. */
  async enviarAgora(tenantId: string, consultaId: string): Promise<void> {
    try {
      for (let i = 0; i < REPETICOES_NA_HORA && (await this.enviarUm(tenantId, consultaId)) === 'repetir'; i += 1);
    } catch {
      // Sem log: o erro do banco pode repetir valores da linha.
    }
  }

  async reabrirBloqueados(tenantId: string): Promise<void> {
    await this.executorTenant.executar(tenantId, (g) =>
      g.query(SQL_REABRIR, [tenantId, this.google.versaoDaAgendaCompartilhada() ?? null, this.conexoes.clienteConfigurado()]));
  }

  /** `undefined`: nada a enviar agora. Um por vez, para a reserva não vencer esperando os anteriores. */
  async enviarUm(tenantId: string, consultaId?: string): Promise<SituacaoEnvio | undefined> {
    const reserva = await this.executorTenant.executar(tenantId, async (g): Promise<Reserva | undefined> => {
      const [linhas] = await g.query<[Reserva[], number]>(SQL_RESERVAR, [tenantId, consultaId ?? null]);
      return linhas[0];
    });
    if (!reserva) return undefined;
    const envio = await this.executorTenant.executar(tenantId, (g) => this.decidir(g, tenantId, reserva));
    if (typeof envio === 'string') return envio;
    const resultado = await this.chamarGoogle(tenantId, envio);
    return this.executorTenant.executar(tenantId, (g) => this.registrar(g, tenantId, reserva, envio, resultado));
  }

  /** O que fazer sai do estado de agora, com ficha, consulta e pedido travados. O número da escrita só é alocado se ela vai sair. */
  private async decidir(g: EntityManager, tenantId: string, reserva: Reserva): Promise<Envio | SituacaoEnvio> {
    const consulta = await travar(g, tenantId, reserva.consultaId, 'cancelamento');
    const linha = await travarPedido(g, tenantId, reserva);
    if (!linha) return 'sem_reserva';
    if (!consulta) return this.retirar(g, tenantId, reserva, 'dispensado');
    const cancelada = consulta.status === 'cancelada';
    if (!cancelada) {
      // Decisão 2: depois do início, nem criação nem atualização. R4-709-33: o evento excluído no Google não é recriado.
      if (consulta.inicioEm <= new Date() || eventoGoogleExcluido(consulta)) return this.retirar(g, tenantId, reserva, 'dispensado');
      if ((await lerEstadoFichaParaEfeitos(g, tenantId, consulta.pacienteId)) !== 'aceita') return this.esperarFicha(g, tenantId, reserva);
    } else if (!podeTerEvento(consulta)) {
      await this.responderSemEnviar(g, tenantId, consulta, 'evento_google_ausente');
      return this.retirar(g, tenantId, reserva, 'dispensado');
    }
    if (sincronizadaDepoisDe(consulta, linha.vista)) return this.retirar(g, tenantId, reserva, 'dispensado');

    const conexao = await this.conexaoEmUso(g, tenantId, consulta.profissionalId);
    if (!conexao) {
      await this.responderSemEnviar(g, tenantId, consulta, 'configuracao_ausente');
      return this.bloquear(g, tenantId, reserva, 'google_desconectado', null);
    }
    const seq = await alocarSeqEscritaGoogle(g, tenantId, consulta.id);
    return { consulta, escrita: iniciarEscrita(consulta, seq), pedido: linha.pedido, conexao: conexao.propria, conexaoVista: conexao.versao };
  }

  private async chamarGoogle(tenantId: string, { consulta, escrita, conexao }: Envio): Promise<ResultadoGoogleCalendar> {
    const estadoFicha = () => this.executorTenant.executar(tenantId, (g) => lerEstadoFichaParaEfeitos(g, tenantId, consulta.pacienteId));
    try {
      const credenciais = conexao && this.conexoes.credenciaisDaConexao(conexao);
      if (conexao && !credenciais) return { sincronizado: false, motivo: 'configuracao_ausente' };
      const evento = consulta.googleCalendarId && consulta.googleEventId
        ? { calendarId: consulta.googleCalendarId, eventId: consulta.googleEventId } : undefined;
      if (escrita.tipo === 'cancelamento') {
        // R4-691-01/44: decidido logo antes do DELETE. Ficha em eliminação remove sem avisar os convidados; eliminada, não remove aqui.
        const decidirAvisoNoEnvio = async () => {
          const estado = await estadoFicha();
          return estado === 'indisponivel' ? 'abortar' as const : estado === 'aceita' ? 'notificar' as const : 'silencioso' as const;
        };
        return evento
          ? await this.google.cancelarEvento({ consultaId: consulta.id, ...evento, credenciais, decidirAvisoNoEnvio })
          // R4-709-49: a criação pode ter chegado ao Google. Sem o início do envio, a conferência cobre desde a criação da consulta.
          : await this.google.cancelarEventoDaConsultaSemVinculo({
              consultaId: consulta.id, envioIncertoDesde: envioIncertoDesdeDaConsulta(consulta) ?? consulta.criadoEm.toISOString(), credenciais, decidirAvisoNoEnvio
            });
      }
      const comum = {
        ...conteudoEventoGoogle(consulta),
        consultaId: consulta.id,
        credenciais,
        confirmarNoEnvio: async () => (await estadoFicha()) === 'aceita',
        confirmarVigencia: (destino?: string | null) =>
          this.executorTenant.executar(tenantId, (g) => decidirEscritaGoogle(g, tenantId, consulta.id, escrita, destino))
      };
      return evento ? await this.google.atualizarEvento({ ...comum, ...evento }) : await this.google.criarEvento(comum);
    } catch {
      return { sincronizado: false, motivo: 'falha_google_calendar', erro: 'Falha desconhecida ao sincronizar Google Calendar.' };
    }
  }

  /** O pedido só sai se a reserva e o número ainda são os lidos na decisão. */
  private async registrar(g: EntityManager, tenantId: string, reserva: Reserva, envio: Envio, resultado: ResultadoGoogleCalendar): Promise<SituacaoEnvio> {
    const { escrita } = envio;
    const consulta = await travar(g, tenantId, reserva.consultaId, escrita.tipo === 'evento' ? 'escrita' : 'cancelamento');
    if (consulta) await registrarResultadoGoogle(g, tenantId, consulta, resultado, escrita);
    else await observarEventoDoResultado(g, tenantId, reserva.consultaId, resultado);
    const linha = await travarPedido(g, tenantId, reserva);
    if (!linha) return 'sem_reserva';
    if (linha.pedido !== envio.pedido) return this.repetir(g, tenantId, reserva);
    if (!consulta || (!resultado.sincronizado && resultado.motivo === 'ficha_indisponivel')) return this.esperarFicha(g, tenantId, reserva);
    // A consulta mudou no meio sem um pedido novo (cancelada pelo próprio Google, contato trocado) ou outra escrita passou na frente.
    if (!conteudoVigente(consulta, escrita) || (!resultado.sincronizado && resultado.motivo === 'remarcacao_superada')) return this.repetir(g, tenantId, reserva);
    if (resultado.sincronizado) {
      // R4-709-15: o evento já existia com outro horário. Agora está vinculado, e a repetição o atualiza.
      return resultado.conteudoDivergente ? this.repetir(g, tenantId, reserva) : this.retirar(g, tenantId, reserva, 'enviado');
    }
    // R4-709-54: "não achei" logo depois de um envio sem resposta mantém a pendência, e o pedido fica com ela.
    if (escrita.tipo === 'cancelamento' ? resultado.conferidoNoGoogle && !envioGoogleIncerto(consulta) : eventoGoogleExcluido(consulta)) {
      return this.retirar(g, tenantId, reserva, 'enviado');
    }
    if (resultado.motivo === 'configuracao_ausente') return this.bloquear(g, tenantId, reserva, 'google_desconectado', envio.conexaoVista);
    if (resultado.conexaoRevogada) return this.bloquear(g, tenantId, reserva, 'google_revogado', envio.conexaoVista);
    const espera = ESPERAS_MINUTOS[reserva.tentativas - 1];
    if (!espera) return this.bloquear(g, tenantId, reserva, 'falha_google_calendar', envio.conexaoVista);
    await this.devolver(g, tenantId, reserva, { espera, erro: 'falha_google_calendar' });
    return 'adiado';
  }

  /** A própria do profissional ou, sem ela, a agenda compartilhada do servidor. `versao` muda a cada credencial nova. */
  private async conexaoEmUso(
    g: EntityManager, tenantId: string, profissionalId: string | undefined
  ): Promise<{ propria?: ProfissionalGoogleConexaoOrm; versao: Buffer } | undefined> {
    const propria = await this.conexoes.lerConexaoAtiva(g, tenantId, profissionalId);
    const versao = propria ? createHash('sha256').update(propria.refreshTokenCriptografado).digest() : this.google.versaoDaAgendaCompartilhada();
    return versao && { propria, versao };
  }

  /** Nada sai para o Google: o número é alocado e respondido na mesma transação, então não fica envio sem resposta. */
  private async responderSemEnviar(g: EntityManager, tenantId: string, consulta: AgendaConsultaOrm, motivo: string): Promise<void> {
    await registrarResultadoGoogle(g, tenantId, consulta, { sincronizado: false, motivo }, iniciarEscrita(consulta, await alocarSeqEscritaGoogle(g, tenantId, consulta.id)));
  }

  private async retirar(g: EntityManager, tenantId: string, { id }: Reserva, situacao: SituacaoEnvio): Promise<SituacaoEnvio> {
    await g.query('delete from agenda_envios_google where tenant_id = $1 and id = $2', [tenantId, id]);
    return situacao;
  }

  private async repetir(g: EntityManager, tenantId: string, reserva: Reserva): Promise<SituacaoEnvio> {
    await this.devolver(g, tenantId, reserva, {});
    return 'repetir';
  }

  /** A ficha deixou de aceitar escrita: a reserva seguinte só vem quando ela voltar. Não gasta tentativa. */
  private async esperarFicha(g: EntityManager, tenantId: string, reserva: Reserva): Promise<SituacaoEnvio> {
    await this.devolver(g, tenantId, reserva, { espera: 1, naoGastou: true });
    return 'adiado';
  }

  /** Sem gastar tentativa: reaberto, o pedido recomeça. */
  private async bloquear(g: EntityManager, tenantId: string, reserva: Reserva, erro: Bloqueio, conexaoVista: Buffer | null): Promise<SituacaoEnvio> {
    await this.devolver(g, tenantId, reserva, { erro, conexaoVista, estado: 'bloqueado' });
    return 'bloqueado';
  }

  private async devolver(
    g: EntityManager, tenantId: string, { id }: Reserva,
    { espera = 0, erro = null, estado = 'pendente', conexaoVista = null, naoGastou = false }:
      { espera?: number; erro?: Bloqueio | null; estado?: 'pendente' | 'bloqueado'; conexaoVista?: Buffer | null; naoGastou?: boolean }
  ): Promise<void> {
    await g.query(`update agenda_envios_google set reserva = null, estado = $3, ultimo_erro = $4, conexao_vista = $5,
        tentativas = greatest(tentativas - case when $6 then 1 else 0 end, 0),
        proxima_tentativa_em = clock_timestamp() + $7 * interval '1 minute', atualizado_em = clock_timestamp()
      where tenant_id = $1 and id = $2`, [tenantId, id, estado, erro, conexaoVista, naoGastou, espera]);
  }
}

/** Ficha eliminada, ficha que não aceita a finalidade ou consulta já apagada: `undefined`. */
async function travar(
  g: EntityManager, tenantId: string, consultaId: string, finalidade: OpcoesTravarConsultaComFicha['finalidade']
): Promise<AgendaConsultaOrm | undefined> {
  return travarConsultaComFicha(g, tenantId, consultaId, { finalidade, ignorarFichaBloqueada: true }).catch((erro: unknown) => {
    if (erro instanceof NotFoundException) return undefined;
    throw erro;
  });
}

async function travarPedido(g: EntityManager, tenantId: string, { id, reserva }: Reserva): Promise<{ pedido: string; vista: string } | undefined> {
  const [linha] = await g.query<Array<{ pedido: string; vista: string }>>(`select pedido::text, escrita_seq_vista::text as vista
    from agenda_envios_google where tenant_id = $1 and id = $2 and reserva = $3 for update`, [tenantId, id, reserva]);
  return linha;
}

function iniciarEscrita(consulta: AgendaConsultaOrm, seq: string): EscritaGoogle {
  return consulta.status === 'cancelada' ? iniciarCancelamentoGoogle(consulta, seq) : iniciarEscritaGoogle(consulta, conteudoEventoGoogle, seq);
}

/** Quem não usa a fila (a Central, ou uma versão anterior do código) já sincronizou depois do pedido: o convidado não recebe outro aviso. */
function sincronizadaDepoisDe(consulta: AgendaConsultaOrm, vista: string): boolean {
  const { googleEscritaSeq: escrita, googleResumoSeq: resumo } = consulta;
  return Boolean(resumoGoogleDaConsulta(consulta)?.sincronizado) && escrita === resumo && BigInt(escrita ?? '0') > BigInt(vista);
}
