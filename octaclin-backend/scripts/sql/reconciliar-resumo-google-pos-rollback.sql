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
--      ANTES do COMMIT, registre a lista "conferir" (tenant e consulta, sem conteúdo do resumo; R4-709-37) no
--      registro interno do incidente, sem copiá-la para ferramentas externas;
--   3. faça o deploy desta versão e libere o tráfego;
--   4. trate cada consulta da lista (roteiro em tasks/food06-r4-691-43-ordem-google.md, "Rollback"; consulta
--      encerrada nunca é reaberta nem remarcada, R4-709-41) e registre o encaminhamento; só então remova a captura: DROP TABLE manutencao_r4_709_resumo_google_pre_rollback;
-- Uma escrita da versão anterior depois do passo 2 não entra na coluna: por isso o passo 1 vem antes.
-- Falha fechada (R4-709-28): com papel sem visibilidade global, `row_security = off` faz o PostgreSQL recusar a
-- leitura em vez de reconciliar só um tenant.
--
-- O que faz (R4-709-26): só consultas cujo resumo legado MUDOU desde a captura (a versão anterior gravou um resultado
-- Google no período) têm a coluna substituída por esse resumo. Mudança alheia ao Google (confirmação, lembrete) não
-- conta, e um JSON antigo que já estava diferente da coluna na entrada do rollback não é promovido. Sucesso, falha e
-- motivo ausente são promovidos (R4-709-32). Não são copiados, e ficam na lista "conferir" e em
-- mantidas_para_conferir: "evento ausente" em consulta com vínculo (evento_ausente_com_vinculo) e resumo legado que não
-- é objeto JSON (resumo_legado_invalido, R4-709-36; não aborta a reconciliação das demais) e, sem vínculo, a pendência
-- de envio incerto da coluna diante de resultado legado que não é sucesso (envio_google_incerto, R4-709-56: o código
-- anterior não confere o evento de id determinístico; a coluna fica e a Agenda e a Central seguem conferindo). JSON null em
-- notificacoes conta como ausente, como no leitor anterior (cai no payload). Não mexe no número nem no contador: a
-- próxima escrita desta versão aloca número maior. Idempotente.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL row_security = off;
CREATE TEMP TABLE r4_709_candidatas ON COMMIT DROP AS
WITH legado AS (
  SELECT c.id,
         c.tenant_id,
         c.google_event_id IS NOT NULL AS com_vinculo,
         CASE WHEN c.status IN ('concluida', 'falta', 'cancelada') THEN 'encerrada' ELSE 'aberta' END AS situacao,
         COALESCE(NULLIF(c.notificacoes -> 'googleCalendar', 'null'::jsonb), c.payload -> 'googleCalendar') AS resumo_legado,
         captura.resumo_legado AS capturado,
         c.google_resumo AS coluna
    FROM agenda_consultas AS c
    JOIN manutencao_r4_709_resumo_google_pre_rollback AS captura ON captura.consulta_id = c.id
   WHERE c.google_resumo_seq > 0
)
SELECT id,
       tenant_id,
       situacao,
       CASE WHEN jsonb_typeof(resumo_legado) = 'object'
            THEN resumo_legado - 'ordemEscrita' - 'criadoAgora' - 'conteudoDivergente'
       END AS resumo,
       CASE WHEN jsonb_typeof(resumo_legado) IS DISTINCT FROM 'object' THEN 'resumo_legado_invalido'
            WHEN com_vinculo AND (resumo_legado ->> 'motivo') IS NOT DISTINCT FROM 'evento_google_ausente'
              THEN 'evento_ausente_com_vinculo'
            WHEN NOT com_vinculo
                 AND (coluna ->> 'erro') IS NOT DISTINCT FROM 'Evento do Google pode ter sido criado; reprocesse para conferir.'
                 AND (resumo_legado ->> 'sincronizado') IS DISTINCT FROM 'true'
              THEN 'envio_google_incerto'
       END AS conferir
  FROM legado
 WHERE resumo_legado IS DISTINCT FROM capturado;
-- Lista para conferência (R4-709-37): só identificadores, o tipo de pendência e a situação da consulta (aberta ou
-- encerrada: concluída, falta ou cancelada; R4-709-41), nunca o conteúdo do resumo.
SELECT tenant_id, id AS consulta_id, conferir, situacao
  FROM r4_709_candidatas
 WHERE conferir IS NOT NULL
 ORDER BY tenant_id, id;
WITH alteradas AS (
  UPDATE agenda_consultas AS c
     SET google_resumo = candidata.resumo,
         atualizado_em = now()
    FROM r4_709_candidatas AS candidata
   WHERE candidata.id = c.id
     AND candidata.conferir IS NULL
     AND candidata.resumo IS DISTINCT FROM c.google_resumo
  RETURNING c.id
)
SELECT (SELECT count(*) FROM alteradas) AS consultas_reconciliadas,
       (SELECT count(*) FROM r4_709_candidatas WHERE conferir IS NOT NULL) AS mantidas_para_conferir;
-- Confira a lista e os números acima e digite COMMIT; (ou ROLLBACK;).
