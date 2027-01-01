import { Cron } from '@nestjs/schedule';
import { Injectable, Logger } from '@nestjs/common';
import { DataSource, In, IsNull, LessThan } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { OutboxEventoOrm } from '../../../infraestrutura/outbox/outbox-evento.orm';
import { executarPorItem, executarPorTenantAtivo } from '../../../infraestrutura/processamento/rodada-por-tenant';
import { redisConfigurado } from './configuracao-redis';
import { registrarNotificacao } from '../../notificacoes/aplicacao/registrar-notificacao';
import { ERRO_ENTREGA_INCERTA, ProcessadorNotificacoes } from './processador-notificacoes';
import { ServicoComunicacoes } from './servico-comunicacoes';

/**
 * Avisos da agenda que a fila pode ter perdido. Dez minutos passam de qualquer espera normal do worker; se o job ainda
 * existir, retomá-lo não o duplica. Agendamento só antes do início da consulta; o cancelamento vale depois dele (R4-788-13).
 * R4-788-14: a lista gira a partir do último aviso examinado, para os que ainda têm job não ocuparem sempre as mesmas vagas.
 */
const SQL_AVISOS_PARADOS = `select m.id from mensagens_notificacao m
  join agenda_consultas c on c.id = m.aviso_consulta_id and c.tenant_id = m.tenant_id
  where m.tenant_id = $1 and m.status = 'pendente' and m.tentativa_externa_em is null
    and m.criado_em > now() - interval '7 days' and (c.inicio_em > now() or c.status = 'cancelada')
    and not exists (
      select 1 from outbox_eventos o
      where o.tenant_id = m.tenant_id and o.tipo = 'notificacao.enviar' and o.payload->>'mensagemId' = m.id::text
        and (o.status <> 'processado' or o.processado_em > now() - interval '10 minutes'))
  order by (m.id <= $2::uuid), m.id limit 20`;

/**
 * R4-788-17: o aviso de agendamento que ficou parado até a consulta começar não sai mais. O desfecho fica registrado na
 * própria mensagem, sem depender da fila. Mensagem que o worker está usando fica para a próxima rodada.
 */
const SQL_ENCERRAR_AVISOS_PASSADOS = `update mensagens_notificacao set status = 'cancelado', erro = 'consulta_passada'
  where tenant_id = $1 and id in (
    select m.id from mensagens_notificacao m
    join agenda_consultas c on c.id = m.aviso_consulta_id and c.tenant_id = m.tenant_id
    where m.tenant_id = $1 and m.status = 'pendente' and c.inicio_em <= now() and c.status <> 'cancelada'
      and not exists (
        select 1 from outbox_eventos o
        where o.tenant_id = m.tenant_id and o.tipo = 'notificacao.enviar' and o.payload->>'mensagemId' = m.id::text
          and (o.status in ('pendente', 'processando') or o.processado_em > now() - interval '10 minutes'))
    limit 200 for update of m skip locked)`;

/**
 * R4-788-19: aviso reservado há mais de dez minutos, sem ninguém com a linha travada. O processo parou, ou o banco não aceitou o
 * resultado; o provedor pode ter recebido. Vira falha com a marca da tentativa: a agenda avisa, e só um novo pedido reenvia.
 */
const SQL_ENCERRAR_RESERVAS_VENCIDAS = `update mensagens_notificacao set status = 'falhou', erro = $2
  where tenant_id = $1 and id in (
    select id from mensagens_notificacao
    where tenant_id = $1 and status = 'processando' and aviso_consulta_id is not null
      and tentativa_externa_em < now() - interval '10 minutes'
    limit 200 for update skip locked)
  returning id, paciente_id`;

@Injectable()
export class ProcessadorOutboxComunicacoes {
  private readonly logger = new Logger(ProcessadorOutboxComunicacoes.name);
  /** Último aviso parado examinado em cada clínica. Só na memória: perdê-lo apenas recomeça a volta. */
  private readonly ultimoAvisoParado = new Map<string, string>();

  constructor(
    private readonly fonteDados: DataSource,
    private readonly executorTenant: ExecutorTenant,
    private readonly servicoComunicacoes: ServicoComunicacoes,
    private readonly processadorNotificacoes: ProcessadorNotificacoes
  ) {}

  @Cron('*/30 * * * * *')
  async processarPendentes(): Promise<void> {
    // Timeout curto: esta rodada roda a cada 30s e e o caminho de entrega das mensagens.
    // Um tenant lento nao pode atrasar a entrega dos demais.
    await executarPorTenantAtivo(
      this.fonteDados,
      this.logger,
      'Outbox de comunicacoes',
      async (tenantId) => {
        const ids = await this.executorTenant.executar(tenantId, async (gerenciador) => {
          const repositorio = gerenciador.getRepository(OutboxEventoOrm);
          const eventos = await repositorio.find({
            where: [
              { tenantId, tipo: In(['notificacao.enviar', 'plano_alimentar.publicado', 'material.nao_visualizado.lembrete', 'acompanhamento.lembrete']), status: 'pendente', processadoEm: IsNull() },
              { tenantId, tipo: In(['notificacao.enviar', 'plano_alimentar.publicado', 'material.nao_visualizado.lembrete', 'acompanhamento.lembrete']), status: 'processando', reivindicadoEm: LessThan(new Date(Date.now() - 5 * 60000)), processadoEm: IsNull() }
            ],
            order: { criadoEm: 'ASC' },
            take: 100
          });

          return eventos.map((evento) => evento.id);
        });
        for (const id of ids) await this.processarEvento(tenantId, id);
      },
      { timeoutMs: 25_000 }
    );
  }

  /**
   * CV-04 fatia 4a (R4-788-11): a outbox encerra quando a fila aceita o job. Se a fila o perder antes de o worker pegar a
   * mensagem, nada mais a entregaria, e a agenda mostraria `Pendente` para sempre. Esta rodada retoma pelo mesmo id o aviso
   * da agenda que segue pendente, sem tentativa externa e sem evento de entrega aberto. Não autoriza reenvio: o worker
   * confere tudo de novo. Entrega que falhou na outbox fica de fora, porque já aparece na central.
   *
   * R4-788-12: com fila configurada, só o job envia. Uma entrega direta enquanto a fila não responde deixaria dois
   * caminhos para a mesma mensagem, e a falha sem resposta de um poderia ser repetida pelo outro. A próxima rodada tenta.
   * Enquanto isso, a agenda mostra o aviso como parado (R4-788-17, `situacao-avisos.ts`).
   */
  @Cron('45 */5 * * * *')
  async recuperarAvisosParados(): Promise<void> {
    await executarPorTenantAtivo(this.fonteDados, this.logger, 'Avisos da agenda parados', async (tenantId) => {
      const parados = await this.executorTenant.executar(tenantId, async (gerenciador) => {
        const [incertas] = await gerenciador.query<[Array<{ id: string; paciente_id: string | null }>, number]>(SQL_ENCERRAR_RESERVAS_VENCIDAS, [tenantId, ERRO_ENTREGA_INCERTA]);
        for (const { id, paciente_id: pacienteId } of incertas) {
          await registrarNotificacao(gerenciador, tenantId, { tipo: 'falha_envio', recursoTipo: 'mensagem_notificacao', recursoId: id, pacienteId });
        }
        await gerenciador.query(SQL_ENCERRAR_AVISOS_PASSADOS, [tenantId]);
        return gerenciador.query<Array<{ id: string }>>(SQL_AVISOS_PARADOS, [tenantId, this.ultimoAvisoParado.get(tenantId) ?? null]);
      });
      let filaFora = false;
      await executarPorItem(this.logger, 'Avisos da agenda parados', parados, async ({ id }) => {
        if (filaFora) return;
        this.ultimoAvisoParado.set(tenantId, id);
        if (this.deveProcessarDiretamente()) {
          await this.processadorNotificacoes.processarMensagem(tenantId, id, { somenteSemTentativa: true });
          return;
        }
        try {
          await this.servicoComunicacoes.recuperarEventoNotificacao(tenantId, id);
        } catch {
          filaFora = true;
          this.logger.warn('Fila de notificacoes indisponivel; avisos parados ficam para a proxima rodada.');
        }
      });
    }, { timeoutMs: 25_000 });
  }

  async processarMensagemPendente(tenantId: string, mensagemId: string): Promise<void> {
    const id = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repositorio = gerenciador.getRepository(OutboxEventoOrm);
      const eventos = await repositorio.find({
        where: { tenantId, tipo: 'notificacao.enviar', status: 'pendente', processadoEm: IsNull() },
        order: { criadoEm: 'ASC' },
        take: 100
      });
      const evento = eventos.find((eventoAtual) => String(eventoAtual.payload.mensagemId) === mensagemId);
      return evento?.id;
    });
    if (id) await this.processarEvento(tenantId, id);
  }

  private deveProcessarDiretamente(): boolean {
    return !redisConfigurado();
  }

  private async processarEvento(tenantId: string, id: string): Promise<void> {
    const evento = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repositorio = gerenciador.getRepository(OutboxEventoOrm);
      const atual = await repositorio.findOne({ where: { id, tenantId }, lock: { mode: 'pessimistic_write' } });
      if (!atual || atual.processadoEm || (atual.status !== 'pendente' && !(atual.status === 'processando' && atual.reivindicadoEm && atual.reivindicadoEm < new Date(Date.now() - 5 * 60000)))) return undefined;
      atual.status = 'processando';
      atual.tentativas += 1;
      atual.reivindicadoEm = new Date();
      await repositorio.save(atual);
      return atual;
    });
    if (!evento) return;
    try {
      if (evento.tipo === 'plano_alimentar.publicado') {
        const { pacienteId, planoId, versaoId } = evento.payload;
        if (
          typeof pacienteId !== 'string' ||
          typeof planoId !== 'string' ||
          typeof versaoId !== 'string'
        ) {
          throw new Error('Payload invalido no evento de plano publicado.');
        }
        await this.servicoComunicacoes.processarAvisoPlanoPublicado(tenantId, {
          pacienteId,
          planoId,
          versaoId
        });
      } else if (evento.tipo === 'material.nao_visualizado.lembrete') {
        const { envioId, chaveIdempotencia } = evento.payload;
        if (typeof envioId !== 'string' || typeof chaveIdempotencia !== 'string') {
          throw new Error('Payload invalido no evento de lembrete de material.');
        }
        await this.servicoComunicacoes.processarLembreteMaterialNaoVisualizado(tenantId, {
          envioId,
          chaveIdempotencia
        });
      } else if (evento.tipo === 'acompanhamento.lembrete') {
        const { tipo, recursoId, chaveIdempotencia } = evento.payload;
        if ((tipo !== 'plano' && tipo !== 'tarefa') || typeof recursoId !== 'string' || typeof chaveIdempotencia !== 'string') {
          throw new Error('Payload invalido no evento de acompanhamento.');
        }
        await this.servicoComunicacoes.processarLembreteAcompanhamento(tenantId, { tipo, recursoId, chaveIdempotencia });
      } else {
        const mensagemId = evento.payload.mensagemId;
        if (typeof mensagemId !== 'string') throw new Error('Payload invalido no evento de comunicacao.');
        if (this.deveProcessarDiretamente()) {
          await this.processadorNotificacoes.processarMensagem(tenantId, mensagemId);
        } else {
          try {
            await this.servicoComunicacoes.publicarEventoNotificacao(tenantId, mensagemId);
          } catch {
            this.logger.warn(
              'Fila de notificacoes indisponivel; processando envio diretamente.'
            );
            await this.processadorNotificacoes.processarMensagem(tenantId, mensagemId);
          }
        }
      }
      await this.finalizarReivindicacao(tenantId, evento, true);
    } catch (erro) {
      await this.finalizarReivindicacao(tenantId, evento, false, erro);
      this.logger.warn('Falha ao publicar evento de comunicacao; tentativa registrada no outbox.');
    }
  }

  private async finalizarReivindicacao(tenantId: string, evento: OutboxEventoOrm, sucesso: boolean, erro?: unknown): Promise<void> {
    await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repo = gerenciador.getRepository(OutboxEventoOrm);
      const atual = await repo.findOne({ where: { id: evento.id, tenantId }, lock: { mode: 'pessimistic_write' } });
      // Uma tentativa antiga nao pode sobrescrever a reivindicacao de outro worker.
      if (!atual || atual.status !== 'processando' || atual.reivindicadoEm?.getTime() !== evento.reivindicadoEm?.getTime()) return;
      atual.status = sucesso ? 'processado' : atual.tentativas >= 5 ? 'falhou' : 'pendente';
      if (sucesso) atual.processadoEm = new Date();
      else atual.erro = erro instanceof Error ? erro.message : 'Falha desconhecida no outbox.';
      await repo.save(atual);
    });
  }
}
