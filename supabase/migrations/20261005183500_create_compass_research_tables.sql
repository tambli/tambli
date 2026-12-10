-- ==============================================================================
-- TAMBLI COMPASS / INTELIGÊNCIA DE COMPRAS & BROWSER AGENT
-- Migração para tabelas de pesquisas de mercado, cotações e viabilidade econômica
-- ==============================================================================

-- 1. Fila e Histórico de Tarefas de Pesquisa
CREATE TABLE IF NOT EXISTS public.compass_research_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID REFERENCES public.businesses(id) ON DELETE SET NULL,
    product_name TEXT NOT NULL,
    sku TEXT,
    query TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed')),
    parameters JSONB DEFAULT '{}'::jsonb,
    results_summary JSONB DEFAULT '{}'::jsonb,
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Índices de consulta rápida
CREATE INDEX IF NOT EXISTS idx_compass_research_jobs_business ON public.compass_research_jobs(business_id);
CREATE INDEX IF NOT EXISTS idx_compass_research_jobs_status ON public.compass_research_jobs(status);
CREATE INDEX IF NOT EXISTS idx_compass_research_jobs_created ON public.compass_research_jobs(created_at DESC);

-- 2. Cotações de Mercado Coletadas pelo Agente (Browser Use / APIs)
CREATE TABLE IF NOT EXISTS public.compass_research_quotes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id UUID NOT NULL REFERENCES public.compass_research_jobs(id) ON DELETE CASCADE,
    store_name TEXT NOT NULL,
    product_title TEXT NOT NULL,
    price NUMERIC(12, 2) NOT NULL,
    original_price NUMERIC(12, 2),
    currency TEXT NOT NULL DEFAULT 'BRL',
    availability TEXT DEFAULT 'Em estoque',
    shipping_estimate NUMERIC(12, 2) DEFAULT 0,
    product_url TEXT,
    seller_rating NUMERIC(3, 2),
    condition TEXT DEFAULT 'Novo',
    snapshot_date TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_compass_quotes_job ON public.compass_research_quotes(job_id);
CREATE INDEX IF NOT EXISTS idx_compass_quotes_price ON public.compass_research_quotes(price);

-- 3. Relatórios de Viabilidade Econômica e Margem (Tambli Compass)
CREATE TABLE IF NOT EXISTS public.compass_viability_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id UUID REFERENCES public.compass_research_jobs(id) ON DELETE CASCADE,
    business_id UUID REFERENCES public.businesses(id) ON DELETE SET NULL,
    product_name TEXT NOT NULL,
    cost_price NUMERIC(12, 2),
    market_avg_price NUMERIC(12, 2) NOT NULL,
    market_min_price NUMERIC(12, 2) NOT NULL,
    market_max_price NUMERIC(12, 2) NOT NULL,
    estimated_taxes NUMERIC(12, 2),
    estimated_fees NUMERIC(12, 2),
    estimated_shipping NUMERIC(12, 2) DEFAULT 0,
    estimated_profit NUMERIC(12, 2),
    margin_percentage NUMERIC(5, 2),
    recommendation TEXT NOT NULL CHECK (recommendation IN ('COMPENSA_COMPRAR', 'ATENCAO_MARGEM_BAIXA', 'NAO_COMPENSA')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_compass_viability_business ON public.compass_viability_reports(business_id);
CREATE INDEX IF NOT EXISTS idx_compass_viability_created ON public.compass_viability_reports(created_at DESC);

-- Habilitar RLS em conformidade com as regras do Tambli
ALTER TABLE public.compass_research_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.compass_research_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.compass_viability_reports ENABLE ROW LEVEL SECURITY;

-- Políticas de Acesso
CREATE POLICY "Permitir leitura para todos os usuários autenticados e anon em dev"
    ON public.compass_research_jobs FOR SELECT
    USING (true);

CREATE POLICY "Permitir inserção e atualização de jobs de pesquisa"
    ON public.compass_research_jobs FOR ALL
    USING (true)
    WITH CHECK (true);

CREATE POLICY "Permitir leitura de cotações"
    ON public.compass_research_quotes FOR SELECT
    USING (true);

CREATE POLICY "Permitir gravação de cotações"
    ON public.compass_research_quotes FOR ALL
    USING (true)
    WITH CHECK (true);

CREATE POLICY "Permitir leitura de relatórios de viabilidade"
    ON public.compass_viability_reports FOR SELECT
    USING (true);

CREATE POLICY "Permitir gravação de relatórios de viabilidade"
    ON public.compass_viability_reports FOR ALL
    USING (true)
    WITH CHECK (true);
