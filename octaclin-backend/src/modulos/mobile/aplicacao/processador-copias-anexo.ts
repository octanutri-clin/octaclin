import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource, LessThan } from 'typeorm';
import { ServicoArmazenamentoObjetos } from '../../../infraestrutura/armazenamento/servico-armazenamento-objetos';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { OutboxEventoOrm } from '../../../infraestrutura/outbox/outbox-evento.orm';
import { executarPorTenantAtivo } from '../../../infraestrutura/processamento/rodada-por-tenant';
import { ArquivoMidiaOrm } from '../infraestrutura/arquivo-midia.orm';

/** Uma linha por tentativa de confirmar anexo, gravada antes da cópia para `confirmados/` (R4-742-02). */
export const EVENTO_CONFERIR_COPIA = 'midia.copia.conferir';
/** Bem acima do tempo de uma confirmação e abaixo do alerta operacional de 15 minutos. */
const ESPERA_CONFERENCIA_MS = 10 * 60_000;
const ESPERA_NOVA_TENTATIVA_MS = 60 * 60_000;
const LIMITE_POR_RODADA = 20;

/**
 * R4-742-02: remove a cópia de uma tentativa que não foi publicada quando a própria requisição não conseguiu
 * comprovar a remoção (storage fora, processo encerrado, resultado incerto).
 *
 * `pendente` pertence à requisição; reivindicada (`processando`), a tentativa não pode mais ser publicada, porque a
 * confirmação só grava se encerrar a linha ainda `pendente`, na mesma transação.
 */
@Injectable()
export class ProcessadorCopiasAnexo {
  private readonly logger = new Logger(ProcessadorCopiasAnexo.name);

  constructor(
    private readonly fonteDados: DataSource,
    private readonly executorTenant: ExecutorTenant,
    private readonly armazenamento: ServicoArmazenamentoObjetos
  ) {}

  @Cron('0 */5 * * * *')
  async conferirPendentes(): Promise<void> {
    await executarPorTenantAtivo(this.fonteDados, this.logger, 'Copias de anexos', (tenantId) => this.processarTenant(tenantId), { timeoutMs: 60_000 });
  }

  async processarTenant(tenantId: string, agora = new Date()): Promise<void> {
    const parada = new Date(agora.getTime() - ESPERA_CONFERENCIA_MS);
    const reivindicados = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repositorio = gerenciador.getRepository(OutboxEventoOrm);
      const filtro = { tenantId, tipo: EVENTO_CONFERIR_COPIA };
      const eventos = await repositorio.find({
        where: [
          { ...filtro, status: 'pendente', criadoEm: LessThan(parada) },
          { ...filtro, status: 'processando', reivindicadoEm: LessThan(parada) },
          { ...filtro, status: 'falhou', reivindicadoEm: LessThan(new Date(agora.getTime() - ESPERA_NOVA_TENTATIVA_MS)) }
        ],
        order: { criadoEm: 'ASC' },
        take: LIMITE_POR_RODADA,
        lock: { mode: 'pessimistic_write', onLocked: 'skip_locked' }
      });
      for (const evento of eventos) Object.assign(evento, { status: 'processando', reivindicadoEm: agora, tentativas: evento.tentativas + 1 });
      return repositorio.save(eventos);
    });
    for (const evento of reivindicados) await this.conferir(tenantId, evento, agora);
  }

  private async conferir(tenantId: string, evento: OutboxEventoOrm, agora: Date): Promise<void> {
    const { bucket, chaveObjeto } = evento.payload as { bucket?: unknown; chaveObjeto?: unknown };
    let erro: string | undefined;
    if (typeof bucket !== 'string' || typeof chaveObjeto !== 'string' || !chaveObjeto.startsWith(`confirmados/${tenantId}/`)) {
      erro = 'payload_invalido';
    } else {
      const publicada = await this.executorTenant.executar(tenantId, (gerenciador) =>
        gerenciador.getRepository(ArquivoMidiaOrm).exists({ where: { tenantId, bucket, chaveObjeto } })
      );
      if (!publicada) {
        await this.armazenamento.excluirObjetoVerificado(bucket, chaveObjeto).catch(() => { erro = 'exclusao_nao_confirmada'; });
      }
    }
    // O aviso não leva a chave: ela contém os identificadores da ficha e do anexo.
    if (erro) this.logger.warn(`Copia de anexo nao conferida (${erro}).`);
    await this.executorTenant.executar(tenantId, (gerenciador) => gerenciador.getRepository(OutboxEventoOrm).update(
      { id: evento.id, tenantId, status: 'processando' },
      erro ? { status: 'falhou', erro } : { status: 'processado', processadoEm: agora, erro: null as never }
    ));
  }
}
