-- =============================================================================
-- MIGRATION 036 — ONDA 3: RESERVAS
-- =============================================================================
-- DOMÍNIO: reservar recurso/espaço por período (quadra, sala, equipamento)
-- DISTINÇÃO: Agenda = serviço/profissional/horário. Reservas = recurso/espaço/período
-- ANTI-DOUBLE-BOOKING: EXCLUDE com tstzrange (idêntico ao mecanismo da Agenda)
-- REUTILIZA: businesses, business_locations, customers, checkout_sessions, domain_events
-- =============================================================================

BEGIN;

-- Extensão btree_gist necessária para EXCLUDE em ranges (mesma que Agenda usa)
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ---------------------------------------------------------------------------
-- PART 1 — RECURSOS RESERVÁVEIS
-- Entidade física ou virtual que pode ser reservada
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.reservable_resources (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id     uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  location_id     uuid REFERENCES public.business_locations(id) ON DELETE SET NULL,
  name            text NOT NULL,               -- "Quadra A", "Salão Principal", "Sala 3"
  resource_type   text NOT NULL DEFAULT 'space'
                  CHECK (resource_type IN ('space','equipment','vehicle','other')),
  description     text,
  capacity        integer,                     -- capacidade máxima (pessoas/unidades)
  rules           text,                        -- regras de uso
  images          jsonb DEFAULT '[]'::jsonb,
  price_per_hour  numeric(12,2),               -- preço padrão (pode ser sobrescrito na reserva)
  price_per_day   numeric(12,2),
  min_duration_minutes integer DEFAULT 60,
  max_duration_minutes integer,
  buffer_minutes  integer NOT NULL DEFAULT 0,  -- intervalo entre reservas
  advance_booking_hours integer DEFAULT 1,     -- mínimo de antecedência para reservar
  max_advance_days integer DEFAULT 90,         -- máximo de antecedência
  active          boolean NOT NULL DEFAULT true,
  metadata        jsonb DEFAULT '{}'::jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

-- Disponibilidade recorrente do recurso (horários de funcionamento por dia da semana)
CREATE TABLE IF NOT EXISTS public.reservable_schedules (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id     uuid NOT NULL REFERENCES public.reservable_resources(id) ON DELETE CASCADE,
  day_of_week     integer NOT NULL CHECK (day_of_week BETWEEN 0 AND 6), -- 0=dom, 6=sab
  opens_at        time NOT NULL,
  closes_at       time NOT NULL,
  CHECK (closes_at > opens_at)
);

-- Exceções de disponibilidade (bloqueios, feriados, manutenção)
CREATE TABLE IF NOT EXISTS public.reservable_blocks (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id     uuid NOT NULL REFERENCES public.reservable_resources(id) ON DELETE CASCADE,
  reason          text NOT NULL DEFAULT 'blocked',
  period          tstzrange NOT NULL,
  notes           text,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reservable_blocks_resource ON public.reservable_blocks USING GIST (resource_id, period);

-- ---------------------------------------------------------------------------
-- PART 2 — HOLDS TEMPORÁRIOS (mesma lógica da Agenda)
-- Bloqueia o período enquanto o usuário está preenchendo dados/pagando
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.reservation_holds (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id     uuid NOT NULL REFERENCES public.reservable_resources(id) ON DELETE CASCADE,
  business_id     uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  session_token   text NOT NULL,
  period          tstzrange NOT NULL,
  expires_at      timestamptz NOT NULL DEFAULT (now() + interval '15 minutes'),
  created_at      timestamptz NOT NULL DEFAULT now(),

  -- ANTI-DOUBLE-BOOKING: exclui sobreposição de períodos para o mesmo recurso
  EXCLUDE USING GIST (resource_id WITH =, period WITH &&)
    DEFERRABLE INITIALLY DEFERRED
);

CREATE INDEX IF NOT EXISTS idx_reservation_holds_resource ON public.reservation_holds USING GIST (resource_id, period);
CREATE INDEX IF NOT EXISTS idx_reservation_holds_expires  ON public.reservation_holds(expires_at);

-- ---------------------------------------------------------------------------
-- PART 3 — RESERVAS CONFIRMADAS
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.reservations (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id     uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  resource_id     uuid NOT NULL REFERENCES public.reservable_resources(id) ON DELETE RESTRICT,
  location_id     uuid REFERENCES public.business_locations(id) ON DELETE SET NULL,
  customer_id     uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,

  reservation_code text NOT NULL,              -- RES-YYYYMMDD-XXXXX
  period          tstzrange NOT NULL,          -- período reservado (inclui buffer)
  effective_period tstzrange NOT NULL,         -- período efetivo (sem buffer)

  -- Valores
  duration_minutes integer NOT NULL,
  price_charged   numeric(12,2) NOT NULL DEFAULT 0,
  checkout_session_id uuid REFERENCES public.checkout_sessions(id) ON DELETE SET NULL,

  -- Status
  status          text NOT NULL DEFAULT 'pending'
                  CHECK (status IN (
                    'pending',    -- aguardando pagamento
                    'confirmed',  -- pago/confirmado
                    'cancelled',  -- cancelado
                    'completed',  -- finalizado (período passou)
                    'no_show'     -- cliente não compareceu
                  )),

  payment_status  text NOT NULL DEFAULT 'pending'
                  CHECK (payment_status IN ('pending','paid','refunded','waived')),

  -- Cancelamento
  cancelled_at    timestamptz,
  cancel_reason   text,
  cancelled_by    text CHECK (cancelled_by IN ('customer','business','system')),
  refund_amount   numeric(12,2),

  notes           text,
  metadata        jsonb DEFAULT '{}'::jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),

  UNIQUE (business_id, reservation_code),

  -- ANTI-DOUBLE-BOOKING: apenas reservas ativas não podem sobrepor o mesmo recurso
  EXCLUDE USING GIST (resource_id WITH =, period WITH &&)
    WHERE (status NOT IN ('cancelled'))
    DEFERRABLE INITIALLY DEFERRED
);

CREATE INDEX IF NOT EXISTS idx_reservations_resource  ON public.reservations USING GIST (resource_id, period);
CREATE INDEX IF NOT EXISTS idx_reservations_business  ON public.reservations(business_id);
CREATE INDEX IF NOT EXISTS idx_reservations_customer  ON public.reservations(customer_id);
CREATE INDEX IF NOT EXISTS idx_reservations_status    ON public.reservations(business_id, status);
CREATE INDEX IF NOT EXISTS idx_reservations_period    ON public.reservations(business_id, period);

-- ---------------------------------------------------------------------------
-- PART 4 — TRIGGERS (updated_at + reservation_code)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_reservation_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_reservable_resources_updated_at') THEN
    CREATE TRIGGER trg_reservable_resources_updated_at
      BEFORE UPDATE ON public.reservable_resources
      FOR EACH ROW EXECUTE FUNCTION public.fn_reservation_set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_reservations_updated_at') THEN
    CREATE TRIGGER trg_reservations_updated_at
      BEFORE UPDATE ON public.reservations
      FOR EACH ROW EXECUTE FUNCTION public.fn_reservation_set_updated_at();
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.fn_generate_reservation_code()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_date text := to_char(now(), 'YYYYMMDD');
  v_count integer;
BEGIN
  SELECT COUNT(*) + 1 INTO v_count
  FROM public.reservations
  WHERE business_id = NEW.business_id
    AND created_at >= date_trunc('day', now());
  NEW.reservation_code := 'RES-' || v_date || '-' || lpad(v_count::text, 5, '0');
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_reservation_code ON public.reservations;
CREATE TRIGGER trg_reservation_code
  BEFORE INSERT ON public.reservations
  FOR EACH ROW WHEN (NEW.reservation_code IS NULL OR NEW.reservation_code = '')
  EXECUTE FUNCTION public.fn_generate_reservation_code();

-- ---------------------------------------------------------------------------
-- PART 5 — fn_create_reservation_hold
-- Cria hold atômico — bloqueia o período. EXCLUDE garante anti-double-booking.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_create_reservation_hold(
  p_business_id   uuid,
  p_resource_id   uuid,
  p_period_start  timestamptz,
  p_period_end    timestamptz,
  p_session_token text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_resource public.reservable_resources%ROWTYPE;
  v_hold_id  uuid;
  v_period   tstzrange;
BEGIN
  SELECT * INTO v_resource FROM public.reservable_resources
  WHERE id = p_resource_id AND business_id = p_business_id AND active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Recurso % não encontrado ou inativo.', p_resource_id;
  END IF;

  IF p_period_end <= p_period_start THEN
    RAISE EXCEPTION 'O período de término deve ser posterior ao início.';
  END IF;

  v_period := tstzrange(p_period_start, p_period_end, '[)');

  -- Limpar holds expirados do mesmo recurso antes de criar novo
  DELETE FROM public.reservation_holds
  WHERE resource_id = p_resource_id AND expires_at < now();

  -- Verificar bloqueio manual
  IF EXISTS (
    SELECT 1 FROM public.reservable_blocks
    WHERE resource_id = p_resource_id AND period && v_period
  ) THEN
    RAISE EXCEPTION 'Período bloqueado por manutenção/indisponibilidade.';
  END IF;

  -- INSERT com EXCLUDE — falha se já houver hold ativo no mesmo período
  BEGIN
    INSERT INTO public.reservation_holds
      (resource_id, business_id, session_token, period)
    VALUES
      (p_resource_id, p_business_id, p_session_token, v_period)
    RETURNING id INTO v_hold_id;
  EXCEPTION WHEN exclusion_violation THEN
    RAISE EXCEPTION 'Período % já está reservado ou em hold para este recurso.', v_period;
  END;

  RETURN v_hold_id;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_create_reservation_hold(uuid,uuid,timestamptz,timestamptz,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_create_reservation_hold(uuid,uuid,timestamptz,timestamptz,text) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- PART 6 — fn_confirm_reservation
-- Converte hold em reserva confirmada (atômica). Cria checkout_session.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_confirm_reservation(
  p_hold_id       uuid,
  p_session_token text,
  p_customer_id   uuid,
  p_price         numeric DEFAULT 0,
  p_notes         text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_hold        public.reservation_holds%ROWTYPE;
  v_resource    public.reservable_resources%ROWTYPE;
  v_customer    public.customers%ROWTYPE;
  v_res_id      uuid;
  v_session_id  uuid;
  v_duration    integer;
  v_eff_period  tstzrange;
  v_price       numeric(12,2);
BEGIN
  SELECT * INTO v_hold FROM public.reservation_holds
  WHERE id = p_hold_id AND session_token = p_session_token AND expires_at > now();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Hold % inválido ou expirado.', p_hold_id;
  END IF;

  SELECT * INTO v_resource FROM public.reservable_resources WHERE id = v_hold.resource_id;
  SELECT * INTO v_customer FROM public.customers WHERE id = p_customer_id;

  v_duration := EXTRACT(EPOCH FROM (upper(v_hold.period) - lower(v_hold.period))) / 60;

  -- Período efetivo sem buffer
  v_eff_period := tstzrange(
    lower(v_hold.period),
    upper(v_hold.period) - (v_resource.buffer_minutes || ' minutes')::interval,
    '[)'
  );

  -- Calcular preço se não fornecido
  v_price := CASE
    WHEN p_price > 0 THEN p_price
    WHEN v_resource.price_per_hour IS NOT NULL THEN
      ROUND(v_resource.price_per_hour * v_duration / 60, 2)
    ELSE 0
  END;

  -- Criar reserva (EXCLUDE garante anti-double-booking)
  BEGIN
    INSERT INTO public.reservations (
      business_id, resource_id, location_id, customer_id, customer_snapshot,
      reservation_code, period, effective_period, duration_minutes,
      price_charged, status, payment_status, notes
    ) VALUES (
      v_hold.business_id, v_hold.resource_id, v_resource.location_id,
      p_customer_id,
      CASE WHEN v_customer.id IS NOT NULL THEN
        jsonb_build_object('name', v_customer.name, 'email', v_customer.email, 'phone', v_customer.phone)
      ELSE '{}'::jsonb END,
      '', v_hold.period, v_eff_period, v_duration,
      v_price,
      CASE WHEN v_price > 0 THEN 'pending' ELSE 'confirmed' END,
      CASE WHEN v_price > 0 THEN 'pending' ELSE 'waived' END,
      p_notes
    ) RETURNING id INTO v_res_id;
  EXCEPTION WHEN exclusion_violation THEN
    RAISE EXCEPTION 'Conflito: período % já reservado para este recurso.', v_hold.period;
  END;

  -- Checkout_session se há cobrança
  IF v_price > 0 THEN
    INSERT INTO public.checkout_sessions (
      business_id, origin, reference_id,
      customer_id, customer_snapshot,
      items, subtotal, total_amount, currency, metadata
    ) VALUES (
      v_hold.business_id, 'reservation', v_res_id::text,
      p_customer_id,
      CASE WHEN v_customer.id IS NOT NULL THEN
        jsonb_build_object('name', v_customer.name, 'email', v_customer.email, 'phone', v_customer.phone)
      ELSE '{}'::jsonb END,
      jsonb_build_array(jsonb_build_object(
        'title', v_resource.name || ' — ' || v_duration || ' min',
        'unit_price', v_price, 'quantity', 1, 'total', v_price
      )),
      v_price, v_price, 'BRL',
      jsonb_build_object('resource_id', v_hold.resource_id, 'duration_minutes', v_duration)
    ) RETURNING id INTO v_session_id;

    UPDATE public.reservations SET checkout_session_id = v_session_id WHERE id = v_res_id;
  END IF;

  -- Remover hold (já convertido)
  DELETE FROM public.reservation_holds WHERE id = p_hold_id;

  INSERT INTO public.domain_events (business_id, event_name, payload)
  VALUES (v_hold.business_id, 'reservation.confirmed',
    jsonb_build_object('reservation_id', v_res_id, 'resource_id', v_hold.resource_id,
                       'period', v_hold.period::text, 'price', v_price));

  RETURN jsonb_build_object(
    'reservation_id', v_res_id,
    'reservation_code', (SELECT reservation_code FROM public.reservations WHERE id = v_res_id),
    'checkout_session_id', v_session_id,
    'duration_minutes', v_duration,
    'price_charged', v_price
  );
END;
$$;

REVOKE ALL ON FUNCTION public.fn_confirm_reservation(uuid,text,uuid,numeric,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_confirm_reservation(uuid,text,uuid,numeric,text) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- PART 7 — RLS
-- ---------------------------------------------------------------------------

ALTER TABLE public.reservable_resources   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservable_schedules   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservable_blocks      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservation_holds      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations           ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hub_admin_reservable_resources" ON public.reservable_resources;
CREATE POLICY "hub_admin_reservable_resources"
  ON public.reservable_resources FOR ALL USING (public.fn_is_hub_admin());

DROP POLICY IF EXISTS "public_read_active_resources" ON public.reservable_resources;
CREATE POLICY "public_read_active_resources"
  ON public.reservable_resources FOR SELECT TO anon, authenticated USING (active = true);

DROP POLICY IF EXISTS "hub_admin_schedules" ON public.reservable_schedules;
CREATE POLICY "hub_admin_schedules"
  ON public.reservable_schedules FOR ALL USING (public.fn_is_hub_admin());

DROP POLICY IF EXISTS "hub_admin_blocks" ON public.reservable_blocks;
CREATE POLICY "hub_admin_blocks"
  ON public.reservable_blocks FOR ALL USING (public.fn_is_hub_admin());

DROP POLICY IF EXISTS "hub_admin_res_holds" ON public.reservation_holds;
CREATE POLICY "hub_admin_res_holds"
  ON public.reservation_holds FOR ALL USING (public.fn_is_hub_admin());

DROP POLICY IF EXISTS "public_manage_holds" ON public.reservation_holds;
CREATE POLICY "public_manage_holds"
  ON public.reservation_holds FOR ALL TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "hub_admin_reservations" ON public.reservations;
CREATE POLICY "hub_admin_reservations"
  ON public.reservations FOR ALL USING (public.fn_is_hub_admin());

DROP POLICY IF EXISTS "customer_own_reservations" ON public.reservations;
CREATE POLICY "customer_own_reservations"
  ON public.reservations FOR SELECT TO authenticated
  USING (customer_id = auth.uid());

-- Atualizar constraint de checkout_session origin para incluir 'reservation'
-- (já estava no 031 original: 'reservation' ✓ — sem necessidade de nova migration)

COMMENT ON TABLE public.reservations IS
  'Reservas de espaço/recurso por período. EXCLUDE GIST impede double-booking. Domínio separado de Agenda (que trata serviço/profissional).';

COMMIT;
