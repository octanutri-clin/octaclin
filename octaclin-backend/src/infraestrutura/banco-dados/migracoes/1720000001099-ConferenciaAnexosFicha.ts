import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * CV-04 D10 (R4-781-07): quando os arquivos da ficha eliminada foram comparados com o catálogo. Nulo: ainda não foram.
 * Fica na ficha porque a última linha de `arquivos_midia` pode sair antes da eliminação, com a exclusão de uma série de fotos.
 * Só o SQL da rotina e dos alertas usa a coluna: no ORM ela fica fora das leituras e gravações comuns da ficha.
 * Aditiva. Precisa estar aplicada antes do deploy: a rotina e os alertas de Operações leem a coluna.
 * @aplicacao fora-de-banda
 */
export class ConferenciaAnexosFicha1720000001099 implements MigrationInterface {
  name = 'ConferenciaAnexosFicha1720000001099';

  async up(q: QueryRunner): Promise<void> {
    await q.query('alter table pacientes add column anexos_conferidos_em timestamptz');
  }

  /** Perde só o progresso: aplicada de novo, cada ficha eliminada é conferida outra vez, sem efeito repetido. */
  async down(q: QueryRunner): Promise<void> {
    await q.query('alter table pacientes drop column anexos_conferidos_em');
  }
}
