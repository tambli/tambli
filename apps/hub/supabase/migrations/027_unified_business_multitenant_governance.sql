-- ==============================================================================
-- TAMBLI: MIGRATION UNIFICADA — MULTI-TENANCY, MÓDULOS, GOVERNANÇA E AUDITORIA
-- Execute este script no SQL Editor do Supabase.
-- IMPORTANTE: DESATIVE A TRADUÇÃO DO GOOGLE CHROME NESTA ABA ANTES DE EXECUTAR!
-- ==============================================================================

-- 1. TABELA DE EMPRESAS / NEGÓCIOS (businesses)
CREATE TABLE IF NOT EXISTS public.businesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legal_name TEXT NOT NULL,
  trade_name TEXT NOT NULL,
  document TEXT, -- CNPJ ou CPF
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending', 'suspended', 'blocked')),
  kyc_status TEXT NOT NULL DEFAULT 'unverified' CHECK (kyc_status IN ('unverified', 'pending', 'verified', 'rejected')),
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. TABELA DE MEMBROS E PAPÉIS NA EMPRESA (business_members)
CREATE TABLE IF NOT EXISTS public.business_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'staff' CHECK (role IN ('owner', 'manager', 'staff')),
  permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_business_member UNIQUE (business_id, user_id)
);

-- 3. TABELA DE CAPACIDADES ATUAIS DO NEGÓCIO (business_modules)
CREATE TABLE IF NOT EXISTS public.business_modules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  module_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'pending', 'active', 'suspended', 'blocked')),
  activation_policy TEXT NOT NULL DEFAULT 'self_service' CHECK (activation_policy IN ('self_service', 'eligibility', 'approval', 'internal_only')),
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'conditional', 'hidden', 'internal')),
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  pending_requirements JSONB NOT NULL DEFAULT '[]'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  requested_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES auth.users(id),
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_business_module UNIQUE (business_id, module_key)
);

-- Índices defensivos
CREATE INDEX IF NOT EXISTS idx_business_members_user ON public.business_members(user_id);
CREATE INDEX IF NOT EXISTS idx_business_members_business ON public.business_members(business_id);
CREATE INDEX IF NOT EXISTS idx_business_modules_business ON public.business_modules(business_id);
CREATE INDEX IF NOT EXISTS idx_business_modules_key ON public.business_modules(module_key);
CREATE INDEX IF NOT EXISTS idx_business_modules_status ON public.business_modules(status);

-- 4. TABELA DE SOLICITAÇÕES E HISTÓRICO DE ANÁLISES (business_module_requests)
CREATE TABLE IF NOT EXISTS public.business_module_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  module_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  requirements_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  requested_by UUID REFERENCES auth.users(id),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES auth.users(id),
  decision_reason TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bmr_business ON public.business_module_requests(business_id);
CREATE INDEX IF NOT EXISTS idx_bmr_status ON public.business_module_requests(status);
CREATE INDEX IF NOT EXISTS idx_bmr_module ON public.business_module_requests(module_key);
CREATE INDEX IF NOT EXISTS idx_bmr_requested_at ON public.business_module_requests(requested_at DESC);

-- 5. TABELA DE AUDITORIA TRANSACIONAL (audit_logs)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id),
  actor_id UUID REFERENCES auth.users(id),
  action TEXT NOT NULL,
  module TEXT NOT NULL DEFAULT 'governance',
  target_id TEXT,
  target_name TEXT,
  entity TEXT,
  entity_id TEXT,
  old_data JSONB,
  new_data JSONB,
  details JSONB,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Compatibilização incremental caso a tabela já existisse no banco com schema legado
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS actor_id UUID REFERENCES auth.users(id);
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id);
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS module TEXT DEFAULT 'governance';
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS target_id TEXT;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS target_name TEXT;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS entity TEXT;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS entity_id TEXT;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS old_data JSONB;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS new_data JSONB;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS details JSONB;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_audit_entity ON public.audit_logs(entity, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON public.audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_created_at ON public.audit_logs(created_at DESC);

-- 6. FUNÇÃO DE SUPORTE: VERIFICAÇÃO RBAC DE PERMISSÃO DO HUB (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.fn_has_hub_permission(p_user_id UUID, p_permission_code TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
  v_is_master BOOLEAN := false;
  v_has_grant BOOLEAN := false;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN false;
  END IF;

  -- 1. Verifica se é superusuário MASTER
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_user_id
      AND (role = 'MASTER' OR is_master = true)
  ) INTO v_is_master;

  IF v_is_master THEN
    RETURN true;
  END IF;

  -- 2. Se não for MASTER, consulta a tabela de permissões granulares
  IF EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_name = 'user_permissions'
  ) THEN
    SELECT EXISTS (
      SELECT 1 FROM public.user_permissions
      WHERE user_id = p_user_id
        AND permission_code = p_permission_code
        AND granted = true
    ) INTO v_has_grant;
    
    RETURN v_has_grant;
  END IF;

  RETURN false;
END;
$$;

-- 7. FUNÇÃO DE SUPORTE DE MEMBROS E ADMINS DE EMPRESA
CREATE OR REPLACE FUNCTION public.fn_is_business_member(p_business_id UUID, p_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.business_members
    WHERE business_id = p_business_id
      AND user_id = p_user_id
      AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.fn_is_business_admin(p_business_id UUID, p_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.business_members
    WHERE business_id = p_business_id
      AND user_id = p_user_id
      AND is_active = true
      AND role IN ('owner', 'manager')
  );
$$;

-- 8. RPC ATÔMICA: MODERAÇÃO DE SOLICITAÇÃO DE MÓDULO (fn_govern_module_request)
CREATE OR REPLACE FUNCTION public.fn_govern_module_request(
  p_request_id UUID,
  p_decision TEXT,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req RECORD;
  v_caller UUID := auth.uid();
  v_new_req_status TEXT;
BEGIN
  -- A. Autorização: exige permissão 'modules.review' (ou MASTER)
  IF NOT public.fn_has_hub_permission(v_caller, 'modules.review') THEN
    RAISE EXCEPTION 'Acesso negado: você não possui permissão (modules.review) para moderar solicitações.';
  END IF;

  -- B. Valida decisão
  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Decisão inválida: deve ser approved ou rejected.';
  END IF;

  -- C. Valida justificativa obrigatória
  IF p_reason IS NULL OR trim(p_reason) = '' THEN
    RAISE EXCEPTION 'Justificativa é obrigatória para registrar a decisão de moderação.';
  END IF;

  -- D. Localiza solicitação
  SELECT * INTO v_req
  FROM public.business_module_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Solicitação não encontrada.';
  END IF;

  IF v_req.status != 'pending' THEN
    RAISE EXCEPTION 'Esta solicitação já foi finalizada com status %.', v_req.status;
  END IF;

  -- E. Atualiza status da solicitação
  v_new_req_status := p_decision;

  UPDATE public.business_module_requests
  SET
    status = v_new_req_status,
    decision_reason = p_reason,
    reviewed_at = NOW(),
    reviewed_by = v_caller,
    updated_at = NOW()
  WHERE id = p_request_id;

  -- F. Atualiza capacidade atual em business_modules
  IF p_decision = 'approved' THEN
    INSERT INTO public.business_modules (
      business_id,
      module_key,
      status,
      reviewed_at,
      reviewed_by,
      updated_at
    )
    VALUES (
      v_req.business_id,
      v_req.module_key,
      'active',
      NOW(),
      v_caller,
      NOW()
    )
    ON CONFLICT (business_id, module_key)
    DO UPDATE SET
      status = 'active',
      reviewed_at = NOW(),
      reviewed_by = v_caller,
      rejection_reason = NULL,
      updated_at = NOW();
  ELSE
    -- REJEIÇÃO PRESERVA O ESTADO OPERACIONAL ANTERIOR
    UPDATE public.business_modules
    SET
      rejection_reason = p_reason,
      reviewed_at = NOW(),
      reviewed_by = v_caller,
      updated_at = NOW()
    WHERE business_id = v_req.business_id
      AND module_key = v_req.module_key;
  END IF;

  -- G. Auditoria transacional
  INSERT INTO public.audit_logs (
    user_id,
    actor_id,
    action,
    module,
    entity,
    entity_id,
    target_id,
    target_name,
    old_data,
    new_data,
    details,
    metadata
  ) VALUES (
    v_caller,
    v_caller,
    'module_request.' || p_decision,
    'governance',
    'business_module_requests',
    p_request_id::text,
    p_request_id::text,
    v_req.module_key,
    jsonb_build_object('status', v_req.status, 'module_key', v_req.module_key),
    jsonb_build_object('status', v_new_req_status, 'decision_reason', p_reason),
    jsonb_build_object('decision', p_decision, 'reason', p_reason),
    jsonb_build_object('business_id', v_req.business_id, 'module_key', v_req.module_key)
  );

  RETURN jsonb_build_object(
    'success', true,
    'request_id', p_request_id,
    'decision', p_decision,
    'business_id', v_req.business_id,
    'module_key', v_req.module_key
  );
END;
$$;

-- 9. RPC ATÔMICA: ALTERAÇÃO DE STATUS DA EMPRESA (fn_set_business_status)
CREATE OR REPLACE FUNCTION public.fn_set_business_status(
  p_business_id UUID,
  p_new_status TEXT,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_biz RECORD;
  v_caller UUID := auth.uid();
BEGIN
  IF NOT public.fn_has_hub_permission(v_caller, 'businesses.status_manage') THEN
    RAISE EXCEPTION 'Acesso negado: permissão (businesses.status_manage) necessária.';
  END IF;

  IF p_new_status NOT IN ('active', 'suspended', 'blocked') THEN
    RAISE EXCEPTION 'Status inválido.';
  END IF;

  IF p_reason IS NULL OR trim(p_reason) = '' THEN
    RAISE EXCEPTION 'Motivo da alteração de status da empresa é obrigatório.';
  END IF;

  SELECT * INTO v_biz
  FROM public.businesses
  WHERE id = p_business_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Empresa não encontrada.';
  END IF;

  UPDATE public.businesses
  SET status = p_new_status, updated_at = NOW()
  WHERE id = p_business_id;

  INSERT INTO public.audit_logs (
    user_id,
    actor_id,
    action,
    module,
    entity,
    entity_id,
    target_id,
    target_name,
    old_data,
    new_data,
    details,
    metadata
  ) VALUES (
    v_caller,
    v_caller,
    'business.status_change',
    'governance',
    'businesses',
    p_business_id::text,
    p_business_id::text,
    v_biz.trade_name,
    jsonb_build_object('status', v_biz.status),
    jsonb_build_object('status', p_new_status, 'reason', p_reason),
    jsonb_build_object('status', p_new_status, 'reason', p_reason),
    jsonb_build_object('legal_name', v_biz.legal_name, 'trade_name', v_biz.trade_name)
  );

  RETURN jsonb_build_object(
    'success', true,
    'business_id', p_business_id,
    'old_status', v_biz.status,
    'new_status', p_new_status
  );
END;
$$;

-- 10. RPC ATÔMICA: ALTERAÇÃO MANUAL DE CAPACIDADE DE MÓDULO (fn_set_business_module_status)
CREATE OR REPLACE FUNCTION public.fn_set_business_module_status(
  p_business_id UUID,
  p_module_key TEXT,
  p_new_status TEXT,
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller UUID := auth.uid();
  v_required_perm TEXT;
  v_old_status TEXT := 'available';
BEGIN
  IF p_new_status = 'active' THEN
    v_required_perm := 'modules.grant';
  ELSIF p_new_status = 'suspended' THEN
    v_required_perm := 'modules.suspend';
  ELSIF p_new_status = 'blocked' THEN
    v_required_perm := 'modules.block';
  ELSE
    RAISE EXCEPTION 'Status operacional inválido para intervenção direta.';
  END IF;

  IF NOT public.fn_has_hub_permission(v_caller, v_required_perm) THEN
    RAISE EXCEPTION 'Acesso negado: permissão (%) requerida.', v_required_perm;
  END IF;

  IF p_reason IS NULL OR trim(p_reason) = '' THEN
    RAISE EXCEPTION 'Motivo da alteração de capacidade é obrigatório.';
  END IF;

  SELECT status INTO v_old_status
  FROM public.business_modules
  WHERE business_id = p_business_id AND module_key = p_module_key;

  INSERT INTO public.business_modules (
    business_id, module_key, status, reviewed_at, reviewed_by, updated_at
  ) VALUES (
    p_business_id, p_module_key, p_new_status, NOW(), v_caller, NOW()
  )
  ON CONFLICT (business_id, module_key)
  DO UPDATE SET
    status = p_new_status,
    reviewed_at = NOW(),
    reviewed_by = v_caller,
    updated_at = NOW();

  INSERT INTO public.audit_logs (
    user_id,
    actor_id,
    action,
    module,
    entity,
    entity_id,
    target_id,
    target_name,
    old_data,
    new_data,
    details,
    metadata
  ) VALUES (
    v_caller,
    v_caller,
    'module.direct_' || p_new_status,
    'governance',
    'business_modules',
    p_business_id::text || ':' || p_module_key,
    p_business_id::text,
    p_module_key,
    jsonb_build_object('status', COALESCE(v_old_status, 'none')),
    jsonb_build_object('status', p_new_status, 'reason', p_reason),
    jsonb_build_object('status', p_new_status, 'reason', p_reason),
    jsonb_build_object('business_id', p_business_id, 'module_key', p_module_key)
  );

  RETURN jsonb_build_object(
    'success', true,
    'business_id', p_business_id,
    'module_key', p_module_key,
    'new_status', p_new_status
  );
END;
$$;

-- 11. ROW LEVEL SECURITY (RLS)
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_module_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- POLICIES: businesses
DROP POLICY IF EXISTS "businesses_select" ON public.businesses;
CREATE POLICY "businesses_select" ON public.businesses
  FOR SELECT TO authenticated
  USING (
    public.fn_is_business_member(id, auth.uid())
    OR public.fn_has_hub_permission(auth.uid(), 'businesses.view')
  );

DROP POLICY IF EXISTS "businesses_update" ON public.businesses;
CREATE POLICY "businesses_update" ON public.businesses
  FOR UPDATE TO authenticated
  USING (
    public.fn_is_business_admin(id, auth.uid())
    OR public.fn_has_hub_permission(auth.uid(), 'businesses.edit')
  )
  WITH CHECK (
    public.fn_is_business_admin(id, auth.uid())
    OR public.fn_has_hub_permission(auth.uid(), 'businesses.edit')
  );

-- POLICIES: business_members
DROP POLICY IF EXISTS "members_select" ON public.business_members;
CREATE POLICY "members_select" ON public.business_members
  FOR SELECT TO authenticated
  USING (
    public.fn_is_business_member(business_id, auth.uid())
    OR public.fn_has_hub_permission(auth.uid(), 'businesses.view')
  );

DROP POLICY IF EXISTS "members_manage" ON public.business_members;
CREATE POLICY "members_manage" ON public.business_members
  FOR ALL TO authenticated
  USING (
    public.fn_is_business_admin(business_id, auth.uid())
    OR public.fn_has_hub_permission(auth.uid(), 'businesses.edit')
  )
  WITH CHECK (
    public.fn_is_business_admin(business_id, auth.uid())
    OR public.fn_has_hub_permission(auth.uid(), 'businesses.edit')
  );

-- POLICIES: business_modules
DROP POLICY IF EXISTS "modules_select" ON public.business_modules;
CREATE POLICY "modules_select" ON public.business_modules
  FOR SELECT TO authenticated
  USING (
    public.fn_is_business_member(business_id, auth.uid())
    OR public.fn_has_hub_permission(auth.uid(), 'modules.view')
  );

-- POLICIES: business_module_requests
DROP POLICY IF EXISTS "bmr_select" ON public.business_module_requests;
CREATE POLICY "bmr_select" ON public.business_module_requests
  FOR SELECT TO authenticated
  USING (
    public.fn_is_business_member(business_id, auth.uid())
    OR public.fn_has_hub_permission(auth.uid(), 'modules.view')
  );

DROP POLICY IF EXISTS "bmr_insert_member" ON public.business_module_requests;
CREATE POLICY "bmr_insert_member" ON public.business_module_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    public.fn_is_business_member(business_id, auth.uid())
  );

-- POLICIES: audit_logs
DROP POLICY IF EXISTS "audit_select_hub" ON public.audit_logs;
CREATE POLICY "audit_select_hub" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (
    public.fn_has_hub_permission(auth.uid(), 'modules.view')
    OR public.fn_has_hub_permission(auth.uid(), 'businesses.view')
  );
