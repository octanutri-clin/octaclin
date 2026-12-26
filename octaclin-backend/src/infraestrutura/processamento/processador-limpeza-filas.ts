import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Queue } from 'bullmq';
import { FILA_SINCRONIZACAO_GOOGLE } from '../../modulos/agenda/aplicacao/servico-sincronizacao-google-calendar';
import { FILA_AUTOMACOES } from '../../modulos/automacoes/aplicacao/servico-automacoes';
import { redisConfigurado } from '../../modulos/comunicacoes/aplicacao/configuracao-redis';
import { FILA_NOTIFICACOES } from '../../modulos/comunicacoes/aplicacao/servico-comunicacoes';

const HORA_MS = 60 * 60 * 1000;
const DIA_MS = 24 * HORA_MS;
/** Política de retenção v1, §4: cache até 24 horas. A rodada é de hora em hora, então 23 aqui dão no máximo 24. */
const PRAZO_MS = 23 * HORA_MS;
const LOTE = 1000;
/** Falha de até 7 dias no painel de Operações: até 1 dia como tarefa e mais 6 só como número. */
const DIAS_CONTAGEM = 6;

/**
 * Soma as falhas removidas no número do dia e corta os eventos antigos. Em Lua porque o cliente do BullMQ só expõe o corte
 * por quantidade, e para o número nunca ficar sem prazo. KEYS: eventos, número do dia. ARGV: falhas, prazo (s), corte (ms).
 */
const FECHAR_RODADA = `
redis.call('INCRBY', KEYS[2], ARGV[1])
redis.call('EXPIRE', KEYS[2], ARGV[2])
return redis.call('XTRIM', KEYS[1], 'MINID', ARGV[3])`;

const chaveDoDia = (fila: Queue, quando: number) => fila.toKey(`falhas-removidas:${new Date(quando).toISOString().slice(0, 10)}`);

/** R4-763-01: quantas falhas já saíram da fila nos últimos dias. Só o número: o conteúdo da tarefa não fica. */
export async function contarFalhasRemovidas(fila: Queue): Promise<number> {
  const redis = await fila.getBackend().client;
  const dias = await Promise.all(Array.from({ length: DIAS_CONTAGEM }, (_, dia) => redis.get(chaveDoDia(fila, Date.now() - dia * DIA_MS))));
  return dias.reduce((total, valor) => total + Number(valor ?? 0), 0);
}

/** Só contadores: nada identifica clínica, ficha ou tarefa. */
export interface ResultadoLimpezaFilas {
  removidas: number;
  filasComErro: number;
}

/**
 * Tira do Redis a tarefa já encerrada, que leva identificadores e o contexto da automação. O limite por idade do próprio
 * BullMQ só age quando outra tarefa da mesma fila termina: numa fila parada, a última ficaria para sempre.
 *
 * Tarefa removida não reabre efeito. Quem decide é o banco: a mensagem em `falhou` com tentativa no provedor não sai sem
 * autorização, a execução de regra só é reivindicada em `pendente`, e a sincronização do Google é incremental. Tarefa
 * esperando, atrasada ou em andamento não é tocada.
 */
@Injectable()
export class ProcessadorLimpezaFilas {
  private readonly logger = new Logger(ProcessadorLimpezaFilas.name);
  private emAndamento = false;

  constructor(
    @InjectQueue(FILA_NOTIFICACOES) private readonly filaNotificacoes: Queue,
    @InjectQueue(FILA_SINCRONIZACAO_GOOGLE) private readonly filaGoogle: Queue,
    @InjectQueue(FILA_AUTOMACOES) private readonly filaAutomacoes: Queue
  ) {}

  @Cron('0 41 * * * *')
  async executarRodada(): Promise<void> {
    // Sem resposta do Redis o comando espera a reconexão: as rodadas seguintes não se acumulam atrás dele.
    if (!redisConfigurado() || this.emAndamento) return;
    this.emAndamento = true;
    try {
      await this.limpar();
    } finally {
      this.emAndamento = false;
    }
  }

  async limpar(): Promise<ResultadoLimpezaFilas> {
    const resultado: ResultadoLimpezaFilas = { removidas: 0, filasComErro: 0 };
    for (const fila of [this.filaNotificacoes, this.filaGoogle, this.filaAutomacoes]) {
      try {
        let falhas = 0;
        for (const estado of ['completed', 'failed'] as const) {
          let removidas: number;
          do {
            removidas = (await fila.clean(PRAZO_MS, LOTE, estado)).length;
            resultado.removidas += removidas;
            if (estado === 'failed') falhas += removidas;
          } while (removidas === LOTE);
        }
        // R4-763-02: os eventos guardam o identificador e o motivo da falha, e o próprio `clean` acrescenta um por chamada.
        // O BullMQ só corta por quantidade. O id do evento começa pela hora em que ele foi gravado.
        const redis = await fila.getBackend().client;
        redis.defineCommand('fecharRodadaLimpeza', { numberOfKeys: 2, lua: FECHAR_RODADA });
        await redis.runCommand('fecharRodadaLimpeza', [
          fila.toKey('events'), chaveDoDia(fila, Date.now()), falhas, (DIAS_CONTAGEM + 1) * 24 * 60 * 60, Date.now() - PRAZO_MS
        ]);
      } catch {
        resultado.filasComErro += 1;
      }
    }
    // O texto do erro pode trazer o endereço do Redis: só os contadores vão para o log.
    if (resultado.filasComErro) this.logger.error(`Limpeza das filas incompleta (filas com erro: ${resultado.filasComErro}, removidas: ${resultado.removidas}).`);
    else if (resultado.removidas) this.logger.log(`Limpeza das filas concluida (removidas: ${resultado.removidas}).`);
    return resultado;
  }
}
