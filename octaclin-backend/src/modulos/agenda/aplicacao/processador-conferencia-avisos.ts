import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource, LessThan } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { OutboxEventoOrm } from '../../../infraestrutura/outbox/outbox-evento.orm';
import { executarPorTenantAtivo } from '../../../infraestrutura/processamento/rodada-por-tenant';
import { EVENTO_CONFERIR_AVISOS, PRAZO_CONFERENCIA_MS } from './conferencia-avisos';
import { ServicoAgenda } from './servico-agenda';

const LIMITE_POR_RODADA = 20;
const MAXIMO_TENTATIVAS = 5;

/**
 * CV-04 fatia 4a (R4-788-01): conclui a conferência dos avisos que a requisição de criar a consulta não concluiu
 * (servidor encerrado, erro, ou consulta alterada no último instante). Só o id da consulta fica no pedido.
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
  }

  private async conferir(tenantId: string, evento: OutboxEventoOrm, agora: Date): Promise<void> {
    const { consultaId } = evento.payload;
    let resolvida = false;
    try {
      resolvida = typeof consultaId === 'string' && await this.agenda.retomarConferenciaAvisos(tenantId, consultaId);
    } catch {
      // Sem o erro: a mensagem do banco pode repetir valores da linha.
    }
    const desistiu = !resolvida && evento.tentativas >= MAXIMO_TENTATIVAS;
    if (desistiu) this.logger.warn('Conferencia de avisos da agenda sem conclusao; disponivel na central de falhas.');
    await this.executorTenant.executar(tenantId, (gerenciador) => gerenciador.getRepository(OutboxEventoOrm).update(
      { id: evento.id, tenantId, status: 'processando', reivindicadoEm: agora },
      resolvida ? { status: 'processado', processadoEm: new Date(), erro: null as never }
        : { status: desistiu ? 'falhou' : 'pendente', erro: 'aviso_nao_conferido' }
    ));
  }
}
