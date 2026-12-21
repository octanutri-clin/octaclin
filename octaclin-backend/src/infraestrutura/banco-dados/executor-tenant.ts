import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';

@Injectable()
export class ExecutorTenant {
  constructor(private readonly fonteDados: DataSource) {}

  async executar<T>(
    tenantId: string,
    operacao: (gerenciador: EntityManager) => Promise<T>,
    isolamento?: 'REPEATABLE READ'
  ): Promise<T> {
    const noTenant = async (gerenciador: EntityManager) => {
      await gerenciador.query("select set_config('app.tenant_id', $1, true)", [tenantId]);
      return operacao(gerenciador);
    };
    return isolamento ? this.fonteDados.transaction(isolamento, noTenant) : this.fonteDados.transaction(noTenant);
  }
}
