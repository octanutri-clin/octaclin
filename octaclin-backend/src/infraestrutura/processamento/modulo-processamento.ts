import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { chaveManutencao } from '../http/middleware-manutencao';
import { criarConexaoRedis } from '../../modulos/comunicacoes/aplicacao/configuracao-redis';

@Global()
@Module({
  // Em manutencao nenhuma rotina agendada roda, nem as que o papel web mantem.
  imports: [BullModule.forRoot({ connection: criarConexaoRedis() }), ScheduleModule.forRoot({ cronJobs: !chaveManutencao() })],
  exports: [BullModule]
})
export class ModuloProcessamento {}
