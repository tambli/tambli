-- =============================================================================
-- MIGRATION 044 — TAMBLI PERTO & PERTO ADS (Descoberta Local & Mídia de Proximidade)
-- =============================================================================
-- Proposta: "Encontre perto. Compre agora."
--
-- Componentes:
-- 1. perto_establishments: Cadastro comercial do estabelecimento no Perto
-- 2. perto_products: Extensão do catálogo central para publicação local (freemium 10 produtos)
-- 3. perto_searches_demand: Radar de intenção de busca / demanda não atendida
-- 4. perto_analytics_events: Métricas reais (impressão, visualização, cliques WhatsApp, rota)
-- 5. perto_ads_campaigns: Perto Ads (Search Sponsored Product & Local Sponsored Store)
-- 6. perto_ads_ledger: Registro financeiro imutável de cliques patrocinados (CPC)
-- 7. RPCs: fn_search_perto_public, fn_track_perto_event, fn_get_local_demand_insights
-- =============================================================================

BEGIN;

-- 1. TABELA DE ESTABELECIMENTOS NO TAMBLI PERTO
CREATE TABLE IF NOT EXISTS public.perto_establishments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  trade_name TEXT NOT NULL,
  slug TEXT NOT NULL,
  document TEXT,
  category TEXT NOT NULL DEFAULT 'Geral',
  cep TEXT,
  address TEXT,
  number TEXT,
  neighborhood TEXT,
  city TEXT,
  state TEXT,
  latitude NUMERIC(10,7),
  longitude NUMERIC(10,7),
  phone TEXT,
  whatsapp TEXT NOT NULL,
  opening_hours JSONB NOT NULL DEFAULT '{"mon_fri": "08:00 - 18:00", "sat": "08:00 - 13:00", "sun": "Fechado"}'::jsonb,
  logo_url TEXT,
  allow_pickup BOOLEAN NOT NULL DEFAULT true,
  allow_local_delivery BOOLEAN NOT NULL DEFAULT false,
  delivery_radius_km NUMERIC(5,2) DEFAULT 5.0,
  delivery_fee NUMERIC(10,2) DEFAULT 0.00,
  delivery_info TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'under_review')),
  is_verified BOOLEAN NOT NULL DEFAULT false,
  plan_type TEXT NOT NULL DEFAULT 'free' CHECK (plan_type IN ('free', 'pro')),
  max_free_products INT NOT NULL DEFAULT 10,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_perto_business UNIQUE (business_id),
  CONSTRAINT uq_perto_slug UNIQUE (slug)
);

CREATE INDEX IF NOT EXISTS idx_perto_est_coords ON public.perto_establishments(latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_perto_est_city ON public.perto_establishments(city, state);
CREATE INDEX IF NOT EXISTS idx_perto_est_status ON public.perto_establishments(status);

-- 2. TABELA DE PRODUTOS PUBLICADOS NO TAMBLI PERTO (Extensão de products)
CREATE TABLE IF NOT EXISTS public.perto_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id UUID NOT NULL REFERENCES public.perto_establishments(id) ON DELETE CASCADE,
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  custom_name TEXT,
  custom_price NUMERIC(10,2),
  stock_quantity INT NOT NULL DEFAULT 1,
  is_published BOOLEAN NOT NULL DEFAULT true,
  allow_pickup BOOLEAN NOT NULL DEFAULT true,
  allow_delivery BOOLEAN NOT NULL DEFAULT false,
  inventory_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_perto_establishment_product UNIQUE (establishment_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_perto_prod_est ON public.perto_products(establishment_id, is_published);
CREATE INDEX IF NOT EXISTS idx_perto_prod_product ON public.perto_products(product_id);
CREATE INDEX IF NOT EXISTS idx_perto_prod_updated ON public.perto_products(inventory_updated_at);

-- 3. TABELA DE RADAR DE DEMANDA LOCAL (Buscas de consumidores)
CREATE TABLE IF NOT EXISTS public.perto_searches_demand (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  search_term TEXT NOT NULL,
  normalized_term TEXT NOT NULL,
  category TEXT,
  latitude NUMERIC(10,7),
  longitude NUMERIC(10,7),
  city TEXT,
  state TEXT,
  results_count INT NOT NULL DEFAULT 0,
  had_results BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_perto_demand_term ON public.perto_searches_demand(normalized_term);
CREATE INDEX IF NOT EXISTS idx_perto_demand_city ON public.perto_searches_demand(city, created_at DESC);

-- 4. TABELA DE CAMPANHAS PERTO ADS
CREATE TABLE IF NOT EXISTS public.perto_ads_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  establishment_id UUID NOT NULL REFERENCES public.perto_establishments(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('product', 'store')),
  product_id UUID REFERENCES public.products(id) ON DELETE CASCADE,
  ad_format TEXT NOT NULL CHECK (ad_format IN ('SEARCH_SPONSORED_PRODUCT', 'LOCAL_SPONSORED_STORE')),
  title TEXT NOT NULL,
  target_radius_km INT NOT NULL DEFAULT 5,
  daily_budget NUMERIC(10,2) NOT NULL DEFAULT 10.00,
  total_budget NUMERIC(10,2) NOT NULL DEFAULT 50.00,
  spent_amount NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  cpc_amount NUMERIC(10,2) NOT NULL DEFAULT 0.50,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'exhausted', 'completed', 'cancelled')),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ends_at TIMESTAMPTZ,
  impressions_count INT NOT NULL DEFAULT 0,
  clicks_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_perto_ads_biz ON public.perto_ads_campaigns(business_id, status);
CREATE INDEX IF NOT EXISTS idx_perto_ads_est ON public.perto_ads_campaigns(establishment_id, status);

-- 5. TABELA DE EVENTOS DE ANALYTICS DO PERTO
CREATE TABLE IF NOT EXISTS public.perto_analytics_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id UUID REFERENCES public.perto_establishments(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'search', 'search_no_result', 'product_impression', 'product_view',
    'store_view', 'whatsapp_click', 'phone_click', 'directions_click',
    'pickup_click', 'delivery_click'
  )),
  ad_campaign_id UUID REFERENCES public.perto_ads_campaigns(id) ON DELETE SET NULL,
  is_sponsored BOOLEAN NOT NULL DEFAULT false,
  user_ip_hash TEXT,
  session_token TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_perto_events_est ON public.perto_analytics_events(establishment_id, event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_perto_events_campaign ON public.perto_analytics_events(ad_campaign_id, created_at DESC) WHERE ad_campaign_id IS NOT NULL;

-- 6. LEDGER FINANCEIRO IMUTÁVEL DE MÍDIA / CLIQUE CPC
CREATE TABLE IF NOT EXISTS public.perto_ads_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES public.perto_ads_campaigns(id) ON DELETE RESTRICT,
  event_id UUID REFERENCES public.perto_analytics_events(id) ON DELETE SET NULL,
  cpc_charged NUMERIC(10,2) NOT NULL,
  previous_balance NUMERIC(10,2) NOT NULL,
  new_balance NUMERIC(10,2) NOT NULL,
  click_type TEXT NOT NULL,
  ip_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_perto_ledger_camp ON public.perto_ads_ledger(campaign_id, created_at DESC);

-- 7. ATIVAÇÃO DE RLS
ALTER TABLE public.perto_establishments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perto_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perto_searches_demand ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perto_ads_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perto_analytics_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perto_ads_ledger ENABLE ROW LEVEL SECURITY;

-- POLICIES PÚBLICAS (Leitura irrestrita para consumidores em perto.tambli.com.br)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'perto_establishments' AND policyname = 'pe: public read active') THEN
    CREATE POLICY "pe: public read active" ON public.perto_establishments
      FOR SELECT TO anon, authenticated
      USING (status = 'active');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'perto_products' AND policyname = 'pp: public read published') THEN
    CREATE POLICY "pp: public read published" ON public.perto_products
      FOR SELECT TO anon, authenticated
      USING (is_published = true);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'perto_establishments' AND policyname = 'pe: members manage') THEN
    CREATE POLICY "pe: members manage" ON public.perto_establishments
      FOR ALL TO authenticated
      USING (public.fn_is_business_member(business_id, auth.uid()))
      WITH CHECK (public.fn_is_business_member(business_id, auth.uid()));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'perto_products' AND policyname = 'pp: members manage') THEN
    CREATE POLICY "pp: members manage" ON public.perto_products
      FOR ALL TO authenticated
      USING (public.fn_is_business_member(business_id, auth.uid()))
      WITH CHECK (public.fn_is_business_member(business_id, auth.uid()));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'perto_ads_campaigns' AND policyname = 'pac: members manage') THEN
    CREATE POLICY "pac: members manage" ON public.perto_ads_campaigns
      FOR ALL TO authenticated
      USING (public.fn_is_business_member(business_id, auth.uid()))
      WITH CHECK (public.fn_is_business_member(business_id, auth.uid()));
  END IF;
END $$;

-- 8. RPC: BUSCA PÚBLICA GEOLOCALIZADA COM ESTOQUE E PERTO ADS
CREATE OR REPLACE FUNCTION public.fn_search_perto_public(
  p_query TEXT DEFAULT NULL,
  p_user_lat NUMERIC DEFAULT NULL,
  p_user_lng NUMERIC DEFAULT NULL,
  p_radius_km NUMERIC DEFAULT 25.0,
  p_city TEXT DEFAULT NULL,
  p_category TEXT DEFAULT NULL,
  p_limit INT DEFAULT 30,
  p_offset INT DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
  v_results JSONB;
  v_sponsored JSONB;
  v_term TEXT := LOWER(TRIM(COALESCE(p_query, '')));
BEGIN
  -- 1. Resultados Patrocinados (Perto Ads ativos com saldo positivo e raio compatível)
  SELECT COALESCE(jsonb_agg(sub), '[]'::jsonb) INTO v_sponsored
  FROM (
    SELECT
      c.id AS campaign_id,
      true AS is_sponsored,
      'SEARCH_SPONSORED_PRODUCT' AS ad_badge,
      p.id AS product_id,
      COALESCE(pp.custom_name, p.name) AS product_name,
      p.brand,
      p.model,
      COALESCE(p.image_url, '') AS image_url,
      COALESCE(pp.custom_price, p.site_price) AS price,
      pp.stock_quantity,
      pp.inventory_updated_at,
      e.id AS establishment_id,
      e.trade_name AS store_name,
      e.slug AS store_slug,
      e.whatsapp,
      e.phone,
      e.city,
      e.neighborhood,
      e.allow_pickup,
      e.allow_local_delivery,
      e.delivery_fee,
      ROUND(
        CASE WHEN p_user_lat IS NOT NULL AND p_user_lng IS NOT NULL AND e.latitude IS NOT NULL AND e.longitude IS NOT NULL
             THEN (6371 * acos(
                    cos(radians(p_user_lat)) * cos(radians(e.latitude)) *
                    cos(radians(e.longitude) - radians(p_user_lng)) +
                    sin(radians(p_user_lat)) * sin(radians(e.latitude))
                  ))::numeric
             ELSE 0.0 END, 1
      ) AS distance_km
    FROM public.perto_ads_campaigns c
    JOIN public.perto_establishments e ON e.id = c.establishment_id
    JOIN public.products p ON p.id = c.product_id
    JOIN public.perto_products pp ON pp.establishment_id = e.id AND pp.product_id = p.id
    WHERE c.status = 'active'
      AND c.spent_amount < c.total_budget
      AND e.status = 'active'
      AND pp.is_published = true
      AND (
        v_term = ''
        OR LOWER(p.name) LIKE '%' || v_term || '%'
        OR LOWER(COALESCE(p.brand, '')) LIKE '%' || v_term || '%'
        OR LOWER(c.title) LIKE '%' || v_term || '%'
      )
      AND (
        p_user_lat IS NULL
        OR e.latitude IS NULL
        OR (6371 * acos(
              cos(radians(p_user_lat)) * cos(radians(e.latitude)) *
              cos(radians(e.longitude) - radians(p_user_lng)) +
              sin(radians(p_user_lat)) * sin(radians(e.latitude))
            )) <= c.target_radius_km
      )
    ORDER BY c.cpc_amount DESC
    LIMIT 2
  ) sub;

  -- 2. Resultados Orgânicos
  SELECT COALESCE(jsonb_agg(sub), '[]'::jsonb) INTO v_results
  FROM (
    SELECT
      NULL AS campaign_id,
      false AS is_sponsored,
      NULL AS ad_badge,
      p.id AS product_id,
      COALESCE(pp.custom_name, p.name) AS product_name,
      p.brand,
      p.model,
      COALESCE(p.image_url, '') AS image_url,
      COALESCE(pp.custom_price, p.site_price) AS price,
      pp.stock_quantity,
      pp.inventory_updated_at,
      e.id AS establishment_id,
      e.trade_name AS store_name,
      e.slug AS store_slug,
      e.whatsapp,
      e.phone,
      e.city,
      e.neighborhood,
      e.allow_pickup,
      e.allow_local_delivery,
      e.delivery_fee,
      ROUND(
        CASE WHEN p_user_lat IS NOT NULL AND p_user_lng IS NOT NULL AND e.latitude IS NOT NULL AND e.longitude IS NOT NULL
             THEN (6371 * acos(
                    cos(radians(p_user_lat)) * cos(radians(e.latitude)) *
                    cos(radians(e.longitude) - radians(p_user_lng)) +
                    sin(radians(p_user_lat)) * sin(radians(e.latitude))
                  ))::numeric
             ELSE 0.0 END, 1
      ) AS distance_km
    FROM public.perto_products pp
    JOIN public.products p ON p.id = pp.product_id
    JOIN public.perto_establishments e ON e.id = pp.establishment_id
    WHERE e.status = 'active'
      AND pp.is_published = true
      AND (
        v_term = ''
        OR LOWER(p.name) LIKE '%' || v_term || '%'
        OR LOWER(COALESCE(p.brand, '')) LIKE '%' || v_term || '%'
        OR LOWER(COALESCE(p.model, '')) LIKE '%' || v_term || '%'
      )
      AND (
        p_city IS NULL
        OR LOWER(e.city) = LOWER(p_city)
      )
      AND (
        p_user_lat IS NULL
        OR e.latitude IS NULL
        OR (6371 * acos(
              cos(radians(p_user_lat)) * cos(radians(e.latitude)) *
              cos(radians(e.longitude) - radians(p_user_lng)) +
              sin(radians(p_user_lat)) * sin(radians(e.latitude))
            )) <= p_radius_km
      )
    ORDER BY
      distance_km ASC,
      pp.inventory_updated_at DESC
    LIMIT p_limit
    OFFSET p_offset
  ) sub;

  RETURN jsonb_build_object(
    'sponsored', v_sponsored,
    'results', v_results,
    'total_count', jsonb_array_length(v_results) + jsonb_array_length(v_sponsored)
  );
END;
$$;

-- 9. RPC: REGISTRO DE EVENTO & COBRANÇA CPC COM PREVENÇÃO DE FRAUDE
CREATE OR REPLACE FUNCTION public.fn_track_perto_event(
  p_establishment_id UUID,
  p_product_id UUID,
  p_event_type TEXT,
  p_campaign_id UUID DEFAULT NULL,
  p_ip_hash TEXT DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event_id UUID;
  v_campaign public.perto_ads_campaigns%ROWTYPE;
  v_is_chargeable BOOLEAN := false;
  v_new_spent NUMERIC(10,2);
  v_prev_spent NUMERIC(10,2);
BEGIN
  -- Inserir evento
  INSERT INTO public.perto_analytics_events (
    establishment_id,
    product_id,
    event_type,
    ad_campaign_id,
    is_sponsored,
    user_ip_hash,
    metadata
  ) VALUES (
    p_establishment_id,
    p_product_id,
    p_event_type,
    p_campaign_id,
    (p_campaign_id IS NOT NULL),
    p_ip_hash,
    p_metadata
  )
  RETURNING id INTO v_event_id;

  -- Se for clique patrocinado (whatsapp_click, directions_click, product_view), validar deduplicação de cliques
  IF p_campaign_id IS NOT NULL AND p_event_type IN ('whatsapp_click', 'directions_click', 'phone_click', 'product_view') THEN
    -- Prevenção de fraude: não cobrar cliques repetidos do mesmo IP nos últimos 5 minutos
    IF p_ip_hash IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.perto_ads_ledger
      WHERE campaign_id = p_campaign_id
        AND ip_hash = p_ip_hash
        AND created_at > now() - interval '5 minutes'
    ) THEN
      v_is_chargeable := false;
    ELSE
      v_is_chargeable := true;
    END IF;

    IF v_is_chargeable THEN
      SELECT * INTO v_campaign
      FROM public.perto_ads_campaigns
      WHERE id = p_campaign_id
      FOR UPDATE;

      IF FOUND AND v_campaign.status = 'active' AND (v_campaign.spent_amount + v_campaign.cpc_amount <= v_campaign.total_budget) THEN
        v_prev_spent := v_campaign.spent_amount;
        v_new_spent := v_prev_spent + v_campaign.cpc_amount;

        UPDATE public.perto_ads_campaigns
        SET
          spent_amount = v_new_spent,
          clicks_count = clicks_count + 1,
          status = CASE WHEN v_new_spent >= total_budget THEN 'exhausted' ELSE status END,
          updated_at = now()
        WHERE id = v_campaign.id;

        -- Registrar no Ledger Imutável
        INSERT INTO public.perto_ads_ledger (
          campaign_id,
          event_id,
          cpc_charged,
          previous_balance,
          new_balance,
          click_type,
          ip_hash
        ) VALUES (
          v_campaign.id,
          v_event_id,
          v_campaign.cpc_amount,
          (v_campaign.total_budget - v_prev_spent),
          (v_campaign.total_budget - v_new_spent),
          p_event_type,
          p_ip_hash
        );
      END IF;
    END IF;
  END IF;

  RETURN jsonb_build_object('success', true, 'event_id', v_event_id);
END;
$$;

-- 10. RPC: PUBLICAÇÃO DE PRODUTO COM VALIDAÇÃO FREEMIUM (10 PRODUTOS)
CREATE OR REPLACE FUNCTION public.fn_publish_perto_product(
  p_establishment_id UUID,
  p_product_id UUID,
  p_is_published BOOLEAN DEFAULT true,
  p_custom_price NUMERIC DEFAULT NULL,
  p_stock_quantity INT DEFAULT 1
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_est public.perto_establishments%ROWTYPE;
  v_published_count INT;
  v_biz_id UUID;
BEGIN
  SELECT * INTO v_est
  FROM public.perto_establishments
  WHERE id = p_establishment_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Estabelecimento % não encontrado.', p_establishment_id;
  END IF;

  v_biz_id := v_est.business_id;

  -- Se estiver tentando publicar (is_published = true), verificar limite
  IF p_is_published THEN
    SELECT COUNT(*) INTO v_published_count
    FROM public.perto_products
    WHERE establishment_id = p_establishment_id
      AND is_published = true
      AND product_id <> p_product_id;

    IF v_est.plan_type = 'free' AND v_published_count >= v_est.max_free_products THEN
      RETURN jsonb_build_object(
        'success', false,
        'code', 'LIMIT_REACHED',
        'message', 'Você atingiu o limite gratuito de ' || v_est.max_free_products || ' produtos publicados. Faça upgrade para o Perto Pro para publicar produtos ilimitados.',
        'current_count', v_published_count,
        'max_allowed', v_est.max_free_products
      );
    END IF;
  END IF;

  -- Inserir ou atualizar na tabela perto_products
  INSERT INTO public.perto_products (
    establishment_id,
    business_id,
    product_id,
    is_published,
    custom_price,
    stock_quantity,
    inventory_updated_at,
    updated_at
  ) VALUES (
    p_establishment_id,
    v_biz_id,
    p_product_id,
    p_is_published,
    p_custom_price,
    p_stock_quantity,
    now(),
    now()
  )
  ON CONFLICT (establishment_id, product_id)
  DO UPDATE SET
    is_published = p_is_published,
    custom_price = COALESCE(p_custom_price, public.perto_products.custom_price),
    stock_quantity = p_stock_quantity,
    inventory_updated_at = now(),
    updated_at = now();

  RETURN jsonb_build_object(
    'success', true,
    'product_id', p_product_id,
    'is_published', p_is_published
  );
END;
$$;

-- Permissões
GRANT EXECUTE ON FUNCTION public.fn_search_perto_public TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_track_perto_event TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fn_publish_perto_product TO authenticated;

COMMIT;
