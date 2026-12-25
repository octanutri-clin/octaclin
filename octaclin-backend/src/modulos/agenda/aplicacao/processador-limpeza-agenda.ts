import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource, EntityManager, MoreThan } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { TenantOrm } from '../../tenancy/infraestrutura/tenant.orm';
import {
  apagarSolicitacoesSemFicha, limparAgendaDaFicha, limpezaAgendaHabilitada, ResultadoLimpezaFicha, SQL_FICHAS_COM_AGENDA_VENCIDA,
  SQL_FICHAS_ELIMINADAS_COM_AGENDA, terminarAgendaEliminada
} from './limpar-agenda-ficha';

const TENANTS_POR_PAGINA = 100;

/** Só contadores: nada identifica clínica, ficha ou consulta. */
export interface ResultadoLimpezaAgenda extends ResultadoLimpezaFicha {
  clinicas: number;
  clinicasComErro: number;
  fichas: number;
  /** Fichas já DELETED com agenda ainda por sair (inclui a que segue retida pelo evento no Google). */
  fichasEliminadas: number;
  fichasComErro: number;
  completa: boolean;
}

/**
 * CV-03 P6 (decisões 7 a 10): limpeza diária da agenda das fichas arquivadas há 12 meses.
 * Desligada por padrão. Só `OCTACLIN_LIMPEZA_AGENDA_HABILITADA=true` liga, depois que o contador confirmar o registro
 * financeiro (decisão 10). A mesma chave libera a parte financeira da eliminação; o que foi eliminado antes de ligar sai
 * na primeira rodada. Uma transação por ficha: a falha de uma não desfaz nem impede as outras.
 */
@Injectable()
export class ProcessadorLimpezaAgenda {
  private readonly logger = new Logger(ProcessadorLimpezaAgenda.name);

  constructor(
    private readonly fonteDados: DataSource,
    private readonly executorTenant: ExecutorTenant,
    private readonly criptografia: CriptografiaDadosSensiveis
  ) {}

  @Cron('0 41 6 * * *')
  async executarRodada(): Promise<void> {
    if (!limpezaAgendaHabilitada()) return;
    await this.limpar(new Date());
  }

  async limpar(agora: Date): Promise<ResultadoLimpezaAgenda> {
    const r: ResultadoLimpezaAgenda = {
      clinicas: 0, clinicasComErro: 0, fichas: 0, fichasEliminadas: 0, fichasComErro: 0, consultasApagadas: 0, consultasMantidas: 0,
      registrosFinanceiros: 0, seriesApagadas: 0, solicitacoesApagadas: 0, completa: false
    };
    try {
      let cursor: string | undefined;
      do {
        const tenants = await this.fonteDados.getRepository(TenantOrm).find({
          select: { id: true }, where: cursor ? { id: MoreThan(cursor) } : {}, order: { id: 'ASC' }, take: TENANTS_POR_PAGINA
        });
        for (const { id } of tenants) await this.limparTenant(id, agora, r);
        cursor = tenants.length === TENANTS_POR_PAGINA ? tenants[tenants.length - 1].id : undefined;
      } while (cursor);
      r.completa = r.clinicasComErro === 0 && r.fichasComErro === 0;
    } catch {
      // Falha ao listar clínicas: a rodada fica incompleta e é informada abaixo.
    }
    const resumo = `clinicas: ${r.clinicas}, com erro: ${r.clinicasComErro}, fichas: ${r.fichas}, eliminadas: ${r.fichasEliminadas}, com erro: ${r.fichasComErro}, `
      + `consultas apagadas: ${r.consultasApagadas}, mantidas: ${r.consultasMantidas}, registros financeiros: ${r.registrosFinanceiros}, `
      + `series: ${r.seriesApagadas}, pedidos: ${r.solicitacoesApagadas}`;
    if (r.completa) this.logger.log(`Limpeza da agenda concluida (${resumo}).`);
    else this.logger.error(`Limpeza da agenda incompleta (${resumo}).`);
    return r;
  }

  private async limparTenant(tenantId: string, agora: Date, r: ResultadoLimpezaAgenda): Promise<void> {
    r.clinicas += 1;
    try {
      r.solicitacoesApagadas += await this.emTransacao(tenantId, (g) => apagarSolicitacoesSemFicha(g, tenantId, agora));
      const fichas = await this.emTransacao(tenantId, (g) => g.query<Array<{ id: string }>>(SQL_FICHAS_COM_AGENDA_VENCIDA, [tenantId, agora]));
      for (const { id } of fichas) {
        try {
          const ficha = await this.emTransacao(tenantId, (g) => limparAgendaDaFicha(g, this.criptografia, tenantId, id, agora));
          if (!ficha) continue;
          r.fichas += 1;
          for (const chave of Object.keys(ficha) as Array<keyof ResultadoLimpezaFicha>) r[chave] += ficha[chave];
        } catch {
          r.fichasComErro += 1;
        }
      }
      const eliminadas = await this.emTransacao(tenantId, (g) => g.query<Array<{ id: string }>>(SQL_FICHAS_ELIMINADAS_COM_AGENDA, [tenantId]));
      for (const { id } of eliminadas) {
        try {
          if (await this.emTransacao(tenantId, (g) => terminarAgendaEliminada(g, this.criptografia, tenantId, id))) r.fichasEliminadas += 1;
        } catch {
          r.fichasComErro += 1;
        }
      }
    } catch {
      r.clinicasComErro += 1;
    }
  }

  /** Ficha ou consulta em uso por mais de 5 s fica para o dia seguinte, sem prender a rodada. */
  private emTransacao<T>(tenantId: string, operacao: (gerenciador: EntityManager) => Promise<T>): Promise<T> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      await gerenciador.query(`set local lock_timeout = '5s'`);
      return operacao(gerenciador);
    });
  }
}
