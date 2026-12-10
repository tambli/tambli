export type BillingContext = 'platform_billing' | 'customer_checkout'

export type PaymentStatus = 
  | 'pending'
  | 'processing'
  | 'paid'
  | 'failed'
  | 'cancelled'
  | 'expired'
  | 'refunded'

export interface CheckoutItem {
  sku: string
  name: string
  plan?: string
  price: number
  quantity: number
}

export interface PlayBusinessInfo {
  id: string
  trade_name: string
  slug?: string
}

export interface PlayCheckoutSession {
  id: string
  billing_context: BillingContext
  origin: string
  reference_id: string | null
  items: CheckoutItem[]
  subtotal: number
  discount_amount: number
  shipping_amount: number
  total_amount: number
  currency: string
  payment_methods_allowed: string[]
  payment_status: PaymentStatus
  paid_at: string | null
  expires_at: string
  success_url?: string
  cancel_url?: string
  customer_snapshot: {
    name?: string
    email?: string
    document?: string
    phone?: string
  }
  metadata: {
    module_key?: string
    plan_type?: string
    module_title?: string
    [key: string]: any
  }
  business: PlayBusinessInfo
}

export interface PaymentIntentResult {
  success: boolean
  paymentMethod: 'pix' | 'credit_card'
  paymentId?: string
  pixQrCode?: string
  pixCopiaECola?: string
  status: PaymentStatus
  message?: string
}
