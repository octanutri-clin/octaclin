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
--      confira o número de consultas capturadas e só então digite COMMIT; (ou ROLLBACK; para desistir);
--   3. faça o deploy da versão anterior.
-- Falha fechada: com papel sem visibilidade global, `row_security = off` faz o PostgreSQL recusar a leitura (em vez de
-- capturar só um tenant). Se a tabela de captura já existe, o CREATE falha: não sobrescreve uma captura anterior.
--
-- O que faz: guarda, para cada consulta que já tem resumo numerado (google_resumo_seq > 0), o resumo que a versão
-- anterior vai ler (notificacoes.googleCalendar, senão payload.googleCalendar), como estava na entrada do rollback.
-- A tabela fica sem acesso para o runtime (RLS forçado e sem política) e é removida no fim da volta.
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
SELECT id, COALESCE(notificacoes -> 'googleCalendar', payload -> 'googleCalendar')
  FROM agenda_consultas
 WHERE google_resumo_seq > 0;
SELECT count(*) AS consultas_capturadas FROM manutencao_r4_709_resumo_google_pre_rollback;
-- Confira o número acima e digite COMMIT; (ou ROLLBACK;).
