-- ============================================================================
-- TRILHA 3 — RLS LOCKDOWN + ISOLAMENTO DE VENDEDORES (P0)
-- ============================================================================
-- ⚠️  ATENÇÃO — CNDIÇÃO DE APLICAÇÃO
--
--   O campo `seller_id` dessas tabelas armazena um identificador de NEGÓCIO
--   (ex.: `seller-teknix-001`), e NÃO o `auth.uid()` do usuário. As políticas
--   abaixo usam `seller_id = auth.uid()::text`, que é o alvo correto somente
--   depois que existir a tabela de vínculo `seller_members(user_id, seller_id)`.
--
--   Por isso esta migration NÃO deve ser aplicada sozinha em um ambiente onde
--   vendedores já acessam o portal: ela removeria o acesso legítimo até que a
--   Fase 2 (schema relacional de vendedores + vínculo auth.uid → seller_id)
--   esteja concluída. Aplique-a junto com a Fase 2, em homologação.
--
--   O ganho imediato e seguro desta migration é remover o acesso ANÔNIMO
--   (`USING (true)` / `FOR ALL TO anon`) das tabelas de Marketplace e Compass.
-- ============================================================================
-- Migration incremental e NÃO-destrutiva:
--   - Remove políticas abertas (USING (true) / FOR ALL para anon) em:
--       1. public.marketplace_store_state
--       2. public.marketplace_order_nfe
--       3. public.marketplace_questions
--       4. public.marketplace_support_tickets
--       5. public.marketplace_offer_views
--       6. public.compass_research_jobs
--       7. public.compass_research_quotes
--       8. public.compass_viability_reports
--   - Substitui por políticas restritas:
--       * Escrita apenas para authenticated (com ownership por seller_id ou
--         role administrativa no JWT) ou service_role.
--       * Leitura/escrita anon apenas onde estritamente necessário
--         (perguntas públicas respondidas e INSERT controlado de pageview).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. public.marketplace_store_state
-- ----------------------------------------------------------------------------
ALTER TABLE public.marketplace_store_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS marketplace_store_state_read ON public.marketplace_store_state;
DROP POLICY IF EXISTS marketplace_store_state_write ON public.marketplace_store_state;
DROP POLICY IF EXISTS marketplace_store_state_authenticated_select ON public.marketplace_store_state;
DROP POLICY IF EXISTS marketplace_store_state_authenticated_write ON public.marketplace_store_state;
DROP POLICY IF EXISTS marketplace_store_state_service_role_all ON public.marketplace_store_state;

CREATE POLICY marketplace_store_state_authenticated_select
  ON public.marketplace_store_state
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

CREATE POLICY marketplace_store_state_authenticated_write
  ON public.marketplace_store_state
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL)
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

CREATE POLICY marketplace_store_state_service_role_all
  ON public.marketplace_store_state
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- 2. public.marketplace_order_nfe
-- ----------------------------------------------------------------------------
ALTER TABLE public.marketplace_order_nfe ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS marketplace_order_nfe_read ON public.marketplace_order_nfe;
DROP POLICY IF EXISTS marketplace_order_nfe_write ON public.marketplace_order_nfe;
DROP POLICY IF EXISTS marketplace_order_nfe_authenticated_select ON public.marketplace_order_nfe;
DROP POLICY IF EXISTS marketplace_order_nfe_authenticated_insert ON public.marketplace_order_nfe;
DROP POLICY IF EXISTS marketplace_order_nfe_authenticated_update ON public.marketplace_order_nfe;
DROP POLICY IF EXISTS marketplace_order_nfe_authenticated_delete ON public.marketplace_order_nfe;
DROP POLICY IF EXISTS marketplace_order_nfe_service_role_all ON public.marketplace_order_nfe;

CREATE POLICY marketplace_order_nfe_authenticated_select
  ON public.marketplace_order_nfe
  FOR SELECT
  TO authenticated
  USING (
    seller_id = (SELECT auth.uid())::text
    OR (SELECT auth.jwt() -> 'app_metadata' ->> 'role') IN ('MASTER', 'ADMIN', 'EDITOR', 'FINANCE', 'SUPPORT')
  );

CREATE POLICY marketplace_order_nfe_authenticated_insert
  ON public.marketplace_order_nfe
  FOR INSERT
  TO authenticated
  WITH CHECK (
    seller_id = (SELECT auth.uid())::text
    OR (SELECT auth.jwt() -> 'app_metadata' ->> 'role') IN ('MASTER', 'ADMIN', 'EDITOR', 'FINANCE', 'SUPPORT')
  );

CREATE POLICY marketplace_order_nfe_authenticated_update
  ON public.marketplace_order_nfe
  FOR UPDATE
  TO authenticated
  USING (
    seller_id = (SELECT auth.uid())::text
    OR (SELECT auth.jwt() -> 'app_metadata' ->> 'role') IN ('MASTER', 'ADMIN', 'EDITOR', 'FINANCE', 'SUPPORT')
  )
  WITH CHECK (
    seller_id = (SELECT auth.uid())::text
    OR (SELECT auth.jwt() -> 'app_metadata' ->> 'role') IN ('MASTER', 'ADMIN', 'EDITOR', 'FINANCE', 'SUPPORT')
  );

CREATE POLICY marketplace_order_nfe_authenticated_delete
  ON public.marketplace_order_nfe
  FOR DELETE
  TO authenticated
  USING (
    seller_id = (SELECT auth.uid())::text
    OR (SELECT auth.jwt() -> 'app_metadata' ->> 'role') IN ('MASTER', 'ADMIN', 'FINANCE')
  );

CREATE POLICY marketplace_order_nfe_service_role_all
  ON public.marketplace_order_nfe
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- 3. public.marketplace_questions
-- ----------------------------------------------------------------------------
ALTER TABLE public.marketplace_questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS marketplace_questions_read ON public.marketplace_questions;
DROP POLICY IF EXISTS marketplace_questions_write ON public.marketplace_questions;
DROP POLICY IF EXISTS marketplace_questions_anon_read_answered ON public.marketplace_questions;
DROP POLICY IF EXISTS marketplace_questions_authenticated_select ON public.marketplace_questions;
DROP POLICY IF EXISTS marketplace_questions_authenticated_insert ON public.marketplace_questions;
DROP POLICY IF EXISTS marketplace_questions_authenticated_update ON public.marketplace_questions;
DROP POLICY IF EXISTS marketplace_questions_authenticated_delete ON public.marketplace_questions;
DROP POLICY IF EXISTS marketplace_questions_service_role_all ON public.marketplace_questions;

-- Visitantes anônimos só podem ler perguntas públicas já respondidas
CREATE POLICY marketplace_questions_anon_read_answered
  ON public.marketplace_questions
  FOR SELECT
  TO anon
  USING (status = 'answered');

CREATE POLICY marketplace_questions_authenticated_select
  ON public.marketplace_questions
  FOR SELECT
  TO authenticated
  USING (
    status = 'answered'
    OR seller_id = (SELECT auth.uid())::text
    OR (SELECT auth.jwt() -> 'app_metadata' ->> 'role') IN ('MASTER', 'ADMIN', 'EDITOR', 'SUPPORT')
  );

CREATE POLICY marketplace_questions_authenticated_insert
  ON public.marketplace_questions
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

CREATE POLICY marketplace_questions_authenticated_update
  ON public.marketplace_questions
  FOR UPDATE
  TO authenticated
  USING (
    seller_id = (SELECT auth.uid())::text
    OR (SELECT auth.jwt() -> 'app_metadata' ->> 'role') IN ('MASTER', 'ADMIN', 'EDITOR', 'SUPPORT')
  )
  WITH CHECK (
    seller_id = (SELECT auth.uid())::text
    OR (SELECT auth.jwt() -> 'app_metadata' ->> 'role') IN ('MASTER', 'ADMIN', 'EDITOR', 'SUPPORT')
  );

CREATE POLICY marketplace_questions_authenticated_delete
  ON public.marketplace_questions
  FOR DELETE
  TO authenticated
  USING (
    seller_id = (SELECT auth.uid())::text
    OR (SELECT auth.jwt() -> 'app_metadata' ->> 'role') IN ('MASTER', 'ADMIN', 'SUPPORT')
  );

CREATE POLICY marketplace_questions_service_role_all
  ON public.marketplace_questions
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- 4. public.marketplace_support_tickets
-- ----------------------------------------------------------------------------
ALTER TABLE public.marketplace_support_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS marketplace_support_tickets_read ON public.marketplace_support_tickets;
DROP POLICY IF EXISTS marketplace_support_tickets_write ON public.marketplace_support_tickets;
DROP POLICY IF EXISTS marketplace_support_tickets_authenticated_select ON public.marketplace_support_tickets;
DROP POLICY IF EXISTS marketplace_support_tickets_authenticated_insert ON public.marketplace_support_tickets;
DROP POLICY IF EXISTS marketplace_support_tickets_authenticated_update ON public.marketplace_support_tickets;
DROP POLICY IF EXISTS marketplace_support_tickets_authenticated_delete ON public.marketplace_support_tickets;
DROP POLICY IF EXISTS marketplace_support_tickets_service_role_all ON public.marketplace_support_tickets;

CREATE POLICY marketplace_support_tickets_authenticated_select
  ON public.marketplace_support_tickets
  FOR SELECT
  TO authenticated
  USING (
    seller_id = (SELECT auth.uid())::text
    OR (SELECT auth.jwt() -> 'app_metadata' ->> 'role') IN ('MASTER', 'ADMIN', 'SUPPORT')
  );

CREATE POLICY marketplace_support_tickets_authenticated_insert
  ON public.marketplace_support_tickets
  FOR INSERT
  TO authenticated
  WITH CHECK (
    seller_id = (SELECT auth.uid())::text
    OR (SELECT auth.jwt() -> 'app_metadata' ->> 'role') IN ('MASTER', 'ADMIN', 'SUPPORT')
  );

CREATE POLICY marketplace_support_tickets_authenticated_update
  ON public.marketplace_support_tickets
  FOR UPDATE
  TO authenticated
  USING (
    seller_id = (SELECT auth.uid())::text
    OR (SELECT auth.jwt() -> 'app_metadata' ->> 'role') IN ('MASTER', 'ADMIN', 'SUPPORT')
  )
  WITH CHECK (
    seller_id = (SELECT auth.uid())::text
    OR (SELECT auth.jwt() -> 'app_metadata' ->> 'role') IN ('MASTER', 'ADMIN', 'SUPPORT')
  );

CREATE POLICY marketplace_support_tickets_authenticated_delete
  ON public.marketplace_support_tickets
  FOR DELETE
  TO authenticated
  USING (
    (SELECT auth.jwt() -> 'app_metadata' ->> 'role') IN ('MASTER', 'ADMIN')
  );

CREATE POLICY marketplace_support_tickets_service_role_all
  ON public.marketplace_support_tickets
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- 5. public.marketplace_offer_views
-- ----------------------------------------------------------------------------
ALTER TABLE public.marketplace_offer_views ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS marketplace_offer_views_read ON public.marketplace_offer_views;
DROP POLICY IF EXISTS marketplace_offer_views_write ON public.marketplace_offer_views;
DROP POLICY IF EXISTS marketplace_offer_views_anon_insert ON public.marketplace_offer_views;
DROP POLICY IF EXISTS marketplace_offer_views_authenticated_insert ON public.marketplace_offer_views;
DROP POLICY IF EXISTS marketplace_offer_views_authenticated_select ON public.marketplace_offer_views;
DROP POLICY IF EXISTS marketplace_offer_views_service_role_all ON public.marketplace_offer_views;

-- Visitantes anônimos só podem registrar pageview (INSERT controlado), sem leitura/alteração
CREATE POLICY marketplace_offer_views_anon_insert
  ON public.marketplace_offer_views
  FOR INSERT
  TO anon
  WITH CHECK (
    seller_id <> ''
    AND product_id <> ''
    AND channel IN ('site', 'marketplace', 'loja', 'app')
  );

CREATE POLICY marketplace_offer_views_authenticated_insert
  ON public.marketplace_offer_views
  FOR INSERT
  TO authenticated
  WITH CHECK (
    seller_id <> ''
    AND product_id <> ''
  );

CREATE POLICY marketplace_offer_views_authenticated_select
  ON public.marketplace_offer_views
  FOR SELECT
  TO authenticated
  USING (
    seller_id = (SELECT auth.uid())::text
    OR (SELECT auth.jwt() -> 'app_metadata' ->> 'role') IN ('MASTER', 'ADMIN', 'MARKETING', 'SUPPORT')
  );

CREATE POLICY marketplace_offer_views_service_role_all
  ON public.marketplace_offer_views
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- 6. public.compass_research_jobs
-- ----------------------------------------------------------------------------
ALTER TABLE public.compass_research_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir leitura para todos os usuários autenticados e anon em dev" ON public.compass_research_jobs;
DROP POLICY IF EXISTS "Permitir inserção e atualização de jobs de pesquisa" ON public.compass_research_jobs;
DROP POLICY IF EXISTS compass_research_jobs_authenticated_select ON public.compass_research_jobs;
DROP POLICY IF EXISTS compass_research_jobs_authenticated_write ON public.compass_research_jobs;
DROP POLICY IF EXISTS compass_research_jobs_service_role_all ON public.compass_research_jobs;

CREATE POLICY compass_research_jobs_authenticated_select
  ON public.compass_research_jobs
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

CREATE POLICY compass_research_jobs_authenticated_write
  ON public.compass_research_jobs
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL)
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

CREATE POLICY compass_research_jobs_service_role_all
  ON public.compass_research_jobs
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- 7. public.compass_research_quotes
-- ----------------------------------------------------------------------------
ALTER TABLE public.compass_research_quotes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir leitura de cotações" ON public.compass_research_quotes;
DROP POLICY IF EXISTS "Permitir gravação de cotações" ON public.compass_research_quotes;
DROP POLICY IF EXISTS compass_research_quotes_authenticated_select ON public.compass_research_quotes;
DROP POLICY IF EXISTS compass_research_quotes_authenticated_write ON public.compass_research_quotes;
DROP POLICY IF EXISTS compass_research_quotes_service_role_all ON public.compass_research_quotes;

CREATE POLICY compass_research_quotes_authenticated_select
  ON public.compass_research_quotes
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

CREATE POLICY compass_research_quotes_authenticated_write
  ON public.compass_research_quotes
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL)
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

CREATE POLICY compass_research_quotes_service_role_all
  ON public.compass_research_quotes
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ----------------------------------------------------------------------------
-- 8. public.compass_viability_reports
-- ----------------------------------------------------------------------------
ALTER TABLE public.compass_viability_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir leitura de relatórios de viabilidade" ON public.compass_viability_reports;
DROP POLICY IF EXISTS "Permitir gravação de relatórios de viabilidade" ON public.compass_viability_reports;
DROP POLICY IF EXISTS compass_viability_reports_authenticated_select ON public.compass_viability_reports;
DROP POLICY IF EXISTS compass_viability_reports_authenticated_write ON public.compass_viability_reports;
DROP POLICY IF EXISTS compass_viability_reports_service_role_all ON public.compass_viability_reports;

CREATE POLICY compass_viability_reports_authenticated_select
  ON public.compass_viability_reports
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL);

CREATE POLICY compass_viability_reports_authenticated_write
  ON public.compass_viability_reports
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) IS NOT NULL)
  WITH CHECK ((SELECT auth.uid()) IS NOT NULL);

CREATE POLICY compass_viability_reports_service_role_all
  ON public.compass_viability_reports
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
