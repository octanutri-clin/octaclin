import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { executarPorTenantAtivo } from '../../../infraestrutura/processamento/rodada-por-tenant';
import { EnviosGoogle } from './envios-google';
import { ServicoConexaoGoogleCalendar } from './servico-conexao-google-calendar';
import { ServicoGoogleCalendar } from './servico-google-calendar';

const LIMITE_POR_RODADA = 20;

/** CV-04 fatia 4b: envia ao Google o que a tentativa na hora não conseguiu, e reabre o que esperava a reconexão. */
@Injectable()
export class ProcessadorEnviosGoogle {
  private readonly logger = new Logger(ProcessadorEnviosGoogle.name);
  private readonly envios: EnviosGoogle;

  constructor(
    private readonly fonteDados: DataSource,
    executorTenant: ExecutorTenant,
    google: ServicoGoogleCalendar,
    conexoes: ServicoConexaoGoogleCalendar
  ) {
    this.envios = new EnviosGoogle(executorTenant, google, conexoes);
  }

  @Cron('45 * * * * *')
  async processarPendentes(): Promise<void> {
    await executarPorTenantAtivo(this.fonteDados, this.logger, 'Envios ao Google Agenda', (tenantId) => this.processarTenant(tenantId),
      { timeoutMs: 120_000, logSemIdentificacao: true });
  }

  async processarTenant(tenantId: string): Promise<void> {
    await this.envios.reabrirBloqueados(tenantId);
    for (let i = 0; i < LIMITE_POR_RODADA && (await this.envios.enviarUm(tenantId)); i += 1);
  }
}
