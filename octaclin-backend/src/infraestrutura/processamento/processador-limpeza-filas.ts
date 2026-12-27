import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Queue } from 'bullmq';
import { FILA_SINCRONIZACAO_GOOGLE } from '../../modulos/agenda/aplicacao/servico-sincronizacao-google-calendar';
import { FILA_AUTOMACOES } from '../../modulos/automacoes/aplicacao/servico-automacoes';
import { redisConfigurado } from '../../modulos/comunicacoes/aplicacao/configuracao-redis';
import { FILA_NOTIFICACOES } from '../../modulos/comunicacoes/aplicacao/servico-comunicacoes';

const DIAS_NO_PAINEL = 7;
const LOTE = 1000;
const CONTAGEM = 'falhas-por-hora';
/** Data que nenhuma tarefa de verdade tem: 1 milissegundo depois de 1970. */
const VENCIDA = 1;

/**
 * Um relógio só, o do Redis, para contar, apagar e ler: o de uma instância pode estar adiantado, atrasado ou pausar no meio
 * (R4-763-05 e 06).
 *
 * Política de retenção v1, §4: cache até 24 horas. O corte cai entre 21 e 22 horas atrás e a rodada é de hora em hora: a
 * tarefa sai em menos de 23, até quando o worker que a encerrou estava adiantado. Sobra 1 hora para atraso da rodada.
 */
const RELOGIO = `
local HORA = 3600000
local relogio = redis.call('TIME')
local agora = tonumber(relogio[1]) * 1000 + math.floor(tonumber(relogio[2]) / 1000)
local estaHora = agora - agora % HORA
local corte = estaHora - 21 * HORA
local inicio = estaHora - ${DIAS_NO_PAINEL} * 24 * HORA
local function texto(n) return string.format('%.0f', n) end`;

/**
 * O que a rodada decide, de uma vez só:
 * 1. Acerta a data de cada tarefa encerrada. O BullMQ grava a do relógio do worker, que pode estar fora de hora (R4-763-07 e
 *    08); o evento do encerramento leva a do Redis, na mesma transação, e vale o último de cada tarefa. O evento só falta se a
 *    fila passou do teto do BullMQ (10 mil) desde a rodada anterior: aí a tarefa datada no futuro sai como vencida.
 * 2. Marca as vencidas, somando as falhas na hora em que ocorreram, não na da remoção (R4-763-03). Marcada não soma de novo,
 *    com comando repetido, rodada interrompida ou outra instância (R4-763-04).
 * 3. Tira da contagem o que passou de 7 dias e corta os eventos antigos: o BullMQ só expõe esse corte por quantidade.
 *
 * A remoção vem em outros comandos e só tira as marcadas: a que terminar no meio, em qualquer relógio, fica para a rodada
 * seguinte (R4-763-09).
 * KEYS: falhas da fila, contagem, eventos, concluídas.
 */
const MARCAR_VENCIDAS = `${RELOGIO}
local conjuntos = { failed = KEYS[1], completed = KEYS[4] }
for _, evento in ipairs(redis.call('XRANGE', KEYS[3], '-', '+')) do
  local campos = evento[2]
  if conjuntos[campos[2]] then
    local quando = math.min(tonumber(string.match(evento[1], '^%d+')), agora)
    redis.call('ZADD', conjuntos[campos[2]], 'XX', texto(quando), campos[4])
  end
end
for estado, conjunto in pairs(conjuntos) do
  for _, id in ipairs(redis.call('ZRANGEBYSCORE', conjunto, '(' .. texto(agora), '+inf')) do
    redis.call('ZADD', conjunto, texto(corte - 1), id)
  end
  local vencidas = redis.call('ZRANGEBYSCORE', conjunto, '(${VENCIDA}', '(' .. texto(corte), 'WITHSCORES')
  for i = 1, #vencidas, 2 do
    local quando = tonumber(vencidas[i + 1])
    if estado == 'failed' then redis.call('HINCRBY', KEYS[2], texto(quando - quando % HORA), 1) end
    redis.call('ZADD', conjunto, ${VENCIDA}, vencidas[i])
  end
end
for _, hora in ipairs(redis.call('HKEYS', KEYS[2])) do
  if tonumber(hora) < inicio then redis.call('HDEL', KEYS[2], hora) end
end
redis.call('EXPIRE', KEYS[2], ${(DIAS_NO_PAINEL + 1) * 24 * 60 * 60})
redis.call('XTRIM', KEYS[3], 'MINID', texto(corte))
return 1`;

/** As já marcadas, pela contagem; as outras, pela fila. KEYS: falhas da fila, contagem. */
const CONTAR = `${RELOGIO}
local guardado = redis.call('HGETALL', KEYS[2])
local total = redis.call('ZCOUNT', KEYS[1], texto(inicio), '+inf')
for i = 1, #guardado, 2 do
  if tonumber(guardado[i]) >= inicio then total = total + tonumber(guardado[i + 1]) end
end
return total`;

/** Falhas dos últimos 7 dias, em horas cheias, na fila ou já removidas dela. Só o número: o conteúdo da tarefa não fica. */
export async function contarFalhasRecentes(fila: Queue): Promise<number> {
  const redis = await fila.getBackend().client;
  redis.defineCommand('contarFalhasRecentes', { numberOfKeys: 2, lua: CONTAR });
  return Number(await redis.runCommand('contarFalhasRecentes', [fila.toKey('failed'), fila.toKey(CONTAGEM)]));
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
        const backend = fila.getBackend();
        const redis = await backend.client;
        redis.defineCommand('marcarVencidas', { numberOfKeys: 4, lua: MARCAR_VENCIDAS });
        await redis.runCommand('marcarVencidas', [
          fila.toKey('failed'), fila.toKey(CONTAGEM), fila.toKey('events'), fila.toKey('completed')
        ]);
        for (const estado of ['completed', 'failed'] as const) {
          let removidas: number;
          do {
            // Só as marcadas: o `Queue.clean` calcularia outro corte, com o relógio desta instância.
            removidas = (await backend.cleanJobsByState(estado, VENCIDA, LOTE)).length;
            resultado.removidas += removidas;
          } while (removidas === LOTE);
        }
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
