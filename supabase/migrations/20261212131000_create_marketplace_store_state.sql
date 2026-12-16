-- Tabela de estado compartilhado do Marketplace (HUB 5174 ↔ Portal do Vendedor 5177)
-- Armazena vendedores, catálogo mestre (somente ficha do anúncio), ofertas individuais (SKU/estoque/preço próprios) e trilha de auditoria.

CREATE TABLE IF NOT EXISTS public.marketplace_store_state (
  key TEXT PRIMARY KEY,
  payload JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.marketplace_store_state ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'marketplace_store_state'
      AND policyname = 'marketplace_store_state_read'
  ) THEN
    CREATE POLICY marketplace_store_state_read
      ON public.marketplace_store_state
      FOR SELECT
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'marketplace_store_state'
      AND policyname = 'marketplace_store_state_write'
  ) THEN
    CREATE POLICY marketplace_store_state_write
      ON public.marketplace_store_state
      FOR ALL
      USING (auth.role() IN ('authenticated', 'anon', 'service_role'))
      WITH CHECK (auth.role() IN ('authenticated', 'anon', 'service_role'));
  END IF;
END $$;
