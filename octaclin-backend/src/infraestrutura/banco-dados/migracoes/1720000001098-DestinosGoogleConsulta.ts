import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * R4-779-01 e 04: em quais agendas do Google a criação do evento desta consulta foi enviada. Gravado sob o lock da consulta,
 * antes do envio. Cada item é um hash que só serve para comparar dentro da mesma consulta: não identifica a conta.
 * `null`: não se sabe (consulta anterior a esta migration, ou agenda que não foi possível identificar). `{}`: nada enviado.
 * Aditiva. Precisa estar aplicada antes do deploy: a agenda grava a coluna ao criar a consulta.
 * @aplicacao fora-de-banda
 */
export class DestinosGoogleConsulta1720000001098 implements MigrationInterface {
  name = 'DestinosGoogleConsulta1720000001098';

  async up(q: QueryRunner): Promise<void> {
    await q.query('alter table agenda_consultas add column google_destinos text[]');
  }

  /** Sem a coluna, o destino volta a ser desconhecido: a rotina pede conferência em vez de concluir. */
  async down(q: QueryRunner): Promise<void> {
    await q.query('alter table agenda_consultas drop column google_destinos');
  }
}
