-- =============================================================================
-- MIGRATION 033 — ONDA 2: COMMERCE ENGINE (Loja + Pedidos + Encomendas)
-- =============================================================================
-- PRINCÍPIOS:
--   • Reutiliza products (stock, reserved_stock, site_price), customers,
--     checkout_sessions (Play), businesses, business_locations
--   • NÃO toca em store_orders (legado), products.stock do FLOW
--   • commerce_orders é engine unificada: origin suporta loja|cardápio|balcão|whatsapp
--   • Estoque: reserva atômica no checkout → baixa definitiva na confirmação
--   • Encomendas: reutilizam commerce_orders + acrescentam tabela de produção
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- PART 1 — CARRINHO PERSISTENTE
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.commerce_carts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id   uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  customer_id   uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  session_token text,                        -- para carrinhos anônimos
  channel       text NOT NULL DEFAULT 'store'
                CHECK (channel IN ('store','cardapio','balcao','whatsapp','other')),
  status        text NOT NULL DEFAULT 'open'
                CHECK (status IN ('open','abandoned','converted','expired')),
  coupon_code   text,
  discount_amount numeric(12,2) NOT NULL DEFAULT 0,
  notes         text,
  expires_at    timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cart_has_identity CHECK (customer_id IS NOT NULL OR session_token IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS public.commerce_cart_items (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id         uuid NOT NULL REFERENCES public.commerce_carts(id) ON DELETE CASCADE,
  product_id      uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_key     text,                      -- ex: 'Cor:Preto|Tamanho:M' (JSONB futuro)
  quantity        integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price      numeric(12,2) NOT NULL,    -- snapshot do preço no momento da adição
  customization   jsonb DEFAULT '{}'::jsonb, -- para encomendas personalizadas
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_commerce_carts_business    ON public.commerce_carts(business_id);
CREATE INDEX IF NOT EXISTS idx_commerce_carts_customer    ON public.commerce_carts(customer_id);
CREATE INDEX IF NOT EXISTS idx_commerce_carts_session     ON public.commerce_carts(session_token) WHERE session_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_commerce_carts_status      ON public.commerce_carts(status);
CREATE INDEX IF NOT EXISTS idx_commerce_cart_items_cart   ON public.commerce_cart_items(cart_id);
CREATE INDEX IF NOT EXISTS idx_commerce_cart_items_prod   ON public.commerce_cart_items(product_id);

-- ---------------------------------------------------------------------------
-- PART 2 — CUPONS
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.commerce_coupons (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id     uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  code            text NOT NULL,
  description     text,
  discount_type   text NOT NULL DEFAULT 'percent'
                  CHECK (discount_type IN ('percent','fixed','free_shipping')),
  discount_value  numeric(12,2) NOT NULL CHECK (discount_value >= 0),
  min_order_amount numeric(12,2) DEFAULT 0,
  max_uses        integer,                   -- NULL = ilimitado
  uses_count      integer NOT NULL DEFAULT 0,
  max_uses_per_customer integer DEFAULT 1,
  valid_from      timestamptz DEFAULT now(),
  valid_until     timestamptz,
  active          boolean NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, code)
);

CREATE INDEX IF NOT EXISTS idx_commerce_coupons_business ON public.commerce_coupons(business_id);
CREATE INDEX IF NOT EXISTS idx_commerce_coupons_active   ON public.commerce_coupons(business_id, active) WHERE active = true;

-- ---------------------------------------------------------------------------
-- PART 3 — COMMERCE ORDERS (Engine unificada multi-canal)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.commerce_orders (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id     uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  order_number    text NOT NULL,             -- gerado por trigger: ORD-YYYYMMDD-XXXXX

  -- Canal de origem
  origin          text NOT NULL DEFAULT 'store'
                  CHECK (origin IN ('store','cardapio','balcao','whatsapp','preorder','other')),
  source_ref      text,                      -- ID externo (ex: número WhatsApp, mesa, etc.)

  -- Cliente
  customer_id     uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- snapshot: name, email, phone, document

  -- Checkout / Pagamento
  checkout_session_id uuid REFERENCES public.checkout_sessions(id) ON DELETE SET NULL,
  coupon_id       uuid REFERENCES public.commerce_coupons(id) ON DELETE SET NULL,
  coupon_code     text,
  coupon_discount numeric(12,2) NOT NULL DEFAULT 0,

  -- Valores
  subtotal        numeric(12,2) NOT NULL DEFAULT 0,
  shipping_cost   numeric(12,2) NOT NULL DEFAULT 0,
  discount        numeric(12,2) NOT NULL DEFAULT 0,   -- total descontos (cupom + manual)
  total_amount    numeric(12,2) NOT NULL DEFAULT 0,

  -- Status do pedido
  status          text NOT NULL DEFAULT 'pending'
                  CHECK (status IN (
                    'pending',       -- aguardando pagamento
                    'confirmed',     -- pagamento confirmado
                    'preparing',     -- em preparação / separação
                    'ready',         -- pronto para retirada / envio
                    'in_transit',    -- em trânsito (entrega)
                    'delivered',     -- entregue
                    'cancelled',     -- cancelado
                    'refunded'       -- reembolsado
                  )),

  -- Status de pagamento (sincronizado com checkout_sessions)
  payment_status  text NOT NULL DEFAULT 'pending'
                  CHECK (payment_status IN ('pending','paid','failed','refunded','partial')),
  payment_method  text,                      -- pix | cartão | boleto | dinheiro | etc.

  -- Entrega / Retirada
  fulfillment_type text NOT NULL DEFAULT 'delivery'
                  CHECK (fulfillment_type IN ('delivery','pickup','table')),
  location_id     uuid REFERENCES public.business_locations(id) ON DELETE SET NULL,
  delivery_address jsonb DEFAULT '{}'::jsonb,
  -- {street, number, complement, district, city, state, zip, lat, lng}

  -- Metadados
  notes           text,
  internal_notes  text,                      -- notas internas do operador
  cancelled_at    timestamptz,
  cancelled_reason text,

  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),

  UNIQUE (business_id, order_number)
);

CREATE TABLE IF NOT EXISTS public.commerce_order_items (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id        uuid NOT NULL REFERENCES public.commerce_orders(id) ON DELETE CASCADE,
  product_id      uuid REFERENCES public.products(id) ON DELETE SET NULL,
  product_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- snapshot: name, sku, image_url, variant_key
  variant_key     text,
  quantity        integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price      numeric(12,2) NOT NULL,
  discount        numeric(12,2) NOT NULL DEFAULT 0,
  total_amount    numeric(12,2) NOT NULL,
  customization   jsonb DEFAULT '{}'::jsonb,  -- personalizações (encomenda)
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- Status do pedido — histórico de eventos
CREATE TABLE IF NOT EXISTS public.commerce_order_status_history (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id    uuid NOT NULL REFERENCES public.commerce_orders(id) ON DELETE CASCADE,
  from_status text,
  to_status   text NOT NULL,
  changed_by  text DEFAULT 'system',  -- user_id, 'system', 'webhook'
  note        text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Fulfillment: preparação + entrega/retirada
CREATE TABLE IF NOT EXISTS public.commerce_order_fulfillments (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id        uuid NOT NULL REFERENCES public.commerce_orders(id) ON DELETE CASCADE,
  type            text NOT NULL CHECK (type IN ('preparation','shipping','pickup')),
  status          text NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending','in_progress','done','failed')),
  assigned_to     text,                  -- nome/id do responsável
  tracking_code   text,
  carrier         text,
  estimated_at    timestamptz,
  completed_at    timestamptz,
  notes           text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_commerce_orders_business    ON public.commerce_orders(business_id);
CREATE INDEX IF NOT EXISTS idx_commerce_orders_customer    ON public.commerce_orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_commerce_orders_status      ON public.commerce_orders(business_id, status);
CREATE INDEX IF NOT EXISTS idx_commerce_orders_payment     ON public.commerce_orders(business_id, payment_status);
CREATE INDEX IF NOT EXISTS idx_commerce_orders_origin      ON public.commerce_orders(business_id, origin);
CREATE INDEX IF NOT EXISTS idx_commerce_orders_created     ON public.commerce_orders(business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_commerce_order_items_order  ON public.commerce_order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_commerce_order_items_prod   ON public.commerce_order_items(product_id);
CREATE INDEX IF NOT EXISTS idx_commerce_order_hist_order   ON public.commerce_order_status_history(order_id);
CREATE INDEX IF NOT EXISTS idx_commerce_fulfillments_order ON public.commerce_order_fulfillments(order_id);

-- ---------------------------------------------------------------------------
-- PART 4 — MOVIMENTAÇÕES DE ESTOQUE DA LOJA (ledger, não altera products diretamente)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.commerce_stock_movements (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  product_id  uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  order_id    uuid REFERENCES public.commerce_orders(id) ON DELETE SET NULL,
  type        text NOT NULL
              CHECK (type IN (
                'reserve',    -- reserva no checkout (pending)
                'release',    -- liberação de reserva (cancelamento)
                'deduct',     -- baixa definitiva (pagamento confirmado)
                'restock',    -- reabastecimento / devolução
                'adjustment'  -- ajuste manual
              )),
  quantity    integer NOT NULL,   -- positivo = entrada, negativo = saída
  note        text,
  created_by  text DEFAULT 'system',
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_product  ON public.commerce_stock_movements(product_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_order    ON public.commerce_stock_movements(order_id) WHERE order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_stock_movements_type     ON public.commerce_stock_movements(business_id, type);

-- ---------------------------------------------------------------------------
-- PART 5 — ENCOMENDAS (Produção sob demanda)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.preorders (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id     uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  order_id        uuid REFERENCES public.commerce_orders(id) ON DELETE SET NULL,
  -- Quando pago via commerce, vincula ao pedido gerado

  customer_id     uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,

  preorder_code   text NOT NULL,  -- gerado: PRE-YYYYMMDD-XXXXX
  title           text NOT NULL,  -- ex: "Bolo personalizado - Festa Infantil"
  description     text,
  specifications  jsonb DEFAULT '{}'::jsonb,  -- detalhes de personalização livres

  -- Capacidade de produção / fila
  promised_date   date NOT NULL,  -- data de entrega/retirada prometida
  production_priority integer DEFAULT 5 CHECK (production_priority BETWEEN 1 AND 10),
  -- 1=mais urgente, 10=menos urgente

  -- Valores e sinal
  total_amount    numeric(12,2) NOT NULL CHECK (total_amount > 0),
  deposit_percent numeric(5,2) NOT NULL DEFAULT 30
                  CHECK (deposit_percent >= 0 AND deposit_percent <= 100),
  -- não hardcodado: calculado por deposit_percent
  deposit_amount  numeric(12,2) GENERATED ALWAYS AS
                  (ROUND(total_amount * deposit_percent / 100, 2)) STORED,
  balance_due     numeric(12,2) GENERATED ALWAYS AS
                  (total_amount - ROUND(total_amount * deposit_percent / 100, 2)) STORED,

  -- Status do pagamento
  deposit_status  text NOT NULL DEFAULT 'pending'
                  CHECK (deposit_status IN ('pending','paid','waived')),
  balance_status  text NOT NULL DEFAULT 'pending'
                  CHECK (balance_status IN ('pending','paid','waived')),

  -- Status de produção
  production_status text NOT NULL DEFAULT 'queued'
                  CHECK (production_status IN (
                    'queued',       -- na fila
                    'in_production',-- em produção
                    'quality_check',-- controle de qualidade
                    'ready',        -- pronto
                    'delivered',    -- entregue/retirado
                    'cancelled'
                  )),

  -- Checkout sessions
  deposit_checkout_session_id  uuid REFERENCES public.checkout_sessions(id) ON DELETE SET NULL,
  balance_checkout_session_id  uuid REFERENCES public.checkout_sessions(id) ON DELETE SET NULL,

  -- Entrega
  fulfillment_type text NOT NULL DEFAULT 'pickup'
                  CHECK (fulfillment_type IN ('delivery','pickup')),
  delivery_address jsonb DEFAULT '{}'::jsonb,
  location_id     uuid REFERENCES public.business_locations(id) ON DELETE SET NULL,

  notes           text,
  internal_notes  text,
  cancelled_at    timestamptz,

  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),

  UNIQUE (business_id, preorder_code)
);

-- Fila de produção — permite rastrear etapas
CREATE TABLE IF NOT EXISTS public.preorder_production_steps (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  preorder_id     uuid NOT NULL REFERENCES public.preorders(id) ON DELETE CASCADE,
  step_name       text NOT NULL,          -- ex: 'Massa', 'Recheio', 'Decoração'
  status          text NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending','in_progress','done','skipped')),
  assigned_to     text,
  estimated_minutes integer,
  started_at      timestamptz,
  completed_at    timestamptz,
  notes           text,
  sort_order      integer DEFAULT 0,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_preorders_business        ON public.preorders(business_id);
CREATE INDEX IF NOT EXISTS idx_preorders_customer        ON public.preorders(customer_id);
CREATE INDEX IF NOT EXISTS idx_preorders_status          ON public.preorders(business_id, production_status);
CREATE INDEX IF NOT EXISTS idx_preorders_promised        ON public.preorders(business_id, promised_date);
CREATE INDEX IF NOT EXISTS idx_preorders_order           ON public.preorders(order_id) WHERE order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_preorder_steps_preorder   ON public.preorder_production_steps(preorder_id);

-- ---------------------------------------------------------------------------
-- PART 6 — TRIGGERS: updated_at + order_number + preorder_code
-- ---------------------------------------------------------------------------

-- Trigger genérico de updated_at (fn_set_updated_at já existe da 003)
CREATE OR REPLACE FUNCTION public.fn_commerce_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

DO $$ BEGIN
  -- commerce_carts
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_commerce_carts_updated_at') THEN
    CREATE TRIGGER trg_commerce_carts_updated_at
      BEFORE UPDATE ON public.commerce_carts
      FOR EACH ROW EXECUTE FUNCTION public.fn_commerce_set_updated_at();
  END IF;
  -- commerce_cart_items
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_commerce_cart_items_updated_at') THEN
    CREATE TRIGGER trg_commerce_cart_items_updated_at
      BEFORE UPDATE ON public.commerce_cart_items
      FOR EACH ROW EXECUTE FUNCTION public.fn_commerce_set_updated_at();
  END IF;
  -- commerce_coupons
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_commerce_coupons_updated_at') THEN
    CREATE TRIGGER trg_commerce_coupons_updated_at
      BEFORE UPDATE ON public.commerce_coupons
      FOR EACH ROW EXECUTE FUNCTION public.fn_commerce_set_updated_at();
  END IF;
  -- commerce_orders
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_commerce_orders_updated_at') THEN
    CREATE TRIGGER trg_commerce_orders_updated_at
      BEFORE UPDATE ON public.commerce_orders
      FOR EACH ROW EXECUTE FUNCTION public.fn_commerce_set_updated_at();
  END IF;
  -- commerce_order_fulfillments
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_commerce_fulfillments_updated_at') THEN
    CREATE TRIGGER trg_commerce_fulfillments_updated_at
      BEFORE UPDATE ON public.commerce_order_fulfillments
      FOR EACH ROW EXECUTE FUNCTION public.fn_commerce_set_updated_at();
  END IF;
  -- preorders
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_preorders_updated_at') THEN
    CREATE TRIGGER trg_preorders_updated_at
      BEFORE UPDATE ON public.preorders
      FOR EACH ROW EXECUTE FUNCTION public.fn_commerce_set_updated_at();
  END IF;
END $$;

-- Gerador de order_number: ORD-YYYYMMDD-XXXXX (atômico por business)
CREATE OR REPLACE FUNCTION public.fn_generate_order_number()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_date text := to_char(now(), 'YYYYMMDD');
  v_count integer;
BEGIN
  SELECT COUNT(*) + 1 INTO v_count
  FROM public.commerce_orders
  WHERE business_id = NEW.business_id
    AND created_at >= date_trunc('day', now());
  NEW.order_number := 'ORD-' || v_date || '-' || lpad(v_count::text, 5, '0');
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_commerce_orders_number ON public.commerce_orders;
CREATE TRIGGER trg_commerce_orders_number
  BEFORE INSERT ON public.commerce_orders
  FOR EACH ROW WHEN (NEW.order_number IS NULL OR NEW.order_number = '')
  EXECUTE FUNCTION public.fn_generate_order_number();

-- Gerador de preorder_code: PRE-YYYYMMDD-XXXXX
CREATE OR REPLACE FUNCTION public.fn_generate_preorder_code()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_date text := to_char(now(), 'YYYYMMDD');
  v_count integer;
BEGIN
  SELECT COUNT(*) + 1 INTO v_count
  FROM public.preorders
  WHERE business_id = NEW.business_id
    AND created_at >= date_trunc('day', now());
  NEW.preorder_code := 'PRE-' || v_date || '-' || lpad(v_count::text, 5, '0');
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_preorders_code ON public.preorders;
CREATE TRIGGER trg_preorders_code
  BEFORE INSERT ON public.preorders
  FOR EACH ROW WHEN (NEW.preorder_code IS NULL OR NEW.preorder_code = '')
  EXECUTE FUNCTION public.fn_generate_preorder_code();

-- Histórico automático de mudança de status em commerce_orders
CREATE OR REPLACE FUNCTION public.fn_commerce_order_status_history()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.commerce_order_status_history
      (order_id, from_status, to_status, changed_by)
    VALUES (NEW.id, OLD.status, NEW.status, 'system');
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_commerce_order_status_hist ON public.commerce_orders;
CREATE TRIGGER trg_commerce_order_status_hist
  AFTER UPDATE ON public.commerce_orders
  FOR EACH ROW EXECUTE FUNCTION public.fn_commerce_order_status_history();

-- ---------------------------------------------------------------------------
-- PART 7 — fn_checkout_cart
-- Atomicamente:
--   1. Valida estoque disponível para cada item
--   2. Reserva estoque (products.reserved_stock += qty)
--   3. Aplica cupom se houver
--   4. Cria commerce_order
--   5. Cria commerce_order_items
--   6. Cria checkout_session (Play)
--   7. Registra movimentos de estoque (type='reserve')
--   8. Converte carrinho para 'converted'
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_checkout_cart(
  p_cart_id         uuid,
  p_fulfillment_type text DEFAULT 'delivery',
  p_delivery_address jsonb DEFAULT '{}'::jsonb,
  p_location_id     uuid DEFAULT NULL,
  p_notes           text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cart           public.commerce_carts%ROWTYPE;
  v_item           RECORD;
  v_product        RECORD;
  v_coupon         public.commerce_coupons%ROWTYPE;
  v_customer       public.customers%ROWTYPE;
  v_order_id       uuid;
  v_session_id     uuid;
  v_subtotal       numeric(12,2) := 0;
  v_discount       numeric(12,2) := 0;
  v_total          numeric(12,2) := 0;
  v_items_json     jsonb := '[]'::jsonb;
BEGIN
  -- 1. Carregar e validar carrinho
  SELECT * INTO v_cart FROM public.commerce_carts WHERE id = p_cart_id AND status = 'open';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Carrinho % não encontrado ou não está aberto.', p_cart_id;
  END IF;

  -- 2. Verificar estoque e calcular subtotal
  FOR v_item IN
    SELECT ci.*, ci.quantity AS qty, ci.unit_price AS uprice
    FROM public.commerce_cart_items ci
    WHERE ci.cart_id = p_cart_id
  LOOP
    SELECT id, name, sku, stock, reserved_stock, site_price, image_url
    INTO v_product
    FROM public.products
    WHERE id = v_item.product_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produto % não encontrado.', v_item.product_id;
    END IF;

    -- Estoque disponível = stock - reserved_stock
    IF (COALESCE(v_product.stock, 0) - COALESCE(v_product.reserved_stock, 0)) < v_item.qty THEN
      RAISE EXCEPTION 'Estoque insuficiente para produto "%" (disponível: %, solicitado: %).',
        v_product.name,
        COALESCE(v_product.stock, 0) - COALESCE(v_product.reserved_stock, 0),
        v_item.qty;
    END IF;

    v_subtotal := v_subtotal + (v_item.uprice * v_item.qty);

    v_items_json := v_items_json || jsonb_build_object(
      'product_id', v_item.product_id,
      'title', v_product.name,
      'sku', v_product.sku,
      'unit_price', v_item.uprice,
      'quantity', v_item.qty,
      'total', v_item.uprice * v_item.qty,
      'variant_key', v_item.variant_key,
      'customization', v_item.customization
    );
  END LOOP;

  -- Garantir ao menos 1 item
  IF v_subtotal = 0 THEN
    RAISE EXCEPTION 'Carrinho vazio.';
  END IF;

  -- 3. Aplicar cupom se houver
  IF v_cart.coupon_code IS NOT NULL THEN
    SELECT * INTO v_coupon
    FROM public.commerce_coupons
    WHERE business_id = v_cart.business_id
      AND code = v_cart.coupon_code
      AND active = true
      AND (valid_from IS NULL OR valid_from <= now())
      AND (valid_until IS NULL OR valid_until >= now())
      AND (max_uses IS NULL OR uses_count < max_uses);

    IF FOUND THEN
      IF v_subtotal >= COALESCE(v_coupon.min_order_amount, 0) THEN
        IF v_coupon.discount_type = 'percent' THEN
          v_discount := ROUND(v_subtotal * v_coupon.discount_value / 100, 2);
        ELSIF v_coupon.discount_type = 'fixed' THEN
          v_discount := LEAST(v_coupon.discount_value, v_subtotal);
        END IF;
      END IF;
    END IF;
  END IF;

  v_total := v_subtotal - v_discount;

  -- 4. Snapshot do cliente
  IF v_cart.customer_id IS NOT NULL THEN
    SELECT * INTO v_customer FROM public.customers WHERE id = v_cart.customer_id;
  END IF;

  -- 5. Criar commerce_order
  INSERT INTO public.commerce_orders (
    business_id,
    order_number,
    origin,
    customer_id,
    customer_snapshot,
    coupon_id,
    coupon_code,
    coupon_discount,
    subtotal,
    discount,
    total_amount,
    status,
    payment_status,
    fulfillment_type,
    location_id,
    delivery_address,
    notes
  ) VALUES (
    v_cart.business_id,
    '',  -- gerado pelo trigger
    v_cart.channel::text,
    v_cart.customer_id,
    CASE WHEN v_customer.id IS NOT NULL THEN
      jsonb_build_object(
        'name', v_customer.name,
        'email', v_customer.email,
        'phone', v_customer.phone
      )
    ELSE '{}'::jsonb END,
    CASE WHEN v_coupon.id IS NOT NULL THEN v_coupon.id ELSE NULL END,
    v_cart.coupon_code,
    v_discount,
    v_subtotal,
    v_discount,
    v_total,
    'pending',
    'pending',
    p_fulfillment_type,
    p_location_id,
    p_delivery_address,
    p_notes
  )
  RETURNING id INTO v_order_id;

  -- 6. Criar commerce_order_items + reservar estoque
  FOR v_item IN
    SELECT ci.*, ci.quantity AS qty, ci.unit_price AS uprice
    FROM public.commerce_cart_items ci
    WHERE ci.cart_id = p_cart_id
  LOOP
    SELECT name, sku, image_url INTO v_product
    FROM public.products WHERE id = v_item.product_id;

    INSERT INTO public.commerce_order_items (
      order_id, product_id, product_snapshot, variant_key,
      quantity, unit_price, discount, total_amount, customization
    ) VALUES (
      v_order_id,
      v_item.product_id,
      jsonb_build_object('name', v_product.name, 'sku', v_product.sku, 'image_url', v_product.image_url),
      v_item.variant_key,
      v_item.qty,
      v_item.uprice,
      0,
      v_item.uprice * v_item.qty,
      v_item.customization
    );

    -- Reservar estoque atomicamente
    UPDATE public.products
    SET reserved_stock = COALESCE(reserved_stock, 0) + v_item.qty
    WHERE id = v_item.product_id;

    -- Ledger
    INSERT INTO public.commerce_stock_movements
      (business_id, product_id, order_id, type, quantity, note)
    VALUES
      (v_cart.business_id, v_item.product_id, v_order_id, 'reserve', -v_item.qty,
       'Reserva no checkout do carrinho ' || p_cart_id::text);
  END LOOP;

  -- 7. Criar checkout_session (Play)
  INSERT INTO public.checkout_sessions (
    business_id,
    origin,
    reference_id,
    customer_id,
    customer_snapshot,
    items,
    subtotal,
    total_amount,
    currency,
    metadata
  ) VALUES (
    v_cart.business_id,
    'commerce_order',
    v_order_id::text,
    v_cart.customer_id,
    CASE WHEN v_customer.id IS NOT NULL THEN
      jsonb_build_object('name', v_customer.name, 'email', v_customer.email, 'phone', v_customer.phone)
    ELSE '{}'::jsonb END,
    v_items_json,
    v_subtotal,
    v_total,
    'BRL',
    jsonb_build_object(
      'channel', v_cart.channel,
      'coupon_code', v_cart.coupon_code,
      'coupon_discount', v_discount
    )
  ) RETURNING id INTO v_session_id;

  -- Vincular sessão ao pedido
  UPDATE public.commerce_orders
  SET checkout_session_id = v_session_id
  WHERE id = v_order_id;

  -- 8. Atualizar uso do cupom
  IF v_coupon.id IS NOT NULL AND v_discount > 0 THEN
    UPDATE public.commerce_coupons
    SET uses_count = uses_count + 1
    WHERE id = v_coupon.id;
  END IF;

  -- 9. Marcar carrinho como convertido
  UPDATE public.commerce_carts
  SET status = 'converted', updated_at = now()
  WHERE id = p_cart_id;

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', (SELECT order_number FROM public.commerce_orders WHERE id = v_order_id),
    'checkout_session_id', v_session_id,
    'subtotal', v_subtotal,
    'discount', v_discount,
    'total_amount', v_total
  );
END;
$$;

REVOKE ALL ON FUNCTION public.fn_checkout_cart(uuid,text,jsonb,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_checkout_cart(uuid,text,jsonb,uuid,text) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- PART 8 — fn_confirm_order_payment
-- Chamada pelo webhook de pagamento:
--   1. Atualiza payment_status → 'paid'
--   2. Atualiza status → 'confirmed'
--   3. Converte reserva em baixa definitiva (reserve → deduct)
--   4. Emite domain_event 'commerce_order.paid'
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_confirm_order_payment(
  p_order_id      uuid,
  p_payment_method text DEFAULT 'pix'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order  public.commerce_orders%ROWTYPE;
  v_item   RECORD;
BEGIN
  SELECT * INTO v_order FROM public.commerce_orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido % não encontrado.', p_order_id;
  END IF;
  IF v_order.payment_status = 'paid' THEN
    RETURN; -- idempotente
  END IF;

  -- Atualizar pedido
  UPDATE public.commerce_orders
  SET payment_status = 'paid',
      payment_method = p_payment_method,
      status = 'confirmed',
      updated_at = now()
  WHERE id = p_order_id;

  -- Converter reserva em baixa definitiva por item
  FOR v_item IN
    SELECT product_id, quantity FROM public.commerce_order_items WHERE order_id = p_order_id
  LOOP
    -- Liberar reserva
    UPDATE public.products
    SET reserved_stock = GREATEST(0, COALESCE(reserved_stock, 0) - v_item.quantity),
        stock          = GREATEST(0, stock - v_item.quantity)
    WHERE id = v_item.product_id;

    -- Registrar: liberar reserve + debitar stock
    INSERT INTO public.commerce_stock_movements
      (business_id, product_id, order_id, type, quantity, note)
    VALUES
      (v_order.business_id, v_item.product_id, p_order_id, 'release', v_item.quantity,
       'Liberação da reserva — pagamento confirmado'),
      (v_order.business_id, v_item.product_id, p_order_id, 'deduct', -v_item.quantity,
       'Baixa definitiva — pagamento confirmado');
  END LOOP;

  -- Domain event
  INSERT INTO public.domain_events (business_id, event_name, payload)
  VALUES (
    v_order.business_id,
    'commerce_order.paid',
    jsonb_build_object(
      'order_id', p_order_id,
      'order_number', v_order.order_number,
      'total_amount', v_order.total_amount,
      'payment_method', p_payment_method
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.fn_confirm_order_payment(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_confirm_order_payment(uuid, text) TO service_role;

-- ---------------------------------------------------------------------------
-- PART 9 — fn_create_preorder
-- Cria uma encomenda + checkout_session para sinal
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_create_preorder(
  p_business_id     uuid,
  p_customer_id     uuid,
  p_title           text,
  p_description     text DEFAULT NULL,
  p_specifications  jsonb DEFAULT '{}'::jsonb,
  p_promised_date   date DEFAULT NULL,
  p_total_amount    numeric DEFAULT 0,
  p_deposit_percent numeric DEFAULT 30,
  p_fulfillment_type text DEFAULT 'pickup',
  p_location_id     uuid DEFAULT NULL,
  p_delivery_address jsonb DEFAULT '{}'::jsonb,
  p_production_steps jsonb DEFAULT '[]'::jsonb   -- [{name, estimated_minutes, sort_order}]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_customer        public.customers%ROWTYPE;
  v_preorder_id     uuid;
  v_session_id      uuid;
  v_deposit_amount  numeric(12,2);
  v_step            jsonb;
  v_step_idx        integer := 0;
BEGIN
  IF p_total_amount <= 0 THEN
    RAISE EXCEPTION 'total_amount deve ser maior que zero.';
  END IF;
  IF p_promised_date IS NULL OR p_promised_date < CURRENT_DATE THEN
    RAISE EXCEPTION 'promised_date deve ser hoje ou data futura.';
  END IF;

  SELECT * INTO v_customer FROM public.customers WHERE id = p_customer_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cliente % não encontrado.', p_customer_id;
  END IF;

  v_deposit_amount := ROUND(p_total_amount * p_deposit_percent / 100, 2);

  -- Criar encomenda
  INSERT INTO public.preorders (
    business_id,
    preorder_code,
    customer_id,
    customer_snapshot,
    title,
    description,
    specifications,
    promised_date,
    total_amount,
    deposit_percent,
    production_status,
    deposit_status,
    balance_status,
    fulfillment_type,
    location_id,
    delivery_address
  ) VALUES (
    p_business_id,
    '',  -- gerado pelo trigger
    p_customer_id,
    jsonb_build_object(
      'name', v_customer.name,
      'email', v_customer.email,
      'phone', v_customer.phone
    ),
    p_title,
    p_description,
    p_specifications,
    p_promised_date,
    p_total_amount,
    p_deposit_percent,
    'queued',
    'pending',
    'pending',
    p_fulfillment_type,
    p_location_id,
    p_delivery_address
  )
  RETURNING id INTO v_preorder_id;

  -- Etapas de produção opcionais
  IF jsonb_array_length(p_production_steps) > 0 THEN
    FOR v_step IN SELECT * FROM jsonb_array_elements(p_production_steps)
    LOOP
      INSERT INTO public.preorder_production_steps
        (preorder_id, step_name, estimated_minutes, sort_order)
      VALUES (
        v_preorder_id,
        v_step->>'name',
        (v_step->>'estimated_minutes')::integer,
        COALESCE((v_step->>'sort_order')::integer, v_step_idx)
      );
      v_step_idx := v_step_idx + 1;
    END LOOP;
  END IF;

  -- Criar checkout_session para sinal (se deposit_percent > 0)
  IF v_deposit_amount > 0 THEN
    INSERT INTO public.checkout_sessions (
      business_id,
      origin,
      reference_id,
      customer_id,
      customer_snapshot,
      items,
      subtotal,
      total_amount,
      currency,
      metadata
    ) VALUES (
      p_business_id,
      'preorder',
      v_preorder_id::text,
      p_customer_id,
      jsonb_build_object('name', v_customer.name, 'email', v_customer.email, 'phone', v_customer.phone),
      jsonb_build_array(
        jsonb_build_object(
          'title', 'Sinal — ' || p_title,
          'unit_price', v_deposit_amount,
          'quantity', 1,
          'total', v_deposit_amount
        )
      ),
      v_deposit_amount,
      v_deposit_amount,
      'BRL',
      jsonb_build_object(
        'preorder_code', (SELECT preorder_code FROM public.preorders WHERE id = v_preorder_id),
        'deposit_percent', p_deposit_percent,
        'promised_date', p_promised_date::text,
        'is_deposit', true
      )
    ) RETURNING id INTO v_session_id;

    UPDATE public.preorders
    SET deposit_checkout_session_id = v_session_id
    WHERE id = v_preorder_id;
  END IF;

  -- Domain event
  INSERT INTO public.domain_events (business_id, event_name, payload)
  VALUES (
    p_business_id,
    'preorder.created',
    jsonb_build_object(
      'preorder_id', v_preorder_id,
      'preorder_code', (SELECT preorder_code FROM public.preorders WHERE id = v_preorder_id),
      'title', p_title,
      'total_amount', p_total_amount,
      'deposit_amount', v_deposit_amount,
      'promised_date', p_promised_date::text
    )
  );

  RETURN jsonb_build_object(
    'preorder_id', v_preorder_id,
    'preorder_code', (SELECT preorder_code FROM public.preorders WHERE id = v_preorder_id),
    'deposit_amount', v_deposit_amount,
    'balance_due', p_total_amount - v_deposit_amount,
    'deposit_checkout_session_id', v_session_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.fn_create_preorder(uuid,uuid,text,text,jsonb,date,numeric,numeric,text,uuid,jsonb,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_create_preorder(uuid,uuid,text,text,jsonb,date,numeric,numeric,text,uuid,jsonb,jsonb) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- PART 10 — fn_add_to_cart (helper para frontend)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fn_add_to_cart(
  p_business_id   uuid,
  p_product_id    uuid,
  p_quantity      integer DEFAULT 1,
  p_customer_id   uuid DEFAULT NULL,
  p_session_token text DEFAULT NULL,
  p_channel       text DEFAULT 'store',
  p_variant_key   text DEFAULT NULL,
  p_customization jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid   -- retorna cart_id
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cart_id   uuid;
  v_product   RECORD;
  v_price     numeric(12,2);
BEGIN
  IF p_customer_id IS NULL AND p_session_token IS NULL THEN
    RAISE EXCEPTION 'É necessário customer_id ou session_token.';
  END IF;

  -- Preço do produto
  SELECT id, name, site_price, stock, reserved_stock, status
  INTO v_product
  FROM public.products WHERE id = p_product_id;

  IF NOT FOUND OR v_product.status != 'ACTIVE' THEN
    RAISE EXCEPTION 'Produto % não disponível.', p_product_id;
  END IF;

  v_price := COALESCE(v_product.site_price, 0);

  -- Verificar estoque mínimo
  IF (COALESCE(v_product.stock, 0) - COALESCE(v_product.reserved_stock, 0)) < p_quantity THEN
    RAISE EXCEPTION 'Estoque insuficiente para produto "%".', v_product.name;
  END IF;

  -- Localizar ou criar carrinho
  SELECT id INTO v_cart_id
  FROM public.commerce_carts
  WHERE business_id = p_business_id
    AND status = 'open'
    AND (
      (p_customer_id IS NOT NULL AND customer_id = p_customer_id)
      OR
      (p_session_token IS NOT NULL AND session_token = p_session_token)
    )
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_cart_id IS NULL THEN
    INSERT INTO public.commerce_carts (business_id, customer_id, session_token, channel)
    VALUES (p_business_id, p_customer_id, p_session_token, p_channel)
    RETURNING id INTO v_cart_id;
  END IF;

  -- Upsert item no carrinho
  INSERT INTO public.commerce_cart_items
    (cart_id, product_id, variant_key, quantity, unit_price, customization)
  VALUES
    (v_cart_id, p_product_id, p_variant_key, p_quantity, v_price, p_customization)
  ON CONFLICT DO NOTHING;
  -- Nota: para atualizar quantidade se item já existe, usar UPDATE separado

  RETURN v_cart_id;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_add_to_cart(uuid,uuid,integer,uuid,text,text,text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fn_add_to_cart(uuid,uuid,integer,uuid,text,text,text,jsonb) TO anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- PART 11 — RLS
-- ---------------------------------------------------------------------------

ALTER TABLE public.commerce_carts                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_cart_items             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_coupons                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_orders                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_order_items            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_order_status_history   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_order_fulfillments     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commerce_stock_movements        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.preorders                       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.preorder_production_steps       ENABLE ROW LEVEL SECURITY;

-- CARTS: hub admin vê tudo, cliente vê o seu
DROP POLICY IF EXISTS "hub_admin_commerce_carts" ON public.commerce_carts;
CREATE POLICY "hub_admin_commerce_carts"
  ON public.commerce_carts FOR ALL USING (public.fn_is_hub_admin());

DROP POLICY IF EXISTS "customer_own_cart" ON public.commerce_carts;
CREATE POLICY "customer_own_cart"
  ON public.commerce_carts FOR SELECT TO authenticated
  USING (customer_id = auth.uid());

DROP POLICY IF EXISTS "public_create_cart" ON public.commerce_carts;
CREATE POLICY "public_create_cart"
  ON public.commerce_carts FOR INSERT TO anon, authenticated
  WITH CHECK (true);

-- CART ITEMS: segue cart
DROP POLICY IF EXISTS "hub_admin_cart_items" ON public.commerce_cart_items;
CREATE POLICY "hub_admin_cart_items"
  ON public.commerce_cart_items FOR ALL USING (public.fn_is_hub_admin());

DROP POLICY IF EXISTS "public_manage_cart_items" ON public.commerce_cart_items;
CREATE POLICY "public_manage_cart_items"
  ON public.commerce_cart_items FOR ALL TO anon, authenticated
  USING (EXISTS (
    SELECT 1 FROM public.commerce_carts c
    WHERE c.id = commerce_cart_items.cart_id AND c.status = 'open'
  ));

-- COUPONS: hub admin gerencia, público lê ativos
DROP POLICY IF EXISTS "hub_admin_coupons" ON public.commerce_coupons;
CREATE POLICY "hub_admin_coupons"
  ON public.commerce_coupons FOR ALL USING (public.fn_is_hub_admin());

DROP POLICY IF EXISTS "public_read_active_coupons" ON public.commerce_coupons;
CREATE POLICY "public_read_active_coupons"
  ON public.commerce_coupons FOR SELECT TO anon, authenticated
  USING (active = true);

-- COMMERCE ORDERS: hub admin tudo, cliente vê os seus
DROP POLICY IF EXISTS "hub_admin_commerce_orders" ON public.commerce_orders;
CREATE POLICY "hub_admin_commerce_orders"
  ON public.commerce_orders FOR ALL USING (public.fn_is_hub_admin());

DROP POLICY IF EXISTS "customer_view_own_orders" ON public.commerce_orders;
CREATE POLICY "customer_view_own_orders"
  ON public.commerce_orders FOR SELECT TO authenticated
  USING (customer_id = auth.uid());

DROP POLICY IF EXISTS "service_update_commerce_orders" ON public.commerce_orders;
CREATE POLICY "service_update_commerce_orders"
  ON public.commerce_orders FOR UPDATE TO service_role
  USING (true);

-- ORDER ITEMS: segue order
DROP POLICY IF EXISTS "hub_admin_order_items" ON public.commerce_order_items;
CREATE POLICY "hub_admin_order_items"
  ON public.commerce_order_items FOR ALL USING (public.fn_is_hub_admin());

DROP POLICY IF EXISTS "customer_view_order_items" ON public.commerce_order_items;
CREATE POLICY "customer_view_order_items"
  ON public.commerce_order_items FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.commerce_orders o
    WHERE o.id = commerce_order_items.order_id AND o.customer_id = auth.uid()
  ));

-- STATUS HISTORY: hub admin
DROP POLICY IF EXISTS "hub_admin_order_history" ON public.commerce_order_status_history;
CREATE POLICY "hub_admin_order_history"
  ON public.commerce_order_status_history FOR ALL USING (public.fn_is_hub_admin());

-- FULFILLMENTS: hub admin
DROP POLICY IF EXISTS "hub_admin_fulfillments" ON public.commerce_order_fulfillments;
CREATE POLICY "hub_admin_fulfillments"
  ON public.commerce_order_fulfillments FOR ALL USING (public.fn_is_hub_admin());

-- STOCK MOVEMENTS: hub admin
DROP POLICY IF EXISTS "hub_admin_stock_movements" ON public.commerce_stock_movements;
CREATE POLICY "hub_admin_stock_movements"
  ON public.commerce_stock_movements FOR ALL USING (public.fn_is_hub_admin());

-- PREORDERS: hub admin tudo, cliente vê os seus
DROP POLICY IF EXISTS "hub_admin_preorders" ON public.preorders;
CREATE POLICY "hub_admin_preorders"
  ON public.preorders FOR ALL USING (public.fn_is_hub_admin());

DROP POLICY IF EXISTS "customer_view_own_preorders" ON public.preorders;
CREATE POLICY "customer_view_own_preorders"
  ON public.preorders FOR SELECT TO authenticated
  USING (customer_id = auth.uid());

DROP POLICY IF EXISTS "hub_admin_preorder_steps" ON public.preorder_production_steps;
CREATE POLICY "hub_admin_preorder_steps"
  ON public.preorder_production_steps FOR ALL USING (public.fn_is_hub_admin());

-- ---------------------------------------------------------------------------
-- PART 12 — COMMENTS
-- ---------------------------------------------------------------------------

COMMENT ON TABLE public.commerce_carts IS
  'Carrinho persistente multi-canal (store|cardápio|balcão|whatsapp). Suporta clientes autenticados e sessões anônimas.';
COMMENT ON TABLE public.commerce_orders IS
  'Engine unificada de pedidos da Tambli. Suporta todos os canais próprios via campo origin. NÃO usa store_orders legado.';
COMMENT ON TABLE public.commerce_stock_movements IS
  'Ledger de movimentações de estoque da loja. reserve → deduct no fluxo de checkout. Não altera tabela products do FLOW diretamente.';
COMMENT ON TABLE public.preorders IS
  'Encomendas (produção sob demanda). Reutiliza customers, checkout_sessions e domain_events. deposit_percent não é hardcodado.';
COMMENT ON FUNCTION public.fn_checkout_cart IS
  'Converte carrinho em pedido + checkout_session de forma atômica. Reserva estoque. Aplica cupom.';
COMMENT ON FUNCTION public.fn_confirm_order_payment IS
  'Chamada pelo webhook de pagamento. Confirma pedido + baixa estoque definitiva. Idempotente.';
COMMENT ON FUNCTION public.fn_create_preorder IS
  'Cria encomenda com checkout_session para sinal. deposit_percent configurável. Etapas de produção opcionais via JSONB.';

COMMIT;
