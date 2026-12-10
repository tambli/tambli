-- =============================================================================
-- MIGRATION 041 — Hotfix Incremental: RPCs Onda 4 alinhadas ao schema oficial
-- =============================================================================
-- 1. Alinha inserção em domain_events para usar a coluna 'event_name' em vez de 'event_type'.
-- 2. Alinha inserção em checkout_sessions para usar 'total_amount', 'payment_status', 'reference_id'.
-- =============================================================================

BEGIN;

-- 1. RPC fn_create_event
CREATE OR REPLACE FUNCTION public.fn_create_event(
  p_business_id UUID,
  p_title TEXT,
  p_start_at TIMESTAMPTZ,
  p_end_at TIMESTAMPTZ,
  p_location_type TEXT DEFAULT 'presential',
  p_venue_name TEXT DEFAULT NULL,
  p_online_url TEXT DEFAULT NULL,
  p_max_capacity INTEGER DEFAULT NULL,
  p_slug TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_event_id UUID;
  v_final_slug TEXT;
BEGIN
  IF p_start_at >= p_end_at THEN
    RAISE EXCEPTION 'INVALID_EVENT_DATES: start_at must be before end_at';
  END IF;

  v_final_slug := COALESCE(p_slug, lower(regexp_replace(p_title, '[^a-zA-Z0-9]+', '-', 'g')) || '-' || substr(encode(gen_random_bytes(3), 'hex'), 1, 6));

  INSERT INTO public.events (
    business_id, title, slug, location_type, venue_name, online_url,
    start_at, end_at, status, max_capacity
  ) VALUES (
    p_business_id, p_title, v_final_slug, p_location_type, p_venue_name, p_online_url,
    p_start_at, p_end_at, 'draft', p_max_capacity
  )
  RETURNING id INTO v_event_id;

  INSERT INTO public.domain_events (business_id, event_name, payload)
  VALUES (
    p_business_id,
    'event.created',
    jsonb_build_object('event_id', v_event_id, 'title', p_title, 'slug', v_final_slug)
  );

  RETURN v_event_id;
END;
$$;

-- 2. RPC fn_register_for_event
CREATE OR REPLACE FUNCTION public.fn_register_for_event(
  p_business_id UUID,
  p_event_id UUID,
  p_batch_id UUID,
  p_buyer_name TEXT,
  p_buyer_email TEXT,
  p_buyer_phone TEXT DEFAULT NULL,
  p_customer_id UUID DEFAULT NULL,
  p_participants JSONB DEFAULT '[]'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_batch RECORD;
  v_event RECORD;
  v_requested_qty INTEGER;
  v_total_amount INTEGER;
  v_reg_id UUID;
  v_checkout_id UUID := NULL;
  v_participant JSONB;
  v_ticket_code TEXT;
  v_hash TEXT;
  v_i INTEGER;
BEGIN
  -- 1. Validar quantidade
  v_requested_qty := jsonb_array_length(p_participants);
  IF v_requested_qty <= 0 THEN
    v_requested_qty := 1;
    p_participants := jsonb_build_array(jsonb_build_object(
      'name', p_buyer_name,
      'email', p_buyer_email,
      'document', NULL
    ));
  END IF;

  -- 2. Lock no lote para evitar concorrência e oversell
  SELECT * INTO v_batch
  FROM public.event_batches
  WHERE id = p_batch_id AND event_id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BATCH_NOT_FOUND';
  END IF;

  IF v_batch.status NOT IN ('active') THEN
    RAISE EXCEPTION 'BATCH_NOT_AVAILABLE: Batch status is %', v_batch.status;
  END IF;

  IF (v_batch.sold_quantity + v_requested_qty) > v_batch.total_quantity THEN
    RAISE EXCEPTION 'OVERSELL_PREVENTED: Only % tickets remaining in batch', (v_batch.total_quantity - v_batch.sold_quantity);
  END IF;

  SELECT * INTO v_event FROM public.events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'EVENT_NOT_FOUND';
  END IF;

  v_total_amount := v_batch.price_cents * v_requested_qty;

  -- 3. Criar registro de inscrição
  INSERT INTO public.event_registrations (
    business_id, event_id, customer_id, buyer_name, buyer_email, buyer_phone,
    total_amount_cents, status
  ) VALUES (
    p_business_id, p_event_id, p_customer_id, p_buyer_name, p_buyer_email, p_buyer_phone,
    v_total_amount,
    CASE WHEN v_total_amount = 0 THEN 'confirmed' ELSE 'pending' END
  )
  RETURNING id INTO v_reg_id;

  -- 4. Incrementar quantidade vendida no lote imediatamente para travar as vagas
  UPDATE public.event_batches
  SET sold_quantity = sold_quantity + v_requested_qty,
      status = CASE WHEN sold_quantity + v_requested_qty >= total_quantity THEN 'sold_out' ELSE status END,
      updated_at = now()
  WHERE id = p_batch_id;

  -- 5. Se for Gratuito: Emitir tickets válidos na hora
  IF v_total_amount = 0 THEN
    FOR v_i IN 0..(v_requested_qty - 1) LOOP
      v_participant := p_participants->v_i;
      v_ticket_code := 'TKT-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 8));
      v_hash := encode(digest(v_ticket_code || p_event_id::text || now()::text, 'sha256'), 'hex');

      INSERT INTO public.event_tickets (
        registration_id, event_id, batch_id,
        participant_name, participant_email, participant_document,
        ticket_code, security_hash, status
      ) VALUES (
        v_reg_id, p_event_id, p_batch_id,
        COALESCE(v_participant->>'name', p_buyer_name),
        COALESCE(v_participant->>'email', p_buyer_email),
        v_participant->>'document',
        v_ticket_code, v_hash, 'valid'
      );
    END LOOP;

    INSERT INTO public.domain_events (business_id, event_name, payload)
    VALUES (
      p_business_id,
      'event.registered',
      jsonb_build_object('registration_id', v_reg_id, 'event_id', p_event_id, 'qty', v_requested_qty, 'free', true)
    );

    RETURN jsonb_build_object(
      'registration_id', v_reg_id,
      'status', 'confirmed',
      'is_free', true,
      'tickets_issued', v_requested_qty
    );
  END IF;

  -- 6. Se for Pago: Criar checkout_session no Play
  INSERT INTO public.checkout_sessions (
    business_id, origin, reference_id, customer_id, payment_status,
    total_amount, currency,
    customer_snapshot, metadata
  ) VALUES (
    p_business_id, 'event', v_reg_id::text, p_customer_id, 'pending',
    (v_total_amount::numeric / 100.0), 'BRL',
    jsonb_build_object('name', p_buyer_name, 'email', p_buyer_email, 'phone', p_buyer_phone),
    jsonb_build_object('registration_id', v_reg_id, 'event_id', p_event_id, 'batch_id', p_batch_id, 'participants', p_participants)
  )
  RETURNING id INTO v_checkout_id;

  UPDATE public.event_registrations
  SET checkout_session_id = v_checkout_id
  WHERE id = v_reg_id;

  INSERT INTO public.domain_events (business_id, event_name, payload)
  VALUES (
    p_business_id,
    'event.registration_pending_payment',
    jsonb_build_object('registration_id', v_reg_id, 'checkout_session_id', v_checkout_id, 'amount_cents', v_total_amount)
  );

  RETURN jsonb_build_object(
    'registration_id', v_reg_id,
    'checkout_session_id', v_checkout_id,
    'status', 'pending',
    'is_free', false,
    'total_amount_cents', v_total_amount
  );
END;
$$;

-- 3. RPC fn_confirm_event_payment
CREATE OR REPLACE FUNCTION public.fn_confirm_event_payment(
  p_registration_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_reg RECORD;
  v_ticket_count INTEGER;
  v_participants JSONB;
  v_participant JSONB;
  v_i INTEGER;
  v_ticket_code TEXT;
  v_hash TEXT;
  v_batch_id UUID;
BEGIN
  SELECT * INTO v_reg
  FROM public.event_registrations
  WHERE id = p_registration_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'REGISTRATION_NOT_FOUND';
  END IF;

  IF v_reg.status = 'confirmed' THEN
    SELECT COUNT(*) INTO v_ticket_count FROM public.event_tickets WHERE registration_id = p_registration_id;
    RETURN jsonb_build_object('registration_id', p_registration_id, 'status', 'already_confirmed', 'tickets_issued', v_ticket_count);
  END IF;

  -- Buscar dados dos participantes no checkout session metadata
  SELECT (metadata->>'batch_id')::UUID, metadata->'participants'
  INTO v_batch_id, v_participants
  FROM public.checkout_sessions
  WHERE id = v_reg.checkout_session_id;

  IF v_participants IS NULL OR jsonb_array_length(v_participants) = 0 THEN
    v_participants := jsonb_build_array(jsonb_build_object('name', v_reg.buyer_name, 'email', v_reg.buyer_email));
  END IF;

  FOR v_i IN 0..(jsonb_array_length(v_participants) - 1) LOOP
    v_participant := v_participants->v_i;
    v_ticket_code := 'TKT-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 8));
    v_hash := encode(digest(v_ticket_code || v_reg.event_id::text || now()::text, 'sha256'), 'hex');

    INSERT INTO public.event_tickets (
      registration_id, event_id, batch_id,
      participant_name, participant_email, participant_document,
      ticket_code, security_hash, status
    ) VALUES (
      p_registration_id, v_reg.event_id, v_batch_id,
      COALESCE(v_participant->>'name', v_reg.buyer_name),
      COALESCE(v_participant->>'email', v_reg.buyer_email),
      v_participant->>'document',
      v_ticket_code, v_hash, 'valid'
    );
  END LOOP;

  UPDATE public.event_registrations
  SET status = 'confirmed', updated_at = now()
  WHERE id = p_registration_id;

  IF v_reg.checkout_session_id IS NOT NULL THEN
    UPDATE public.checkout_sessions
    SET payment_status = 'paid', paid_at = now(), updated_at = now()
    WHERE id = v_reg.checkout_session_id;
  END IF;

  INSERT INTO public.domain_events (business_id, event_name, payload)
  VALUES (
    v_reg.business_id,
    'event.payment_confirmed',
    jsonb_build_object('registration_id', p_registration_id, 'event_id', v_reg.event_id)
  );

  RETURN jsonb_build_object(
    'registration_id', p_registration_id,
    'status', 'confirmed',
    'tickets_issued', jsonb_array_length(v_participants)
  );
END;
$$;

-- 4. RPC fn_check_in_ticket
CREATE OR REPLACE FUNCTION public.fn_check_in_ticket(
  p_ticket_code TEXT,
  p_event_id UUID,
  p_checked_by UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_ticket RECORD;
BEGIN
  SELECT * INTO v_ticket
  FROM public.event_tickets
  WHERE ticket_code = p_ticket_code AND event_id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'code', 'TICKET_NOT_FOUND',
      'message', 'Ingresso não encontrado ou inválido para este evento'
    );
  END IF;

  IF v_ticket.status = 'canceled' THEN
    RETURN jsonb_build_object(
      'success', false,
      'code', 'TICKET_CANCELED',
      'message', 'Este ingresso foi cancelado'
    );
  END IF;

  IF v_ticket.status = 'used' OR v_ticket.checked_in_at IS NOT NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'already_used', true,
      'code', 'TICKET_ALREADY_USED',
      'message', 'Ingresso já utilizado anteriormente',
      'checked_in_at', v_ticket.checked_in_at,
      'participant_name', v_ticket.participant_name,
      'ticket_code', v_ticket.ticket_code
    );
  END IF;

  UPDATE public.event_tickets
  SET status = 'used',
      checked_in_at = now(),
      checked_in_by = p_checked_by,
      check_in_count = check_in_count + 1,
      updated_at = now()
  WHERE id = v_ticket.id;

  INSERT INTO public.domain_events (business_id, event_name, payload)
  SELECT e.business_id, 'event.ticket_checked_in',
         jsonb_build_object('ticket_id', v_ticket.id, 'ticket_code', p_ticket_code, 'event_id', p_event_id, 'participant_name', v_ticket.participant_name)
  FROM public.events e WHERE e.id = p_event_id;

  RETURN jsonb_build_object(
    'success', true,
    'code', 'CHECK_IN_SUCCESS',
    'message', 'Check-in realizado com sucesso',
    'ticket_code', v_ticket.ticket_code,
    'participant_name', v_ticket.participant_name,
    'checked_in_at', now()
  );
END;
$$;

-- 5. RPC fn_credit_loyalty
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

  v_wallet_id := public.fn_get_or_create_loyalty_wallet(p_business_id, p_customer_id);

  SELECT * INTO v_wallet
  FROM public.loyalty_wallets
  WHERE id = v_wallet_id
  FOR UPDATE;

  v_new_points := v_wallet.points_balance + p_points;
  v_new_cashback := v_wallet.cashback_balance_cents + p_cashback_cents;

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

  INSERT INTO public.domain_events (business_id, event_name, payload)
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

-- 6. RPC fn_debit_loyalty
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

  SELECT * INTO v_wallet
  FROM public.loyalty_wallets
  WHERE business_id = p_business_id AND customer_id = p_customer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'WALLET_NOT_FOUND';
  END IF;

  IF v_wallet.points_balance < p_points THEN
    RAISE EXCEPTION 'INSUFFICIENT_LOYALTY_POINTS: Balance is %, requested %', v_wallet.points_balance, p_points;
  END IF;

  IF v_wallet.cashback_balance_cents < p_cashback_cents THEN
    RAISE EXCEPTION 'INSUFFICIENT_LOYALTY_CASHBACK: Balance is % cents, requested % cents', v_wallet.cashback_balance_cents, p_cashback_cents;
  END IF;

  v_new_points := v_wallet.points_balance - p_points;
  v_new_cashback := v_wallet.cashback_balance_cents - p_cashback_cents;

  UPDATE public.loyalty_wallets
  SET points_balance = v_new_points,
      cashback_balance_cents = v_new_cashback,
      updated_at = now()
  WHERE id = v_wallet.id;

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

  INSERT INTO public.domain_events (business_id, event_name, payload)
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

-- 7. RPC fn_redeem_loyalty_reward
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

  SELECT * INTO v_wallet
  FROM public.loyalty_wallets
  WHERE business_id = p_business_id AND customer_id = p_customer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'WALLET_NOT_FOUND';
  END IF;

  IF v_wallet.points_balance < v_reward.points_cost THEN
    RAISE EXCEPTION 'INSUFFICIENT_POINTS: Needs %, has %', v_reward.points_cost, v_wallet.points_balance;
  END IF;

  IF v_wallet.cashback_balance_cents < v_reward.cashback_cost_cents THEN
    RAISE EXCEPTION 'INSUFFICIENT_CASHBACK: Needs %, has %', v_reward.cashback_cost_cents, v_wallet.cashback_balance_cents;
  END IF;

  v_new_points := v_wallet.points_balance - v_reward.points_cost;
  v_new_cashback := v_wallet.cashback_balance_cents - v_reward.cashback_cost_cents;

  UPDATE public.loyalty_wallets
  SET points_balance = v_new_points,
      cashback_balance_cents = v_new_cashback,
      updated_at = now()
  WHERE id = v_wallet.id;

  IF v_reward.stock_quantity IS NOT NULL THEN
    UPDATE public.loyalty_rewards
    SET stock_quantity = stock_quantity - 1,
        updated_at = now()
    WHERE id = v_reward.id;
  END IF;

  v_redemption_code := 'RDM-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 8));

  INSERT INTO public.loyalty_redemptions (
    business_id, wallet_id, customer_id, reward_id,
    points_spent, cashback_spent_cents, redemption_code, status
  ) VALUES (
    p_business_id, v_wallet.id, p_customer_id, p_reward_id,
    v_reward.points_cost, v_reward.cashback_cost_cents, v_redemption_code, 'pending'
  )
  RETURNING id INTO v_redemption_id;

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

  INSERT INTO public.domain_events (business_id, event_name, payload)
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
