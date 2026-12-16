import { supabase } from '../lib/supabase'

/**
 * Read model shared by the HUB operational screens.
 *
 * FLOW orders are the canonical cross-channel records. `store_orders` is kept
 * here only for backwards compatibility while older store checkouts migrate.
 * The source is intentionally retained so a legacy order is never mutated as
 * if it were an external-channel order (and vice-versa).
 */
export type UnifiedOrderSource = 'flow' | 'legacy-store'

export interface UnifiedOrderItem {
  id: string
  product_id: string | null
  product_name: string
  sku: string | null
  quantity: number
  price: number
  total: number
}

export interface UnifiedOrder {
  id: string
  source: UnifiedOrderSource
  order_number: string
  customer_name: string | null
  customer_email: string | null
  customer_phone: string | null
  customer_document: string | null
  subtotal: number
  shipping_cost: number
  discount: number
  total: number
  status: string
  payment_method: string | null
  payment_status: string
  payment_id: string | null
  shipping_method: string | null
  delivery_address: string | null
  origin: string
  channel: 'site' | 'mercadolivre' | 'shopee' | 'magalu' | 'amazon' | 'tiktok' | 'external'
  marketplace_account_id?: string | null
  account_name?: string | null
  seller_name?: string | null
  created_at: string
  updated_at: string
  tracking_code?: string | null
  label_url?: string | null
  notes?: string | null
  items?: UnifiedOrderItem[]
}

type MarketplaceRef = { id: string; name?: string | null; code?: string | null }
type MarketplaceAccountRef = { id: string; account_name?: string | null; marketplace_id?: string | null; seller_id?: string | null }

export type OrderChannel = UnifiedOrder['channel']

function number(value: unknown) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function normalizeOrderStatus(status: unknown): string {
  const value = String(status || '').toUpperCase()
  const statuses: Record<string, string> = {
    NOVO: 'pending',
    PENDENTE: 'pending',
    PAGO: 'paid',
    PAID: 'paid',
    AGUARDANDO_SEPARACAO: 'preparing',
    EM_SEPARACAO: 'preparing',
    SEPARADO: 'preparing',
    AGUARDANDO_EXPEDICAO: 'preparing',
    ETIQUETA_IMPRESSA: 'preparing',
    EMBALADO: 'preparing',
    ENVIADO: 'shipped',
    ENTREGUE: 'delivered',
    CANCELADO: 'cancelled',
    DEVOLVIDO: 'refunded',
  }
  return statuses[value] || String(status || 'pending').toLowerCase()
}

function paymentStatusFor(status: string, sourceValue?: unknown): string {
  const explicit = String(sourceValue || '').toLowerCase()
  if (explicit) return explicit
  if (['paid', 'preparing', 'shipped', 'delivered'].includes(status)) return 'approved'
  if (['cancelled', 'refunded'].includes(status)) return 'cancelled'
  return 'pending'
}

function getMarketplaceName(order: Record<string, any>, marketplaces: MarketplaceRef[]) {
  if (order.origin) return String(order.origin)
  const match = marketplaces.find((marketplace) => marketplace.id === order.marketplace_id)
  if (match?.code) return match.code
  if (match?.name) return match.name
  const ch = String(order.channel || '').toLowerCase()
  if (ch === 'site' || ch === 'loja_propria') return 'Nosso Site (TEKNIX)'
  const num = String(order.order_number || '').toUpperCase()
  if (num.startsWith('MLB-') || num.startsWith('ML-')) return 'Mercado Livre'
  if (num.startsWith('SHP-')) return 'Shopee'
  if (num.startsWith('AMZ-')) return 'Amazon'
  if (num.startsWith('MAG-')) return 'Magalu'
  return 'Nosso Site (TEKNIX)'
}

export function normalizeOrderChannel(value: unknown, fallback: OrderChannel = 'site'): OrderChannel {
  const normalized = String(value || '').trim().toLowerCase()
  if (!normalized) return fallback
  if (normalized.includes('mercado') || normalized === 'ml' || normalized.includes('mlb')) return 'mercadolivre'
  if (normalized.includes('shopee')) return 'shopee'
  if (normalized.includes('magalu')) return 'magalu'
  if (normalized.includes('amazon')) return 'amazon'
  if (normalized.includes('tiktok')) return 'tiktok'
  if (normalized.includes('site') || normalized.includes('loja') || normalized.includes('teknix') || normalized.includes('tambli')) return 'site'
  return fallback === 'site' ? 'external' : fallback
}

export function orderChannelLabel(channel: OrderChannel) {
  const labels: Record<OrderChannel, string> = {
    site: 'Loja Própria (SITE)',
    mercadolivre: 'Mercado Livre',
    shopee: 'Shopee',
    magalu: 'Magalu',
    amazon: 'Amazon',
    tiktok: 'TikTok Shop',
    external: 'Canal externo',
  }
  return labels[channel]
}

function normalizeFlowOrder(
  order: Record<string, any>,
  marketplaces: MarketplaceRef[],
  accounts: MarketplaceAccountRef[] = [],
): UnifiedOrder {
  const status = normalizeOrderStatus(order.status)
  const origin = getMarketplaceName(order, marketplaces)
  const channel = normalizeOrderChannel(origin, order.marketplace_id ? 'external' : 'site')
  const acc = order.marketplace_account_id
    ? accounts.find((a) => a.id === order.marketplace_account_id)
    : null
  const accountName = acc?.account_name || order.seller_name || (channel === 'site' ? 'Nosso Site (TEKNIX)' : null)
  return {
    id: String(order.id),
    source: 'flow',
    order_number: String(order.order_number || order.id),
    customer_name: order.customer_name || null,
    customer_email: order.customer_email || null,
    customer_phone: order.customer_phone || null,
    customer_document: order.customer_document || null,
    subtotal: number(order.subtotal ?? order.total_amount),
    shipping_cost: number(order.total_freight),
    discount: number(order.discount),
    total: number(order.total_amount ?? order.total),
    status,
    payment_method: order.payment_method || null,
    payment_status: paymentStatusFor(status, order.payment_status),
    payment_id: order.payment_id || null,
    shipping_method: order.carrier || order.shipping_method || null,
    delivery_address: order.delivery_address || order.notes || null,
    origin,
    channel,
    marketplace_account_id: order.marketplace_account_id || null,
    account_name: accountName,
    seller_name: order.seller_name || acc?.account_name || null,
    created_at: order.created_at || new Date(0).toISOString(),
    updated_at: order.updated_at || order.created_at || new Date(0).toISOString(),
    tracking_code: order.tracking_code || null,
    label_url: order.label_url || null,
    notes: order.notes || null,
    items: Array.isArray(order.order_items) ? order.order_items.map(normalizeOrderItem) : [],
  }
}

function normalizeLegacyOrder(order: Record<string, any>): UnifiedOrder {
  const origin = order.origin || 'Nosso Site (TEKNIX)'
  return {
    ...order,
    source: 'legacy-store',
    origin,
    channel: normalizeOrderChannel(origin, 'site'),
    account_name: order.seller_name || 'Nosso Site (TEKNIX)',
    seller_name: order.seller_name || null,
    total: number(order.total),
    subtotal: number(order.subtotal),
    shipping_cost: number(order.shipping_cost),
    discount: number(order.discount),
    status: normalizeOrderStatus(order.status),
    payment_status: paymentStatusFor(normalizeOrderStatus(order.status), order.payment_status),
    items: Array.isArray(order.items) ? order.items.map(normalizeOrderItem) : [],
  } as UnifiedOrder
}

function normalizeOrderItem(item: Record<string, any>): UnifiedOrderItem {
  const quantity = number(item.quantity) || 1
  const price = number(item.price ?? item.unit_price)
  return {
    id: String(item.id || `${item.product_id || item.sku || 'item'}-${quantity}`),
    product_id: item.product_id || null,
    product_name: item.product_name || item.products?.name || item.name || item.sku || 'Produto',
    sku: item.sku || null,
    quantity,
    price,
    total: number(item.total ?? item.total_price ?? price * quantity),
  }
}

export async function fetchUnifiedOrders(includeItems = false): Promise<UnifiedOrder[]> {
  const flowFields = includeItems ? '*, order_items(*)' : '*'
  const storeFields = includeItems ? '*, items:store_order_items(*)' : '*'
  const [flowResult, storeResult, marketplaceResult, accountsResult] = await Promise.all([
    supabase.from('orders').select(flowFields).order('created_at', { ascending: false }),
    supabase.from('store_orders').select(storeFields).order('created_at', { ascending: false }),
    supabase.from('marketplaces').select('id, name, code'),
    supabase.from('marketplace_accounts').select('id, account_name, marketplace_id, seller_id'),
  ])

  // A missing legacy table must not hide orders already synchronized by FLOW.
  if (flowResult.error) throw flowResult.error
  const marketplaces = (marketplaceResult.data || []) as MarketplaceRef[]
  const accounts = (accountsResult.data || []) as MarketplaceAccountRef[]
  const flowOrders = (flowResult.data || []).map((order) => normalizeFlowOrder(order as Record<string, any>, marketplaces, accounts))
  const legacyOrders = storeResult.error
    ? []
    : (storeResult.data || []).map((order) => normalizeLegacyOrder(order as Record<string, any>))

  return [...flowOrders, ...legacyOrders]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
}

export async function fetchUnifiedOrder(id: string, source: UnifiedOrderSource): Promise<UnifiedOrder | null> {
  if (source === 'legacy-store') {
    const { data, error } = await supabase
      .from('store_orders')
      .select('*, items:store_order_items(*)')
      .eq('id', id)
      .maybeSingle()
    if (error) throw error
    return data ? normalizeLegacyOrder(data as Record<string, any>) : null
  }

  const [{ data, error }, marketplaceResult] = await Promise.all([
    supabase.from('orders').select('*, order_items(*)').eq('id', id).maybeSingle(),
    supabase.from('marketplaces').select('id, name, code'),
  ])
  if (error) throw error
  return data ? normalizeFlowOrder(data as Record<string, any>, (marketplaceResult.data || []) as MarketplaceRef[]) : null
}

export function flowStatusForHubStatus(status: string): string {
  const map: Record<string, string> = {
    pending: 'NOVO',
    paid: 'PAGO',
    preparing: 'EM_SEPARACAO',
    shipped: 'ENVIADO',
    delivered: 'ENTREGUE',
    cancelled: 'CANCELADO',
    refunded: 'DEVOLVIDO',
  }
  return map[status] || status.toUpperCase()
}

/** HUB → FLOW server contract for the owned site publication channel. */
export async function updateSitePublication(productId: string, input: {
  published: boolean
  price?: number
  promotionalPrice?: number | null
  slug?: string
}) {
  const response = await fetch(`/api/products/${encodeURIComponent(productId)}/site-publication`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.error || 'Falha ao sincronizar a publicação do site no FLOW.')
  return payload as { ok: boolean; published: boolean; price: number | null; slug: string | null }
}

/** HUB → FLOW server contract for statuses of external-channel orders. */
export async function updateFlowShipmentStatus(orderId: string, newStatus: string) {
  const response = await fetch('/api/shipments/status', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId, newStatus: flowStatusForHubStatus(newStatus) }),
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.error || 'Falha ao atualizar o pedido no FLOW.')
  return payload as { success: boolean; orderId: string; newStatus: string }
}

