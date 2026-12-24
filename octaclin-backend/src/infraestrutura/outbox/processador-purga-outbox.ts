import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource, MoreThan } from 'typeorm';
import { TenantOrm } from '../../modulos/tenancy/infraestrutura/tenant.orm';
import { TIPO_OUTBOX_AUDITORIA } from '../auditoria/servico-auditoria';
import { ExecutorTenant } from '../banco-dados/executor-tenant';

/** CV-03 D9 (decisão do proprietário): evento da fila sai 30 dias depois de processado. */
export const DIAS_RETENCAO_OUTBOX_PROCESSADO = 30;
/** Decisão do proprietário de 2026-12-24: evento que falhou sai 90 dias depois de criado. */
export const DIAS_RETENCAO_OUTBOX_FALHO = 90;
const DIA_MS = 24 * 60 * 60 * 1000;
const LOTE = 1000;
const TENANTS_POR_PAGINA = 100;

/**
 * Sai o `processado` e o `falhou` vencidos; pendente e em processamento ainda são trabalho. A auditoria que falhou fica:
 * é a única cópia daquele registro, que tem prazo próprio. Evento apagado não reabre efeito: a repetição é barrada por `execucoes_regra` (automação) e por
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
    const corteProcessado = new Date(agora.getTime() - DIAS_RETENCAO_OUTBOX_PROCESSADO * DIA_MS);
    const corteFalho = new Date(agora.getTime() - DIAS_RETENCAO_OUTBOX_FALHO * DIA_MS);
    try {
      let cursor: string | undefined;
      for (;;) {
        const tenants = await this.fonteDados.getRepository(TenantOrm).find({
          select: { id: true }, where: cursor ? { id: MoreThan(cursor) } : {}, order: { id: 'ASC' }, take: TENANTS_POR_PAGINA
        });
        for (const { id } of tenants) await this.purgarTenant(id, corteProcessado, corteFalho);
        if (tenants.length < TENANTS_POR_PAGINA) return;
        cursor = tenants[tenants.length - 1].id;
      }
    } catch {
      this.logger.warn('Falha ao listar clinicas para a purga da fila de eventos; nova tentativa na proxima rodada.');
    }
  }

  private async purgarTenant(tenantId: string, corteProcessado: Date, corteFalho: Date): Promise<void> {
    try {
      let apagados: number;
      do {
        // `criado_em` nunca é posterior ao processamento: a condição só deixa a busca usar o índice existente.
        apagados = await this.executorTenant.executar(tenantId, async (gerenciador) => {
          const [, total] = await gerenciador.query<[unknown[], number]>(
            `delete from outbox_eventos where tenant_id = $1 and id in (
               select id from outbox_eventos
               where tenant_id = $1 and (
                 (status = 'processado' and criado_em <= $2 and coalesce(processado_em, criado_em) <= $2)
                 or (status = 'falhou' and criado_em <= $4 and tipo <> $5))
               order by criado_em limit $3 for update skip locked)`,
            [tenantId, corteProcessado, LOTE, corteFalho, TIPO_OUTBOX_AUDITORIA]
          );
          return total;
        });
      } while (apagados === LOTE);
    } catch {
      this.logger.warn('Falha na purga da fila de eventos de uma clinica; nova tentativa na proxima rodada.');
    }
  }
}
