-- =============================================================================
-- Migration 032: ONDA 1 — Link de Pagamento + Orçamentos
-- Infraestrutura técnica e banco para os produtos Link e Orçamentos
-- Integração universal com checkout_sessions (Play)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. LINK TAMBLI (payment_links)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.payment_links (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id             uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  code                    text NOT NULL UNIQUE,
  title                   text NOT NULL,
  description             text,
  customer_id             uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  amount                  numeric(12,2) NOT NULL CHECK (amount > 0),
  currency                text NOT NULL DEFAULT 'BRL',
  is_reusable             boolean NOT NULL DEFAULT false,
  status                  text NOT NULL DEFAULT 'active',
  payment_methods_allowed jsonb NOT NULL DEFAULT '["pix","credit_card","boleto"]'::jsonb,
  max_uses                integer DEFAULT NULL,
  use_count               integer NOT NULL DEFAULT 0,
  expires_at              timestamptz DEFAULT NULL,
  metadata                jsonb DEFAULT '{}'::jsonb,
  created_by              uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT chk_payment_link_status CHECK (status IN ('active', 'paid', 'expired', 'cancelled'))
);

CREATE INDEX IF NOT EXISTS idx_payment_links_biz ON public.payment_links(business_id);
CREATE INDEX IF NOT EXISTS idx_payment_links_code ON public.payment_links(code);
CREATE INDEX IF NOT EXISTS idx_payment_links_status ON public.payment_links(status);

ALTER TABLE public.payment_links ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  -- Regra para membros do negócio
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'payment_links' AND policyname = 'pl: members all'
  ) THEN
    CREATE POLICY "pl: members all" ON public.payment_links
      FOR ALL TO authenticated
      USING (public.fn_is_business_member(business_id, auth.uid()))
      WITH CHECK (public.fn_is_business_member(business_id, auth.uid()));
  END IF;

  -- Regra para leitura pública (quando cliente acessa o link)
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'payment_links' AND policyname = 'pl: public read active'
  ) THEN
    CREATE POLICY "pl: public read active" ON public.payment_links
      FOR SELECT TO anon, authenticated
      USING (status = 'active' AND (expires_at IS NULL OR expires_at > now()));
  END IF;
END $$;


-- RPC: Gera sessão no Play a partir de um Link de Pagamento
CREATE OR REPLACE FUNCTION public.fn_create_payment_link_checkout_session(
  p_link_code      text,
  p_customer_data  jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_link public.payment_links%ROWTYPE;
  v_session_id uuid;
BEGIN
  -- 1. Busca e valida o link
  SELECT * INTO v_link
  FROM public.payment_links
  WHERE code = p_link_code;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Link de pagamento não encontrado.';
  END IF;

  IF v_link.status != 'active' THEN
    RAISE EXCEPTION 'Este link não está mais ativo.';
  END IF;

  IF v_link.expires_at IS NOT NULL AND v_link.expires_at < now() THEN
    UPDATE public.payment_links SET status = 'expired' WHERE id = v_link.id;
    RAISE EXCEPTION 'Este link de pagamento expirou.';
  END IF;

  IF NOT v_link.is_reusable AND v_link.use_count >= COALESCE(v_link.max_uses, 1) THEN
    RAISE EXCEPTION 'Este link já atingiu o limite de utilizações.';
  END IF;

  -- 2. Cria a sessão canônica no checkout universal (Play)
  INSERT INTO public.checkout_sessions (
    business_id,
    origin,
    reference_id,
    customer_id,
    customer_snapshot,
    items,
    subtotal,
    total_amount,
    currency,
    payment_methods_allowed,
    metadata
  ) VALUES (
    v_link.business_id,
    'payment_link',
    v_link.id::text,
    v_link.customer_id,
    COALESCE(p_customer_data, '{}'::jsonb),
    jsonb_build_array(
      jsonb_build_object(
        'title', v_link.title,
        'unit_price', v_link.amount,
        'quantity', 1,
        'total', v_link.amount
      )
    ),
    v_link.amount,
    v_link.amount,
    v_link.currency,
    v_link.payment_methods_allowed,
    jsonb_build_object('link_code', v_link.code)
  )
  RETURNING id INTO v_session_id;

  -- 3. Incrementa contador de uso
  UPDATE public.payment_links
  SET use_count = use_count + 1,
      updated_at = now()
  WHERE id = v_link.id;

  RETURN v_session_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.fn_create_payment_link_checkout_session(text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_create_payment_link_checkout_session(text, jsonb) TO anon, authenticated, service_role;


-- -----------------------------------------------------------------------------
-- 2. ORÇAMENTOS TAMBLI (budgets + budget_items)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.budgets (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id             uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  budget_code             text NOT NULL,
  customer_id             uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  title                   text NOT NULL,
  description             text,
  status                  text NOT NULL DEFAULT 'draft',
  valid_until             date NOT NULL,
  subtotal                numeric(12,2) NOT NULL DEFAULT 0.00 CHECK (subtotal >= 0),
  discount_amount         numeric(12,2) NOT NULL DEFAULT 0.00 CHECK (discount_amount >= 0),
  total_amount            numeric(12,2) NOT NULL DEFAULT 0.00 CHECK (total_amount >= 0),
  require_deposit         boolean NOT NULL DEFAULT false,
  deposit_amount          numeric(12,2) DEFAULT NULL CHECK (deposit_amount IS NULL OR deposit_amount >= 0),
  deposit_percentage      numeric(5,2) DEFAULT NULL CHECK (deposit_percentage IS NULL OR (deposit_percentage >= 0 AND deposit_percentage <= 100)),
  notes                   text,
  terms_and_conditions    text,
  attachments             jsonb DEFAULT '[]'::jsonb,
  sent_at                 timestamptz,
  viewed_at               timestamptz,
  approved_at             timestamptz,
  rejected_at             timestamptz,
  rejection_reason        text,
  checkout_session_id     uuid REFERENCES public.checkout_sessions(id) ON DELETE SET NULL,
  created_by              uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT chk_budget_status CHECK (status IN (
    'draft', 'sent', 'viewed', 'approved', 'rejected',
    'payment_pending', 'in_execution', 'completed', 'cancelled'
  ))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_budgets_business_code ON public.budgets(business_id, budget_code);
CREATE INDEX IF NOT EXISTS idx_budgets_business ON public.budgets(business_id);
CREATE INDEX IF NOT EXISTS idx_budgets_customer ON public.budgets(customer_id);
CREATE INDEX IF NOT EXISTS idx_budgets_status ON public.budgets(status);

CREATE TABLE IF NOT EXISTS public.budget_items (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  budget_id       uuid NOT NULL REFERENCES public.budgets(id) ON DELETE CASCADE,
  item_type       text NOT NULL DEFAULT 'service',
  reference_id    text,
  title           text NOT NULL,
  description     text,
  quantity        numeric(10,2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price      numeric(12,2) NOT NULL DEFAULT 0.00 CHECK (unit_price >= 0),
  discount_amount numeric(12,2) NOT NULL DEFAULT 0.00 CHECK (discount_amount >= 0),
  total_amount    numeric(12,2) NOT NULL DEFAULT 0.00 CHECK (total_amount >= 0),
  sort_order      integer NOT NULL DEFAULT 0,
  created_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT chk_budget_item_type CHECK (item_type IN ('service', 'product', 'custom'))
);

CREATE INDEX IF NOT EXISTS idx_budget_items_budget ON public.budget_items(budget_id);

ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budget_items ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  -- Regras para membros da empresa
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'budgets' AND policyname = 'bgt: members all'
  ) THEN
    CREATE POLICY "bgt: members all" ON public.budgets
      FOR ALL TO authenticated
      USING (public.fn_is_business_member(business_id, auth.uid()))
      WITH CHECK (public.fn_is_business_member(business_id, auth.uid()));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'budget_items' AND policyname = 'bgti: members all'
  ) THEN
    CREATE POLICY "bgti: members all" ON public.budget_items
      FOR ALL TO authenticated
      USING (EXISTS (
        SELECT 1 FROM public.budgets b 
        WHERE b.id = budget_id AND public.fn_is_business_member(b.business_id, auth.uid())
      ))
      WITH CHECK (EXISTS (
        SELECT 1 FROM public.budgets b 
        WHERE b.id = budget_id AND public.fn_is_business_member(b.business_id, auth.uid())
      ));
  END IF;

  -- Regras para visualização pelo cliente final (página pública do orçamento)
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'budgets' AND policyname = 'bgt: public read by id'
  ) THEN
    CREATE POLICY "bgt: public read by id" ON public.budgets
      FOR SELECT TO anon, authenticated
      USING (status NOT IN ('draft', 'cancelled'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'budget_items' AND policyname = 'bgti: public read'
  ) THEN
    CREATE POLICY "bgti: public read" ON public.budget_items
      FOR SELECT TO anon, authenticated
      USING (EXISTS (
        SELECT 1 FROM public.budgets b 
        WHERE b.id = budget_id AND b.status NOT IN ('draft', 'cancelled')
      ));
  END IF;
END $$;


-- RPC: Aprovação ou Rejeição de Proposta/Orçamento pelo cliente
CREATE OR REPLACE FUNCTION public.fn_decision_budget(
  p_budget_id         uuid,
  p_decision          text,
  p_rejection_reason  text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_budget public.budgets%ROWTYPE;
  v_new_status text;
BEGIN
  SELECT * INTO v_budget FROM public.budgets WHERE id = p_budget_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Orçamento não encontrado.';
  END IF;

  IF v_budget.status NOT IN ('sent', 'viewed') THEN
    RAISE EXCEPTION 'Este orçamento não está aguardando decisão (status atual: %)', v_budget.status;
  END IF;

  IF p_decision = 'approve' THEN
    IF v_budget.require_deposit AND COALESCE(v_budget.deposit_amount, 0) > 0 THEN
      v_new_status := 'payment_pending';
    ELSE
      v_new_status := 'approved';
    END IF;

    UPDATE public.budgets
    SET status = v_new_status,
        approved_at = now(),
        updated_at = now()
    WHERE id = p_budget_id;

    -- Emite evento de domínio
    INSERT INTO public.domain_events (business_id, event_name, payload)
    VALUES (
      v_budget.business_id,
      'budget.approved',
      jsonb_build_object(
        'budget_id', v_budget.id,
        'budget_code', v_budget.budget_code,
        'customer_id', v_budget.customer_id,
        'total_amount', v_budget.total_amount,
        'require_deposit', v_budget.require_deposit
      )
    );

    RETURN jsonb_build_object('success', true, 'status', v_new_status);

  ELSIF p_decision = 'reject' THEN
    UPDATE public.budgets
    SET status = 'rejected',
        rejected_at = now(),
        rejection_reason = p_rejection_reason,
        updated_at = now()
    WHERE id = p_budget_id;

    INSERT INTO public.domain_events (business_id, event_name, payload)
    VALUES (
      v_budget.business_id,
      'budget.rejected',
      jsonb_build_object(
        'budget_id', v_budget.id,
        'budget_code', v_budget.budget_code,
        'customer_id', v_budget.customer_id,
        'rejection_reason', p_rejection_reason
      )
    );

    RETURN jsonb_build_object('success', true, 'status', 'rejected');

  ELSE
    RAISE EXCEPTION 'Decisão inválida. Use "approve" ou "reject".';
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.fn_decision_budget(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_decision_budget(uuid, text, text) TO anon, authenticated, service_role;


-- RPC: Cria sessão de Checkout no Play para cobrança do Orçamento (sinal ou integral)
CREATE OR REPLACE FUNCTION public.fn_create_budget_checkout_session(
  p_budget_id   uuid,
  p_pay_full    boolean DEFAULT false
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_budget public.budgets%ROWTYPE;
  v_cust   public.customers%ROWTYPE;
  v_charge_amount numeric(12,2);
  v_session_id uuid;
BEGIN
  SELECT * INTO v_budget FROM public.budgets WHERE id = p_budget_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Orçamento não encontrado.';
  END IF;

  SELECT * INTO v_cust FROM public.customers WHERE id = v_budget.customer_id;

  -- Define valor a cobrar: integral ou sinal
  IF p_pay_full OR NOT v_budget.require_deposit THEN
    v_charge_amount := v_budget.total_amount;
  ELSE
    v_charge_amount := COALESCE(v_budget.deposit_amount, v_budget.total_amount);
  END IF;

  INSERT INTO public.checkout_sessions (
    business_id,
    origin,
    reference_id,
    customer_id,
    customer_snapshot,
    items,
    subtotal,
    total_amount,
    currency,
    metadata
  ) VALUES (
    v_budget.business_id,
    'budget',
    v_budget.id::text,
    v_budget.customer_id,
    jsonb_build_object(
      'name', v_cust.name,
      'email', v_cust.email,
      'phone', v_cust.phone
    ),
    jsonb_build_array(
      jsonb_build_object(
        'title', CASE WHEN NOT p_pay_full AND v_budget.require_deposit THEN 'Sinal do Orçamento ' || v_budget.budget_code ELSE 'Orçamento ' || v_budget.budget_code END,
        'unit_price', v_charge_amount,
        'quantity', 1,
        'total', v_charge_amount
      )
    ),
    v_charge_amount,
    v_charge_amount,
    'BRL',
    jsonb_build_object('budget_code', v_budget.budget_code, 'pay_full', p_pay_full)
  )
  RETURNING id INTO v_session_id;

  -- Vincula a sessão ao orçamento
  UPDATE public.budgets
  SET checkout_session_id = v_session_id,
      updated_at = now()
  WHERE id = v_budget.id;

  RETURN v_session_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.fn_create_budget_checkout_session(uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_create_budget_checkout_session(uuid, boolean) TO anon, authenticated, service_role;
