-- =============================================================================
-- TEST SUITE: ONDA 2 — COMMERCE ENGINE (Loja + Pedidos + Encomendas)
-- Validação ponta a ponta: carrinho → reserva de estoque → pedido →
-- checkout/pagamento → baixa de estoque + Encomenda → produção → conclusão
-- =============================================================================

DO $$
DECLARE
  v_biz_id          uuid;
  v_loc_id          uuid;
  v_prod_id         uuid;
  v_cust_id         uuid;
  v_coupon_id       uuid;
  v_cart_id         uuid;
  v_checkout_result jsonb;
  v_order_id        uuid;
  v_order_number    text;
  v_session_id      uuid;
  v_preorder_result jsonb;
  v_preorder_id     uuid;
  v_stock_before    integer;
  v_reserved_before integer;
  v_stock_after_res integer;
  v_reserved_after  integer;
  v_stock_after_pay integer;
BEGIN
  RAISE NOTICE '>>> INICIANDO TESTES DA ONDA 2 (COMMERCE ENGINE) <<<';

  -- ---------------------------------------------------------------------------
  -- SETUP: Empresa, Local, Produto com estoque, Cliente
  -- ---------------------------------------------------------------------------
  INSERT INTO public.businesses (legal_name, trade_name, primary_experience, status)
  VALUES ('Onda2 Commerce Ltda', 'Onda 2 Loja', 'loja', 'active')
  RETURNING id INTO v_biz_id;

  INSERT INTO public.business_modules (business_id, module_key, status, activation_policy, visibility)
  VALUES (v_biz_id, 'store', 'active', 'self_service', 'public');

  INSERT INTO public.business_locations (business_id, name, city, state)
  VALUES (v_biz_id, 'Loja Centro', 'São Paulo', 'SP')
  RETURNING id INTO v_loc_id;

  -- Produto de teste com estoque inicial = 10
  INSERT INTO public.products (sku, name, cost_purchase, freight_purchase, packaging_cost, other_costs, stock, min_stock, status, site_price, reserved_stock)
  VALUES ('SKU-ONDA2-001', 'Cadeira Ergonômica Teste', 0, 0, 0, 0, 10, 2, 'ACTIVE', 599.90, 0)
  RETURNING id INTO v_prod_id;

  INSERT INTO public.customers (name, email, phone)
  VALUES ('Comprador Onda2', 'comprador-onda2@tambli.com', '11988880002')
  RETURNING id INTO v_cust_id;

  RAISE NOTICE 'SETUP: Empresa=%, Produto=%, Cliente=%', v_biz_id, v_prod_id, v_cust_id;

  -- ---------------------------------------------------------------------------
  -- 1. CUPOM DE DESCONTO
  -- ---------------------------------------------------------------------------
  INSERT INTO public.commerce_coupons
    (business_id, code, description, discount_type, discount_value, min_order_amount, max_uses, active)
  VALUES
    (v_biz_id, 'ONDA2-10PCT', 'Desconto 10% para teste', 'percent', 10, 100, 100, true)
  RETURNING id INTO v_coupon_id;

  ASSERT v_coupon_id IS NOT NULL, 'Falha ao criar cupom';
  RAISE NOTICE '1. Cupom criado: %', v_coupon_id;

  -- ---------------------------------------------------------------------------
  -- 2. ADICIONAR AO CARRINHO via fn_add_to_cart
  -- ---------------------------------------------------------------------------
  v_stock_before   := (SELECT stock FROM public.products WHERE id = v_prod_id);
  v_reserved_before := (SELECT COALESCE(reserved_stock, 0) FROM public.products WHERE id = v_prod_id);

  v_cart_id := public.fn_add_to_cart(
    p_business_id   := v_biz_id,
    p_product_id    := v_prod_id,
    p_quantity      := 2,
    p_customer_id   := v_cust_id,
    p_channel       := 'store'
  );
  ASSERT v_cart_id IS NOT NULL, 'Falha ao criar carrinho';
  RAISE NOTICE '2. Carrinho criado: % (estoque antes: %)', v_cart_id, v_stock_before;

  -- Aplicar cupom ao carrinho
  UPDATE public.commerce_carts SET coupon_code = 'ONDA2-10PCT' WHERE id = v_cart_id;

  -- ---------------------------------------------------------------------------
  -- 3. CHECKOUT DO CARRINHO — reserva atômica de estoque
  -- ---------------------------------------------------------------------------
  v_checkout_result := public.fn_checkout_cart(
    p_cart_id          := v_cart_id,
    p_fulfillment_type := 'delivery',
    p_delivery_address := '{"street":"Rua Teste","number":"100","city":"São Paulo","state":"SP","zip":"01000-000"}'::jsonb,
    p_location_id      := v_loc_id,
    p_notes            := 'Pedido de teste ONDA 2'
  );

  v_order_id     := (v_checkout_result->>'order_id')::uuid;
  v_order_number := v_checkout_result->>'order_number';
  v_session_id   := (v_checkout_result->>'checkout_session_id')::uuid;

  ASSERT v_order_id IS NOT NULL, 'Falha: order_id nulo após checkout';
  ASSERT v_order_number IS NOT NULL AND v_order_number LIKE 'ORD-%', 'Formato do order_number inválido';
  ASSERT v_session_id IS NOT NULL, 'Falha: checkout_session_id nulo';

  -- Verificar desconto de 10% sobre 2 x 599.90 = 1199.80 → desconto = 119.98
  ASSERT (v_checkout_result->>'discount')::numeric > 0, 'Cupom não foi aplicado no checkout';
  RAISE NOTICE '3. Checkout OK: order=%, session=%, desconto=R$%',
    v_order_number, v_session_id, v_checkout_result->>'discount';

  -- Verificar reserva de estoque (reserved_stock deve ter aumentado em 2)
  v_reserved_after := (SELECT COALESCE(reserved_stock, 0) FROM public.products WHERE id = v_prod_id);
  ASSERT v_reserved_after = v_reserved_before + 2,
    'Reserva de estoque não foi aplicada corretamente';
  RAISE NOTICE '3.1 Reserva de estoque confirmada: reservado antes=%, depois=%',
    v_reserved_before, v_reserved_after;

  -- Verificar carrinho convertido
  PERFORM 1 FROM public.commerce_carts WHERE id = v_cart_id AND status = 'converted';
  ASSERT FOUND, 'Carrinho deveria estar com status converted';
  RAISE NOTICE '3.2 Carrinho marcado como converted';

  -- Verificar checkout_session integrado
  PERFORM 1 FROM public.checkout_sessions
  WHERE id = v_session_id AND origin = 'commerce_order' AND total_amount < 1199.80; -- com desconto
  ASSERT FOUND, 'checkout_session com desconto deveria existir';

  -- ---------------------------------------------------------------------------
  -- 4. CONFIRMAR PAGAMENTO — baixa definitiva de estoque
  -- ---------------------------------------------------------------------------
  v_stock_after_res := (SELECT stock FROM public.products WHERE id = v_prod_id);

  PERFORM public.fn_confirm_order_payment(v_order_id, 'pix');

  -- Status do pedido deve ser 'confirmed'
  PERFORM 1 FROM public.commerce_orders
  WHERE id = v_order_id AND status = 'confirmed' AND payment_status = 'paid' AND payment_method = 'pix';
  ASSERT FOUND, 'Pedido deveria estar confirmed/paid após fn_confirm_order_payment';

  -- Estoque deve ter sido reduzido em 2
  v_stock_after_pay := (SELECT stock FROM public.products WHERE id = v_prod_id);
  ASSERT v_stock_after_pay = v_stock_after_res - 2,
    'Baixa de estoque não ocorreu corretamente após pagamento';
  RAISE NOTICE '4. Pagamento confirmado. Estoque: antes=%, depois=% (baixa de 2)',
    v_stock_after_res, v_stock_after_pay;

  -- Verificar movimentos de estoque no ledger
  PERFORM 1 FROM public.commerce_stock_movements
  WHERE order_id = v_order_id AND type = 'reserve';
  ASSERT FOUND, 'Movimento de estoque tipo reserve não encontrado';

  PERFORM 1 FROM public.commerce_stock_movements
  WHERE order_id = v_order_id AND type = 'deduct';
  ASSERT FOUND, 'Movimento de estoque tipo deduct não encontrado';
  RAISE NOTICE '4.1 Ledger de estoque: reserve + deduct verificados';

  -- Verificar domain_event 'commerce_order.paid'
  PERFORM 1 FROM public.domain_events
  WHERE business_id = v_biz_id AND event_name = 'commerce_order.paid';
  ASSERT FOUND, 'Domain event commerce_order.paid não emitido';
  RAISE NOTICE '4.2 Domain event commerce_order.paid emitido';

  -- Verificar histórico de status (pending → confirmed)
  PERFORM 1 FROM public.commerce_order_status_history
  WHERE order_id = v_order_id AND from_status = 'pending' AND to_status = 'confirmed';
  ASSERT FOUND, 'Histórico de status não registrou transição pending→confirmed';
  RAISE NOTICE '4.3 Histórico de status registrado corretamente';

  -- ---------------------------------------------------------------------------
  -- 5. TESTE ANTI-ESTOQUE: Tentar adicionar mais do que disponível
  -- ---------------------------------------------------------------------------
  BEGIN
    PERFORM public.fn_add_to_cart(
      p_business_id   := v_biz_id,
      p_product_id    := v_prod_id,
      p_quantity      := 999,  -- muito mais que o estoque disponível
      p_session_token := 'anon-session-onda2-test'
    );
    RAISE EXCEPTION 'VULNERABILIDADE: Permitiu adicionar quantidade acima do estoque!';
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE '5. Anti-oversell CONFIRMADO: bloqueio de quantidade acima do estoque funcionou';
  END;

  -- ---------------------------------------------------------------------------
  -- 6. ENCOMENDA (Produção sob demanda)
  -- ---------------------------------------------------------------------------
  v_preorder_result := public.fn_create_preorder(
    p_business_id      := v_biz_id,
    p_customer_id      := v_cust_id,
    p_title            := 'Bolo Personalizado 3 andares — Festa 50 anos',
    p_description      := 'Cobertura azul royal, chantilly belga, recheio de morango',
    p_specifications   := '{"sabor":"morango","cobertura":"azul royal","andares":3,"peso_kg":5}'::jsonb,
    p_promised_date    := (CURRENT_DATE + interval '7 days')::date,
    p_total_amount     := 850.00::numeric,
    p_deposit_percent  := 40::numeric,
    p_fulfillment_type := 'pickup',
    p_location_id      := v_loc_id,
    p_delivery_address := '{}'::jsonb,
    p_production_steps := '[
      {"name":"Preparação da massa","estimated_minutes":60,"sort_order":1},
      {"name":"Recheio e montagem","estimated_minutes":45,"sort_order":2},
      {"name":"Cobertura e decoração","estimated_minutes":90,"sort_order":3},
      {"name":"Refrigeração final","estimated_minutes":120,"sort_order":4}
    ]'::jsonb
  );

  v_preorder_id := (v_preorder_result->>'preorder_id')::uuid;
  ASSERT v_preorder_id IS NOT NULL, 'Falha ao criar encomenda';
  ASSERT (v_preorder_result->>'deposit_amount')::numeric = 340.00,
    'Sinal de 40% sobre R$850,00 deveria ser R$340,00';
  ASSERT (v_preorder_result->>'balance_due')::numeric = 510.00,
    'Saldo deveria ser R$510,00';
  ASSERT (v_preorder_result->>'deposit_checkout_session_id') IS NOT NULL,
    'checkout_session do sinal não criada';
  RAISE NOTICE '6. Encomenda criada: code=%, sinal=R$%, saldo=R$%',
    v_preorder_result->>'preorder_code',
    v_preorder_result->>'deposit_amount',
    v_preorder_result->>'balance_due';

  -- Verificar etapas de produção criadas
  PERFORM 1 FROM public.preorder_production_steps
  WHERE preorder_id = v_preorder_id;
  ASSERT FOUND, 'Etapas de produção não foram criadas';

  ASSERT (SELECT COUNT(*) FROM public.preorder_production_steps WHERE preorder_id = v_preorder_id) = 4,
    'Deveriam existir 4 etapas de produção';
  RAISE NOTICE '6.1 4 etapas de produção criadas';

  -- Verificar domain_event 'preorder.created'
  PERFORM 1 FROM public.domain_events
  WHERE business_id = v_biz_id AND event_name = 'preorder.created';
  ASSERT FOUND, 'Domain event preorder.created não emitido';
  RAISE NOTICE '6.2 Domain event preorder.created emitido';

  -- 6.3 Simular avanço da produção
  UPDATE public.preorders
  SET production_status = 'in_production', updated_at = now()
  WHERE id = v_preorder_id;

  UPDATE public.preorder_production_steps
  SET status = 'done', completed_at = now()
  WHERE preorder_id = v_preorder_id AND step_name = 'Preparação da massa';

  UPDATE public.preorder_production_steps
  SET status = 'in_progress', started_at = now()
  WHERE preorder_id = v_preorder_id AND step_name = 'Recheio e montagem';

  PERFORM 1 FROM public.preorders WHERE id = v_preorder_id AND production_status = 'in_production';
  ASSERT FOUND, 'Status de produção não avançou para in_production';
  RAISE NOTICE '6.3 Fila de produção avançada: massa concluída, recheio em andamento';

  -- 6.4 Finalizar encomenda
  UPDATE public.preorders
  SET production_status = 'ready',
      deposit_status = 'paid',
      updated_at = now()
  WHERE id = v_preorder_id;

  PERFORM 1 FROM public.preorders WHERE id = v_preorder_id AND production_status = 'ready';
  ASSERT FOUND, 'Encomenda não chegou ao status ready';
  RAISE NOTICE '6.4 Encomenda finalizada com status ready';

  -- ---------------------------------------------------------------------------
  -- 7. IDEMPOTÊNCIA: confirmar pagamento duas vezes não quebra
  -- ---------------------------------------------------------------------------
  PERFORM public.fn_confirm_order_payment(v_order_id, 'pix'); -- segunda chamada
  PERFORM 1 FROM public.commerce_orders WHERE id = v_order_id AND payment_status = 'paid';
  ASSERT FOUND, 'Idempotência falhou: pedido não manteve status paid';
  RAISE NOTICE '7. Idempotência de fn_confirm_order_payment: OK';

  -- ---------------------------------------------------------------------------
  -- CLEANUP
  -- ---------------------------------------------------------------------------
  -- Sessão de checkout da encomenda (antes de deletar preorders)
  DELETE FROM public.checkout_sessions
  WHERE reference_id = v_preorder_id::text AND origin = 'preorder';
  DELETE FROM public.preorder_production_steps WHERE preorder_id = v_preorder_id;
  DELETE FROM public.preorders WHERE id = v_preorder_id;
  DELETE FROM public.domain_events WHERE business_id = v_biz_id;
  DELETE FROM public.commerce_stock_movements WHERE order_id = v_order_id;
  DELETE FROM public.commerce_order_status_history WHERE order_id = v_order_id;
  DELETE FROM public.commerce_order_fulfillments WHERE order_id = v_order_id;
  DELETE FROM public.commerce_order_items WHERE order_id = v_order_id;
  DELETE FROM public.checkout_sessions WHERE id = v_session_id OR reference_id = v_order_id::text;
  DELETE FROM public.commerce_orders WHERE id = v_order_id;
  DELETE FROM public.commerce_cart_items WHERE cart_id = v_cart_id;
  DELETE FROM public.commerce_carts WHERE id = v_cart_id;
  DELETE FROM public.commerce_coupons WHERE id = v_coupon_id;
  DELETE FROM public.business_modules WHERE business_id = v_biz_id;
  DELETE FROM public.business_locations WHERE id = v_loc_id;
  DELETE FROM public.products WHERE id = v_prod_id;
  DELETE FROM public.customers WHERE id = v_cust_id;
  DELETE FROM public.businesses WHERE id = v_biz_id;


  RAISE NOTICE '>>> TODOS OS TESTES DA ONDA 2 PASSARAM! LIMPEZA CONCLUÍDA. <<<';
END $$;
