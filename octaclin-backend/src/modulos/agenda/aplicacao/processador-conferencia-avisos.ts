import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource, LessThan } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { OutboxEventoOrm } from '../../../infraestrutura/outbox/outbox-evento.orm';
import { executarPorTenantAtivo } from '../../../infraestrutura/processamento/rodada-por-tenant';
import { devolverOuEncerrarPedido, EVENTO_CONFERIR_AVISOS, PRAZO_CONFERENCIA_MS } from './conferencia-avisos';
import { ServicoAgenda } from './servico-agenda';

const LIMITE_POR_RODADA = 20;

/**
 * CV-04 fatia 4a (R4-788-01): grava os avisos que a requisição de criar a consulta não chegou a gravar (servidor encerrado
 * ou erro). O pedido guarda só o id da consulta e os canais que faltam.
 */
@Injectable()
export class ProcessadorConferenciaAvisos {
  private readonly logger = new Logger(ProcessadorConferenciaAvisos.name);

  constructor(
    private readonly fonteDados: DataSource,
    private readonly executorTenant: ExecutorTenant,
    private readonly agenda: ServicoAgenda
  ) {}

  @Cron('15 * * * * *')
  async processarPendentes(): Promise<void> {
    await executarPorTenantAtivo(this.fonteDados, this.logger, 'Conferencia de avisos da agenda', (tenantId) => this.processarTenant(tenantId), { timeoutMs: 25_000 });
  }

  async processarTenant(tenantId: string): Promise<void> {
    const agora = new Date();
    const eventos = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repositorio = gerenciador.getRepository(OutboxEventoOrm);
      const filtro = { tenantId, tipo: EVENTO_CONFERIR_AVISOS };
      const reivindicados = await repositorio.find({
        where: [
          { ...filtro, status: 'pendente' },
          { ...filtro, status: 'processando', reivindicadoEm: LessThan(new Date(agora.getTime() - PRAZO_CONFERENCIA_MS)) }
        ],
        order: { criadoEm: 'ASC' },
        take: LIMITE_POR_RODADA,
        lock: { mode: 'pessimistic_write', onLocked: 'skip_locked' }
      });
      for (const evento of reivindicados) Object.assign(evento, { status: 'processando', reivindicadoEm: agora, tentativas: evento.tentativas + 1 });
      return repositorio.save(reivindicados);
    });
    for (const evento of eventos) await this.conferir(tenantId, evento, agora);
    await this.agenda.baixarFalhasEntregues(tenantId);
  }

  private async conferir(tenantId: string, evento: OutboxEventoOrm, desde: Date): Promise<void> {
    const pedido = { id: evento.id, desde };
    try {
      await this.agenda.emitirAvisosPedidos(tenantId, String(evento.payload.consultaId), pedido);
    } catch {
      // Sem o erro: a mensagem do banco pode repetir valores da linha.
      this.logger.warn('Conferencia de avisos da agenda falhou nesta rodada.');
      await this.executorTenant.executar(tenantId, (gerenciador) => devolverOuEncerrarPedido(gerenciador, tenantId, pedido));
    }
  }
}
