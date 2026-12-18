-- R4-709-26: captura do resumo Google legado ANTES de um rollback de código da PR #709 (R4-691-43).
--
-- Quando usar: SOMENTE se você for voltar à versão anterior do código depois desta versão ter rodado. É o passo 1 do
-- rollback; sem esta captura, a volta a esta versão (reconciliar-resumo-google-pos-rollback.sql) recusa rodar.
--
-- Como rodar (fora de banda, pelo procedimento de migrations do runbook, no banco do ambiente que vai voltar):
--   1. pare as requisições e os workers desta versão (nenhuma escrita na agenda durante a captura);
--   2. com o papel de manutenção que enxerga todos os tenants (superusuário ou BYPASSRLS), em sessão interativa:
--        psql ... -v ON_ERROR_STOP=1
--        \i capturar-resumo-google-pre-rollback.sql
--      confira consultas_capturadas e marcadores_v5_removidos e só então digite COMMIT; (ou ROLLBACK; para desistir);
--   3. faça o deploy da versão anterior.
-- Falha fechada: com papel sem visibilidade global, `row_security = off` faz o PostgreSQL recusar a leitura (em vez de
-- capturar só um tenant). Se a tabela de captura já existe, o CREATE falha: não sobrescreve uma captura anterior.
--
-- O que faz: guarda, para cada consulta que já tem resumo numerado (google_resumo_seq > 0), o resumo que a versão
-- anterior vai ler (notificacoes.googleCalendar, senão payload.googleCalendar; JSON null conta como ausente, como no
-- leitor anterior), como estava na entrada do rollback. A tabela fica sem acesso para o runtime (RLS forçado e sem
-- política) e é removida no fim da volta.
-- R4-709-35: remove dos dois JSONs a chave googleCalendarSeq (número interno gravado só pela v5, que um save com
-- retrato antigo pode ter restaurado), porque o código anterior devolve os JSONs inteiros na API. Resumos e demais
-- chaves ficam como estão; o atualizado_em não muda.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL row_security = off;
CREATE TABLE manutencao_r4_709_resumo_google_pre_rollback (
  consulta_id uuid PRIMARY KEY,
  resumo_legado jsonb,
  capturado_em timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON TABLE manutencao_r4_709_resumo_google_pre_rollback FROM PUBLIC;
ALTER TABLE manutencao_r4_709_resumo_google_pre_rollback ENABLE ROW LEVEL SECURITY;
ALTER TABLE manutencao_r4_709_resumo_google_pre_rollback FORCE ROW LEVEL SECURITY;
INSERT INTO manutencao_r4_709_resumo_google_pre_rollback (consulta_id, resumo_legado)
SELECT id, COALESCE(NULLIF(notificacoes -> 'googleCalendar', 'null'::jsonb), payload -> 'googleCalendar')
  FROM agenda_consultas
 WHERE google_resumo_seq > 0;
WITH sem_marcador AS (
  UPDATE agenda_consultas
     SET notificacoes = CASE WHEN jsonb_typeof(notificacoes) = 'object' THEN notificacoes - 'googleCalendarSeq' ELSE notificacoes END,
         payload = CASE WHEN jsonb_typeof(payload) = 'object' THEN payload - 'googleCalendarSeq' ELSE payload END
   WHERE (jsonb_typeof(notificacoes) = 'object' AND notificacoes ? 'googleCalendarSeq')
      OR (jsonb_typeof(payload) = 'object' AND payload ? 'googleCalendarSeq')
  RETURNING id
)
SELECT (SELECT count(*) FROM manutencao_r4_709_resumo_google_pre_rollback) AS consultas_capturadas,
       (SELECT count(*) FROM sem_marcador) AS marcadores_v5_removidos;
-- Confira os números acima e digite COMMIT; (ou ROLLBACK;).
