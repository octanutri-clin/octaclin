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

/**
 * Um relógio só, o do Redis, para contar, apagar e ler: o de uma instância pode estar adiantado, atrasado ou pausar no meio
 * (R4-763-05 e 06). Tudo em hora cheia, para cada falha entrar na contagem de uma hora já encerrada.
 *
 * Política de retenção v1, §4: cache até 24 horas. O corte cai entre 22 e 23 horas atrás; com a rodada de hora em hora, nada
 * passa de 24.
 */
const RELOGIO = `
local HORA = 3600000
local agora = tonumber(redis.call('TIME')[1]) * 1000
local estaHora = agora - agora % HORA
local corte = estaHora - 22 * HORA
local inicio = estaHora - ${DIAS_NO_PAINEL} * 24 * HORA
local function texto(n) return string.format('%.0f', n) end`;

/**
 * Guarda quantas falhas houve em cada hora, antes de a tarefa sair, e corta os eventos antigos. Devolve o corte, que é o
 * mesmo da remoção. `ate` é o que já foi contado: repetir o comando, na mesma instância ou em outra, não soma de novo
 * (R4-763-04). Vale a hora da falha, não a da remoção (R4-763-03). O BullMQ só expõe o corte de eventos por quantidade.
 *
 * O BullMQ grava a hora do encerramento com o relógio do worker. Se ele estiver adiantado, a tarefa aparece no futuro e
 * passa a valer a hora desta rodada (R4-763-07). Encerrada depois da rodada anterior e datada até esta, ela sai na rodada de
 * 24 horas depois da anterior: menos de 24 horas, seja qual for o adiantamento.
 * KEYS: falhas da fila, contagem, eventos, concluídas.
 */
const REGISTRAR = `${RELOGIO}
for _, conjunto in ipairs({ KEYS[1], KEYS[4] }) do
  for _, id in ipairs(redis.call('ZRANGEBYSCORE', conjunto, '(' .. texto(agora), '+inf')) do
    redis.call('ZADD', conjunto, texto(agora), id)
  end
end
local ate = tonumber(redis.call('HGET', KEYS[2], 'ate') or 0)
-- O relógio do Redis pode voltar ao trocar de servidor: o que já foi contado não se conta de novo.
if corte > ate then
  local falhas = redis.call('ZRANGEBYSCORE', KEYS[1], texto(ate), '(' .. texto(corte), 'WITHSCORES')
  for i = 2, #falhas, 2 do
    local quando = tonumber(falhas[i])
    redis.call('HINCRBY', KEYS[2], texto(quando - quando % HORA), 1)
  end
  redis.call('HSET', KEYS[2], 'ate', texto(corte))
end
for _, hora in ipairs(redis.call('HKEYS', KEYS[2])) do
  if hora ~= 'ate' and tonumber(hora) < inicio then redis.call('HDEL', KEYS[2], hora) end
end
redis.call('EXPIRE', KEYS[2], ${(DIAS_NO_PAINEL + 1) * 24 * 60 * 60})
redis.call('XTRIM', KEYS[3], 'MINID', texto(corte))
return texto(corte)`;

/** As já contadas, pela contagem; as outras, pela fila. KEYS: falhas da fila, contagem. */
const CONTAR = `${RELOGIO}
local guardado = redis.call('HGETALL', KEYS[2])
local ate, total = 0, 0
for i = 1, #guardado, 2 do
  if guardado[i] == 'ate' then ate = tonumber(guardado[i + 1])
  elseif tonumber(guardado[i]) >= inicio then total = total + tonumber(guardado[i + 1]) end
end
return total + redis.call('ZCOUNT', KEYS[1], texto(math.max(ate, inicio)), '+inf')`;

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
        redis.defineCommand('registrarFalhasEncerradas', { numberOfKeys: 4, lua: REGISTRAR });
        const corte = Number(await redis.runCommand('registrarFalhasEncerradas', [
          fila.toKey('failed'), fila.toKey(CONTAGEM), fila.toKey('events'), fila.toKey('completed')
        ]));
        for (const estado of ['completed', 'failed'] as const) {
          let removidas: number;
          do {
            // Corte absoluto, o mesmo já contado: o `Queue.clean` refaz a conta com o relógio desta instância. É inclusivo.
            removidas = (await backend.cleanJobsByState(estado, corte - 1, LOTE)).length;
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
