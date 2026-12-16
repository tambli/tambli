-- ============================================================================
-- TAMBLI FISCAL INTELLIGENCE — RODADA 6: INTEGRAÇÃO COMPLETA (NÃO-DESTRUTIVA)
-- ============================================================================
-- 1. Ficha fiscal individual por SKU integrada ao catálogo mestre
-- 2. Notas fiscais de entrada (XML de fornecedores + análise de créditos)
-- 3. Configuração individual por canal (Site, ML, Shopee, Magalu, Shein, Amazon)
-- 4. Central de aprovação contábil persistida no banco (impede bypass via frontend)
-- 5. Grants de leitura para service_role auditar produtos e pedidos reais
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.fiscal_product_profiles (
  sku                       TEXT PRIMARY KEY,
  product_id                UUID,
  product_name              TEXT NOT NULL,
  ncm                       TEXT NOT NULL,
  cest                      TEXT,
  gtin                      TEXT,
  origin                    TEXT NOT NULL DEFAULT '0',
  cfop_internal             TEXT NOT NULL DEFAULT '5102',
  cfop_interstate           TEXT NOT NULL DEFAULT '6102',
  cst_icms                  TEXT NOT NULL DEFAULT '00',
  cst_pis_cofins            TEXT NOT NULL DEFAULT '01',
  monofasico_pis_cofins     BOOLEAN NOT NULL DEFAULT FALSE,
  has_icms_st               BOOLEAN NOT NULL DEFAULT FALSE,
  mva_pct                   NUMERIC(8, 4) NOT NULL DEFAULT 0,
  ipi_rate_pct              NUMERIC(8, 4) NOT NULL DEFAULT 0,
  ibs_cbs_cst               TEXT NOT NULL DEFAULT '000',
  ibs_cbs_class_trib        TEXT NOT NULL DEFAULT '000001',
  legal_basis               TEXT,
  reference_doc             TEXT,
  confidence_pct            INT NOT NULL DEFAULT 0,
  approval_status           TEXT NOT NULL DEFAULT 'pending_review' CHECK (approval_status IN ('pending_review', 'approved', 'blocked')),
  approved_by               TEXT,
  approved_at               TIMESTAMPTZ,
  version                   INT NOT NULL DEFAULT 1,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.fiscal_inbound_invoices (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  access_key                TEXT UNIQUE NOT NULL,
  numero                    INT NOT NULL,
  serie                     INT NOT NULL DEFAULT 1,
  supplier_cnpj             TEXT NOT NULL,
  supplier_name             TEXT NOT NULL,
  supplier_uf               TEXT NOT NULL,
  issued_at                 TIMESTAMPTZ,
  total_products            NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_invoice             NUMERIC(14, 2) NOT NULL DEFAULT 0,
  highlighted_icms          NUMERIC(14, 2) NOT NULL DEFAULT 0,
  highlighted_pis           NUMERIC(14, 2) NOT NULL DEFAULT 0,
  highlighted_cofins        NUMERIC(14, 2) NOT NULL DEFAULT 0,
  eligible_icms_credit      NUMERIC(14, 2) NOT NULL DEFAULT 0,
  eligible_pis_cofins_credit NUMERIC(14, 2) NOT NULL DEFAULT 0,
  credit_review_status      TEXT NOT NULL DEFAULT 'pending_accountant' CHECK (credit_review_status IN ('pending_accountant', 'approved', 'not_eligible')),
  items_snapshot            JSONB NOT NULL DEFAULT '[]'::jsonb,
  divergences               JSONB NOT NULL DEFAULT '[]'::jsonb,
  xml_raw                   TEXT NOT NULL,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.fiscal_channel_settings (
  channel                   TEXT PRIMARY KEY,
  emission_mode             TEXT NOT NULL DEFAULT 'manual' CHECK (emission_mode IN ('manual', 'automatic', 'disabled')),
  responsible_emitter       TEXT NOT NULL DEFAULT 'bling' CHECK (responsible_emitter IN ('bling', 'tambli_flow')),
  trigger_event             TEXT NOT NULL DEFAULT 'payment_approved',
  default_natureza          TEXT NOT NULL DEFAULT 'Venda de mercadoria a não contribuinte',
  serie                     INT NOT NULL DEFAULT 1,
  auto_distribute           BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.fiscal_channel_settings (channel, emission_mode, responsible_emitter, trigger_event)
VALUES
  ('site', 'manual', 'bling', 'payment_approved'),
  ('mercadolivre', 'manual', 'bling', 'ready_to_invoice'),
  ('shopee', 'manual', 'bling', 'order_paid'),
  ('magalu', 'manual', 'bling', 'order_approved'),
  ('shein', 'manual', 'bling', 'order_approved'),
  ('amazon', 'manual', 'bling', 'order_approved')
ON CONFLICT (channel) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.fiscal_accountant_reviews (
  id                        TEXT PRIMARY KEY,
  topic                     TEXT NOT NULL,
  current_value             TEXT NOT NULL,
  status                    TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  notes                     TEXT,
  reviewed_by               TEXT,
  reviewed_at               TIMESTAMPTZ,
  version                   INT NOT NULL DEFAULT 1,
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.fiscal_accountant_reviews (id, topic, current_value, status, notes)
VALUES
  ('regime_tributario', 'Regime Tributário (CRT 3: Lucro Presumido vs Lucro Real)', 'CRT 3 (pendente definir Presumido ou Real)', 'pending', 'Confirmar regime exato para alíquotas de PIS/COFINS (0,65%/3,00% cumulativo vs 1,65%/7,60% não-cumulativo).'),
  ('icms_sp_padrao', 'Alíquota interna ICMS-SP e DIFAL EC 87/2015', '18% SP + DIFAL consumidor final não contribuinte', 'pending', 'Confirmar eventuais reduções de base ou benefícios fiscais em SP.'),
  ('icms_st_catalogo', 'Enquadramento ICMS-ST / CEST por família de SKU', 'Sem ST por padrão até validação por NCM/UF', 'pending', 'Revisar protocolos ST interestaduais dos NCMs 8518, 8544, 8504 e 9405.'),
  ('ibs_cbs_2026', 'Reforma Tributária 2026 (IBS 0,10% + CBS 0,90% — NT 2025.002)', 'CST 000 · cClassTrib 000001', 'pending', 'Homologado tecnicamente na SEFAZ-SP; aguarda visto contábil.')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.fiscal_product_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fiscal_inbound_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fiscal_channel_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fiscal_accountant_reviews ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'fiscal_product_profiles', 'fiscal_inbound_invoices',
    'fiscal_channel_settings', 'fiscal_accountant_reviews'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "hub_admins_all_%s" ON public.%I', tbl, tbl);
    EXECUTE format('CREATE POLICY "hub_admins_all_%s" ON public.%I FOR ALL TO authenticated USING (public.fn_is_hub_admin()) WITH CHECK (public.fn_is_hub_admin())', tbl, tbl);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated, service_role', tbl);
  END LOOP;

  -- Grants somente-leitura para o backend (service_role) auditar catálogo e pedidos reais
  FOREACH tbl IN ARRAY ARRAY['products', 'product_store_metadata', 'ads', 'store_orders', 'store_order_items', 'marketplace_listings'] LOOP
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = tbl) THEN
      EXECUTE format('GRANT SELECT ON public.%I TO service_role', tbl);
    END IF;
  END LOOP;
END $$;
