-- =============================================================================
-- MIGRATION 039 — ONDA 4: EVENTOS (eventos.tambli.com.br)
-- =============================================================================
-- Domínio: eventos.tambli.com.br
-- Ciclo: evento → lotes/capacidade → inscrição/participantes → ticket QR →
--        check-in idempotente → cancelamento → histórico.
-- Suporte: Eventos gratuitos e pagos (convergência checkout_sessions / Play).
-- Proteção: Anti-oversell via row lock no lote + capacidade total.
-- =============================================================================

BEGIN;

-- 1. TABELA DE EVENTOS
CREATE TABLE IF NOT EXISTS public.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  slug TEXT,
  description TEXT,
  location_type TEXT NOT NULL DEFAULT 'presential' CHECK (location_type IN ('presential', 'online', 'hybrid')),
  venue_name TEXT,
  address JSONB DEFAULT '{}'::jsonb,
  online_url TEXT,
  banner_url TEXT,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'paused', 'completed', 'canceled')),
  max_capacity INTEGER CHECK (max_capacity IS NULL OR max_capacity > 0),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_event_dates CHECK (end_at >= start_at)
);

CREATE INDEX IF NOT EXISTS idx_events_biz_status ON public.events(business_id, status);
CREATE INDEX IF NOT EXISTS idx_events_slug ON public.events(business_id, slug);

-- 2. TABELA DE LOTES DE INGRESSOS (BATCHES)
CREATE TABLE IF NOT EXISTS public.event_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  ticket_type TEXT NOT NULL DEFAULT 'standard' CHECK (ticket_type IN ('standard', 'vip', 'half_price', 'free', 'online')),
  price_cents INTEGER NOT NULL DEFAULT 0 CHECK (price_cents >= 0),
  total_quantity INTEGER NOT NULL CHECK (total_quantity > 0),
  sold_quantity INTEGER NOT NULL DEFAULT 0 CHECK (sold_quantity >= 0 AND sold_quantity <= total_quantity),
  sales_start_at TIMESTAMPTZ,
  sales_end_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'paused', 'sold_out', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_event_batches_event ON public.event_batches(event_id, status);

-- 3. TABELA DE INSCRIÇÕES / REGISTRATION
CREATE TABLE IF NOT EXISTS public.event_registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  checkout_session_id UUID REFERENCES public.checkout_sessions(id) ON DELETE SET NULL,
  buyer_name TEXT NOT NULL,
  buyer_email TEXT NOT NULL,
  buyer_phone TEXT,
  total_amount_cents INTEGER NOT NULL DEFAULT 0 CHECK (total_amount_cents >= 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'canceled', 'refunded')),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_event_reg_biz_event ON public.event_registrations(business_id, event_id, status);
CREATE INDEX IF NOT EXISTS idx_event_reg_customer ON public.event_registrations(customer_id);

-- 4. TABELA DE TICKETS / INGRESSOS INDIVIDUAIS COM QR
CREATE TABLE IF NOT EXISTS public.event_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id UUID NOT NULL REFERENCES public.event_registrations(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  batch_id UUID NOT NULL REFERENCES public.event_batches(id) ON DELETE RESTRICT,
  participant_name TEXT NOT NULL,
  participant_email TEXT,
  participant_document TEXT,
  ticket_code TEXT NOT NULL UNIQUE,
  security_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'valid' CHECK (status IN ('valid', 'used', 'canceled', 'refunded')),
  checked_in_at TIMESTAMPTZ,
  checked_in_by UUID,
  check_in_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_event_tickets_code ON public.event_tickets(ticket_code);
CREATE INDEX IF NOT EXISTS idx_event_tickets_event ON public.event_tickets(event_id, status);

-- 5. RLS
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_events_isolation ON public.events;
CREATE POLICY p_events_isolation ON public.events
  FOR ALL TO authenticated
  USING (
    business_id IN (
      SELECT bm.business_id FROM public.business_members bm WHERE bm.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS p_events_public_read ON public.events;
CREATE POLICY p_events_public_read ON public.events
  FOR SELECT TO anon
  USING (status = 'published');

DROP POLICY IF EXISTS p_event_batches_isolation ON public.event_batches;
CREATE POLICY p_event_batches_isolation ON public.event_batches
  FOR ALL TO authenticated
  USING (
    event_id IN (
      SELECT e.id FROM public.events e
      JOIN public.business_members bm ON bm.business_id = e.business_id
      WHERE bm.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS p_event_batches_public_read ON public.event_batches;
CREATE POLICY p_event_batches_public_read ON public.event_batches
  FOR SELECT TO anon
  USING (status IN ('active', 'sold_out'));

DROP POLICY IF EXISTS p_event_registrations_isolation ON public.event_registrations;
CREATE POLICY p_event_registrations_isolation ON public.event_registrations
  FOR ALL TO authenticated
  USING (
    business_id IN (
      SELECT bm.business_id FROM public.business_members bm WHERE bm.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS p_event_tickets_isolation ON public.event_tickets;
CREATE POLICY p_event_tickets_isolation ON public.event_tickets
  FOR ALL TO authenticated
  USING (
    event_id IN (
      SELECT e.id FROM public.events e
      JOIN public.business_members bm ON bm.business_id = e.business_id
      WHERE bm.user_id = auth.uid()
    )
  );

-- 6. RPC: CRIAR EVENTO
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

  INSERT INTO public.domain_events (business_id, event_type, payload)
  VALUES (
    p_business_id,
    'event.created',
    jsonb_build_object('event_id', v_event_id, 'title', p_title, 'slug', v_final_slug)
  );

  RETURN v_event_id;
END;
$$;

-- 7. RPC: CRIAR LOTE DE INGRESSOS
CREATE OR REPLACE FUNCTION public.fn_create_event_batch(
  p_event_id UUID,
  p_name TEXT,
  p_total_quantity INTEGER,
  p_price_cents INTEGER DEFAULT 0,
  p_ticket_type TEXT DEFAULT 'standard',
  p_sales_start_at TIMESTAMPTZ DEFAULT NULL,
  p_sales_end_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_batch_id UUID;
  v_event RECORD;
  v_current_allocated INTEGER;
BEGIN
  SELECT * INTO v_event FROM public.events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'EVENT_NOT_FOUND';
  END IF;

  IF p_total_quantity <= 0 THEN
    RAISE EXCEPTION 'INVALID_BATCH_QUANTITY: must be > 0';
  END IF;

  IF v_event.max_capacity IS NOT NULL THEN
    SELECT COALESCE(SUM(total_quantity), 0) INTO v_current_allocated
    FROM public.event_batches WHERE event_id = p_event_id;

    IF (v_current_allocated + p_total_quantity) > v_event.max_capacity THEN
      RAISE EXCEPTION 'CAPACITY_EXCEEDED: Batch exceeds event max_capacity of %', v_event.max_capacity;
    END IF;
  END IF;

  INSERT INTO public.event_batches (
    event_id, name, ticket_type, price_cents, total_quantity,
    sales_start_at, sales_end_at, status
  ) VALUES (
    p_event_id, p_name, p_ticket_type, p_price_cents, p_total_quantity,
    p_sales_start_at, p_sales_end_at, 'active'
  )
  RETURNING id INTO v_batch_id;

  RETURN v_batch_id;
END;
$$;

-- 8. RPC: INSCRIÇÃO / COMPRA DE INGRESSO (GRATUITO OU PAGO)
CREATE OR REPLACE FUNCTION public.fn_register_for_event(
  p_business_id UUID,
  p_event_id UUID,
  p_batch_id UUID,
  p_buyer_name TEXT,
  p_buyer_email TEXT,
  p_buyer_phone TEXT DEFAULT NULL,
  p_customer_id UUID DEFAULT NULL,
  p_participants JSONB DEFAULT '[]'::jsonb -- Array de {name, email, document}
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
  v_ticket_ids UUID[] := ARRAY[]::UUID[];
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

    INSERT INTO public.domain_events (business_id, event_type, payload)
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
    business_id, origin, status, amount, currency, title,
    customer_name, customer_email, customer_phone,
    metadata
  ) VALUES (
    p_business_id, 'event', 'pending', (v_total_amount::numeric / 100.0), 'BRL',
    'Ingresso: ' || v_event.title || ' (' || v_batch.name || ')',
    p_buyer_name, p_buyer_email, p_buyer_phone,
    jsonb_build_object('registration_id', v_reg_id, 'event_id', p_event_id, 'batch_id', p_batch_id, 'participants', p_participants)
  )
  RETURNING id INTO v_checkout_id;

  UPDATE public.event_registrations
  SET checkout_session_id = v_checkout_id
  WHERE id = v_reg_id;

  INSERT INTO public.domain_events (business_id, event_type, payload)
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

-- 9. RPC: CONFIRMAR PAGAMENTO E EMITIR INGRESSOS (QUANDO PAGO)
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
    SET status = 'completed', updated_at = now()
    WHERE id = v_reg.checkout_session_id;
  END IF;

  INSERT INTO public.domain_events (business_id, event_type, payload)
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

-- 10. RPC: CHECK-IN DE TICKET IDEMPOTENTE E SEGURO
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
  -- Lock exclusivo no ticket para evitar concorrência no portão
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

  -- IDEMPOTÊNCIA: Se já foi usado, não duplica check-in nem permite nova entrada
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

  -- Realizar check-in com sucesso
  UPDATE public.event_tickets
  SET status = 'used',
      checked_in_at = now(),
      checked_in_by = p_checked_by,
      check_in_count = check_in_count + 1,
      updated_at = now()
  WHERE id = v_ticket.id;

  INSERT INTO public.domain_events (business_id, event_type, payload)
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

COMMIT;
