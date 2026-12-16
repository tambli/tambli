-- Marketplace: sellers PF/non-contribuintes use DC-e; contributors use NF-e.
ALTER TABLE public.marketplace_order_nfe
  ADD COLUMN IF NOT EXISTS document_type text NOT NULL DEFAULT 'nfe';

UPDATE public.marketplace_order_nfe
SET document_type = 'nfe'
WHERE document_type IS NULL OR document_type NOT IN ('nfe', 'dce');

ALTER TABLE public.marketplace_order_nfe
  DROP CONSTRAINT IF EXISTS marketplace_order_nfe_document_type_check;

ALTER TABLE public.marketplace_order_nfe
  ADD CONSTRAINT marketplace_order_nfe_document_type_check
  CHECK (document_type IN ('nfe', 'dce'));
