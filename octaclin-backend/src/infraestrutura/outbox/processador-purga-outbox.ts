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
/**
 * O que falhou e não sai por prazo, porque o evento é a única cópia do que falta resolver: o registro de auditoria e a
 * chave da cópia de anexo que ainda está no armazenamento (R4-754-01; `TIPOS_COPIA_ANEXO`).
 */
export const TIPOS_FALHOS_SEM_PRAZO = [TIPO_OUTBOX_AUDITORIA, 'midia.copia.conferir', 'midia.copia.ficha_eliminada'];
const DIA_MS = 24 * 60 * 60 * 1000;
const LOTE = 1000;
const TENANTS_POR_PAGINA = 100;

/** Só contadores: nada identifica clínica ou evento. */
export interface ResultadoPurgaOutbox {
  clinicas: number;
  clinicasComErro: number;
  eventosApagados: number;
  completa: boolean;
}

/**
 * Sai o `processado` e o `falhou` vencidos; pendente e em processamento ainda são trabalho. `TIPOS_FALHOS_SEM_PRAZO`
 * ficam. Evento apagado não reabre efeito: o gatilho repetido só entra
 * na fila com execução nova (`dispararParaRegra`), e os avisos são barrados por `mensagens_notificacao.chave_idempotencia`.
 *
 * Toda clínica entra, inclusive suspensa. `skip locked` permite duas instâncias na mesma rodada; o que sobrar sai no
 * dia seguinte.
 */
@Injectable()
export class ProcessadorPurgaOutbox {
  private readonly logger = new Logger(ProcessadorPurgaOutbox.name);
  /** Deste processo: um reinício zera a conta, e a próxima rodada incompleta volta a avisar. */
  private incompletasSeguidas = 0;

  constructor(private readonly fonteDados: DataSource, private readonly executorTenant: ExecutorTenant) {}

  @Cron('0 23 6 * * *')
  async executarRodada(): Promise<void> {
    await this.purgar(new Date());
  }

  async purgar(agora: Date): Promise<ResultadoPurgaOutbox> {
    const corteProcessado = new Date(agora.getTime() - DIAS_RETENCAO_OUTBOX_PROCESSADO * DIA_MS);
    const corteFalho = new Date(agora.getTime() - DIAS_RETENCAO_OUTBOX_FALHO * DIA_MS);
    const resultado: ResultadoPurgaOutbox = { clinicas: 0, clinicasComErro: 0, eventosApagados: 0, completa: false };
    try {
      let cursor: string | undefined;
      do {
        const tenants = await this.fonteDados.getRepository(TenantOrm).find({
          select: { id: true }, where: cursor ? { id: MoreThan(cursor) } : {}, order: { id: 'ASC' }, take: TENANTS_POR_PAGINA
        });
        for (const { id } of tenants) await this.purgarTenant(id, corteProcessado, corteFalho, resultado);
        cursor = tenants.length === TENANTS_POR_PAGINA ? tenants[tenants.length - 1].id : undefined;
      } while (cursor);
      resultado.completa = resultado.clinicasComErro === 0;
    } catch {
      // Falha ao listar clínicas: a rodada fica incompleta e é informada abaixo.
    }
    this.incompletasSeguidas = resultado.completa ? 0 : this.incompletasSeguidas + 1;
    const resumo = `clinicas: ${resultado.clinicas}, com erro: ${resultado.clinicasComErro}, eventos apagados: ${resultado.eventosApagados}`;
    if (resultado.completa) this.logger.log(`Purga da fila de eventos concluida (${resumo}).`);
    else this.logger.error(`Purga da fila de eventos incompleta (${resumo}); rodadas incompletas seguidas: ${this.incompletasSeguidas}.`);
    return resultado;
  }

  private async purgarTenant(tenantId: string, corteProcessado: Date, corteFalho: Date, resultado: ResultadoPurgaOutbox): Promise<void> {
    resultado.clinicas += 1;
    try {
      let apagados: number;
      do {
        // R4-752-01: um só critério, o mesmo da contagem em Operações. O banco grava `criado_em` e o worker, `processado_em`:
        // com relógios diferentes, filtrar também por `criado_em` deixaria vencido para trás.
        apagados = await this.executorTenant.executar(tenantId, async (gerenciador) => {
          const [, total] = await gerenciador.query<[unknown[], number]>(
            `delete from outbox_eventos where tenant_id = $1 and id in (
               select id from outbox_eventos
               where tenant_id = $1 and (
                 (status = 'processado' and coalesce(processado_em, criado_em) <= $2)
                 or (status = 'falhou' and criado_em <= $4 and tipo <> all($5)))
               order by criado_em limit $3 for update skip locked)`,
            [tenantId, corteProcessado, LOTE, corteFalho, TIPOS_FALHOS_SEM_PRAZO]
          );
          return total;
        });
        resultado.eventosApagados += apagados;
      } while (apagados === LOTE);
    } catch {
      resultado.clinicasComErro += 1;
    }
  }
}
