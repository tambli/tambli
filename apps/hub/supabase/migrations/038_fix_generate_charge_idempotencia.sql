-- =============================================================================
-- MIGRATION 038 — Fix fn_generate_charge idempotência
-- =============================================================================
-- Problema: após primeira chamada, current_cycle já incrementou para 1.
-- Segunda chamada com mesmo due_date tentava criar ciclo 2 (novo).
-- Correção: checar idempotência por (subscription_id, due_date) ANTES de
-- calcular o próximo ciclo. Se já existe cobrança para aquele due_date,
-- retorna a existente.
-- =============================================================================

BEGIN;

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
  v_existing_id uuid;
  v_existing_cycle integer;
BEGIN
  SELECT * INTO v_sub FROM public.recurrence_subscriptions WHERE id = p_subscription_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Assinatura % não encontrada.', p_subscription_id;
  END IF;
  IF v_sub.status NOT IN ('active', 'past_due', 'trial') THEN
    RAISE EXCEPTION 'Assinatura % não está em estado cobrável (status: %).', p_subscription_id, v_sub.status;
  END IF;

  -- IDEMPOTÊNCIA: já existe cobrança para este due_date? (evita duplicata mesmo com ciclo diferente)
  SELECT id, cycle_number INTO v_existing_id, v_existing_cycle
  FROM public.recurrence_charges
  WHERE subscription_id = p_subscription_id
    AND due_date = p_due_date
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'charge_id', v_existing_id,
      'cycle', v_existing_cycle,
      'idempotent', true
    );
  END IF;

  -- Também checar por cycle_number
  v_cycle := v_sub.current_cycle + 1;
  SELECT id INTO v_existing_id FROM public.recurrence_charges
  WHERE subscription_id = p_subscription_id AND cycle_number = v_cycle;
  IF v_existing_id IS NOT NULL THEN
    RETURN jsonb_build_object('charge_id', v_existing_id, 'cycle', v_cycle, 'idempotent', true);
  END IF;

  -- Criar nova cobrança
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
    'due_date', p_due_date,
    'idempotent', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.fn_generate_charge(uuid, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_generate_charge(uuid, date) TO authenticated, service_role;

COMMIT;
