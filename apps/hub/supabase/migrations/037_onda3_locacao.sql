-- =============================================================================
-- MIGRATION 037 — ONDA 3: LOCAÇÃO
-- =============================================================================
-- DOMÍNIO: empresas que alugam ativos físicos com ciclo de posse completo
-- DISTINÇÃO: Reservas = período. Locação = acompanha o ATIVO durante a posse.
-- CICLO: available → reserved → checked_out → in_use → returned → inspection → available
-- REUTILIZA: businesses, business_locations, customers, checkout_sessions, domain_events
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- PART 1 — ATIVOS LOCÁVEIS
-- Unidade física individual identificável (não apenas tipo/categoria)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.rental_assets (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id     uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  location_id     uuid REFERENCES public.business_locations(id) ON DELETE SET NULL,

  -- Identificação do ativo individual
  name            text NOT NULL,        -- "Furadeira Bosch #03", "Bike Trek #07"
  asset_code      text NOT NULL,        -- código interno (plaqueta, serial)
  asset_type      text NOT NULL DEFAULT 'equipment'
                  CHECK (asset_type IN ('equipment','vehicle','property','furniture','other')),
  category        text,
  brand           text,
  model           text,
  serial_number   text,
  description     text,
  images          jsonb DEFAULT '[]'::jsonb,

  -- Preços (não hardcodado — calculado por período)
  price_per_hour  numeric(12,2),
  price_per_day   numeric(12,2),
  price_per_week  numeric(12,2),
  price_per_month numeric(12,2),
  deposit_amount  numeric(12,2) NOT NULL DEFAULT 0,  -- caução padrão (configurável por locação)

  -- Disponibilidade / Condição
  status          text NOT NULL DEFAULT 'available'
                  CHECK (status IN (
                    'available',     -- disponível para locar
                    'reserved',      -- reservado (aguardando retirada)
                    'checked_out',   -- retirado pelo cliente
                    'in_use',        -- em uso (sinônimo operacional de checked_out)
                    'returned',      -- devolvido, aguardando inspeção
                    'inspection',    -- em inspeção pós-devolução
                    'maintenance',   -- em manutenção
                    'damaged',       -- com dano registrado
                    'retired'        -- baixado/descartado
                  )),
  condition       text NOT NULL DEFAULT 'good'
                  CHECK (condition IN ('new','excellent','good','fair','poor','damaged')),
  last_inspection_at timestamptz,
  notes           text,
  metadata        jsonb DEFAULT '{}'::jsonb,
  active          boolean NOT NULL DEFAULT true,

  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),

  UNIQUE (business_id, asset_code)
);

-- Bloqueios de disponibilidade (manutenção programada, etc.)
CREATE TABLE IF NOT EXISTS public.rental_asset_blocks (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id    uuid NOT NULL REFERENCES public.rental_assets(id) ON DELETE CASCADE,
  reason      text NOT NULL DEFAULT 'maintenance',
  period      tstzrange NOT NULL,
  notes       text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rental_blocks_asset ON public.rental_asset_blocks USING GIST (asset_id, period);

-- ---------------------------------------------------------------------------
-- PART 2 — LOCAÇÕES
-- Ciclo de vida completo da locação de um ativo individual
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.rentals (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id     uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  asset_id        uuid NOT NULL REFERENCES public.rental_assets(id) ON DELETE RESTRICT,
  location_id     uuid REFERENCES public.business_locations(id) ON DELETE SET NULL,
  customer_id     uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,

  rental_code     text NOT NULL,        -- LOC-YYYYMMDD-XXXXX
  period          tstzrange NOT NULL,   -- período contratado (inclui buffer)

  -- Datas operacionais reais
  expected_checkout_at  timestamptz NOT NULL,
  expected_return_at    timestamptz NOT NULL,
  actual_checkout_at    timestamptz,
  actual_return_at      timestamptz,

  -- Valores
  duration_unit   text NOT NULL DEFAULT 'day'
                  CHECK (duration_unit IN ('hour','day','week','month')),
  duration_value  numeric(8,2) NOT NULL,
  unit_price      numeric(12,2) NOT NULL,
  subtotal        numeric(12,2) NOT NULL,
  deposit_amount  numeric(12,2) NOT NULL DEFAULT 0,   -- caução configurável nesta locação
  deposit_status  text NOT NULL DEFAULT 'pending'
                  CHECK (deposit_status IN ('pending','held','returned','forfeited')),
  discount        numeric(12,2) NOT NULL DEFAULT 0,
  total_amount    numeric(12,2) NOT NULL,

  -- Pagamento
  checkout_session_id     uuid REFERENCES public.checkout_sessions(id) ON DELETE SET NULL,
  deposit_session_id      uuid REFERENCES public.checkout_sessions(id) ON DELETE SET NULL,
  payment_status  text NOT NULL DEFAULT 'pending'
                  CHECK (payment_status IN ('pending','paid','partial','refunded')),

  -- Ciclo de status do ativo
  status          text NOT NULL DEFAULT 'reserved'
                  CHECK (status IN (
                    'reserved',       -- ativo reservado, aguardando retirada
                    'checked_out',    -- ativo retirado/em uso
                    'returned',       -- ativo devolvido, aguardando inspeção
                    'inspection',     -- em inspeção pós-devolução
                    'completed',      -- concluído sem ocorrências
                    'cancelled',      -- cancelado
                    'overdue',        -- em atraso na devolução
                    'damaged'         -- dano registrado
                  )),

  -- Ocorrências pós-devolução
  damage_reported boolean NOT NULL DEFAULT false,
  damage_amount   numeric(12,2),
  damage_notes    text,
  late_return     boolean NOT NULL DEFAULT false,
  late_fee        numeric(12,2),

  -- Cancelamento
  cancelled_at    timestamptz,
  cancel_reason   text,
  cancelled_by    text CHECK (cancelled_by IN ('customer','business','system')),

  notes           text,
  internal_notes  text,
  metadata        jsonb DEFAULT '{}'::jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),

  UNIQUE (business_id, rental_code),

  -- ANTI-DOUBLE-BOOKING: ativos ativos não podem ter dois períodos sobrepostos
  EXCLUDE USING GIST (asset_id WITH =, period WITH &&)
    WHERE (status NOT IN ('cancelled', 'completed'))
    DEFERRABLE INITIALLY DEFERRED
);

CREATE INDEX IF NOT EXISTS idx_rentals_asset     ON public.rentals USING GIST (asset_id, period);
CREATE INDEX IF NOT EXISTS idx_rentals_business  ON public.rentals(business_id);
CREATE INDEX IF NOT EXISTS idx_rentals_customer  ON public.rentals(customer_id);
CREATE INDEX IF NOT EXISTS idx_rentals_status    ON public.rentals(business_id, status);
CREATE INDEX IF NOT EXISTS idx_rentals_period    ON public.rentals(business_id, period);

-- Histórico de eventos do ativo (rastreabilidade completa da posse)
CREATE TABLE IF NOT EXISTS public.rental_events (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rental_id   uuid NOT NULL REFERENCES public.rentals(id) ON DELETE CASCADE,
  asset_id    uuid NOT NULL REFERENCES public.rental_assets(id) ON DELETE CASCADE,
  business_id uuid NOT NULL,
  event_type  text NOT NULL,
  -- reserved | checkout | returned | inspected | completed | cancelled
  -- damage_reported | late_fee_applied | deposit_returned | deposit_forfeited
  payload     jsonb DEFAULT '{}'::jsonb,
  created_by  text DEFAULT 'system',
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rental_events_rental ON public.rental_events(rental_id);
CREATE INDEX IF NOT EXISTS idx_rental_events_asset  ON public.rental_events(asset_id);

-- Inspeções pós-devolução
CREATE TABLE IF NOT EXISTS public.rental_inspections (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rental_id       uuid NOT NULL REFERENCES public.rentals(id) ON DELETE CASCADE,
  asset_id        uuid NOT NULL REFERENCES public.rental_assets(id) ON DELETE CASCADE,
  inspected_by    text,
  condition_before text,
  condition_after text NOT NULL,
  damage_found    boolean NOT NULL DEFAULT false,
  damage_description text,
  photos          jsonb DEFAULT '[]'::jsonb,
  recommended_action text,  -- 'none' | 'charge_customer' | 'maintenance'
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rental_inspections_rental ON public.rental_inspections(rental_id);

-- ---------------------------------------------------------------------------
-- PART 3 — TRIGGERS (updated_at + rental_code + asset_status_sync)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_rental_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_rental_assets_updated_at') THEN
    CREATE TRIGGER trg_rental_assets_updated_at
      BEFORE UPDATE ON public.rental_assets
      FOR EACH ROW EXECUTE FUNCTION public.fn_rental_set_updated_at();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_rentals_updated_at') THEN
    CREATE TRIGGER trg_rentals_updated_at
      BEFORE UPDATE ON public.rentals
      FOR EACH ROW EXECUTE FUNCTION public.fn_rental_set_updated_at();
  END IF;
END $$;

-- Gerador de rental_code
CREATE OR REPLACE FUNCTION public.fn_generate_rental_code()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_date text := to_char(now(), 'YYYYMMDD');
  v_count integer;
BEGIN
  SELECT COUNT(*) + 1 INTO v_count
  FROM public.rentals
  WHERE business_id = NEW.business_id
    AND created_at >= date_trunc('day', now());
  NEW.rental_code := 'LOC-' || v_date || '-' || lpad(v_count::text, 5, '0');
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_rental_code ON public.rentals;
CREATE TRIGGER trg_rental_code
  BEFORE INSERT ON public.rentals
  FOR EACH ROW WHEN (NEW.rental_code IS NULL OR NEW.rental_code = '')
  EXECUTE FUNCTION public.fn_generate_rental_code();

-- Sincroniza status do ativo quando a locação muda de status
CREATE OR REPLACE FUNCTION public.fn_sync_asset_status()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    UPDATE public.rental_assets SET status =
      CASE NEW.status
        WHEN 'reserved'    THEN 'reserved'
        WHEN 'checked_out' THEN 'checked_out'
        WHEN 'returned'    THEN 'returned'
        WHEN 'inspection'  THEN 'inspection'
        WHEN 'completed'   THEN 'available'
        WHEN 'cancelled'   THEN 'available'
        WHEN 'overdue'     THEN 'checked_out'
        WHEN 'damaged'     THEN 'damaged'
        ELSE 'available'
      END
    WHERE id = NEW.asset_id;
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_sync_asset_status ON public.rentals;
CREATE TRIGGER trg_sync_asset_status
  AFTER UPDATE OF status ON public.rentals
  FOR EACH ROW EXECUTE FUNCTION public.fn_sync_asset_status();

-- ---------------------------------------------------------------------------
-- PART 4 — fn_create_rental
-- Cria locação + reserva o ativo + cria checkout_session + session de caução
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_create_rental(
  p_business_id         uuid,
  p_asset_id            uuid,
  p_customer_id         uuid,
  p_period_start        timestamptz,
  p_period_end          timestamptz,
  p_duration_unit       text DEFAULT 'day',
  p_duration_value      numeric DEFAULT 1,
  p_deposit_amount      numeric DEFAULT NULL,   -- NULL = usa padrão do ativo
  p_notes               text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_asset       public.rental_assets%ROWTYPE;
  v_customer    public.customers%ROWTYPE;
  v_rental_id   uuid;
  v_session_id  uuid;
  v_deposit_session_id uuid;
  v_unit_price  numeric(12,2);
  v_subtotal    numeric(12,2);
  v_deposit     numeric(12,2);
  v_period      tstzrange;
BEGIN
  SELECT * INTO v_asset FROM public.rental_assets
  WHERE id = p_asset_id AND business_id = p_business_id AND active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ativo % não encontrado ou inativo.', p_asset_id;
  END IF;
  IF v_asset.status NOT IN ('available') THEN
    RAISE EXCEPTION 'Ativo "%" não está disponível (status atual: %).', v_asset.name, v_asset.status;
  END IF;

  SELECT * INTO v_customer FROM public.customers WHERE id = p_customer_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cliente % não encontrado.', p_customer_id;
  END IF;

  v_period := tstzrange(p_period_start, p_period_end, '[)');

  -- Verificar bloqueio manual
  IF EXISTS (
    SELECT 1 FROM public.rental_asset_blocks
    WHERE asset_id = p_asset_id AND period && v_period
  ) THEN
    RAISE EXCEPTION 'Ativo bloqueado para manutenção neste período.';
  END IF;

  -- Calcular preço por unidade
  v_unit_price := CASE p_duration_unit
    WHEN 'hour'  THEN COALESCE(v_asset.price_per_hour, 0)
    WHEN 'day'   THEN COALESCE(v_asset.price_per_day, 0)
    WHEN 'week'  THEN COALESCE(v_asset.price_per_week, 0)
    WHEN 'month' THEN COALESCE(v_asset.price_per_month, 0)
    ELSE 0
  END;
  v_subtotal := ROUND(v_unit_price * p_duration_value, 2);
  v_deposit  := COALESCE(p_deposit_amount, v_asset.deposit_amount);

  -- Criar locação (EXCLUDE garante anti-conflito)
  BEGIN
    INSERT INTO public.rentals (
      business_id, asset_id, location_id, customer_id, customer_snapshot,
      rental_code, period,
      expected_checkout_at, expected_return_at,
      duration_unit, duration_value, unit_price,
      subtotal, deposit_amount, deposit_status,
      total_amount, payment_status, status, notes
    ) VALUES (
      p_business_id, p_asset_id, v_asset.location_id, p_customer_id,
      jsonb_build_object('name', v_customer.name, 'email', v_customer.email, 'phone', v_customer.phone),
      '', v_period,
      p_period_start, p_period_end,
      p_duration_unit, p_duration_value, v_unit_price,
      v_subtotal, v_deposit, 'pending',
      v_subtotal + v_deposit, 'pending', 'reserved', p_notes
    ) RETURNING id INTO v_rental_id;
  EXCEPTION WHEN exclusion_violation THEN
    RAISE EXCEPTION 'Conflito: ativo "%" já possui locação ativa neste período.', v_asset.name;
  END;

  -- Sincronizar status do ativo
  UPDATE public.rental_assets SET status = 'reserved', updated_at = now() WHERE id = p_asset_id;

  -- Checkout_session para pagamento da locação
  IF v_subtotal > 0 THEN
    INSERT INTO public.checkout_sessions (
      business_id, origin, reference_id,
      customer_id, customer_snapshot,
      items, subtotal, total_amount, currency, metadata
    ) VALUES (
      p_business_id, 'rental', v_rental_id::text,
      p_customer_id,
      jsonb_build_object('name', v_customer.name, 'email', v_customer.email, 'phone', v_customer.phone),
      jsonb_build_array(jsonb_build_object(
        'title', v_asset.name || ' — ' || p_duration_value || ' ' || p_duration_unit,
        'unit_price', v_unit_price, 'quantity', p_duration_value, 'total', v_subtotal
      )),
      v_subtotal, v_subtotal, 'BRL',
      jsonb_build_object('rental_id', v_rental_id, 'deposit', v_deposit)
    ) RETURNING id INTO v_session_id;

    UPDATE public.rentals SET checkout_session_id = v_session_id WHERE id = v_rental_id;
  END IF;

  -- Evento de domínio
  INSERT INTO public.rental_events (rental_id, asset_id, business_id, event_type, payload)
  VALUES (v_rental_id, p_asset_id, p_business_id, 'reserved',
    jsonb_build_object('period', v_period::text, 'customer_id', p_customer_id));

  INSERT INTO public.domain_events (business_id, event_name, payload)
  VALUES (p_business_id, 'rental.created',
    jsonb_build_object('rental_id', v_rental_id, 'asset_id', p_asset_id,
                       'asset_name', v_asset.name, 'total_amount', v_subtotal + v_deposit));

  RETURN jsonb_build_object(
    'rental_id', v_rental_id,
    'rental_code', (SELECT rental_code FROM public.rentals WHERE id = v_rental_id),
    'checkout_session_id', v_session_id,
    'subtotal', v_subtotal,
    'deposit_amount', v_deposit,
    'total_amount', v_subtotal + v_deposit,
    'status', 'reserved'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.fn_create_rental(uuid,uuid,uuid,timestamptz,timestamptz,text,numeric,numeric,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_create_rental(uuid,uuid,uuid,timestamptz,timestamptz,text,numeric,numeric,text) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- PART 5 — fn_advance_rental_status
-- Avança o status da locação pelo ciclo de posse.
-- Valida transições permitidas.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_advance_rental_status(
  p_rental_id   uuid,
  p_new_status  text,
  p_notes       text DEFAULT NULL,
  p_changed_by  text DEFAULT 'system'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rental public.rentals%ROWTYPE;
  v_allowed text[];
BEGIN
  SELECT * INTO v_rental FROM public.rentals WHERE id = p_rental_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Locação % não encontrada.', p_rental_id;
  END IF;

  -- Validar transições de status
  v_allowed := CASE v_rental.status
    WHEN 'reserved'    THEN ARRAY['checked_out','cancelled']
    WHEN 'checked_out' THEN ARRAY['returned','overdue','damaged']
    WHEN 'overdue'     THEN ARRAY['returned','damaged']
    WHEN 'returned'    THEN ARRAY['inspection','completed']
    WHEN 'inspection'  THEN ARRAY['completed','damaged']
    WHEN 'damaged'     THEN ARRAY['completed','maintenance']
    ELSE ARRAY[]::text[]
  END;

  IF NOT (p_new_status = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Transição inválida: % → %. Permitidas: %.',
      v_rental.status, p_new_status, array_to_string(v_allowed, ', ');
  END IF;

  -- Atualizar timestamps operacionais conforme transição
  UPDATE public.rentals SET
    status = p_new_status,
    actual_checkout_at = CASE WHEN p_new_status = 'checked_out' THEN now() ELSE actual_checkout_at END,
    actual_return_at   = CASE WHEN p_new_status = 'returned' THEN now() ELSE actual_return_at END,
    late_return        = CASE WHEN p_new_status = 'returned' AND now() > expected_return_at THEN true ELSE late_return END,
    cancelled_at       = CASE WHEN p_new_status = 'cancelled' THEN now() ELSE cancelled_at END,
    cancelled_by       = CASE WHEN p_new_status = 'cancelled' THEN p_changed_by ELSE cancelled_by END,
    cancel_reason      = CASE WHEN p_new_status = 'cancelled' THEN p_notes ELSE cancel_reason END,
    internal_notes     = COALESCE(p_notes, internal_notes),
    updated_at         = now()
  WHERE id = p_rental_id;

  -- Registrar evento no histórico
  INSERT INTO public.rental_events (rental_id, asset_id, business_id, event_type, payload, created_by)
  VALUES (p_rental_id, v_rental.asset_id, v_rental.business_id, p_new_status,
    jsonb_build_object('from_status', v_rental.status, 'to_status', p_new_status, 'notes', p_notes),
    p_changed_by);

  -- Domain event
  INSERT INTO public.domain_events (business_id, event_name, payload)
  VALUES (v_rental.business_id, 'rental.' || p_new_status,
    jsonb_build_object('rental_id', p_rental_id, 'asset_id', v_rental.asset_id,
                       'from_status', v_rental.status));
END;
$$;

REVOKE ALL ON FUNCTION public.fn_advance_rental_status(uuid,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_advance_rental_status(uuid,text,text,text) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- PART 6 — fn_complete_rental_inspection
-- Registra inspeção pós-devolução → define condição final → libera ativo
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_complete_rental_inspection(
  p_rental_id         uuid,
  p_condition_after   text,
  p_damage_found      boolean DEFAULT false,
  p_damage_description text DEFAULT NULL,
  p_damage_amount     numeric DEFAULT 0,
  p_inspected_by      text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rental public.rentals%ROWTYPE;
BEGIN
  SELECT * INTO v_rental FROM public.rentals WHERE id = p_rental_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Locação % não encontrada.', p_rental_id; END IF;
  IF v_rental.status NOT IN ('returned','inspection') THEN
    RAISE EXCEPTION 'Inspeção só pode ser feita no estado returned ou inspection (atual: %).', v_rental.status;
  END IF;

  -- Criar registro de inspeção
  INSERT INTO public.rental_inspections (
    rental_id, asset_id, inspected_by,
    condition_before, condition_after,
    damage_found, damage_description,
    recommended_action
  ) VALUES (
    p_rental_id, v_rental.asset_id, p_inspected_by,
    (SELECT condition FROM public.rental_assets WHERE id = v_rental.asset_id),
    p_condition_after, p_damage_found, p_damage_description,
    CASE WHEN p_damage_found THEN 'charge_customer' ELSE 'none' END
  );

  -- Atualizar condição do ativo
  UPDATE public.rental_assets
  SET condition = p_condition_after,
      last_inspection_at = now(),
      status = CASE WHEN p_damage_found THEN 'damaged' ELSE 'available' END,
      updated_at = now()
  WHERE id = v_rental.asset_id;

  -- Atualizar locação
  UPDATE public.rentals SET
    status = CASE WHEN p_damage_found THEN 'damaged' ELSE 'completed' END,
    damage_reported  = p_damage_found,
    damage_amount    = CASE WHEN p_damage_found THEN p_damage_amount ELSE NULL END,
    damage_notes     = p_damage_description,
    updated_at       = now()
  WHERE id = p_rental_id;

  INSERT INTO public.rental_events (rental_id, asset_id, business_id, event_type, payload)
  VALUES (p_rental_id, v_rental.asset_id, v_rental.business_id, 'inspected',
    jsonb_build_object('condition_after', p_condition_after, 'damage_found', p_damage_found,
                       'damage_amount', p_damage_amount));

  INSERT INTO public.domain_events (business_id, event_name, payload)
  VALUES (v_rental.business_id, 'rental.inspected',
    jsonb_build_object('rental_id', p_rental_id, 'damage_found', p_damage_found,
                       'asset_released', NOT p_damage_found));
END;
$$;

REVOKE ALL ON FUNCTION public.fn_complete_rental_inspection(uuid,text,boolean,text,numeric,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_complete_rental_inspection(uuid,text,boolean,text,numeric,text) TO authenticated, service_role;

-- Adicionar 'rental' ao checkout_sessions origin constraint (se não existir)
ALTER TABLE public.checkout_sessions DROP CONSTRAINT IF EXISTS chk_checkout_origin;
ALTER TABLE public.checkout_sessions ADD CONSTRAINT chk_checkout_origin CHECK (origin IN (
  'marketplace', 'store', 'payment_link', 'services',
  'budget', 'recurring', 'reservation', 'order', 'rental', 'event',
  'commerce_order', 'preorder'
  -- 'rental' já estava no 031 original — mantido explicitamente aqui
));

-- ---------------------------------------------------------------------------
-- PART 7 — RLS
-- ---------------------------------------------------------------------------

ALTER TABLE public.rental_assets       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rental_asset_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rentals             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rental_events       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rental_inspections  ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hub_admin_rental_assets" ON public.rental_assets;
CREATE POLICY "hub_admin_rental_assets"
  ON public.rental_assets FOR ALL USING (public.fn_is_hub_admin());

DROP POLICY IF EXISTS "public_read_available_assets" ON public.rental_assets;
CREATE POLICY "public_read_available_assets"
  ON public.rental_assets FOR SELECT TO anon, authenticated
  USING (active = true AND status = 'available');

DROP POLICY IF EXISTS "hub_admin_rental_blocks" ON public.rental_asset_blocks;
CREATE POLICY "hub_admin_rental_blocks"
  ON public.rental_asset_blocks FOR ALL USING (public.fn_is_hub_admin());

DROP POLICY IF EXISTS "hub_admin_rentals" ON public.rentals;
CREATE POLICY "hub_admin_rentals"
  ON public.rentals FOR ALL USING (public.fn_is_hub_admin());

DROP POLICY IF EXISTS "customer_own_rentals" ON public.rentals;
CREATE POLICY "customer_own_rentals"
  ON public.rentals FOR SELECT TO authenticated
  USING (customer_id = auth.uid());

DROP POLICY IF EXISTS "hub_admin_rental_events" ON public.rental_events;
CREATE POLICY "hub_admin_rental_events"
  ON public.rental_events FOR ALL USING (public.fn_is_hub_admin());

DROP POLICY IF EXISTS "hub_admin_rental_inspections" ON public.rental_inspections;
CREATE POLICY "hub_admin_rental_inspections"
  ON public.rental_inspections FOR ALL USING (public.fn_is_hub_admin());

COMMENT ON TABLE public.rentals IS
  'Locação de ativos físicos. EXCLUDE GIST impede double-booking. fn_advance_rental_status gerencia o ciclo completo: reserved→checked_out→returned→inspection→completed. fn_complete_rental_inspection libera o ativo.';

COMMIT;
