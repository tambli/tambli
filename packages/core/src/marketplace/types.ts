/* ==========================================================================
   TAMBLI MARKETPLACE — CORE DOMAIN TYPES
   Domínio Único: SELLER -> STORE -> PRODUCT -> OFFER -> INVENTORY
   Compartilhado entre:
   - apps/marketplace (porta 5177: Central do Vendedor)
   - apps/site (porta 5173: Marketplace Público)
   ========================================================================== */

export interface Seller {
  id: string
  legal_name: string
  trade_name: string
  document: string // CNPJ / CPF
  email: string
  phone: string
  status: 'active' | 'pending' | 'suspended'
  commission_rate: number
  created_at: string
  updated_at: string
}

export interface Store {
  id: string
  seller_id: string
  name: string
  slug: string
  description: string
  logo_url: string
  banner_url: string
  verified: boolean
  rating: number
  review_count: number
  city: string
  state: string
  created_at: string
  updated_at: string
}

export interface SellerLocation {
  id: string
  seller_id: string
  name: string
  zip_code: string
  street: string
  number: string
  complement?: string
  neighborhood: string
  city: string
  state: string
  is_default: boolean
  created_at: string
}

export interface MarketplaceCatalogProduct {
  id: string
  sku: string
  title: string
  brand: string
  model: string
  category: string
  category_id?: string
  description: string
  images: string[]
  attributes: Record<string, string>
  weight_kg: number
  width_cm: number
  height_cm: number
  length_cm: number
  ncm?: string
  origin?: string
  created_at: string
  updated_at: string
}

export type OfferStatus = 'active' | 'paused' | 'out_of_stock' | 'moderation' | 'rejected'

export interface MarketplaceOffer {
  id: string
  product_id: string
  seller_id: string
  store_id: string
  price: number
  promotional_price: number | null
  status: OfferStatus
  stock: number
  reserved_stock: number
  commission_rate: number
  created_at: string
  updated_at: string
}

export interface ResolvedMarketplaceItem {
  offer: MarketplaceOffer
  product: MarketplaceCatalogProduct
  store: Store
  seller: Seller
}

export type SellerOrderStatus =
  | 'paid'                   // 1. Nova Venda (Pedido Confirmado)
  | 'preparing'              // 2. Em Preparação (Separação iniciada)
  | 'packed'                 // 3. Pronto para envio (Embalado)
  | 'ready_to_ship'          // Compatibilidade legado
  | 'label_generated'        // 4. Etiqueta gerada (Melhor Envio / Rastreio salvo)
  | 'label_printed'          // 5. Etiqueta impressa (Aguardando entrega no ponto)
  | 'dispatched_by_seller'   // 6. Declarado despachado pelo vendedor (Aguardando transportadora)
  | 'shipped'                // Compatibilidade legado
  | 'in_transit'             // 7. Postado / Coletado (Primeiro bip auditável da transportadora)
  | 'out_for_delivery'       // 8. Saiu para entrega
  | 'delivered'              // 9. Entregue ao comprador
  | 'completed'              // 10. Compra concluída
  | 'cancelled'
  | 'refunded'

export interface OrderTimelineEvent {
  status: SellerOrderStatus
  title: string
  description: string
  actor: 'seller' | 'buyer' | 'carrier' | 'system'
  timestamp: string
}

export interface SellerOrderItem {
  offer_id: string
  product_id: string
  title: string
  sku: string
  unit_price: number
  quantity: number
  image?: string
}

export interface SellerOrder {
  id: string
  master_order_id: string
  order_number: string
  seller_id: string
  store_id: string
  buyer_name: string
  buyer_email: string
  buyer_phone: string
  shipping_address: {
    street: string
    number: string
    complement?: string
    neighborhood: string
    city: string
    state: string
    zip_code: string
  }
  items: SellerOrderItem[]
  subtotal: number
  shipping_cost: number
  commission_amount: number
  net_amount: number
  total: number
  payment_method: 'pix' | 'credit_card' | 'boleto'
  payment_status: 'pending' | 'approved' | 'failed'
  shipping_method: string
  status: SellerOrderStatus
  tracking_code?: string
  label_url?: string
  deadline: string
  created_at: string
  updated_at: string
  prepared_at?: string
  packed_at?: string
  label_generated_at?: string
  label_printed_at?: string
  dispatched_at?: string
  in_transit_at?: string
  delivered_at?: string
  timeline?: OrderTimelineEvent[]
}

export interface MarketplaceShipment {
  id: string
  seller_order_id: string
  seller_id: string
  carrier: string
  service: string
  tracking_code: string
  label_reference: string
  label_url: string
  status: 'pending' | 'printed' | 'collected' | 'in_transit' | 'delivered' | 'failed'
  created_at: string
  updated_at: string
}

export interface MarketplaceReturn {
  id: string
  seller_order_id: string
  seller_id: string
  buyer_name: string
  reason: string
  status: 'requested' | 'approved' | 'rejected' | 'in_transit' | 'received' | 'refunded'
  reverse_tracking_code?: string
  refund_amount: number
  created_at: string
  updated_at: string
}

export interface FinancialTransaction {
  id: string
  order_id?: string
  description: string
  amount: number
  type: 'sale' | 'commission' | 'payment_fee' | 'refund' | 'adjustment' | 'release' | 'transfer' | 'credit' | 'debit'
  category?: 'sale' | 'commission' | 'fee' | 'refund' | 'adjustment' | 'release' | 'transfer'
  status: 'completed' | 'pending' | 'scheduled' | 'withheld'
  date: string
}

export interface ScheduledPayoutBatch {
  id: string
  date_display: string
  amount: number
  sales_count: number
  status: 'scheduled' | 'estimated' | 'paid'
  orders: {
    id: string
    title: string
    gross_amount: number
    net_amount: number
    delivered_at?: string
    eligible_release_at: string
  }[]
}

export interface ReceivableDetail {
  order_id: string
  product_title: string
  gross_amount: number
  shipping_cost: number
  payment_fee: number
  commission_rate: number
  commission_amount: number
  adjustment_amount: number
  net_amount: number
  delivered_at: string
  protection_ends_at: string
  eligible_release_at: string
  status: 'in_protection' | 'scheduled' | 'available' | 'withheld' | 'refunded'
  status_label: string
  withheld_reason?: string
}

export interface SellerFinancialLedger {
  seller_id: string
  available_balance: number       // Disponível para transferência imediata
  to_release_balance: number      // A liberar (em período de proteção CDC D+8 ou em trânsito)
  scheduled_balance: number       // Programado (lote com data/horário confirmado pelo provedor)
  withheld_balance: number        // Retido (sob mediação/devolução aberta ou risco)
  total_receivable: number        // Total líquido a receber
  transferred_balance: number     // Histórico total transferido
  payout_batches: ScheduledPayoutBatch[]
  receivables: ReceivableDetail[]
  transactions: FinancialTransaction[]
}
