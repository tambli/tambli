-- Canonical catalog ownership: distinguish Tambli master products from seller submissions.
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS catalog_origin text NOT NULL DEFAULT 'tambli';

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS seller_id text;

ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS products_catalog_origin_check;

ALTER TABLE public.products
  ADD CONSTRAINT products_catalog_origin_check
  CHECK (catalog_origin IN ('tambli', 'seller'));

CREATE INDEX IF NOT EXISTS idx_products_catalog_origin ON public.products (catalog_origin);
CREATE INDEX IF NOT EXISTS idx_products_seller_id ON public.products (seller_id);
