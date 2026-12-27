import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Queue } from 'bullmq';
import { FILA_SINCRONIZACAO_GOOGLE } from '../../modulos/agenda/aplicacao/servico-sincronizacao-google-calendar';
import { FILA_AUTOMACOES } from '../../modulos/automacoes/aplicacao/servico-automacoes';
import { redisConfigurado } from '../../modulos/comunicacoes/aplicacao/configuracao-redis';
import { FILA_NOTIFICACOES } from '../../modulos/comunicacoes/aplicacao/servico-comunicacoes';

const HORA_MS = 60 * 60 * 1000;
const DIAS_NO_PAINEL = 7;
const LOTE = 1000;

const inicioDaHora = (instante: number) => Math.floor(instante / HORA_MS) * HORA_MS;
/**
 * Política de retenção v1, §4: cache até 24 horas. O corte cai sempre em hora cheia, entre 22 e 23 horas atrás; com a rodada
 * de hora em hora, nada passa de 24. A hora cheia deixa cada falha entrar na contagem de uma hora já encerrada.
 */
const corteDaRodada = () => inicioDaHora(Date.now()) - 22 * HORA_MS;
const inicioDoPainel = () => inicioDaHora(Date.now()) - DIAS_NO_PAINEL * 24 * HORA_MS;

/**
 * Guarda quantas falhas houve em cada hora, antes de a tarefa sair, e corta os eventos antigos. `ate` é o que já foi contado:
 * repetir o comando, na mesma instância ou em outra, não soma de novo (R4-763-04). Vale a hora da falha, não a da remoção
 * (R4-763-03). Em Lua porque a leitura e a gravação não podem se separar, e o BullMQ só expõe o corte de eventos por quantidade.
 * KEYS: falhas da fila, contagem, eventos. ARGV: início do painel, corte, hora em ms, prazo da contagem em segundos.
 */
const REGISTRAR = `
local ate = tonumber(redis.call('HGET', KEYS[2], 'ate') or 0)
local inicio, corte = tonumber(ARGV[1]), tonumber(ARGV[2])
-- O relógio de outra instância pode estar atrás: o que já foi contado não volta.
if corte > ate then
  local falhas = redis.call('ZRANGEBYSCORE', KEYS[1], string.format('%.0f', ate), '(' .. ARGV[2], 'WITHSCORES')
  for i = 2, #falhas, 2 do
    local quando = tonumber(falhas[i])
    redis.call('HINCRBY', KEYS[2], string.format('%.0f', quando - quando % tonumber(ARGV[3])), 1)
  end
  redis.call('HSET', KEYS[2], 'ate', ARGV[2])
end
for _, hora in ipairs(redis.call('HKEYS', KEYS[2])) do
  if hora ~= 'ate' and tonumber(hora) < inicio then redis.call('HDEL', KEYS[2], hora) end
end
redis.call('EXPIRE', KEYS[2], ARGV[4])
return redis.call('XTRIM', KEYS[3], 'MINID', ARGV[2])`;

/** As já contadas, pela contagem; as outras, pela fila. KEYS: falhas da fila, contagem. ARGV: início do painel. */
const CONTAR = `
local guardado = redis.call('HGETALL', KEYS[2])
local inicio, ate, total = tonumber(ARGV[1]), 0, 0
for i = 1, #guardado, 2 do
  if guardado[i] == 'ate' then ate = tonumber(guardado[i + 1])
  elseif tonumber(guardado[i]) >= inicio then total = total + tonumber(guardado[i + 1]) end
end
return total + redis.call('ZCOUNT', KEYS[1], string.format('%.0f', math.max(ate, inicio)), '+inf')`;

const CONTAGEM = 'falhas-por-hora';

/** Falhas dos últimos 7 dias, em horas cheias, na fila ou já removidas dela. Só o número: o conteúdo da tarefa não fica. */
export async function contarFalhasRecentes(fila: Queue): Promise<number> {
  const redis = await fila.getBackend().client;
  redis.defineCommand('contarFalhasRecentes', { numberOfKeys: 2, lua: CONTAR });
  return Number(await redis.runCommand('contarFalhasRecentes', [fila.toKey('failed'), fila.toKey(CONTAGEM), inicioDoPainel()]));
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
        const corte = corteDaRodada();
        const redis = await fila.getBackend().client;
        redis.defineCommand('registrarFalhasEncerradas', { numberOfKeys: 3, lua: REGISTRAR });
        await redis.runCommand('registrarFalhasEncerradas', [
          fila.toKey('failed'), fila.toKey(CONTAGEM), fila.toKey('events'),
          inicioDoPainel(), corte, HORA_MS, (DIAS_NO_PAINEL + 1) * 24 * 60 * 60
        ]);
        for (const estado of ['completed', 'failed'] as const) {
          let removidas: number;
          do {
            // Um segundo de folga: o `clean` refaz a conta com o relógio dele e não pode passar do que já foi contado.
            removidas = (await fila.clean(Date.now() - corte + 1000, LOTE, estado)).length;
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
