-- =============================================================================
-- MIGRATION 042 — TAMBLI COMPRAS (Módulo de Compras & Inteligência de Mercado)
-- =============================================================================
-- Suporte ao módulo Compras no apps/platform:
-- 1. purchases_analyses: histórico de pesquisas e análises de viabilidade
-- 2. purchases_suppliers: diretório de fornecedores (com suporte a Pro)
-- 3. purchases_product_radar: oportunidades detectadas pelo Radar de Compra
-- =============================================================================

BEGIN;

-- 1. TABELA DE ANÁLISES DE COMPRAS (HISTÓRICO)
CREATE TABLE IF NOT EXISTS public.purchases_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  search_query TEXT NOT NULL,
  search_type TEXT NOT NULL DEFAULT 'text' CHECK (search_type IN ('text', 'url', 'barcode', 'sku')),
  product_name TEXT NOT NULL,
  product_brand TEXT,
  product_model TEXT,
  product_gtin TEXT,
  user_cost NUMERIC(10,2),
  target_channel TEXT NOT NULL DEFAULT 'mercadolivre',
  observed_price NUMERIC(10,2),
  estimated_fees NUMERIC(10,2),
  estimated_shipping NUMERIC(10,2),
  estimated_net_profit NUMERIC(10,2),
  verdict TEXT NOT NULL CHECK (verdict IN ('green', 'yellow', 'red')),
  max_recommended_cost NUMERIC(10,2),
  market_data JSONB DEFAULT '[]'::jsonb,
  match_confidence INTEGER DEFAULT 90 CHECK (match_confidence BETWEEN 0 AND 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_purchases_analyses_biz ON public.purchases_analyses(business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_purchases_analyses_gtin ON public.purchases_analyses(product_gtin);

-- 2. TABELA DE FORNECEDORES
CREATE TABLE IF NOT EXISTS public.purchases_suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID REFERENCES public.businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Geral',
  location TEXT,
  min_order_units INTEGER DEFAULT 1,
  min_order_amount NUMERIC(10,2) DEFAULT 0,
  price_range TEXT,
  whatsapp TEXT,
  website TEXT,
  is_verified BOOLEAN NOT NULL DEFAULT true,
  is_pro_only BOOLEAN NOT NULL DEFAULT false,
  products_served JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_purchases_suppliers_biz ON public.purchases_suppliers(business_id, category);

-- 3. TABELA DO RADAR DE OPORTUNIDADES
CREATE TABLE IF NOT EXISTS public.purchases_product_radar (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  gtin TEXT,
  avg_market_price NUMERIC(10,2) NOT NULL,
  supplier_cost NUMERIC(10,2) NOT NULL,
  estimated_margin_percent NUMERIC(5,2) NOT NULL,
  verdict TEXT NOT NULL DEFAULT 'green' CHECK (verdict IN ('green', 'yellow', 'red')),
  badge TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_purchases_radar_active ON public.purchases_product_radar(is_active, category);

-- 4. SEED INICIAL DE FORNECEDORES VERIFICADOS (Dados corporativos para demonstração real)
INSERT INTO public.purchases_suppliers (
  name, category, location, min_order_units, min_order_amount, price_range,
  whatsapp, website, is_verified, is_pro_only, products_served
) VALUES
  ('Distribuidora Áudio & Foto Brasil', 'Áudio & Vídeo', 'São Paulo - SP', 5, 1500.00, 'R$ 650 - R$ 900', '11988887777', 'https://distribuidoraaudio.com.br', true, false, '["Hollyland", "Lark M2", "DJI Mic", "Boya", "Rode"]'::jsonb),
  ('MegaTech Importadora de Ferramentas', 'Ferramentas', 'Curitiba - PR', 10, 800.00, 'R$ 75 - R$ 180', '41977776666', 'https://megatechimport.com.br', true, false, '["Parafusadeiras", "Furadeiras", "Kits Ferramentas", "BOM-9960"]'::jsonb),
  ('EletroAtacado Sul', 'Eletrônicos', 'Joinville - SC', 12, 2000.00, 'R$ 120 - R$ 450', '47966665555', 'https://eletroatacadosul.com.br', true, true, '["Smartwatch", "Fones TWS", "Carregadores", "Cabos"]'::jsonb),
  ('Importadora Central Tech', 'Áudio & Vídeo', 'Campinas - SP', 3, 2500.00, 'R$ 500 - R$ 1200', '19955554444', 'https://centraltechimport.com.br', true, true, '["Hollyland", "Sony", "Canon", "Microfones Sem Fio"]'::jsonb)
ON CONFLICT DO NOTHING;

-- 5. SEED INICIAL DE OPORTUNIDADES DO RADAR
INSERT INTO public.purchases_product_radar (
  title, category, gtin, avg_market_price, supplier_cost, estimated_margin_percent, verdict, badge
) VALUES
  ('Microfone Hollyland Lark M2 USB-C', 'Áudio & Vídeo', '789123456001', 949.00, 620.00, 26.50, 'green', 'Alta Demanda'),
  ('Parafusadeira 12V Bivolt com Maleta', 'Ferramentas', '789123456002', 159.90, 78.00, 34.00, 'green', 'Giro Rápido'),
  ('Fone Bluetooth TWS Cancelamento Ruído', 'Eletrônicos', '789123456003', 189.00, 110.00, 18.20, 'yellow', 'Margem Média'),
  ('Lâmpada LED Smart Wi-Fi 10W RGB', 'Casa Inteligente', '789123456004', 49.90, 38.00, 6.50, 'red', 'Margem Baixa')
ON CONFLICT DO NOTHING;

-- 6. RLS
ALTER TABLE public.purchases_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchases_suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchases_product_radar ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_purchases_analyses_isolation ON public.purchases_analyses;
CREATE POLICY p_purchases_analyses_isolation ON public.purchases_analyses
  FOR ALL TO authenticated
  USING (
    business_id IN (
      SELECT bm.business_id FROM public.business_members bm WHERE bm.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS p_purchases_suppliers_read ON public.purchases_suppliers;
CREATE POLICY p_purchases_suppliers_read ON public.purchases_suppliers
  FOR SELECT TO authenticated, anon
  USING (true);

DROP POLICY IF EXISTS p_purchases_radar_read ON public.purchases_product_radar;
CREATE POLICY p_purchases_radar_read ON public.purchases_product_radar
  FOR SELECT TO authenticated, anon
  USING (is_active = true);

COMMIT;
