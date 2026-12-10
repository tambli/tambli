-- =============================================================================
-- Migration 030: Watertight Data Leak Protection
-- Absolute protection against data leakage for costs, suppliers, and credentials
-- =============================================================================

-- 1. PROTEGER TABELA PRODUCTS CONTRA QUALQUER ACESSO PÚBLICO DIRETO
-- Remove políticas abertas que poderiam expor colunas de custo e fornecedor
DROP POLICY IF EXISTS "products_public_read_active" ON public.products;
REVOKE ALL ON TABLE public.products FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.products TO authenticated, service_role;

-- 2. PROTEGER TABELA PRODUCT_STORE_METADATA CONTRA QUALQUER ACESSO PÚBLICO DIRETO
DROP POLICY IF EXISTS "product_metadata_public_read_published" ON public.product_store_metadata;
REVOKE ALL ON TABLE public.product_store_metadata FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.product_store_metadata TO authenticated, service_role;

-- 3. PROTEGER TABELA INTEGRATION_CONFIGS
REVOKE ALL ON TABLE public.integration_configs FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.integration_configs TO authenticated, service_role;

-- 4. VIEW SANITIZADORA SEGURA (SECURITY BARRIER) PARA A VITRINE PÚBLICA (SITE)
-- Apenas os campos comerciais seguros são projetados.
-- Todos os custos, notas e fornecedores são fisicamente removidos.
CREATE OR REPLACE VIEW public.storefront_products
WITH (security_barrier = true, security_invoker = false) AS
SELECT 
    p.id,
    p.created_at,
    (
      to_jsonb(p.*) - ARRAY[
        'cost_purchase'::text, 
        'freight_purchase'::text, 
        'packaging_cost'::text, 
        'other_costs'::text, 
        'cost_freight'::text,
        'cost_packaging'::text,
        'cost_other'::text,
        'supplier_id'::text, 
        'notes'::text, 
        'reserved_stock'::text, 
        'min_stock'::text,
        'created_by'::text,
        'user_id'::text
      ]
    ) AS product,
    CASE
        WHEN (m.id IS NOT NULL) THEN (
          to_jsonb(m.*) - ARRAY[
            'internal_notes'::text, 
            'cost_override'::text
          ]
        )
        ELSE NULL::jsonb
    END AS store_meta
FROM public.products p
LEFT JOIN public.product_store_metadata m ON (m.product_id = p.id)
WHERE (upper(p.status) = 'ACTIVE'::text) AND (COALESCE(m.published, true) = true);

-- Apenas SELECT concedido ao público para a vitrine
REVOKE ALL ON TABLE public.storefront_products FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.storefront_products TO anon, authenticated, service_role;

-- 5. BLINDAR CLIENTES E PEDIDOS CONTRA ACESSO ANÔNIMO
REVOKE ALL ON TABLE public.customers FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.orders FROM PUBLIC, anon;
