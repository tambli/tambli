-- =============================================================================
-- MIGRATION 040 — ONDA 4: FIDELIDADE (fidelidade.tambli.com.br)
-- =============================================================================
-- Domínio: fidelidade.tambli.com.br
-- Relação: business ↔ customer
-- Estrutura: carteira → regras/programa → crédito/débito → pontos ou cashback →
--            histórico/ledger auditável → benefícios/recompensas → resgate → expiração.
-- Compatibilidade: funciona com Loja, Pedidos, Agenda e outros, ou avulso.
-- Regras:
-- - Saldo negativo bloqueado via CHECK constraint e RPC validation.
-- - Idempotência por negócio + idempotency_key.
-- - Histórico auditável imutável via loyalty_ledger.
-- =============================================================================

BEGIN;

-- 1. TABELA DE PROGRAMAS / CONFIGURAÇÃO DE FIDELIDADE POR NEGÓCIO
CREATE TABLE IF NOT EXISTS public.loyalty_programs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT 'Programa de Fidelidade',
  program_type TEXT NOT NULL DEFAULT 'points' CHECK (program_type IN ('points', 'cashback')),
  points_ratio NUMERIC(10,4) NOT NULL DEFAULT 1.0 CHECK (points_ratio > 0),
  cashback_percent NUMERIC(5,2) NOT NULL DEFAULT 0.0 CHECK (cashback_percent >= 0 AND cashback_percent <= 100),
  points_expiry_days INTEGER CHECK (points_expiry_days IS NULL OR points_expiry_days > 0),
  min_redeem_points NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (min_redeem_points >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_loyalty_business UNIQUE(business_id)
);

CREATE INDEX IF NOT EXISTS idx_loyalty_programs_biz ON public.loyalty_programs(business_id);

-- 2. TABELA DE CARTEIRAS (WALLETS) POR CLIENTE E NEGÓCIO
CREATE TABLE IF NOT EXISTS public.loyalty_wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  points_balance NUMERIC(12,2) NOT NULL DEFAULT 0.0 CHECK (points_balance >= 0.0),
  cashback_balance_cents INTEGER NOT NULL DEFAULT 0 CHECK (cashback_balance_cents >= 0),
  lifetime_points NUMERIC(12,2) NOT NULL DEFAULT 0.0 CHECK (lifetime_points >= 0.0),
  lifetime_cashback_cents INTEGER NOT NULL DEFAULT 0 CHECK (lifetime_cashback_cents >= 0),
  tier TEXT NOT NULL DEFAULT 'standard' CHECK (tier IN ('standard', 'silver', 'gold', 'platinum')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_loyalty_wallet UNIQUE(business_id, customer_id)
);

CREATE INDEX IF NOT EXISTS idx_loyalty_wallets_biz_cust ON public.loyalty_wallets(business_id, customer_id);

-- 3. TABELA DE LEDGER / EXTRATO IMUTÁVEL E AUDITÁVEL
CREATE TABLE IF NOT EXISTS public.loyalty_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id UUID NOT NULL REFERENCES public.loyalty_wallets(id) ON DELETE CASCADE,
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  operation_type TEXT NOT NULL CHECK (operation_type IN ('credit', 'debit', 'reward_redeem', 'adjustment', 'expiration')),
  points_change NUMERIC(12,2) NOT NULL DEFAULT 0.0,
  cashback_change_cents INTEGER NOT NULL DEFAULT 0,
  balance_after_points NUMERIC(12,2) NOT NULL CHECK (balance_after_points >= 0.0),
  balance_after_cashback_cents INTEGER NOT NULL CHECK (balance_after_cashback_cents >= 0),
  source_origin TEXT NOT NULL DEFAULT 'manual' CHECK (source_origin IN ('store_order', 'appointment', 'budget', 'event', 'manual', 'reward', 'api')),
  source_reference_id TEXT,
  idempotency_key TEXT,
  description TEXT NOT NULL,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Constraint condicional de idempotência: quando chave existir, não pode duplicar no mesmo negócio
CREATE UNIQUE INDEX IF NOT EXISTS uq_loyalty_ledger_idempotency
  ON public.loyalty_ledger(business_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_loyalty_ledger_wallet ON public.loyalty_ledger(wallet_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_loyalty_ledger_biz ON public.loyalty_ledger(business_id, created_at DESC);

-- 4. TABELA DE RECOMPENSAS / CATÁLOGO DE BENEFÍCIOS
CREATE TABLE IF NOT EXISTS public.loyalty_rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  reward_type TEXT NOT NULL CHECK (reward_type IN ('discount_coupon', 'free_product', 'service_perk', 'voucher')),
  points_cost NUMERIC(12,2) NOT NULL DEFAULT 0.0 CHECK (points_cost >= 0.0),
  cashback_cost_cents INTEGER NOT NULL DEFAULT 0 CHECK (cashback_cost_cents >= 0),
  stock_quantity INTEGER CHECK (stock_quantity IS NULL OR stock_quantity >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_loyalty_rewards_biz ON public.loyalty_rewards(business_id, is_active);

-- 5. TABELA DE RESGATES REALIZADOS (REDEMPTIONS)
CREATE TABLE IF NOT EXISTS public.loyalty_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  wallet_id UUID NOT NULL REFERENCES public.loyalty_wallets(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  reward_id UUID NOT NULL REFERENCES public.loyalty_rewards(id) ON DELETE RESTRICT,
  points_spent NUMERIC(12,2) NOT NULL DEFAULT 0.0 CHECK (points_spent >= 0.0),
  cashback_spent_cents INTEGER NOT NULL DEFAULT 0 CHECK (cashback_spent_cents >= 0),
  redemption_code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'delivered', 'used', 'expired', 'canceled')),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_loyalty_redemptions_cust ON public.loyalty_redemptions(customer_id, status);
CREATE INDEX IF NOT EXISTS idx_loyalty_redemptions_code ON public.loyalty_redemptions(redemption_code);

-- 6. RLS
ALTER TABLE public.loyalty_programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_redemptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_loyalty_programs_isolation ON public.loyalty_programs;
CREATE POLICY p_loyalty_programs_isolation ON public.loyalty_programs
  FOR ALL TO authenticated
  USING (
    business_id IN (
      SELECT bm.business_id FROM public.business_members bm WHERE bm.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS p_loyalty_programs_public_read ON public.loyalty_programs;
CREATE POLICY p_loyalty_programs_public_read ON public.loyalty_programs
  FOR SELECT TO anon
  USING (is_active = true);

DROP POLICY IF EXISTS p_loyalty_wallets_isolation ON public.loyalty_wallets;
CREATE POLICY p_loyalty_wallets_isolation ON public.loyalty_wallets
  FOR ALL TO authenticated
  USING (
    business_id IN (
      SELECT bm.business_id FROM public.business_members bm WHERE bm.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS p_loyalty_ledger_isolation ON public.loyalty_ledger;
CREATE POLICY p_loyalty_ledger_isolation ON public.loyalty_ledger
  FOR ALL TO authenticated
  USING (
    business_id IN (
      SELECT bm.business_id FROM public.business_members bm WHERE bm.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS p_loyalty_rewards_isolation ON public.loyalty_rewards;
CREATE POLICY p_loyalty_rewards_isolation ON public.loyalty_rewards
  FOR ALL TO authenticated
  USING (
    business_id IN (
      SELECT bm.business_id FROM public.business_members bm WHERE bm.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS p_loyalty_rewards_public_read ON public.loyalty_rewards;
CREATE POLICY p_loyalty_rewards_public_read ON public.loyalty_rewards
  FOR SELECT TO anon
  USING (is_active = true);

DROP POLICY IF EXISTS p_loyalty_redemptions_isolation ON public.loyalty_redemptions;
CREATE POLICY p_loyalty_redemptions_isolation ON public.loyalty_redemptions
  FOR ALL TO authenticated
  USING (
    business_id IN (
      SELECT bm.business_id FROM public.business_members bm WHERE bm.user_id = auth.uid()
    )
  );

-- 7. RPC: OBTER OU CRIAR CARTEIRA DE FIDELIDADE
CREATE OR REPLACE FUNCTION public.fn_get_or_create_loyalty_wallet(
  p_business_id UUID,
  p_customer_id UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_wallet_id UUID;
BEGIN
  SELECT id INTO v_wallet_id
  FROM public.loyalty_wallets
  WHERE business_id = p_business_id AND customer_id = p_customer_id;

  IF FOUND THEN
    RETURN v_wallet_id;
  END IF;

  INSERT INTO public.loyalty_wallets (business_id, customer_id)
  VALUES (p_business_id, p_customer_id)
  ON CONFLICT (business_id, customer_id) DO UPDATE
    SET updated_at = now()
  RETURNING id INTO v_wallet_id;

  RETURN v_wallet_id;
END;
$$;

-- 8. RPC: CRÉDITO DE PONTOS / CASHBACK COM IDEMPOTÊNCIA
CREATE OR REPLACE FUNCTION public.fn_credit_loyalty(
  p_business_id UUID,
  p_customer_id UUID,
  p_points NUMERIC DEFAULT 0.0,
  p_cashback_cents INTEGER DEFAULT 0,
  p_source_origin TEXT DEFAULT 'manual',
  p_source_reference_id TEXT DEFAULT NULL,
  p_description TEXT DEFAULT 'Crédito de fidelidade',
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_wallet RECORD;
  v_wallet_id UUID;
  v_existing_ledger RECORD;
  v_new_points NUMERIC;
  v_new_cashback INTEGER;
  v_ledger_id UUID;
BEGIN
  IF p_points < 0 OR p_cashback_cents < 0 THEN
    RAISE EXCEPTION 'INVALID_CREDIT_AMOUNT: Values must be non-negative';
  END IF;

  IF p_points = 0 AND p_cashback_cents = 0 THEN
    RAISE EXCEPTION 'NO_VALUE_TO_CREDIT';
  END IF;

  -- 1. Checar idempotência
  IF p_idempotency_key IS NOT NULL THEN
    SELECT * INTO v_existing_ledger
    FROM public.loyalty_ledger
    WHERE business_id = p_business_id AND idempotency_key = p_idempotency_key;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'status', 'already_processed',
        'ledger_id', v_existing_ledger.id,
        'points_balance', v_existing_ledger.balance_after_points,
        'cashback_balance_cents', v_existing_ledger.balance_after_cashback_cents,
        'points_credited', v_existing_ledger.points_change,
        'cashback_credited_cents', v_existing_ledger.cashback_change_cents
      );
    END IF;
  END IF;

  -- 2. Obter ou criar carteira com Lock
  v_wallet_id := public.fn_get_or_create_loyalty_wallet(p_business_id, p_customer_id);

  SELECT * INTO v_wallet
  FROM public.loyalty_wallets
  WHERE id = v_wallet_id
  FOR UPDATE;

  -- 3. Calcular novos saldos
  v_new_points := v_wallet.points_balance + p_points;
  v_new_cashback := v_wallet.cashback_balance_cents + p_cashback_cents;

  -- 4. Atualizar carteira
  UPDATE public.loyalty_wallets
  SET points_balance = v_new_points,
      cashback_balance_cents = v_new_cashback,
      lifetime_points = lifetime_points + p_points,
      lifetime_cashback_cents = lifetime_cashback_cents + p_cashback_cents,
      tier = CASE
        WHEN (lifetime_points + p_points) >= 5000 THEN 'platinum'
        WHEN (lifetime_points + p_points) >= 2000 THEN 'gold'
        WHEN (lifetime_points + p_points) >= 500 THEN 'silver'
        ELSE tier
      END,
      updated_at = now()
  WHERE id = v_wallet_id;

  -- 5. Gravar no ledger imutável
  INSERT INTO public.loyalty_ledger (
    wallet_id, business_id, customer_id, operation_type,
    points_change, cashback_change_cents,
    balance_after_points, balance_after_cashback_cents,
    source_origin, source_reference_id, idempotency_key, description
  ) VALUES (
    v_wallet_id, p_business_id, p_customer_id, 'credit',
    p_points, p_cashback_cents,
    v_new_points, v_new_cashback,
    p_source_origin, p_source_reference_id, p_idempotency_key, p_description
  )
  RETURNING id INTO v_ledger_id;

  -- 6. Evento de domínio
  INSERT INTO public.domain_events (business_id, event_type, payload)
  VALUES (
    p_business_id,
    'loyalty.points_credited',
    jsonb_build_object(
      'customer_id', p_customer_id,
      'points_credited', p_points,
      'cashback_credited_cents', p_cashback_cents,
      'new_points_balance', v_new_points,
      'new_cashback_cents', v_new_cashback
    )
  );

  RETURN jsonb_build_object(
    'status', 'credited',
    'ledger_id', v_ledger_id,
    'points_balance', v_new_points,
    'cashback_balance_cents', v_new_cashback,
    'points_credited', p_points,
    'cashback_credited_cents', p_cashback_cents
  );
END;
$$;

-- 9. RPC: DÉBITO DE PONTOS / CASHBACK COM PREVENÇÃO DE SALDO NEGATIVO E IDEMPOTÊNCIA
CREATE OR REPLACE FUNCTION public.fn_debit_loyalty(
  p_business_id UUID,
  p_customer_id UUID,
  p_points NUMERIC DEFAULT 0.0,
  p_cashback_cents INTEGER DEFAULT 0,
  p_source_origin TEXT DEFAULT 'manual',
  p_source_reference_id TEXT DEFAULT NULL,
  p_description TEXT DEFAULT 'Débito de fidelidade',
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_wallet RECORD;
  v_existing_ledger RECORD;
  v_new_points NUMERIC;
  v_new_cashback INTEGER;
  v_ledger_id UUID;
BEGIN
  IF p_points < 0 OR p_cashback_cents < 0 THEN
    RAISE EXCEPTION 'INVALID_DEBIT_AMOUNT: Values must be non-negative';
  END IF;

  IF p_points = 0 AND p_cashback_cents = 0 THEN
    RAISE EXCEPTION 'NO_VALUE_TO_DEBIT';
  END IF;

  -- 1. Checar idempotência
  IF p_idempotency_key IS NOT NULL THEN
    SELECT * INTO v_existing_ledger
    FROM public.loyalty_ledger
    WHERE business_id = p_business_id AND idempotency_key = p_idempotency_key;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'status', 'already_processed',
        'ledger_id', v_existing_ledger.id,
        'points_balance', v_existing_ledger.balance_after_points,
        'cashback_balance_cents', v_existing_ledger.balance_after_cashback_cents,
        'points_debited', abs(v_existing_ledger.points_change),
        'cashback_debited_cents', abs(v_existing_ledger.cashback_change_cents)
      );
    END IF;
  END IF;

  -- 2. Lock na carteira
  SELECT * INTO v_wallet
  FROM public.loyalty_wallets
  WHERE business_id = p_business_id AND customer_id = p_customer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'WALLET_NOT_FOUND';
  END IF;

  -- 3. Prevenção absoluta de saldo negativo
  IF v_wallet.points_balance < p_points THEN
    RAISE EXCEPTION 'INSUFFICIENT_LOYALTY_POINTS: Balance is %, requested %', v_wallet.points_balance, p_points;
  END IF;

  IF v_wallet.cashback_balance_cents < p_cashback_cents THEN
    RAISE EXCEPTION 'INSUFFICIENT_LOYALTY_CASHBACK: Balance is % cents, requested % cents', v_wallet.cashback_balance_cents, p_cashback_cents;
  END IF;

  v_new_points := v_wallet.points_balance - p_points;
  v_new_cashback := v_wallet.cashback_balance_cents - p_cashback_cents;

  -- 4. Atualizar carteira
  UPDATE public.loyalty_wallets
  SET points_balance = v_new_points,
      cashback_balance_cents = v_new_cashback,
      updated_at = now()
  WHERE id = v_wallet.id;

  -- 5. Gravar ledger com sinal negativo para débito
  INSERT INTO public.loyalty_ledger (
    wallet_id, business_id, customer_id, operation_type,
    points_change, cashback_change_cents,
    balance_after_points, balance_after_cashback_cents,
    source_origin, source_reference_id, idempotency_key, description
  ) VALUES (
    v_wallet.id, p_business_id, p_customer_id, 'debit',
    -p_points, -p_cashback_cents,
    v_new_points, v_new_cashback,
    p_source_origin, p_source_reference_id, p_idempotency_key, p_description
  )
  RETURNING id INTO v_ledger_id;

  -- 6. Evento de domínio
  INSERT INTO public.domain_events (business_id, event_type, payload)
  VALUES (
    p_business_id,
    'loyalty.points_debited',
    jsonb_build_object(
      'customer_id', p_customer_id,
      'points_debited', p_points,
      'cashback_debited_cents', p_cashback_cents,
      'new_points_balance', v_new_points,
      'new_cashback_cents', v_new_cashback
    )
  );

  RETURN jsonb_build_object(
    'status', 'debited',
    'ledger_id', v_ledger_id,
    'points_balance', v_new_points,
    'cashback_balance_cents', v_new_cashback,
    'points_debited', p_points,
    'cashback_debited_cents', p_cashback_cents
  );
END;
$$;

-- 10. RPC: RESGATE DE RECOMPENSA DO CATÁLOGO
CREATE OR REPLACE FUNCTION public.fn_redeem_loyalty_reward(
  p_business_id UUID,
  p_customer_id UUID,
  p_reward_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_reward RECORD;
  v_wallet RECORD;
  v_redemption_id UUID;
  v_redemption_code TEXT;
  v_new_points NUMERIC;
  v_new_cashback INTEGER;
BEGIN
  -- 1. Lock na recompensa
  SELECT * INTO v_reward
  FROM public.loyalty_rewards
  WHERE id = p_reward_id AND business_id = p_business_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'REWARD_NOT_FOUND';
  END IF;

  IF NOT v_reward.is_active THEN
    RAISE EXCEPTION 'REWARD_INACTIVE';
  END IF;

  IF v_reward.stock_quantity IS NOT NULL AND v_reward.stock_quantity <= 0 THEN
    RAISE EXCEPTION 'REWARD_OUT_OF_STOCK';
  END IF;

  -- 2. Lock na carteira
  SELECT * INTO v_wallet
  FROM public.loyalty_wallets
  WHERE business_id = p_business_id AND customer_id = p_customer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'WALLET_NOT_FOUND';
  END IF;

  -- 3. Checar saldo suficiente
  IF v_wallet.points_balance < v_reward.points_cost THEN
    RAISE EXCEPTION 'INSUFFICIENT_POINTS: Needs %, has %', v_reward.points_cost, v_wallet.points_balance;
  END IF;

  IF v_wallet.cashback_balance_cents < v_reward.cashback_cost_cents THEN
    RAISE EXCEPTION 'INSUFFICIENT_CASHBACK: Needs %, has %', v_reward.cashback_cost_cents, v_wallet.cashback_balance_cents;
  END IF;

  -- 4. Debitar carteira
  v_new_points := v_wallet.points_balance - v_reward.points_cost;
  v_new_cashback := v_wallet.cashback_balance_cents - v_reward.cashback_cost_cents;

  UPDATE public.loyalty_wallets
  SET points_balance = v_new_points,
      cashback_balance_cents = v_new_cashback,
      updated_at = now()
  WHERE id = v_wallet.id;

  -- 5. Decrementar estoque se finito
  IF v_reward.stock_quantity IS NOT NULL THEN
    UPDATE public.loyalty_rewards
    SET stock_quantity = stock_quantity - 1,
        updated_at = now()
    WHERE id = v_reward.id;
  END IF;

  -- 6. Gerar código único de resgate
  v_redemption_code := 'RDM-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 8));

  INSERT INTO public.loyalty_redemptions (
    business_id, wallet_id, customer_id, reward_id,
    points_spent, cashback_spent_cents, redemption_code, status
  ) VALUES (
    p_business_id, v_wallet.id, p_customer_id, p_reward_id,
    v_reward.points_cost, v_reward.cashback_cost_cents, v_redemption_code, 'pending'
  )
  RETURNING id INTO v_redemption_id;

  -- 7. Gravar ledger
  INSERT INTO public.loyalty_ledger (
    wallet_id, business_id, customer_id, operation_type,
    points_change, cashback_change_cents,
    balance_after_points, balance_after_cashback_cents,
    source_origin, source_reference_id, description
  ) VALUES (
    v_wallet.id, p_business_id, p_customer_id, 'reward_redeem',
    -v_reward.points_cost, -v_reward.cashback_cost_cents,
    v_new_points, v_new_cashback,
    'reward', v_redemption_id::text,
    'Resgate de benefício: ' || v_reward.title
  );

  -- 8. Evento de domínio
  INSERT INTO public.domain_events (business_id, event_type, payload)
  VALUES (
    p_business_id,
    'loyalty.reward_redeemed',
    jsonb_build_object(
      'redemption_id', v_redemption_id,
      'reward_id', p_reward_id,
      'customer_id', p_customer_id,
      'redemption_code', v_redemption_code,
      'points_spent', v_reward.points_cost
    )
  );

  RETURN jsonb_build_object(
    'redemption_id', v_redemption_id,
    'redemption_code', v_redemption_code,
    'status', 'pending',
    'reward_title', v_reward.title,
    'remaining_points', v_new_points,
    'remaining_cashback_cents', v_new_cashback
  );
END;
$$;

COMMIT;
