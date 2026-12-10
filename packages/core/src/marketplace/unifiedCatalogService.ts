/* ==========================================================================
   TAMBLI UNIFIED CATALOG SERVICE
   Sincronização cross-origin e cross-port entre:
   - HUB (porta 5174: http://localhost:5174/hub/produtos)
   - SITE PÚBLICO (porta 5173: http://localhost:5173/)
   Garante que todo produto cadastrado apareça imediatamente na vitrine oficial.
   ========================================================================== */

export interface UnifiedProduct {
  id: string
  sku: string
  title: string
  name?: string
  brand: string
  model?: string
  category: string
  price: number
  promotional_price?: number | null
  stock: number
  status: 'active' | 'paused' | 'draft' | 'inactive'
  is_site_published?: boolean
  images: string[]
  image_url?: string
  description?: string
  attributes?: Record<string, string>
  created_at?: string
  updated_at?: string
}

const LOCAL_STORAGE_KEY = 'tambli_unified_catalog_cache'
const BROADCAST_CHANNEL_NAME = 'tambli_unified_sync_channel'

class UnifiedCatalogService {
  private memoryCache: UnifiedProduct[] = []
  private channel: BroadcastChannel | null = null

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(LOCAL_STORAGE_KEY)
        if (saved) {
          this.memoryCache = JSON.parse(saved)
        }
      } catch {
        // ignore
      }

      try {
        if ('BroadcastChannel' in window) {
          this.channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME)
          this.channel.onmessage = (event) => {
            if (event.data?.type === 'CATALOG_UPDATED') {
              this.fetchFromApi().catch(() => {})
              window.dispatchEvent(new CustomEvent('tambli:catalog-synced', { detail: event.data.products }))
            }
          }
        }
      } catch {
        // ignore
      }
    }
  }

  /**
   * Busca a lista unificada de produtos.
   * Tenta via API local do Vite (porta 5173, com fallback para 5174).
   */
  async getProducts(): Promise<UnifiedProduct[]> {
    try {
      const apiProds = await this.fetchFromApi()
      if (apiProds && apiProds.length > 0) {
        return apiProds
      }
    } catch {
      // ignore
    }
    return this.memoryCache
  }

  /**
   * Publica ou atualiza um produto na rede unificada.
   * Envia para a API local, grava no cache e notifica todas as abas/portas.
   */
  async publishProduct(product: Partial<UnifiedProduct> & { title: string; price: number }): Promise<UnifiedProduct> {
    const now = new Date().toISOString()
    const finalId = product.id || `up-${Date.now().toString(36)}`
    const finalSku = product.sku || `TK-${Date.now().toString(36).toUpperCase()}`

    const item: UnifiedProduct = {
      id: finalId,
      sku: finalSku,
      title: product.title,
      name: product.name || product.title,
      brand: product.brand || 'Teknix Pro',
      model: product.model || '',
      category: product.category || 'Geral',
      price: product.price,
      promotional_price: product.promotional_price || null,
      stock: product.stock !== undefined ? product.stock : 10,
      status: product.status || 'active',
      is_site_published: product.is_site_published !== false,
      images: product.images && product.images.length > 0
        ? product.images
        : ['https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=600&q=80'],
      image_url: product.image_url || (product.images?.[0]) || 'https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=600&q=80',
      description: product.description || '',
      attributes: product.attributes || {},
      created_at: product.created_at || now,
      updated_at: now,
    }

    // 1. Atualiza memória e localStorage local
    const existingIndex = this.memoryCache.findIndex((p) => p.id === item.id || p.sku === item.sku)
    if (existingIndex >= 0) {
      this.memoryCache[existingIndex] = item
    } else {
      this.memoryCache.unshift(item)
    }
    this.persistLocal()

    // 2. Envia para a API do dev server (porta 5173 com fallback para 5174)
    await this.syncToApi(item)

    // 3. Notifica abas via BroadcastChannel
    try {
      this.channel?.postMessage({ type: 'CATALOG_UPDATED', product: item, products: this.memoryCache })
    } catch {
      // ignore
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('tambli:catalog-synced', { detail: this.memoryCache }))
    }

    return item
  }

  /**
   * Busca um produto específico pelo SKU ou ID.
   */
  async getProductBySkuOrId(skuOrId: string): Promise<UnifiedProduct | null> {
    const list = await this.getProducts()
    const clean = skuOrId.trim().toLowerCase()
    const cleanNormalized = clean.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-')

    return (
      list.find((p) => {
        const pId = String(p.id).toLowerCase()
        const pSku = String(p.sku || '').toLowerCase()
        const pTitle = (p.title || p.name || '').toLowerCase()
        const pSlug = pTitle.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-')

        return (
          pId === clean ||
          pSku === clean ||
          pSlug === clean ||
          pSlug === cleanNormalized ||
          pTitle.replace(/\s+/g, '-') === clean ||
          (p.name && p.name.toLowerCase().replace(/\s+/g, '-') === clean)
        )
      }) || null
    )
  }

  private getEndpoints(): string[] {
    const list: string[] = []
    if (typeof window !== 'undefined' && window.location?.origin) {
      list.push(`${window.location.origin}/api/unified-products`)
    }
    list.push('http://localhost:5173/api/unified-products')
    list.push('http://localhost:5174/api/unified-products')
    return Array.from(new Set(list))
  }

  private async fetchFromApi(): Promise<UnifiedProduct[]> {
    const endpoints = this.getEndpoints()

    for (const url of endpoints) {
      try {
        const controller = new AbortController()
        const timeout = setTimeout(() => controller.abort(), 1500)
        const res = await fetch(url, { signal: controller.signal })
        clearTimeout(timeout)

        if (res.ok) {
          const data = await res.json()
          if (Array.isArray(data)) {
            this.memoryCache = data
            this.persistLocal()
            return data
          }
        }
      } catch {
        // tenta o próximo endpoint
      }
    }
    return this.memoryCache
  }

  private async syncToApi(product: UnifiedProduct) {
    const endpoints = this.getEndpoints()
    await Promise.allSettled(
      endpoints.map(async (url) => {
        try {
          const controller = new AbortController()
          const timeout = setTimeout(() => controller.abort(), 2000)
          await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(product),
            signal: controller.signal,
          })
          clearTimeout(timeout)
        } catch {
          // ignore
        }
      })
    )
  }

  private persistLocal() {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(this.memoryCache))
      } catch {
        // ignore
      }
    }
  }
}

export const unifiedCatalogService = new UnifiedCatalogService()
