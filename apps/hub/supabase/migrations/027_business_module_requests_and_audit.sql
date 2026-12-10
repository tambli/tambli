-- ==============================================================================
-- TAMBLI MIGRATION 027: Moderação Atômica, Histórico de Solicitações & RBAC Seguro
-- 100% Incremental e Compatível com o Schema Existente
-- ==============================================================================

-- 1. GARANTIA DEFENSIVA DA CONSTRAINT UNIQUE EM business_modules
DO $$
BEGIN
  -- Só executa se a tabela business_modules já existir
  IF EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_name = 'business_modules'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'uq_business_module'
    ) THEN
      -- Executa via dynamic SQL para evitar erro de compilação 42P01
      EXECUTE '
        DELETE FROM public.business_modules a
        USING public.business_modules b
        WHERE a.id < b.id
          AND a.business_id = b.business_id
          AND a.module_key = b.module_key;
        
        ALTER TABLE public.business_modules
          ADD CONSTRAINT uq_business_module UNIQUE (business_id, module_key);
      ';
    END IF;
  END IF;
END $$;

-- 2. TABELA DE SOLICITAÇÕES E HISTÓRICO DE ANÁLISES (business_module_requests)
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

-- Índices de performance
CREATE INDEX IF NOT EXISTS idx_bmr_business ON public.business_module_requests(business_id);
CREATE INDEX IF NOT EXISTS idx_bmr_status ON public.business_module_requests(status);
CREATE INDEX IF NOT EXISTS idx_bmr_module ON public.business_module_requests(module_key);
CREATE INDEX IF NOT EXISTS idx_bmr_requested_at ON public.business_module_requests(requested_at DESC);

-- 3. FUNÇÃO DE VERIFICAÇÃO GRANULAR DE PERMISSÕES NO BANCO (RBAC REAL)
CREATE OR REPLACE FUNCTION public.fn_has_hub_permission(p_user_id UUID, p_permission_code TEXT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  -- 1. MASTER possui acesso total por definição de superusuário do ecossistema
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_user_id AND (role = 'MASTER' OR is_master = true)
  )
  -- 2. Qualquer outro perfil (incluindo ADMIN) DEVE possuir a permissão concedida explicitamente no banco
  OR EXISTS (
    SELECT 1 FROM public.user_permissions
    WHERE user_id = p_user_id
      AND permission_code = p_permission_code
      AND granted = true
  );
$$;

-- 4. POLÍTICAS RLS PARA business_module_requests
ALTER TABLE public.business_module_requests ENABLE ROW LEVEL SECURITY;

-- Leitura: Lojista vê suas próprias solicitações; operador do HUB vê se tiver 'modules.view'
DROP POLICY IF EXISTS "bmr_select_policy" ON public.business_module_requests;
CREATE POLICY "bmr_select_policy" ON public.business_module_requests
  FOR SELECT TO authenticated
  USING (
    public.fn_is_business_member(business_id, auth.uid())
    OR public.fn_has_hub_permission(auth.uid(), 'modules.view')
  );

-- Criação: Lojista (admin da empresa) pode criar solicitações
DROP POLICY IF EXISTS "bmr_insert_policy" ON public.business_module_requests;
CREATE POLICY "bmr_insert_policy" ON public.business_module_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    public.fn_is_business_admin(business_id, auth.uid())
    OR public.fn_has_hub_permission(auth.uid(), 'modules.grant')
  );

-- Bloqueio de UPDATE direto na tabela: Mutações de aprovação/rejeição ocorrem exclusivamente via RPC transacional!
DROP POLICY IF EXISTS "bmr_update_block_policy" ON public.business_module_requests;
CREATE POLICY "bmr_update_block_policy" ON public.business_module_requests
  FOR UPDATE TO authenticated
  USING (false);

-- 5. FUNÇÕES TRANSACIONAIS ATÔMICAS (RPC)

-- A. Moderação Atômica de Solicitações (Aprovar ou Rejeitar)
CREATE OR REPLACE FUNCTION public.fn_govern_module_request(
  p_request_id UUID,
  p_decision TEXT, -- 'approved' | 'rejected'
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_req RECORD;
  v_prev_status TEXT;
  v_target_status TEXT;
BEGIN
  -- 1. Validar permissão granular real no banco
  IF NOT public.fn_has_hub_permission(v_user_id, 'modules.review') THEN
    RAISE EXCEPTION 'Acesso negado: permissão modules.review requerida para moderar solicitações.';
  END IF;

  -- 2. Buscar solicitação com lock de linha (previne race conditions)
  SELECT * INTO v_req FROM public.business_module_requests
  WHERE id = p_request_id FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Solicitação não encontrada: %', p_request_id;
  END IF;

  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Esta solicitação já foi finalizada com status: %', v_req.status;
  END IF;

  -- 3. Obter status operacional atual do módulo (ou 'available' por padrão)
  SELECT status INTO v_prev_status FROM public.business_modules
  WHERE business_id = v_req.business_id AND module_key = v_req.module_key;

  IF v_prev_status IS NULL THEN
    v_prev_status := 'available';
  END IF;

  -- 4. Transição atômica respeitando a regra:
  -- APROVAÇÃO: request -> approved e módulo -> active
  -- REJEIÇÃO: request -> rejected e módulo MANTÉM estado operacional anterior
  IF p_decision = 'approved' THEN
    v_target_status := 'active';

    UPDATE public.business_module_requests
    SET status = 'approved',
        reviewed_at = NOW(),
        reviewed_by = v_user_id,
        decision_reason = p_reason,
        updated_at = NOW()
    WHERE id = p_request_id;

    INSERT INTO public.business_modules (business_id, module_key, status, updated_at)
    VALUES (v_req.business_id, v_req.module_key, 'active', NOW())
    ON CONFLICT (business_id, module_key)
    DO UPDATE SET status = 'active', updated_at = NOW();

  ELSIF p_decision = 'rejected' THEN
    IF p_reason IS NULL OR TRIM(p_reason) = '' THEN
      RAISE EXCEPTION 'O motivo da recusa é obrigatório para rejeição de solicitação.';
    END IF;

    -- O módulo PRESERVA seu status anterior intacto
    v_target_status := v_prev_status;

    UPDATE public.business_module_requests
    SET status = 'rejected',
        reviewed_at = NOW(),
        reviewed_by = v_user_id,
        decision_reason = p_reason,
        updated_at = NOW()
    WHERE id = p_request_id;

  ELSE
    RAISE EXCEPTION 'Decisão inválida: %. Permitidos apenas "approved" ou "rejected".', p_decision;
  END IF;

  -- 5. Gravação atômica no audit_logs
  INSERT INTO public.audit_logs (user_id, action, resource, entity_id, details)
  VALUES (
    v_user_id,
    'module_request.' || p_decision,
    'business_modules',
    v_req.business_id::text,
    jsonb_build_object(
      'request_id', p_request_id,
      'module_key', v_req.module_key,
      'previous_module_status', v_prev_status,
      'final_module_status', v_target_status,
      'reason', p_reason
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'request_id', p_request_id,
    'business_id', v_req.business_id,
    'module_key', v_req.module_key,
    'decision', p_decision,
    'module_status', v_target_status
  );
END;
$$;

-- B. Alteração Atômica do Status da Empresa (Ativar, Suspender, Bloquear)
CREATE OR REPLACE FUNCTION public.fn_set_business_status(
  p_business_id UUID,
  p_new_status TEXT, -- 'active' | 'suspended' | 'blocked'
  p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_biz RECORD;
  v_prev_status TEXT;
BEGIN
  IF NOT public.fn_has_hub_permission(v_user_id, 'businesses.status_manage') THEN
    RAISE EXCEPTION 'Acesso negado: permissão businesses.status_manage requerida para alterar status da empresa.';
  END IF;

  IF p_new_status NOT IN ('active', 'suspended', 'blocked') THEN
    RAISE EXCEPTION 'Status inválido: %', p_new_status;
  END IF;

  IF (p_new_status IN ('suspended', 'blocked')) AND (p_reason IS NULL OR TRIM(p_reason) = '') THEN
    RAISE EXCEPTION 'Motivo obrigatório para suspensão ou bloqueio de empresa.';
  END IF;

  SELECT * INTO v_biz FROM public.businesses
  WHERE id = p_business_id FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Empresa não encontrada: %', p_business_id;
  END IF;

  v_prev_status := v_biz.status;

  UPDATE public.businesses
  SET status = p_new_status,
      updated_at = NOW()
  WHERE id = p_business_id;

  INSERT INTO public.audit_logs (user_id, action, resource, entity_id, details)
  VALUES (
    v_user_id,
    'business.status_change',
    'businesses',
    p_business_id::text,
    jsonb_build_object(
      'trade_name', v_biz.trade_name,
      'previous_status', v_prev_status,
      'new_status', p_new_status,
      'reason', p_reason
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'business_id', p_business_id,
    'previous_status', v_prev_status,
    'new_status', p_new_status
  );
END;
$$;

-- C. Mutação Direta de Capacidade de Módulo (Conceder, Suspender, Bloquear)
CREATE OR REPLACE FUNCTION public.fn_set_business_module_status(
  p_business_id UUID,
  p_module_key TEXT,
  p_new_status TEXT, -- 'active' | 'suspended' | 'blocked' | 'available'
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_required_perm TEXT;
  v_prev_status TEXT;
BEGIN
  -- Determinar a permissão necessária de acordo com a ação
  IF p_new_status = 'active' THEN
    v_required_perm := 'modules.grant';
  ELSIF p_new_status = 'suspended' THEN
    v_required_perm := 'modules.suspend';
  ELSIF p_new_status = 'blocked' THEN
    v_required_perm := 'modules.block';
  ELSE
    v_required_perm := 'modules.manage';
  END IF;

  IF NOT public.fn_has_hub_permission(v_user_id, v_required_perm) THEN
    RAISE EXCEPTION 'Acesso negado: permissão % requerida para esta alteração.', v_required_perm;
  END IF;

  IF (p_new_status IN ('suspended', 'blocked')) AND (p_reason IS NULL OR TRIM(p_reason) = '') THEN
    RAISE EXCEPTION 'Motivo obrigatório para suspender ou bloquear uma capacidade.';
  END IF;

  SELECT status INTO v_prev_status FROM public.business_modules
  WHERE business_id = p_business_id AND module_key = p_module_key;

  INSERT INTO public.business_modules (business_id, module_key, status, updated_at)
  VALUES (p_business_id, p_module_key, p_new_status, NOW())
  ON CONFLICT (business_id, module_key)
  DO UPDATE SET status = p_new_status, updated_at = NOW();

  INSERT INTO public.audit_logs (user_id, action, resource, entity_id, details)
  VALUES (
    v_user_id,
    'module.status_change',
    'business_modules',
    p_business_id::text,
    jsonb_build_object(
      'module_key', p_module_key,
      'previous_status', COALESCE(v_prev_status, 'none'),
      'new_status', p_new_status,
      'reason', p_reason
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'business_id', p_business_id,
    'module_key', p_module_key,
    'new_status', p_new_status
  );
END;
$$;
