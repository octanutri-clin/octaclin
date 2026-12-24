import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource, MoreThan } from 'typeorm';
import { TenantOrm } from '../../modulos/tenancy/infraestrutura/tenant.orm';
import { ExecutorTenant } from '../banco-dados/executor-tenant';

/** CV-03 D9 (decisão do proprietário): evento da fila sai 30 dias depois de processado. */
export const DIAS_RETENCAO_OUTBOX_PROCESSADO = 30;
const LOTE = 1000;
const TENANTS_POR_PAGINA = 100;

/**
 * Só `processado` sai. Pendente, em processamento e falho ainda são trabalho ou aparecem no painel de Operações para
 * reprocessar. Evento apagado não reabre efeito: a repetição é barrada por `execucoes_regra` (automação) e por
 * `mensagens_notificacao.chave_idempotencia` (avisos), não por esta tabela.
 *
 * Toda clínica entra, inclusive suspensa. `skip locked` permite duas instâncias na mesma rodada; o que sobrar sai no
 * dia seguinte.
 */
@Injectable()
export class ProcessadorPurgaOutbox {
  private readonly logger = new Logger(ProcessadorPurgaOutbox.name);

  constructor(private readonly fonteDados: DataSource, private readonly executorTenant: ExecutorTenant) {}

  @Cron('0 23 6 * * *')
  async executarRodada(): Promise<void> {
    await this.purgar(new Date());
  }

  async purgar(agora: Date): Promise<void> {
    const corte = new Date(agora.getTime() - DIAS_RETENCAO_OUTBOX_PROCESSADO * 24 * 60 * 60 * 1000);
    try {
      let cursor: string | undefined;
      for (;;) {
        const tenants = await this.fonteDados.getRepository(TenantOrm).find({
          select: { id: true }, where: cursor ? { id: MoreThan(cursor) } : {}, order: { id: 'ASC' }, take: TENANTS_POR_PAGINA
        });
        for (const { id } of tenants) await this.purgarTenant(id, corte);
        if (tenants.length < TENANTS_POR_PAGINA) return;
        cursor = tenants[tenants.length - 1].id;
      }
    } catch {
      this.logger.warn('Falha ao listar clinicas para a purga da fila de eventos; nova tentativa na proxima rodada.');
    }
  }

  private async purgarTenant(tenantId: string, corte: Date): Promise<void> {
    try {
      let apagados: number;
      do {
        // `criado_em` nunca é posterior ao processamento: a condição só deixa a busca usar o índice existente.
        apagados = await this.executorTenant.executar(tenantId, async (gerenciador) => {
          const [, total] = await gerenciador.query<[unknown[], number]>(
            `delete from outbox_eventos where tenant_id = $1 and id in (
               select id from outbox_eventos
               where tenant_id = $1 and status = 'processado' and criado_em <= $2 and coalesce(processado_em, criado_em) <= $2
               order by criado_em limit $3 for update skip locked)`,
            [tenantId, corte, LOTE]
          );
          return total;
        });
      } while (apagados === LOTE);
    } catch {
      this.logger.warn('Falha na purga da fila de eventos de uma clinica; nova tentativa na proxima rodada.');
    }
  }
}
