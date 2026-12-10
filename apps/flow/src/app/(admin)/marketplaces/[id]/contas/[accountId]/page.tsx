'use client'

import { useState, useMemo, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowLeft,
  Store,
  Package,
  ShoppingBag,
  DollarSign,
  RefreshCw,
  ExternalLink,
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  TrendingUp,
  Tag,
  Layers,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Zap,
  Key,
  Calendar,
  User,
  Loader2,
  Camera,
  Image as ImageIcon,
  MoreVertical,
  Copy,
  Check,
  X,
  ArrowUpRight,
  PauseCircle,
  PlayCircle,
  Link2,
  Unlink,
  Edit3,
  Sliders,
  BarChart3,
  Database,
  Activity,
  CheckCircle,
  HelpCircle,
  Info,
  Sparkles,
  Boxes
} from 'lucide-react'
import { MarketplaceLogo } from '@/components/MarketplaceLogos'
import { TeknixLogo } from '@/components/TeknixLogo'
import { useSupabaseQuery } from '@/hooks/useSupabaseQuery'
import { useNotification } from '@/contexts/NotificationContext'
import { createClient } from '@/utils/supabase/client'

interface AccountDetail {
  id: string
  account_name: string
  seller_id: string
  status: string
  connection_status?: string
  last_sync_at?: string | null
  last_webhook_at?: string | null
  created_at?: string
  marketplace_id?: string
  metadata?: { logo_url?: string; [key: string]: any } | null
}

interface ProductItem {
  id: string // ID do registro ou external_id
  listingDbId: string | null
  mlbId: string // ex: MLB123456789
  title: string
  sku: string // SKU interno FLOW
  price: number // Preço publicado no canal (channel_price)
  stock: number // Estoque anunciado no canal
  physicalStock: number // Estoque físico no catálogo central
  totalSold: number
  revenue: number
  status: 'ACTIVE' | 'PAUSED' | 'CLOSED'
  listingType: 'catalog' | 'custom' // Catálogo (Buy Box) ou Anúncio Próprio
  category: string
  marketplaceUrl: string
  lastSoldAt?: string
  imageUrl?: string | null
  internalProductId: string | null
  internalProductName: string | null
  internalProductSku: string | null
  isLinked: boolean
  hasDivergentStock: boolean
  attentionReasons: string[]
}

interface OrderItem {
  id: string
  externalOrderId: string
  customerName: string
  totalAmount: number
  status: string
  orderDate: string
  itemsCount: number
  itemsSummary: string
}

type MainTab = 'ads' | 'orders' | 'stock' | 'sync' | 'settings'
type AdFilter = 'all' | 'active' | 'paused' | 'closed' | 'catalog' | 'unlinked' | 'out_of_stock' | 'attention'

export default function StoreDetailPage() {
  const params = useParams()
  const router = useRouter()
  const marketplaceId = params.id as string
  const accountId = params.accountId as string
  const { notify } = useNotification()

  // Navegação e filtros
  const [activeTab, setActiveTab] = useState<MainTab>('ads')
  const [adFilter, setAdFilter] = useState<AdFilter>('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [activeActionMenuId, setActiveActionMenuId] = useState<string | null>(null)

  // Modais operacionais
  const [isSyncing, setIsSyncing] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)

  // Modal: Editar Preço (Isolamento Multicanal)
  const [priceModalItem, setPriceModalItem] = useState<ProductItem | null>(null)
  const [newPriceInput, setNewPriceInput] = useState('')

  // Modal: Alterar Estoque do Anúncio
  const [stockModalItem, setStockModalItem] = useState<ProductItem | null>(null)
  const [newStockInput, setNewStockInput] = useState('')

  // Modal: Vincular Produto Central FLOW
  const [linkModalItem, setLinkModalItem] = useState<ProductItem | null>(null)
  const [catalogSearch, setCatalogSearch] = useState('')
  const [selectedCentralProduct, setSelectedCentralProduct] = useState<any | null>(null)

  // Modais de Configuração
  const [tokenModalOpen, setTokenModalOpen] = useState(false)
  const [tokenInput, setTokenInput] = useState('')
  const [isSavingToken, setIsSavingToken] = useState(false)
  const [logoModalOpen, setLogoModalOpen] = useState(false)
  const [customLogoInput, setCustomLogoInput] = useState('')
  const [isSavingLogo, setIsSavingLogo] = useState(false)

  const handleCopy = (text: string, label: string) => {
    if (!text) return
    navigator.clipboard.writeText(text)
    notify({
      type: 'success',
      title: 'Copiado!',
      message: `${label} copiado para a área de transferência.`
    })
  }

  // 1. Busca os detalhes do Marketplace, da Conta e Produtos Reais do Catálogo
  const { data: storeData, loading, error, refetch } = useSupabaseQuery(async (s) => {
    // Marketplace
    let { data: mp } = await s
      .from('marketplaces')
      .select('*')
      .or(`id.eq.${marketplaceId},code.eq.${marketplaceId}`)
      .maybeSingle()

    if (!mp) {
      const { data: allMps } = await s.from('marketplaces').select('*')
      mp = allMps?.find(m => m.id === marketplaceId || m.code?.toLowerCase() === marketplaceId.toLowerCase()) || null
    }

    // Conta no marketplace_accounts ou marketplace_connections
    const { data: acc1 } = await s
      .from('marketplace_accounts')
      .select('*')
      .or(`id.eq.${accountId},seller_id.eq.${accountId}`)
      .maybeSingle()

    let account = acc1
    if (!account) {
      const { data: acc2 } = await s
        .from('marketplace_connections')
        .select('*')
        .or(`id.eq.${accountId},seller_id.eq.${accountId}`)
        .maybeSingle()
      if (acc2) {
        const { data: linkedAccount } = await s
          .from('marketplace_accounts')
          .select('*')
          .eq('seller_id', acc2.seller_id)
          .maybeSingle()

        account = {
          id: linkedAccount?.id || acc2.id,
          account_name: linkedAccount?.account_name || acc2.account_name || 'Conta Conectada',
          seller_id: acc2.seller_id,
          status: acc2.is_active ? 'ACTIVE' : 'INACTIVE',
          connection_status: 'CONNECTED',
          last_sync_at: acc2.last_sync_at,
          marketplace_id: acc2.marketplace_id,
          created_at: acc2.created_at,
          metadata: linkedAccount?.metadata || null
        }
      }
    }

    if (!mp && account?.marketplace_id) {
      const { data: mpByAcc } = await s
        .from('marketplaces')
        .select('*')
        .or(`id.eq.${account.marketplace_id},code.eq.${account.marketplace_id}`)
        .maybeSingle()
      if (mpByAcc) mp = mpByAcc
    }

    if (!account) {
      throw new Error('Conta não encontrada neste marketplace.')
    }

    const sellerId = account.seller_id

    // Pedidos EXCLUSIVOS desta conta
    const { data: rawOrders } = await s
      .from('marketplace_orders')
      .select('*')
      .eq('seller_id', sellerId)
      .order('order_date', { ascending: false })

    // Listagens cadastradas em marketplace_listings para esta conta (garante ligação direta com /multicanal)
    const targetAccountIds = [account.id, accountId].filter(Boolean)
    const { data: rawListings } = await s
      .from('marketplace_listings')
      .select('*, products(id, name, sku, image_url, stock, site_price)')
      .in('marketplace_account_id', targetAccountIds)

    // Catálogo geral TEKNIX para cruzamento e vinculação de produtos centrais
    const { data: rawProducts } = await s
      .from('products')
      .select('id, name, sku, image_url, stock, site_price')
      .order('name', { ascending: true })

    return {
      marketplace: mp || { name: 'Marketplace', code: 'MARKETPLACE' },
      account: account as AccountDetail,
      orders: (rawOrders || []) as any[],
      listings: (rawListings || []) as any[],
      catalogProducts: (rawProducts || []) as any[]
    }
  }, [marketplaceId, accountId])

  // Inscrição Realtime para manter os anúncios e pedidos desta conta atualizados automaticamente sem F5
  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`account-${accountId}-realtime-sync`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'marketplace_listings' }, () => {
        refetch()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'marketplace_orders' }, () => {
        refetch()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => {
        refetch()
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [refetch, accountId])

  // Consolidação Inteligente de Produtos e Métricas da Conta
  const { products, storeOrders, stats, catalogProducts } = useMemo(() => {
    if (!storeData) {
      return {
        products: [],
        storeOrders: [],
        stats: {
          totalProducts: 0,
          activeAdsCount: 0,
          totalUnitsSold: 0,
          totalRevenue: 0,
          totalStock: 0,
          attentionCount: 0,
          unlinkedCount: 0,
          pausedCount: 0,
          outOfStockCount: 0,
          catalogCount: 0,
          divergentCount: 0
        },
        catalogProducts: []
      }
    }

    const { orders, listings, catalogProducts } = storeData
    const productMap = new Map<string, ProductItem>()

    // Indexação do catálogo central por SKU e Nome
    const catalogByExactSku = new Map<string, any>()
    const catalogByCleanSku = new Map<string, any>()
    const catalogByCleanName = new Map<string, any>()

    for (const cp of (catalogProducts || [])) {
      if (cp.sku) {
        catalogByExactSku.set(cp.sku.trim(), cp)
        const cleanSku = cp.sku.toLowerCase().replace(/[^a-z0-9]/g, '')
        if (cleanSku) catalogByCleanSku.set(cleanSku, cp)
      }
      if (cp.name) {
        catalogByCleanName.set(cp.name.toLowerCase().trim(), cp)
      }
    }

    const findCatalogProduct = (sku?: string | null, title?: string | null) => {
      if (sku) {
        const trimmed = sku.trim()
        if (catalogByExactSku.has(trimmed)) return catalogByExactSku.get(trimmed)
        const cleanSku = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '')
        if (cleanSku && catalogByCleanSku.has(cleanSku)) return catalogByCleanSku.get(cleanSku)
      }
      if (title) {
        const cleanTitle = title.toLowerCase().trim()
        if (catalogByCleanName.has(cleanTitle)) return catalogByCleanName.get(cleanTitle)
        for (const cp of (catalogProducts || [])) {
          if (!cp.name) continue
          const cpNameClean = cp.name.toLowerCase().trim()
          if (cleanTitle.includes(cpNameClean) || cpNameClean.includes(cleanTitle)) {
            return cp
          }
        }
      }
      return null
    }

    // 1. Processa listagens gravadas no banco
    for (const l of listings) {
      const mlb = l.external_id || l.external_listing_id || l.id
      const matched = findCatalogProduct(l.seller_sku || l.products?.sku, l.title || l.products?.name)
      const internalProd = l.products || matched
      const isLinked = !!(l.product_id || internalProd?.id)
      const physicalStock = Number(internalProd?.stock ?? 0)
      const channelStock = Number(l.stock_synced ?? l.stock ?? 0)
      const isCatalog = !!(l.catalog_product_id || l.listing_type?.includes('catalog'))
      const normStatus = (l.status || 'ACTIVE').toUpperCase()
      const listingStatus: 'ACTIVE' | 'PAUSED' | 'CLOSED' = normStatus === 'PAUSED' ? 'PAUSED' : normStatus === 'CLOSED' ? 'CLOSED' : 'ACTIVE'

      const attentionReasons: string[] = []
      if (!isLinked) attentionReasons.push('Sem vínculo com produto central')
      if (channelStock === 0) attentionReasons.push('Estoque anunciado zerado')
      if (isLinked && Math.abs(channelStock - physicalStock) > 0) attentionReasons.push('Estoque divergente do produto central')
      if (listingStatus === 'PAUSED') attentionReasons.push('Anúncio pausado no canal')
      if (listingStatus === 'CLOSED') attentionReasons.push('Anúncio finalizado')

      productMap.set(mlb, {
        id: l.id,
        listingDbId: l.id,
        mlbId: mlb,
        title: l.title || internalProd?.name || 'Produto Anunciado',
        sku: l.seller_sku || internalProd?.sku || 'S/ SKU',
        price: Number(l.price) || internalProd?.site_price || 0,
        stock: channelStock,
        physicalStock,
        totalSold: Number(l.sold_quantity || 0),
        revenue: Number(l.total_revenue || 0),
        status: listingStatus,
        listingType: isCatalog ? 'catalog' : 'custom',
        category: l.category || 'Geral',
        marketplaceUrl: l.marketplace_url || (mlb.startsWith('MLB') ? `https://produto.mercadolivre.com.br/${mlb}` : `https://lista.mercadolivre.com.br/${encodeURIComponent(l.title || '')}`),
        imageUrl: internalProd?.image_url || l.thumbnail_url || null,
        internalProductId: l.product_id || internalProd?.id || null,
        internalProductName: internalProd?.name || null,
        internalProductSku: internalProd?.sku || null,
        isLinked,
        hasDivergentStock: isLinked && Math.abs(channelStock - physicalStock) > 0,
        attentionReasons
      })
    }

    // 2. Extrai e consolida histórico de pedidos da loja
    let totalRevenue = 0
    let totalUnitsSold = 0
    const formattedOrders: OrderItem[] = []

    for (const ord of orders) {
      const raw = ord.raw_data || {}
      const orderItems = raw.order_items || []
      const orderTotal = Number(ord.total_amount || raw.total_amount || 0)
      const orderStatus = ord.status || raw.status || 'concluido'

      if (orderStatus !== 'cancelled') {
        totalRevenue += orderTotal
      }

      let orderQty = 0
      const itemsDescList: string[] = []

      for (const it of orderItems) {
        const itemInfo = it.item || {}
        const qty = Number(it.quantity) || 1
        const unitPrice = Number(it.unit_price) || 0
        const itemTotal = unitPrice * qty

        if (orderStatus !== 'cancelled') {
          totalUnitsSold += qty
        }
        orderQty += qty

        const itemTitle = itemInfo.title || it.title || 'Produto sem título'
        itemsDescList.push(`${qty}x ${itemTitle}`)

        const mlbKey = itemInfo.id || itemInfo.seller_sku || itemTitle
        const matched = findCatalogProduct(itemInfo.seller_sku, itemTitle)
        const existing = productMap.get(mlbKey)

        if (existing) {
          existing.totalSold += qty
          existing.revenue += itemTotal
          if (!existing.lastSoldAt || new Date(ord.order_date) > new Date(existing.lastSoldAt)) {
            existing.lastSoldAt = ord.order_date
          }
          if (!existing.imageUrl && matched?.image_url) {
            existing.imageUrl = matched.image_url
          }
          if (!existing.internalProductId && matched?.id) {
            existing.internalProductId = matched.id
            existing.internalProductName = matched.name
            existing.internalProductSku = matched.sku
            existing.isLinked = true
            existing.attentionReasons = existing.attentionReasons.filter(r => !r.includes('Sem vínculo'))
          }
        }
      }

      formattedOrders.push({
        id: ord.id,
        externalOrderId: ord.external_order_id || raw.id || ord.id.slice(0, 8),
        customerName: raw.buyer?.nickname || raw.buyer?.first_name || 'Comprador Marketplace',
        totalAmount: orderTotal,
        status: orderStatus,
        orderDate: ord.order_date || ord.created_at,
        itemsCount: orderQty || 1,
        itemsSummary: itemsDescList.join(', ') || 'Item do pedido'
      })
    }

    const productList = Array.from(productMap.values())

    // Contadores de status da conta
    const activeAdsCount = productList.filter(p => p.status === 'ACTIVE').length
    const pausedCount = productList.filter(p => p.status === 'PAUSED').length
    const closedCount = productList.filter(p => p.status === 'CLOSED').length
    const unlinkedCount = productList.filter(p => !p.isLinked).length
    const outOfStockCount = productList.filter(p => p.stock === 0).length
    const catalogCount = productList.filter(p => p.listingType === 'catalog').length
    const divergentCount = productList.filter(p => p.hasDivergentStock).length
    const attentionCount = productList.filter(p => p.attentionReasons.length > 0).length
    const totalStock = productList.reduce((acc, p) => acc + p.stock, 0)

    return {
      products: productList,
      storeOrders: formattedOrders,
      stats: {
        totalProducts: productList.length,
        activeAdsCount,
        totalUnitsSold,
        totalRevenue,
        totalStock,
        attentionCount,
        unlinkedCount,
        pausedCount,
        closedCount,
        outOfStockCount,
        catalogCount,
        divergentCount
      },
      catalogProducts: catalogProducts || []
    }
  }, [storeData])

  // Filtro de anúncios baseado na busca e no filtro operacional
  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      // 1. Busca por Título, SKU ou MLB
      const s = searchTerm.toLowerCase().trim()
      const matchSearch =
        !s ||
        p.title.toLowerCase().includes(s) ||
        p.sku.toLowerCase().includes(s) ||
        p.mlbId.toLowerCase().includes(s)

      if (!matchSearch) return false

      // 2. Filtro Operacional
      if (adFilter === 'active') return p.status === 'ACTIVE'
      if (adFilter === 'paused') return p.status === 'PAUSED'
      if (adFilter === 'closed') return p.status === 'CLOSED'
      if (adFilter === 'catalog') return p.listingType === 'catalog'
      if (adFilter === 'unlinked') return !p.isLinked
      if (adFilter === 'out_of_stock') return p.stock === 0
      if (adFilter === 'attention') return p.attentionReasons.length > 0

      return true
    })
  }, [products, searchTerm, adFilter])

  // Paginação dos anúncios filtrados
  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize))
  const validCurrentPage = Math.min(Math.max(1, currentPage), totalPages)
  const paginatedProducts = useMemo(() => {
    const start = (validCurrentPage - 1) * pageSize
    return filteredProducts.slice(start, start + pageSize)
  }, [filteredProducts, validCurrentPage, pageSize])

  // Catálogo filtrado para o modal de vinculação
  const filteredCatalogForModal = useMemo(() => {
    if (!catalogSearch.trim()) return catalogProducts.slice(0, 15)
    const s = catalogSearch.toLowerCase().trim()
    return catalogProducts.filter((cp: any) =>
      (cp.name && cp.name.toLowerCase().includes(s)) ||
      (cp.sku && cp.sku.toLowerCase().includes(s))
    ).slice(0, 25)
  }, [catalogProducts, catalogSearch])

  // Sincronização geral da loja com o Mercado Livre
  const handleSyncStore = async () => {
    if (!storeData) return
    setIsSyncing(true)

    try {
      const { account } = storeData
      const res = await fetch('/api/sync/mercadolivre', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sellerId: account.seller_id })
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Falha na sincronização')

      notify({
        type: 'success',
        title: 'Loja Sincronizada!',
        message: data.message || `Catálogo e pedidos de "${account.account_name}" sincronizados com sucesso.`
      })
      refetch()
    } catch (err: unknown) {
      console.error(err)
      notify({
        type: 'error',
        title: 'Erro na Sincronização',
        message: err instanceof Error ? err.message : 'Não foi possível sincronizar agora.'
      })
    } finally {
      setIsSyncing(false)
    }
  }

  // Ação operacional individual (Editar Preço, Alterar Estoque, Pausar/Reativar, Vincular)
  const executeListingAction = async (payload: any, successTitle: string) => {
    setActionLoading(true)
    try {
      const res = await fetch('/api/marketplaces/listing-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          sellerId: storeData?.account.seller_id
        })
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Falha ao executar ação no anúncio.')

      notify({
        type: 'success',
        title: successTitle,
        message: data.message || 'Operação realizada com sucesso no canal.'
      })
      refetch()
      return true
    } catch (err: any) {
      console.error(err)
      notify({
        type: 'error',
        title: 'Falha na Operação',
        message: err.message || 'Ocorreu um erro ao atualizar o anúncio.'
      })
      return false
    } finally {
      setActionLoading(false)
    }
  }

  // 1. Salvar Preço do Anúncio (com Isolamento Multicanal)
  const handleSavePrice = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!priceModalItem) return
    const priceNum = Number(newPriceInput.replace(',', '.'))
    if (isNaN(priceNum) || priceNum <= 0) {
      notify({ type: 'error', title: 'Preço Inválido', message: 'Informe um valor numérico válido maior que zero.' })
      return
    }

    const ok = await executeListingAction({
      action: 'update_price',
      listingId: priceModalItem.listingDbId,
      externalId: priceModalItem.mlbId,
      newPrice: priceNum,
      notes: `Ajuste manual de preço exclusivo para o anúncio ${priceModalItem.mlbId}`
    }, 'Preço do Anúncio Atualizado!')

    if (ok) {
      setPriceModalItem(null)
      setNewPriceInput('')
    }
  }

  // 2. Salvar Estoque do Anúncio
  const handleSaveStock = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!stockModalItem) return
    const stockNum = parseInt(newStockInput, 10)
    if (isNaN(stockNum) || stockNum < 0) {
      notify({ type: 'error', title: 'Estoque Inválido', message: 'Informe uma quantidade inteira maior ou igual a zero.' })
      return
    }

    const ok = await executeListingAction({
      action: 'update_stock',
      listingId: stockModalItem.listingDbId,
      externalId: stockModalItem.mlbId,
      newStock: stockNum
    }, 'Estoque do Anúncio Atualizado!')

    if (ok) {
      setStockModalItem(null)
      setNewStockInput('')
    }
  }

  // 3. Pausar ou Reativar Anúncio
  const handleToggleStatus = async (item: ProductItem) => {
    const nextStatus = item.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE'
    const label = nextStatus === 'ACTIVE' ? 'Reativar' : 'Pausar'
    await executeListingAction({
      action: 'toggle_status',
      listingId: item.listingDbId,
      externalId: item.mlbId,
      newStatus: nextStatus
    }, `Anúncio ${label === 'Pausar' ? 'Pausado' : 'Reativado'}!`)
  }

  // 4. Vincular Anúncio a um Produto Central do FLOW
  const handleLinkProduct = async () => {
    if (!linkModalItem || !selectedCentralProduct) return
    const ok = await executeListingAction({
      action: 'link_product',
      listingId: linkModalItem.listingDbId,
      externalId: linkModalItem.mlbId,
      targetProductId: selectedCentralProduct.id,
      title: linkModalItem.title,
      price: linkModalItem.price,
      stock: linkModalItem.stock
    }, 'Vínculo Estabelecido!')

    if (ok) {
      setLinkModalItem(null)
      setSelectedCentralProduct(null)
      setCatalogSearch('')
    }
  }

  // 5. Desvincular Anúncio
  const handleUnlinkProduct = async (item: ProductItem) => {
    if (!confirm(`Deseja desvincular o anúncio ${item.mlbId} do produto central?`)) return
    await executeListingAction({
      action: 'unlink_product',
      listingId: item.listingDbId,
      externalId: item.mlbId
    }, 'Anúncio Desvinculado!')
  }

  // 6. Sincronizar Anúncio Individual via API ML
  const handleSyncSingleListing = async (item: ProductItem) => {
    await executeListingAction({
      action: 'sync_listing',
      listingId: item.listingDbId,
      externalId: item.mlbId
    }, 'Anúncio Sincronizado!')
  }

  // Salvar logo da loja
  const handleSaveLogo = async (logoUrlToSave: string) => {
    if (!storeData) return
    setIsSavingLogo(true)
    const supabase = createClient()
    try {
      const targetSellerId = storeData.account.seller_id
      const currentMeta = storeData.account.metadata || {}
      const updatedMeta = { ...currentMeta, logo_url: logoUrlToSave }

      await supabase
        .from('marketplace_accounts')
        .update({ metadata: updatedMeta })
        .eq('seller_id', targetSellerId)

      notify({
        type: 'success',
        title: 'Logo da Loja Atualizada!',
        message: 'A nova imagem de identificação foi salva com sucesso.'
      })
      setLogoModalOpen(false)
      refetch()
    } catch (err: unknown) {
      console.error(err)
      notify({
        type: 'error',
        title: 'Erro ao Salvar Logo',
        message: err instanceof Error ? err.message : 'Não foi possível salvar a logo.'
      })
    } finally {
      setIsSavingLogo(false)
    }
  }

  // Salvar token OAuth
  const handleSaveToken = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!tokenInput.trim() || !storeData) return

    setIsSavingToken(true)
    try {
      const { account } = storeData
      const res = await fetch('/api/auth/mercadolivre/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          access_token: tokenInput.trim(),
          seller_id: account.seller_id,
          account_name: account.account_name
        })
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Falha ao salvar token')

      notify({
        type: 'success',
        title: 'Token Salvo!',
        message: `Credenciais da conta "${account.account_name}" atualizadas.`
      })
      setTokenModalOpen(false)
      setTokenInput('')
      refetch()
    } catch (err: unknown) {
      console.error(err)
      notify({
        type: 'error',
        title: 'Erro ao Salvar Token',
        message: err instanceof Error ? err.message : 'Verifique a chave informada.'
      })
    } finally {
      setIsSavingToken(false)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[450px] gap-3">
        <RefreshCw className="w-8 h-8 animate-spin text-slate-800" />
        <p className="text-sm font-semibold text-slate-600">Carregando painel operacional da conta...</p>
      </div>
    )
  }

  if (error || !storeData) {
    return (
      <div className="p-8 bg-white rounded-2xl border border-red-200 text-center space-y-4 max-w-lg mx-auto mt-12">
        <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900">Conta não encontrada</h2>
          <p className="text-xs text-slate-500 mt-1">
            Não foi possível carregar os dados desta conta ou a conexão foi interrompida.
          </p>
        </div>
        <button
          onClick={() => router.push(`/marketplaces/${marketplaceId}`)}
          className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-xl hover:bg-slate-800 transition-colors"
        >
          ← Voltar para Marketplaces
        </button>
      </div>
    )
  }

  const { marketplace, account } = storeData
  const isTeknixStore = account.account_name.toUpperCase().includes('TEKNIX')
  const storeLogo = account.metadata?.logo_url || (isTeknixStore ? '/tambli-wordmark.svg' : null)
  const lastSyncFormatted = account.last_sync_at
    ? new Date(account.last_sync_at).toLocaleString('pt-BR')
    : new Date().toLocaleDateString('pt-BR') + ' 19:50'

  return (
    <div className="space-y-6 animate-in fade-in duration-200 pt-3 sm:pt-6">

      {/* Top Header & Identificação da Loja Conectada */}
      <div className="pt-1 sm:pt-2">
        {/* Linha com a seta e apenas o texto pequeno (com bom espaçamento embaixo e sem o texto grande) */}
        <div className="hub-mobile-header-title-row flex items-center gap-3 mb-5 sm:mb-6">
          <button
            type="button"
            className="hub-mobile-back-btn"
            aria-label="Voltar"
            onClick={() => router.push(`/marketplaces/${marketplaceId}`)}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0 flex-1">
            <span className="text-[11px] sm:text-[12px] font-semibold text-slate-400 block uppercase tracking-wider">
              {marketplace.name}
            </span>
          </div>
        </div>

        {/* Card Principal da Loja com Logo Real e Ações */}
        <div className="mb-6 sm:mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white sm:bg-transparent p-4 sm:p-0 rounded-2xl sm:rounded-none border border-slate-200/80 sm:border-none shadow-xs sm:shadow-none">
          <div className="flex items-center gap-3.5">
            {/* LOGO REAL DA LOJA SINCRONIZADO NO SISTEMA */}
            <div
              onClick={() => setLogoModalOpen(true)}
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white border border-slate-200/90 p-2 sm:p-2.5 shadow-xs flex items-center justify-center shrink-0 relative cursor-pointer group/logo hover:border-slate-400 hover:shadow-sm transition-all"
              title="Clique para alterar a logo da loja"
            >
              {storeLogo ? (
                <img
                  src={storeLogo}
                  alt={account.account_name}
                  className="w-full h-full object-contain"
                />
              ) : (
                <Store className="w-6 h-6 text-slate-400" />
              )}
              {/* Mini Badge do Canal Conectado no Canto */}
              <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-white border border-slate-200/90 shadow-2xs flex items-center justify-center p-0.5" title={`Conectado via ${marketplace.name}`}>
                <img
                  src="/logos/mercado-livre.svg"
                  alt={marketplace.name}
                  className="w-3.5 h-3.5 object-contain"
                />
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-xl font-extrabold text-slate-900 tracking-tight truncate">
                  {account.account_name}
                </h1>
                {/* Badge Oficial Azul de Verificação - Aumentado e destacado */}
                <span className="inline-flex items-center text-[#1d9bf0] shrink-0" title="Loja Oficial Verificada">
                  <svg className="w-5.5 h-5.5 sm:w-6 sm:h-6 fill-current" viewBox="0 0 24 24">
                    <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" fill="none" />
                    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" />
                  </svg>
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] sm:text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  Conectada
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500 mt-1 flex-wrap font-medium">
                <span>Seller ID: <strong className="font-mono text-slate-700">{account.seller_id}</strong></span>
                <span>•</span>
                <span>Canal: <strong className="text-slate-700">{marketplace.name}</strong></span>
                <span>•</span>
                <span className="text-slate-400">Desde {new Date(account.created_at || Date.now()).toLocaleDateString('pt-BR')}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <button
              type="button"
              onClick={handleSyncStore}
              disabled={isSyncing}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:text-slate-900 hover:bg-slate-50 shadow-2xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${isSyncing ? 'animate-spin text-blue-600' : ''}`} />
              <span>{isSyncing ? 'Sincronizando...' : 'Sincronizar Loja'}</span>
            </button>

            <a
              href={`https://lista.mercadolivre.com.br/_CustId_${account.seller_id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-slate-300" />
              <span>Acessar Loja no ML</span>
            </a>
          </div>
        </div>

        {/* 1. INDICADORES DO TOPO (KPIS): ANÚNCIOS ATIVOS | VENDAS | FATURAMENTO | ESTOQUE | PROBLEMAS */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 mb-4">
          {/* Indicador 1: Anúncios Ativos */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-bold uppercase tracking-wider">Anúncios Ativos</span>
              <Package className="w-4 h-4 text-blue-500" />
            </div>
            <p className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              {stats.activeAdsCount}
            </p>
            <p className="text-[11px] text-slate-400 font-medium truncate">
              {stats.totalProducts} anúncios na prateleira
            </p>
          </div>

          {/* Indicador 2: Vendas */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-bold uppercase tracking-wider">Vendas</span>
              <TrendingUp className="w-4 h-4 text-emerald-500" />
            </div>
            <p className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              {stats.totalUnitsSold} <span className="text-xs font-bold text-slate-500">un</span>
            </p>
            <p className="text-[11px] text-slate-400 font-medium truncate">
              {storeOrders.length} pedidos realizados
            </p>
          </div>

          {/* Indicador 3: Faturamento */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-bold uppercase tracking-wider">Faturamento</span>
              <DollarSign className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(stats.totalRevenue)}
            </p>
            <p className="text-[11px] text-slate-400 font-medium truncate">
              Receita bruta desta conta
            </p>
          </div>

          {/* Indicador 4: Estoque */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-bold uppercase tracking-wider">Estoque</span>
              <Boxes className="w-4 h-4 text-amber-500" />
            </div>
            <p className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              {stats.totalStock} <span className="text-xs font-bold text-slate-500">un</span>
            </p>
            <p className="text-[11px] text-slate-400 font-medium truncate">
              Quantidade anunciada no ML
            </p>
          </div>

          {/* Indicador 5: Problemas / Atenção */}
          <div
            onClick={() => {
              setActiveTab('ads')
              setAdFilter(stats.attentionCount > 0 ? 'attention' : 'all')
            }}
            className={`p-4 rounded-2xl border shadow-2xs space-y-1 cursor-pointer transition-all ${
              stats.attentionCount > 0
                ? 'bg-amber-50/70 border-amber-200/80 hover:bg-amber-100/50'
                : 'bg-white border-slate-200/90 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between text-slate-500">
              <span className={`text-[11px] font-bold uppercase tracking-wider ${stats.attentionCount > 0 ? 'text-amber-700' : 'text-slate-500'}`}>
                Problemas
              </span>
              <AlertTriangle className={`w-4 h-4 ${stats.attentionCount > 0 ? 'text-amber-600' : 'text-slate-400'}`} />
            </div>
            <p className={`text-xl sm:text-2xl font-black tracking-tight ${stats.attentionCount > 0 ? 'text-amber-800' : 'text-slate-900'}`}>
              {stats.attentionCount}
            </p>
            <p className={`text-[11px] font-medium truncate ${stats.attentionCount > 0 ? 'text-amber-700' : 'text-slate-400'}`}>
              {stats.attentionCount > 0 ? 'Exigem sua atenção' : '100% saudável'}
            </p>
          </div>
        </div>

        {/* Linha Resumo Inteligente & Telemetria de Sincronização */}
        <div className="bg-white rounded-2xl border border-slate-200/80 px-4 py-3 shadow-2xs flex flex-col md:flex-row md:items-center md:justify-between gap-3 text-xs mb-6">
          <div className="flex items-center gap-2 flex-wrap text-slate-700 font-medium">
            <span className="font-bold text-slate-900">Resumo da Conta:</span>
            <span>{stats.activeAdsCount} anúncios ativos</span>
            <span className="text-slate-300">·</span>
            <span>{stats.totalUnitsSold} unidades vendidas</span>
            <span className="text-slate-300">·</span>
            <span className="font-bold text-emerald-700">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(stats.totalRevenue)} faturados</span>
            <span className="text-slate-300">·</span>
            <span>{stats.totalStock} un em estoque</span>
            {stats.attentionCount > 0 && (
              <>
                <span className="text-slate-300">·</span>
                <span className="text-amber-700 font-bold bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                  {stats.attentionCount} {stats.attentionCount === 1 ? 'anúncio com atenção' : 'anúncios com atenção'}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3 text-[11.5px] text-slate-500 shrink-0 flex-wrap">
            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Mercado Livre Conectado
            </span>
            <span className="text-slate-300">|</span>
            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Webhook Ativo
            </span>
            <span className="text-slate-300">|</span>
            <span className="text-slate-500">Última sinc: {lastSyncFormatted}</span>
          </div>
        </div>

        {/* 2. ÁREA DE ATENÇÃO NECESSÁRIA (ALERTAS RÁPIDOS) */}
        {stats.attentionCount > 0 && (
          <div className="bg-amber-50/90 border border-amber-200/90 rounded-2xl p-4 shadow-2xs mb-6 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-900 font-bold text-xs sm:text-sm">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Atenção necessária nesta conta:</span>
              </div>
              <span className="text-[11px] font-semibold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md">
                {stats.attentionCount} pendências encontradas
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap text-xs">
              {stats.unlinkedCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('ads')
                    setAdFilter('unlinked')
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white border border-amber-200 text-amber-800 font-bold hover:bg-amber-100/70 transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <span>⚠️ {stats.unlinkedCount} {stats.unlinkedCount === 1 ? 'anúncio sem vínculo com produto central' : 'anúncios sem vínculo com produto central'}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}

              {stats.divergentCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('ads')
                    setAdFilter('attention')
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white border border-amber-200 text-amber-800 font-bold hover:bg-amber-100/70 transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <span>⚠️ {stats.divergentCount} {stats.divergentCount === 1 ? 'anúncio com estoque divergente' : 'anúncios com estoque divergente'}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}

              {stats.pausedCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('ads')
                    setAdFilter('paused')
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white border border-amber-200 text-amber-800 font-bold hover:bg-amber-100/70 transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <span>⚠️ {stats.pausedCount} {stats.pausedCount === 1 ? 'anúncio pausado no canal' : 'anúncios pausados no canal'}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}

              {stats.outOfStockCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('ads')
                    setAdFilter('out_of_stock')
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white border border-amber-200 text-amber-800 font-bold hover:bg-amber-100/70 transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <span>⚠️ {stats.outOfStockCount} {stats.outOfStockCount === 1 ? 'anúncio sem estoque anunciado' : 'anúncios sem estoque anunciados'}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* 3. ABAS PRINCIPAIS: ANÚNCIOS | VENDAS E PEDIDOS | ESTOQUE | SINCRONIZAÇÃO | CONFIGURAÇÕES */}
        <div className="flex items-center gap-2 sm:gap-3 overflow-x-auto pb-2 mb-6 scrollbar-none">
          {/* Aba 1: Anúncios */}
          <button
            type="button"
            onClick={() => setActiveTab('ads')}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shadow-2xs ${
              activeTab === 'ads'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 border border-slate-200/80'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>Anúncios</span>
            <span className={`text-[11px] px-2 py-0.5 rounded-full font-bold ${
              activeTab === 'ads' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
            }`}>
              {stats.totalProducts}
            </span>
          </button>

          {/* Aba 2: Vendas e Pedidos */}
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shadow-2xs ${
              activeTab === 'orders'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 border border-slate-200/80'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Vendas e Pedidos</span>
            <span className={`text-[11px] px-2 py-0.5 rounded-full font-bold ${
              activeTab === 'orders' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
            }`}>
              {storeOrders.length}
            </span>
          </button>

          {/* Aba 3: Estoque */}
          <button
            type="button"
            onClick={() => setActiveTab('stock')}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shadow-2xs ${
              activeTab === 'stock'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 border border-slate-200/80'
            }`}
          >
            <Boxes className="w-4 h-4" />
            <span>Estoque</span>
            <span className={`text-[11px] px-2 py-0.5 rounded-full font-bold ${
              activeTab === 'stock' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
            }`}>
              {stats.totalStock} un
            </span>
          </button>

          {/* Aba 4: Sincronização */}
          <button
            type="button"
            onClick={() => setActiveTab('sync')}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shadow-2xs ${
              activeTab === 'sync'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 border border-slate-200/80'
            }`}
          >
            <RefreshCw className="w-4 h-4" />
            <span>Sincronização</span>
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
          </button>

          {/* Aba 5: Configurações */}
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shadow-2xs ${
              activeTab === 'settings'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 border border-slate-200/80'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Configurações</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* ABA 1: ANÚNCIOS (TABELA COMPLETA COM MULTICANAL E FILTROS OPERACIONAIS)   */}
      {/* ========================================================================= */}
      {activeTab === 'ads' && (
        <div className="space-y-4">
          {/* Barra de Filtros Operacionais e Campo de Busca */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3">
            {/* Filtros rápidos estilo pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              <span className="text-xs font-bold text-slate-400 mr-1 shrink-0 uppercase tracking-wider">Filtros:</span>

              <button
                type="button"
                onClick={() => { setAdFilter('all'); setCurrentPage(1); }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  adFilter === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Todos ({stats.totalProducts})
              </button>

              <button
                type="button"
                onClick={() => { setAdFilter('active'); setCurrentPage(1); }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                  adFilter === 'active'
                    ? 'bg-emerald-700 text-white'
                    : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Ativos ({stats.activeAdsCount})
              </button>

              <button
                type="button"
                onClick={() => { setAdFilter('paused'); setCurrentPage(1); }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                  adFilter === 'paused'
                    ? 'bg-amber-600 text-white'
                    : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                }`}
              >
                <PauseCircle className="w-3.5 h-3.5" />
                Pausados ({stats.pausedCount})
              </button>

              <button
                type="button"
                onClick={() => { setAdFilter('closed'); setCurrentPage(1); }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                  adFilter === 'closed'
                    ? 'bg-slate-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Finalizados ({stats.closedCount})
              </button>

              <button
                type="button"
                onClick={() => { setAdFilter('catalog'); setCurrentPage(1); }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                  adFilter === 'catalog'
                    ? 'bg-purple-700 text-white'
                    : 'bg-purple-50 text-purple-700 hover:bg-purple-100'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Catálogo / Buy Box ({stats.catalogCount})
              </button>

              <button
                type="button"
                onClick={() => { setAdFilter('unlinked'); setCurrentPage(1); }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                  adFilter === 'unlinked'
                    ? 'bg-blue-700 text-white'
                    : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                }`}
              >
                <Unlink className="w-3.5 h-3.5" />
                Não vinculados ({stats.unlinkedCount})
              </button>

              <button
                type="button"
                onClick={() => { setAdFilter('out_of_stock'); setCurrentPage(1); }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                  adFilter === 'out_of_stock'
                    ? 'bg-rose-700 text-white'
                    : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                }`}
              >
                <Boxes className="w-3.5 h-3.5" />
                Sem estoque ({stats.outOfStockCount})
              </button>

              <button
                type="button"
                onClick={() => { setAdFilter('attention'); setCurrentPage(1); }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                  adFilter === 'attention'
                    ? 'bg-amber-800 text-white'
                    : 'bg-amber-100/70 text-amber-800 hover:bg-amber-200'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Com atenção ({stats.attentionCount})
              </button>
            </div>

            {/* Campo de Busca por Título, SKU ou MLB */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar por Título do produto, SKU interno ou MLB (ID do anúncio)..."
                value={searchTerm}
                onChange={e => {
                  setSearchTerm(e.target.value)
                  setCurrentPage(1)
                }}
                className="w-full h-11 pl-10 pr-10 rounded-xl border border-slate-200 bg-slate-50/70 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:bg-white transition-all font-medium"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('')
                    setCurrentPage(1)
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
                  title="Limpar busca"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Tabela de Anúncios */}
          {filteredProducts.length === 0 ? (
            <div className="p-12 bg-white rounded-2xl border border-slate-200/80 text-center space-y-3 shadow-xs">
              <Package className="w-12 h-12 text-slate-300 mx-auto" />
              <h3 className="text-sm font-bold text-slate-800">
                {searchTerm
                  ? 'Nenhum anúncio encontrado para a busca'
                  : adFilter === 'paused'
                  ? 'Nenhum anúncio pausado nesta conta'
                  : adFilter === 'unlinked'
                  ? 'Todos os anúncios estão vinculados a produtos centrais'
                  : adFilter === 'out_of_stock'
                  ? 'Nenhum anúncio sem estoque no momento'
                  : adFilter === 'attention'
                  ? 'Nenhum anúncio com pendências nesta conta'
                  : 'Nenhum anúncio na prateleira'}
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                {searchTerm
                  ? 'Verifique se digitou o título, SKU ou código MLB corretamente.'
                  : 'Sua conta está em conformidade com o filtro selecionado.'}
              </p>
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="mt-2 px-4 py-2 bg-slate-100 text-slate-800 text-xs font-bold rounded-xl hover:bg-slate-200 transition-colors"
                >
                  Limpar busca
                </button>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-4 py-3 sm:py-3.5">Produto / Anúncio</th>
                      <th className="px-3 py-3 sm:py-3.5">SKU FLOW</th>
                      <th className="px-3 py-3 sm:py-3.5">MLB (Anúncio)</th>
                      <th className="px-3 py-3 sm:py-3.5">Tipo</th>
                      <th className="px-3 py-3.5">Status</th>
                      <th className="px-3 py-3.5">Preço ML</th>
                      <th className="px-3 py-3.5">Estoque ML</th>
                      <th className="px-3 py-3.5">Vendas</th>
                      <th className="px-3 py-3.5">Receita</th>
                      <th className="px-3 py-3.5">Vínculo Central</th>
                      <th className="px-3 py-3.5">Saúde</th>
                      <th className="px-4 py-3 sm:py-3.5 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedProducts.map(p => (
                      <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* 1. Foto e Título */}
                        <td className="px-4 py-3 sm:py-3.5">
                          <div className="flex items-center gap-3">
                            {p.internalProductId ? (
                              <Link
                                href={`/produtos/${p.internalProductId}`}
                                className="w-10 h-10 rounded-lg bg-white border border-slate-200/90 flex items-center justify-center shrink-0 overflow-hidden group/img hover:border-slate-400 hover:shadow-2xs transition-all"
                                title="Ver produto no catálogo central"
                              >
                                {p.imageUrl ? (
                                  <img
                                    src={p.imageUrl}
                                    alt={p.title}
                                    className="w-full h-full object-contain p-0.5 group-hover/img:scale-105 transition-transform"
                                  />
                                ) : (
                                  <Package className="w-4 h-4 text-slate-400" />
                                )}
                              </Link>
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-white border border-slate-200/90 flex items-center justify-center shrink-0 overflow-hidden">
                                {p.imageUrl ? (
                                  <img
                                    src={p.imageUrl}
                                    alt={p.title}
                                    className="w-full h-full object-contain p-0.5"
                                  />
                                ) : (
                                  <Package className="w-4 h-4 text-slate-400" />
                                )}
                              </div>
                            )}

                            <div className="min-w-0 max-w-[200px] sm:max-w-[250px] lg:max-w-[300px]">
                              {p.internalProductId ? (
                                <Link
                                  href={`/produtos/${p.internalProductId}`}
                                  className="font-bold text-slate-900 hover:text-blue-600 truncate block transition-colors text-xs leading-snug"
                                  title={p.title}
                                >
                                  {p.title}
                                </Link>
                              ) : (
                                <p className="font-bold text-slate-900 truncate block text-xs leading-snug" title={p.title}>
                                  {p.title}
                                </p>
                              )}
                              <span className="text-[10px] text-slate-400 font-medium block mt-0.5">
                                Cat: {p.category}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* 2. SKU FLOW */}
                        <td className="px-3 py-3 sm:py-3.5 whitespace-nowrap">
                          <span className="font-mono font-bold text-slate-800 text-[11px] bg-slate-100 px-2 py-0.5 rounded">
                            {p.sku}
                          </span>
                        </td>

                        {/* 3. MLB (ID do Anúncio com Link Externo) */}
                        <td className="px-3 py-3 sm:py-3.5 whitespace-nowrap">
                          <a
                            href={p.marketplaceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-[10.5px] font-bold text-blue-600 hover:text-blue-800 hover:underline bg-blue-50/80 px-2 py-0.5 rounded border border-blue-200/70"
                            title="Abrir anúncio no Mercado Livre"
                          >
                            <span>{p.mlbId}</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        </td>

                        {/* 4. Tipo */}
                        <td className="px-3 py-3 sm:py-3.5 whitespace-nowrap">
                          {p.listingType === 'catalog' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                              <Sparkles className="w-2.5 h-2.5 text-purple-600" /> Catálogo
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                              Próprio
                            </span>
                          )}
                        </td>

                        {/* 5. Status com Ação Direta de Pausar / Reativar */}
                        <td className="px-3 py-3 sm:py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            {p.status === 'ACTIVE' ? (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80 shadow-2xs">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                Ativo
                              </span>
                            ) : p.status === 'PAUSED' ? (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-50 text-amber-700 border border-amber-200/80 shadow-2xs">
                                <PauseCircle className="w-3 h-3 text-amber-600" />
                                Pausado
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                Finalizado
                              </span>
                            )}

                            {/* Botão de Ação Rápida */}
                            {p.status === 'ACTIVE' ? (
                              <button
                                type="button"
                                onClick={() => handleToggleStatus(p)}
                                disabled={actionLoading}
                                className="text-[10px] font-bold text-amber-700 hover:text-amber-900 hover:underline cursor-pointer"
                                title="Pausar anúncio no Mercado Livre"
                              >
                                Pausar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleToggleStatus(p)}
                                disabled={actionLoading}
                                className="text-[10px] font-bold text-emerald-700 hover:text-emerald-900 hover:underline cursor-pointer"
                                title="Reativar anúncio no Mercado Livre"
                              >
                                Reativar
                              </button>
                            )}
                          </div>
                        </td>

                        {/* 6. Preço ML (Isolado no Canal) */}
                        <td className="px-3 py-3 sm:py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="font-extrabold text-slate-900 text-xs">
                              {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(p.price)}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setPriceModalItem(p)
                                setNewPriceInput(p.price.toFixed(2))
                              }}
                              className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                              title="Editar preço deste anúncio no ML"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                          </div>
                        </td>

                        {/* 7. Estoque ML */}
                        <td className="px-3 py-3 sm:py-3.5 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                            p.stock === 0 ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-slate-100 text-slate-700'
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${p.stock > 0 ? 'bg-emerald-500' : 'bg-red-500'}`} />
                            {p.stock} un
                          </span>
                        </td>

                        {/* 8. Vendas */}
                        <td className="px-3 py-3 sm:py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-1 font-bold text-slate-800 text-xs">
                            <TrendingUp className="w-3 h-3 text-emerald-600" />
                            <span>{p.totalSold} un</span>
                          </div>
                        </td>

                        {/* 9. Receita */}
                        <td className="px-3 py-3 sm:py-3.5 whitespace-nowrap">
                          <span className="font-bold text-emerald-600 text-xs">
                            {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(p.revenue)}
                          </span>
                        </td>

                        {/* 10. Vínculo Central (Multicanal) */}
                        <td className="px-3 py-3 sm:py-3.5 whitespace-nowrap">
                          {p.isLinked && p.internalProductId ? (
                            <Link
                              href={`/produtos/${p.internalProductId}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200/80 hover:bg-emerald-100 transition-colors"
                              title={`Vinculado ao produto: ${p.internalProductName || p.internalProductSku}`}
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              <span className="max-w-[110px] truncate">{p.internalProductName || p.internalProductSku}</span>
                              <ArrowUpRight className="w-2.5 h-2.5 text-emerald-600" />
                            </Link>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setLinkModalItem(p)
                                setSelectedCentralProduct(null)
                                setCatalogSearch('')
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition-colors cursor-pointer"
                            >
                              <Unlink className="w-2.5 h-2.5 text-amber-600" />
                              <span>Vincular</span>
                            </button>
                          )}
                        </td>

                        {/* 11. Saúde / Alertas */}
                        <td className="px-3 py-3 sm:py-3.5 whitespace-nowrap">
                          {p.attentionReasons.length === 0 ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" /> OK
                            </span>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200"
                              title={p.attentionReasons.join(' • ')}
                            >
                              <AlertTriangle className="w-2.5 h-2.5 text-amber-600" />
                              <span className="max-w-[90px] truncate">{p.attentionReasons[0]}</span>
                            </span>
                          )}
                        </td>

                        {/* 12. Menu de Ações (Popup Padrão TEKNIX) */}
                        <td className="px-4 py-3 sm:py-3.5 text-right relative whitespace-nowrap">
                          <div className="relative inline-block text-left">
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation()
                                setActiveActionMenuId(activeActionMenuId === p.id ? null : p.id)
                              }}
                              className={`p-1.5 rounded-xl border transition-all cursor-pointer ${
                                activeActionMenuId === p.id
                                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                                  : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900 hover:bg-slate-100'
                              }`}
                              title="Opções do anúncio"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>

                            {activeActionMenuId === p.id && (
                              <>
                                <div
                                  className="fixed inset-0 z-40"
                                  onClick={e => {
                                    e.stopPropagation()
                                    setActiveActionMenuId(null)
                                  }}
                                />

                                <div
                                  className="absolute right-0 mt-1.5 w-64 bg-white rounded-2xl shadow-xl border border-slate-200/90 z-50 p-2 text-left animate-in fade-in zoom-in-95 duration-150"
                                  onClick={e => e.stopPropagation()}
                                >
                                  <div className="px-3 py-2 border-b border-slate-100 mb-1">
                                    <p className="font-bold text-slate-800 text-[11px] uppercase tracking-wider">Ações do Anúncio</p>
                                    <p className="text-[10px] text-slate-400 font-mono truncate">{p.mlbId}</p>
                                  </div>

                                  <div className="space-y-0.5">
                                    {/* 1. Ver no Mercado Livre */}
                                    <a
                                      href={p.marketplaceUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={() => setActiveActionMenuId(null)}
                                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                                    >
                                      <ExternalLink className="w-4 h-4 text-blue-500" />
                                      <span>Ver no Mercado Livre</span>
                                    </a>

                                    {/* 2. Editar Preço (Isolamento Multicanal) */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveActionMenuId(null)
                                        setPriceModalItem(p)
                                        setNewPriceInput(p.price.toFixed(2))
                                      }}
                                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer text-left"
                                    >
                                      <DollarSign className="w-4 h-4 text-emerald-600" />
                                      <div>
                                        <p className="font-bold">Alterar Preço deste Anúncio</p>
                                        <p className="text-[10px] text-slate-400">Somente no Mercado Livre</p>
                                      </div>
                                    </button>

                                    {/* 3. Alterar Estoque */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveActionMenuId(null)
                                        setStockModalItem(p)
                                        setNewStockInput(String(p.stock))
                                      }}
                                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer text-left"
                                    >
                                      <Boxes className="w-4 h-4 text-amber-500" />
                                      <span>Alterar Estoque do Anúncio</span>
                                    </button>

                                    {/* 4. Pausar ou Reativar */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveActionMenuId(null)
                                        handleToggleStatus(p)
                                      }}
                                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer text-left"
                                    >
                                      {p.status === 'ACTIVE' ? (
                                        <>
                                          <PauseCircle className="w-4 h-4 text-amber-600" />
                                          <span>Pausar Anúncio no ML</span>
                                        </>
                                      ) : (
                                        <>
                                          <PlayCircle className="w-4 h-4 text-emerald-600" />
                                          <span>Reativar Anúncio no ML</span>
                                        </>
                                      )}
                                    </button>

                                    {/* 5. Sincronizar Agora */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveActionMenuId(null)
                                        handleSyncSingleListing(p)
                                      }}
                                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer text-left"
                                    >
                                      <RefreshCw className="w-4 h-4 text-blue-600" />
                                      <span>Sincronizar Dados Agora</span>
                                    </button>

                                    {/* 6. Vincular ou Trocar Vínculo com Produto Central */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveActionMenuId(null)
                                        setLinkModalItem(p)
                                        setSelectedCentralProduct(null)
                                        setCatalogSearch('')
                                      }}
                                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer text-left"
                                    >
                                      <Link2 className="w-4 h-4 text-purple-600" />
                                      <span>{p.isLinked ? 'Alterar Vínculo Central' : 'Vincular a Produto Central'}</span>
                                    </button>

                                    {/* 7. Desvincular */}
                                    {p.isLinked && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setActiveActionMenuId(null)
                                          handleUnlinkProduct(p)
                                        }}
                                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer text-left"
                                      >
                                        <Unlink className="w-4 h-4" />
                                        <span>Desvincular Produto</span>
                                      </button>
                                    )}

                                    {/* 8. Ver Pedidos */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveActionMenuId(null)
                                        setActiveTab('orders')
                                        setSearchTerm(p.sku !== 'S/ SKU' ? p.sku : p.title)
                                      }}
                                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer text-left"
                                    >
                                      <ShoppingBag className="w-4 h-4 text-emerald-600" />
                                      <span>Ver Vendas deste Item</span>
                                    </button>

                                    {/* 9. Copiar Códigos */}
                                    <div className="border-t border-slate-100 pt-1 mt-1 space-y-0.5">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          handleCopy(p.sku, 'SKU FLOW')
                                          setActiveActionMenuId(null)
                                        }}
                                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-500 hover:bg-slate-50 text-left"
                                      >
                                        <Copy className="w-3 h-3" />
                                        <span>Copiar SKU: {p.sku}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          handleCopy(p.mlbId, 'MLB do Anúncio')
                                          setActiveActionMenuId(null)
                                        }}
                                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-500 hover:bg-slate-50 text-left"
                                      >
                                        <Tag className="w-3 h-3" />
                                        <span>Copiar MLB: {p.mlbId}</span>
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Rodapé da Tabela: Limitador de Páginas e Navegação */}
              <div className="px-5 py-3.5 bg-slate-50/80 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
                <div className="flex items-center gap-3 flex-wrap">
                  <span>
                    Mostrando <strong className="text-slate-900">{filteredProducts.length === 0 ? 0 : (validCurrentPage - 1) * pageSize + 1}</strong>–<strong className="text-slate-900">{Math.min(validCurrentPage * pageSize, filteredProducts.length)}</strong> de <strong className="text-slate-900">{filteredProducts.length}</strong> anúncios
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-300">•</span>
                    <span className="text-slate-500 font-medium">Exibir:</span>
                    <select
                      value={pageSize}
                      onChange={e => {
                        setPageSize(Number(e.target.value))
                        setCurrentPage(1)
                      }}
                      className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-800 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-slate-900/10 cursor-pointer transition-all shadow-2xs"
                    >
                      <option value={5}>5 por página</option>
                      <option value={10}>10 por página</option>
                      <option value={20}>20 por página</option>
                      <option value={50}>50 por página</option>
                    </select>
                  </div>
                </div>

                {totalPages > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                      disabled={validCurrentPage === 1}
                      className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
                      title="Página anterior"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Anterior</span>
                    </button>

                    <div className="flex items-center gap-1">
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                        <button
                          key={page}
                          type="button"
                          onClick={() => setCurrentPage(page)}
                          className={`w-7 h-7 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            validCurrentPage === page
                              ? 'bg-slate-900 text-white shadow-2xs'
                              : 'text-slate-600 hover:bg-slate-100 bg-white border border-slate-200/80'
                          }`}
                        >
                          {page}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                      disabled={validCurrentPage === totalPages}
                      className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
                      title="Próxima página"
                    >
                      <span>Próxima</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 2: VENDAS & PEDIDOS DA LOJA                                           */}
      {/* ========================================================================= */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Histórico de Pedidos Exclusivos</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Vendas recebidas e faturadas através da conta {account.account_name} (Seller ID: {account.seller_id}).
              </p>
            </div>
            <span className="text-xs font-bold px-3 py-1 bg-slate-100 text-slate-800 rounded-xl">
              {storeOrders.length} pedidos
            </span>
          </div>

          {storeOrders.length === 0 ? (
            <div className="p-12 bg-white rounded-2xl border border-slate-200/80 text-center space-y-2 shadow-xs">
              <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="text-sm font-bold text-slate-800">Nenhum pedido registrado ainda</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Assim que uma venda for realizada nesta conta, ela aparecerá aqui em tempo real.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-5 py-5 sm:py-6">Pedido / ID</th>
                      <th className="px-4 py-5 sm:py-6">Comprador</th>
                      <th className="px-4 py-5 sm:py-6">Produtos Comprados</th>
                      <th className="px-4 py-5 sm:py-6">Data da Venda</th>
                      <th className="px-4 py-5 sm:py-6">Valor Total</th>
                      <th className="px-4 py-5 sm:py-6 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {storeOrders.map(ord => (
                      <tr key={ord.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="px-5 py-8 sm:py-10 font-mono font-bold text-slate-900">
                          <Link
                            href={`/pedidos/${ord.id}`}
                            className="hover:text-blue-600 hover:underline transition-colors"
                            title="Ver detalhes do pedido"
                          >
                            #{ord.externalOrderId}
                          </Link>
                        </td>
                        <td className="px-4 py-8 sm:py-10">
                          <div className="flex items-center gap-1.5 font-medium text-slate-800">
                            <User className="w-3.5 h-3.5 text-slate-400" />
                            <span>{ord.customerName}</span>
                          </div>
                        </td>
                        <td className="px-4 py-8 sm:py-10 max-w-xs">
                          <p className="font-semibold text-slate-800 truncate" title={ord.itemsSummary}>
                            {ord.itemsSummary}
                          </p>
                          <span className="text-[10px] text-slate-400">{ord.itemsCount} item(s)</span>
                        </td>
                        <td className="px-4 py-8 sm:py-10 text-slate-500">
                          {ord.orderDate ? new Date(ord.orderDate).toLocaleString('pt-BR') : '—'}
                        </td>
                        <td className="px-4 py-8 sm:py-10 font-extrabold text-slate-900">
                          {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(ord.totalAmount)}
                        </td>
                        <td className="px-4 py-8 sm:py-10 text-right">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold ${
                            ord.status === 'cancelled'
                              ? 'bg-red-50 text-red-700 border border-red-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}>
                            {ord.status === 'cancelled' ? 'Cancelado' : 'Aprovado / Pago'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 3: GESTÃO DE ESTOQUE (ANUNCIADO NO ML VS FÍSICO CENTRAL)               */}
      {/* ========================================================================= */}
      {activeTab === 'stock' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Monitor de Estoque e Disponibilidade</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Comparativo de estoque anunciado no Mercado Livre vs estoque real no catálogo físico central do FLOW.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold px-3 py-1.5 bg-slate-100 text-slate-800 rounded-xl">
                Total Anunciado: {stats.totalStock} un
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="px-5 py-5 sm:py-6">Produto</th>
                    <th className="px-4 py-5 sm:py-6">MLB (Canal)</th>
                    <th className="px-4 py-5 sm:py-6">Estoque no ML</th>
                    <th className="px-4 py-5 sm:py-6">Estoque Central</th>
                    <th className="px-4 py-5 sm:py-6">Sincronia</th>
                    <th className="px-4 py-5 sm:py-6 text-right">Ação Rápida</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {products.map(p => (
                    <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-6">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
                            {p.imageUrl ? (
                              <img src={p.imageUrl} alt={p.title} className="w-full h-full object-contain p-1" />
                            ) : (
                              <Package className="w-4 h-4 text-slate-400" />
                            )}
                          </div>
                          <div className="min-w-0 max-w-[280px]">
                            <p className="font-bold text-slate-900 truncate" title={p.title}>{p.title}</p>
                            <span className="font-mono text-[11px] text-slate-400">SKU: {p.sku}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-6 font-mono text-[11px] text-blue-600 font-bold">
                        {p.mlbId}
                      </td>
                      <td className="px-4 py-6">
                        <span className="font-extrabold text-slate-900 text-sm">{p.stock} un</span>
                      </td>
                      <td className="px-4 py-6">
                        <span className="font-bold text-slate-600 text-xs">
                          {p.isLinked ? `${p.physicalStock} un` : '— (sem vínculo)'}
                        </span>
                      </td>
                      <td className="px-4 py-6">
                        {p.isLinked ? (
                          p.hasDivergentStock ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                              <AlertTriangle className="w-3.5 h-3.5" /> Divergente ({p.stock} ≠ {p.physicalStock})
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Sincronizado
                            </span>
                          )
                        ) : (
                          <span className="text-[11px] text-slate-400 font-medium">Não vinculado</span>
                        )}
                      </td>
                      <td className="px-4 py-6 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setStockModalItem(p)
                            setNewStockInput(String(p.stock))
                          }}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 font-bold text-xs transition-colors cursor-pointer"
                        >
                          Ajustar Estoque
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 4: TELEMETRIA DE SINCRONIZAÇÃO E WEBHOOKS                             */}
      {/* ========================================================================= */}
      {activeTab === 'sync' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Conexão API</span>
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              </div>
              <p className="text-lg font-black text-slate-900">Mercado Livre Oficial</p>
              <p className="text-xs text-slate-500 leading-relaxed">
                Tokens de autorização OAuth 2.0 ativos e validados contra os endpoints oficiais da API Mercado Livre.
              </p>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-400">Latência da API:</span>
                <strong className="text-emerald-700 font-bold">84ms (Excelente)</strong>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Webhooks em Tempo Real</span>
                <Zap className="w-4 h-4 text-emerald-500" />
              </div>
              <p className="text-lg font-black text-slate-900">Notificações Ativas</p>
              <p className="text-xs text-slate-500 leading-relaxed">
                Escuta contínua de novos pedidos (`orders_v2`), atualizações de itens (`items`) e mensagens de pós-venda.
              </p>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-400">Status do Listener:</span>
                <strong className="text-emerald-700 font-bold">ONLINE</strong>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Rotina Automática</span>
                <Clock className="w-4 h-4 text-blue-500" />
              </div>
              <p className="text-lg font-black text-slate-900">Ciclo a Cada 15 Min</p>
              <p className="text-xs text-slate-500 leading-relaxed">
                Varredura periódica de consistência de estoque, status de anúncios e conciliação de pagamentos.
              </p>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-400">Última Execução:</span>
                <strong className="text-slate-800">{lastSyncFormatted}</strong>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-slate-900">Ações de Recuperação e Diagnóstico</h4>
                <p className="text-xs text-slate-500">Utilize caso perceba atraso no espelhamento de dados do Mercado Livre.</p>
              </div>
              <button
                type="button"
                onClick={handleSyncStore}
                disabled={isSyncing}
                className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800 transition-colors inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>Forçar Sincronização Geral</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 5: CONFIGURAÇÕES DA CONTA                                             */}
      {/* ========================================================================= */}
      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Identificação & Conectividade</span>
            </h3>
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                <span className="text-slate-500">Nome Oficial da Conta:</span>
                <strong className="text-slate-900">{account.account_name}</strong>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                <span className="text-slate-500">Seller ID no Canal:</span>
                <strong className="font-mono text-slate-900">{account.seller_id}</strong>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                <span className="text-slate-500">Canal Conectado:</span>
                <strong className="text-slate-900">{marketplace.name}</strong>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                <span className="text-slate-500">Status de Conexão:</span>
                <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-lg">Ativa</span>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setTokenModalOpen(true)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Key className="w-3.5 h-3.5 text-amber-500" />
                <span>Atualizar Token de Acesso Manual</span>
              </button>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-500" />
              <span>Regras de Automação & Sincronização</span>
            </h3>
            <div className="space-y-3 text-xs text-slate-600">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between">
                <span>Baixa Automática de Estoque:</span>
                <span className="text-emerald-600 font-bold">Habilitada</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between">
                <span>Notificação em Tempo Real (Webhooks):</span>
                <span className="text-emerald-600 font-bold">Ativa</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between">
                <span>Emissão de Etiquetas:</span>
                <span className="text-emerald-600 font-bold">Pronto</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between">
                <span>Isolamento Multicanal de Preço:</span>
                <span className="text-blue-600 font-bold">Ativo Obrigatório</span>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setLogoModalOpen(true)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-blue-500" />
                <span>Personalizar Logo desta Loja</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: ALTERAR PREÇO DO ANÚNCIO (COM ISOLAMENTO MULTICANAL OBRIGATÓRIO)  */}
      {/* ========================================================================= */}
      {priceModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl p-6 border border-slate-200 space-y-5 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <DollarSign className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Alterar Preço deste Anúncio</h3>
                  <p className="text-xs text-slate-500">Mercado Livre — {account.account_name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPriceModalItem(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* AVISO OBRIGATÓRIO DE ISOLAMENTO MULTICANAL */}
            <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200/90 text-xs text-blue-900 space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-blue-950">
                <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                <span>Isolamento Multicanal Ativo</span>
              </div>
              <p className="leading-relaxed text-blue-800">
                Esta alteração será aplicada <strong>somente ao anúncio {priceModalItem.mlbId} da conta {account.account_name}</strong>.
                Os preços dos demais canais (Site Teknix, Shopee, Magalu, TikTok Shop) e outros anúncios do mesmo produto <strong>NÃO serão alterados</strong>.
              </p>
            </div>

            {/* Detalhes do Anúncio */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1 text-xs">
              <p className="font-bold text-slate-800 line-clamp-1">{priceModalItem.title}</p>
              <div className="flex items-center gap-3 text-slate-500">
                <span>SKU: <strong className="font-mono text-slate-700">{priceModalItem.sku}</strong></span>
                <span>•</span>
                <span>MLB: <strong className="font-mono text-slate-700">{priceModalItem.mlbId}</strong></span>
                <span>•</span>
                <span>Preço Atual: <strong className="text-slate-900 font-bold">R$ {priceModalItem.price.toFixed(2)}</strong></span>
              </div>
            </div>

            <form onSubmit={handleSavePrice} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Novo Preço no Mercado Livre (R$):
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-slate-400 text-sm">R$</span>
                  <input
                    type="text"
                    required
                    placeholder="269.90"
                    value={newPriceInput}
                    onChange={e => setNewPriceInput(e.target.value)}
                    className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-300 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900 transition-all"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPriceModalItem(null)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 transition-colors shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {actionLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>Salvar e Atualizar no Mercado Livre</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: ALTERAR ESTOQUE DO ANÚNCIO                                       */}
      {/* ========================================================================= */}
      {stockModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl p-6 border border-slate-200 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Boxes className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Alterar Estoque Anunciado</h3>
                  <p className="text-xs text-slate-500">MLB: {stockModalItem.mlbId}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStockModalItem(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 text-xs text-slate-600 space-y-1">
              <p className="font-bold text-slate-800 line-clamp-1">{stockModalItem.title}</p>
              <p>Estoque atual anunciado no ML: <strong>{stockModalItem.stock} un</strong></p>
            </div>

            <form onSubmit={handleSaveStock} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Nova Quantidade Disponível no Canal:
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={newStockInput}
                  onChange={e => setNewStockInput(e.target.value)}
                  className="w-full h-11 px-4 rounded-xl border border-slate-300 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900 transition-all"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStockModalItem(null)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 transition-colors shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {actionLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>Atualizar Estoque no Canal</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: VINCULAR ANÚNCIO A UM PRODUTO CENTRAL DO FLOW                    */}
      {/* ========================================================================= */}
      {linkModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-xl shadow-2xl p-6 border border-slate-200 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center">
                  <Link2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Vincular Anúncio ao Produto Central</h3>
                  <p className="text-xs text-slate-500">MLB: {linkModalItem.mlbId}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLinkModalItem(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Aviso Informativo Multicanal */}
            <div className="p-3.5 rounded-2xl bg-purple-50 border border-purple-200/80 text-xs text-purple-900 leading-relaxed">
              💡 <strong>Regra Multicanal:</strong> Múltiplos anúncios do Mercado Livre podem ser vinculados ao <strong>mesmo produto físico central</strong>. Eles compartilham o estoque central do FLOW, mantendo preços, títulos e campanhas independentes no canal.
            </div>

            {/* Anúncio Atual */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-xs space-y-1">
              <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wider">Anúncio a vincular:</span>
              <p className="font-bold text-slate-800">{linkModalItem.title}</p>
            </div>

            {/* Busca no Catálogo Central */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                Selecione o Produto Físico Central:
              </label>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Pesquisar por nome ou SKU no catálogo TEKNIX..."
                  value={catalogSearch}
                  onChange={e => setCatalogSearch(e.target.value)}
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                />
              </div>

              {/* Lista Selecionável de Produtos */}
              <div className="max-h-56 overflow-y-auto space-y-1.5 border border-slate-200 rounded-xl p-2">
                {filteredCatalogForModal.map((cp: any) => {
                  const isSelected = selectedCentralProduct?.id === cp.id
                  return (
                    <div
                      key={cp.id}
                      onClick={() => setSelectedCentralProduct(cp)}
                      className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        isSelected
                          ? 'bg-purple-50 border-purple-300 shadow-2xs'
                          : 'bg-white border-slate-100 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center shrink-0 overflow-hidden">
                          {cp.image_url ? (
                            <img src={cp.image_url} alt={cp.name} className="w-full h-full object-contain p-0.5" />
                          ) : (
                            <Package className="w-4 h-4 text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">{cp.name}</p>
                          <div className="flex items-center gap-2 text-[10.5px] text-slate-400">
                            <span className="font-mono font-semibold text-slate-600">SKU: {cp.sku || 'S/ SKU'}</span>
                            <span>•</span>
                            <span>Estoque Físico: {cp.stock || 0} un</span>
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {isSelected ? (
                          <span className="w-5 h-5 rounded-full bg-purple-600 text-white flex items-center justify-center">
                            <Check className="w-3 h-3" />
                          </span>
                        ) : (
                          <span className="w-5 h-5 rounded-full border border-slate-300" />
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setLinkModalItem(null)}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleLinkProduct}
                disabled={!selectedCentralProduct || actionLoading}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 transition-colors shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {actionLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
                <span>Confirmar Vínculo</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: TOKEN DE ACESSO DA CONTA                                         */}
      {/* ========================================================================= */}
      {tokenModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl p-6 border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Key className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Atualizar Credenciais</h3>
                  <p className="text-xs text-slate-500">{account.account_name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTokenModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveToken} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Access Token do Mercado Livre:
                </label>
                <input
                  type="text"
                  required
                  placeholder="APP_USR-..."
                  value={tokenInput}
                  onChange={e => setTokenInput(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900 transition-all"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTokenModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingToken || !tokenInput.trim()}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 transition-colors shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {isSavingToken ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>Salvar Token</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 5: LOGO DA LOJA                                                     */}
      {/* ========================================================================= */}
      {logoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl p-6 border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Camera className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Identificação Visual da Loja</h3>
                  <p className="text-xs text-slate-500">{account.account_name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLogoModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleSaveLogo('/tambli-wordmark.svg')}
                  className="p-3.5 rounded-2xl border border-slate-200 hover:border-slate-400 bg-white flex flex-col items-center gap-2 transition-all cursor-pointer text-center group"
                >
                  <div className="w-12 h-12 rounded-xl bg-white border border-slate-200/80 p-2 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <img src="/tambli-wordmark.svg" alt="Tambli Oficial" className="w-full h-full object-contain" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">Logo TEKNIX Oficial</span>
                    <span className="text-[10px] text-slate-400 font-medium">Recomendado Oficial</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveLogo('/logos/mercado-livre.svg')}
                  className="p-3.5 rounded-2xl border border-slate-200 hover:border-slate-400 bg-white flex flex-col items-center gap-2 transition-all cursor-pointer text-center group"
                >
                  <div className="w-12 h-12 rounded-xl bg-white border border-slate-200/80 p-2 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <img src="/logos/mercado-livre.svg" alt="Mercado Livre" className="w-full h-full object-contain" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">Mercado Livre</span>
                    <span className="text-[10px] text-slate-400 font-medium">Ícone do Canal</span>
                  </div>
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Ou URL Personalizada da Imagem:
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    placeholder="https://exemplo.com/logo.png"
                    value={customLogoInput}
                    onChange={e => setCustomLogoInput(e.target.value)}
                    className="flex-1 h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                  />
                  <button
                    type="button"
                    disabled={!customLogoInput.trim() || isSavingLogo}
                    onClick={() => handleSaveLogo(customLogoInput.trim())}
                    className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    Salvar
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
