-- =============================================================================
-- MIGRATION 043 — TAMBLI PLAY (Universal Checkout Infrastructure & SaaS Billing)
-- =============================================================================
-- Reutiliza e estende checkout_sessions para suporte universal aos 2 contextos:
-- 1. platform_billing: Comerciante contratando/renovando módulos SaaS da Tambli
-- 2. customer_checkout: Cliente final pagando pedidos/links de um comerciante
--
-- Regras de Segurança:
-- - Preço e entitlements de platform_billing calculados 100% no servidor.
-- - Confirmação idempotente via fn_confirm_checkout_payment (disparada por webhook).
-- - Frontend NUNCA ativa módulos diretamente.
-- =============================================================================

BEGIN;

-- 1. ADICIONAR COLUNA billing_context EM checkout_sessions
ALTER TABLE public.checkout_sessions
  ADD COLUMN IF NOT EXISTS billing_context text NOT NULL DEFAULT 'customer_checkout';

-- Adicionar constraint segura para billing_context
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_checkout_billing_context'
  ) THEN
    ALTER TABLE public.checkout_sessions
      ADD CONSTRAINT chk_checkout_billing_context
      CHECK (billing_context IN ('customer_checkout', 'platform_billing'));
  END IF;
END $$;

-- 2. EXPANDIR chk_checkout_origin PARA INCLUIR 'platform_billing'
ALTER TABLE public.checkout_sessions
  DROP CONSTRAINT IF EXISTS chk_checkout_origin;

ALTER TABLE public.checkout_sessions
  ADD CONSTRAINT chk_checkout_origin CHECK (origin IN (
    'marketplace', 'store', 'payment_link', 'services',
    'budget', 'recurring', 'reservation', 'order', 'rental', 'event',
    'commerce_order', 'preorder',
    -- NOVO: Contratação de módulos e assinaturas da plataforma Tambli
    'platform_billing'
  ));

COMMENT ON COLUMN public.checkout_sessions.billing_context IS
  'Contexto do checkout: platform_billing (SaaS Tambli) ou customer_checkout (operação de comerciante).';

-- 3. TABELA HISTÓRICA / CONTRATOS SAAS: business_module_contracts
-- Mantém a rastreabilidade da contratação do módulo pelo comerciante
CREATE TABLE IF NOT EXISTS public.business_module_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  module_key TEXT NOT NULL,
  plan_type TEXT NOT NULL DEFAULT 'monthly' CHECK (plan_type IN ('monthly', 'annual', 'lifetime')),
  price NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  currency TEXT NOT NULL DEFAULT 'BRL',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'cancelled', 'past_due')),
  last_checkout_session_id UUID REFERENCES public.checkout_sessions(id) ON DELETE SET NULL,
  starts_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  renews_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_business_module_contract UNIQUE (business_id, module_key)
);

CREATE INDEX IF NOT EXISTS idx_bmc_business ON public.business_module_contracts(business_id);
CREATE INDEX IF NOT EXISTS idx_bmc_module ON public.business_module_contracts(module_key);
CREATE INDEX IF NOT EXISTS idx_bmc_status ON public.business_module_contracts(status);

ALTER TABLE public.business_module_contracts ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'business_module_contracts' AND policyname = 'bmc: members read'
  ) THEN
    CREATE POLICY "bmc: members read" ON public.business_module_contracts
      FOR SELECT TO authenticated
      USING (public.fn_is_business_member(business_id, auth.uid()));
  END IF;
END $$;

-- 4. RPC: CRIAÇÃO SEGURA DE SESSÃO PLATFORM_BILLING (Preços no Backend)
CREATE OR REPLACE FUNCTION public.fn_create_platform_billing_session(
  p_business_id UUID,
  p_module_key TEXT,
  p_plan_type TEXT DEFAULT 'monthly',
  p_customer_snapshot JSONB DEFAULT '{}'::jsonb,
  p_success_url TEXT DEFAULT NULL,
  p_cancel_url TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_price NUMERIC(10,2);
  v_module_title TEXT;
  v_session_id UUID;
  v_items JSONB;
BEGIN
  -- Validar se empresa existe
  IF NOT EXISTS (SELECT 1 FROM public.businesses WHERE id = p_business_id) THEN
    RAISE EXCEPTION 'Negócio % não encontrado.', p_business_id;
  END IF;

  -- Tabela de preços oficial e imutável no backend
  CASE LOWER(p_module_key)
    WHEN 'link' THEN
      v_price := 49.00;
      v_module_title := 'Tambli Link — Gestão de Pagamentos Rápidos';
    WHEN 'agenda' THEN
      v_price := 89.00;
      v_module_title := 'Tambli Agenda — Agendamentos Inteligentes';
    WHEN 'loja', 'commerce' THEN
      v_price := 129.00;
      v_module_title := 'Tambli Loja — E-commerce Completo';
    WHEN 'rentals', 'locacao' THEN
      v_price := 119.00;
      v_module_title := 'Tambli Locação — Gestão de Equipamentos e Locações';
    WHEN 'reservas' THEN
      v_price := 89.00;
      v_module_title := 'Tambli Reservas — Gestão de Mesas e Espaços';
    WHEN 'events', 'eventos' THEN
      v_price := 99.00;
      v_module_title := 'Tambli Eventos — Ingressos e Experiências';
    WHEN 'compras' THEN
      v_price := 79.00;
      v_module_title := 'Tambli Compras — Inteligência de Fornecedores e Arbitragem';
    WHEN 'fidelidade' THEN
      v_price := 59.00;
      v_module_title := 'Tambli Fidelidade — Programas de Pontos e Cashback';
    WHEN 'recorrencia' THEN
      v_price := 89.00;
      v_module_title := 'Tambli Recorrência — Planos e Mensalidades';
    WHEN 'cardapio' THEN
      v_price := 69.00;
      v_module_title := 'Tambli Cardápio — Cardápio Digital e Pedidos';
    WHEN 'pedidos' THEN
      v_price := 79.00;
      v_module_title := 'Tambli Pedidos — Gestão Unificada de Ordens';
    WHEN 'encomendas' THEN
      v_price := 79.00;
      v_module_title := 'Tambli Encomendas — Pré-vendas e Produção';
    WHEN 'catalogo' THEN
      v_price := 49.00;
      v_module_title := 'Tambli Catálogo — Catálogo Interativo';
    WHEN 'orcamentos' THEN
      v_price := 49.00;
      v_module_title := 'Tambli Orçamentos — Propostas Comerciais';
    ELSE
      v_price := 59.00;
      v_module_title := 'Tambli ' || INITCAP(p_module_key);
  END CASE;

  -- Ajuste de plano anual (desconto de 2 meses)
  IF p_plan_type = 'annual' THEN
    v_price := ROUND(v_price * 10, 2);
  END IF;

  v_items := jsonb_build_array(
    jsonb_build_object(
      'sku', 'module_' || LOWER(p_module_key),
      'name', v_module_title,
      'plan', p_plan_type,
      'price', v_price,
      'quantity', 1
    )
  );

  -- Inserir checkout session universal
  INSERT INTO public.checkout_sessions (
    business_id,
    billing_context,
    origin,
    reference_id,
    customer_snapshot,
    items,
    subtotal,
    discount_amount,
    shipping_amount,
    total_amount,
    currency,
    payment_methods_allowed,
    payment_status,
    success_url,
    cancel_url,
    metadata
  ) VALUES (
    p_business_id,
    'platform_billing',
    'platform_billing',
    LOWER(p_module_key),
    p_customer_snapshot,
    v_items,
    v_price,
    0.00,
    0.00,
    v_price,
    'BRL',
    '["pix","credit_card"]'::jsonb,
    'pending',
    COALESCE(p_success_url, '/play/success?session='),
    COALESCE(p_cancel_url, '/play/cancelled?session='),
    jsonb_build_object(
      'module_key', LOWER(p_module_key),
      'plan_type', p_plan_type,
      'module_title', v_module_title,
      'billing_context', 'platform_billing'
    )
  )
  RETURNING id INTO v_session_id;

  RETURN jsonb_build_object(
    'success', true,
    'session_id', v_session_id,
    'total_amount', v_price,
    'module_key', LOWER(p_module_key),
    'plan_type', p_plan_type
  );
END;
$$;

-- 5. RPC: CONFIRMAÇÃO DE PAGAMENTO E ATIVAÇÃO ATÔMICA (Acionada via Webhook)
CREATE OR REPLACE FUNCTION public.fn_confirm_checkout_payment(
  p_session_id UUID,
  p_payment_gateway TEXT DEFAULT 'mercadopago',
  p_gateway_id TEXT DEFAULT NULL,
  p_gateway_response JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session public.checkout_sessions%ROWTYPE;
  v_module_key TEXT;
  v_plan_type TEXT;
  v_renews_at TIMESTAMPTZ;
BEGIN
  -- Buscar a sessão com lock
  SELECT * INTO v_session
  FROM public.checkout_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sessão de checkout % não encontrada.', p_session_id;
  END IF;

  -- Idempotência: se já pago, retorna sucesso imediatamente
  IF v_session.payment_status = 'paid' THEN
    RETURN jsonb_build_object(
      'success', true,
      'idempotent', true,
      'session_id', v_session.id,
      'payment_status', 'paid',
      'billing_context', v_session.billing_context,
      'reference_id', v_session.reference_id
    );
  END IF;

  -- 1. Atualizar sessão de checkout
  UPDATE public.checkout_sessions
  SET
    payment_status = 'paid',
    paid_at = now(),
    payment_gateway = p_payment_gateway,
    payment_gateway_id = p_gateway_id,
    payment_gateway_response = p_gateway_response,
    updated_at = now()
  WHERE id = v_session.id;

  -- 2. FLUXO A: PLATFORM BILLING (Comerciante contratando Tambli)
  IF v_session.billing_context = 'platform_billing' THEN
    v_module_key := COALESCE(v_session.metadata->>'module_key', v_session.reference_id);
    v_plan_type := COALESCE(v_session.metadata->>'plan_type', 'monthly');

    IF v_plan_type = 'annual' THEN
      v_renews_at := now() + interval '1 year';
    ELSE
      v_renews_at := now() + interval '1 month';
    END IF;

    -- Ativar módulo com segurança em business_modules
    INSERT INTO public.business_modules (
      business_id,
      module_key,
      status,
      activation_policy,
      visibility,
      settings,
      metadata,
      updated_at
    ) VALUES (
      v_session.business_id,
      v_module_key,
      'active',
      'self_service',
      'public',
      '{}'::jsonb,
      jsonb_build_object(
        'activated_via', 'platform_billing',
        'session_id', v_session.id,
        'plan_type', v_plan_type,
        'activated_at', now()
      ),
      now()
    )
    ON CONFLICT (business_id, module_key)
    DO UPDATE SET
      status = 'active',
      activation_policy = 'self_service',
      updated_at = now(),
      metadata = public.business_modules.metadata || jsonb_build_object(
        'last_session_id', v_session.id,
        'last_paid_at', now(),
        'plan_type', v_plan_type
      );

    -- Registrar/atualizar contrato SaaS
    INSERT INTO public.business_module_contracts (
      business_id,
      module_key,
      plan_type,
      price,
      currency,
      status,
      last_checkout_session_id,
      starts_at,
      renews_at,
      metadata
    ) VALUES (
      v_session.business_id,
      v_module_key,
      v_plan_type,
      v_session.total_amount,
      v_session.currency,
      'active',
      v_session.id,
      now(),
      v_renews_at,
      jsonb_build_object('activated_at', now(), 'session_id', v_session.id)
    )
    ON CONFLICT (business_id, module_key)
    DO UPDATE SET
      status = 'active',
      price = v_session.total_amount,
      last_checkout_session_id = v_session.id,
      renews_at = v_renews_at,
      updated_at = now();

    -- Emitir evento de domínio
    INSERT INTO public.domain_events (
      business_id,
      event_name,
      payload
    ) VALUES (
      v_session.business_id,
      'platform.module_activated',
      jsonb_build_object(
        'business_id', v_session.business_id,
        'module_key', v_module_key,
        'session_id', v_session.id,
        'plan_type', v_plan_type,
        'amount', v_session.total_amount
      )
    );

    RETURN jsonb_build_object(
      'success', true,
      'billing_context', 'platform_billing',
      'session_id', v_session.id,
      'module_key', v_module_key,
      'status', 'active',
      'redirect_slug', v_module_key
    );

  -- 3. FLUXO B: CUSTOMER CHECKOUT (Cliente pagando o comerciante)
  ELSE
    -- Emitir evento de domínio operacional
    INSERT INTO public.domain_events (
      business_id,
      event_name,
      payload
    ) VALUES (
      v_session.business_id,
      'checkout.payment_confirmed',
      jsonb_build_object(
        'session_id', v_session.id,
        'origin', v_session.origin,
        'reference_id', v_session.reference_id,
        'total_amount', v_session.total_amount,
        'customer_id', v_session.customer_id
      )
    );

    -- Atualizações de origem idempotentes conforme tipo
    IF v_session.origin = 'payment_link' AND v_session.reference_id IS NOT NULL THEN
      UPDATE public.payment_links
      SET status = 'paid', updated_at = now()
      WHERE id::text = v_session.reference_id;
    ELSIF v_session.origin IN ('store', 'commerce_order') AND v_session.reference_id IS NOT NULL THEN
      UPDATE public.orders
      SET payment_status = 'paid', status = 'confirmed', updated_at = now()
      WHERE id::text = v_session.reference_id OR order_number = v_session.reference_id;
    END IF;

    RETURN jsonb_build_object(
      'success', true,
      'billing_context', 'customer_checkout',
      'session_id', v_session.id,
      'origin', v_session.origin,
      'reference_id', v_session.reference_id
    );
  END IF;
END;
$$;

-- 6. RPC DE CONSULTA PÚBLICA SEGURA PARA O PLAY
CREATE OR REPLACE FUNCTION public.fn_get_play_checkout_details(p_session_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
  v_session public.checkout_sessions%ROWTYPE;
  v_biz public.businesses%ROWTYPE;
BEGIN
  SELECT * INTO v_session
  FROM public.checkout_sessions
  WHERE id = p_session_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'SESSION_NOT_FOUND');
  END IF;

  IF v_session.expires_at < now() AND v_session.payment_status = 'pending' THEN
    RETURN jsonb_build_object(
      'error', 'SESSION_EXPIRED',
      'session_id', v_session.id,
      'payment_status', 'expired'
    );
  END IF;

  SELECT * INTO v_biz
  FROM public.businesses
  WHERE id = v_session.business_id;

  RETURN jsonb_build_object(
    'id', v_session.id,
    'billing_context', v_session.billing_context,
    'origin', v_session.origin,
    'reference_id', v_session.reference_id,
    'items', v_session.items,
    'subtotal', v_session.subtotal,
    'discount_amount', v_session.discount_amount,
    'shipping_amount', v_session.shipping_amount,
    'total_amount', v_session.total_amount,
    'currency', v_session.currency,
    'payment_methods_allowed', v_session.payment_methods_allowed,
    'payment_status', v_session.payment_status,
    'paid_at', v_session.paid_at,
    'expires_at', v_session.expires_at,
    'customer_snapshot', v_session.customer_snapshot,
    'metadata', v_session.metadata,
    'business', jsonb_build_object(
      'id', v_biz.id,
      'trade_name', CASE WHEN v_session.billing_context = 'platform_billing' THEN 'Tambli' ELSE v_biz.trade_name END,
      'slug', v_biz.slug
    )
  );
END;
$$;

-- Permissões
GRANT EXECUTE ON FUNCTION public.fn_create_platform_billing_session TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.fn_confirm_checkout_payment TO authenticated, service_role, anon;
GRANT EXECUTE ON FUNCTION public.fn_get_play_checkout_details TO anon, authenticated;

COMMIT;
