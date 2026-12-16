import type { Product } from '../types/database'
import { normalizeCommerce, cleanProductTitle, normalizeShowcase } from '../../../../packages/core/src/productCommerce'
import {
  matchesCategoryRules,
  type CategoryRule,
  type RuleOperator,
  type LinkingMode
} from '../../../../packages/core/src/categoryRules'
import { resolveCategoryDisplayName } from './categories'
import {
  marketplaceCoreService,
  type ResolvedMarketplaceItem,
  unifiedCatalogService,
  type UnifiedProduct,
} from '@tambli/core'

import { supabase } from '../lib/supabase'

type StorefrontRow = {
  product?: Record<string, unknown> | null
  store_meta?: Record<string, unknown> | null
  created_at?: string | null
  [key: string]: unknown
}

// Compatibilidade temporária para telas legadas. Não cria sessão de catálogo
// nem usa credenciais de teste; as regras RLS continuam sendo aplicadas.
export const storeClient = supabase
export async function ensureCatalogAuth() {}

/**
 * A view `storefront_products` pode existir em dois formatos:
 *  - canônico (migrations 025/030): `{ product, store_meta, created_at }`
 *  - achatado (view aplicada em ambientes legados): colunas diretas do produto
 * Normalizamos os dois para o mesmo objeto antes de mapear.
 */
function storefrontProduct(row: StorefrontRow) {
  if (row.product && typeof row.product === 'object') {
    return { ...(row.product as Record<string, unknown>), store_meta: row.store_meta || undefined }
  }

  const { product: _product, store_meta, ...flat } = row as Record<string, any>
  const meta = store_meta && typeof store_meta === 'object'
    ? store_meta
    : {
        slug: flat.slug,
        published: flat.is_site_published !== false && String(flat.status || '').toLowerCase() !== 'inactive',
        specifications: flat.attributes,
        sale_price: flat.site_price,
        promotional_price: flat.promo_price,
      }

  return { ...flat, store_meta: meta }
}

// Catálogo gerenciado exclusivamente pelo HUB/Supabase — sem produtos hardcoded
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const HUB_FALLBACK_PRODUCTS: Product[] = []

/**
 * Mapeia o produto garantindo a integridade dos dados:
 * - CUSTO DE COMPRA (cost_purchase) — interno / operacional
 * - PREÇO DE VENDA (sale_price / sell_price) — exibido ao cliente na loja
 * - PREÇO PROMOCIONAL (promotional_price / promo_price) — promoções ativas
 */
function parseCatalogValue(value: unknown): unknown {
  if (typeof value !== 'string') return value
  try { return JSON.parse(value) } catch { return value }
}

function mediaUrls(value: unknown): string[] {
  const parsed = parseCatalogValue(value)
  const entries = Array.isArray(parsed) ? parsed : parsed ? [parsed] : []
  return entries.flatMap((entry) => {
    if (typeof entry === 'string') return entry.trim() ? [entry] : []
    if (!entry || typeof entry !== 'object') return []
    const media = entry as Record<string, unknown>
    return ['url', 'src', 'publicUrl', 'public_url'].flatMap((key) => {
      const url = media[key]
      return typeof url === 'string' && url.trim() ? [url] : []
    })
  })
}

function mapProduct(p: any): Product {
  if (!p) return p

  const rawMeta = parseCatalogValue(p.store_meta)
  const meta = Array.isArray(rawMeta) ? rawMeta[0] : rawMeta as any
  const rawPrice = meta?.sale_price ?? p.site_price ?? p.sell_price ?? p.sale_price ?? p.price
  const salePrice = (rawPrice !== undefined && rawPrice !== null && Number(rawPrice) > 0)
    ? Number(rawPrice)
    : (p.cost_purchase ? Number((Number(p.cost_purchase) * 1.6).toFixed(2)) : 149.90)

  const promoPrice = meta?.promotional_price ?? (p.promotional_price ?? p.promo_price ?? null)
  const images = mediaUrls(p.images)

  const specs = (parseCatalogValue(meta?.specifications) || {}) as Record<string, any>
  const galleryImages = specs && typeof specs === 'object' && !Array.isArray(specs)
    ? mediaUrls(specs.gallery_images)
    : []
  const commerceData = meta?.seo?.commerce || (specs && typeof specs === 'object' && !Array.isArray(specs) ? specs.commerce : null) || meta?.commercial_settings || {}
  const freeShipping = Boolean(meta?.seo?.freeShipping ?? (specs && typeof specs === 'object' && !Array.isArray(specs) ? specs.freeShipping : null) ?? p.free_shipping ?? commerceData.freeShipping)

  return {
    ...p,
    name: cleanProductTitle(meta?.seo?.store_name || p.name),
    commerce: normalizeCommerce({
      freeShipping,
      ...commerceData
    }),
    price: salePrice,
    sell_price: salePrice,
    promo_price: promoPrice && Number(promoPrice) > 0 ? Number(promoPrice) : null,
    // O custo de compra é interno e nunca chega ao catálogo público.
    cost_purchase: 0,
    stock: typeof p.stock === 'number'
      ? Math.max(0, Number(p.stock) - (Number(p.reserved_stock) || 0))
      : Math.max(0, Number(p.stock_quantity) || 0),
    sku: p.sku || '',
    ean: p.ean || p.barcode || '',
    barcode: p.ean || p.barcode || '',
    brand: p.brand || 'Tambli',
    model: p.model || '',
    category: resolveCategoryDisplayName(p.category || (p.category_id ? 'Loja' : 'Ferramentas')),
    weight: p.weight ? Number(p.weight) : null,
    length: p.length ? Number(p.length) : null,
    width: p.width ? Number(p.width) : null,
    height: p.height ? Number(p.height) : null,
    video_url: p.video_url || meta?.video_url || (typeof specs === 'object' && !Array.isArray(specs) ? specs.video_url : null) || meta?.seo?.video_url || meta?.seo?.commerce?.video_url || '',
    status: p.status || 'active',
    slug: meta?.slug || slugify(p.name) || p.slug || p.id,
    image_url: meta?.seo?.store_image || p.main_image || p.image_url || galleryImages[0] || images[0] || 'https://images.unsplash.com/photo-1504148455328-c376907d081c?w=600&auto=format&fit=crop&q=80',
    images: [...new Set([meta?.seo?.store_image || p.main_image || p.image_url || galleryImages[0] || images[0], ...galleryImages, ...images].filter(Boolean))],
    short_description: meta?.short_description || p.short_description || '',
    description: meta?.store_description || p.notes || p.description || '',
    specifications: Array.isArray(specs)
      ? specs
      : (Array.isArray(specs?.product_specifications)
        ? specs.product_specifications.map((item: any) => `${item.label}: ${item.value}`)
        : (Array.isArray(p.specifications) ? p.specifications : [])),
    editorial_showcase: (() => {
      const rawShowcase = {
        ...((meta?.seo?.editorial_showcase && typeof meta.seo.editorial_showcase === 'object') ? meta.seo.editorial_showcase : {}),
        ...((specs?.editorial_showcase && typeof specs.editorial_showcase === 'object') ? specs.editorial_showcase : {}),
        ...(((p as any).editorial_showcase && typeof (p as any).editorial_showcase === 'object') ? (p as any).editorial_showcase : {})
      }
      const normalized = normalizeShowcase(rawShowcase, meta?.seo?.store_name || p.name, [...new Set([meta?.seo?.store_image || p.main_image || p.image_url || galleryImages[0] || images[0], ...galleryImages, ...images].filter(Boolean))])
      const presentationImages = Array.isArray(rawShowcase.presentation_images)
        ? rawShowcase.presentation_images.filter((image: unknown): image is string => typeof image === 'string' && image.trim().length > 0).slice(0, 3)
        : []
      return { ...normalized, presentation_images: presentationImages }
    })(),
    product_type: (p.product_type || meta?.product_type || meta?.seo?.product_type || specs?.product_type || 'physical').toLowerCase(),
    digital_url: p.digital_url || meta?.digital_url || specs?.digital_url || '',
    digital_instructions: p.digital_instructions || meta?.digital_instructions || specs?.digital_instructions || '',
    store_meta: meta || undefined
  }
}

function mapMarketplaceResolvedItem(item: ResolvedMarketplaceItem): Product {
  const { product, offer, store, seller } = item
  const salePrice = Number(offer.price) || 0
  const promoPrice = offer.promotional_price && Number(offer.promotional_price) > 0 ? Number(offer.promotional_price) : null
  const images = (product.images && product.images.length > 0)
    ? product.images
    : ['https://images.unsplash.com/photo-1504148455328-c376907d081c?w=600&auto=format&fit=crop&q=80']
  const slug = slugify(product.title)
  const specsList = Object.entries(product.attributes || {}).map(([k, v]) => `${k}: ${v}`)

  return {
    id: product.id,
    sku: product.sku,
    name: product.title,
    brand: product.brand || 'Teknix Pro',
    model: product.model || '',
    category: resolveCategoryDisplayName(product.category),
    description: product.description,
    short_description: product.description ? product.description.slice(0, 150) : '',
    price: salePrice,
    sell_price: salePrice,
    promo_price: promoPrice,
    cost_purchase: 0,
    stock: offer.status === 'active' ? offer.stock : 0,
    status: offer.status === 'active' && offer.stock > 0 ? 'active' : 'paused',
    slug,
    image_url: images[0],
    images,
    specifications: specsList,
    product_type: 'physical',
    weight: product.weight_kg,
    width: product.width_cm,
    height: product.height_cm,
    length: product.length_cm,
    commerce: normalizeCommerce({
      freeShipping: salePrice > 199,
      ratingScore: store.rating || 4.9,
      ratingCount: store.review_count || 120,
    }),
    store_meta: {
      published: offer.status === 'active' && offer.stock > 0,
      slug,
      store_name: product.title,
    },
    is_site_published: offer.status === 'active' && offer.stock > 0,
    // Vínculo relacional canônico do Marketplace
    store_id: store.id,
    seller_id: seller.id,
    store_name: store.name,
    store_slug: store.slug,
    store_verified: store.verified,
    store_rating: store.rating,
    store_review_count: store.review_count,
    offer_id: offer.id,
  } as any
}

function mapUnifiedProduct(u: UnifiedProduct): Product {
  const salePrice = Number(u.price) || 0
  const promoPrice = u.promotional_price && Number(u.promotional_price) > 0 ? Number(u.promotional_price) : null
  const images = (u.images && u.images.length > 0)
    ? u.images
    : (u.image_url ? [u.image_url] : ['https://images.unsplash.com/photo-1504148455328-c376907d081c?w=600&auto=format&fit=crop&q=80'])
  const slug = slugify(u.title || u.name)
  const specsList = Object.entries(u.attributes || {}).map(([k, v]) => `${k}: ${v}`)

  return {
    id: u.id,
    sku: u.sku,
    name: cleanProductTitle(u.title || u.name || 'Produto'),
    brand: u.brand || 'Teknix Pro',
    model: u.model || '',
    category: resolveCategoryDisplayName(u.category || 'Geral'),
    description: u.description || '',
    short_description: u.description ? u.description.slice(0, 150) : '',
    price: salePrice,
    sell_price: salePrice,
    promo_price: promoPrice,
    cost_purchase: 0,
    stock: u.stock !== undefined ? u.stock : 10,
    status: u.status || 'active',
    slug,
    image_url: images[0],
    images,
    specifications: specsList,
    product_type: 'physical',
    commerce: normalizeCommerce({
      freeShipping: salePrice > 199,
      ratingScore: 4.9,
      ratingCount: 84,
    }),
    store_meta: {
      published: u.status === 'active' && u.is_site_published !== false,
      slug,
      store_name: u.title || u.name,
    },
    is_site_published: u.is_site_published !== false,
  } as any
}

function normalizeSearchValue(value?: string | null) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function slugify(value?: string | null) {
  return normalizeSearchValue(value).replace(/\s+/g, '-')
}

function matchesNormalizedToken(rawValue: unknown, token: string | null | undefined) {
  if (!token) return true

  const normalizedToken = normalizeSearchValue(token)
  if (!normalizedToken) return true

  const values = [String(rawValue ?? ''), slugify(String(rawValue ?? ''))]
  return values.some((value) => {
    const normalized = normalizeSearchValue(value)
    if (!normalized) return false
    return normalized === normalizedToken || normalized.includes(normalizedToken) || normalizedToken.includes(normalized)
  })
}

export async function getProducts(options?: {
  segment?: string
  category?: string
  brand?: string
  search?: string
  storeSlug?: string
  sort?: 'relevance' | 'price_asc' | 'price_desc' | 'newest'
  limit?: number
  offset?: number
  featured?: boolean
  onlyPublished?: boolean
  categoryRules?: CategoryRule[] | { brand?: string; name?: string; min_price?: number; max_price?: number; in_stock?: boolean }
  categoryOperator?: RuleOperator
  categoryLinkingMode?: LinkingMode
  manualProductIds?: string[]
  excludedProductIds?: string[]
}) {
  let dbData: any[] = []
  let unifiedItems: any[] = []
  const isDev = Boolean((import.meta as any).env?.DEV)

  // 1. Fonte oficial de produção: catálogo publicado no Supabase.
  //    O JSON dev-only (`/api/unified-products`) NÃO pode ser fonte primária
  //    em produção — ele não existe no build da Vercel.
  try {
    let query = supabase
      .from('storefront_products')
      .select('*')
      .order('created_at', { ascending: false })

    if (options?.limit) {
      query = query.range(options.offset || 0, (options.offset || 0) + options.limit - 1)
    }

    const { data, error } = await query

    if (!error && data && data.length > 0) {
      dbData = data.map(storefrontProduct)
    } else if (error) {
      console.warn('[getProducts] Catálogo Supabase indisponível:', error.message)
    }
  } catch (err) {
    console.warn('Erro na consulta do catálogo:', err)
  }

  // 2. Fallback exclusivo de desenvolvimento local quando o Supabase está vazio.
  if (dbData.length === 0 && isDev) {
    try {
      unifiedItems = await unifiedCatalogService.getProducts()
    } catch (err) {
      console.warn('[getProducts] Erro ao carregar catálogo unificado (dev):', err)
    }
  }

  let mapped = dbData.map(mapProduct)

  // 3. Ofertas simuladas do Marketplace (localStorage) só existem em dev.
  //    Em produção o Marketplace deve ler as ofertas reais do Supabase.
  if (isDev) {
    const mpItems = marketplaceCoreService.getResolvedItems({
      onlyActive: options?.onlyPublished !== false,
      storeSlug: options?.storeSlug,
      search: options?.search,
    })
    const mappedMp = mpItems.map(mapMarketplaceResolvedItem)

    const existingKeys = new Set(mapped.map((p) => String(p.sku || p.id).toLowerCase()))
    for (const mpProd of mappedMp) {
      const key = String(mpProd.sku || mpProd.id).toLowerCase()
      if (!existingKeys.has(key)) {
        mapped.push(mpProd)
        existingKeys.add(key)
        if (mpProd.id) existingKeys.add(String(mpProd.id).toLowerCase())
        if (mpProd.sku) existingKeys.add(String(mpProd.sku).toLowerCase())
      }
    }
  }

  // 4. Mescla produtos do Catálogo Unificado (apenas fallback de dev).
  if (unifiedItems.length > 0) {
    const existingKeys = new Set(mapped.map((p) => String(p.sku || p.id).toLowerCase()))
    const mappedUnified = unifiedItems.map(mapUnifiedProduct)
    for (const uProd of mappedUnified) {
      const key = String(uProd.sku || uProd.id).toLowerCase()
      if (!existingKeys.has(key)) {
        mapped.push(uProd)
        existingKeys.add(key)
        if (uProd.id) existingKeys.add(String(uProd.id).toLowerCase())
        if (uProd.sku) existingKeys.add(String(uProd.sku).toLowerCase())
      }
    }
  }

  // Filtro de publicação: oculta apenas se o lojista despublicou explicitamente no HUB ou no FLOW
  if (options?.onlyPublished !== false) {
    mapped = mapped.filter(p => p.store_meta?.published !== false && (p as any).is_site_published !== false)
  }

  // Filtro específico por Loja/Vendedor do Marketplace
  if (options?.storeSlug) {
    mapped = mapped.filter(p => (p as any).store_slug === options.storeSlug)
  }

  const segmentTerm = options?.segment || options?.category
  const searchTerm = options?.search || options?.brand

  if (segmentTerm || searchTerm || options?.categoryRules || options?.manualProductIds) {
    mapped = mapped.filter((product) => {
      const pId = String(product.id)
      if (options?.excludedProductIds?.includes(pId)) {
        return false
      }

      // Se for vínculo manual explícito
      if (options?.manualProductIds?.includes(pId)) {
        return true
      }

      let categoryMatches = true

      if (options?.categoryRules && Array.isArray(options.categoryRules) && options.categoryRules.length > 0) {
        const op = options.categoryOperator || 'OR'
        categoryMatches = matchesCategoryRules(product, options.categoryRules as CategoryRule[], op).matched
      } else if (options?.categoryRules && !Array.isArray(options.categoryRules)) {
        const rules = options.categoryRules as any
        const productPrice = Number(product.promo_price ?? product.price ?? 0)
        categoryMatches = (
          (!rules.brand || normalizeSearchValue(product.brand).includes(normalizeSearchValue(rules.brand))) &&
          (!rules.name || normalizeSearchValue(product.name).includes(normalizeSearchValue(rules.name))) &&
          (rules.min_price == null || productPrice >= rules.min_price) &&
          (rules.max_price == null || productPrice <= rules.max_price) &&
          (!rules.in_stock || Number(product.stock || 0) > 0)
        )
      } else if (segmentTerm) {
        categoryMatches = [
          product.category,
          product.category_id,
          product.name,
          product.brand,
          product.model,
          product.slug,
          product.store_meta?.category_id,
          product.store_meta?.segment_id,
          ...(Array.isArray(product.store_meta?.specifications?.additional_categories) ? product.store_meta.specifications.additional_categories : []),
        ].some((value) => matchesNormalizedToken(value, segmentTerm))
      }

      const brandMatches = !options?.brand || [
        product.brand,
        product.name,
        product.category,
        product.model,
      ].some((value) => matchesNormalizedToken(value, options.brand))

      const searchMatches = !searchTerm || (() => {
        const normTerm = normalizeSearchValue(searchTerm)
        if (!normTerm) return true

        const fullProductText = normalizeSearchValue([
          product.name,
          product.sku,
          product.brand,
          product.category,
          product.model,
          product.slug,
          product.short_description,
          product.description
        ].join(' '))

        if (fullProductText.includes(normTerm)) return true

        const words = normTerm.split(/\s+/).filter(w => w.length > 1)
        if (words.length === 0) return true

        return words.every(word => fullProductText.includes(word))
      })()

      return categoryMatches && brandMatches && searchMatches
    })
  }

  // Ordenação por preço de venda em memória caso solicitado
  if (options?.sort === 'price_asc') {
    mapped.sort((a, b) => (a.price || 0) - (b.price || 0))
  } else if (options?.sort === 'price_desc') {
    mapped.sort((a, b) => (b.price || 0) - (a.price || 0))
  }

  return mapped
}

export async function getProductById(id: string) {
  if (!id) return null

  const cleanId = id.trim()
  const cleanSlug = slugify(cleanId)
  const isDev = Boolean((import.meta as any).env?.DEV)

  try {
    // A view pública remove custos e demais campos operacionais antes da resposta.
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleanId)
    const { data: rows, error: rowsErr } = await supabase.from('storefront_products')
      .select('*')
      .limit(200)

    let allProds: any[] = []
    if (!rowsErr && rows && rows.length > 0) {
      allProds = rows.map(storefrontProduct)
    } else if (rowsErr) {
      // Fallback resiliente enquanto a view não existir no banco
      const { data: legacyProds } = await supabase
        .from('products')
        .select('*, product_store_metadata(*)')
        .eq('status', 'active')
        .limit(200)
      if (legacyProds && legacyProds.length > 0) {
        allProds = legacyProds.map((p: any) => {
          const meta = Array.isArray(p.product_store_metadata) ? p.product_store_metadata[0] : p.product_store_metadata
          const { cost_purchase, freight_purchase, packaging_cost, other_costs, supplier_id, notes, ...safeProduct } = p
          return { ...safeProduct, store_meta: meta || undefined }
        })
      }
    }

    if (allProds.length > 0) {
      const found = allProds.find((p: any) => {
        const meta = Array.isArray(p.store_meta) ? p.store_meta[0] : p.store_meta
        const pSlug = meta?.slug || slugify(p.name)
        return pSlug === cleanSlug || pSlug === cleanId || slugify(p.name) === cleanSlug ||
          (isUuid && p.id === cleanId) || String(p.sku || '').toLowerCase() === cleanId.toLowerCase()
      })
      if (found) return mapProduct(found)
    }
  } catch (err) {
    console.warn('[getProductById] Erro ao buscar produto:', err)
  }

  // Fallbacks exclusivos de desenvolvimento local (dados simulados).
  if (isDev) {
    try {
      const unifiedProd = await unifiedCatalogService.getProductBySkuOrId(cleanId)
      if (unifiedProd) return mapUnifiedProduct(unifiedProd)
    } catch (err) {
      console.warn('[getProductById] Erro no catálogo unificado (dev):', err)
    }

    const directMp = marketplaceCoreService.getResolvedItemBySkuOrId(cleanId)
    if (directMp) return mapMarketplaceResolvedItem(directMp)

    const allMp = marketplaceCoreService.getResolvedItems({ onlyActive: false })
    const foundMp = allMp.find((i) => slugify(i.product.title) === cleanSlug || i.product.sku.toLowerCase() === cleanId.toLowerCase())
    if (foundMp) return mapMarketplaceResolvedItem(foundMp)
  }

  return null
}

export async function getProductBySku(sku: string) {
  return getProductById(sku)
}

export async function getFeaturedProducts(limit = 4) {
  return getProducts({ limit })
}

export async function getProductsBySegment(segment: string, limit = 8) {
  return getProducts({ segment, limit })
}

export interface StoreCategory {
  id: string
  name: string
  slug: string
  icon?: string
  image_url?: string
  parent_id?: string | null
  display_order?: number
  active?: boolean
}

/**
 * Busca as categorias da origem única usada no menu, filtros e páginas (store_categories).
 * 100% dados reais do Supabase cadastrados pelo usuário.
 */
export async function getStoreCategories(): Promise<StoreCategory[]> {
  try {
    const { data, error } = await supabase
      .from('store_categories')
      .select('*')
      .order('sort_order', { ascending: true })

    if (error || !data || data.length === 0) {
      return []
    }

    return data.map((c: any) => ({
      id: c.id,
      name: c.name,
      slug: c.slug || c.id,
      icon: c.icon,
      image_url: c.image_url,
      parent_id: c.parent_id,
      display_order: c.sort_order,
      active: c.status === 'active' || c.active === true,
    }))
  } catch (err) {
    console.error('Erro ao buscar categorias do banco:', err)
    return []
  }
}
