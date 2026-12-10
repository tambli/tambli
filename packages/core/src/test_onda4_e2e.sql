-- =============================================================================
-- TEST SUITE: ONDA 4 — EVENTOS + FIDELIDADE
-- =============================================================================

DO $$
DECLARE
  -- Shared
  v_biz_id UUID;
  v_cust_id UUID;

  -- Eventos
  v_event_id UUID;
  v_batch_free_id UUID;
  v_batch_paid_id UUID;
  v_reg_free JSONB;
  v_reg_paid JSONB;
  v_free_ticket RECORD;
  v_paid_ticket RECORD;
  v_checkin1 JSONB;
  v_checkin2 JSONB;
  v_oversell_blocked BOOLEAN := false;

  -- Fidelidade
  v_prog_id UUID;
  v_credit_res JSONB;
  v_credit_idem JSONB;
  v_debit_res JSONB;
  v_insufficient_blocked BOOLEAN := false;
  v_reward_id UUID;
  v_redeem_res JSONB;
  v_ledger_count INTEGER;
  v_wallet RECORD;
BEGIN
  RAISE NOTICE '>>> INICIANDO SUÍTE E2E: ONDA 4 — EVENTOS + FIDELIDADE <<<';

  -- ---------------------------------------------------------------------------
  -- 0. SETUP: Criar Business e Customer de Teste
  -- ---------------------------------------------------------------------------
  INSERT INTO public.businesses (
    legal_name, trade_name, primary_experience, status
  ) VALUES (
    'E2E Onda 4 Holding Ltda', 'E2E Onda 4 Teste', 'eventos', 'active'
  ) RETURNING id INTO v_biz_id;

  INSERT INTO public.customers (
    name, email, phone
  ) VALUES (
    'Lucas Participante', 'lucas.e2e@tambli.com.br', '+5511999990004'
  ) RETURNING id INTO v_cust_id;

  -- ===========================================================================
  -- 1. CENÁRIO EVENTOS: Criação, Lotes, Capacidade, Oversell, Check-in
  -- ===========================================================================
  RAISE NOTICE '--- [1/2] Testando EVENTOS (eventos.tambli.com.br) ---';

  -- 1.1 Criar Evento
  v_event_id := public.fn_create_event(
    p_business_id := v_biz_id,
    p_title := 'Workshop Tambli Tech 2026',
    p_start_at := now() + interval '5 days',
    p_end_at := now() + interval '5 days 4 hours',
    p_location_type := 'presential',
    p_venue_name := 'Auditório Central Tambli',
    p_max_capacity := 100
  );
  ASSERT v_event_id IS NOT NULL, 'Falha ao criar evento';

  -- 1.2 Criar Lote Gratuito (capacidade 2)
  v_batch_free_id := public.fn_create_event_batch(
    p_event_id := v_event_id,
    p_name := 'Lote Promocional Gratuito',
    p_total_quantity := 2,
    p_price_cents := 0,
    p_ticket_type := 'free'
  );
  ASSERT v_batch_free_id IS NOT NULL, 'Falha ao criar lote gratuito';

  -- 1.3 Criar Lote Pago (capacidade 50, R$ 150,00)
  v_batch_paid_id := public.fn_create_event_batch(
    p_event_id := v_event_id,
    p_name := 'Lote VIP Pago',
    p_total_quantity := 50,
    p_price_cents := 15000,
    p_ticket_type := 'vip'
  );
  ASSERT v_batch_paid_id IS NOT NULL, 'Falha ao criar lote pago';

  -- 1.4 Inscrição Gratuita com emissão imediata de ticket
  v_reg_free := public.fn_register_for_event(
    p_business_id := v_biz_id,
    p_event_id := v_event_id,
    p_batch_id := v_batch_free_id,
    p_buyer_name := 'Lucas Participante',
    p_buyer_email := 'lucas.e2e@tambli.com.br',
    p_customer_id := v_cust_id,
    p_participants := jsonb_build_array(
      jsonb_build_object('name', 'Lucas Participante', 'email', 'lucas.e2e@tambli.com.br')
    )
  );
  ASSERT (v_reg_free->>'status') = 'confirmed', 'Inscrição gratuita deveria ter status confirmed imediato';
  ASSERT (v_reg_free->>'is_free')::boolean = true, 'Deveria ser marcado como is_free';

  -- Verificar ticket emitido
  SELECT * INTO v_free_ticket
  FROM public.event_tickets
  WHERE registration_id = (v_reg_free->>'registration_id')::UUID;
  ASSERT v_free_ticket.id IS NOT NULL, 'Ticket gratuito não foi emitido';
  ASSERT v_free_ticket.status = 'valid', 'Ticket gratuito deveria ter status valid';
  ASSERT v_free_ticket.ticket_code LIKE 'TKT-%', 'Código do ticket inválido';

  -- 1.5 Teste de Capacidade e Anti-Oversell
  -- O lote gratuito tinha total_quantity = 2. Já vendeu 1.
  -- Tentar registrar 2 tickets deve falhar por falta de vagas.
  BEGIN
    PERFORM public.fn_register_for_event(
      p_business_id := v_biz_id,
      p_event_id := v_event_id,
      p_batch_id := v_batch_free_id,
      p_buyer_name := 'Tentativa Oversell',
      p_buyer_email := 'oversell@teste.com',
      p_participants := jsonb_build_array(
        jsonb_build_object('name', 'Convidado 1', 'email', 'c1@teste.com'),
        jsonb_build_object('name', 'Convidado 2', 'email', 'c2@teste.com')
      )
    );
  EXCEPTION WHEN OTHERS THEN
    v_oversell_blocked := true;
  END;
  ASSERT v_oversell_blocked = true, 'Anti-oversell falhou: permitiu emitir mais tickets que a capacidade do lote';

  -- 1.6 Inscrição Paga com convergência para checkout_sessions
  v_reg_paid := public.fn_register_for_event(
    p_business_id := v_biz_id,
    p_event_id := v_event_id,
    p_batch_id := v_batch_paid_id,
    p_buyer_name := 'Lucas VIP',
    p_buyer_email := 'lucas.vip@tambli.com.br',
    p_customer_id := v_cust_id,
    p_participants := jsonb_build_array(
      jsonb_build_object('name', 'Lucas VIP', 'email', 'lucas.vip@tambli.com.br', 'document', '12345678900')
    )
  );
  ASSERT (v_reg_paid->>'status') = 'pending', 'Inscrição paga deveria iniciar pending';
  ASSERT (v_reg_paid->>'checkout_session_id') IS NOT NULL, 'Sessão de checkout não foi criada no Play';

  -- Confirmar pagamento do evento
  PERFORM public.fn_confirm_event_payment((v_reg_paid->>'registration_id')::UUID);

  -- Verificar emissão do ticket VIP após confirmação de pagamento
  SELECT * INTO v_paid_ticket
  FROM public.event_tickets
  WHERE registration_id = (v_reg_paid->>'registration_id')::UUID;
  ASSERT v_paid_ticket.id IS NOT NULL, 'Ticket VIP não foi gerado após pagamento';
  ASSERT v_paid_ticket.status = 'valid', 'Ticket VIP deveria ser válido';

  -- 1.7 Check-in do Ticket no Portão
  v_checkin1 := public.fn_check_in_ticket(
    p_ticket_code := v_paid_ticket.ticket_code,
    p_event_id := v_event_id
  );
  ASSERT (v_checkin1->>'success')::boolean = true, 'Primeiro check-in falhou';
  ASSERT (v_checkin1->>'code') = 'CHECK_IN_SUCCESS', 'Código de sucesso inesperado no check-in';

  -- 1.8 Idempotência e Bloqueio de Segundo Check-in (Reentrada / Duplicidade)
  v_checkin2 := public.fn_check_in_ticket(
    p_ticket_code := v_paid_ticket.ticket_code,
    p_event_id := v_event_id
  );
  ASSERT (v_checkin2->>'success')::boolean = false, 'Segundo check-in deveria falhar';
  ASSERT (v_checkin2->>'already_used')::boolean = true, 'Segundo check-in deveria acusar already_used';
  ASSERT (v_checkin2->>'code') = 'TICKET_ALREADY_USED', 'Código deveria ser TICKET_ALREADY_USED';

  RAISE NOTICE '>>> EVENTOS: PASSOU COM SUCESSO! <<<';

  -- ===========================================================================
  -- 2. CENÁRIO FIDELIDADE: Programa, Crédito, Débito, Ledger, Idempotência
  -- ===========================================================================
  RAISE NOTICE '--- [2/2] Testando FIDELIDADE (fidelidade.tambli.com.br) ---';

  -- 2.1 Criar Programa de Fidelidade
  INSERT INTO public.loyalty_programs (
    business_id, name, program_type, points_ratio, cashback_percent, is_active
  ) VALUES (
    v_biz_id, 'Clube Fidelidade Tambli E2E', 'points', 1.0, 5.0, true
  ) RETURNING id INTO v_prog_id;
  ASSERT v_prog_id IS NOT NULL, 'Falha ao criar programa de fidelidade';

  -- 2.2 Crédito de 500 Pontos e R$ 25 de Cashback
  v_credit_res := public.fn_credit_loyalty(
    p_business_id := v_biz_id,
    p_customer_id := v_cust_id,
    p_points := 500.0,
    p_cashback_cents := 2500,
    p_source_origin := 'store_order',
    p_source_reference_id := 'ORD-1001',
    p_description := 'Pontos da compra #1001',
    p_idempotency_key := 'IDEM-CREDIT-001'
  );
  ASSERT (v_credit_res->>'status') = 'credited', 'Status do crédito inesperado';
  ASSERT (v_credit_res->>'points_balance')::numeric = 500.0, 'Saldo de pontos incorreto após crédito';
  ASSERT (v_credit_res->>'cashback_balance_cents')::int = 2500, 'Saldo de cashback incorreto após crédito';

  -- 2.3 Idempotência no Crédito (mesma idempotency_key não pode duplicar)
  v_credit_idem := public.fn_credit_loyalty(
    p_business_id := v_biz_id,
    p_customer_id := v_cust_id,
    p_points := 500.0,
    p_cashback_cents := 2500,
    p_source_origin := 'store_order',
    p_source_reference_id := 'ORD-1001',
    p_description := 'Pontos da compra #1001',
    p_idempotency_key := 'IDEM-CREDIT-001'
  );
  ASSERT (v_credit_idem->>'status') = 'already_processed', 'Idempotência do crédito falhou: não retornou already_processed';
  ASSERT (v_credit_idem->>'points_balance')::numeric = 500.0, 'Idempotência duplicou o saldo de pontos!';

  -- 2.4 Prevenção de Saldo Negativo / Inválido
  -- Saldo atual é 500 pts. Tentar debitar 800 pts deve falhar.
  BEGIN
    PERFORM public.fn_debit_loyalty(
      p_business_id := v_biz_id,
      p_customer_id := v_cust_id,
      p_points := 800.0,
      p_cashback_cents := 0,
      p_description := 'Débito excedente proibido'
    );
  EXCEPTION WHEN OTHERS THEN
    v_insufficient_blocked := true;
  END;
  ASSERT v_insufficient_blocked = true, 'Prevenção de saldo negativo falhou: permitiu debitar mais do que o saldo';

  -- 2.5 Débito Válido (debitar 150 pontos e R$ 10 de cashback)
  v_debit_res := public.fn_debit_loyalty(
    p_business_id := v_biz_id,
    p_customer_id := v_cust_id,
    p_points := 150.0,
    p_cashback_cents := 1000,
    p_description := 'Uso de pontos no balcão',
    p_idempotency_key := 'IDEM-DEBIT-001'
  );
  ASSERT (v_debit_res->>'status') = 'debited', 'Status do débito inesperado';
  ASSERT (v_debit_res->>'points_balance')::numeric = 350.0, 'Saldo após débito incorreto (esperado 350)';
  ASSERT (v_debit_res->>'cashback_balance_cents')::int = 1500, 'Saldo cashback após débito incorreto (esperado 1500)';

  -- 2.6 Catálogo de Recompensas e Resgate
  INSERT INTO public.loyalty_rewards (
    business_id, title, description, reward_type, points_cost, cashback_cost_cents, stock_quantity
  ) VALUES (
    v_biz_id, 'Cupom R$ 20 OFF Tambli', 'Válido na loja própria', 'discount_coupon', 200.0, 0, 5
  ) RETURNING id INTO v_reward_id;

  -- Resgatar recompensa (gasta 200 pontos dos 350 restantes -> sobram 150)
  v_redeem_res := public.fn_redeem_loyalty_reward(
    p_business_id := v_biz_id,
    p_customer_id := v_cust_id,
    p_reward_id := v_reward_id
  );
  ASSERT (v_redeem_res->>'redemption_code') LIKE 'RDM-%', 'Código de resgate não foi gerado';
  ASSERT (v_redeem_res->>'remaining_points')::numeric = 150.0, 'Saldo após resgate incorreto (esperado 150)';

  -- 2.7 Auditoria no Ledger
  -- Esperamos 3 entradas no ledger: 1 crédito (+500), 1 débito (-150), 1 resgate (-200)
  SELECT COUNT(*) INTO v_ledger_count
  FROM public.loyalty_ledger
  WHERE business_id = v_biz_id AND customer_id = v_cust_id;
  ASSERT v_ledger_count = 3, 'Ledger deveria conter exatamente 3 movimentações registradas';

  SELECT * INTO v_wallet
  FROM public.loyalty_wallets
  WHERE business_id = v_biz_id AND customer_id = v_cust_id;
  ASSERT v_wallet.points_balance = 150.0, 'Saldo final da carteira inconsistente com ledger';
  ASSERT v_wallet.tier = 'silver', 'Tier silver deveria ter sido atribuído após 500 lifetime_points';

  RAISE NOTICE '>>> FIDELIDADE: PASSOU COM SUCESSO! <<<';

  -- ===========================================================================
  -- 3. CLEANUP SEGURO
  -- ===========================================================================
  RAISE NOTICE '--- Limpeza dos dados de teste ---';
  -- Eventos
  DELETE FROM public.event_tickets WHERE event_id = v_event_id;
  DELETE FROM public.event_registrations WHERE event_id = v_event_id;
  DELETE FROM public.event_batches WHERE event_id = v_event_id;
  DELETE FROM public.events WHERE id = v_event_id;

  -- Fidelidade
  DELETE FROM public.loyalty_redemptions WHERE business_id = v_biz_id;
  DELETE FROM public.loyalty_rewards WHERE id = v_reward_id;
  DELETE FROM public.loyalty_ledger WHERE business_id = v_biz_id;
  DELETE FROM public.loyalty_wallets WHERE business_id = v_biz_id;
  DELETE FROM public.loyalty_programs WHERE id = v_prog_id;

  -- Checkout sessions residuais
  DELETE FROM public.checkout_sessions WHERE business_id = v_biz_id;
  -- Domain events
  DELETE FROM public.domain_events WHERE business_id = v_biz_id;
  -- Base
  DELETE FROM public.customers WHERE id = v_cust_id;
  DELETE FROM public.businesses WHERE id = v_biz_id;

  RAISE NOTICE '>>> TODAS AS ASSERÇÕES DA ONDA 4 PASSARAM COM SUCESSO! <<<';
END $$;
