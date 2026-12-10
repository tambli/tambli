-- Persist the processor selected in Pagamentos & Checkout.
ALTER TABLE public.store_payment_settings
  ADD COLUMN IF NOT EXISTS active_gateway TEXT NOT NULL DEFAULT 'mercado_pago';
