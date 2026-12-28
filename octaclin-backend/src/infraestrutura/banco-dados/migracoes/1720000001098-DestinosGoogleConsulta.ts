import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * R4-779-01, 04, 05 e 07.
 * - `google_destinos`: em quais agendas do Google a criação do evento desta consulta foi enviada. Gravado sob o lock da
 *   consulta, antes do envio. Cada item é um hash que só serve para comparar dentro da mesma consulta: não identifica a conta.
 *   `{}`: nada enviado. O item `desconhecida` diz que falta um pedaço da história.
 * - `google_destinos_seq`: número da última escrita feita por uma versão que registra destinos. Diferente de
 *   `google_escrita_seq`: uma versão anterior escreveu depois, e a lista não prova nada.
 *   Negativo: a consulta já existia aqui, com a última escrita respondida, e o número é o dela. Só vale enquanto ninguém
 *   escrever de novo. É o único registro de que uma confirmação é anterior a esta migration (R4-779-01).
 * - `agenda_remocoes_google.conexao_vista`: a conexão do profissional que a rotina usou ao bloquear a tarefa.
 * Aditiva. Precisa estar aplicada antes do deploy: a agenda grava as colunas ao criar a consulta. Na volta do código, fica.
 * @aplicacao fora-de-banda
 */
export class DestinosGoogleConsulta1720000001098 implements MigrationInterface {
  name = 'DestinosGoogleConsulta1720000001098';

  async up(q: QueryRunner): Promise<void> {
    await q.query('alter table agenda_consultas add column google_destinos text[], add column google_destinos_seq bigint');
    // Troca de tipo em vez de UPDATE: a RLS forçada recusa o UPDATE do owner, e esta forma reescreve toda linha.
    await q.query(`alter table agenda_consultas alter column google_destinos_seq type bigint
      using case when google_escrita_seq > 0 and google_escrita_seq = google_resumo_seq then -google_escrita_seq end`);
    await q.query('alter table agenda_remocoes_google add column conexao_vista timestamptz');
  }

  /**
   * Só volta antes do primeiro uso. Com destinos gravados, apagar e reaplicar trocaria "enviado para a conta A" por "confirmado
   * antes da 1098", e a rotina poderia concluir na conta errada. Na volta do código, as colunas ficam (R4-779-07).
   */
  async down(q: QueryRunner): Promise<void> {
    if (!q.isTransactionActive) throw new Error('Rollback recusado: execute em transacao.');
    // Se a role não puder ver todas as clínicas, a consulta falha em vez de responder "vazio".
    await q.query('set local row_security = off');
    await q.query('lock table agenda_consultas, agenda_remocoes_google in access exclusive mode');
    const linhas: Array<{ existe: boolean }> = await q.query('select exists(select 1 from agenda_consultas where google_destinos is not null) as existe');
    if (linhas[0]?.existe !== false) throw new Error('Rollback recusado: ha destinos do Google gravados.');
    await q.query('alter table agenda_remocoes_google drop column conexao_vista');
    await q.query('alter table agenda_consultas drop column google_destinos_seq, drop column google_destinos');
  }
}
