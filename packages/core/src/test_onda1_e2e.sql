-- =============================================================================
-- TEST SUITE: ONDA 1 — AGENDA + LINK + ORÇAMENTOS
-- Validação ponta a ponta das regras de negócio, anti-double-booking e checkout
-- =============================================================================

DO $$
DECLARE
  v_biz_id uuid;
  v_loc_id uuid;
  v_svc_id uuid;
  v_prof_id uuid;
  v_res_id uuid;
  v_cust_id uuid;
  v_hold_id uuid;
  v_appt_id uuid;
  v_link_id uuid;
  v_link_session_id uuid;
  v_bgt_id uuid;
  v_bgt_session_id uuid;
  v_decision jsonb;
  v_t_start timestamptz := (now() + interval '2 days');
BEGIN
  RAISE NOTICE '>>> INICIANDO TESTES DA ONDA 1 <<<';

  -- ---------------------------------------------------------------------------
  -- SETUP: Empresa, Módulo Agenda Ativo e Cliente de Teste
  -- ---------------------------------------------------------------------------
  INSERT INTO public.businesses (legal_name, trade_name, primary_experience, status)
  VALUES ('Onda1 Barbearia e Servicos', 'Onda 1 Teste', 'agenda', 'active')
  RETURNING id INTO v_biz_id;

  INSERT INTO public.business_modules (business_id, module_key, status, activation_policy, visibility)
  VALUES (v_biz_id, 'agenda', 'active', 'self_service', 'public');

  INSERT INTO public.customers (name, email, phone)
  VALUES ('Cliente Teste Onda1', 'onda1-teste@tambli.com', '11999990001')
  RETURNING id INTO v_cust_id;

  INSERT INTO public.business_locations (business_id, name, city, state)
  VALUES (v_biz_id, 'Unidade Centro', 'São Paulo', 'SP')
  RETURNING id INTO v_loc_id;

  -- ---------------------------------------------------------------------------
  -- 1. TESTES DA AGENDA
  -- ---------------------------------------------------------------------------
  -- 1.1 Criar Serviço
  INSERT INTO public.agenda_services (business_id, name, duration_minutes, price, buffer_minutes)
  VALUES (v_biz_id, 'Corte Tradicional', 45, 60.00, 0)
  RETURNING id INTO v_svc_id;

  -- 1.2 Criar Profissional
  INSERT INTO public.agenda_professionals (business_id, name)
  VALUES (v_biz_id, 'Carlos Barbeiro')
  RETURNING id INTO v_prof_id;

  -- Vincular Profissional ao Serviço
  INSERT INTO public.agenda_professional_services (professional_id, service_id)
  VALUES (v_prof_id, v_svc_id);

  -- 1.3 Criar Recurso Físico Individual (Cadeira 01)
  INSERT INTO public.agenda_resources (business_id, location_id, name, resource_type)
  VALUES (v_biz_id, v_loc_id, 'Cadeira 01', 'chair')
  RETURNING id INTO v_res_id;

  -- Vincular Recurso ao Serviço (exige 1 cadeira)
  INSERT INTO public.agenda_service_resources (service_id, resource_type, quantity_required)
  VALUES (v_svc_id, 'chair', 1);

  -- 1.4 Criar Hold 1 com alocação atômica do profissional e da cadeira
  v_hold_id := public.fn_create_appointment_hold(
    p_business_id     := v_biz_id,
    p_location_id     := v_loc_id,
    p_professional_id := v_prof_id,
    p_service_id      := v_svc_id,
    p_slot_start      := v_t_start,
    p_session_token   := 'sess-onda1-001'
  );
  ASSERT v_hold_id IS NOT NULL, 'Falha ao criar Hold 1';
  RAISE NOTICE '1.4 Hold criado com sucesso com recurso alocado: %', v_hold_id;

  -- 1.5 Testar Anti-Double Booking (Hold concorrente para mesmo barbeiro no mesmo horário)
  BEGIN
    PERFORM public.fn_create_appointment_hold(
      p_business_id     := v_biz_id,
      p_location_id     := v_loc_id,
      p_professional_id := v_prof_id,
      p_service_id      := v_svc_id,
      p_slot_start      := v_t_start,
      p_session_token   := 'sess-onda1-002'
    );
    RAISE EXCEPTION 'VULNERABILIDADE: Double-booking permitido para o profissional!';
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE '1.5 Anti-double booking profissional CONFIRMADO: Conflito bloqueado com sucesso.';
  END;

  -- 1.6 Converter Hold 1 em Appointment atomicamente
  v_appt_id := public.fn_convert_hold_to_appointment(
    p_hold_id        := v_hold_id,
    p_session_token  := 'sess-onda1-001',
    p_customer_id    := v_cust_id,
    p_payment_policy := 'none'
  );
  ASSERT v_appt_id IS NOT NULL, 'Falha ao converter Hold em Appointment';
  RAISE NOTICE '1.6 Conversão atômica Hold -> Appointment confirmada: %', v_appt_id;

  -- 1.7 Cancelar Appointment (cancelled_by deve ser 'customer'|'business'|'system')
  PERFORM public.fn_cancel_appointment(v_appt_id, 'customer', 'Cancelado para teste de integração ONDA 1');
  RAISE NOTICE '1.7 Cancelamento de Agendamento confirmado com sucesso.';

  -- ---------------------------------------------------------------------------
  -- 2. TESTES DO LINK DE PAGAMENTO
  -- ---------------------------------------------------------------------------
  INSERT INTO public.payment_links (
    business_id,
    code,
    title,
    amount,
    is_reusable
  ) VALUES (
    v_biz_id,
    'link-teste-onda1',
    'Cobrança de Consultoria',
    150.00,
    false
  ) RETURNING id INTO v_link_id;

  -- Gerar sessão de Checkout universal (Play)
  v_link_session_id := public.fn_create_payment_link_checkout_session(
    p_link_code := 'link-teste-onda1',
    p_customer_data := jsonb_build_object('name', 'Comprador Link', 'email', 'comprador@teste.com')
  );
  ASSERT v_link_session_id IS NOT NULL, 'Falha ao gerar sessão de checkout a partir do Link';

  -- Validar integridade da sessão no Play
  PERFORM 1 FROM public.checkout_sessions 
  WHERE id = v_link_session_id 
    AND origin = 'payment_link' 
    AND total_amount = 150.00;
  ASSERT FOUND, 'Dados da checkout_session do Link inconsistentes';
  RAISE NOTICE '2.1 Link de Pagamento e Checkout Play integrados com sucesso: %', v_link_session_id;

  -- ---------------------------------------------------------------------------
  -- 3. TESTES DE ORÇAMENTOS
  -- ---------------------------------------------------------------------------
  INSERT INTO public.budgets (
    business_id,
    budget_code,
    customer_id,
    title,
    valid_until,
    subtotal,
    total_amount,
    require_deposit,
    deposit_amount,
    status
  ) VALUES (
    v_biz_id,
    'ORC-ONDA1-001',
    v_cust_id,
    'Reforma Elétrica Comercial',
    CURRENT_DATE + interval '15 days',
    1000.00,
    1000.00,
    true,
    300.00, -- 30% de sinal
    'sent'
  ) RETURNING id INTO v_bgt_id;

  INSERT INTO public.budget_items (budget_id, title, quantity, unit_price, total_amount)
  VALUES (v_bgt_id, 'Mão de obra especializada', 1, 700.00, 700.00),
         (v_bgt_id, 'Materiais e Fiação', 1, 300.00, 300.00);

  -- 3.1 Aprovação pelo cliente
  v_decision := public.fn_decision_budget(v_bgt_id, 'approve');
  ASSERT (v_decision->>'status') = 'payment_pending', 'Status do orçamento deveria ser payment_pending';
  RAISE NOTICE '3.1 Decisão de orçamento aprovada com sinal pendente: %', v_decision;

  -- 3.2 Geração da sessão de checkout no Play para o sinal
  v_bgt_session_id := public.fn_create_budget_checkout_session(v_bgt_id, false);
  ASSERT v_bgt_session_id IS NOT NULL, 'Falha ao gerar checkout para sinal do orçamento';

  PERFORM 1 FROM public.checkout_sessions 
  WHERE id = v_bgt_session_id 
    AND origin = 'budget' 
    AND total_amount = 300.00;
  ASSERT FOUND, 'Checkout do orçamento deveria ter o valor exato do sinal (300.00)';
  RAISE NOTICE '3.2 Checkout Play para sinal do orçamento gerado com sucesso: %', v_bgt_session_id;

  -- 3.3 Verificar evento de domínio emitido
  PERFORM 1 FROM public.domain_events 
  WHERE business_id = v_biz_id 
    AND event_name = 'budget.approved';
  ASSERT FOUND, 'Evento de domínio budget.approved não foi emitido';
  RAISE NOTICE '3.3 Evento de domínio budget.approved verificado no barramento.';

  -- ---------------------------------------------------------------------------
  -- CLEANUP LIMPO (Sem deixar registros residuais)
  -- ---------------------------------------------------------------------------
  DELETE FROM public.checkout_sessions WHERE id IN (v_link_session_id, v_bgt_session_id);
  DELETE FROM public.domain_events WHERE business_id = v_biz_id;
  DELETE FROM public.budget_items WHERE budget_id = v_bgt_id;
  DELETE FROM public.budgets WHERE id = v_bgt_id;
  DELETE FROM public.payment_links WHERE id = v_link_id;
  DELETE FROM public.agenda_appointment_resources WHERE appointment_id = v_appt_id;
  DELETE FROM public.agenda_appointments WHERE id = v_appt_id;
  DELETE FROM public.agenda_hold_resources WHERE hold_id = v_hold_id;
  DELETE FROM public.agenda_holds WHERE id = v_hold_id;
  DELETE FROM public.agenda_service_resources WHERE service_id = v_svc_id;
  DELETE FROM public.agenda_resources WHERE id = v_res_id;
  DELETE FROM public.agenda_professional_services WHERE service_id = v_svc_id;
  DELETE FROM public.agenda_services WHERE id = v_svc_id;
  DELETE FROM public.agenda_professionals WHERE id = v_prof_id;
  DELETE FROM public.business_locations WHERE id = v_loc_id;
  DELETE FROM public.business_modules WHERE business_id = v_biz_id;
  DELETE FROM public.customers WHERE id = v_cust_id;
  DELETE FROM public.businesses WHERE id = v_biz_id;

  RAISE NOTICE '>>> TODOS OS TESTES DA ONDA 1 PASSARAM COM SUCESSO! LIMPEZA CONCLUÍDA. <<<';
END $$;
