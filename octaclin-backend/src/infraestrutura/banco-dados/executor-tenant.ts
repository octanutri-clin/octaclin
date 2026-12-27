import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';

@Injectable()
export class ExecutorTenant {
  constructor(private readonly fonteDados: DataSource) {}

  /**
   * `sinal`: ao disparar, descarta a conexão, mesmo que ela esteja esperando uma resposta que não chega (R4-759-08).
   * A promessa só termina depois disso; o servidor desfaz a transação. Conexão descartada não volta para o conjunto.
   */
  async executar<T>(
    tenantId: string,
    operacao: (gerenciador: EntityManager) => Promise<T>,
    isolamento?: 'REPEATABLE READ',
    sinal?: AbortSignal
  ): Promise<T> {
    const noTenant = async (gerenciador: EntityManager) => {
      await gerenciador.query("select set_config('app.tenant_id', $1, true)", [tenantId]);
      return operacao(gerenciador);
    };
    const transacao = (gerenciador: EntityManager) =>
      isolamento ? gerenciador.transaction(isolamento, noTenant) : gerenciador.transaction(noTenant);
    if (!sinal) return transacao(this.fonteDados.manager);

    sinal.throwIfAborted();
    const conexao = this.fonteDados.createQueryRunner();
    // `end` do driver derruba o soquete quando há consulta em curso, em vez de esperar por ela.
    const descartar = () => { void (cliente as { end(): Promise<void> }).end().catch(() => undefined); };
    let cliente: unknown;
    try {
      cliente = await conexao.connect();
      sinal.throwIfAborted();
      sinal.addEventListener('abort', descartar, { once: true });
      return await transacao(conexao.manager);
    } finally {
      sinal.removeEventListener('abort', descartar);
      await conexao.release();
    }
  }
}
