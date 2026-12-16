-- Incremental security follow-up. Do not edit previously applied migrations.
-- These operational tables do not yet have a reliable auth.uid -> seller_id
-- membership relation, so authenticated clients are denied until that relation
-- exists. Server-side service_role jobs remain able to operate.

DO $$
DECLARE
  table_name text;
  policy_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'marketplace_store_state',
    'marketplace_questions',
    'marketplace_support_tickets',
    'marketplace_offer_views',
    'marketplace_order_nfe',
    'compass_research_jobs',
    'compass_research_quotes',
    'compass_viability_reports'
  ] LOOP
    IF to_regclass('public.' || table_name) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
      FOR policy_name IN
        SELECT p.policyname
        FROM pg_policies p
        WHERE p.schemaname = 'public' AND p.tablename = table_name
      LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', policy_name, table_name);
      END LOOP;
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)',
        table_name || '_service_role_only', table_name
      );
    END IF;
  END LOOP;
END $$;

-- Harden exposed views and privileged RPCs without changing application data.
ALTER VIEW IF EXISTS public.storefront_products SET (security_invoker = true);
ALTER VIEW IF EXISTS public.vw_integration_statuses SET (security_invoker = true);

ALTER FUNCTION IF EXISTS public.deduct_central_stock_atomic(uuid, integer, text, text)
  SET search_path = public, pg_temp;
ALTER FUNCTION IF EXISTS public.is_tambli_master()
  SET search_path = public, pg_temp;
ALTER FUNCTION IF EXISTS public.fn_protect_authorized_fiscal_invoice()
  SET search_path = public, pg_temp;
ALTER FUNCTION IF EXISTS public.fn_get_integration_statuses()
  SET search_path = public, pg_temp;
ALTER FUNCTION IF EXISTS public.fn_is_hub_admin()
  SET search_path = public, pg_temp;
ALTER FUNCTION IF EXISTS public.fn_save_integration_credentials(text, jsonb, text, boolean, text)
  SET search_path = public, pg_temp;

REVOKE EXECUTE ON FUNCTION public.deduct_central_stock_atomic(uuid, integer, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.deduct_central_stock_atomic(uuid, integer, text, text) TO service_role;
REVOKE EXECUTE ON FUNCTION public.fn_get_integration_statuses() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.fn_is_hub_admin() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.fn_save_integration_credentials(text, jsonb, text, boolean, text) FROM PUBLIC, anon;
ALTER FUNCTION public.fn_get_integration_statuses() SECURITY INVOKER;
GRANT EXECUTE ON FUNCTION public.fn_get_integration_statuses() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.fn_is_hub_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.fn_save_integration_credentials(text, jsonb, text, boolean, text) TO authenticated, service_role;

-- Internal chat contains private operational conversations and must never be
-- readable or writable by anon. Staff authorization remains server-side.
DO $$
DECLARE
  table_name text;
  policy_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['internal_conversations', 'internal_messages'] LOOP
    IF to_regclass('public.' || table_name) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
      FOR policy_name IN
        SELECT p.policyname
        FROM pg_policies p
        WHERE p.schemaname = 'public' AND p.tablename = table_name
      LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', policy_name, table_name);
      END LOOP;
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)',
        table_name || '_service_role_only', table_name
      );
    END IF;
  END LOOP;
END $$;

-- Legacy multichannel audit tables are server-owned. This removes the old
-- authenticated USING (true) policies without changing or deleting data.
DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'pending_product_matches',
    'listing_price_history',
    'sync_events',
    'marketplace_shipping_rates'
  ] LOOP
    IF to_regclass('public.' || table_name) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'auth_' || table_name, table_name);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'Enable ALL access for authenticated on ' || table_name, table_name);
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)',
        table_name || '_service_role_only', table_name
      );
    END IF;
  END LOOP;
END $$;
