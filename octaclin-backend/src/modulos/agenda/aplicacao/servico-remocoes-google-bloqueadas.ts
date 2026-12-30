import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { In } from 'typeorm';
import { registrarAuditoriaNaTransacao } from '../../../infraestrutura/auditoria/servico-auditoria';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import { limparGoogleDaFichaEliminada } from './escrita-google';
import { envioSemResposta, ESPERA_ENVIO_SEM_RESPOSTA_HORAS } from './processador-remocoes-google';

const LIMITE = 50;

/** O bastante para achar o evento na agenda do profissional. Nada do paciente, da consulta ou do evento. */
export interface EventoGoogleBloqueado {
  id: string;
  /** Este bloqueio, e não outro da mesma tarefa: a confirmação o devolve (R4-780-03). */
  versao: string;
  motivo: string;
  profissional: string | null;
  consultaInicioEm: string;
  consultaFimEm: string;
  /** Fuso da consulta, para mostrar a hora que está na agenda do profissional (R4-780-05). */
  fuso: string;
  bloqueadoEm: string;
  /**
   * Um envio ao Google ficou sem resposta: o evento ainda podia aparecer até esta hora, e só a busca feita depois dela serve.
   * É a mesma espera da rotina (R4-780-06). Nulo: não há envio sem resposta.
   */
  conferirDepoisDe: string | null;
  /** Falso: ainda não dá para confirmar à mão. */
  podeEncerrar: boolean;
}

export interface EventosGoogleBloqueados {
  /** Ainda na fila: o OctaClin apaga sozinho. */
  aguardando: number;
  total: number;
  /** A posição de onde esta página partiu. Nula: do começo. */
  depoisDe: string | null;
  /** Mandar em `depoisDe` para ver os seguintes. Nula: não há mais. */
  proxima: string | null;
  /** Vazia só quando `total` é zero. */
  itens: EventoGoogleBloqueado[];
}

/**
 * Posição na lista: profissional, início da consulta (µs) e tarefa. É o valor do último item visto, e não quantos vieram antes:
 * quando alguém encerra um item já visto, os seguintes não mudam de lugar (R4-780-04). Vai cifrada para a tela, com a clínica e a
 * pessoa: ela passa pela URL, que pode ficar em registros de acesso (R4-780-07).
 */
const PROFISSIONAL = `coalesce(c.profissional_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff')`;
const POSICAO = /^([0-9a-f-]{36})_(-?\d{1,16})_([0-9a-f-]{36})$/;

/**
 * O fim da espera, no minuto cheio seguinte: a tela mostra horas e minutos, e o que ela mostra nunca pode vir antes do prazo real.
 * A lista e a confirmação usam este mesmo limite (R4-780-06).
 */
const LIBERADA_EM = `date_trunc('minute', criado_em + ${ESPERA_ENVIO_SEM_RESPOSTA_HORAS} * interval '1 hour' + interval '1 minute' - interval '1 microsecond')`;

interface LinhaBloqueada {
  id: string; consultaId: string; bloqueio: string | null; fuso: string; ultimo_erro: string | null; atualizado_em: Date;
  inicio_em: Date; fim_em: Date; nome: Buffer | null; posicao: string; liberada_em: Date; liberada: boolean;
}

/** CV-04 fatia 3c: o que a rotina de remoção não conseguiu apagar no Google, para uma pessoa conferir. */
@Injectable()
export class ServicoRemocoesGoogleBloqueadas {
  constructor(
    private readonly executorTenant: ExecutorTenant,
    private readonly criptografia: CriptografiaDadosSensiveis
  ) {}

  /** Total e página saem da mesma visão do banco. Se tudo depois da posição já saiu, volta ao começo. */
  async listar(tenantId: string, usuarioId: string, depoisDe?: string): Promise<EventosGoogleBloqueados> {
    const dono = `eventos-google-eliminados/${tenantId}/${usuarioId}/`;
    const posicao = depoisDe ? this.abrirPosicao(dono, depoisDe) : null;
    return this.executorTenant.executar(tenantId, async (g) => {
      const [totais] = await g.query<Array<{ aguardando: number; total: number }>>(
        `select count(*) filter (where estado = 'pendente')::int as aguardando, count(*) filter (where estado = 'bloqueada')::int as total
          from agenda_remocoes_google where tenant_id = $1`, [tenantId]);
      const buscar = (desde: string[] | null) => g.query<LinhaBloqueada[]>(
        `select t.id, t.consulta_id as "consultaId", t.bloqueio, c.timezone as fuso, t.ultimo_erro, t.atualizado_em, c.inicio_em, c.fim_em, p.nome_criptografado as nome,
            ${PROFISSIONAL} || '_' || (extract(epoch from c.inicio_em) * 1000000)::bigint || '_' || t.id as posicao,
            t.liberada_em, t.liberada_em <= clock_timestamp() as liberada
          from (select *, ${LIBERADA_EM} as liberada_em from agenda_remocoes_google) t
          join agenda_consultas c on c.tenant_id = t.tenant_id and c.id = t.consulta_id
          left join profissionais p on p.tenant_id = c.tenant_id and p.id = c.profissional_id
          where t.tenant_id = $1 and t.estado = 'bloqueada'
            and ($2::uuid is null or (${PROFISSIONAL}, c.inicio_em, t.id) > ($2::uuid, timestamptz 'epoch' + $3::bigint * interval '1 microsecond', $4::uuid))
          order by ${PROFISSIONAL}, c.inicio_em, t.id limit ${LIMITE + 1}`, [tenantId, ...(desde ?? [null, null, null])]);
      let desde = posicao;
      let linhas = await buscar(desde);
      if (desde && !linhas.length) linhas = await buscar(desde = null);
      const temMais = linhas.length > LIMITE;
      linhas = linhas.slice(0, LIMITE);
      const consultas = new Map((await g.getRepository(AgendaConsultaOrm).find({
        select: {
          id: true, googleEscritaSeq: true, googleResumoSeq: true, googleEscritasRespondidas: true, googleResumo: true, googleCalendarId: true, googleEventId: true,
          notificacoes: true, payload: true
        },
        where: { tenantId, id: In(linhas.map((linha) => linha.consultaId)) }
      })).map((consulta) => [consulta.id, consulta]));
      return {
        ...totais, depoisDe: desde && depoisDe ? depoisDe : null,
        proxima: temMais ? this.criptografia.criptografar(dono + linhas[LIMITE - 1].posicao).toString('base64url') : null,
        itens: linhas.map((linha) => {
          const semResposta = envioSemResposta(consultas.get(linha.consultaId)!);
          const motivo = linha.ultimo_erro ?? 'falha_google_calendar';
          return {
            id: linha.id,
            versao: linha.bloqueio ?? '',
            motivo,
            profissional: this.lerNome(linha.nome),
            consultaInicioEm: linha.inicio_em.toISOString(),
            consultaFimEm: linha.fim_em.toISOString(),
            fuso: linha.fuso,
            bloqueadoEm: linha.atualizado_em.toISOString(),
            conferirDepoisDe: semResposta ? linha.liberada_em.toISOString() : null,
            podeEncerrar: Boolean(linha.bloqueio) && motivo !== 'ficha_nao_eliminada' && (!semResposta || linha.liberada)
          };
        })
      };
    }, 'REPEATABLE READ');
  }

  /**
   * Alguém conferiu no Google que o evento não existe mais. A confirmação e a trilha saem juntas ou não saem. Vale só para o
   * bloqueio que a pessoa viu: entre abrir a lista e confirmar, a rotina pode ter tentado de novo e parado por outro motivo.
   */
  async encerrar(tenantId: string, tarefaId: string, versao: string, usuarioId: string): Promise<void> {
    await this.executorTenant.executar(tenantId, async (g) => {
      // Consulta antes da tarefa: a ordem da rotina de remoção e da eliminação.
      const [consulta] = await g.query<Array<{ id: string; situacao: string }>>(
        `select c.id, p.status_ciclo_vida as situacao from agenda_consultas c
          join pacientes p on p.tenant_id = c.tenant_id and p.id = c.paciente_id
          where c.tenant_id = $1 and c.id = (select consulta_id from agenda_remocoes_google where tenant_id = $1 and id = $2)
          for no key update of c`, [tenantId, tarefaId]);
      const [tarefa] = consulta ? await g.query<Array<{ estado: string; bloqueio: string | null; ultimo_erro: string | null; liberada: boolean }>>(
        `select estado, bloqueio, ultimo_erro, ${LIBERADA_EM} <= clock_timestamp() as liberada
          from agenda_remocoes_google where tenant_id = $1 and id = $2 for update`, [tenantId, tarefaId]) : [];
      if (!tarefa) throw new NotFoundException('Este evento já saiu da lista.');
      if (tarefa.estado !== 'bloqueada') throw new ConflictException('O OctaClin voltou a tentar apagar este evento. Atualize a lista.');
      if (tarefa.bloqueio !== versao.toLowerCase()) throw new ConflictException('O OctaClin tentou de novo depois que você abriu a lista. Leia o item outra vez antes de confirmar.');
      if (consulta.situacao !== 'DELETED') throw new ConflictException('A ficha desta consulta não está eliminada. Fale com o suporte.');
      // R4-780-06: antes disso, "não achei" não prova nada; é a mesma regra da rotina.
      if (!tarefa.liberada && envioSemResposta(await g.getRepository(AgendaConsultaOrm).findOneByOrFail({ tenantId, id: consulta.id }))) {
        throw new ConflictException('Um envio ao Google ficou sem resposta, e o evento ainda pode aparecer. Confira de novo depois do horário que está na lista.');
      }
      await limparGoogleDaFichaEliminada(g, tenantId, consulta.id);
      await g.query('delete from agenda_remocoes_google where tenant_id = $1 and id = $2', [tenantId, tarefaId]);
      await registrarAuditoriaNaTransacao(g, {
        tenantId, usuarioId, acao: 'operacoes.google_evento_eliminado.encerrar', recursoTipo: 'agenda_consulta', recursoId: consulta.id,
        metadados: { motivoTecnico: tarefa.ultimo_erro }
      });
    });
  }

  private abrirPosicao(dono: string, cifrada: string): string[] {
    let aberta = '';
    try {
      aberta = this.criptografia.descriptografar(Buffer.from(cifrada, 'base64url'));
    } catch { /* cai na recusa abaixo, sem dizer o motivo */ }
    const partes = aberta.startsWith(dono) ? POSICAO.exec(aberta.slice(dono.length)) : null;
    if (!partes) throw new BadRequestException('Posição da lista inválida.');
    return partes.slice(1);
  }

  private lerNome(valor: Buffer | null): string | null {
    try {
      return valor && this.criptografia.descriptografar(valor);
    } catch {
      return null;
    }
  }
}
