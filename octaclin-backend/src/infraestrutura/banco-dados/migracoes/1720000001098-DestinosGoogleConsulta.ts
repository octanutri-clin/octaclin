import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * R4-779-01, 04, 05, 07, 10 e 11.
 * - `google_destinos`: em quais agendas do Google o evento desta consulta ainda pode estar. A agenda entra sob o lock da
 *   consulta, antes do envio da criação, e sai quando o próprio Google prova ali que o evento não existe mais. Cada item é um hash que só serve
 *   para comparar dentro da mesma consulta: não identifica a conta. `desconhecida` diz que falta um pedaço da história.
 *   `{}`: nenhuma. Nulo: a consulta é anterior a esta migration, e ninguém sabe.
 * - `google_destinos_seq`: número da última escrita feita por uma versão que registra destinos. Diferente de
 *   `google_escrita_seq`: uma versão anterior escreveu depois, e a lista não prova nada.
 * - `google_vinculo_registrado`: o vínculo atual foi gravado por uma versão que põe a agenda dele na lista. Nulo com vínculo: uma
 *   versão anterior o gravou, e a lista não prova nada.
 * - `google_visto_ativo`: número, da sequência `google_observacoes_seq`, da última vez em que o Google mostrou o evento ativo. A
 *   confirmação de exclusão só vale se a conferência começou depois dele. A sequência é um contador sem nenhum dado, e o uso é
 *   liberado a todos para não depender do nome da role da aplicação em cada ambiente.
 * - `agenda_remocoes_google.conexao_vista`: sha256 da credencial cifrada que a tentativa leu, ou da configuração da agenda
 *   compartilhada. Toda reconexão grava uma cifra nova.
 * - `agenda_remocoes_google.bloqueio`: identifica cada bloqueio. A conferência à mão vale só para o que a pessoa leu (fatia 3c).
 * Só colunas que aceitam nulo, sem valor inicial: nenhuma linha é reescrita, e uma leitura já aberta continua vendo as consultas.
 * Precisa estar aplicada antes do deploy: a agenda grava as colunas ao criar a consulta. Na volta do código, fica.
 * @aplicacao fora-de-banda
 */
export class DestinosGoogleConsulta1720000001098 implements MigrationInterface {
  name = 'DestinosGoogleConsulta1720000001098';

  async up(q: QueryRunner): Promise<void> {
    await q.query('alter table agenda_consultas add column google_destinos text[], add column google_destinos_seq bigint, add column google_vinculo_registrado boolean, add column google_visto_ativo bigint');
    await q.query('create sequence google_observacoes_seq as bigint');
    await q.query('grant usage on sequence google_observacoes_seq to public');
    await q.query('alter table agenda_remocoes_google add column conexao_vista bytea, add column bloqueio uuid');
  }

  /**
   * Só volta antes do primeiro uso: apagar destinos gravados perderia a única informação de onde os eventos estão. Na volta do
   * código, as colunas ficam (R4-779-07).
   */
  async down(q: QueryRunner): Promise<void> {
    if (!q.isTransactionActive) throw new Error('Rollback recusado: execute em transacao.');
    // Se a role não puder ver todas as clínicas, a consulta falha em vez de responder "vazio".
    await q.query('set local row_security = off');
    await q.query('lock table agenda_consultas, agenda_remocoes_google in access exclusive mode');
    const linhas: Array<{ existe: boolean }> = await q.query('select exists(select 1 from agenda_consultas where google_destinos is not null) as existe');
    if (linhas[0]?.existe !== false) throw new Error('Rollback recusado: ha destinos do Google gravados.');
    await q.query('alter table agenda_remocoes_google drop column bloqueio, drop column conexao_vista');
    await q.query('alter table agenda_consultas drop column google_visto_ativo, drop column google_vinculo_registrado, drop column google_destinos_seq, drop column google_destinos');
    await q.query('drop sequence google_observacoes_seq');
  }
}
