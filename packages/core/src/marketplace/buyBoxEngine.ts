import {
  sellersAdminStore,
  type ManagedSeller,
  type MasterCatalogProduct,
  type SellerOffer,
} from './sellersAdminStore'

export interface RankedBuyBoxOffer {
  offer: SellerOffer
  seller: ManagedSeller | null
  sellerName: string
  sellerSlug: string
  sellerVerified: boolean
  effectivePrice: number
  originalPrice: number | null
  stock: number
  handlingDays: number
  shippingLabel: string
  reputationScore: number
  buyBoxScore: number
  isWinner: boolean
}

export interface ProductBuyBoxResult {
  masterProduct: MasterCatalogProduct | null
  winner: RankedBuyBoxOffer | null
  otherOffers: RankedBuyBoxOffer[]
  allOffers: RankedBuyBoxOffer[]
  totalOffers: number
  lowestPrice: number | null
}

export interface ProductMatchQuery {
  id?: string
  title?: string
  ean?: string | null
  sku?: string | null
}

const SHIPPING_BONUS: Record<SellerOffer['shippingMode'], number> = {
  tambli_envios: 14,
  melhor_envio: 8,
  proprio: 3,
  retirada: 0,
}

const SHIPPING_LABELS: Record<SellerOffer['shippingMode'], string> = {
  tambli_envios: 'Tambli Envios',
  melhor_envio: 'Envio expresso',
  proprio: 'Envio pela loja',
  retirada: 'Retirada na loja',
}

function normalize(value?: string | null): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function toSlug(name: string): string {
  return normalize(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tambli-loja'
}

/**
 * Encontra o produto canônico correspondente no Catálogo Mestre por EAN, SKU base ou título.
 */
export function matchMasterCatalogProduct(
  query: ProductMatchQuery,
  catalog: MasterCatalogProduct[] = sellersAdminStore.listMasterCatalog()
): MasterCatalogProduct | null {
  const qEan = normalize(query.ean)
  const qSku = normalize(query.sku)
  const qTitle = normalize(query.title)
  const qId = normalize(query.id)

  if (qId) {
    const byId = catalog.find((m) => normalize(m.id) === qId)
    if (byId) return byId
  }
  if (qEan) {
    const byEan = catalog.find((m) => normalize(m.ean) === qEan)
    if (byEan) return byEan
  }
  if (qSku) {
    const bySku = catalog.find((m) => normalize(m.skuBase) === qSku)
    if (bySku) return bySku
  }
  if (qTitle) {
    const byTitle = catalog.find((m) => {
      const mt = normalize(m.title)
      return mt === qTitle || (mt.length > 10 && (qTitle.includes(mt) || mt.includes(qTitle)))
    })
    if (byTitle) return byTitle
  }
  return null
}

/**
 * Motor de Buy Box Tambli:
 * - Considera apenas ofertas ativas com estoque > 0 e vendedor ativo.
 * - Pontua por preço efetivo (maior peso), velocidade de despacho, modalidade de envio e reputação do vendedor.
 * - Se o 1º colocado zerar o estoque, o 2º assume automaticamente.
 */
export function resolveProductBuyBox(
  query: ProductMatchQuery,
  allOffersInput?: SellerOffer[],
  allSellersInput?: ManagedSeller[],
  catalogInput?: MasterCatalogProduct[]
): ProductBuyBoxResult {
  const catalog = catalogInput ?? sellersAdminStore.listMasterCatalog()
  const masterProduct = matchMasterCatalogProduct(query, catalog)

  if (!masterProduct) {
    return {
      masterProduct: null,
      winner: null,
      otherOffers: [],
      allOffers: [],
      totalOffers: 0,
      lowestPrice: null,
    }
  }

  const offers = allOffersInput ?? sellersAdminStore.listOffers()
  const sellers = allSellersInput ?? sellersAdminStore.list()
  const sellerMap = new Map(sellers.map((s) => [s.id, s]))

  const eligible = offers.filter((offer) => {
    if (offer.masterProductId !== masterProduct.id) return false
    if (offer.status !== 'active' || offer.stock <= 0) return false
    const seller = sellerMap.get(offer.sellerId)
    if (seller && seller.status !== 'active') return false
    return true
  })

  if (eligible.length === 0) {
    return {
      masterProduct,
      winner: null,
      otherOffers: [],
      allOffers: [],
      totalOffers: 0,
      lowestPrice: null,
    }
  }

  const prices = eligible.map((o) => (o.promotionalPrice && o.promotionalPrice > 0 ? o.promotionalPrice : o.price))
  const lowestPrice = Math.min(...prices)
  const highestPrice = Math.max(...prices)
  const priceSpread = Math.max(highestPrice - lowestPrice, 1)

  const ranked: RankedBuyBoxOffer[] = eligible
    .map((offer) => {
      const seller = sellerMap.get(offer.sellerId) ?? null
      const effectivePrice =
        offer.promotionalPrice && offer.promotionalPrice > 0 && offer.promotionalPrice < offer.price
          ? offer.promotionalPrice
          : offer.price
      const originalPrice =
        offer.promotionalPrice && offer.promotionalPrice > 0 && offer.promotionalPrice < offer.price
          ? offer.price
          : null

      // 0..50 pontos para competitividade de preço
      const priceScore =
        eligible.length === 1 ? 50 : 50 * (1 - (effectivePrice - lowestPrice) / priceSpread)
      // 0..16 pontos para agilidade de despacho
      const handlingScore = Math.max(0, 16 - Math.min(offer.handlingDays, 8) * 2)
      // 0..14 pontos para modalidade de envio
      const shippingScore = SHIPPING_BONUS[offer.shippingMode] ?? 0
      // 0..20 pontos para reputação/nível do vendedor (verificado D+2 + split ativo)
      const isVerifiedSeller = Boolean(
        seller && seller.status === 'active' && (seller.releaseDaysAfterDelivery <= 2 || seller.mpSplitConnected)
      )
      const reputationScore = isVerifiedSeller ? 4.9 : 4.6
      const repPoints = isVerifiedSeller ? 20 : 15

      const buyBoxScore = Math.round((priceScore + handlingScore + shippingScore + repPoints) * 10) / 10
      const sellerName = seller?.tradeName || 'Loja Parceira Tambli'

      return {
        offer,
        seller,
        sellerName,
        sellerSlug: toSlug(sellerName),
        sellerVerified: isVerifiedSeller,
        effectivePrice,
        originalPrice,
        stock: offer.stock,
        handlingDays: offer.handlingDays,
        shippingLabel: SHIPPING_LABELS[offer.shippingMode] || 'Envio padrão',
        reputationScore,
        buyBoxScore,
        isWinner: false,
      }
    })
    .sort((a, b) => b.buyBoxScore - a.buyBoxScore || a.effectivePrice - b.effectivePrice)

  ranked[0].isWinner = true

  return {
    masterProduct,
    winner: ranked[0],
    otherOffers: ranked.slice(1),
    allOffers: ranked,
    totalOffers: ranked.length,
    lowestPrice,
  }
}

export type BuyBoxStatus = 'winning' | 'losing' | 'out_of_stock' | 'no_competition'

export function getOfferBuyBoxStatus(
  offer: SellerOffer,
  allOffersInput?: SellerOffer[],
  allSellersInput?: ManagedSeller[],
  catalogInput?: MasterCatalogProduct[]
): { status: BuyBoxStatus; winnerPrice: number | null; competitorsCount: number } {
  if (offer.status !== 'active' || offer.stock <= 0) {
    return { status: 'out_of_stock', winnerPrice: null, competitorsCount: 0 }
  }
  const result = resolveProductBuyBox(
    { id: offer.masterProductId },
    allOffersInput,
    allSellersInput,
    catalogInput
  )
  if (!result.winner) {
    return { status: 'out_of_stock', winnerPrice: null, competitorsCount: 0 }
  }
  if (result.totalOffers <= 1) {
    return { status: 'no_competition', winnerPrice: result.winner.effectivePrice, competitorsCount: 0 }
  }
  const isWinning = result.winner.offer.id === offer.id
  return {
    status: isWinning ? 'winning' : 'losing',
    winnerPrice: result.winner.effectivePrice,
    competitorsCount: result.totalOffers - 1,
  }
}
