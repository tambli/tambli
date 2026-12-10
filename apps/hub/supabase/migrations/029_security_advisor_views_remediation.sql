-- =============================================================================
-- Migration 029: Security Advisor Views Remediation
-- Convert Security Definer views to Security Invoker with proper RLS policies
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. VW_INTEGRATION_STATUSES (Privada / Administrativa do HUB)
-- -----------------------------------------------------------------------------

-- Alterar view para security_invoker = true
ALTER VIEW public.vw_integration_statuses SET (security_invoker = true);

-- Revogar permissões indevidas de escrita e leitura de anon e PUBLIC
REVOKE ALL ON TABLE public.vw_integration_statuses FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.vw_integration_statuses TO authenticated, service_role;

-- Proteger a RPC fn_get_integration_statuses
REVOKE EXECUTE ON FUNCTION public.fn_get_integration_statuses() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_get_integration_statuses() TO authenticated, service_role;


-- -----------------------------------------------------------------------------
-- 2. STOREFRONT_PRODUCTS (Pública / Catálogo do SITE)
-- -----------------------------------------------------------------------------

-- Permitir que anon e authenticated leiam produtos ativos sob RLS
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' AND tablename = 'products' AND policyname = 'products_public_read_active'
  ) THEN
    CREATE POLICY "products_public_read_active" 
    ON public.products 
    FOR SELECT 
    TO anon, authenticated 
    USING (upper(status) = 'ACTIVE');
  END IF;
END $$;

-- Permitir que anon e authenticated leiam metadados publicados sob RLS
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' AND tablename = 'product_store_metadata' AND policyname = 'product_metadata_public_read_published'
  ) THEN
    CREATE POLICY "product_metadata_public_read_published" 
    ON public.product_store_metadata 
    FOR SELECT 
    TO anon, authenticated 
    USING (COALESCE(published, true) = true);
  END IF;
END $$;

-- Alterar view para security_invoker = true
ALTER VIEW public.storefront_products SET (security_invoker = true);

-- Revogar privilégios de escrita indevidos e conceder SELECT público
REVOKE ALL ON TABLE public.storefront_products FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.storefront_products TO anon, authenticated, service_role;


-- -----------------------------------------------------------------------------
-- 3. AGENDA PUBLIC VIEWS (Públicas / Agendamento do SITE)
-- -----------------------------------------------------------------------------

-- Políticas públicas de leitura apenas para registros ativos
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' AND tablename = 'business_locations' AND policyname = 'bl: public read active'
  ) THEN
    CREATE POLICY "bl: public read active" 
    ON public.business_locations 
    FOR SELECT 
    TO anon, authenticated 
    USING (is_active = true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' AND tablename = 'agenda_services' AND policyname = 'asvc: public read active'
  ) THEN
    CREATE POLICY "asvc: public read active" 
    ON public.agenda_services 
    FOR SELECT 
    TO anon, authenticated 
    USING (is_active = true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' AND tablename = 'agenda_professionals' AND policyname = 'aprof: public read active'
  ) THEN
    CREATE POLICY "aprof: public read active" 
    ON public.agenda_professionals 
    FOR SELECT 
    TO anon, authenticated 
    USING (is_active = true);
  END IF;
END $$;

-- Alterar as 3 views públicas da Agenda para security_invoker = true
ALTER VIEW public.vw_public_business_location SET (security_invoker = true);
ALTER VIEW public.vw_public_agenda_services SET (security_invoker = true);
ALTER VIEW public.vw_public_agenda_professionals SET (security_invoker = true);

-- Revogar permissões de mutação e garantir SELECT
REVOKE ALL ON TABLE public.vw_public_business_location FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.vw_public_business_location TO anon, authenticated, service_role;

REVOKE ALL ON TABLE public.vw_public_agenda_services FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.vw_public_agenda_services TO anon, authenticated, service_role;

REVOKE ALL ON TABLE public.vw_public_agenda_professionals FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.vw_public_agenda_professionals TO anon, authenticated, service_role;
