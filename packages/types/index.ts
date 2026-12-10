export interface Product {
  id: string
  name: string
  sku?: string
  slug?: string
  description?: string
  price: number
  promo_price?: number
  cost?: number
  stock?: number
  category_id?: string
  segment?: string
  image_url?: string
  images?: string[]
  featured?: boolean
  active?: boolean
  specifications?: Record<string, unknown>
  created_at?: string
  updated_at?: string
}

export interface Category {
  id: string
  name: string
  slug?: string
  description?: string
  image_url?: string
  active?: boolean
  created_at?: string
}

export interface Customer {
  id: string
  user_id?: string
  name: string
  email?: string
  phone?: string
  cpf_cnpj?: string
  address?: string
  city?: string
  state?: string
  zip_code?: string
  created_at?: string
}

export interface Order {
  id: string
  customer_id?: string
  user_id?: string
  total: number
  subtotal?: number
  discount?: number
  shipping_cost?: number
  status?: string
  payment_status?: string
  payment_method?: string
  origin?: string
  notes?: string
  created_at?: string
  updated_at?: string
}

export interface OrderItem {
  id: string
  order_id: string
  product_id: string
  product_name?: string
  product_sku?: string
  quantity: number
  price: number
  subtotal?: number
}

export interface User {
  id: string
  email?: string
  role?: string
  blocked?: boolean
  created_at?: string
}

export interface Address {
  id: string
  user_id: string
  label?: string
  street: string
  number: string
  complement?: string
  neighborhood: string
  city: string
  state: string
  zip_code: string
  is_default?: boolean
}

export interface Segment {
  id: string
  name: string
  slug?: string
  description?: string
  theme?: Record<string, unknown>
  active?: boolean
  created_at?: string
}

/* ==========================================================================
   TAMBLI MULTI-TENANCY & GOVERNANÇA DE MÓDULOS (PROMPT 02A)
   ========================================================================== */

export type WorkspaceType =
  | 'commerce'
  | 'agenda'
  | 'link'
  | 'orcamentos'
  | 'loja'
  | 'pedidos'
  | 'cardapio'
  | 'catalogo'
  | 'encomendas'
  | 'recorrencia'
  | 'reservas'
  | 'locacao'
  | 'eventos'
  | 'fidelidade'
  | 'compras'
  | 'perto'
  | 'empresas'

/* ==========================================================================
   16 FRENTES OFICIAIS TAMBLI — PRODUTOS COMERCIAIS & PÁGINAS PÚBLICAS
   ========================================================================== */

export type TambliProductId =
  | 'agenda'
  | 'link'
  | 'orcamentos'
  | 'loja'
  | 'pedidos'
  | 'cardapio'
  | 'catalogo'
  | 'encomendas'
  | 'recorrencia'
  | 'reservas'
  | 'locacao'
  | 'eventos'
  | 'fidelidade'
  | 'compras'
  | 'perto'
  | 'empresas'

export interface TambliProductFeature {
  title: string
  description: string
  iconName?: string
}

export interface TambliProductPricingTier {
  name: string
  price: string
  period?: string
  description: string
  highlighted?: boolean
  badge?: string
  ctaText: string
  features: string[]
}

export interface TambliProductFaqItem {
  question: string
  answer: string
}

export interface TambliProductMeta {
  id: TambliProductId
  slug: string
  name: string
  brandName: string
  hostname: string
  tagline: string
  shortDescription: string
  fullDescription: string
  color: string
  accentColor?: string
  badgeText?: string
  iconName: string
  ctaLabel: string
  secondaryCtaLabel?: string
  pricingModel: 'free' | 'subscription' | 'usage_fee' | 'one_time' | 'hybrid'
  startingPrice?: string
  activationMode: 'self_service' | 'eligibility' | 'approval'
  hasPublicExperience: boolean
  keyBenefits: string[]
  features: TambliProductFeature[]
  pricingTiers?: TambliProductPricingTier[]
  faq?: TambliProductFaqItem[]
}

export type ModuleActivationPolicy =
  | 'self_service'  // Ativação direta pelo usuário
  | 'eligibility'   // Requer checagem dinâmica de critérios configurados
  | 'approval'      // Requer submissão e aprovação da moderação no HUB
  | 'internal_only' // Concessão e revogação exclusiva pelo HUB

export type ModuleStatus =
  | 'available'  // Disponível para solicitação/ativação
  | 'pending'    // Em análise/moderação
  | 'active'     // Ativo e operacional
  | 'suspended'  // Temporariamente pausado
  | 'blocked'    // Bloqueado administrativamente

export type ModuleVisibility =
  | 'public'       // Visível no catálogo aberto de ferramentas
  | 'conditional'  // Visível apenas quando certas condições são satisfeitas
  | 'hidden'       // Oculto da listagem comum
  | 'internal'     // Visível somente no HUB administrativo

export interface Business {
  id: string
  legal_name: string
  trade_name: string
  slug?: string
  document?: string // CNPJ ou CPF
  status: 'active' | 'pending' | 'suspended' | 'blocked'
  kyc_status: 'unverified' | 'pending' | 'verified' | 'rejected'
  primary_experience?: string // ex: 'agenda', 'locacao', 'loja', 'link', 'orcamento'
  entry_context?: string      // contexto/subdomínio de entrada da empresa
  settings?: Record<string, any>
  created_at?: string
  updated_at?: string
}

export type BusinessMemberRole = 'owner' | 'manager' | 'staff'

export interface BusinessMember {
  id: string
  business_id: string
  user_id: string
  role: BusinessMemberRole
  permissions?: string[]
  is_active: boolean
  created_at?: string
  updated_at?: string
}

export interface BusinessModule {
  id: string
  business_id: string
  module_key: string
  status: ModuleStatus
  activation_policy: ModuleActivationPolicy
  visibility: ModuleVisibility
  settings?: Record<string, any>
  pending_requirements?: string[]
  metadata?: Record<string, any>
  created_at?: string
  updated_at?: string
}

export type ModuleRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'

export interface BusinessModuleRequest {
  id: string
  business_id: string
  module_key: string
  status: ModuleRequestStatus
  requirements_snapshot?: Record<string, any>
  requested_at: string
  requested_by?: string
  reviewed_at?: string
  reviewed_by?: string
  decision_reason?: string
  metadata?: Record<string, any>
  created_at?: string
  updated_at?: string
  // Dados hidratados para visualização no HUB
  business?: {
    trade_name: string
    legal_name: string
    document?: string
  }
}
