-- R4-709-22/26/27/28: volta a esta versão depois de um rollback de código da PR #709 (R4-691-43).
--
-- Quando usar: SOMENTE ao voltar a esta versão depois de ter rodado a versão anterior do código (que grava o resumo
-- Google apenas em notificacoes/payload). Exige a captura feita na entrada do rollback
-- (capturar-resumo-google-pre-rollback.sql); sem ela, falha. Fora desse caso, não rodar.
--
-- Ordem obrigatória (ponto de corte, R4-709-27):
--   1. pare as requisições e os workers da versão anterior (nenhum escritor legado ativo daqui em diante);
--   2. com o papel de manutenção que enxerga todos os tenants (superusuário ou BYPASSRLS), em sessão interativa:
--        psql ... -v ON_ERROR_STOP=1
--        \i reconciliar-resumo-google-pos-rollback.sql
--      confira os dois números e só então digite COMMIT; (ou ROLLBACK;);
--   3. faça o deploy desta versão e libere o tráfego;
--   4. depois de conferir a Agenda, remova a captura: DROP TABLE manutencao_r4_709_resumo_google_pre_rollback;
-- Uma escrita da versão anterior depois do passo 2 não entra na coluna: por isso o passo 1 vem antes.
-- Falha fechada (R4-709-28): com papel sem visibilidade global, `row_security = off` faz o PostgreSQL recusar a
-- leitura em vez de reconciliar só um tenant.
--
-- O que faz (R4-709-26): só consultas cujo resumo legado MUDOU desde a captura (a versão anterior gravou um resultado
-- Google no período) têm a coluna substituída por esse resumo. Mudança alheia ao Google (confirmação, lembrete) não
-- conta, e um JSON antigo que já estava diferente da coluna na entrada do rollback não é promovido. "Evento ausente"
-- em consulta com vínculo não é copiado: fica contado em mantidas_para_conferir (reprocesse pela Agenda depois do
-- deploy). Não mexe no número nem no contador: a próxima escrita desta versão aloca número maior. Idempotente.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL row_security = off;
WITH candidatas AS (
  SELECT c.id,
         COALESCE(c.notificacoes -> 'googleCalendar', c.payload -> 'googleCalendar')
           - 'ordemEscrita' - 'criadoAgora' - 'conteudoDivergente' AS resumo,
         c.google_event_id IS NOT NULL AS com_vinculo
    FROM agenda_consultas AS c
    JOIN manutencao_r4_709_resumo_google_pre_rollback AS captura ON captura.consulta_id = c.id
   WHERE c.google_resumo_seq > 0
     AND COALESCE(c.notificacoes -> 'googleCalendar', c.payload -> 'googleCalendar') IS DISTINCT FROM captura.resumo_legado
), aplicaveis AS (
  SELECT id, resumo
    FROM candidatas
   WHERE jsonb_typeof(resumo) = 'object'
     AND NOT (com_vinculo AND resumo ->> 'motivo' = 'evento_google_ausente')
), alteradas AS (
  UPDATE agenda_consultas AS c
     SET google_resumo = aplicaveis.resumo,
         atualizado_em = now()
    FROM aplicaveis
   WHERE aplicaveis.id = c.id
     AND aplicaveis.resumo IS DISTINCT FROM c.google_resumo
  RETURNING c.id
)
SELECT (SELECT count(*) FROM alteradas) AS consultas_reconciliadas,
       (SELECT count(*) FROM candidatas WHERE id NOT IN (SELECT id FROM aplicaveis)) AS mantidas_para_conferir;
-- Confira os números acima e digite COMMIT; (ou ROLLBACK;).
