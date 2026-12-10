-- =============================================================================
-- MIGRATION 035 — ONDA 3: RECORRÊNCIA
-- =============================================================================
-- DOMÍNIO: negócios que cobram clientes periodicamente
-- REUTILIZA: businesses, customers, checkout_sessions, domain_events
-- NÃO cria scheduler externo — domínio preparado para processamento recorrente
-- via cron externo (pg_cron, Edge Function, etc.)
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- PART 1 — PLANOS DE RECORRÊNCIA
-- Template de cobrança periódica: define preço, intervalo e regras do ciclo
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.recurrence_plans (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id     uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name            text NOT NULL,
  description     text,
  amount          numeric(12,2) NOT NULL CHECK (amount >= 0),
  currency        text NOT NULL DEFAULT 'BRL',
  interval_type   text NOT NULL DEFAULT 'monthly'
                  CHECK (interval_type IN ('daily','weekly','biweekly','monthly','bimonthly','quarterly','semiannual','annual')),
  interval_count  integer NOT NULL DEFAULT 1 CHECK (interval_count >= 1),
  -- ex: interval_count=2 + interval_type='weekly' = a cada 2 semanas
  trial_days      integer NOT NULL DEFAULT 0,
  max_cycles      integer,               -- NULL = ilimitado
  grace_period_days integer NOT NULL DEFAULT 3,  -- dias de tolerância no atraso
  retry_attempts  integer NOT NULL DEFAULT 3,    -- tentativas após falha
  retry_interval_days integer NOT NULL DEFAULT 2, -- dias entre tentativas
  active          boolean NOT NULL DEFAULT true,
  metadata        jsonb DEFAULT '{}'::jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- PART 2 — CONTRATOS / ASSINATURAS
-- Vínculo entre cliente e plano, com ciclo de vida completo
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.recurrence_subscriptions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id     uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  plan_id         uuid NOT NULL REFERENCES public.recurrence_plans(id) ON DELETE RESTRICT,
  customer_id     uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,

  -- Identificação
  subscription_code text NOT NULL,  -- SUB-YYYYMMDD-XXXXX

  -- Valores (pode diferir do plano — ex: desconto negociado)
  amount          numeric(12,2) NOT NULL,
  currency        text NOT NULL DEFAULT 'BRL',

  -- Ciclo
  interval_type   text NOT NULL,
  interval_count  integer NOT NULL DEFAULT 1,
  max_cycles      integer,
  current_cycle   integer NOT NULL DEFAULT 0,   -- quantos ciclos já foram cobrados
  trial_days      integer NOT NULL DEFAULT 0,

  -- Datas chave
  starts_at       timestamptz NOT NULL DEFAULT now(),
  trial_ends_at   timestamptz,
  next_billing_at timestamptz NOT NULL,          -- próximo vencimento (atualizado após cada cobrança)
  cancelled_at    timestamptz,
  ended_at        timestamptz,

  -- Status
  status          text NOT NULL DEFAULT 'trial'
                  CHECK (status IN (
                    'trial',       -- em período de teste
                    'active',      -- ativo e em dia
                    'past_due',    -- atraso dentro da tolerância
                    'overdue',     -- atraso além da tolerância
                    'cancelled',   -- cancelado (sem reembolso automático)
                    'ended',       -- encerrado por fim de ciclos
                    'paused'       -- pausado temporariamente
                  )),

  -- Cancelamento
  cancel_reason   text,
  cancel_at_period_end boolean NOT NULL DEFAULT false,

  -- Contagem de falhas na cobrança atual
  retry_count     integer NOT NULL DEFAULT 0,
  last_retry_at   timestamptz,

  notes           text,
  metadata        jsonb DEFAULT '{}'::jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),

  UNIQUE (business_id, subscription_code)
);

-- ---------------------------------------------------------------------------
-- PART 3 — COBRANÇAS (Invoice/Charge por ciclo)
-- Cada vencimento gera uma cobrança; rastreia tentativas e resultado
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.recurrence_charges (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL REFERENCES public.recurrence_subscriptions(id) ON DELETE CASCADE,
  business_id     uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  customer_id     uuid REFERENCES public.customers(id) ON DELETE SET NULL,

  cycle_number    integer NOT NULL,              -- qual ciclo (1, 2, 3...)
  due_date        date NOT NULL,                 -- data de vencimento
  amount          numeric(12,2) NOT NULL,

  -- Checkout / Pagamento
  checkout_session_id uuid REFERENCES public.checkout_sessions(id) ON DELETE SET NULL,

  status          text NOT NULL DEFAULT 'pending'
                  CHECK (status IN (
                    'pending',    -- aguardando vencimento ou pagamento
                    'processing', -- cobrança sendo processada
                    'paid',       -- pago
                    'failed',     -- falha (tentativa não paga)
                    'forgiven',   -- remitido manualmente
                    'cancelled'   -- cancelado antes de vencer
                  )),

  attempt_count   integer NOT NULL DEFAULT 0,
  last_attempt_at timestamptz,
  paid_at         timestamptz,
  failure_reason  text,

  metadata        jsonb DEFAULT '{}'::jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),

  UNIQUE (subscription_id, cycle_number)
);

-- Histórico de eventos da assinatura
CREATE TABLE IF NOT EXISTS public.recurrence_events (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL REFERENCES public.recurrence_subscriptions(id) ON DELETE CASCADE,
  business_id     uuid NOT NULL,
  event_type      text NOT NULL,
  -- created | activated | charge_generated | charge_paid | charge_failed
  -- retry | cancelled | paused | resumed | ended | plan_changed
  payload         jsonb DEFAULT '{}'::jsonb,
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- ÍNDICES
CREATE INDEX IF NOT EXISTS idx_rec_plans_business    ON public.recurrence_plans(business_id);
CREATE INDEX IF NOT EXISTS idx_rec_subs_business     ON public.recurrence_subscriptions(business_id);
CREATE INDEX IF NOT EXISTS idx_rec_subs_customer     ON public.recurrence_subscriptions(customer_id);
CREATE INDEX IF NOT EXISTS idx_rec_subs_status       ON public.recurrence_subscriptions(business_id, status);
CREATE INDEX IF NOT EXISTS idx_rec_subs_next_billing ON public.recurrence_subscriptions(next_billing_at) WHERE status IN ('active','past_due','trial');
CREATE INDEX IF NOT EXISTS idx_rec_charges_sub       ON public.recurrence_charges(subscription_id);
CREATE INDEX IF NOT EXISTS idx_rec_charges_due       ON public.recurrence_charges(due_date) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_rec_charges_status    ON public.recurrence_charges(business_id, status);
CREATE INDEX IF NOT EXISTS idx_rec_events_sub        ON public.recurrence_events(subscription_id);

-- ---------------------------------------------------------------------------
-- PART 4 — TRIGGERS (updated_at + subscription_code)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_recurrence_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_rec_plans_updated_at') THEN
    CREATE TRIGGER trg_rec_plans_updated_at
      BEFORE UPDATE ON public.recurrence_plans
      FOR EACH ROW EXECUTE FUNCTION public.fn_recurrence_set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_rec_subs_updated_at') THEN
    CREATE TRIGGER trg_rec_subs_updated_at
      BEFORE UPDATE ON public.recurrence_subscriptions
      FOR EACH ROW EXECUTE FUNCTION public.fn_recurrence_set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_rec_charges_updated_at') THEN
    CREATE TRIGGER trg_rec_charges_updated_at
      BEFORE UPDATE ON public.recurrence_charges
      FOR EACH ROW EXECUTE FUNCTION public.fn_recurrence_set_updated_at();
  END IF;
END $$;

-- Gerador de subscription_code
CREATE OR REPLACE FUNCTION public.fn_generate_subscription_code()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_date text := to_char(now(), 'YYYYMMDD');
  v_count integer;
BEGIN
  SELECT COUNT(*) + 1 INTO v_count
  FROM public.recurrence_subscriptions
  WHERE business_id = NEW.business_id
    AND created_at >= date_trunc('day', now());
  NEW.subscription_code := 'SUB-' || v_date || '-' || lpad(v_count::text, 5, '0');
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_recurrence_sub_code ON public.recurrence_subscriptions;
CREATE TRIGGER trg_recurrence_sub_code
  BEFORE INSERT ON public.recurrence_subscriptions
  FOR EACH ROW WHEN (NEW.subscription_code IS NULL OR NEW.subscription_code = '')
  EXECUTE FUNCTION public.fn_generate_subscription_code();

-- ---------------------------------------------------------------------------
-- PART 5 — HELPER: calcular próxima data de cobrança
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_next_billing_date(
  p_from        timestamptz,
  p_interval    text,
  p_count       integer DEFAULT 1
)
RETURNS timestamptz
LANGUAGE sql IMMUTABLE AS $$
  SELECT p_from + (p_count || ' ' ||
    CASE p_interval
      WHEN 'daily'       THEN 'day'
      WHEN 'weekly'      THEN 'week'
      WHEN 'biweekly'    THEN 'week'
      WHEN 'monthly'     THEN 'month'
      WHEN 'bimonthly'   THEN 'month'
      WHEN 'quarterly'   THEN 'month'
      WHEN 'semiannual'  THEN 'month'
      WHEN 'annual'      THEN 'year'
      ELSE 'month'
    END)::interval *
    CASE p_interval
      WHEN 'biweekly'   THEN 2
      WHEN 'bimonthly'  THEN 2
      WHEN 'quarterly'  THEN 3
      WHEN 'semiannual' THEN 6
      ELSE 1
    END;
$$;

-- ---------------------------------------------------------------------------
-- PART 6 — fn_create_subscription
-- Cria assinatura, define próximo billing, emite domain event
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_create_subscription(
  p_business_id   uuid,
  p_plan_id       uuid,
  p_customer_id   uuid,
  p_starts_at     timestamptz DEFAULT now(),
  p_amount        numeric DEFAULT NULL,    -- NULL = usa valor do plano
  p_notes         text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan        public.recurrence_plans%ROWTYPE;
  v_customer    public.customers%ROWTYPE;
  v_sub_id      uuid;
  v_trial_end   timestamptz;
  v_next_bill   timestamptz;
  v_amount      numeric(12,2);
  v_status      text;
BEGIN
  SELECT * INTO v_plan FROM public.recurrence_plans
  WHERE id = p_plan_id AND business_id = p_business_id AND active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Plano % não encontrado ou inativo.', p_plan_id;
  END IF;

  SELECT * INTO v_customer FROM public.customers WHERE id = p_customer_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cliente % não encontrado.', p_customer_id;
  END IF;

  v_amount := COALESCE(p_amount, v_plan.amount);

  -- Definir trial e primeiro billing
  IF v_plan.trial_days > 0 THEN
    v_trial_end := p_starts_at + (v_plan.trial_days || ' days')::interval;
    v_next_bill := v_trial_end;
    v_status    := 'trial';
  ELSE
    v_trial_end := NULL;
    v_next_bill := p_starts_at;
    v_status    := 'active';
  END IF;

  INSERT INTO public.recurrence_subscriptions (
    business_id, plan_id, customer_id, customer_snapshot,
    subscription_code, amount, currency,
    interval_type, interval_count, max_cycles,
    trial_days, starts_at, trial_ends_at,
    next_billing_at, status, notes
  ) VALUES (
    p_business_id, p_plan_id, p_customer_id,
    jsonb_build_object('name', v_customer.name, 'email', v_customer.email, 'phone', v_customer.phone),
    '', v_amount, v_plan.currency,
    v_plan.interval_type, v_plan.interval_count, v_plan.max_cycles,
    v_plan.trial_days, p_starts_at, v_trial_end,
    v_next_bill, v_status, p_notes
  ) RETURNING id INTO v_sub_id;

  INSERT INTO public.recurrence_events (subscription_id, business_id, event_type, payload)
  VALUES (v_sub_id, p_business_id, 'created',
    jsonb_build_object('plan_id', p_plan_id, 'amount', v_amount, 'status', v_status));

  INSERT INTO public.domain_events (business_id, event_name, payload)
  VALUES (p_business_id, 'subscription.created',
    jsonb_build_object('subscription_id', v_sub_id, 'customer_id', p_customer_id, 'amount', v_amount));

  RETURN jsonb_build_object(
    'subscription_id', v_sub_id,
    'subscription_code', (SELECT subscription_code FROM public.recurrence_subscriptions WHERE id = v_sub_id),
    'status', v_status,
    'next_billing_at', v_next_bill,
    'amount', v_amount
  );
END;
$$;

REVOKE ALL ON FUNCTION public.fn_create_subscription(uuid,uuid,uuid,timestamptz,numeric,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_create_subscription(uuid,uuid,uuid,timestamptz,numeric,text) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- PART 7 — fn_generate_charge
-- Gera a cobrança de um ciclo: cria recurrence_charge + checkout_session
-- Idempotente por (subscription_id, cycle_number)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_generate_charge(
  p_subscription_id uuid,
  p_due_date        date DEFAULT CURRENT_DATE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub         public.recurrence_subscriptions%ROWTYPE;
  v_cycle       integer;
  v_charge_id   uuid;
  v_session_id  uuid;
  v_existing    uuid;
BEGIN
  SELECT * INTO v_sub FROM public.recurrence_subscriptions WHERE id = p_subscription_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Assinatura % não encontrada.', p_subscription_id;
  END IF;
  IF v_sub.status NOT IN ('active', 'past_due', 'trial') THEN
    RAISE EXCEPTION 'Assinatura % não está em estado cobrável (status: %).', p_subscription_id, v_sub.status;
  END IF;

  v_cycle := v_sub.current_cycle + 1;

  -- Idempotência: já existe cobrança para este ciclo?
  SELECT id INTO v_existing FROM public.recurrence_charges
  WHERE subscription_id = p_subscription_id AND cycle_number = v_cycle;
  IF FOUND THEN
    RETURN jsonb_build_object('charge_id', v_existing, 'cycle', v_cycle, 'idempotent', true);
  END IF;

  -- Criar cobrança
  INSERT INTO public.recurrence_charges (
    subscription_id, business_id, customer_id,
    cycle_number, due_date, amount, status
  ) VALUES (
    p_subscription_id, v_sub.business_id, v_sub.customer_id,
    v_cycle, p_due_date, v_sub.amount, 'pending'
  ) RETURNING id INTO v_charge_id;

  -- Criar checkout_session (Play)
  INSERT INTO public.checkout_sessions (
    business_id, origin, reference_id,
    customer_id, customer_snapshot,
    items, subtotal, total_amount, currency, metadata
  ) VALUES (
    v_sub.business_id, 'recurring', v_charge_id::text,
    v_sub.customer_id, v_sub.customer_snapshot,
    jsonb_build_array(jsonb_build_object(
      'title', 'Ciclo ' || v_cycle || ' — ' ||
               (SELECT name FROM public.recurrence_plans WHERE id = v_sub.plan_id),
      'unit_price', v_sub.amount, 'quantity', 1, 'total', v_sub.amount
    )),
    v_sub.amount, v_sub.amount, v_sub.currency,
    jsonb_build_object('subscription_id', p_subscription_id, 'cycle', v_cycle)
  ) RETURNING id INTO v_session_id;

  UPDATE public.recurrence_charges
  SET checkout_session_id = v_session_id WHERE id = v_charge_id;

  -- Atualizar ciclo e próximo billing na assinatura
  UPDATE public.recurrence_subscriptions
  SET current_cycle   = v_cycle,
      next_billing_at = public.fn_next_billing_date(now(), interval_type, interval_count),
      updated_at      = now()
  WHERE id = p_subscription_id;

  INSERT INTO public.recurrence_events (subscription_id, business_id, event_type, payload)
  VALUES (p_subscription_id, v_sub.business_id, 'charge_generated',
    jsonb_build_object('charge_id', v_charge_id, 'cycle', v_cycle, 'amount', v_sub.amount));

  RETURN jsonb_build_object(
    'charge_id', v_charge_id,
    'checkout_session_id', v_session_id,
    'cycle', v_cycle,
    'amount', v_sub.amount,
    'due_date', p_due_date
  );
END;
$$;

REVOKE ALL ON FUNCTION public.fn_generate_charge(uuid, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_generate_charge(uuid, date) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- PART 8 — fn_confirm_charge_payment
-- Marca cobrança como paga, atualiza status da assinatura. Idempotente.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_confirm_charge_payment(
  p_charge_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_charge public.recurrence_charges%ROWTYPE;
  v_sub    public.recurrence_subscriptions%ROWTYPE;
BEGIN
  SELECT * INTO v_charge FROM public.recurrence_charges WHERE id = p_charge_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cobrança % não encontrada.', p_charge_id; END IF;
  IF v_charge.status = 'paid' THEN RETURN; END IF;  -- idempotente

  UPDATE public.recurrence_charges
  SET status = 'paid', paid_at = now(), updated_at = now()
  WHERE id = p_charge_id;

  SELECT * INTO v_sub FROM public.recurrence_subscriptions WHERE id = v_charge.subscription_id;

  -- Retornar ao status active se estava past_due/overdue
  IF v_sub.status IN ('past_due', 'overdue') THEN
    UPDATE public.recurrence_subscriptions
    SET status = 'active', retry_count = 0, updated_at = now()
    WHERE id = v_sub.id;
  END IF;

  -- Encerrar se atingiu max_cycles
  IF v_sub.max_cycles IS NOT NULL AND v_sub.current_cycle >= v_sub.max_cycles THEN
    UPDATE public.recurrence_subscriptions
    SET status = 'ended', ended_at = now(), updated_at = now()
    WHERE id = v_sub.id;
  END IF;

  INSERT INTO public.recurrence_events (subscription_id, business_id, event_type, payload)
  VALUES (v_charge.subscription_id, v_charge.business_id, 'charge_paid',
    jsonb_build_object('charge_id', p_charge_id, 'cycle', v_charge.cycle_number));

  INSERT INTO public.domain_events (business_id, event_name, payload)
  VALUES (v_charge.business_id, 'subscription.charge_paid',
    jsonb_build_object('charge_id', p_charge_id, 'subscription_id', v_charge.subscription_id,
                       'cycle', v_charge.cycle_number, 'amount', v_charge.amount));
END;
$$;

REVOKE ALL ON FUNCTION public.fn_confirm_charge_payment(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_confirm_charge_payment(uuid) TO service_role;

-- ---------------------------------------------------------------------------
-- PART 9 — RLS
-- ---------------------------------------------------------------------------

ALTER TABLE public.recurrence_plans          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurrence_subscriptions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurrence_charges        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurrence_events         ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hub_admin_rec_plans" ON public.recurrence_plans;
CREATE POLICY "hub_admin_rec_plans"
  ON public.recurrence_plans FOR ALL USING (public.fn_is_hub_admin());

DROP POLICY IF EXISTS "public_read_active_plans" ON public.recurrence_plans;
CREATE POLICY "public_read_active_plans"
  ON public.recurrence_plans FOR SELECT TO anon, authenticated USING (active = true);

DROP POLICY IF EXISTS "hub_admin_rec_subs" ON public.recurrence_subscriptions;
CREATE POLICY "hub_admin_rec_subs"
  ON public.recurrence_subscriptions FOR ALL USING (public.fn_is_hub_admin());

DROP POLICY IF EXISTS "customer_own_subs" ON public.recurrence_subscriptions;
CREATE POLICY "customer_own_subs"
  ON public.recurrence_subscriptions FOR SELECT TO authenticated
  USING (customer_id = auth.uid());

DROP POLICY IF EXISTS "hub_admin_rec_charges" ON public.recurrence_charges;
CREATE POLICY "hub_admin_rec_charges"
  ON public.recurrence_charges FOR ALL USING (public.fn_is_hub_admin());

DROP POLICY IF EXISTS "customer_own_charges" ON public.recurrence_charges;
CREATE POLICY "customer_own_charges"
  ON public.recurrence_charges FOR SELECT TO authenticated
  USING (customer_id = auth.uid());

DROP POLICY IF EXISTS "hub_admin_rec_events" ON public.recurrence_events;
CREATE POLICY "hub_admin_rec_events"
  ON public.recurrence_events FOR ALL USING (public.fn_is_hub_admin());

COMMENT ON TABLE public.recurrence_subscriptions IS
  'Contratos de recorrência. fn_generate_charge prepara cobrança por ciclo. fn_confirm_charge_payment confirma pagamento. Domínio pronto para cron/scheduler externo via next_billing_at.';

COMMIT;
