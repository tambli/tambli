-- =============================================================================
-- MIGRATION 028 — AGENDA TAMBLI FOUNDATION
-- =============================================================================
-- Scope  : Core Shared (business_locations, business_customer_context)
--          + Agenda domain (11 tables = 13 total)
-- Safe   : Incremental only. No DROP, no TRUNCATE, no ALTER of existing tables.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 0. EXTENSIONS
-- ---------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;

-- =============================================================================
-- PART 1 — CORE SHARED
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.business_locations (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id   uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name          text NOT NULL,
  street        text,
  number        text,
  complement    text,
  neighborhood  text,
  city          text,
  state         text,
  zip_code      text,
  country       text NOT NULL DEFAULT 'BR',
  timezone      text NOT NULL DEFAULT 'America/Sao_Paulo',
  phone         text,
  email         text,
  is_active     boolean NOT NULL DEFAULT true,
  settings      jsonb   NOT NULL DEFAULT '{}',
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_business_locations_business_id ON public.business_locations (business_id);
COMMENT ON TABLE public.business_locations IS 'Physical branches/units of a business. Shared Core — reusable by Agenda, Reservas, Locação, Loja.';

CREATE TABLE IF NOT EXISTS public.business_customer_context (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id     uuid NOT NULL REFERENCES public.businesses(id)  ON DELETE CASCADE,
  customer_id     uuid NOT NULL REFERENCES public.customers(id)   ON DELETE CASCADE,
  notes           text,
  tags            jsonb    NOT NULL DEFAULT '[]',
  is_vip          boolean  NOT NULL DEFAULT false,
  internal_rating smallint CHECK (internal_rating BETWEEN 1 AND 5),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_business_customer_context UNIQUE (business_id, customer_id)
);
CREATE INDEX IF NOT EXISTS idx_bcc_business_id ON public.business_customer_context (business_id);
CREATE INDEX IF NOT EXISTS idx_bcc_customer_id ON public.business_customer_context (customer_id);
COMMENT ON TABLE public.business_customer_context IS 'Private CRM context per business+customer. No derived counters — metrics computed from agenda_appointments.';

-- =============================================================================
-- PART 2 — AGENDA DOMAIN
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.agenda_services (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id      uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name             text NOT NULL,
  description      text,
  category         text,
  duration_minutes int  NOT NULL CHECK (duration_minutes > 0),
  buffer_minutes   int  NOT NULL DEFAULT 0 CHECK (buffer_minutes >= 0),
  price            numeric(10,2) CHECK (price >= 0),
  is_active        boolean NOT NULL DEFAULT true,
  sort_order       int     NOT NULL DEFAULT 0,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_agenda_services_business_id ON public.agenda_services (business_id);

CREATE TABLE IF NOT EXISTS public.agenda_service_resources (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id        uuid NOT NULL REFERENCES public.agenda_services(id) ON DELETE CASCADE,
  resource_type     text NOT NULL,
  quantity_required int  NOT NULL DEFAULT 1 CHECK (quantity_required > 0),
  CONSTRAINT uq_service_resource_type UNIQUE (service_id, resource_type)
);
CREATE INDEX IF NOT EXISTS idx_agenda_svc_resources_svc ON public.agenda_service_resources (service_id);

CREATE TABLE IF NOT EXISTS public.agenda_professionals (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id   uuid NOT NULL REFERENCES public.businesses(id)  ON DELETE CASCADE,
  name          text NOT NULL,
  phone         text,
  avatar_url    text,
  bio           text,
  user_id       uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  is_active     boolean NOT NULL DEFAULT true,
  sort_order    int     NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_agenda_professionals_business ON public.agenda_professionals (business_id);
CREATE INDEX IF NOT EXISTS idx_agenda_professionals_user ON public.agenda_professionals (user_id) WHERE user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.agenda_professional_services (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id         uuid NOT NULL REFERENCES public.agenda_professionals(id) ON DELETE CASCADE,
  service_id              uuid NOT NULL REFERENCES public.agenda_services(id)      ON DELETE CASCADE,
  custom_duration_minutes int  CHECK (custom_duration_minutes > 0),
  custom_price            numeric(10,2) CHECK (custom_price >= 0),
  CONSTRAINT uq_professional_service UNIQUE (professional_id, service_id)
);
CREATE INDEX IF NOT EXISTS idx_agenda_prof_svc_prof ON public.agenda_professional_services (professional_id);
CREATE INDEX IF NOT EXISTS idx_agenda_prof_svc_svc  ON public.agenda_professional_services (service_id);

-- Individual physical resources (one row = one physical unit)
CREATE TABLE IF NOT EXISTS public.agenda_resources (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id   uuid NOT NULL REFERENCES public.business_locations(id)  ON DELETE CASCADE,
  business_id   uuid NOT NULL REFERENCES public.businesses(id)           ON DELETE CASCADE,
  name          text NOT NULL,
  resource_type text NOT NULL,
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_agenda_resources_location ON public.agenda_resources (location_id);
CREATE INDEX IF NOT EXISTS idx_agenda_resources_type ON public.agenda_resources (location_id, resource_type) WHERE is_active = true;
COMMENT ON TABLE public.agenda_resources IS 'Individual physical units (Maca 01, Sala 02). No quantity column — multiplicity = multiple rows.';

CREATE TABLE IF NOT EXISTS public.agenda_professional_schedules (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL REFERENCES public.agenda_professionals(id) ON DELETE CASCADE,
  location_id     uuid NOT NULL REFERENCES public.business_locations(id)   ON DELETE CASCADE,
  day_of_week     smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time      time NOT NULL,
  end_time        time NOT NULL,
  break_start     time,
  break_end       time,
  is_active       boolean NOT NULL DEFAULT true,
  valid_from      date,
  valid_until     date,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_schedule_times CHECK (end_time > start_time),
  CONSTRAINT chk_schedule_break CHECK (
    (break_start IS NULL AND break_end IS NULL) OR
    (break_start IS NOT NULL AND break_end IS NOT NULL AND break_end > break_start)
  ),
  CONSTRAINT uq_prof_location_day_start UNIQUE (professional_id, location_id, day_of_week, start_time)
);
CREATE INDEX IF NOT EXISTS idx_agenda_schedules_prof_loc ON public.agenda_professional_schedules (professional_id, location_id);

CREATE TABLE IF NOT EXISTS public.agenda_schedule_exceptions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id     uuid NOT NULL REFERENCES public.businesses(id)                  ON DELETE CASCADE,
  professional_id uuid         REFERENCES public.agenda_professionals(id)         ON DELETE CASCADE,
  location_id     uuid         REFERENCES public.business_locations(id)           ON DELETE CASCADE,
  exception_date  date NOT NULL,
  start_time      time,
  end_time        time,
  exception_type  text NOT NULL DEFAULT 'manual'
                  CHECK (exception_type IN ('day_off','time_block','holiday','manual')),
  reason          text,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_agenda_exc_prof_date ON public.agenda_schedule_exceptions (professional_id, exception_date) WHERE professional_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_agenda_exc_loc_date  ON public.agenda_schedule_exceptions (location_id, exception_date)     WHERE location_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_agenda_exc_biz_date  ON public.agenda_schedule_exceptions (business_id, exception_date);

-- Holds: atomic slot reservations while customer is in checkout
-- EXCLUDE on status='active' prevents professional double-booking.
-- btree_gist extension required (enabled above).
CREATE TABLE IF NOT EXISTS public.agenda_holds (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id     uuid NOT NULL REFERENCES public.businesses(id)           ON DELETE CASCADE,
  location_id     uuid NOT NULL REFERENCES public.business_locations(id)   ON DELETE CASCADE,
  professional_id uuid NOT NULL REFERENCES public.agenda_professionals(id) ON DELETE CASCADE,
  service_id      uuid NOT NULL REFERENCES public.agenda_services(id)      ON DELETE CASCADE,
  slot_start      timestamptz NOT NULL,
  slot_end        timestamptz NOT NULL,
  expires_at      timestamptz NOT NULL,
  session_token   text NOT NULL,
  status          text NOT NULL DEFAULT 'active'
                  CHECK (status IN ('active','converted','expired','released')),
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_hold_times  CHECK (slot_end > slot_start),
  CONSTRAINT chk_hold_expiry CHECK (expires_at > created_at),
  CONSTRAINT excl_hold_professional_overlap
    EXCLUDE USING gist (
      professional_id WITH =,
      tstzrange(slot_start, slot_end, '[)') WITH &&
    ) WHERE (status = 'active')
);
CREATE INDEX IF NOT EXISTS idx_agenda_holds_prof_status ON public.agenda_holds (professional_id, status, expires_at);
CREATE INDEX IF NOT EXISTS idx_agenda_holds_session     ON public.agenda_holds (session_token);
CREATE INDEX IF NOT EXISTS idx_agenda_holds_biz_status  ON public.agenda_holds (business_id, status);

CREATE TABLE IF NOT EXISTS public.agenda_hold_resources (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hold_id         uuid NOT NULL REFERENCES public.agenda_holds(id)     ON DELETE CASCADE,
  resource_id     uuid NOT NULL REFERENCES public.agenda_resources(id) ON DELETE RESTRICT,
  allocated_start timestamptz NOT NULL,
  allocated_end   timestamptz NOT NULL,
  CONSTRAINT chk_hold_res_times CHECK (allocated_end > allocated_start),
  CONSTRAINT uq_hold_resource    UNIQUE (hold_id, resource_id)
);
CREATE INDEX IF NOT EXISTS idx_agenda_hold_res_time ON public.agenda_hold_resources (resource_id, allocated_start, allocated_end);

-- Appointments: definitive, never deleted, snapshot fields preserved
CREATE TABLE IF NOT EXISTS public.agenda_appointments (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id     uuid NOT NULL REFERENCES public.businesses(id)           ON DELETE RESTRICT,
  location_id     uuid NOT NULL REFERENCES public.business_locations(id)   ON DELETE RESTRICT,
  professional_id uuid NOT NULL REFERENCES public.agenda_professionals(id) ON DELETE RESTRICT,
  service_id      uuid NOT NULL REFERENCES public.agenda_services(id)      ON DELETE RESTRICT,
  customer_id     uuid NOT NULL REFERENCES public.customers(id)            ON DELETE RESTRICT,
  slot_start      timestamptz NOT NULL,
  slot_end        timestamptz NOT NULL,
  status          text NOT NULL DEFAULT 'scheduled'
                  CHECK (status IN ('scheduled','confirmed','in_progress','completed','cancelled','no_show')),
  -- Snapshots (preserved even if master data changes)
  snapshot_customer_name    text NOT NULL,
  snapshot_customer_phone   text,
  snapshot_service_name     text NOT NULL,
  snapshot_service_price    numeric(10,2),
  snapshot_professional_name text NOT NULL,
  -- Payment
  payment_policy  text NOT NULL DEFAULT 'none'
                  CHECK (payment_policy IN ('none','deposit','full')),
  payment_status  text NOT NULL DEFAULT 'not_required'
                  CHECK (payment_status IN ('not_required','pending','paid','refunded')),
  payment_reference text,
  deposit_amount  numeric(10,2),
  -- Cancellation
  cancelled_by    text CHECK (cancelled_by IN ('customer','business','system')),
  cancel_reason   text,
  -- Operational timestamps
  confirmed_at    timestamptz,
  started_at      timestamptz,
  completed_at    timestamptz,
  cancelled_at    timestamptz,
  notes_internal  text,
  hold_id         uuid REFERENCES public.agenda_holds(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_appt_times CHECK (slot_end > slot_start),
  -- Active appointments block the professional's slot
  CONSTRAINT excl_appt_professional_overlap
    EXCLUDE USING gist (
      professional_id WITH =,
      tstzrange(slot_start, slot_end, '[)') WITH &&
    ) WHERE (status NOT IN ('cancelled','no_show'))
);
CREATE INDEX IF NOT EXISTS idx_agenda_appt_prof_time  ON public.agenda_appointments (professional_id, slot_start, slot_end);
CREATE INDEX IF NOT EXISTS idx_agenda_appt_biz_date   ON public.agenda_appointments (business_id, slot_start);
CREATE INDEX IF NOT EXISTS idx_agenda_appt_customer   ON public.agenda_appointments (customer_id);
CREATE INDEX IF NOT EXISTS idx_agenda_appt_status     ON public.agenda_appointments (status);
CREATE INDEX IF NOT EXISTS idx_agenda_appt_loc_date   ON public.agenda_appointments (location_id, slot_start);

CREATE TABLE IF NOT EXISTS public.agenda_appointment_resources (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id  uuid NOT NULL REFERENCES public.agenda_appointments(id) ON DELETE RESTRICT,
  resource_id     uuid NOT NULL REFERENCES public.agenda_resources(id)    ON DELETE RESTRICT,
  allocated_start timestamptz NOT NULL,
  allocated_end   timestamptz NOT NULL,
  CONSTRAINT chk_appt_res_times CHECK (allocated_end > allocated_start),
  CONSTRAINT uq_appt_resource   UNIQUE (appointment_id, resource_id),
  -- Physical resource cannot be in two active appointments at the same time
  CONSTRAINT excl_appt_resource_overlap
    EXCLUDE USING gist (
      resource_id WITH =,
      tstzrange(allocated_start, allocated_end, '[)') WITH &&
    )
);
CREATE INDEX IF NOT EXISTS idx_agenda_appt_res_time ON public.agenda_appointment_resources (resource_id, allocated_start, allocated_end);
COMMENT ON TABLE public.agenda_appointment_resources IS 'EXCLUDE on resource_id+tstzrange prevents physical resource double-booking. fn_cancel_appointment must DELETE these rows to release resources.';

-- =============================================================================
-- PART 3 — UPDATED_AT TRIGGERS
-- =============================================================================

CREATE OR REPLACE FUNCTION public.fn_set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

DO $$ DECLARE t text;
BEGIN
  FOR t IN SELECT unnest(ARRAY[
    'business_locations','business_customer_context',
    'agenda_services','agenda_professionals','agenda_resources',
    'agenda_professional_schedules','agenda_appointments'
  ]) LOOP
    EXECUTE format(
      'DROP TRIGGER IF EXISTS trg_set_updated_at_%1$s ON public.%1$I;
       CREATE TRIGGER trg_set_updated_at_%1$s
       BEFORE UPDATE ON public.%1$I
       FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at()', t, t, t
    );
  END LOOP;
END $$;

-- =============================================================================
-- PART 4 — fn_expire_holds
-- =============================================================================

CREATE OR REPLACE FUNCTION public.fn_expire_holds(p_business_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.agenda_holds
  SET    status = 'expired'
  WHERE  business_id = p_business_id
    AND  status      = 'active'
    AND  expires_at  < now();
END; $$;

REVOKE ALL ON FUNCTION public.fn_expire_holds(uuid) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.fn_expire_holds(uuid) TO authenticated;

-- =============================================================================
-- PART 5 — fn_create_appointment_hold (atomic)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.fn_create_appointment_hold(
  p_business_id     uuid,
  p_location_id     uuid,
  p_professional_id uuid,
  p_service_id      uuid,
  p_slot_start      timestamptz,
  p_session_token   text
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_hold_id       uuid;
  v_slot_end      timestamptz;
  v_duration      int;
  v_buffer        int;
  v_ttl           int := 15;
  v_expires_at    timestamptz;
  v_resource      record;
  v_avail_res     uuid;
  v_conflict      int;
BEGIN
  -- Validate location tenant
  IF NOT EXISTS (
    SELECT 1 FROM public.business_locations
    WHERE id = p_location_id AND business_id = p_business_id AND is_active = true
  ) THEN
    RAISE EXCEPTION 'Invalid location for business' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  -- Validate professional tenant
  IF NOT EXISTS (
    SELECT 1 FROM public.agenda_professionals
    WHERE id = p_professional_id AND business_id = p_business_id AND is_active = true
  ) THEN
    RAISE EXCEPTION 'Invalid professional for business' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  -- Load service duration (custom override takes precedence)
  SELECT
    COALESCE(aps.custom_duration_minutes, s.duration_minutes),
    s.buffer_minutes
  INTO v_duration, v_buffer
  FROM public.agenda_services s
  JOIN public.agenda_professional_services aps
    ON aps.service_id = s.id AND aps.professional_id = p_professional_id
  WHERE s.id = p_service_id AND s.business_id = p_business_id AND s.is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Service not available or professional not enabled for it'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  v_slot_end := p_slot_start + (v_duration + v_buffer) * interval '1 minute';

  -- Read configurable TTL from module settings (default 15 min)
  SELECT COALESCE((bm.settings->>'agenda_hold_ttl_minutes')::int, 15)
  INTO   v_ttl
  FROM   public.business_modules bm
  WHERE  bm.business_id = p_business_id AND bm.module_key = 'agenda' AND bm.status = 'active';

  v_expires_at := now() + v_ttl * interval '1 minute';

  -- Expire stale holds
  PERFORM public.fn_expire_holds(p_business_id);

  -- Pre-check professional (friendly message before EXCLUDE fires)
  SELECT COUNT(*) INTO v_conflict
  FROM public.agenda_holds h
  WHERE h.professional_id = p_professional_id AND h.status = 'active'
    AND tstzrange(h.slot_start, h.slot_end, '[)') && tstzrange(p_slot_start, v_slot_end, '[)');
  IF v_conflict > 0 THEN
    RAISE EXCEPTION 'Slot is currently held by another session' USING ERRCODE = 'exclusion_violation';
  END IF;

  SELECT COUNT(*) INTO v_conflict
  FROM public.agenda_appointments a
  WHERE a.professional_id = p_professional_id AND a.status NOT IN ('cancelled','no_show')
    AND tstzrange(a.slot_start, a.slot_end, '[)') && tstzrange(p_slot_start, v_slot_end, '[)');
  IF v_conflict > 0 THEN
    RAISE EXCEPTION 'Slot is already booked' USING ERRCODE = 'exclusion_violation';
  END IF;

  -- Insert hold (EXCLUDE constraint is the atomic final guard)
  INSERT INTO public.agenda_holds (
    business_id, location_id, professional_id, service_id,
    slot_start, slot_end, expires_at, session_token, status
  ) VALUES (
    p_business_id, p_location_id, p_professional_id, p_service_id,
    p_slot_start, v_slot_end, v_expires_at, p_session_token, 'active'
  ) RETURNING id INTO v_hold_id;

  -- Allocate required physical resources atomically
  FOR v_resource IN
    SELECT resource_type, quantity_required
    FROM   public.agenda_service_resources WHERE service_id = p_service_id
  LOOP
    SELECT r.id INTO v_avail_res
    FROM   public.agenda_resources r
    WHERE  r.location_id = p_location_id AND r.resource_type = v_resource.resource_type
      AND  r.is_active = true AND r.business_id = p_business_id
      AND  NOT EXISTS (
             SELECT 1 FROM public.agenda_hold_resources hr
             JOIN   public.agenda_holds h ON h.id = hr.hold_id
             WHERE  hr.resource_id = r.id AND h.status = 'active'
               AND  tstzrange(hr.allocated_start, hr.allocated_end, '[)')
                    && tstzrange(p_slot_start, v_slot_end, '[)')
           )
      AND  NOT EXISTS (
             SELECT 1 FROM public.agenda_appointment_resources ar
             JOIN   public.agenda_appointments a ON a.id = ar.appointment_id
             WHERE  ar.resource_id = r.id AND a.status NOT IN ('cancelled','no_show')
               AND  tstzrange(ar.allocated_start, ar.allocated_end, '[)')
                    && tstzrange(p_slot_start, v_slot_end, '[)')
           )
    LIMIT 1;

    IF v_avail_res IS NULL THEN
      RAISE EXCEPTION 'No available % resource at this location for the requested time',
        v_resource.resource_type USING ERRCODE = 'insufficient_resources';
    END IF;

    INSERT INTO public.agenda_hold_resources (hold_id, resource_id, allocated_start, allocated_end)
    VALUES (v_hold_id, v_avail_res, p_slot_start, v_slot_end);
  END LOOP;

  RETURN v_hold_id;
END; $$;

REVOKE ALL ON FUNCTION public.fn_create_appointment_hold(uuid,uuid,uuid,uuid,timestamptz,text) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.fn_create_appointment_hold(uuid,uuid,uuid,uuid,timestamptz,text) TO anon, authenticated;

-- =============================================================================
-- PART 6 — fn_convert_hold_to_appointment (atomic)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.fn_convert_hold_to_appointment(
  p_hold_id        uuid,
  p_session_token  text,
  p_customer_id    uuid,
  p_payment_policy text    DEFAULT 'none',
  p_deposit_amount numeric  DEFAULT NULL,
  p_notes_internal text     DEFAULT NULL
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_hold     record;
  v_svc      record;
  v_prof     record;
  v_cust     record;
  v_appt_id  uuid;
BEGIN
  SELECT * INTO v_hold
  FROM   public.agenda_holds
  WHERE  id = p_hold_id AND session_token = p_session_token AND status = 'active'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Hold not found, already used, or session token mismatch';
  END IF;

  IF v_hold.expires_at < now() THEN
    UPDATE public.agenda_holds SET status = 'expired' WHERE id = p_hold_id;
    RAISE EXCEPTION 'Hold has expired';
  END IF;

  SELECT name, price INTO v_svc  FROM public.agenda_services      WHERE id = v_hold.service_id;
  SELECT name        INTO v_prof FROM public.agenda_professionals  WHERE id = v_hold.professional_id;
  SELECT name, phone INTO v_cust FROM public.customers             WHERE id = p_customer_id;

  INSERT INTO public.agenda_appointments (
    business_id, location_id, professional_id, service_id, customer_id,
    slot_start, slot_end, status,
    snapshot_customer_name, snapshot_customer_phone,
    snapshot_service_name, snapshot_service_price, snapshot_professional_name,
    payment_policy, payment_status, deposit_amount, notes_internal, hold_id
  ) VALUES (
    v_hold.business_id, v_hold.location_id, v_hold.professional_id,
    v_hold.service_id, p_customer_id,
    v_hold.slot_start, v_hold.slot_end, 'scheduled',
    v_cust.name, v_cust.phone,
    v_svc.name, v_svc.price, v_prof.name,
    p_payment_policy,
    CASE WHEN p_payment_policy = 'none' THEN 'not_required' ELSE 'pending' END,
    p_deposit_amount, p_notes_internal, p_hold_id
  ) RETURNING id INTO v_appt_id;

  -- Transfer resource allocations atomically (no gap — resource stays allocated)
  INSERT INTO public.agenda_appointment_resources (appointment_id, resource_id, allocated_start, allocated_end)
  SELECT v_appt_id, resource_id, allocated_start, allocated_end
  FROM   public.agenda_hold_resources WHERE hold_id = p_hold_id;

  -- Release hold (EXCLUDE no longer fires on this hold; appointment EXCLUDE takes over)
  UPDATE public.agenda_holds SET status = 'converted' WHERE id = p_hold_id;

  RETURN v_appt_id;
END; $$;

REVOKE ALL ON FUNCTION public.fn_convert_hold_to_appointment(uuid,text,uuid,text,numeric,text) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.fn_convert_hold_to_appointment(uuid,text,uuid,text,numeric,text) TO authenticated;

-- =============================================================================
-- PART 7 — fn_cancel_appointment
-- =============================================================================

CREATE OR REPLACE FUNCTION public.fn_cancel_appointment(
  p_appointment_id uuid,
  p_cancelled_by   text,
  p_cancel_reason  text DEFAULT NULL
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_appt record;
BEGIN
  SELECT * INTO v_appt FROM public.agenda_appointments WHERE id = p_appointment_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Appointment not found'; END IF;
  IF v_appt.status IN ('cancelled','no_show') THEN
    RAISE EXCEPTION 'Appointment is already %', v_appt.status;
  END IF;

  -- Release physical resources (EXCLUDE on agenda_appointment_resources freed)
  DELETE FROM public.agenda_appointment_resources WHERE appointment_id = p_appointment_id;

  UPDATE public.agenda_appointments
  SET    status = 'cancelled', cancelled_by = p_cancelled_by,
         cancel_reason = p_cancel_reason, cancelled_at = now()
  WHERE  id = p_appointment_id;
END; $$;

REVOKE ALL ON FUNCTION public.fn_cancel_appointment(uuid,text,text) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.fn_cancel_appointment(uuid,text,text) TO authenticated;

-- =============================================================================
-- PART 8 — PUBLIC BOUNDARY VIEWS (no internal fields)
-- =============================================================================

CREATE OR REPLACE VIEW public.vw_public_business_location AS
SELECT id, business_id, name, street, number, complement, neighborhood, city, state, zip_code, timezone
FROM public.business_locations WHERE is_active = true;

CREATE OR REPLACE VIEW public.vw_public_agenda_services AS
SELECT id, business_id, name, description, category, duration_minutes, price, sort_order
FROM public.agenda_services WHERE is_active = true;

CREATE OR REPLACE VIEW public.vw_public_agenda_professionals AS
SELECT id, business_id, name, bio, avatar_url, sort_order
FROM public.agenda_professionals WHERE is_active = true;

-- =============================================================================
-- PART 9 — RLS HELPER
-- =============================================================================

-- fn_is_business_member already exists in bank with signature (p_business_id uuid, p_user_id uuid DEFAULT auth.uid()). Reusing existing function.

-- =============================================================================
-- PART 10 — ROW LEVEL SECURITY
-- =============================================================================

ALTER TABLE public.business_locations          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_customer_context   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agenda_services             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agenda_service_resources    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agenda_professionals        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agenda_professional_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agenda_resources            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agenda_professional_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agenda_schedule_exceptions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agenda_holds                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agenda_hold_resources       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agenda_appointments         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agenda_appointment_resources ENABLE ROW LEVEL SECURITY;

-- business_locations
CREATE POLICY "bl: members" ON public.business_locations FOR ALL TO authenticated
  USING (public.fn_is_business_member(business_id, auth.uid()))
  WITH CHECK (public.fn_is_business_member(business_id, auth.uid()));

-- business_customer_context
CREATE POLICY "bcc: members" ON public.business_customer_context FOR ALL TO authenticated
  USING (public.fn_is_business_member(business_id, auth.uid()))
  WITH CHECK (public.fn_is_business_member(business_id, auth.uid()));

-- agenda_services
CREATE POLICY "asvc: members" ON public.agenda_services FOR ALL TO authenticated
  USING (public.fn_is_business_member(business_id, auth.uid()))
  WITH CHECK (public.fn_is_business_member(business_id, auth.uid()));

-- agenda_service_resources
CREATE POLICY "asvcr: members via service" ON public.agenda_service_resources FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.agenda_services s WHERE s.id = service_id AND public.fn_is_business_member(s.business_id, auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.agenda_services s WHERE s.id = service_id AND public.fn_is_business_member(s.business_id, auth.uid())));

-- agenda_professionals
CREATE POLICY "aprof: members" ON public.agenda_professionals FOR ALL TO authenticated
  USING (public.fn_is_business_member(business_id, auth.uid()))
  WITH CHECK (public.fn_is_business_member(business_id, auth.uid()));

-- agenda_professional_services
CREATE POLICY "aps: members via professional" ON public.agenda_professional_services FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.agenda_professionals p WHERE p.id = professional_id AND public.fn_is_business_member(p.business_id, auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.agenda_professionals p WHERE p.id = professional_id AND public.fn_is_business_member(p.business_id, auth.uid())));

-- agenda_resources
CREATE POLICY "ares: members" ON public.agenda_resources FOR ALL TO authenticated
  USING (public.fn_is_business_member(business_id, auth.uid()))
  WITH CHECK (public.fn_is_business_member(business_id, auth.uid()));

-- agenda_professional_schedules
CREATE POLICY "asched: members via professional" ON public.agenda_professional_schedules FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.agenda_professionals p WHERE p.id = professional_id AND public.fn_is_business_member(p.business_id, auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.agenda_professionals p WHERE p.id = professional_id AND public.fn_is_business_member(p.business_id, auth.uid())));

-- agenda_schedule_exceptions
CREATE POLICY "aexc: members" ON public.agenda_schedule_exceptions FOR ALL TO authenticated
  USING (public.fn_is_business_member(business_id, auth.uid()))
  WITH CHECK (public.fn_is_business_member(business_id, auth.uid()));

-- agenda_holds (read only via members; writes via RPC only)
CREATE POLICY "ahold: members read" ON public.agenda_holds FOR SELECT TO authenticated
  USING (public.fn_is_business_member(business_id, auth.uid()));

-- agenda_hold_resources
CREATE POLICY "aholdres: members read via hold" ON public.agenda_hold_resources FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.agenda_holds h WHERE h.id = hold_id AND public.fn_is_business_member(h.business_id, auth.uid())));

-- agenda_appointments: members see all, customers see their own
CREATE POLICY "aappt: members read" ON public.agenda_appointments FOR SELECT TO authenticated
  USING (public.fn_is_business_member(business_id, auth.uid()));

CREATE POLICY "aappt: customer reads own" ON public.agenda_appointments FOR SELECT TO authenticated
  USING (customer_id IN (SELECT id FROM public.customers WHERE user_id = auth.uid()));

-- agenda_appointment_resources
CREATE POLICY "aapptres: members read" ON public.agenda_appointment_resources FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.agenda_appointments a WHERE a.id = appointment_id AND public.fn_is_business_member(a.business_id, auth.uid())));

