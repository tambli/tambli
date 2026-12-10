-- TEKNIX — RLS de produção
--
-- Protege dados operacionais, fiscais e de integrações. A loja pública usa
-- somente a view `storefront_products`; nenhum custo, fornecedor ou token é
-- exposto ao navegador. Service role continua exclusiva de rotas/Edge
-- Functions no servidor e ignora RLS por definição.

BEGIN;

CREATE OR REPLACE FUNCTION public.fn_is_hub_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.status = 'ACTIVE'
      AND (COALESCE((to_jsonb(p)->>'is_master')::boolean, false) OR p.role::text IN ('MASTER', 'ADMIN'))
  );
$$;

CREATE OR REPLACE FUNCTION public.fn_is_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.status = 'ACTIVE'
      AND (COALESCE((to_jsonb(p)->>'is_master')::boolean, false) OR p.role::text IN ('MASTER', 'ADMIN', 'GERENTE'))
  );
$$;

REVOKE ALL ON FUNCTION public.fn_is_hub_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_is_staff() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_is_hub_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_is_staff() TO authenticated;

-- Remove toda policy permissiva de tabelas exclusivamente internas e cria uma
-- única regra para a equipe ativa. Esse bloco só atua em tabelas existentes,
-- portanto pode ser aplicado com segurança em ambientes parciais.
DO $$
DECLARE
  target_table text;
  current_policy record;
  internal_tables text[] := ARRAY[
    'suppliers', 'supplier_contacts', 'supplier_catalogs',
    'marketplaces', 'marketplace_connections', 'marketplace_listings',
    'marketplace_webhook_events', 'marketplace_orders',
    'marketplace_order_items', 'marketplace_messages',
    'marketplace_fee_rules', 'marketplace_fee_history',
    'marketplace_shipping_rates', 'purchases', 'purchase_items', 'sales',
    'sale_items', 'stock_movements', 'inventory_movements',
    'stock_reservations', 'audit_logs', 'integration_logs', 'webhook_events',
    'pending_product_matches', 'listing_price_history', 'sync_events',
    'internal_conversations', 'internal_messages', 'ml_listings',
    'ml_listing_images', 'ml_listing_variations',
    'melhor_envio_webhook_events', 'store_fiscal_logs', 'stock_notifications'
  ];
BEGIN
  FOREACH target_table IN ARRAY internal_tables LOOP
    IF to_regclass('public.' || target_table) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', target_table);
      FOR current_policy IN
        SELECT policyname FROM pg_policies
        WHERE schemaname = 'public' AND tablename = target_table
      LOOP
        EXECUTE format('DROP POLICY %I ON public.%I', current_policy.policyname, target_table);
      END LOOP;
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.fn_is_staff()) WITH CHECK (public.fn_is_staff())',
        target_table || '_staff_only', target_table
      );
    END IF;
  END LOOP;
END $$;

-- Perfis e permissões: o usuário vê o próprio perfil; somente administração
-- pode alterar papéis, status e permissões.
ALTER TABLE IF EXISTS public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "profiles_own_read" ON public.profiles;
DROP POLICY IF EXISTS "profiles_admin_manage" ON public.profiles;
DROP POLICY IF EXISTS "Authenticated can read profiles" ON public.profiles;
DROP POLICY IF EXISTS "Allow full access to authenticated users on profiles" ON public.profiles;
CREATE POLICY "profiles_own_read" ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.fn_is_hub_admin());
CREATE POLICY "profiles_admin_manage" ON public.profiles
  FOR ALL TO authenticated
  USING (public.fn_is_hub_admin()) WITH CHECK (public.fn_is_hub_admin());

DO $$
DECLARE target_table text; current_policy record;
BEGIN
  FOREACH target_table IN ARRAY ARRAY['permissions', 'role_permissions', 'user_permissions'] LOOP
    IF to_regclass('public.' || target_table) IS NOT NULL THEN
      FOR current_policy IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = target_table LOOP
        EXECUTE format('DROP POLICY %I ON public.%I', current_policy.policyname, target_table);
      END LOOP;
      IF target_table = 'user_permissions' THEN
        EXECUTE 'CREATE POLICY user_permissions_own_read ON public.user_permissions FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.fn_is_hub_admin())';
      ELSE
        EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.fn_is_staff())', target_table || '_staff_read', target_table);
      END IF;
      EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.fn_is_hub_admin()) WITH CHECK (public.fn_is_hub_admin())', target_table || '_admin_manage', target_table);
    END IF;
  END LOOP;
END $$;

-- Clientes, pedidos e itens: o consumidor autenticado só vê os próprios dados.
ALTER TABLE IF EXISTS public.customers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Customers read own profile" ON public.customers;
DROP POLICY IF EXISTS "Staff manage customers" ON public.customers;
DROP POLICY IF EXISTS "customers_own_read" ON public.customers;
DROP POLICY IF EXISTS "Users can only read their own customer profile" ON public.customers;
CREATE POLICY "customers_own_read" ON public.customers
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.fn_is_staff());
CREATE POLICY "customers_staff_manage" ON public.customers
  FOR ALL TO authenticated
  USING (public.fn_is_staff()) WITH CHECK (public.fn_is_staff());

ALTER TABLE IF EXISTS public.store_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.store_order_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "public_insert_store_orders" ON public.store_orders;
DROP POLICY IF EXISTS "service_update_store_orders" ON public.store_orders;
DROP POLICY IF EXISTS "hub_admin_store_orders" ON public.store_orders;
DROP POLICY IF EXISTS "customer_view_own_orders" ON public.store_orders;
DROP POLICY IF EXISTS "store_orders_own_read" ON public.store_orders;
CREATE POLICY "store_orders_own_read" ON public.store_orders
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.fn_is_staff());
CREATE POLICY "store_orders_staff_manage" ON public.store_orders
  FOR ALL TO authenticated
  USING (public.fn_is_staff()) WITH CHECK (public.fn_is_staff());

DROP POLICY IF EXISTS "public_insert_store_order_items" ON public.store_order_items;
DROP POLICY IF EXISTS "hub_admin_store_order_items" ON public.store_order_items;
DROP POLICY IF EXISTS "customer_view_own_order_items" ON public.store_order_items;
DROP POLICY IF EXISTS "store_order_items_own_read" ON public.store_order_items;
CREATE POLICY "store_order_items_own_read" ON public.store_order_items
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.store_orders o
    WHERE o.id = store_order_items.order_id
      AND (o.user_id = auth.uid() OR public.fn_is_staff())
  ));
CREATE POLICY "store_order_items_staff_manage" ON public.store_order_items
  FOR ALL TO authenticated
  USING (public.fn_is_staff()) WITH CHECK (public.fn_is_staff());

-- Dados fiscais e financeiros são privados. Clientes podem consultar apenas
-- documentos vinculados a pedidos de sua conta; a trilha fiscal fica interna.
DO $$
DECLARE target_table text; current_policy record;
BEGIN
  FOREACH target_table IN ARRAY ARRAY['store_invoices', 'store_receipts', 'fiscal_audit_events', 'store_fiscal_settings', 'store_payment_settings', 'store_settings'] LOOP
    IF to_regclass('public.' || target_table) IS NOT NULL THEN
      FOR current_policy IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = target_table LOOP
        EXECUTE format('DROP POLICY %I ON public.%I', current_policy.policyname, target_table);
      END LOOP;
      EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.fn_is_hub_admin()) WITH CHECK (public.fn_is_hub_admin())', target_table || '_admin_only', target_table);
    END IF;
  END LOOP;
END $$;

DO $$
BEGIN
  IF to_regclass('public.store_invoices') IS NOT NULL THEN
    CREATE POLICY "store_invoices_own_read" ON public.store_invoices FOR SELECT TO authenticated
      USING (EXISTS (SELECT 1 FROM public.store_orders o WHERE o.id = store_invoices.order_id AND o.user_id = auth.uid()));
  END IF;
  IF to_regclass('public.store_receipts') IS NOT NULL THEN
    CREATE POLICY "store_receipts_own_read" ON public.store_receipts FOR SELECT TO authenticated
      USING (EXISTS (SELECT 1 FROM public.store_orders o WHERE o.id = store_receipts.order_id AND o.user_id = auth.uid()));
  END IF;
END $$;

-- Cupons: leitura pública limitada a códigos ativos caso a tabela exista.
DO $$
BEGIN
  IF to_regclass('public.coupons') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "Authenticated users can read active coupons" ON public.coupons';
    EXECUTE 'DROP POLICY IF EXISTS "Authenticated users can manage coupons" ON public.coupons';
    EXECUTE 'DROP POLICY IF EXISTS "coupons_public_read" ON public.coupons';
    EXECUTE 'DROP POLICY IF EXISTS "coupons_admin_manage" ON public.coupons';
    EXECUTE 'CREATE POLICY coupons_public_read ON public.coupons FOR SELECT TO anon, authenticated USING (active = true)';
    EXECUTE 'CREATE POLICY coupons_admin_manage ON public.coupons FOR ALL TO authenticated USING (public.fn_is_hub_admin()) WITH CHECK (public.fn_is_hub_admin())';
  END IF;
END $$;

-- Produtos e metadados internos: somente equipe staff acessa as tabelas base.
DO $$
BEGIN
  IF to_regclass('public.products') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.products ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "Public read product catalog" ON public.products';
    EXECUTE 'DROP POLICY IF EXISTS "auth_products" ON public.products';
    EXECUTE 'DROP POLICY IF EXISTS "Staff manage products" ON public.products';
    EXECUTE 'DROP POLICY IF EXISTS "Allow public read of products" ON public.products';
    EXECUTE 'DROP POLICY IF EXISTS "Allow full access to authenticated users on products" ON public.products';
    EXECUTE 'DROP POLICY IF EXISTS "products_staff_only" ON public.products';
    EXECUTE 'CREATE POLICY products_staff_only ON public.products FOR ALL TO authenticated USING (public.fn_is_staff()) WITH CHECK (public.fn_is_staff())';
    EXECUTE 'REVOKE ALL ON TABLE public.products FROM anon';
  END IF;

  IF to_regclass('public.product_store_metadata') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.product_store_metadata ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "Public read published product metadata" ON public.product_store_metadata';
    EXECUTE 'DROP POLICY IF EXISTS "Hub admins insert product metadata" ON public.product_store_metadata';
    EXECUTE 'DROP POLICY IF EXISTS "Hub admins update product metadata" ON public.product_store_metadata';
    EXECUTE 'DROP POLICY IF EXISTS "Hub admins delete product metadata" ON public.product_store_metadata';
    EXECUTE 'DROP POLICY IF EXISTS "product_metadata_staff_only" ON public.product_store_metadata';
    EXECUTE 'CREATE POLICY product_metadata_staff_only ON public.product_store_metadata FOR ALL TO authenticated USING (public.fn_is_staff()) WITH CHECK (public.fn_is_staff())';
    EXECUTE 'REVOKE ALL ON TABLE public.product_store_metadata FROM anon';
  END IF;
END $$;

-- View pública sanitizada para a vitrine do site (remove custos, notas e fornecedor)
CREATE OR REPLACE VIEW public.storefront_products
WITH (security_invoker = false)
AS
SELECT
  p.id,
  p.created_at,
  (to_jsonb(p) - ARRAY[
    'cost_purchase', 'freight_purchase', 'packaging_cost', 'other_costs',
    'supplier_id', 'notes', 'reserved_stock', 'min_stock'
  ]) AS product,
  (CASE WHEN m.id IS NOT NULL THEN (to_jsonb(m) - ARRAY['internal_notes', 'cost_override']) ELSE NULL END) AS store_meta
FROM public.products p
LEFT JOIN public.product_store_metadata m ON m.product_id = p.id
WHERE upper(p.status::text) = 'ACTIVE'
  AND COALESCE(m.published, true) = true;

REVOKE ALL ON TABLE public.storefront_products FROM PUBLIC;
GRANT SELECT ON TABLE public.storefront_products TO anon, authenticated;

-- Anúncios da loja: somente leitura pública caso a tabela exista
DO $$
BEGIN
  IF to_regclass('public.store_ads') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.store_ads ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "admin_manage_store_ads" ON public.store_ads';
    EXECUTE 'DROP POLICY IF EXISTS "store_ads_admin_manage" ON public.store_ads';
    EXECUTE 'CREATE POLICY store_ads_admin_manage ON public.store_ads FOR ALL TO authenticated USING (public.fn_is_hub_admin()) WITH CHECK (public.fn_is_hub_admin())';
  END IF;
END $$;

COMMIT;
