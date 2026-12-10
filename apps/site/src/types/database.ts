import type { ProductCommerce } from '../../../../packages/core/src/productCommerce'
export interface Product {
  commerce?: ProductCommerce
  manage_stock?: boolean
  id: string
  name: string
  sku?: string
  brand?: string
  brand_logo?: string
  model?: string
  category?: string
  category_id?: string
  slug?: string
  price?: number
  sell_price?: number
  promo_price?: number
  status?: string
  notes?: string
  image_url?: string
  images?: string[]
  stock?: number
  cost_purchase?: number
  weight?: number
  height?: number
  width?: number
  length?: number
  ean?: string
  video_url?: string
  presentation_page_id?: string
  user_id?: string
  created_at?: string
  updated_at?: string
  featured?: boolean
  flash_sale?: boolean

  // Campos vindos de product_store_metadata (loja própria)
  description?: string
  short_description?: string
  specifications?: string[]
  editorial_showcase?: any
  store_meta?: {
    commercial_settings?: ProductCommerce
    slug?: string
    published?: boolean
    featured?: boolean
    flash_sale?: boolean
    short_description?: string
    store_description?: string
    specifications?: any
    segment_id?: string
    category_id?: string
    reviews_count?: number
    rating?: number
  }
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
  quantity: number
  price: number
}

export interface User {
  id: string
  email?: string
  role?: string
  blocked?: boolean
  created_at?: string
}
