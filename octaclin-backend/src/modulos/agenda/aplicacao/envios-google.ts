import { createHash } from 'node:crypto';
import { NotFoundException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import type { ProfissionalGoogleConexaoOrm } from '../infraestrutura/profissional-google-conexao.orm';
import { conteudoEventoGoogle, marcaDoConteudoGoogle } from './conteudo-evento-google';
import {
  alocarSeqEscritaGoogle, conteudoVigente, decidirEscritaGoogle, DESTINO_GOOGLE_DESCONHECIDO, destinosGoogleConhecidos, envioGoogleIncerto,
  envioIncertoDesdeDaConsulta, eventoGoogleExcluido, guardarConteudoConfirmado, iniciarCancelamentoGoogle, iniciarEscritaGoogle, observarEventoDoResultado,
  observarEventoGoogle, registrarEnvioDispensado, registrarResultadoGoogle, responderEscritaAbandonada, resumoGoogleDaConsulta,
  tirarDestinoGoogle, trocarResumoDaEscrita,
  type DecisaoEscritaGoogle, type EscritaGoogle
} from './escrita-google';
import { lerEstadoFichaParaEfeitos, OpcoesTravarConsultaComFicha, travarConsultaComFicha } from './ficha-da-consulta';
import type { ServicoConexaoGoogleCalendar } from './servico-conexao-google-calendar';
import { ERRO_OUTRA_CONTA_GOOGLE, type ResultadoGoogleCalendar, type ServicoGoogleCalendar } from './servico-google-calendar';

/** Espera depois da 1ª, 2ª... falha. A falha seguinte à última bloqueia o pedido: cerca de um dia e meio (decisão 5). */
const ESPERAS_MINUTOS = [1, 5, 30, 120, 360, 1440];
/**
 * Quem reservou e caiu devolve o pedido depois disto. Conta de novo na última conferência antes de cada escrita: a chamada que sai
 * desiste em 15 segundos, então outro envio só começa com ela terminada e passada a janela de um POST sem resposta (R4-798-03).
 */
const RESERVA_MINUTOS = 15;
/** A consulta pode mudar durante o envio: quem a enviou repete, no máximo estas vezes. O resto fica para a rotina. */
const REPETICOES_NA_HORA = 3;

/**
 * Um pedido por consulta. Renovar soma 1 ao `pedido` e recomeça as tentativas. A reserva em curso não é tomada: quem está enviando vê
 * o número novo ao terminar e devolve o pedido para outro envio. Assim, dois envios da mesma consulta nunca andam juntos.
 */
const RENOVAR = `pedido = e.pedido + 1, resumo_visto = coalesce(excluded.resumo_visto, e.resumo_visto), estado = 'pendente', tentativas = 0, ultimo_erro = null, atualizado_em = clock_timestamp(),
  proxima_tentativa_em = case when e.reserva is not null and e.proxima_tentativa_em > clock_timestamp() then e.proxima_tentativa_em else clock_timestamp() end`;
/** R4-798-22: preenchido só por um pedido feito antes do início. Depois dele nada mais é enviado, e um pedido novo não muda isso. */
const RESUMO_VISTO = `(select c.google_resumo_seq from agenda_consultas c where c.tenant_id = $1 and c.id = $2 and c.inicio_em > clock_timestamp())`;
const SQL_PEDIR = `insert into agenda_envios_google as e (tenant_id, consulta_id, resumo_visto) values ($1, $2, ${RESUMO_VISTO})
  on conflict (tenant_id, consulta_id) do update set ${RENOVAR}`;
/** Sem conexão: nada entra na fila (decisão 4), mas o pedido que já estava nela passa a valer pelo estado novo. */
const SQL_RENOVAR_SEM_CONEXAO = `update agenda_envios_google e set pedido = e.pedido + 1, resumo_visto = coalesce(${RESUMO_VISTO}, e.resumo_visto), atualizado_em = clock_timestamp()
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
 * enviar e quem decide sob trava precisa tirá-lo: a consulta já começou, ou foi cancelada e cada agenda que podia ter o evento já tem prova
 * (R4-798-24), porque saiu da lista, por exemplo na sincronização, ou porque o próprio pedido a conferiu.
 * `$2`: versão da agenda compartilhada, usada por quem não tem conexão própria ativa. `$3`: o servidor tem como usar a conexão própria.
 * `skip locked`: reabre vários de uma vez, e a eliminação da ficha também trava vários. Sem esperar, não há impasse; fica para a próxima.
 */
const SQL_REABRIR = `update agenda_envios_google set estado = 'pendente', tentativas = 0, proxima_tentativa_em = clock_timestamp(), atualizado_em = clock_timestamp()
  where id in (select e.id from agenda_envios_google e
      join agenda_consultas c on c.tenant_id = e.tenant_id and c.id = e.consulta_id
      left join profissionais_google_conexao x on x.tenant_id = c.tenant_id and x.profissional_id = c.profissional_id and x.desconectado_em is null
    where e.tenant_id = $1 and e.estado = 'bloqueado' and (coalesce(case when $3 then sha256(x.refresh_token_criptografado) end, $2::bytea) <> coalesce(e.conexao_vista, '')
      or (c.status <> 'cancelada' and c.inicio_em <= clock_timestamp()) or (c.status = 'cancelada' and c.google_destinos_seq = c.google_escrita_seq and (c.google_event_id is null or c.google_vinculo_registrado)
        and c.google_destinos <@ case when e.sem_evento_visto = coalesce(c.google_visto_ativo, 0) then e.sem_evento_em else '{}' end))
    for update of e skip locked)`;

/** Apaga os pedidos da ficha eliminada: a fila de remoção assume. Roda na transação da eliminação, com as consultas travadas. */
export const SQL_APAGAR_ENVIOS_DA_FICHA = `delete from agenda_envios_google e using agenda_consultas c
  where e.tenant_id = $1 and c.tenant_id = e.tenant_id and c.id = e.consulta_id and c.paciente_id = $2`;

const SQL_RENOVAR_RESERVA = `update agenda_envios_google set proxima_tentativa_em = clock_timestamp() + ${RESERVA_MINUTOS} * interval '1 minute'
  where tenant_id = $1 and id = $2 and reserva = $3`;

interface Reserva { id: string; consultaId: string; reserva: string; tentativas: number }
interface Pedido { pedido: string; semEventoEm: string[]; semEventoVisto: string; resumoVisto: string | null }
/**
 * O que sair da decisão tomada sob trava, para usar fora dela. `escrita.seq` fica vazio até a última conferência antes da chamada: o
 * número só existe se algo pode ter saído (R4-798-04). `agendas`: em que o evento pode estar; num cancelamento, só as que ainda faltam.
 */
interface Envio { consulta: AgendaConsultaOrm; agendas?: string[]; escrita: EscritaGoogle; pedido: string; conexao?: ProfissionalGoogleConexaoOrm; conexaoVista: Buffer }
/** `repetir`: a consulta mudou durante o envio (ou falta atualizar o evento achado), e o pedido continua na fila para já. */
export type SituacaoEnvio = 'enviado' | 'dispensado' | 'adiado' | 'bloqueado' | 'repetir' | 'sem_reserva';
type Bloqueio = 'google_desconectado' | 'google_revogado' | 'falha_google_calendar' | 'conexao_trocada' | 'conta_desconhecida';

const vinculada = (consulta: AgendaConsultaOrm) => Boolean(consulta.googleCalendarId && consulta.googleEventId);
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
   * sempre, com um número alocado e respondido aqui mesmo. `conteudoAntes`: a marca do conteúdo antes desta mudança (ausente: nada mudou).
   */
  async pedir(g: EntityManager, tenantId: string, consulta: AgendaConsultaOrm, conteudoAntes = marcaDoConteudoGoogle(consulta)): Promise<void> {
    await guardarConteudoConfirmado(g, tenantId, consulta, conteudoAntes);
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
    const resultado = await this.chamarGoogle(tenantId, reserva, envio);
    return this.executorTenant.executar(tenantId, (g) => this.registrar(g, tenantId, reserva, envio, resultado));
  }

  /** O que fazer sai do estado de agora, com ficha, consulta e pedido travados. */
  private async decidir(g: EntityManager, tenantId: string, reserva: Reserva): Promise<Envio | SituacaoEnvio> {
    const consulta = await travar(g, tenantId, reserva.consultaId, 'cancelamento');
    const linha = await travarPedido(g, tenantId, reserva);
    if (!linha) return 'sem_reserva';
    if (!consulta) return this.retirar(g, tenantId, reserva, 'dispensado');
    const cancelada = consulta.status === 'cancelada';
    const conhecidas = destinosGoogleConhecidos(consulta);
    const ausentes = ausenciasValidas(linha, consulta);
    const faltam = cancelada ? conhecidas?.filter((agenda) => !ausentes.includes(agenda)) : conhecidas;
    if (!cancelada) {
      // Decisão 2: depois do início, nem criação nem atualização. R4-709-33: o evento excluído no Google não é recriado.
      const comecou = consulta.inicioEm <= new Date();
      if (comecou || eventoGoogleExcluido(consulta)) {
        if (comecou) await registrarEnvioDispensado(g, tenantId, consulta, linha.resumoVisto !== null);
        return this.retirar(g, tenantId, reserva, 'dispensado');
      }
      if ((await lerEstadoFichaParaEfeitos(g, tenantId, consulta.pacienteId)) !== 'aceita') return this.esperarFicha(g, tenantId, reserva);
    } else if (faltam?.length === 0) {
      // R4-798-07/24: só dispensa a chamada com prova da ação de agora: cancelada, e nenhuma agenda ainda pode ter o evento. Sem nada a conferir,
      // a conta conectada não importa, e perguntar a ela seria olhar uma agenda fora da lista. Lista desconhecida (`undefined`) não é vazia.
      // Criação e atualização leem o evento, e `atualizarEvento` não escreve, nem avisa de novo, o que já está igual.
      await this.concluirSemConferir(g, tenantId, consulta, !conhecidas?.length);
      return this.retirar(g, tenantId, reserva, 'dispensado');
    }

    const conexao = await this.conexaoEmUso(g, tenantId, consulta.profissionalId);
    if (!conexao) {
      await this.responderSemEnviar(g, tenantId, consulta, 'configuracao_ausente');
      return this.bloquear(g, tenantId, reserva, 'google_desconectado', null);
    }
    return {
      consulta, agendas: faltam, escrita: iniciarEscrita(consulta, ''), pedido: linha.pedido,
      conexao: conexao.propria, conexaoVista: conexao.versao
    };
  }

  /**
   * Última conferência antes de cada chamada que muda o Google, com ficha, consulta e pedido travados: a escrita ainda vale, a consulta
   * ainda não começou (decisão 2, R4-798-02) e a reserva ainda é desta execução (R4-798-03). A reserva recomeça e o número é alocado aqui.
   * R4-798-09: o horário é conferido depois da última espera por trava e, outra vez, depois do commit. Dali até a chamada não há espera.
   * R4-798-12/17: criar e atualizar só saem pela conta em uso agora, mesmo que a anterior ainda funcione no Google. Apagar sai: só remove.
   */
  private async confirmarEnvio(
    tenantId: string, reserva: Reserva, envio: Envio,
    { destino, aoConferir }: { destino?: string | null; aoConferir?: (g: EntityManager) => Promise<void> } = {}
  ): Promise<DecisaoEscritaGoogle> {
    const { consulta: { id, inicioEm }, escrita } = envio;
    let seq = escrita.seq;
    let agendaNova = false;
    // O horário faz parte do conteúdo: na escrita vigente, é o mesmo da consulta de agora.
    const comecou = () => escrita.tipo === 'evento' && inicioEm <= new Date();
    const decisao = await this.executorTenant.executar(tenantId, (g) => decidirEscritaGoogle(g, tenantId, id, escrita, destino, async (consulta) => {
      const [, minha] = await g.query<[unknown[], number]>(SQL_RENOVAR_RESERVA, [tenantId, reserva.id, reserva.reserva]);
      if (!minha || (escrita.tipo === 'evento' && !(await this.mesmaConexao(g, tenantId, consulta, envio))) || comecou()) return false;
      await aoConferir?.(g);
      agendaNova = destino !== undefined && destinosGoogleConhecidos(consulta)?.includes(destino ?? DESTINO_GOOGLE_DESCONHECIDO) === false;
      seq ||= await alocarSeqEscritaGoogle(g, tenantId, id);
      return true;
    }));
    // Só depois do commit: numa transação desfeita o número não existe.
    escrita.seq = seq;
    if (decisao !== 'vigente' || !comecou()) return decisao;
    // R4-798-14: nada saiu. A agenda preparada só por esta tentativa deixa a lista, se ninguém mais a preparou nem viu o evento nela.
    if (agendaNova) await this.executorTenant.executar(tenantId, (g) => tirarDestinoGoogle(g, tenantId, id, destino ?? DESTINO_GOOGLE_DESCONHECIDO, escrita.vistoAtivo));
    return 'superada';
  }

  private async chamarGoogle(tenantId: string, reserva: Reserva, envio: Envio): Promise<ResultadoGoogleCalendar> {
    const { consulta, escrita, conexao, agendas } = envio;
    const estadoFicha = (g: EntityManager) => lerEstadoFichaParaEfeitos(g, tenantId, consulta.pacienteId);
    try {
      const credenciais = conexao && this.conexoes.credenciaisDaConexao(conexao);
      if (conexao && !credenciais) return { sincronizado: false, motivo: 'configuracao_ausente' };
      const evento = consulta.googleCalendarId && consulta.googleEventId
        ? { calendarId: consulta.googleCalendarId, eventId: consulta.googleEventId } : undefined;
      if (escrita.tipo === 'cancelamento') {
        // R4-691-01/44: decidido logo antes do DELETE. Ficha em eliminação remove sem avisar os convidados; eliminada, não remove aqui.
        const decidirAvisoNoEnvio = async () => {
          let avisar = false;
          const decisao = await this.confirmarEnvio(tenantId, reserva, envio, { aoConferir: async (g) => { avisar = (await estadoFicha(g)) === 'aceita'; } });
          return decisao !== 'vigente' ? 'abortar' as const : avisar ? 'notificar' as const : 'silencioso' as const;
        };
        // R4-798-20: nunca um DELETE direto pelo vínculo. Ele pode dizer só `primary`, que muda com a conta: a agenda é identificada e o
        // evento é lido antes, e sai só a versão que tem o marcador da consulta.
        // R4-709-49: a criação pode ter chegado ao Google. Sem o início do envio, a conferência cobre desde a criação da consulta.
        return await this.google.cancelarEventoDaConsultaSemVinculo({
          consultaId: consulta.id, vinculo: evento, agendas,
          envioIncertoDesde: envioIncertoDesdeDaConsulta(consulta) ?? consulta.criadoEm.toISOString(), credenciais, decidirAvisoNoEnvio,
          // A agenda seguinte é conferida depois disto: a prova dela é mais nova que esta observação.
          aoVerAtivo: async (destino) => {
            escrita.vistoAtivo = await this.executorTenant.executar(tenantId, (g) => observarNaConferencia(g, tenantId, consulta.id, destino)) ?? escrita.vistoAtivo;
          }
        });
      }
      const comum = {
        ...conteudoEventoGoogle(consulta),
        consultaId: consulta.id,
        credenciais,
        confirmarNoEnvio: async () => (await this.executorTenant.executar(tenantId, estadoFicha)) === 'aceita',
        confirmarVigencia: (destino?: string | null) => this.confirmarEnvio(tenantId, reserva, envio, { destino })
      };
      return evento
        ? await this.google.atualizarEvento({ ...comum, ...evento, agendas })
        : await this.google.criarEvento(comum);
    } catch {
      return { sincronizado: false, motivo: 'falha_google_calendar', erro: 'Falha desconhecida ao sincronizar Google Calendar.' };
    }
  }

  /** O pedido só sai se a reserva e o número ainda são os lidos na decisão. */
  private async registrar(g: EntityManager, tenantId: string, reserva: Reserva, envio: Envio, resultado: ResultadoGoogleCalendar): Promise<SituacaoEnvio> {
    const { escrita } = envio;
    // Trava a consulta também com a ficha em eliminação: o pedido vem sempre depois dela, como em quem cancela.
    const travada = await travar(g, tenantId, reserva.consultaId, 'cancelamento');
    const aceita = travada && (escrita.tipo === 'cancelamento' || (await lerEstadoFichaParaEfeitos(g, tenantId, travada.pacienteId)) === 'aceita');
    const consulta = aceita ? travada : undefined;
    // R4-798-15: eliminada por uma versão que conserva o pedido, a limpeza trava a consulta antes dele. Aqui a ordem é a mesma.
    if (!travada) await g.query('select 1 from agenda_consultas where tenant_id = $1 and id = $2 for no key update', [tenantId, reserva.consultaId]);
    const linha = await travarPedido(g, tenantId, reserva);
    const abandonada = !resultado.sincronizado && (resultado.motivo === 'ficha_indisponivel' || resultado.motivo === 'remarcacao_superada');
    const numerada = consulta && !abandonada && (await this.numerar(g, tenantId, envio, consulta));
    if (consulta && numerada) {
      // R4-798-01: sem saber todas as agendas, "não achei" nesta não encerra a dúvida sobre um envio sem resposta.
      const prova = resultado.sincronizado || destinosGoogleConhecidos(envio.consulta) ? resultado : { ...resultado, conferidoNoGoogle: undefined };
      await registrarResultadoGoogle(g, tenantId, consulta, prova, escrita);
    } else {
      await observarEventoDoResultado(g, tenantId, reserva.consultaId, resultado);
      if (abandonada && escrita.seq) await responderEscritaAbandonada(g, tenantId, reserva.consultaId, escrita.seq, travada);
    }
    if (!linha) return 'sem_reserva';
    if (travada && resultado.destinoComEvento) await manterAusencias(g, tenantId, travada.id, travada.googleVistoAtivo, resultado.destinoComEvento);
    // Outra escrita da consulta começou depois da decisão: o que este envio viu já pode não valer.
    if (numerada === false && !abandonada) return this.repetir(g, tenantId, reserva);
    // R4-798-12: criado na conta que o profissional acabou de trocar. O evento fica registrado nela, e a tentativa seguinte confere na de agora.
    // Desconectar não conta: não há outra conta em que conferir.
    if (consulta && resultado.sincronizado && criacao(escrita) && (await this.mesmaConexao(g, tenantId, consulta, envio)) === false) {
      // R4-798-18: a consulta pode começar antes dela, e aí o pedido sai. A dúvida fica na consulta desde já, e a conferência a desfaz.
      await trocarResumoDaEscrita(g, tenantId, consulta, escrita, { sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_OUTRA_CONTA_GOOGLE });
      return this.repetir(g, tenantId, reserva);
    }
    // R4-798-05: o pedido novo pode querer exatamente o que acabou de ser confirmado.
    const atendido = linha.pedido === envio.pedido || (consulta && resultado.sincronizado && conteudoVigente(consulta, escrita));
    if (!atendido) return this.repetir(g, tenantId, reserva);
    if (!consulta || (!resultado.sincronizado && resultado.motivo === 'ficha_indisponivel')) return this.esperarFicha(g, tenantId, reserva);
    // A consulta mudou no meio sem um pedido novo (cancelada pelo próprio Google, contato trocado) ou outra escrita passou na frente.
    if (!conteudoVigente(consulta, escrita) || (!resultado.sincronizado && resultado.motivo === 'remarcacao_superada')) return this.repetir(g, tenantId, reserva);
    if (!resultado.sincronizado && resultado.outraAgenda) return this.bloquear(g, tenantId, reserva, 'conexao_trocada', envio.conexaoVista);
    let erro: Bloqueio = 'falha_google_calendar';
    if (escrita.tipo === 'cancelamento') {
      const falta = await this.faltaNoCancelamento(g, tenantId, reserva, linha, consulta, escrita, resultado);
      if (falta === 'nada') return this.retirar(g, tenantId, reserva, 'enviado');
      if (falta === 'outra_agenda') return this.repetir(g, tenantId, reserva);
      if (falta === 'conta_desconhecida' && envioGoogleIncerto(consulta)) erro = falta;
      else if (falta !== 'conferir') return this.bloquear(g, tenantId, reserva, falta, envio.conexaoVista);
    } else if (resultado.sincronizado) {
      // R4-709-15: o evento já existia com outro horário. Agora está vinculado, e a repetição o atualiza.
      return resultado.conteudoDivergente ? this.repetir(g, tenantId, reserva) : this.retirar(g, tenantId, reserva, 'enviado');
    } else if (eventoGoogleExcluido(consulta)) return this.retirar(g, tenantId, reserva, 'enviado');
    if (!resultado.sincronizado && resultado.motivo === 'configuracao_ausente') return this.bloquear(g, tenantId, reserva, 'google_desconectado', envio.conexaoVista);
    if (!resultado.sincronizado && resultado.conexaoRevogada) return this.bloquear(g, tenantId, reserva, 'google_revogado', envio.conexaoVista);
    const espera = ESPERAS_MINUTOS[reserva.tentativas - 1];
    if (!espera) return this.bloquear(g, tenantId, reserva, erro, envio.conexaoVista);
    await this.devolver(g, tenantId, reserva, { espera, erro });
    return 'adiado';
  }

  /**
   * O resultado de uma escrita que não chegou a sair também precisa de número para ser gravado, e nasce respondido. Não o recebe se outra
   * escrita da consulta começou depois da decisão: ela é mais nova.
   */
  private async numerar(g: EntityManager, tenantId: string, { escrita, consulta: lida }: Envio, atual: AgendaConsultaOrm): Promise<boolean> {
    if (escrita.seq) return true;
    if (atual.googleEscritaSeq !== lida.googleEscritaSeq) return false;
    escrita.seq = await alocarSeqEscritaGoogle(g, tenantId, atual.id);
    return true;
  }

  /**
   * R4-798-01: o cancelamento só termina quando nenhuma agenda em que o evento pode estar ficou sem prova. A exclusão confirmada já saiu da
   * lista; "não achei" vale para a agenda conferida, passada a janela do envio sem resposta, se ninguém viu o evento ativo nesse meio
   * tempo. Ela continua na lista: numa eliminação da ficha, a fila de remoção confere de novo com a espera maior dela.
   * R4-798-08: a ausência fica guardada no pedido, porque cada agenda pode depender de conectar uma conta diferente. Vale enquanto o
   * número de observação da consulta é o mesmo.
   * R4-798-16: resolvida uma agenda, a repetição confere se a mesma conta alcança outra que falta. Não alcança: bloqueia como conta trocada.
   */
  private async faltaNoCancelamento(
    g: EntityManager, tenantId: string, { id }: Reserva, pedido: Pedido, consulta: AgendaConsultaOrm, escrita: EscritaGoogle,
    resultado: ResultadoGoogleCalendar
  ): Promise<'nada' | 'conferir' | 'outra_agenda' | 'conta_desconhecida'> {
    if (!resultado.sincronizado && !resultado.conferidoNoGoogle) return 'conferir';
    const atual = await g.getRepository(AgendaConsultaOrm).findOneOrFail({ where: { id: consulta.id, tenantId } });
    const agendas = destinosGoogleConhecidos(atual);
    if (!agendas) return 'conta_desconhecida';
    if (envioGoogleIncerto(consulta)) return 'conferir';
    const visto = atual.googleVistoAtivo ?? '0';
    const ausenteEm = !resultado.sincronizado && visto === escrita.vistoAtivo ? resultado.agendaConferida : undefined;
    const ausentes = [...new Set([...ausenciasValidas(pedido, atual), ...(ausenteEm ? [ausenteEm] : [])])];
    await g.query('update agenda_envios_google set sem_evento_em = $3, sem_evento_visto = $4 where tenant_id = $1 and id = $2', [tenantId, id, ausentes, visto]);
    const faltam = agendas.filter((agenda) => !ausentes.includes(agenda));
    if (!faltam.length) return 'nada';
    const resolvida = resultado.agendaResolvida ?? resultado.destinoSemEvento;
    return resolvida && !faltam.includes(resolvida) ? 'outra_agenda' : 'conferir';
  }

  /** A própria do profissional ou, sem ela, a agenda compartilhada do servidor. `versao` muda a cada credencial nova. */
  private async conexaoEmUso(
    g: EntityManager, tenantId: string, profissionalId: string | undefined
  ): Promise<{ propria?: ProfissionalGoogleConexaoOrm; versao: Buffer } | undefined> {
    const propria = await this.conexoes.lerConexaoAtiva(g, tenantId, profissionalId);
    const versao = propria ? createHash('sha256').update(propria.refreshTokenCriptografado).digest() : this.google.versaoDaAgendaCompartilhada();
    return versao && { propria, versao };
  }

  /** A conta em uso ainda é a que este envio leu. `undefined`: nenhuma conectada. */
  private async mesmaConexao(g: EntityManager, tenantId: string, { profissionalId }: AgendaConsultaOrm, { conexaoVista }: Envio): Promise<boolean | undefined> {
    return (await this.conexaoEmUso(g, tenantId, profissionalId))?.versao.equals(conexaoVista);
  }

  /** Nada sai para o Google: o número é alocado e respondido na mesma transação, então não fica envio sem resposta. */
  private async responderSemEnviar(g: EntityManager, tenantId: string, consulta: AgendaConsultaOrm, motivo: string): Promise<void> {
    await this.registrarSemEnviar(g, tenantId, consulta, { sincronizado: false, motivo });
  }

  private async registrarSemEnviar(g: EntityManager, tenantId: string, consulta: AgendaConsultaOrm, resultado: ResultadoGoogleCalendar): Promise<void> {
    await registrarResultadoGoogle(g, tenantId, consulta, resultado, iniciarEscrita(consulta, await alocarSeqEscritaGoogle(g, tenantId, consulta.id)));
  }

  /**
   * R4-798-24: o cancelamento já está cumprido. Com o evento vinculado e excluído de todas as agendas, a consulta mostra sincronizada, como
   * depois do DELETE. Sem vínculo, ou se em alguma só se provou que ele não estava, mostra que não há evento. A prova vale como a de uma
   * conferência: encerra também a dúvida de um envio sem resposta.
   */
  private async concluirSemConferir(g: EntityManager, tenantId: string, consulta: AgendaConsultaOrm, excluido: boolean): Promise<void> {
    const { googleCalendarId: calendarId, googleEventId: eventId } = consulta;
    if (!excluido || !calendarId || !eventId) {
      return this.registrarSemEnviar(g, tenantId, consulta, { sincronizado: false, motivo: 'evento_google_ausente', conferidoNoGoogle: true });
    }
    if (!resumoGoogleDaConsulta(consulta)?.sincronizado) await this.registrarSemEnviar(g, tenantId, consulta, { sincronizado: true, calendarId, eventId });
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

/** Agendas já conferidas sem o evento. Valem enquanto ninguém o viu ativo depois (R4-798-08). */
function ausenciasValidas({ semEventoEm, semEventoVisto }: Pedido, { googleVistoAtivo }: AgendaConsultaOrm): string[] {
  return semEventoVisto === (googleVistoAtivo ?? '0') ? semEventoEm : [];
}

/**
 * R4-798-21: o evento visto agora nesta agenda não diz nada das outras. As ausências já provadas nelas passam a valer pelo número novo, se
 * ninguém mais o viu ativo desde então. Sem isso, a conta já conferida teria de ser conectada outra vez. `antes`: o número lido sob a trava
 * da consulta, antes da observação.
 */
async function manterAusencias(g: EntityManager, tenantId: string, consultaId: string, antes: string | null | undefined, vistoEm: string): Promise<void> {
  await g.query(`update agenda_envios_google e set sem_evento_em = array_remove(e.sem_evento_em, $4), sem_evento_visto = c.google_visto_ativo from agenda_consultas c
    where e.tenant_id = $1 and e.consulta_id = $2 and e.sem_evento_visto = $3 and c.tenant_id = e.tenant_id and c.id = e.consulta_id`, [tenantId, consultaId, antes ?? '0', vistoEm]);
}

async function observarNaConferencia(g: EntityManager, tenantId: string, consultaId: string, destino: string | null): Promise<string | undefined> {
  const [lida] = await g.query<Array<{ visto: string } | undefined>>(
    'select coalesce(google_visto_ativo, 0)::text as visto from agenda_consultas where tenant_id = $1 and id = $2 for no key update', [tenantId, consultaId]);
  const visto = await observarEventoGoogle(g, tenantId, consultaId, destino);
  if (destino) await manterAusencias(g, tenantId, consultaId, lida?.visto, destino);
  return visto;
}

/** O evento ainda não existe: este envio escolhe a conta que vai recebê-lo. */
function criacao({ tipo, vinculoInicial }: EscritaGoogle): boolean {
  return tipo === 'evento' && !vinculoInicial;
}

async function travarPedido(g: EntityManager, tenantId: string, { id, reserva }: Reserva): Promise<Pedido | undefined> {
  const [linha] = await g.query<Pedido[]>(`select pedido::text, sem_evento_em as "semEventoEm", sem_evento_visto::text as "semEventoVisto", resumo_visto::text as "resumoVisto"
    from agenda_envios_google where tenant_id = $1 and id = $2 and reserva = $3 for update`, [tenantId, id, reserva]);
  return linha;
}

function iniciarEscrita(consulta: AgendaConsultaOrm, seq: string): EscritaGoogle {
  return consulta.status === 'cancelada' ? iniciarCancelamentoGoogle(consulta, seq) : iniciarEscritaGoogle(consulta, conteudoEventoGoogle, seq);
}
