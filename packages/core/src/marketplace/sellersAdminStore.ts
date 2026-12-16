/**
 * ============================================================================
 * TAMBLI — STORE COMPARTILHADO DE GESTÃO DE VENDEDORES (HUB MASTER ↔ MARKETPLACE)
 * ============================================================================
 * Permite que o HUB (MASTER) aprove, suspenda, edite dados bloqueados,
 * endereço de coleta/devolução, comissões (Clássico/Premium), prazo (D+7/D+2),
 * catálogo mestre, ofertas por vendedor, sessões de suporte auditadas e logs.
 */

import { supabase } from '../../../database/src/index'

export type ManagedSellerStatus = 'active' | 'pending' | 'under_review' | 'suspended'

export interface ManagedSeller {
  id: string
  businessId: string
  tradeName: string
  legalName: string
  /** URL pública do avatar/logotipo da loja; nenhum arquivo sensível é armazenado no HUB. */
  avatarUrl?: string
  document: string // CNPJ
  stateRegistration?: string
  taxRegime?: string
  email: string
  phone: string
  status: ManagedSellerStatus
  // Endereço completo de coleta e devolução (Melhor Envio)
  addressZip: string
  addressStreet: string
  addressNumber: string
  addressNeighborhood: string
  addressCity: string
  addressState: string
  // Financeiro & Split
  payoutPixKey: string
  mpSplitConnected: boolean
  classicCommissionPct: number // padrão 10
  premiumCommissionPct: number // padrão 14
  releaseDaysAfterDelivery: number // 7 (padrão CDC) ou 2 (verificado)
  updatedAt: string
  updatedBy?: string
}

export interface MasterCatalogProduct {
  id: string
  ean: string
  skuBase: string
  title: string
  brand: string
  model: string
  category: string
  imageUrl: string
  specs: string
  createdAt: string
}

export interface SellerOffer {
  id: string
  sellerId: string
  masterProductId: string
  sellerSku: string
  price: number
  promotionalPrice?: number | null
  stock: number
  condition: 'new' | 'used' | 'refurbished'
  handlingDays: number
  shippingMode: 'tambli_envios' | 'melhor_envio' | 'retirada' | 'proprio'
  listingType: 'classic' | 'premium'
  status: 'active' | 'paused' | 'under_review'
  updatedAt: string
}

export interface SellerAuditLog {
  id: string
  sellerId: string
  actor: string
  category: 'status' | 'cadastro' | 'financeiro' | 'oferta' | 'suporte' | 'integracao'
  action: string
  details: string
  reason?: string
  createdAt: string
}

export interface SellerSupportSession {
  id: string
  sellerId: string
  actor: string
  reason: string
  startedAt: string
  endedAt?: string
  active: boolean
}

const SELLERS_STORAGE_KEY = 'tambli_managed_sellers_v1'
const MASTER_CATALOG_KEY = 'tambli_master_catalog_v1'
const SELLER_OFFERS_KEY = 'tambli_seller_offers_v1'
const SELLER_AUDIT_KEY = 'tambli_seller_audit_v1'
const SUPPORT_SESSION_KEY = 'tambli_seller_support_sessions_v1'

const DEFAULT_MANAGED_SELLERS: ManagedSeller[] = [
  {
    id: 'seller-teknix-001',
    businessId: 'biz-teknix-001',
    tradeName: 'TEKNIX Oficial',
    legalName: 'TEKNIX Indústria & Comércio de Ferramentas LTDA',
    document: '03.007.331/0001-41',
    stateRegistration: '112.456.789.110',
    taxRegime: 'Simples Nacional',
    email: 'contato@teknixbrasil.com.br',
    phone: '(11) 92050-5472',
    status: 'active',
    addressZip: '01310-100',
    addressStreet: 'Av. Paulista',
    addressNumber: '1578',
    addressNeighborhood: 'Bela Vista',
    addressCity: 'São Paulo',
    addressState: 'SP',
    payoutPixKey: '03.007.331/0001-41',
    mpSplitConnected: true,
    classicCommissionPct: 10,
    premiumCommissionPct: 14,
    releaseDaysAfterDelivery: 2,
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'seller-parceiro-002',
    businessId: 'biz-parceiro-002',
    tradeName: 'Casa das Ferramentas Sul',
    legalName: 'Sul Ferramentas e Máquinas LTDA',
    document: '48.291.034/0001-92',
    stateRegistration: 'ISENTO',
    taxRegime: 'Simples Nacional',
    email: 'vendas@casadasferramentassul.com.br',
    phone: '(41) 99812-3344',
    status: 'pending',
    addressZip: '80010-000',
    addressStreet: 'Rua XV de Novembro',
    addressNumber: '450',
    addressNeighborhood: 'Centro',
    addressCity: 'Curitiba',
    addressState: 'PR',
    payoutPixKey: 'vendas@casadasferramentassul.com.br',
    mpSplitConnected: false,
    classicCommissionPct: 10,
    premiumCommissionPct: 14,
    releaseDaysAfterDelivery: 7,
    updatedAt: new Date().toISOString(),
  },
]

const DEFAULT_MASTER_CATALOG: MasterCatalogProduct[] = [
  {
    id: 'mc-parafusadeira-20v',
    ean: '7898956421018',
    skuBase: 'MC-PF-20V-PRO',
    title: 'Parafusadeira e Furadeira de Impacto 20V Brushless com 2 Baterias',
    brand: 'TEKNIX Pro',
    model: 'TK-20V-BL',
    category: 'Ferramentas Elétricas',
    imageUrl: 'https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=400&q=80',
    specs: 'Torque 65Nm • Mandril metálico 13mm • 2 baterias 2.0Ah • Maleta rígida',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'mc-esmerilhadeira-850w',
    ean: '7898956421025',
    skuBase: 'MC-ESM-850W',
    title: 'Esmerilhadeira Angular 4.1/2" 850W 11.000 RPM',
    brand: 'TEKNIX Pro',
    model: 'TK-AG850',
    category: 'Ferramentas Elétricas',
    imageUrl: 'https://images.unsplash.com/photo-1572981779307-38b8cabb2407?auto=format&fit=crop&w=400&q=80',
    specs: 'Potência 850W • Disco 115mm • Empunhadura lateral 2 posições',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'mc-serra-circular-1400w',
    ean: '7898956421032',
    skuBase: 'MC-SC-1400W',
    title: 'Serra Circular 7.1/4" 1400W com Guia Laser',
    brand: 'TEKNIX Industrial',
    model: 'TK-CS1400',
    category: 'Marcenaria',
    imageUrl: 'https://images.unsplash.com/photo-1530124566582-a618bc2615dc?auto=format&fit=crop&w=400&q=80',
    specs: 'Potência 1400W • Disco 185mm • Corte em ângulo até 45°',
    createdAt: new Date().toISOString(),
  },
]

const DEFAULT_SELLER_OFFERS: SellerOffer[] = [
  {
    id: 'off-001',
    sellerId: 'seller-teknix-001',
    masterProductId: 'mc-parafusadeira-20v',
    sellerSku: 'TK-OF-PF20V',
    price: 589.9,
    promotionalPrice: 549.9,
    stock: 42,
    condition: 'new',
    handlingDays: 1,
    shippingMode: 'tambli_envios',
    listingType: 'premium',
    status: 'active',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'off-002',
    sellerId: 'seller-teknix-001',
    masterProductId: 'mc-esmerilhadeira-850w',
    sellerSku: 'TK-OF-AG850',
    price: 319.9,
    promotionalPrice: null,
    stock: 18,
    condition: 'new',
    handlingDays: 1,
    shippingMode: 'tambli_envios',
    listingType: 'classic',
    status: 'active',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'off-003',
    sellerId: 'seller-parceiro-002',
    masterProductId: 'mc-parafusadeira-20v',
    sellerSku: 'CFS-PF20V-01',
    price: 599.0,
    promotionalPrice: null,
    stock: 9,
    condition: 'new',
    handlingDays: 2,
    shippingMode: 'melhor_envio',
    listingType: 'classic',
    status: 'under_review',
    updatedAt: new Date().toISOString(),
  },
]

const DEFAULT_AUDIT_LOGS: SellerAuditLog[] = [
  {
    id: 'aud-init-1',
    sellerId: 'seller-teknix-001',
    actor: 'MASTER',
    category: 'status',
    action: 'Conta aprovada no Marketplace',
    details: 'Status alterado para Ativo • Repasse D+2 habilitado',
    createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
  },
  {
    id: 'aud-init-2',
    sellerId: 'seller-parceiro-002',
    actor: 'SYSTEM',
    category: 'cadastro',
    action: 'Cadastro recebido para análise',
    details: 'Aguardando validação de CNPJ, chave Pix e endereço de coleta',
    createdAt: new Date(Date.now() - 86400000).toISOString(),
  },
]

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(fallback) && Array.isArray(parsed) && parsed.length > 0) return parsed as T
      if (!Array.isArray(fallback) && parsed) return parsed as T
    }
  } catch {}
  return fallback
}

const REMOTE_TABLE = 'marketplace_store_state'

function pushRemote(key: string, value: unknown): void {
  try {
    void supabase
      .from(REMOTE_TABLE)
      .upsert({ key, payload: value, updated_at: new Date().toISOString() }, { onConflict: 'key' })
      .then(() => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('tambli:mkp-sync', { detail: { key } }))
        }
      })
  } catch {
    // Fallback silencioso quando offline ou tabela pendente de migration
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {}
  pushRemote(key, value)
}

export const sellersAdminStore = {
  /** Sincroniza estado mais recente do Supabase (5177 ↔ 5174) */
  async hydrateFromRemote(): Promise<boolean> {
    try {
      const { data, error } = await supabase
        .from(REMOTE_TABLE)
        .select('key, payload')
      if (error || !Array.isArray(data) || data.length === 0) return false
      for (const row of data) {
        if (row?.key && row?.payload !== undefined) {
          try {
            localStorage.setItem(row.key, JSON.stringify(row.payload))
          } catch {}
        }
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('tambli:mkp-sync', { detail: { hydrated: true } }))
      }
      return true
    } catch {
      return false
    }
  },

  list(): ManagedSeller[] {
    return readStorage<ManagedSeller[]>(SELLERS_STORAGE_KEY, DEFAULT_MANAGED_SELLERS)
  },

  getById(id: string): ManagedSeller | null {
    return this.list().find((s) => s.id === id) || null
  },

  saveAll(sellers: ManagedSeller[]): void {
    writeStorage(SELLERS_STORAGE_KEY, sellers)
  },

  createSeller(
    input: Pick<ManagedSeller, 'tradeName' | 'legalName' | 'document' | 'email' | 'phone' | 'payoutPixKey'> &
      Partial<ManagedSeller>,
    actor = 'MASTER'
  ): ManagedSeller {
    const now = new Date().toISOString()
    const created: ManagedSeller = {
      id: `seller-${Date.now().toString(36)}`,
      businessId: `biz-${Date.now().toString(36)}`,
      tradeName: input.tradeName.trim(),
      legalName: input.legalName.trim() || input.tradeName.trim(),
      document: input.document.trim(),
      email: input.email.trim(),
      phone: input.phone.trim(),
      status: input.status || 'pending',
      addressZip: input.addressZip || '',
      addressStreet: input.addressStreet || '',
      addressNumber: input.addressNumber || '',
      addressNeighborhood: input.addressNeighborhood || '',
      addressCity: input.addressCity || 'São Paulo',
      addressState: input.addressState || 'SP',
      payoutPixKey: input.payoutPixKey.trim() || input.email.trim(),
      mpSplitConnected: Boolean(input.mpSplitConnected),
      classicCommissionPct: input.classicCommissionPct ?? 10,
      premiumCommissionPct: input.premiumCommissionPct ?? 14,
      releaseDaysAfterDelivery: input.releaseDaysAfterDelivery ?? 7,
      updatedAt: now,
      updatedBy: actor,
    }
    const next = [created, ...this.list()]
    this.saveAll(next)
    this.appendAuditLog({
      sellerId: created.id,
      actor,
      category: 'cadastro',
      action: 'Vendedor cadastrado manualmente no HUB',
      details: `${created.tradeName} (${created.document}) • Status ${created.status}`,
    })
    return created
  },

  updateSeller(
    id: string,
    patch: Partial<ManagedSeller>,
    updatedBy = 'MASTER',
    auditMeta?: { category?: SellerAuditLog['category']; action?: string; details?: string; reason?: string }
  ): ManagedSeller[] {
    const current = this.list()
    const prev = current.find((s) => s.id === id)
    const next = current.map((s) =>
      s.id === id
        ? { ...s, ...patch, updatedAt: new Date().toISOString(), updatedBy }
        : s
    )
    this.saveAll(next)

    if (prev) {
      this.appendAuditLog({
        sellerId: id,
        actor: updatedBy,
        category: auditMeta?.category || (patch.status && patch.status !== prev.status ? 'status' : 'cadastro'),
        action:
          auditMeta?.action ||
          (patch.status && patch.status !== prev.status
            ? `Status alterado: ${prev.status} → ${patch.status}`
            : 'Dados do vendedor atualizados'),
        details: auditMeta?.details || 'Alteração salva via HUB Vendedor 360º',
        reason: auditMeta?.reason,
      })
    }

    return next
  },

  // --- Catálogo Mestre ---
  listMasterCatalog(): MasterCatalogProduct[] {
    return readStorage<MasterCatalogProduct[]>(MASTER_CATALOG_KEY, DEFAULT_MASTER_CATALOG)
  },

  createMasterProduct(input: Omit<MasterCatalogProduct, 'id' | 'createdAt'>): MasterCatalogProduct {
    const list = this.listMasterCatalog()
    const created: MasterCatalogProduct = {
      ...input,
      id: `mc-${Date.now().toString(36)}`,
      createdAt: new Date().toISOString(),
    }
    writeStorage(MASTER_CATALOG_KEY, [created, ...list])
    return created
  },

  // --- Ofertas por Vendedor ---
  listOffers(sellerId?: string): SellerOffer[] {
    const all = readStorage<SellerOffer[]>(SELLER_OFFERS_KEY, DEFAULT_SELLER_OFFERS)
    return sellerId ? all.filter((o) => o.sellerId === sellerId) : all
  },

  upsertOffer(
    offer: Omit<SellerOffer, 'id' | 'updatedAt'> & { id?: string },
    actor = 'MASTER'
  ): SellerOffer[] {
    const all = this.listOffers()
    const now = new Date().toISOString()
    const isEdit = Boolean(offer.id && all.some((o) => o.id === offer.id))
    const finalOffer: SellerOffer = {
      ...offer,
      id: offer.id || `off-${Date.now().toString(36)}`,
      updatedAt: now,
    }
    const next = isEdit
      ? all.map((o) => (o.id === finalOffer.id ? finalOffer : o))
      : [finalOffer, ...all]
    writeStorage(SELLER_OFFERS_KEY, next)

    this.appendAuditLog({
      sellerId: finalOffer.sellerId,
      actor,
      category: 'oferta',
      action: isEdit ? `Oferta ${finalOffer.sellerSku} atualizada` : `Nova oferta ${finalOffer.sellerSku} criada`,
      details: `Preço R$ ${finalOffer.price.toFixed(2)} • Estoque ${finalOffer.stock} • Status ${finalOffer.status}`,
    })

    return next.filter((o) => o.sellerId === finalOffer.sellerId)
  },

  // --- Auditoria ---
  listAuditLogs(sellerId?: string): SellerAuditLog[] {
    const all = readStorage<SellerAuditLog[]>(SELLER_AUDIT_KEY, DEFAULT_AUDIT_LOGS)
    return sellerId ? all.filter((l) => l.sellerId === sellerId) : all
  },

  appendAuditLog(entry: Omit<SellerAuditLog, 'id' | 'createdAt'>): SellerAuditLog {
    const all = this.listAuditLogs()
    const created: SellerAuditLog = {
      ...entry,
      id: `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    }
    writeStorage(SELLER_AUDIT_KEY, [created, ...all])
    return created
  },

  // --- Sessão de Suporte Auditada ("Operar como suporte") ---
  getActiveSupportSession(sellerId: string): SellerSupportSession | null {
    const all = readStorage<SellerSupportSession[]>(SUPPORT_SESSION_KEY, [])
    return all.find((s) => s.sellerId === sellerId && s.active) || null
  },

  startSupportSession(sellerId: string, reason: string, actor = 'MASTER'): SellerSupportSession {
    const all = readStorage<SellerSupportSession[]>(SUPPORT_SESSION_KEY, [])
    const closed = all.map((s) =>
      s.sellerId === sellerId && s.active
        ? { ...s, active: false, endedAt: new Date().toISOString() }
        : s
    )
    const session: SellerSupportSession = {
      id: `sup-${Date.now().toString(36)}`,
      sellerId,
      actor,
      reason: reason.trim(),
      startedAt: new Date().toISOString(),
      active: true,
    }
    writeStorage(SUPPORT_SESSION_KEY, [session, ...closed])
    this.appendAuditLog({
      sellerId,
      actor,
      category: 'suporte',
      action: 'Sessão "Operar como suporte" iniciada',
      details: 'Acesso administrativo limitado e reversível ativado',
      reason: session.reason,
    })
    return session
  },

  endSupportSession(sellerId: string, actor = 'MASTER'): void {
    const all = readStorage<SellerSupportSession[]>(SUPPORT_SESSION_KEY, [])
    const next = all.map((s) =>
      s.sellerId === sellerId && s.active
        ? { ...s, active: false, endedAt: new Date().toISOString() }
        : s
    )
    writeStorage(SUPPORT_SESSION_KEY, next)
    this.appendAuditLog({
      sellerId,
      actor,
      category: 'suporte',
      action: 'Sessão "Operar como suporte" encerrada',
      details: 'Sessão administrativa encerrada normalmente',
    })
  },
}
