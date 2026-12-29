import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource, IsNull, LessThan, Raw } from 'typeorm';
import { ServicoArmazenamentoObjetos } from '../../../infraestrutura/armazenamento/servico-armazenamento-objetos';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { OutboxEventoOrm } from '../../../infraestrutura/outbox/outbox-evento.orm';
import { descreverErroSemConteudo, executarPorTenantAtivo } from '../../../infraestrutura/processamento/rodada-por-tenant';
import { ArquivoMidiaOrm } from '../infraestrutura/arquivo-midia.orm';

/** Uma linha por tentativa de confirmar anexo, gravada antes da cópia para `confirmados/` (R4-742-02). */
export const EVENTO_CONFERIR_COPIA = 'midia.copia.conferir';
/** Bem acima do tempo de uma confirmação e abaixo do alerta operacional de 15 minutos. */
const ESPERA_CONFERENCIA_MS = 10 * 60_000;
const ESPERA_NOVA_TENTATIVA_MS = 60 * 60_000;
/**
 * R4-742-07: uma escrita que o cliente deu por perdida ainda pode ser concluída pelo storage depois de uma remoção
 * bem-sucedida. A tentativa não publicada é conferida de novo até esta idade, muito acima do tempo de uma cópia.
 */
export const HORIZONTE_ESCRITA_TARDIA_MS = 24 * 60 * 60_000;
/** Depois do horizonte, a tentativa ainda espera a próxima repetição, a rodada e a vez dela no lote (R4-781-09). */
export const ATRASO_COPIA_MS = HORIZONTE_ESCRITA_TARDIA_MS + 2 * ESPERA_NOVA_TENTATIVA_MS;
const LIMITE_POR_RODADA = 20;

/** `payload.origem` da cópia que a rotina da ficha eliminada achou no storage. A tentativa de confirmação não tem origem. */
export const ORIGEM_FICHA_ELIMINADA = 'ficha_eliminada';
/** Filtro de `payload` que deixa essas cópias de fora. */
export const semOrigemFichaEliminada = () => Raw((coluna) => `${coluna} ->> 'origem' is distinct from '${ORIGEM_FICHA_ELIMINADA}'`);

/**
 * R4-781-05: desligada por padrão. Só `OCTACLIN_EXCLUSAO_ANEXOS_HABILITADA=true` liga, depois de conferir no provedor a regra
 * que elimina as versões ocultas: sem ela, o arquivo apagado continua recuperável. Vale também para as cópias que ela enfileirou.
 */
export const exclusaoAnexosHabilitada = (): boolean => process.env.OCTACLIN_EXCLUSAO_ANEXOS_HABILITADA === 'true';

/**
 * R4-742-02: remove a cópia de uma tentativa que não foi publicada quando a própria requisição não conseguiu
 * comprovar a remoção (storage fora, processo encerrado, resultado incerto).
 *
 * `pendente` pertence à requisição; reivindicada (`processando`), a tentativa não pode mais ser publicada, porque a
 * confirmação só grava se encerrar a linha ainda `pendente`, na mesma transação. Por isso ela nunca volta a `pendente`,
 * nem pelo reprocesso de Operações (R4-742-09): `processando` com `reivindicadoEm` nulo é "conferir já".
 */
@Injectable()
export class ProcessadorCopiasAnexo {
  private readonly logger = new Logger(ProcessadorCopiasAnexo.name);

  constructor(
    private readonly fonteDados: DataSource,
    private readonly executorTenant: ExecutorTenant,
    private readonly armazenamento: ServicoArmazenamentoObjetos
  ) {}

  /** R4-781-03: clínica suspensa também entra. A cópia não publicada é resto de uma requisição, e ninguém mais a encontra. */
  @Cron('0 */5 * * * *')
  async conferirPendentes(): Promise<void> {
    try {
      await executarPorTenantAtivo(this.fonteDados, this.logger, 'Copias de anexos', (tenantId) => this.processarTenant(tenantId),
        { timeoutMs: 60_000, incluirInativos: true, logSemIdentificacao: true });
    } catch (erro) {
      this.logger.error(`Copias de anexos: rodada interrompida (${descreverErroSemConteudo(erro)}).`);
    }
  }

  async processarTenant(tenantId: string, agora = new Date()): Promise<void> {
    const parada = new Date(agora.getTime() - ESPERA_CONFERENCIA_MS);
    const ultimaConferencia = LessThan(new Date(agora.getTime() - ESPERA_NOVA_TENTATIVA_MS));
    const reivindicados = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repositorio = gerenciador.getRepository(OutboxEventoOrm);
      const filtro = {
        tenantId, tipo: EVENTO_CONFERIR_COPIA,
        ...(!exclusaoAnexosHabilitada() && { payload: semOrigemFichaEliminada() })
      };
      const eventos = await repositorio.find({
        where: [
          { ...filtro, status: 'pendente', criadoEm: LessThan(parada) },
          { ...filtro, status: 'processando', reivindicadoEm: IsNull() },
          { ...filtro, status: 'processando', reivindicadoEm: ultimaConferencia },
          { ...filtro, status: 'falhou', reivindicadoEm: ultimaConferencia }
        ],
        // Quem nunca foi conferido vem antes: as repetições não ocupam o limite dos novos.
        order: { reivindicadoEm: { direction: 'ASC', nulls: 'FIRST' }, criadoEm: 'ASC' },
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
    let concluido = true;
    if (typeof bucket !== 'string' || typeof chaveObjeto !== 'string' || !chaveObjeto.startsWith(`confirmados/${tenantId}/`)) {
      erro = 'payload_invalido';
    } else {
      const publicada = await this.executorTenant.executar(tenantId, (gerenciador) =>
        gerenciador.getRepository(ArquivoMidiaOrm).exists({ where: { tenantId, bucket, chaveObjeto } })
      );
      if (!publicada) {
        await this.armazenamento.excluirTodasAsVersoes(bucket, chaveObjeto).catch(() => { erro = 'exclusao_nao_confirmada'; });
        concluido = agora.getTime() - evento.criadoEm.getTime() >= HORIZONTE_ESCRITA_TARDIA_MS;
      }
    }
    // O aviso não leva a chave: ela contém os identificadores da ficha e do anexo.
    if (erro) this.logger.warn(`Copia de anexo nao conferida (${erro}).`);
    await this.executorTenant.executar(tenantId, (gerenciador) => gerenciador.getRepository(OutboxEventoOrm).update(
      // R4-742-11: só a reivindicação desta rodada conclui; outra pode ter assumido depois de uma hora.
      { id: evento.id, tenantId, status: 'processando', reivindicadoEm: agora },
      erro ? { status: 'falhou', erro }
        : concluido ? { status: 'processado', processadoEm: agora, erro: null as never } : { erro: null as never }
    ));
  }
}
