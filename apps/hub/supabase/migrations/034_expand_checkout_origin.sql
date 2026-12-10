-- =============================================================================
-- MIGRATION 034 — Expand checkout_sessions origin constraint
-- =============================================================================
-- Problema: fn_checkout_cart e fn_create_preorder precisam de origins
-- 'commerce_order' e 'preorder' que não existiam no chk_checkout_origin (031).
-- Solução: DROP + ADD constraint com valores expandidos.
-- SEGURO: não perde dados, apenas amplia os valores permitidos.
-- =============================================================================

BEGIN;

-- Remover constraint antiga e recriar com valores ampliados
ALTER TABLE public.checkout_sessions
  DROP CONSTRAINT IF EXISTS chk_checkout_origin;

ALTER TABLE public.checkout_sessions
  ADD CONSTRAINT chk_checkout_origin CHECK (origin IN (
    'marketplace', 'store', 'payment_link', 'services',
    'budget', 'recurring', 'reservation', 'order', 'rental', 'event',
    -- ONDA 2: Commerce Engine
    'commerce_order',   -- pedidos via fn_checkout_cart
    'preorder'          -- encomendas via fn_create_preorder
  ));

COMMENT ON COLUMN public.checkout_sessions.origin IS
  'Origem da sessão de checkout. commerce_order = loja própria (ONDA 2). preorder = encomenda.';

COMMIT;
