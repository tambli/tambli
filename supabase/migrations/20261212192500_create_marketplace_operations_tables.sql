-- ============================================================================
-- TAMBLI MARKETPLACE — TABELAS OPERACIONAIS
-- ============================================================================
-- Migration incremental:
--   1. public.marketplace_questions       (perguntas e respostas de anúncios)
--   2. public.marketplace_support_tickets (suporte bidirecional Seller ↔ HUB)
--   3. public.marketplace_offer_views     (telemetria de visitas por oferta)
--   4. public.marketplace_order_nfe       (emissão e registro de NF-e por pedido)
--
-- Não altera nenhuma tabela existente do FLOW, HUB ou SITE.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. public.marketplace_questions
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.marketplace_questions (
  id TEXT PRIMARY KEY,
  seller_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  product_title TEXT NOT NULL DEFAULT '',
  buyer_name TEXT NOT NULL DEFAULT '',
  question TEXT NOT NULL,
  answer TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'answered', 'hidden')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  answered_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_marketplace_questions_seller_created
  ON public.marketplace_questions (seller_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketplace_questions_product_created
  ON public.marketplace_questions (product_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketplace_questions_status
  ON public.marketplace_questions (status);

ALTER TABLE public.marketplace_questions ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 2. public.marketplace_support_tickets
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.marketplace_support_tickets (
  id TEXT PRIMARY KEY,
  seller_id TEXT NOT NULL,
  seller_name TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'geral',
  priority TEXT NOT NULL DEFAULT 'normal',
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  messages JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_marketplace_support_tickets_seller_updated
  ON public.marketplace_support_tickets (seller_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketplace_support_tickets_status_updated
  ON public.marketplace_support_tickets (status, updated_at DESC);

ALTER TABLE public.marketplace_support_tickets ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 3. public.marketplace_offer_views
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.marketplace_offer_views (
  id TEXT PRIMARY KEY,
  seller_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  sku TEXT NOT NULL DEFAULT '',
  channel TEXT NOT NULL DEFAULT 'site',
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_marketplace_offer_views_seller_viewed
  ON public.marketplace_offer_views (seller_id, viewed_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketplace_offer_views_product_viewed
  ON public.marketplace_offer_views (product_id, viewed_at DESC);

ALTER TABLE public.marketplace_offer_views ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 4. public.marketplace_order_nfe
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.marketplace_order_nfe (
  order_id TEXT PRIMARY KEY,
  seller_id TEXT NOT NULL,
  nfe_key TEXT,
  nfe_number TEXT,
  nfe_series TEXT,
  nfe_xml_url TEXT,
  nfe_danfe_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'issued', 'cancelled')),
  issued_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_marketplace_order_nfe_seller_updated
  ON public.marketplace_order_nfe (seller_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_marketplace_order_nfe_status
  ON public.marketplace_order_nfe (status);

ALTER TABLE public.marketplace_order_nfe ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 5. RLS Policies (idempotentes, seguindo padrão marketplace_store_state)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  -- marketplace_questions
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'marketplace_questions'
      AND policyname = 'marketplace_questions_read'
  ) THEN
    CREATE POLICY marketplace_questions_read
      ON public.marketplace_questions
      FOR SELECT
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'marketplace_questions'
      AND policyname = 'marketplace_questions_write'
  ) THEN
    CREATE POLICY marketplace_questions_write
      ON public.marketplace_questions
      FOR ALL
      USING ((SELECT auth.role()) IN ('authenticated', 'anon', 'service_role'))
      WITH CHECK ((SELECT auth.role()) IN ('authenticated', 'anon', 'service_role'));
  END IF;

  -- marketplace_support_tickets
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'marketplace_support_tickets'
      AND policyname = 'marketplace_support_tickets_read'
  ) THEN
    CREATE POLICY marketplace_support_tickets_read
      ON public.marketplace_support_tickets
      FOR SELECT
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'marketplace_support_tickets'
      AND policyname = 'marketplace_support_tickets_write'
  ) THEN
    CREATE POLICY marketplace_support_tickets_write
      ON public.marketplace_support_tickets
      FOR ALL
      USING ((SELECT auth.role()) IN ('authenticated', 'anon', 'service_role'))
      WITH CHECK ((SELECT auth.role()) IN ('authenticated', 'anon', 'service_role'));
  END IF;

  -- marketplace_offer_views
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'marketplace_offer_views'
      AND policyname = 'marketplace_offer_views_read'
  ) THEN
    CREATE POLICY marketplace_offer_views_read
      ON public.marketplace_offer_views
      FOR SELECT
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'marketplace_offer_views'
      AND policyname = 'marketplace_offer_views_write'
  ) THEN
    CREATE POLICY marketplace_offer_views_write
      ON public.marketplace_offer_views
      FOR ALL
      USING ((SELECT auth.role()) IN ('authenticated', 'anon', 'service_role'))
      WITH CHECK ((SELECT auth.role()) IN ('authenticated', 'anon', 'service_role'));
  END IF;

  -- marketplace_order_nfe
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'marketplace_order_nfe'
      AND policyname = 'marketplace_order_nfe_read'
  ) THEN
    CREATE POLICY marketplace_order_nfe_read
      ON public.marketplace_order_nfe
      FOR SELECT
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'marketplace_order_nfe'
      AND policyname = 'marketplace_order_nfe_write'
  ) THEN
    CREATE POLICY marketplace_order_nfe_write
      ON public.marketplace_order_nfe
      FOR ALL
      USING ((SELECT auth.role()) IN ('authenticated', 'anon', 'service_role'))
      WITH CHECK ((SELECT auth.role()) IN ('authenticated', 'anon', 'service_role'));
  END IF;
END $$;
