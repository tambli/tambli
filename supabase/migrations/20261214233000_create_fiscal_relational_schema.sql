-- ============================================================================
-- TAMBLI CENTRAL FISCAL — SCHEMA RELACIONAL OFICIAL (NÃO-DESTRUTIVO)
-- ============================================================================
-- Substitui o armazenamento JSON simples por tabelas relacionais com:
--   - Trava UNIQUE de numeração (emitter_cnpj, environment, modelo, serie, numero)
--   - Trava UNIQUE de idempotência por canal/pedido (emitter_cnpj, channel, order_id)
--   - Imutabilidade de notas autorizadas via trigger
--   - Memória de cálculo tributário versionada por nota
--   - Isolamento estrito entre homologacao e producao
--   - RLS ativo (acesso exclusivo para admins do HUB/FLOW e service_role)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.fiscal_invoices (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  emitter_cnpj        TEXT NOT NULL,
  environment         TEXT NOT NULL CHECK (environment IN ('homologacao', 'producao')),
  modelo              TEXT NOT NULL DEFAULT '55',
  serie               INT NOT NULL DEFAULT 1,
  numero              INT NOT NULL,
  access_key          TEXT UNIQUE,
  protocol_number     TEXT,
  status              TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'blocked', 'processing', 'authorized', 'rejected', 'cancelled')),
  distribution_status TEXT NOT NULL DEFAULT 'pending' CHECK (distribution_status IN ('pending', 'sent', 'failed', 'not_applicable')),
  channel             TEXT NOT NULL,
  order_id            TEXT,
  natureza_operacao   TEXT NOT NULL,
  recipient_name      TEXT NOT NULL,
  recipient_doc       TEXT NOT NULL,
  recipient_uf        TEXT NOT NULL,
  total_products      NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_freight       NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_discount      NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_tax_estimated NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_invoice       NUMERIC(14, 2) NOT NULL DEFAULT 0,
  sefaz_cstat         TEXT,
  sefaz_xmotivo       TEXT,
  xml_authorized      TEXT,
  danfe_url           TEXT,
  emitted_by          TEXT NOT NULL DEFAULT 'system',
  source_system       TEXT NOT NULL DEFAULT 'tambli_fiscal',
  authorized_at       TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_fiscal_invoice_sequence UNIQUE (emitter_cnpj, environment, modelo, serie, numero)
);

-- Trava anti-duplicidade para pedidos de venda (permite NULL em notas avulsas)
CREATE UNIQUE INDEX IF NOT EXISTS uq_fiscal_invoice_channel_order
  ON public.fiscal_invoices (emitter_cnpj, environment, channel, order_id)
  WHERE order_id IS NOT NULL AND status <> 'cancelled';

CREATE TABLE IF NOT EXISTS public.fiscal_invoice_items (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id    UUID NOT NULL REFERENCES public.fiscal_invoices(id) ON DELETE CASCADE,
  item_index    INT NOT NULL,
  sku           TEXT,
  description   TEXT NOT NULL,
  ncm           TEXT NOT NULL,
  cest          TEXT,
  cfop          TEXT NOT NULL,
  cst_or_csosn  TEXT NOT NULL,
  origin        TEXT NOT NULL DEFAULT '0',
  quantity      NUMERIC(14, 4) NOT NULL,
  unit_price    NUMERIC(14, 4) NOT NULL,
  freight_share NUMERIC(14, 2) NOT NULL DEFAULT 0,
  discount_share NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_item    NUMERIC(14, 2) NOT NULL,
  icms_amount   NUMERIC(14, 2) NOT NULL DEFAULT 0,
  difal_amount  NUMERIC(14, 2) NOT NULL DEFAULT 0,
  pis_amount    NUMERIC(14, 2) NOT NULL DEFAULT 0,
  cofins_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.fiscal_calculation_memories (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id     UUID NOT NULL REFERENCES public.fiscal_invoices(id) ON DELETE CASCADE,
  engine_version TEXT NOT NULL,
  emitter_crt    TEXT NOT NULL,
  approved_gate  BOOLEAN NOT NULL,
  memory_payload JSONB NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.fiscal_events (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id      UUID NOT NULL REFERENCES public.fiscal_invoices(id) ON DELETE CASCADE,
  event_type      TEXT NOT NULL CHECK (event_type IN ('cancelamento', 'carta_correcao', 'inutilizacao', 'ciencia', 'confirmacao')),
  protocol_number TEXT,
  sefaz_cstat     TEXT,
  sefaz_xmotivo   TEXT,
  justification   TEXT,
  xml_event       TEXT,
  created_by      TEXT NOT NULL DEFAULT 'system',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.fiscal_tax_rules (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_code              TEXT NOT NULL UNIQUE,
  description            TEXT NOT NULL,
  emitter_crt            TEXT NOT NULL,
  uf_origin              TEXT NOT NULL DEFAULT 'SP',
  uf_dest                TEXT,
  ncm_prefix             TEXT,
  cfop                   TEXT NOT NULL,
  cst_or_csosn           TEXT NOT NULL,
  icms_rate              NUMERIC(6, 2) NOT NULL DEFAULT 0,
  fcp_rate               NUMERIC(6, 2) NOT NULL DEFAULT 0,
  pis_rate               NUMERIC(6, 2) NOT NULL DEFAULT 0,
  cofins_rate            NUMERIC(6, 2) NOT NULL DEFAULT 0,
  legal_basis            TEXT,
  valid_from             DATE NOT NULL DEFAULT CURRENT_DATE,
  valid_until            DATE,
  approved_by_accountant BOOLEAN NOT NULL DEFAULT FALSE,
  approved_at            TIMESTAMPTZ,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.fiscal_audit_logs (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID REFERENCES public.fiscal_invoices(id) ON DELETE SET NULL,
  action     TEXT NOT NULL,
  actor      TEXT NOT NULL DEFAULT 'system',
  details    JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Trigger de imutabilidade: impede alterar valores fiscais ou excluir nota autorizada
CREATE OR REPLACE FUNCTION public.fn_protect_authorized_fiscal_invoice()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND OLD.status = 'authorized' THEN
    RAISE EXCEPTION 'Nota fiscal autorizada pela SEFAZ não pode ser excluída.';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'authorized' THEN
    IF NEW.numero <> OLD.numero OR NEW.serie <> OLD.serie OR NEW.access_key IS DISTINCT FROM OLD.access_key OR NEW.total_invoice <> OLD.total_invoice THEN
      RAISE EXCEPTION 'Dados fiscais de nota autorizada são imutáveis. Utilize Cancelamento ou Carta de Correção.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_authorized_fiscal_invoice ON public.fiscal_invoices;
CREATE TRIGGER trg_protect_authorized_fiscal_invoice
  BEFORE UPDATE OR DELETE ON public.fiscal_invoices
  FOR EACH ROW EXECUTE FUNCTION public.fn_protect_authorized_fiscal_invoice();

-- RLS + Grants
ALTER TABLE public.fiscal_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fiscal_invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fiscal_calculation_memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fiscal_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fiscal_tax_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fiscal_audit_logs ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'fiscal_invoices', 'fiscal_invoice_items', 'fiscal_calculation_memories',
    'fiscal_events', 'fiscal_tax_rules', 'fiscal_audit_logs'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "hub_admins_all_%s" ON public.%I', tbl, tbl);
    EXECUTE format('CREATE POLICY "hub_admins_all_%s" ON public.%I FOR ALL TO authenticated USING (public.fn_is_hub_admin()) WITH CHECK (public.fn_is_hub_admin())', tbl, tbl);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated, service_role', tbl);
  END LOOP;
END $$;
