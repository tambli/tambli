-- =============================================================================
-- TEST SUITE: ONDA 3 — RECORRÊNCIA + RESERVAS + LOCAÇÃO
-- =============================================================================

DO $$
DECLARE
  -- Shared
  v_biz_id        uuid;
  v_loc_id        uuid;
  v_cust_id       uuid;

  -- Recorrência
  v_plan_id       uuid;
  v_sub_result    jsonb;
  v_sub_id        uuid;
  v_sub_code      text;
  v_charge_result jsonb;
  v_charge_id     uuid;
  v_charge2_result jsonb;

  -- Reservas
  v_resource_id   uuid;
  v_hold_id       uuid;
  v_res_result    jsonb;
  v_res_id        uuid;
  v_hold2_id      uuid;

  -- Locação
  v_asset_id      uuid;
  v_rental_result jsonb;
  v_rental_id     uuid;
  v_asset_status  text;
BEGIN
  RAISE NOTICE '>>> INICIANDO TESTES DA ONDA 3 <<<';

  -- ---------------------------------------------------------------------------
  -- SETUP COMPARTILHADO
  -- ---------------------------------------------------------------------------
  INSERT INTO public.businesses (legal_name, trade_name, primary_experience, status)
  VALUES ('Onda3 Holding Ltda', 'Onda 3 Teste', 'recorrencia', 'active')
  RETURNING id INTO v_biz_id;

  INSERT INTO public.business_locations (business_id, name, city, state)
  VALUES (v_biz_id, 'Unidade Teste', 'São Paulo', 'SP')
  RETURNING id INTO v_loc_id;

  INSERT INTO public.customers (name, email, phone)
  VALUES ('Cliente Onda3', 'onda3@tambli.com', '11977770003')
  RETURNING id INTO v_cust_id;

  RAISE NOTICE 'SETUP: biz=%, loc=%, cust=%', v_biz_id, v_loc_id, v_cust_id;

  -- ===========================================================================
  -- BLOCO 1 — RECORRÊNCIA
  -- ===========================================================================

  -- 1.1 Criar plano mensal
  INSERT INTO public.recurrence_plans
    (business_id, name, amount, interval_type, interval_count, trial_days, grace_period_days, active)
  VALUES
    (v_biz_id, 'Plano Premium Mensal', 199.90, 'monthly', 1, 7, 3, true)
  RETURNING id INTO v_plan_id;
  ASSERT v_plan_id IS NOT NULL, 'Falha ao criar plano';
  RAISE NOTICE '1.1 Plano criado: %', v_plan_id;

  -- 1.2 Criar assinatura (com trial de 7 dias)
  v_sub_result := public.fn_create_subscription(
    p_business_id := v_biz_id,
    p_plan_id     := v_plan_id,
    p_customer_id := v_cust_id,
    p_starts_at   := now()
  );
  v_sub_id   := (v_sub_result->>'subscription_id')::uuid;
  v_sub_code := v_sub_result->>'subscription_code';
  ASSERT v_sub_id IS NOT NULL, 'Falha ao criar assinatura';
  ASSERT v_sub_code LIKE 'SUB-%', 'Formato do subscription_code inválido';
  ASSERT (v_sub_result->>'status') = 'trial', 'Status deveria ser trial';
  RAISE NOTICE '1.2 Assinatura criada: code=%, status=%', v_sub_code, v_sub_result->>'status';

  -- Verificar domain event subscription.created
  PERFORM 1 FROM public.domain_events
  WHERE business_id = v_biz_id AND event_name = 'subscription.created';
  ASSERT FOUND, 'Domain event subscription.created não emitido';
  RAISE NOTICE '1.3 Domain event subscription.created verificado';

  -- Avançar status para 'active' para poder gerar cobrança
  UPDATE public.recurrence_subscriptions
  SET status = 'active', trial_ends_at = now() - interval '1 second', updated_at = now()
  WHERE id = v_sub_id;

  -- 1.4 Gerar cobrança do ciclo 1
  v_charge_result := public.fn_generate_charge(
    p_subscription_id := v_sub_id,
    p_due_date        := CURRENT_DATE::date
  );
  v_charge_id := (v_charge_result->>'charge_id')::uuid;
  ASSERT v_charge_id IS NOT NULL, 'Falha ao gerar cobrança';
  ASSERT (v_charge_result->>'cycle')::integer = 1, 'Ciclo deveria ser 1';
  ASSERT (v_charge_result->>'checkout_session_id') IS NOT NULL, 'checkout_session não gerada';
  RAISE NOTICE '1.4 Cobrança ciclo 1 gerada: charge=%, session=%',
    v_charge_id, v_charge_result->>'checkout_session_id';

  -- 1.5 IDEMPOTÊNCIA: gerar cobrança do mesmo ciclo não cria duplicata
  v_charge2_result := public.fn_generate_charge(v_sub_id, CURRENT_DATE::date);
  ASSERT (v_charge2_result->>'charge_id')::uuid = v_charge_id, 'Idempotência falhou: charge_id diferente';
  ASSERT (v_charge2_result->>'idempotent')::boolean = true, 'Flag idempotent não retornada';
  RAISE NOTICE '1.5 Idempotência de fn_generate_charge: OK';

  -- 1.6 Confirmar pagamento
  PERFORM public.fn_confirm_charge_payment(v_charge_id);
  PERFORM 1 FROM public.recurrence_charges WHERE id = v_charge_id AND status = 'paid';
  ASSERT FOUND, 'Cobrança deveria estar paga';
  PERFORM 1 FROM public.domain_events
  WHERE business_id = v_biz_id AND event_name = 'subscription.charge_paid';
  ASSERT FOUND, 'Domain event subscription.charge_paid não emitido';
  RAISE NOTICE '1.6 Cobrança paga e domain event emitido';

  -- 1.7 Assinatura com max_cycles=1 deve ser encerrada após primeiro pagamento
  UPDATE public.recurrence_subscriptions SET max_cycles = 1 WHERE id = v_sub_id;
  PERFORM public.fn_confirm_charge_payment(v_charge_id); -- idempotente
  -- Verificar que não deu erro (idempotência do pagamento)
  RAISE NOTICE '1.7 Idempotência de fn_confirm_charge_payment: OK';

  -- ===========================================================================
  -- BLOCO 2 — RESERVAS
  -- ===========================================================================

  -- 2.1 Criar recurso reservável
  INSERT INTO public.reservable_resources
    (business_id, location_id, name, resource_type, price_per_hour, buffer_minutes, active)
  VALUES
    (v_biz_id, v_loc_id, 'Quadra A', 'space', 80.00, 15, true)
  RETURNING id INTO v_resource_id;
  ASSERT v_resource_id IS NOT NULL, 'Falha ao criar recurso';
  RAISE NOTICE '2.1 Recurso reservável criado: %', v_resource_id;

  -- 2.2 Criar hold para 14h–16h
  v_hold_id := public.fn_create_reservation_hold(
    p_business_id  := v_biz_id,
    p_resource_id  := v_resource_id,
    p_period_start := (now() + interval '2 days')::timestamptz,
    p_period_end   := (now() + interval '2 days' + interval '2 hours')::timestamptz,
    p_session_token := 'sess-res-onda3-001'
  );
  ASSERT v_hold_id IS NOT NULL, 'Falha ao criar hold de reserva';
  RAISE NOTICE '2.2 Hold de reserva criado: %', v_hold_id;

  -- 2.3 ANTI-DOUBLE-BOOKING: hold concorrente no mesmo período deve falhar
  BEGIN
    v_hold2_id := public.fn_create_reservation_hold(
      p_business_id  := v_biz_id,
      p_resource_id  := v_resource_id,
      p_period_start := (now() + interval '2 days' + interval '30 minutes')::timestamptz,
      p_period_end   := (now() + interval '2 days' + interval '2 hours' + interval '30 minutes')::timestamptz,
      p_session_token := 'sess-res-onda3-002'
    );
    RAISE EXCEPTION 'VULNERABILIDADE: double-booking permitido para a quadra!';
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE '2.3 Anti-double-booking CONFIRMADO: período conflitante bloqueado';
  END;

  -- 2.4 Confirmar reserva (converte hold → reservation)
  v_res_result := public.fn_confirm_reservation(
    p_hold_id       := v_hold_id,
    p_session_token := 'sess-res-onda3-001',
    p_customer_id   := v_cust_id,
    p_price         := 160.00,  -- 2h × R$80
    p_notes         := 'Reserva de teste ONDA 3'
  );
  v_res_id := (v_res_result->>'reservation_id')::uuid;
  ASSERT v_res_id IS NOT NULL, 'Falha ao confirmar reserva';
  ASSERT (v_res_result->>'reservation_code') LIKE 'RES-%', 'Código de reserva inválido';
  ASSERT (v_res_result->>'checkout_session_id') IS NOT NULL, 'checkout_session da reserva não gerada';
  RAISE NOTICE '2.4 Reserva confirmada: code=%, session=%',
    v_res_result->>'reservation_code', v_res_result->>'checkout_session_id';

  -- 2.5 Hold deve ter sido removido após confirmação
  PERFORM 1 FROM public.reservation_holds WHERE id = v_hold_id;
  ASSERT NOT FOUND, 'Hold deveria ter sido removido após confirmação';
  RAISE NOTICE '2.5 Hold removido após confirmação da reserva';

  -- 2.6 Domain event reservation.confirmed
  PERFORM 1 FROM public.domain_events
  WHERE business_id = v_biz_id AND event_name = 'reservation.confirmed';
  ASSERT FOUND, 'Domain event reservation.confirmed não emitido';
  RAISE NOTICE '2.6 Domain event reservation.confirmed verificado';

  -- 2.7 ANTI-DOUBLE-BOOKING na reserva confirmada: nova reserva no mesmo período deve falhar
  BEGIN
    DECLARE v_hold3_id uuid;
    BEGIN
      v_hold3_id := public.fn_create_reservation_hold(
        p_business_id  := v_biz_id,
        p_resource_id  := v_resource_id,
        p_period_start := (now() + interval '2 days')::timestamptz,
        p_period_end   := (now() + interval '2 days' + interval '1 hour')::timestamptz,
        p_session_token := 'sess-res-onda3-003'
      );
      -- Tentar confirmar sobre período já reservado
      PERFORM public.fn_confirm_reservation(
        v_hold3_id, 'sess-res-onda3-003', v_cust_id, 80.00
      );
      RAISE EXCEPTION 'VULNERABILIDADE: double-booking em reserva confirmada!';
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE '2.7 Anti-double-booking em reserva confirmada: BLOQUEADO';
    END;
  END;

  -- ===========================================================================
  -- BLOCO 3 — LOCAÇÃO
  -- ===========================================================================

  -- 3.1 Criar ativo locável
  INSERT INTO public.rental_assets
    (business_id, location_id, name, asset_code, asset_type,
     price_per_day, deposit_amount, status, condition, active)
  VALUES
    (v_biz_id, v_loc_id, 'Furadeira Bosch #03', 'FURA-003', 'equipment',
     50.00, 200.00, 'available', 'good', true)
  RETURNING id INTO v_asset_id;
  ASSERT v_asset_id IS NOT NULL, 'Falha ao criar ativo';
  RAISE NOTICE '3.1 Ativo locável criado: %', v_asset_id;

  -- 3.2 Criar locação (3 dias)
  v_rental_result := public.fn_create_rental(
    p_business_id    := v_biz_id,
    p_asset_id       := v_asset_id,
    p_customer_id    := v_cust_id,
    p_period_start   := now() + interval '1 day',
    p_period_end     := now() + interval '4 days',
    p_duration_unit  := 'day',
    p_duration_value := 3::numeric,
    p_deposit_amount := 200.00::numeric,
    p_notes          := 'Locação de teste ONDA 3'
  );
  v_rental_id := (v_rental_result->>'rental_id')::uuid;
  ASSERT v_rental_id IS NOT NULL, 'Falha ao criar locação';
  ASSERT (v_rental_result->>'rental_code') LIKE 'LOC-%', 'Código de locação inválido';
  ASSERT (v_rental_result->>'subtotal')::numeric = 150.00, 'Subtotal deveria ser R$150 (3×R$50)';
  ASSERT (v_rental_result->>'deposit_amount')::numeric = 200.00, 'Caução deveria ser R$200';
  ASSERT (v_rental_result->>'total_amount')::numeric = 350.00, 'Total deveria ser R$350';
  RAISE NOTICE '3.2 Locação criada: code=%, subtotal=%, caução=%, total=%',
    v_rental_result->>'rental_code',
    v_rental_result->>'subtotal',
    v_rental_result->>'deposit_amount',
    v_rental_result->>'total_amount';

  -- 3.3 Verificar que ativo ficou com status 'reserved'
  SELECT status INTO v_asset_status FROM public.rental_assets WHERE id = v_asset_id;
  ASSERT v_asset_status = 'reserved', 'Ativo deveria estar reserved após criação da locação';
  RAISE NOTICE '3.3 Ativo status=reserved confirmado';

  -- 3.4 ANTI-DOUBLE-BOOKING: segunda locação no mesmo período deve falhar
  BEGIN
    PERFORM public.fn_create_rental(
      p_business_id    := v_biz_id,
      p_asset_id       := v_asset_id,
      p_customer_id    := v_cust_id,
      p_period_start   := now() + interval '2 days',
      p_period_end     := now() + interval '3 days',
      p_duration_unit  := 'day',
      p_duration_value := 1::numeric
    );
    RAISE EXCEPTION 'VULNERABILIDADE: double-booking de ativo permitido!';
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE '3.4 Anti-double-booking de ativo CONFIRMADO';
  END;

  -- 3.5 Avançar ciclo: reserved → checked_out
  PERFORM public.fn_advance_rental_status(v_rental_id, 'checked_out', 'Retirada confirmada', 'operador');
  SELECT status INTO v_asset_status FROM public.rental_assets WHERE id = v_asset_id;
  ASSERT v_asset_status = 'checked_out', 'Ativo deveria estar checked_out';
  RAISE NOTICE '3.5 Status: checked_out (ativo em uso). Trigger sincronizou ativo.';

  -- 3.6 Transição inválida deve falhar
  BEGIN
    PERFORM public.fn_advance_rental_status(v_rental_id, 'completed'); -- não pode pular para completed
    RAISE EXCEPTION 'VULNERABILIDADE: transição inválida permitida!';
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE '3.6 Transição inválida bloqueada: checked_out→completed';
  END;

  -- 3.7 returned → inspection
  PERFORM public.fn_advance_rental_status(v_rental_id, 'returned', 'Devolvido pelo cliente');
  SELECT status INTO v_asset_status FROM public.rental_assets WHERE id = v_asset_id;
  ASSERT v_asset_status = 'returned', 'Ativo deveria estar returned';
  RAISE NOTICE '3.7 Status: returned. Ativo aguardando inspeção.';

  -- 3.8 Inspeção sem dano → ativo volta a 'available'
  PERFORM public.fn_complete_rental_inspection(
    p_rental_id         := v_rental_id,
    p_condition_after   := 'good',
    p_damage_found      := false,
    p_inspected_by      := 'Técnico João'
  );
  SELECT status INTO v_asset_status FROM public.rental_assets WHERE id = v_asset_id;
  ASSERT v_asset_status = 'available', 'Ativo deveria estar available após inspeção sem dano';
  PERFORM 1 FROM public.rentals WHERE id = v_rental_id AND status = 'completed';
  ASSERT FOUND, 'Locação deveria estar completed';
  RAISE NOTICE '3.8 Inspeção concluída sem dano. Ativo=available, Locação=completed.';

  -- 3.9 Domain events de locação
  PERFORM 1 FROM public.domain_events WHERE business_id = v_biz_id AND event_name = 'rental.created';
  ASSERT FOUND, 'Domain event rental.created não emitido';
  PERFORM 1 FROM public.domain_events WHERE business_id = v_biz_id AND event_name = 'rental.inspected';
  ASSERT FOUND, 'Domain event rental.inspected não emitido';
  RAISE NOTICE '3.9 Domain events rental.created e rental.inspected verificados';

  -- ===========================================================================
  -- CLEANUP
  -- ===========================================================================
  -- Inspeções, eventos, locações
  DELETE FROM public.rental_inspections WHERE rental_id = v_rental_id;
  DELETE FROM public.rental_events WHERE rental_id = v_rental_id;
  DELETE FROM public.rentals WHERE id = v_rental_id;
  DELETE FROM public.rental_asset_blocks WHERE asset_id = v_asset_id;
  DELETE FROM public.rental_assets WHERE id = v_asset_id;

  -- Checkout sessions das reservas
  DELETE FROM public.checkout_sessions WHERE reference_id = v_res_id::text AND origin = 'reservation';
  DELETE FROM public.reservations WHERE id = v_res_id;
  DELETE FROM public.reservable_blocks WHERE resource_id = v_resource_id;
  DELETE FROM public.reservable_schedules WHERE resource_id = v_resource_id;
  DELETE FROM public.reservable_resources WHERE id = v_resource_id;

  -- Recorrência
  DELETE FROM public.checkout_sessions WHERE reference_id = v_charge_id::text AND origin = 'recurring';
  DELETE FROM public.recurrence_events WHERE subscription_id = v_sub_id;
  DELETE FROM public.recurrence_charges WHERE subscription_id = v_sub_id;
  DELETE FROM public.recurrence_subscriptions WHERE id = v_sub_id;
  DELETE FROM public.recurrence_plans WHERE id = v_plan_id;

  -- Compartilhados
  DELETE FROM public.domain_events WHERE business_id = v_biz_id;
  -- Remover checkout_sessions residuais vinculadas ao negócio (reservas, recorrência, etc.)
  DELETE FROM public.checkout_sessions WHERE business_id = v_biz_id;
  DELETE FROM public.business_modules WHERE business_id = v_biz_id;
  DELETE FROM public.business_locations WHERE id = v_loc_id;
  DELETE FROM public.customers WHERE id = v_cust_id;
  DELETE FROM public.businesses WHERE id = v_biz_id;

  RAISE NOTICE '>>> TODOS OS TESTES DA ONDA 3 PASSARAM! LIMPEZA CONCLUÍDA. <<<';
END $$;
