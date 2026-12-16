/**
 * ============================================================================
 * TAMBLI MARKETPLACE — MOTOR OFICIAL DE REGRAS DO VENDEDOR & SPLIT DE PAGAMENTO
 * ============================================================================
 * Baseado no Reverse Engineering da Central de Vendedores do Mercado Livre,
 * otimizado para oferecer taxas mais justas e fluxo de caixa mais rápido (D+2/D+5).
 */

import { supabase } from '../../../database/src/index'

export type ListingTier = 'classic' | 'premium'

export type SellerReputationTier = 'verified_green' | 'standard' | 'new_seller'

export type FreeShippingCostBearer = 'seller' | 'split_50_50' | 'tambli'

export interface MarketplaceRatesConfig {
  /** Porcentagem padrão do anúncio Clássico (ex.: 12 = 12%) */
  classicCommissionPct: number
  /** Porcentagem padrão do anúncio Premium (ex.: 17 = 17%) */
  premiumCommissionPct: number
  /** Taxa fixa por unidade abaixo de R$ 79 (padrão 0) */
  fixedFeeUnder79: number
  /** Retém automaticamente o valor da etiqueta Melhor Envio no application_fee do Split Mercado Pago */
  retainMelhorEnvioInSplit: boolean
  /** Quem arca com o custo da etiqueta Melhor Envio quando o pedido tem Frete Grátis */
  freeShippingCostBearer: FreeShippingCostBearer
  /** Prazo de liberação do saldo após entrega confirmada (vendedor verificado) */
  releaseDaysVerified: number
  /** Prazo de liberação do saldo após entrega confirmada (padrão) */
  releaseDaysStandard: number
  /** Prazo de liberação do saldo após entrega confirmada (vendedor novo) */
  releaseDaysNewSeller: number
  updatedAt?: string
}

export const DEFAULT_MARKETPLACE_RATES_CONFIG: MarketplaceRatesConfig = {
  // Valores padrão exibidos no HUB e aplicados ao vendedor quando não há regra específica.
  classicCommissionPct: 10,
  premiumCommissionPct: 14,
  fixedFeeUnder79: 0,
  retainMelhorEnvioInSplit: true,
  freeShippingCostBearer: 'seller',
  releaseDaysVerified: 2,
  releaseDaysStandard: 7,
  releaseDaysNewSeller: 7,
}

const RATES_STORAGE_KEY = 'tambli_marketplace_rates_config_v1'
const RATES_REMOTE_KEY = 'marketplace_rates_config'

function clampPct(value: unknown, fallback: number): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.max(0, Math.min(50, Number(n.toFixed(2))))
}

function clampNonNegative(value: unknown, fallback: number): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.max(0, Number(n.toFixed(2)))
}

function clampDays(value: unknown, fallback: number): number {
  const n = Math.round(Number(value))
  if (!Number.isFinite(n)) return fallback
  return Math.max(0, Math.min(60, n))
}

function normalizeRatesConfig(raw?: Partial<MarketplaceRatesConfig> | null): MarketplaceRatesConfig {
  const bearer: FreeShippingCostBearer =
    raw?.freeShippingCostBearer === 'split_50_50' || raw?.freeShippingCostBearer === 'tambli'
      ? raw.freeShippingCostBearer
      : 'seller'

  return {
    classicCommissionPct: clampPct(raw?.classicCommissionPct, DEFAULT_MARKETPLACE_RATES_CONFIG.classicCommissionPct),
    premiumCommissionPct: clampPct(raw?.premiumCommissionPct, DEFAULT_MARKETPLACE_RATES_CONFIG.premiumCommissionPct),
    fixedFeeUnder79: clampNonNegative(raw?.fixedFeeUnder79, DEFAULT_MARKETPLACE_RATES_CONFIG.fixedFeeUnder79),
    retainMelhorEnvioInSplit:
      typeof raw?.retainMelhorEnvioInSplit === 'boolean'
        ? raw.retainMelhorEnvioInSplit
        : DEFAULT_MARKETPLACE_RATES_CONFIG.retainMelhorEnvioInSplit,
    freeShippingCostBearer: bearer,
    releaseDaysVerified: clampDays(raw?.releaseDaysVerified, DEFAULT_MARKETPLACE_RATES_CONFIG.releaseDaysVerified),
    releaseDaysStandard: clampDays(raw?.releaseDaysStandard, DEFAULT_MARKETPLACE_RATES_CONFIG.releaseDaysStandard),
    releaseDaysNewSeller: clampDays(raw?.releaseDaysNewSeller, DEFAULT_MARKETPLACE_RATES_CONFIG.releaseDaysNewSeller),
    updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : undefined,
  }
}

function readCachedRatesConfig(): MarketplaceRatesConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_MARKETPLACE_RATES_CONFIG }
  try {
    const raw = window.localStorage.getItem(RATES_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_MARKETPLACE_RATES_CONFIG }
    return normalizeRatesConfig(JSON.parse(raw))
  } catch {
    return { ...DEFAULT_MARKETPLACE_RATES_CONFIG }
  }
}

let currentRatesConfig: MarketplaceRatesConfig = readCachedRatesConfig()
const rateListeners = new Set<(cfg: MarketplaceRatesConfig) => void>()

function emitRatesChange() {
  const snapshot = { ...currentRatesConfig }
  rateListeners.forEach((fn) => {
    try {
      fn(snapshot)
    } catch {
      // ignore listener errors
    }
  })
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (ev) => {
    if (ev.key === RATES_STORAGE_KEY && ev.newValue) {
      try {
        currentRatesConfig = normalizeRatesConfig(JSON.parse(ev.newValue))
        emitRatesChange()
      } catch {
        // ignore invalid json
      }
    }
  })
}

export function getMarketplaceRatesConfig(): MarketplaceRatesConfig {
  return { ...currentRatesConfig }
}

export function subscribeMarketplaceRates(listener: (cfg: MarketplaceRatesConfig) => void): () => void {
  rateListeners.add(listener)
  return () => {
    rateListeners.delete(listener)
  }
}

export async function hydrateMarketplaceRates(): Promise<MarketplaceRatesConfig> {
  try {
    const { data, error } = await supabase
      .from('marketplace_store_state')
      .select('payload')
      .eq('key', RATES_REMOTE_KEY)
      .maybeSingle()

    if (!error && data?.payload && typeof data.payload === 'object') {
      currentRatesConfig = normalizeRatesConfig(data.payload as Partial<MarketplaceRatesConfig>)
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(RATES_STORAGE_KEY, JSON.stringify(currentRatesConfig))
        } catch {
          // ignore storage quota
        }
      }
      emitRatesChange()
    }
  } catch {
    // fallback silencioso para cache local / padrão
  }
  return { ...currentRatesConfig }
}

export async function saveMarketplaceRatesConfig(
  patch: Partial<MarketplaceRatesConfig>
): Promise<{ ok: boolean; config: MarketplaceRatesConfig; error?: string }> {
  const next = normalizeRatesConfig({
    ...currentRatesConfig,
    ...patch,
    updatedAt: new Date().toISOString(),
  })
  currentRatesConfig = next

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(RATES_STORAGE_KEY, JSON.stringify(next))
    } catch {
      // ignore storage quota
    }
  }
  emitRatesChange()

  try {
    const { error } = await supabase
      .from('marketplace_store_state')
      .upsert(
        {
          key: RATES_REMOTE_KEY,
          payload: next,
          updated_at: next.updatedAt,
        },
        { onConflict: 'key' }
      )
    if (error) {
      return { ok: false, config: next, error: error.message }
    }
    return { ok: true, config: next }
  } catch (err) {
    return {
      ok: false,
      config: next,
      error: err instanceof Error ? err.message : 'Erro ao salvar regras no Supabase',
    }
  }
}

export interface ListingEconomics {
  tier: ListingTier
  grossPrice: number
  commissionRate: number
  commissionAmount: number
  fixedFee: number
  netSellerAmount: number
  installmentsInterestFree: boolean
}

export interface PayoutReleaseEstimate {
  reputationTier: SellerReputationTier
  releaseDaysAfterDelivery: number
  estimatedReleaseDate: string
  status: 'pending_release' | 'available'
  netSellerAmount: number
  platformFeeAmount: number
}

export const TAMBLI_MARKETPLACE_RATES = {
  get classic() {
    return {
      commissionRate: Number((currentRatesConfig.classicCommissionPct / 100).toFixed(4)),
      fixedFeeUnder79: currentRatesConfig.fixedFeeUnder79,
      installmentsInterestFree: false,
    }
  },
  get premium() {
    return {
      commissionRate: Number((currentRatesConfig.premiumCommissionPct / 100).toFixed(4)),
      fixedFeeUnder79: currentRatesConfig.fixedFeeUnder79,
      installmentsInterestFree: true,
    }
  },
  get releaseDaysAfterDelivery() {
    return {
      verified_green: currentRatesConfig.releaseDaysVerified,
      standard: currentRatesConfig.releaseDaysStandard,
      new_seller: currentRatesConfig.releaseDaysNewSeller,
    }
  },
}

export const TAMBLI_INTERMEDIATION_NOTICE =
  'A Tambli atua exclusivamente como plataforma intermediadora de tecnologia e pagamentos. Estoque, qualidade, garantia e emissão da NF-e são de responsabilidade da loja vendedora.'

export function getMelhorEnvioDropOffInfo(originZip?: string) {
  const cleanZip = String(originZip || '').replace(/\D/g, '')
  return {
    provider: 'Melhor Envio',
    networks: ['Agências dos Correios', 'Pontos Jadlog Pickup', 'Loggi Ponto', 'Melhor Ponto'],
    mapUrl: cleanZip
      ? `https://melhorenvio.com.br/mapa?cep=${cleanZip}`
      : 'https://melhorenvio.com.br/mapa',
    cutoffText: 'Poste até às 17:00 h no ponto de coleta mais próximo para manter sua reputação verde.',
  }
}

export function getReverseLogisticsInfo(sellerAddress: string) {
  return {
    provider: 'Melhor Envio (Logística Reversa)',
    returnWindowDays: 7,
    destination: sellerAddress || 'Endereço cadastrado do vendedor',
    instructions:
      'O comprador gera a etiqueta reversa em Meus Pedidos e posta nos Correios ou ponto Jadlog/Loggi com destino direto ao vendedor.',
  }
}

export function calculateListingEconomics(
  grossPrice: number,
  tier: ListingTier = 'classic'
): ListingEconomics {
  const safePrice = Math.max(0, Number(grossPrice) || 0)
  const rule = TAMBLI_MARKETPLACE_RATES[tier]
  const commissionAmount = Number((safePrice * rule.commissionRate).toFixed(2))
  const fixedFee = safePrice > 0 && safePrice < 79 ? rule.fixedFeeUnder79 : 0
  const netSellerAmount = Math.max(0, Number((safePrice - commissionAmount - fixedFee).toFixed(2)))

  return {
    tier,
    grossPrice: safePrice,
    commissionRate: rule.commissionRate,
    commissionAmount,
    fixedFee,
    netSellerAmount,
    installmentsInterestFree: rule.installmentsInterestFree,
  }
}

export function calculatePayoutRelease(params: {
  grossAmount: number
  tier?: ListingTier
  reputationTier?: SellerReputationTier
  deliveredAt?: string | null
}): PayoutReleaseEstimate {
  const tier = params.tier || 'classic'
  const reputationTier = params.reputationTier || 'standard'
  const econ = calculateListingEconomics(params.grossAmount, tier)
  const releaseDays = TAMBLI_MARKETPLACE_RATES.releaseDaysAfterDelivery[reputationTier]

  const baseDate = params.deliveredAt ? new Date(params.deliveredAt) : new Date()
  const releaseDate = new Date(baseDate.getTime() + releaseDays * 24 * 60 * 60 * 1000)
  const isAvailable = Boolean(params.deliveredAt && Date.now() >= releaseDate.getTime())

  return {
    reputationTier,
    releaseDaysAfterDelivery: releaseDays,
    estimatedReleaseDate: releaseDate.toISOString(),
    status: isAvailable ? 'available' : 'pending_release',
    netSellerAmount: econ.netSellerAmount,
    platformFeeAmount: Number((econ.commissionAmount + econ.fixedFee).toFixed(2)),
  }
}

/**
 * Monta o payload de Split de Pagamento (Mercado Pago Marketplace / application_fee).
 * Quando o vendedor conecta sua conta MP via OAuth, a comissão (e a etiqueta Melhor Envio
 * quando retida) cai direto na conta da Tambli e o valor líquido cai direto na conta do vendedor.
 */
export function buildMercadoPagoSplitPayload(params: {
  grossAmount: number
  tier?: ListingTier
  sellerMpCollectorId?: string
  /** Valor da etiqueta Melhor Envio (R$). Quando retainMelhorEnvioInSplit=true, soma ao application_fee */
  shippingLabelAmount?: number
  /** Indica se o pedido teve frete grátis para o comprador */
  isFreeShipping?: boolean
}) {
  const cfg = getMarketplaceRatesConfig()
  const econ = calculateListingEconomics(params.grossAmount, params.tier || 'classic')
  const labelCost = Math.max(0, Number(params.shippingLabelAmount) || 0)

  let shippingRetainedInFee = 0
  if (cfg.retainMelhorEnvioInSplit && labelCost > 0) {
    if (!params.isFreeShipping) {
      // Comprador pagou o frete: 100% da etiqueta fica na Tambli para pagar o Melhor Envio
      shippingRetainedInFee = labelCost
    } else if (cfg.freeShippingCostBearer === 'seller') {
      // Frete grátis pago pelo vendedor: 100% da etiqueta é descontado do repasse
      shippingRetainedInFee = labelCost
    } else if (cfg.freeShippingCostBearer === 'split_50_50') {
      // Frete grátis dividido 50/50 entre Tambli e vendedor
      shippingRetainedInFee = Number((labelCost / 2).toFixed(2))
    } else {
      // Tambli absorve 100% do frete grátis
      shippingRetainedInFee = 0
    }
  }

  const totalTransaction = params.isFreeShipping
    ? econ.grossPrice
    : Number((econ.grossPrice + labelCost).toFixed(2))
  const applicationFee = Number((econ.commissionAmount + econ.fixedFee + shippingRetainedInFee).toFixed(2))
  const netSellerAmount = Math.max(
    0,
    Number((econ.grossPrice - econ.commissionAmount - econ.fixedFee - (params.isFreeShipping ? shippingRetainedInFee : 0)).toFixed(2))
  )

  return {
    transaction_amount: totalTransaction,
    application_fee: applicationFee,
    commission_amount: econ.commissionAmount,
    shipping_label_retained: shippingRetainedInFee,
    net_seller_amount: netSellerAmount,
    collector_id: params.sellerMpCollectorId || null,
    commission_rate: econ.commissionRate,
  }
}
