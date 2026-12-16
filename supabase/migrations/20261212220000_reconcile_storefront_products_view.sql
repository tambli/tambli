-- ============================================================================
-- RECONCILIAÇÃO DA VIEW PÚBLICA `storefront_products`
-- ============================================================================
-- Contexto (evidência em ambiente local/homologação):
--   A view aplicada no banco divergiu das migrations 025/030 e passou a expor
--   colunas achatadas (id, name, price, slug, status, ...) em vez do contrato
--   canônico `{ product jsonb, store_meta jsonb }` consumido pelo SITE e pelos
--   scripts de SEO/sitemap.
--
-- Esta migration é NÃO-destrutiva de dados: apenas recria a VIEW sanitizadora
-- pública no formato canônico. Nenhuma tabela ou registro é removido.
-- ============================================================================

BEGIN;

DROP VIEW IF EXISTS public.storefront_products;

CREATE VIEW public.storefront_products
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
WHERE (upper(p.status) = 'ACTIVE'::text)
  AND (COALESCE(m.published, true) = true);

REVOKE ALL ON TABLE public.storefront_products FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.storefront_products TO anon, authenticated, service_role;

COMMIT;
