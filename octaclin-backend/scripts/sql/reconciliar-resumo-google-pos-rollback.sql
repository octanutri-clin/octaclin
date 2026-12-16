-- R4-709-22: reconciliação do resumo Google depois de um rollback de código da PR #709 (R4-691-43).
--
-- Quando usar: SOMENTE ao voltar a esta versão depois de ter rodado, em produção ou staging, a versão anterior do
-- código (que grava o resumo Google apenas em notificacoes/payload). Rodar ANTES do novo deploy desta versão.
-- Fora desse caso, não rodar.
--
-- Como rodar (fora de banda, pelo procedimento de migrations do runbook):
--   * papel de manutenção que enxergue todos os tenants (superusuário ou BYPASSRLS): agenda_consultas tem FORCE RLS
--     e, sem esse papel, o UPDATE não alcança nenhuma linha;
--   * dentro de uma transação, conferindo o número de linhas antes do COMMIT;
--   * inicio_rollback = instante (timestamptz) em que a versão anterior entrou no ar, por exemplo:
--       psql -v inicio_rollback='2026-12-20 14:00:00-03' -f reconciliar-resumo-google-pos-rollback.sql
--
-- O que faz: nas consultas que já tinham resumo numerado (google_resumo_seq > 0) e foram alteradas desde o início do
-- rollback, copia para a coluna o resumo que a versão anterior mostrava (notificacoes.googleCalendar, senão
-- payload.googleCalendar, sem metadados internos). Não mexe no número nem no contador: a próxima escrita Google
-- desta versão aloca número maior e substitui o resumo normalmente. Idempotente.
UPDATE agenda_consultas AS c
   SET google_resumo = fonte.resumo,
       atualizado_em = now()
  FROM (
    SELECT id,
           COALESCE(notificacoes -> 'googleCalendar', payload -> 'googleCalendar') - 'ordemEscrita' - 'criadoAgora' AS resumo
      FROM agenda_consultas
  ) AS fonte
 WHERE fonte.id = c.id
   AND c.google_resumo_seq > 0
   AND jsonb_typeof(fonte.resumo) = 'object'
   AND fonte.resumo IS DISTINCT FROM c.google_resumo
   AND c.atualizado_em >= :'inicio_rollback'::timestamptz;
