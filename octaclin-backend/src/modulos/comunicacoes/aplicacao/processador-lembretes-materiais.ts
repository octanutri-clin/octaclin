import { Cron } from '@nestjs/schedule';
import { Injectable, Logger } from '@nestjs/common';
import { DataSource, IsNull, LessThanOrEqual } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { OutboxEventoOrm } from '../../../infraestrutura/outbox/outbox-evento.orm';
import { executarPorItem, executarPorTenantAtivo } from '../../../infraestrutura/processamento/rodada-por-tenant';
import { EnvioMaterialPacienteOrm } from '../../materiais/infraestrutura/envio-material-paciente.orm';
import { pacienteComFichaAceitaEscrita, travarFichaEmWorker } from '../../pacientes/aplicacao/ficha-em-worker';
import { INTERVALO_LEMBRETE_MATERIAL_MS } from '../../materiais/dominio/lembrete-material';

const LIMITE_ENVIO_POR_TENANT = 100;

@Injectable()
export class ProcessadorLembretesMateriais {
  private readonly logger = new Logger(ProcessadorLembretesMateriais.name);

  constructor(
    private readonly fonteDados: DataSource,
    private readonly executorTenant: ExecutorTenant
  ) {}

  @Cron('0 * * * * *')
  async agendarPendentes(): Promise<void> {
    const agora = new Date();
    await executarPorTenantAtivo(
      this.fonteDados,
      this.logger,
      'Lembretes de materiais',
      async (tenantId) => {
        const vencidos = () => ({ tenantId, status: 'enviado' as const, visualizadoEm: IsNull(), proximoLembreteEm: LessThanOrEqual(agora) });
        const candidatos = await this.executorTenant.executar(tenantId, (gerenciador) =>
          gerenciador.getRepository(EnvioMaterialPacienteOrm).find({
            select: { id: true, pacienteId: true },
            where: { ...vencidos(), pacienteId: pacienteComFichaAceitaEscrita(tenantId) },
            order: { proximoLembreteEm: 'ASC' },
            take: LIMITE_ENVIO_POR_TENANT
          })
        );
        // R4-741-02: ficha antes do envio, uma transação curta por candidato. A busca acima não reserva nada: ficha e
        // envio são relidos sob lock na mesma transação que adia o prazo e grava a saída.
        // R4-741-08: o candidato que falha sofre rollback sozinho e volta na próxima rodada; os demais seguem.
        await executarPorItem(this.logger, 'Lembretes de materiais', candidatos, ({ id, pacienteId }) =>
          this.executorTenant.executar(tenantId, async (gerenciador) => {
            if (!(await travarFichaEmWorker(gerenciador, tenantId, pacienteId))) return;
            const repositorioEnvios = gerenciador.getRepository(EnvioMaterialPacienteOrm);
            const envio = await repositorioEnvios.findOne({
              where: { ...vencidos(), id, pacienteId },
              lock: { mode: 'pessimistic_write', onLocked: 'skip_locked' }
            });
            if (!envio?.proximoLembreteEm) return;
            const chaveIdempotencia = `material-nao-visualizado:${envio.id}:${envio.proximoLembreteEm.getTime()}`;
            envio.proximoLembreteEm = new Date(agora.getTime() + INTERVALO_LEMBRETE_MATERIAL_MS);
            await repositorioEnvios.save(envio);
            const repositorioOutbox = gerenciador.getRepository(OutboxEventoOrm);
            await repositorioOutbox.save(repositorioOutbox.create({
              tenantId,
              tipo: 'material.nao_visualizado.lembrete',
              status: 'pendente',
              payload: { envioId: envio.id, chaveIdempotencia }
            }));
          })
        );
      },
      { timeoutMs: 25_000 }
    );
  }
}
