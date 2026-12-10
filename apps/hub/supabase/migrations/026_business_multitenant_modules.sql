-- ==============================================================================
-- TAMBLI MIGRATION 026: Multi-tenancy, Governança de Módulos & Workspaces
-- Aplicável de forma 100% incremental sem afetar tabelas existentes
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

-- 3. TABELA DE MÓDULOS GOVERNADOS (business_modules)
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

-- Índices de performance
CREATE INDEX IF NOT EXISTS idx_business_members_user ON public.business_members(user_id);
CREATE INDEX IF NOT EXISTS idx_business_members_business ON public.business_members(business_id);
CREATE INDEX IF NOT EXISTS idx_business_modules_business ON public.business_modules(business_id);
CREATE INDEX IF NOT EXISTS idx_business_modules_key ON public.business_modules(module_key);
CREATE INDEX IF NOT EXISTS idx_business_modules_status ON public.business_modules(status);

-- 4. FUNÇÕES DE AUXÍLIO PARA SEGURANÇA (SECURITY DEFINER)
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

-- 5. ATIVAÇÃO DE ROW LEVEL SECURITY (RLS)
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_modules ENABLE ROW LEVEL SECURITY;

-- POLICIES: businesses
DROP POLICY IF EXISTS "business_members_read_business" ON public.businesses;
CREATE POLICY "business_members_read_business" ON public.businesses
  FOR SELECT TO authenticated
  USING (
    public.fn_is_business_member(id, auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND (role IN ('MASTER', 'ADMIN') OR is_master = true))
  );

DROP POLICY IF EXISTS "business_owners_update_business" ON public.businesses;
CREATE POLICY "business_owners_update_business" ON public.businesses
  FOR UPDATE TO authenticated
  USING (
    public.fn_is_business_admin(id, auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND (role IN ('MASTER', 'ADMIN') OR is_master = true))
  )
  WITH CHECK (
    public.fn_is_business_admin(id, auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND (role IN ('MASTER', 'ADMIN') OR is_master = true))
  );

-- POLICIES: business_members
DROP POLICY IF EXISTS "business_members_read_team" ON public.business_members;
CREATE POLICY "business_members_read_team" ON public.business_members
  FOR SELECT TO authenticated
  USING (
    public.fn_is_business_member(business_id, auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND (role IN ('MASTER', 'ADMIN') OR is_master = true))
  );

DROP POLICY IF EXISTS "business_admins_manage_team" ON public.business_members;
CREATE POLICY "business_admins_manage_team" ON public.business_members
  FOR ALL TO authenticated
  USING (
    public.fn_is_business_admin(business_id, auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND (role IN ('MASTER', 'ADMIN') OR is_master = true))
  )
  WITH CHECK (
    public.fn_is_business_admin(business_id, auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND (role IN ('MASTER', 'ADMIN') OR is_master = true))
  );

-- POLICIES: business_modules
DROP POLICY IF EXISTS "business_members_read_modules" ON public.business_modules;
CREATE POLICY "business_members_read_modules" ON public.business_modules
  FOR SELECT TO authenticated
  USING (
    public.fn_is_business_member(business_id, auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND (role IN ('MASTER', 'ADMIN') OR is_master = true))
  );

DROP POLICY IF EXISTS "business_admins_update_modules" ON public.business_modules;
CREATE POLICY "business_admins_update_modules" ON public.business_modules
  FOR UPDATE TO authenticated
  USING (
    -- Permite atualização por admin da empresa caso seja self-service
    (public.fn_is_business_admin(business_id, auth.uid()) AND activation_policy = 'self_service')
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND (role IN ('MASTER', 'ADMIN') OR is_master = true))
  )
  WITH CHECK (
    (public.fn_is_business_admin(business_id, auth.uid()) AND activation_policy = 'self_service')
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND (role IN ('MASTER', 'ADMIN') OR is_master = true))
  );

DROP POLICY IF EXISTS "hub_admins_full_manage_modules" ON public.business_modules;
CREATE POLICY "hub_admins_full_manage_modules" ON public.business_modules
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND (role IN ('MASTER', 'ADMIN') OR is_master = true))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND (role IN ('MASTER', 'ADMIN') OR is_master = true))
  );
