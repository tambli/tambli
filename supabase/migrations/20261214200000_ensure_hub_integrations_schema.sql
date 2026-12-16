-- ============================================================
-- TAMBLI HUB — INTEGRATIONS SCHEMA (IDEMPOTENTE / NÃO-DESTRUTIVO)
-- ============================================================

-- Helper fn_is_hub_admin (MASTER/ADMIN via JWT app_metadata ou public.profiles)
CREATE OR REPLACE FUNCTION public.fn_is_hub_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    (SELECT auth.jwt() -> 'app_metadata' ->> 'role') IN ('MASTER', 'ADMIN', 'EDITOR', 'FINANCE', 'SUPPORT')
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND (p.is_master = true OR UPPER(COALESCE(p.role, '')) IN ('MASTER', 'ADMIN'))
    );
$$;

-- 1. integration_configs
CREATE TABLE IF NOT EXISTS public.integration_configs (
  id                     TEXT PRIMARY KEY,
  name                   TEXT NOT NULL,
  category               TEXT NOT NULL DEFAULT 'general',
  status                 TEXT NOT NULL DEFAULT 'pending_credentials',
  environment            TEXT NOT NULL DEFAULT 'production',
  enabled                BOOLEAN NOT NULL DEFAULT FALSE,
  credentials            JSONB NOT NULL DEFAULT '{}'::jsonb,
  webhook_url            TEXT,
  webhook_secret         TEXT,
  last_sync_at           TIMESTAMPTZ,
  last_health_check_at   TIMESTAMPTZ,
  health_latency_ms      INT,
  error_message          TEXT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.integration_configs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hub_admins_all_integration_configs" ON public.integration_configs;
CREATE POLICY "hub_admins_all_integration_configs"
  ON public.integration_configs
  FOR ALL
  TO authenticated
  USING (public.fn_is_hub_admin())
  WITH CHECK (public.fn_is_hub_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.integration_configs TO authenticated, service_role;

-- Seed inicial idempotente dos provedores da loja própria
INSERT INTO public.integration_configs (id, name, category, status, environment, enabled)
VALUES
  ('mercadopago', 'Mercado Pago', 'payments', 'pending_credentials', 'production', false),
  ('melhorenvio', 'Melhor Envio', 'shipping', 'pending_credentials', 'production', false),
  ('brevo', 'Brevo (E-mail Transacional)', 'notifications', 'pending_credentials', 'production', false),
  ('focusnfe', 'Focus NF-e', 'fiscal', 'pending_credentials', 'production', false)
ON CONFLICT (id) DO NOTHING;

-- 2. integration_logs
CREATE TABLE IF NOT EXISTS public.integration_logs (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id      TEXT NOT NULL,
  category         TEXT NOT NULL DEFAULT 'general',
  action           TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'pending',
  order_id         TEXT,
  order_number     TEXT,
  latency_ms       INT,
  request_payload  JSONB,
  response_payload JSONB,
  error_message    TEXT,
  can_reprocess    BOOLEAN DEFAULT FALSE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.integration_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hub_admins_all_integration_logs" ON public.integration_logs;
CREATE POLICY "hub_admins_all_integration_logs"
  ON public.integration_logs
  FOR ALL
  TO authenticated
  USING (public.fn_is_hub_admin())
  WITH CHECK (public.fn_is_hub_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.integration_logs TO authenticated, service_role;

-- 3. View higienizada (sem coluna credentials)
CREATE OR REPLACE VIEW public.vw_integration_statuses AS
SELECT
  id,
  name,
  category,
  status,
  environment,
  enabled,
  webhook_url,
  last_sync_at,
  last_health_check_at,
  health_latency_ms,
  error_message,
  created_at,
  updated_at,
  (credentials IS NOT NULL AND credentials != '{}'::jsonb AND jsonb_typeof(credentials) = 'object' AND credentials != 'null'::jsonb) AS has_credentials
FROM public.integration_configs;

GRANT SELECT ON public.vw_integration_statuses TO authenticated, service_role;

-- 4. RPC segura de leitura
CREATE OR REPLACE FUNCTION public.fn_get_integration_statuses()
RETURNS TABLE (
  id                   TEXT,
  name                 TEXT,
  category             TEXT,
  status               TEXT,
  environment          TEXT,
  enabled              BOOLEAN,
  webhook_url          TEXT,
  last_sync_at         TIMESTAMPTZ,
  last_health_check_at TIMESTAMPTZ,
  health_latency_ms    INT,
  error_message        TEXT,
  created_at           TIMESTAMPTZ,
  updated_at           TIMESTAMPTZ,
  has_credentials      BOOLEAN
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    id, name, category, status, environment, enabled, webhook_url,
    last_sync_at, last_health_check_at, health_latency_ms, error_message,
    created_at, updated_at, has_credentials
  FROM public.vw_integration_statuses;
$$;

GRANT EXECUTE ON FUNCTION public.fn_get_integration_statuses() TO authenticated, service_role;

-- 5. RPC segura de gravação (write-only, nunca retorna token)
CREATE OR REPLACE FUNCTION public.fn_save_integration_credentials(
  p_id          TEXT,
  p_credentials JSONB DEFAULT NULL,
  p_environment TEXT DEFAULT 'production',
  p_enabled     BOOLEAN DEFAULT TRUE,
  p_webhook_url TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_current_credentials JSONB;
BEGIN
  IF NOT public.fn_is_hub_admin() THEN
    RAISE EXCEPTION 'Acesso negado: apenas administradores do HUB.';
  END IF;

  INSERT INTO public.integration_configs (id, name, category, environment, enabled)
  VALUES (p_id, INITCAP(p_id), 'general', COALESCE(p_environment, 'production'), COALESCE(p_enabled, true))
  ON CONFLICT (id) DO NOTHING;

  SELECT credentials INTO v_current_credentials
  FROM public.integration_configs
  WHERE id = p_id;

  IF p_credentials IS NOT NULL AND p_credentials != '{}'::jsonb THEN
    v_current_credentials := p_credentials;
  END IF;

  UPDATE public.integration_configs
  SET
    credentials = COALESCE(v_current_credentials, '{}'::jsonb),
    environment = COALESCE(p_environment, environment),
    enabled = COALESCE(p_enabled, enabled),
    webhook_url = COALESCE(p_webhook_url, webhook_url),
    status = CASE
      WHEN v_current_credentials IS NOT NULL AND v_current_credentials != '{}'::jsonb THEN 'connected'
      ELSE 'pending_credentials'
    END,
    updated_at = NOW()
  WHERE id = p_id;

  RETURN jsonb_build_object(
    'success', TRUE,
    'id', p_id,
    'status', CASE WHEN v_current_credentials IS NOT NULL AND v_current_credentials != '{}'::jsonb THEN 'connected' ELSE 'pending_credentials' END,
    'has_credentials', (v_current_credentials IS NOT NULL AND v_current_credentials != '{}'::jsonb)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.fn_save_integration_credentials(TEXT, JSONB, TEXT, BOOLEAN, TEXT) TO authenticated, service_role;

-- 6. GRANT para marketplace_store_state (zera 403 no console mantendo RLS ativo)
GRANT SELECT, INSERT, UPDATE ON public.marketplace_store_state TO authenticated;
