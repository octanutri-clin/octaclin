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

    return comConexaoCancelavel(this.fonteDados, sinal, transacao);
  }
}

/**
 * `sinal` limita tudo, inclusive a espera por uma conexão livre (R4-781-04). Ao disparar, descarta a conexão em uso (R4-759-08); a
 * que ainda não tinha chegado volta para o conjunto quando chegar.
 */
export async function comConexaoCancelavel<T>(fonteDados: DataSource, sinal: AbortSignal, operacao: (gerenciador: EntityManager) => Promise<T>): Promise<T> {
  sinal.throwIfAborted();
  const conexao = fonteDados.createQueryRunner();
  const aberta = conexao.connect() as Promise<{ end(): Promise<void> }>;
  let desistir: () => void = () => undefined;
  const desistiu = new Promise<never>((_, rejeitar) => { desistir = () => rejeitar(sinal.reason); });
  sinal.addEventListener('abort', desistir, { once: true });
  let cliente: { end(): Promise<void> };
  try {
    cliente = await Promise.race([aberta, desistiu]);
  } catch (erro) {
    void aberta.catch(() => undefined).then(() => conexao.release()).catch(() => undefined);
    throw erro;
  } finally {
    sinal.removeEventListener('abort', desistir);
  }
  // `end` do driver derruba o soquete quando há consulta em curso, em vez de esperar por ela.
  const descartar = () => { void cliente.end().catch(() => undefined); };
  try {
    sinal.throwIfAborted();
    sinal.addEventListener('abort', descartar, { once: true });
    return await operacao(conexao.manager);
  } finally {
    sinal.removeEventListener('abort', descartar);
    await conexao.release();
  }
}
