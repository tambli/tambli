-- =============================================================================
-- Migration 031: Global Shared Infrastructure for Tambli Ecosystem
-- Identity ↔ Businesses ↔ Active Context ↔ Universal Checkout (Play) ↔ Domain Events
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. BUSINESSES ENHANCEMENTS
-- -----------------------------------------------------------------------------

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS primary_experience text NOT NULL DEFAULT 'commerce',
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS custom_domain text;

-- Restrição de primary_experience para produtos oficiais da Tambli
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_businesses_primary_experience'
  ) THEN
    ALTER TABLE public.businesses
      ADD CONSTRAINT chk_businesses_primary_experience
      CHECK (primary_experience IN (
        'agenda', 'link', 'orcamentos', 'loja', 'pedidos',
        'encomendas', 'recorrencia', 'reservas', 'locacao',
        'eventos', 'fidelidade', 'cardapio', 'catalogo', 'commerce'
      ));
  END IF;
END $$;

-- Índice único de slug e custom_domain para resolução de tenant
CREATE UNIQUE INDEX IF NOT EXISTS uq_businesses_slug ON public.businesses(slug) WHERE slug IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_businesses_custom_domain ON public.businesses(custom_domain) WHERE custom_domain IS NOT NULL;


-- -----------------------------------------------------------------------------
-- 2. UNIVERSAL CHECKOUT SESSIONS (Base canônica para apps/play)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.checkout_sessions (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id             uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  origin                  text NOT NULL,
  reference_id            text,
  customer_id             uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_snapshot       jsonb NOT NULL DEFAULT '{}'::jsonb,
  items                   jsonb NOT NULL DEFAULT '[]'::jsonb,
  subtotal                numeric(12,2) NOT NULL DEFAULT 0.00,
  discount_amount         numeric(12,2) NOT NULL DEFAULT 0.00,
  shipping_amount         numeric(12,2) NOT NULL DEFAULT 0.00,
  total_amount            numeric(12,2) NOT NULL,
  currency                text NOT NULL DEFAULT 'BRL',
  payment_methods_allowed jsonb NOT NULL DEFAULT '["pix","credit_card","boleto"]'::jsonb,
  payment_status          text NOT NULL DEFAULT 'pending',
  payment_gateway         text,
  payment_gateway_id      text,
  payment_gateway_response jsonb DEFAULT '{}'::jsonb,
  success_url             text,
  cancel_url              text,
  expires_at              timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  paid_at                 timestamptz,
  metadata                jsonb DEFAULT '{}'::jsonb,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT chk_checkout_origin CHECK (origin IN (
    'marketplace', 'store', 'payment_link', 'services',
    'budget', 'recurring', 'reservation', 'order', 'rental', 'event'
  )),
  CONSTRAINT chk_checkout_status CHECK (payment_status IN (
    'pending', 'processing', 'paid', 'failed', 'cancelled', 'expired', 'refunded'
  )),
  CONSTRAINT chk_checkout_amounts CHECK (total_amount >= 0)
);

CREATE INDEX IF NOT EXISTS idx_checkout_sessions_business ON public.checkout_sessions(business_id);
CREATE INDEX IF NOT EXISTS idx_checkout_sessions_reference ON public.checkout_sessions(origin, reference_id);
CREATE INDEX IF NOT EXISTS idx_checkout_sessions_status ON public.checkout_sessions(payment_status);
CREATE INDEX IF NOT EXISTS idx_checkout_sessions_expires ON public.checkout_sessions(expires_at);

ALTER TABLE public.checkout_sessions ENABLE ROW LEVEL SECURITY;

-- Membros do negócio podem gerenciar sessões do seu negócio
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'checkout_sessions' AND policyname = 'cs: members all'
  ) THEN
    CREATE POLICY "cs: members all" ON public.checkout_sessions
      FOR ALL TO authenticated
      USING (public.fn_is_business_member(business_id, auth.uid()))
      WITH CHECK (public.fn_is_business_member(business_id, auth.uid()));
  END IF;

  -- Visitantes / clientes públicos (Play checkout) podem consultar a sessão específica pelo seu ID (UUID não enumerável)
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'checkout_sessions' AND policyname = 'cs: public read by id'
  ) THEN
    CREATE POLICY "cs: public read by id" ON public.checkout_sessions
      FOR SELECT TO anon, authenticated
      USING (expires_at > now());
  END IF;
END $$;


-- -----------------------------------------------------------------------------
-- 3. DOMAIN EVENTS (Notificações, Webhooks e Integrações Desacopladas)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.domain_events (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id  uuid REFERENCES public.businesses(id) ON DELETE CASCADE,
  event_name   text NOT NULL,
  payload      jsonb NOT NULL DEFAULT '{}'::jsonb,
  actor_id     uuid,
  status       text NOT NULL DEFAULT 'pending',
  processed_at timestamptz,
  error_message text,
  created_at   timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT chk_domain_event_status CHECK (status IN ('pending', 'processed', 'failed', 'ignored'))
);

CREATE INDEX IF NOT EXISTS idx_domain_events_business ON public.domain_events(business_id);
CREATE INDEX IF NOT EXISTS idx_domain_events_pending ON public.domain_events(status, created_at) WHERE status = 'pending';

ALTER TABLE public.domain_events ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'domain_events' AND policyname = 'de: members read'
  ) THEN
    CREATE POLICY "de: members read" ON public.domain_events
      FOR SELECT TO authenticated
      USING (business_id IS NULL OR public.fn_is_business_member(business_id, auth.uid()));
  END IF;
END $$;


-- -----------------------------------------------------------------------------
-- 4. RPCS PARA IDENTIDADE MULTI-NEGÓCIO E RESOLUÇÃO DE CONTEXTO
-- -----------------------------------------------------------------------------

-- Retorna todos os negócios do usuário logado (para seleção quando possui mais de 1)
CREATE OR REPLACE FUNCTION public.fn_get_user_businesses()
RETURNS TABLE (
  business_id         uuid,
  legal_name          text,
  trade_name          text,
  slug                text,
  role                text,
  permissions         jsonb,
  primary_experience  text,
  is_active           boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT 
    b.id AS business_id,
    b.legal_name,
    b.trade_name,
    b.slug,
    bm.role,
    bm.permissions,
    b.primary_experience,
    bm.is_active
  FROM public.business_members bm
  JOIN public.businesses b ON b.id = bm.business_id
  WHERE bm.user_id = auth.uid()
    AND bm.is_active = true
    AND b.status = 'active';
$$;

REVOKE EXECUTE ON FUNCTION public.fn_get_user_businesses() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_get_user_businesses() TO authenticated, service_role;


-- Valida permissão granular de membro em um negócio
CREATE OR REPLACE FUNCTION public.fn_has_business_permission(
  p_business_id uuid,
  p_permission  text,
  p_user_id     uuid DEFAULT auth.uid()
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_perms jsonb;
BEGIN
  IF p_user_id IS NULL OR p_business_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT role, permissions INTO v_role, v_perms
  FROM public.business_members
  WHERE business_id = p_business_id
    AND user_id = p_user_id
    AND is_active = true;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Proprietário e Administrador possuem acesso irrestrito
  IF v_role IN ('owner', 'admin') THEN
    RETURN true;
  END IF;

  -- Verifica se a permissão específica está habilitada no array de permissions
  IF v_perms IS NOT NULL AND (v_perms ? p_permission OR v_perms ? '*') THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.fn_has_business_permission(uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_has_business_permission(uuid, text, uuid) TO authenticated, service_role;


-- Resolução central de contexto por hostname e módulo ativo
CREATE OR REPLACE FUNCTION public.fn_resolve_platform_context(
  p_hostname    text,
  p_business_id uuid DEFAULT NULL
)
RETURNS TABLE (
  requested_context   text,
  business_id         uuid,
  primary_experience  text,
  is_module_active    boolean,
  has_access          boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_context text;
  v_biz_id  uuid;
  v_prim_exp text;
  v_mod_status text;
  v_is_member boolean := false;
BEGIN
  -- 1. Extrai o produto solicitado a partir do subdomínio do hostname
  -- ex: 'agenda.tambli.com.br' -> 'agenda'
  IF p_hostname ILIKE 'agenda.%' THEN
    v_context := 'agenda';
  ELSIF p_hostname ILIKE 'link.%' THEN
    v_context := 'link';
  ELSIF p_hostname ILIKE 'orcamentos.%' THEN
    v_context := 'orcamentos';
  ELSIF p_hostname ILIKE 'loja.%' THEN
    v_context := 'loja';
  ELSIF p_hostname ILIKE 'pedidos.%' THEN
    v_context := 'pedidos';
  ELSIF p_hostname ILIKE 'encomendas.%' THEN
    v_context := 'encomendas';
  ELSIF p_hostname ILIKE 'recorrencia.%' THEN
    v_context := 'recorrencia';
  ELSIF p_hostname ILIKE 'reservas.%' THEN
    v_context := 'reservas';
  ELSIF p_hostname ILIKE 'locacao.%' THEN
    v_context := 'locacao';
  ELSIF p_hostname ILIKE 'eventos.%' THEN
    v_context := 'eventos';
  ELSIF p_hostname ILIKE 'fidelidade.%' THEN
    v_context := 'fidelidade';
  ELSIF p_hostname ILIKE 'cardapio.%' THEN
    v_context := 'cardapio';
  ELSIF p_hostname ILIKE 'catalogo.%' THEN
    v_context := 'catalogo';
  ELSE
    v_context := 'commerce';
  END IF;

  -- 2. Se o negócio foi informado ou se o usuário logado tiver exatamente 1 negócio
  v_biz_id := p_business_id;
  IF v_biz_id IS NULL AND auth.uid() IS NOT NULL THEN
    SELECT b.id, b.primary_experience INTO v_biz_id, v_prim_exp
    FROM public.business_members bm
    JOIN public.businesses b ON b.id = bm.business_id
    WHERE bm.user_id = auth.uid() AND bm.is_active = true
    LIMIT 1;
  ELSIF v_biz_id IS NOT NULL THEN
    SELECT primary_experience INTO v_prim_exp
    FROM public.businesses WHERE id = v_biz_id;
  END IF;

  -- 3. Verifica associação do usuário com o negócio
  IF v_biz_id IS NOT NULL AND auth.uid() IS NOT NULL THEN
    v_is_member := public.fn_is_business_member(v_biz_id, auth.uid());
  END IF;

  -- 4. Verifica status do módulo no negócio
  IF v_biz_id IS NOT NULL THEN
    -- Mapeia cardapio e catalogo para o módulo base 'loja' ou seus módulos específicos
    SELECT status INTO v_mod_status
    FROM public.business_modules
    WHERE business_id = v_biz_id 
      AND module_key = CASE 
        WHEN v_context IN ('cardapio', 'catalogo') THEN 'loja'
        ELSE v_context 
      END;
  END IF;

  RETURN QUERY SELECT 
    v_context AS requested_context,
    v_biz_id AS business_id,
    COALESCE(v_prim_exp, 'commerce') AS primary_experience,
    COALESCE(v_mod_status = 'active', false) AS is_module_active,
    (v_is_member AND (v_mod_status = 'active' OR v_context = 'commerce')) AS has_access;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.fn_resolve_platform_context(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_resolve_platform_context(text, uuid) TO anon, authenticated, service_role;
