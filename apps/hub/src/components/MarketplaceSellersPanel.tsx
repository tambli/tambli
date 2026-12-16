import { useState, useMemo, useEffect, type ReactNode } from 'react'
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom'
import {
  Store,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Search,
  Settings,
  X,
  Save,
  Package,
  MapPin,
  DollarSign,
  ShieldCheck,
  Edit3,
  PauseCircle,
  PlayCircle,
  Layers,
  Plus,
  ExternalLink,
  ShoppingBag,
  RefreshCw,
  Barcode,
  LayoutDashboard,
  Building2,
  ChevronRight,
  Code2,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react'
import {
  sellersAdminStore,
  unifiedCatalogService,
  marketplaceCoreService,
  calculateListingEconomics,
  getMarketplaceRatesConfig,
  hydrateMarketplaceRates,
  saveMarketplaceRatesConfig,
  type MarketplaceRatesConfig,
  type FreeShippingCostBearer,
  type ManagedSeller,
  type ManagedSellerStatus,
  type MasterCatalogProduct,
  type SellerOffer,
  type SellerOrder,
  type SellerAuditLog,
  type UnifiedProduct,
} from '../../../../packages/core/src/index'
import { InfoPopover, InfoNotice } from './InfoPopover'
import './MarketplaceSellersPanel.css'
// A visão "Resumo" segue a mesma linguagem visual do Dashboard do HUB
// (hero de vendas + cockpit de operação). Importar o CSS garante 1:1 de tokens.
import '../pages/Dashboard.css'

const SELLER_STATUS_META: Record<ManagedSellerStatus, { label: string; bg: string; color: string }> = {
  active: { label: 'Ativo', bg: 'var(--mkp-success-bg)', color: 'var(--mkp-success-text)' },
  pending: { label: 'Aguardando aprovação', bg: 'var(--mkp-warning-bg)', color: 'var(--mkp-warning-text)' },
  under_review: { label: 'Em revisão', bg: 'var(--mkp-neutral-bg)', color: 'var(--tk-color-text-primary, var(--mkp-text-primary))' },
  suspended: { label: 'Suspenso', bg: 'var(--mkp-danger-bg)', color: 'var(--mkp-danger-text)' },
}

type MarketplaceSection = 'resumo' | 'vendedores' | 'catalogo' | 'ofertas' | 'pedidos' | 'financeiro' | 'governanca' | 'empresas'

const ORDER_STATUS_META: Record<string, { label: string; bg: string; color: string }> = {
  pending_payment: { label: 'Aguardando pagamento', bg: 'var(--mkp-neutral-bg)', color: 'var(--mkp-neutral-text)' },
  confirmed: { label: 'Novo pedido', bg: 'var(--mkp-primary-subtle)', color: 'var(--mkp-primary)' },
  preparing: { label: 'Em separação', bg: 'var(--mkp-warning-bg)', color: 'var(--mkp-warning-text)' },
  ready_to_ship: { label: 'Pronto para envio', bg: 'var(--mkp-primary-subtle)', color: 'var(--mkp-primary)' },
  shipped: { label: 'Despachado', bg: 'var(--mkp-success-bg)', color: 'var(--mkp-success-text)' },
  in_transit: { label: 'Em trânsito', bg: 'var(--mkp-success-bg)', color: 'var(--mkp-success-text)' },
  delivered: { label: 'Entregue', bg: 'var(--mkp-success-bg)', color: 'var(--mkp-success-text)' },
  cancelled: { label: 'Cancelado', bg: 'var(--mkp-danger-bg)', color: 'var(--mkp-danger-text)' },
  returned: { label: 'Devolvido', bg: 'var(--mkp-danger-bg)', color: 'var(--mkp-danger-text)' },
  refunded: { label: 'Reembolsado', bg: 'var(--mkp-danger-bg)', color: 'var(--mkp-danger-text)' },
}

interface MarketplaceSellersPanelProps {
  businessesSlot?: ReactNode
}

type MarketplaceSummaryMetric = {
  value: string | number
  label: string
  tone?: 'default' | 'success' | 'warning' | 'danger'
  onClick?: () => void
}

function MarketplaceContextSummary({
  title,
  description,
  metrics,
}: {
  title: string
  description?: string
  metrics: MarketplaceSummaryMetric[]
}) {
  return (
    <section className="mkp-context-summary" aria-label={`Resumo de ${title}`}>
      <div className="mkp-context-summary-copy">
        <span>{title}</span>
        {description && <p>{description}</p>}
      </div>
      <div className="mkp-context-summary-metrics">
        {metrics.map((metric) => {
          const content = <><strong className={`mkp-context-summary-value mkp-context-summary-value--${metric.tone || 'default'}`}>{metric.value}</strong><span>{metric.label}</span></>
          return metric.onClick ? (
            <button key={metric.label} type="button" className="mkp-context-summary-metric" onClick={metric.onClick}>{content}</button>
          ) : (
            <div key={metric.label} className="mkp-context-summary-metric">{content}</div>
          )
        })}
      </div>
    </section>
  )
}

export default function MarketplaceSellersPanel({ businessesSlot }: MarketplaceSellersPanelProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const pathParts = location.pathname.replace(/^\/hub\/(?:marketplace|negocios)\/?/, '').split('/').filter(Boolean)
  const rawTab = pathParts[0] as MarketplaceSection | undefined
  const validTabs: MarketplaceSection[] = ['resumo', 'vendedores', 'catalogo', 'ofertas', 'pedidos', 'financeiro', 'governanca', 'empresas']
  const section: MarketplaceSection = rawTab && validTabs.includes(rawTab) ? rawTab : 'resumo'
  const viewParam = pathParts[1] || ''
  const statusParam = searchParams.get('status') as ('all' | ManagedSellerStatus) | null

  const setSection = (next: MarketplaceSection, extra?: { view?: string; status?: string }) => {
    const base = next === 'resumo' ? '/hub/marketplace' : `/hub/marketplace/${next}`
    const path = extra?.view ? `${base}/${extra.view}` : base
    const query = extra?.status && extra.status !== 'all' ? `?status=${extra.status}` : ''
    navigate(`${path}${query}`)
  }
  const [chartPeriod, setChartPeriod] = useState<'7d' | '30d' | '90d'>('30d')
  const [hoveredDay, setHoveredDay] = useState<number | null>(null)
  const [sellers, setSellers] = useState<ManagedSeller[]>(() => sellersAdminStore.list())
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | ManagedSellerStatus>(() =>
    statusParam && ['all', 'active', 'pending', 'under_review', 'suspended'].includes(statusParam) ? statusParam : 'all'
  )

  useEffect(() => {
    if (statusParam && ['all', 'active', 'pending', 'under_review', 'suspended'].includes(statusParam)) {
      setStatusFilter(statusParam)
    } else if (section === 'vendedores' && !statusParam) {
      setStatusFilter('all')
    }
  }, [statusParam, section])

  const [selectedSeller, setSelectedSeller] = useState<ManagedSeller | null>(null)
  const [activeTab, setActiveTab] = useState<'cadastro' | 'endereco' | 'financeiro' | 'operacao'>('cadastro')
  const [draft, setDraft] = useState<ManagedSeller | null>(null)
  const [savedNotice, setSavedNotice] = useState<string | null>(null)

  // Produtos do vendedor (carregados do catálogo unificado)
  const [products, setProducts] = useState<UnifiedProduct[]>([])
  const [editingProduct, setEditingProduct] = useState<UnifiedProduct | null>(null)
  const [productSavedNotice, setProductSavedNotice] = useState<string | null>(null)

  // Catálogo Mestre, ofertas, pedidos, auditoria e simulador de taxas
  const [masterCatalog, setMasterCatalog] = useState<MasterCatalogProduct[]>(() => sellersAdminStore.listMasterCatalog())
  const [allOffers, setAllOffers] = useState<SellerOffer[]>(() => sellersAdminStore.listOffers())
  const [marketplaceOrders, setMarketplaceOrders] = useState<SellerOrder[]>(() => marketplaceCoreService.getOrders())
  const [auditLogs, setAuditLogs] = useState<SellerAuditLog[]>(() => sellersAdminStore.listAuditLogs())
  const [simPrice, setSimPrice] = useState<number>(200)
  const [ratesConfig, setRatesConfig] = useState<MarketplaceRatesConfig>(() => getMarketplaceRatesConfig())
  const [ratesSaving, setRatesSaving] = useState(false)
  const [ratesFeedback, setRatesFeedback] = useState<string | null>(null)
  const [simCommissionPct, setSimCommissionPct] = useState<number>(() => getMarketplaceRatesConfig().classicCommissionPct)
  const [simProcessingPct, setSimProcessingPct] = useState<number>(4)

  useEffect(() => {
    let active = true
    hydrateMarketplaceRates().then((cfg) => {
      if (!active) return
      setRatesConfig(cfg)
      setSimCommissionPct(cfg.classicCommissionPct)
    })
    return () => { active = false }
  }, [])
  const [selectedSellerIds, setSelectedSellerIds] = useState<string[]>([])
  const [newSellerModalOpen, setNewSellerModalOpen] = useState(false)
  const [newSellerStep, setNewSellerStep] = useState<'identificacao' | 'contato' | 'revisao' | 'sucesso'>('identificacao')
  const [createdSellerId, setCreatedSellerId] = useState<string | null>(null)
  const [newSellerDraft, setNewSellerDraft] = useState({
    tradeName: '', legalName: '', document: '', email: '', phone: '', payoutPixKey: '',
  })
  const [selectedOrder, setSelectedOrder] = useState<SellerOrder | null>(null)
  const [catalogSearch, setCatalogSearch] = useState('')
  const [offersSearch, setOffersSearch] = useState('')
  const [ordersSearch, setOrdersSearch] = useState('')
  const [buyBoxWeights, setBuyBoxWeights] = useState<{
    price: number; reputation: number; delivery: number; stock: number; cancellations: number
  }>(() => {
    try {
      const raw = localStorage.getItem('tambli_mkp_buybox_weights')
      if (raw) return JSON.parse(raw)
    } catch {}
    return { price: 40, reputation: 25, delivery: 20, stock: 10, cancellations: 5 }
  })
  const [masterModalOpen, setMasterModalOpen] = useState(false)
  const [masterStep, setMasterStep] = useState<'identificacao' | 'detalhes' | 'revisao' | 'sucesso'>('identificacao')
  const [masterDraft, setMasterDraft] = useState({
    title: '', ean: '', skuBase: '', brand: 'TEKNIX Pro', model: '', category: 'Ferramentas Elétricas', imageUrl: '', specs: '',
  })

  const refreshMarketplaceData = () => {
    setSellers(sellersAdminStore.list())
    setMasterCatalog(sellersAdminStore.listMasterCatalog())
    setAllOffers(sellersAdminStore.listOffers())
    setMarketplaceOrders(marketplaceCoreService.getOrders())
    setAuditLogs(sellersAdminStore.listAuditLogs())
  }

  const handleToggleOfferStatus = (offer: SellerOffer, nextStatus: SellerOffer['status']) => {
    sellersAdminStore.upsertOffer({ ...offer, status: nextStatus }, 'MASTER')
    refreshMarketplaceData()
  }

  const loadProducts = async () => {
    try {
      const list = await unifiedCatalogService.getProducts()
      setProducts(list)
    } catch {
      setProducts([])
    }
  }

  useEffect(() => {
    void loadProducts()
    refreshMarketplaceData()
    void sellersAdminStore.hydrateFromRemote().then((synced) => {
      if (synced) refreshMarketplaceData()
    })
    const onSync = () => refreshMarketplaceData()
    window.addEventListener('tambli:mkp-sync', onSync)
    return () => window.removeEventListener('tambli:mkp-sync', onSync)
  }, [])

  const filteredSellers = useMemo(() => {
    return sellers.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false
      if (search.trim()) {
        const q = search.toLowerCase()
        return (
          s.tradeName.toLowerCase().includes(q) ||
          s.legalName.toLowerCase().includes(q) ||
          s.document.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [sellers, search, statusFilter])

  const openManage = (seller: ManagedSeller) => {
    setSelectedSeller(seller)
    setDraft({ ...seller })
    setActiveTab('cadastro')
    setEditingProduct(null)
    setSavedNotice(null)
    void loadProducts()
  }

  const handleSaveSeller = (overrideStatus?: ManagedSellerStatus) => {
    if (!draft) return
    const patch: Partial<ManagedSeller> = {
      ...draft,
      ...(overrideStatus ? { status: overrideStatus } : {}),
    }
    const next = sellersAdminStore.updateSeller(draft.id, patch, 'MASTER')
    setSellers(next)
    const updated = next.find((s) => s.id === draft.id) || null
    setSelectedSeller(updated)
    setDraft(updated ? { ...updated } : null)
    setSavedNotice('Alterações salvas e sincronizadas com o vendedor.')
    setTimeout(() => setSavedNotice(null), 3000)
  }

  const handleSaveProductEdit = async () => {
    if (!editingProduct) return
    await unifiedCatalogService.publishProduct({
      ...editingProduct,
      title: editingProduct.title || editingProduct.name || 'Produto',
      name: editingProduct.title || editingProduct.name || 'Produto',
      price: Number(editingProduct.price) || 0,
      promotional_price: editingProduct.promotional_price ? Number(editingProduct.promotional_price) : null,
      stock: Math.max(0, Number(editingProduct.stock) || 0),
      is_site_published: editingProduct.status === 'active',
    })
    await loadProducts()
    setEditingProduct(null)
    setProductSavedNotice('Produto atualizado no Marketplace e no Site!')
    setTimeout(() => setProductSavedNotice(null), 3000)
  }

  const handleToggleProductStatus = async (prod: UnifiedProduct) => {
    const nextStatus = prod.status === 'active' ? 'paused' : 'active'
    await unifiedCatalogService.publishProduct({
      ...prod,
      title: prod.title || prod.name || 'Produto',
      price: Number(prod.price) || 0,
      status: nextStatus,
      is_site_published: nextStatus === 'active',
    })
    await loadProducts()
  }

  const totalCount = sellers.length
  const activeCount = sellers.filter((s) => s.status === 'active').length
  const pendingCount = sellers.filter((s) => s.status === 'pending').length
  const underReviewCount = sellers.filter((s) => s.status === 'under_review').length
  const suspendedCount = sellers.filter((s) => s.status === 'suspended').length

  const activeOffers = allOffers.filter((o) => o.status === 'active').length
  const offersValue = allOffers.reduce((acc, o) => acc + o.price * o.stock, 0)
  const commissionEstimate = allOffers.reduce((acc, o) => {
    const seller = sellers.find((s) => s.id === o.sellerId)
    return acc + o.price * o.stock * ((seller?.classicCommissionPct || 10) / 100)
  }, 0)
  const approvalRate = totalCount ? Math.round((activeCount / totalCount) * 100) : 0
  const catalogLinked = new Set(allOffers.map((o) => o.masterProductId)).size

  const handleCreateMasterProduct = () => {
    if (!masterDraft.title.trim()) return
    sellersAdminStore.createMasterProduct({
      title: masterDraft.title.trim(),
      ean: masterDraft.ean.trim() || `789${Date.now().toString().slice(-10)}`,
      skuBase: masterDraft.skuBase.trim() || `MC-${Date.now().toString(36).toUpperCase()}`,
      brand: masterDraft.brand.trim() || 'TEKNIX',
      model: masterDraft.model.trim() || 'Padrão',
      category: masterDraft.category.trim() || 'Geral',
      imageUrl: masterDraft.imageUrl.trim() || 'https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=400&q=80',
      specs: masterDraft.specs.trim() || 'Ficha técnica a completar',
    })
    setMasterStep('sucesso')
    refreshMarketplaceData()
  }

  const closeMasterFlow = () => {
    setMasterModalOpen(false)
    setMasterStep('identificacao')
    setMasterDraft({ title: '', ean: '', skuBase: '', brand: 'TEKNIX Pro', model: '', category: 'Ferramentas Elétricas', imageUrl: '', specs: '' })
  }

  // Regra de distribuição (Buy Box) para anúncios mais vendidos
  const [buyBoxMode, setBuyBoxMode] = useState<'balanced' | 'lowest_price'>(() => {
    try {
      const saved = localStorage.getItem('tambli_mkp_buybox_mode')
      return saved === 'lowest_price' ? 'lowest_price' : 'balanced'
    } catch {
      return 'balanced'
    }
  })
  const [buyBoxMarginPct, setBuyBoxMarginPct] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('tambli_mkp_buybox_margin')
      const saved = raw ? Number(raw) : NaN
      return Number.isFinite(saved) && saved > 0 && saved <= 15 ? saved : 3
    } catch {
      return 3
    }
  })

  const updateBuyBoxMode = (mode: 'balanced' | 'lowest_price') => {
    setBuyBoxMode(mode)
    try { localStorage.setItem('tambli_mkp_buybox_mode', mode) } catch {}
  }

  const updateBuyBoxMargin = (pct: number) => {
    setBuyBoxMarginPct(pct)
    try { localStorage.setItem('tambli_mkp_buybox_margin', String(pct)) } catch {}
  }

  const handlePromoteToMaster = (prod: UnifiedProduct) => {
    const title = prod.title || prod.name || 'Produto'
    sellersAdminStore.createMasterProduct({
      title,
      ean: (prod as { ean?: string }).ean || `789${Date.now().toString().slice(-10)}`,
      skuBase: prod.sku || `MC-${Date.now().toString(36).toUpperCase()}`,
      brand: prod.brand || 'TEKNIX',
      model: prod.sku || 'Padrão',
      category: prod.category || 'Geral',
      imageUrl: prod.image_url || prod.images?.[0] || 'https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=400&q=80',
      specs: prod.description?.slice(0, 120) || 'Ficha canônica gerada a partir do catálogo do sistema',
    })
    refreshMarketplaceData()
  }

  // Produtos do sistema que ainda não estão no Catálogo Mestre
  const promotableProducts = useMemo(() => {
    const masterTitles = new Set(masterCatalog.map((m) => m.title.trim().toLowerCase()))
    const masterSkus = new Set(masterCatalog.map((m) => m.skuBase.trim().toLowerCase()))
    return products.filter((p) => {
      const t = (p.title || p.name || '').trim().toLowerCase()
      const s = (p.sku || '').trim().toLowerCase()
      return t && !masterTitles.has(t) && (!s || !masterSkus.has(s))
    })
  }, [products, masterCatalog])

  const updateBuyBoxWeights = (next: typeof buyBoxWeights) => {
    setBuyBoxWeights(next)
    try { localStorage.setItem('tambli_mkp_buybox_weights', JSON.stringify(next)) } catch {}
  }

  const handleCreateSeller = () => {
    if (!newSellerDraft.tradeName.trim() || !newSellerDraft.document.trim()) return
    const created = sellersAdminStore.createSeller(newSellerDraft, 'MASTER')
    setCreatedSellerId(created?.id || null)
    setNewSellerStep('sucesso')
    refreshMarketplaceData()
  }

  const closeNewSellerFlow = () => {
    setNewSellerModalOpen(false)
    setNewSellerStep('identificacao')
    setCreatedSellerId(null)
    setNewSellerDraft({ tradeName: '', legalName: '', document: '', email: '', phone: '', payoutPixKey: '' })
  }

  const handleBulkSellerStatus = (nextStatus: ManagedSellerStatus) => {
    selectedSellerIds.forEach((id) => {
      sellersAdminStore.updateSeller(id, { status: nextStatus }, 'MASTER', {
        category: 'status',
        action: `Alteração em massa para ${SELLER_STATUS_META[nextStatus].label}`,
      })
    })
    setSelectedSellerIds([])
    refreshMarketplaceData()
  }

  const handleExportSellersCsv = () => {
    const rows = [
      ['Loja', 'Razao Social', 'CNPJ', 'Status', 'Classico%', 'Premium%', 'Repasse'].join(';'),
      ...filteredSellers.map((s) =>
        [s.tradeName, s.legalName, s.document, s.status, s.classicCommissionPct, s.premiumCommissionPct, `D+${s.releaseDaysAfterDelivery}`].join(';')
      ),
    ]
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `vendedores-tambli-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const [page, setPage] = useState<number>(1)
  const [pageSize, setPageSize] = useState<number>(10)

  useEffect(() => {
    setPage(1)
  }, [section, viewParam, statusFilter, search])

  const paginate = <T,>(items: T[]): { rows: T[]; total: number; totalPages: number; currentPage: number } => {
    const total = items.length
    const totalPages = Math.max(1, Math.ceil(total / pageSize))
    const currentPage = Math.min(page, totalPages)
    const start = (currentPage - 1) * pageSize
    return { rows: items.slice(start, start + pageSize), total, totalPages, currentPage }
  }

  const renderTableFooter = (total: number, totalPages: number, currentPage: number) => {
    const start = total === 0 ? 0 : (currentPage - 1) * pageSize + 1
    const end = Math.min(currentPage * pageSize, total)
    return (
      <div className="hub-table-footer">
        <div className="hub-footer-left">
          <span className="hub-footer-counter">
            Mostrando <strong className="hub-footer-strong">{start}</strong>–<strong className="hub-footer-strong">{end}</strong> de <strong className="hub-footer-strong">{total}</strong> registros
          </span>
          <div className="hub-footer-limiter">
            <span className="hub-limiter-label">Exibir</span>
            <select
              className="hub-page-size-select"
              aria-label="Itens por página"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value))
                setPage(1)
              }}
            >
              <option value={10}>10 por pág.</option>
              <option value={25}>25 por pág.</option>
              <option value={50}>50 por pág.</option>
              <option value={100}>100 por pág.</option>
            </select>
          </div>
        </div>
        <div className="hub-pagination">
          <button
            type="button"
            className="hub-page-btn hub-page-btn-text"
            disabled={currentPage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Anterior
          </button>
          <div className="hub-page-numbers">
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .slice(Math.max(0, currentPage - 3), currentPage + 2)
              .map((num) => (
                <button
                  key={num}
                  type="button"
                  className={`hub-page-btn${num === currentPage ? ' active' : ''}`}
                  onClick={() => setPage(num)}
                >
                  {num}
                </button>
              ))}
          </div>
          <button
            type="button"
            className="hub-page-btn hub-page-btn-text"
            disabled={currentPage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Próxima
          </button>
        </div>
      </div>
    )
  }

  const ordersGmv = marketplaceOrders.reduce((acc, o) => acc + (Number(o.total) || 0), 0)
  const ordersCommission = marketplaceOrders.reduce((acc, o) => acc + (Number(o.commission_amount) || 0), 0)
  const ordersAwaitingDispatch = marketplaceOrders.filter((o) => ['confirmed', 'preparing', 'ready_to_ship'].includes(o.status)).length
  const openMediationsCount = marketplaceOrders.filter((o) => ['cancelled', 'returned', 'refunded'].includes(o.status)).length
  const pendingOffers = allOffers.filter((o) => o.status !== 'active' && o.status !== 'paused').length
  const pausedOffers = allOffers.filter((o) => o.status === 'paused').length
  const catalogWithoutOffer = Math.max(0, masterCatalog.length - catalogLinked)
  const sellersWithOrders = new Set(marketplaceOrders.map((order) => order.seller_id)).size
  const sellerEntries = auditLogs.filter((log) => log.action.toLowerCase().includes('cadastro recebido')).length
  const sellerExits = auditLogs.filter((log) => /suspens|desativ|encerr/i.test(`${log.action} ${log.details}`)).length

  // Operador logado (mesma fonte usada pelo Dashboard/chat interno do HUB)
  const operator = (() => {
    let name = 'Alison'
    try {
      const raw = localStorage.getItem('teknix_chat_current_user')
      if (raw) {
        const parsed = JSON.parse(raw)
        if (parsed?.name) name = String(parsed.name)
      }
    } catch {}
    try {
      if (localStorage.getItem('user_nickname')) name = String(localStorage.getItem('user_nickname'))
    } catch {}
    const photo = (() => {
      try { return localStorage.getItem('user_photo_url') || '' } catch { return '' }
    })()
    return { name, firstName: name.trim().split(/\s+/)[0] || name, photo }
  })()

  return (
    <div className="mkp-main">
      <div className="mkp-shell">
          <nav className="mkp-mobile-nav" aria-label="Navegação mobile de vendedores">
            {(
              [
                ['resumo', 'Resumo'],
                ['vendedores', 'Vendedores'],
                ['ofertas', 'Ofertas'],
                ['governanca', 'Governança'],
                ...(businessesSlot ? [['empresas', 'Empresas']] : []),
              ] as [MarketplaceSection, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`mkp-tab-btn${section === id ? ' active' : ''}`}
                onClick={() => setSection(id)}
              >
                {label}
              </button>
            ))}
          </nav>

          {section === 'resumo' && (
            <>
              <div className="mkp-resumo-head">
                <div className="dash-welcome">
                  <div className="dash-avatar dash-avatar-online">
                    {operator.photo ? (
                      <img
                        src={operator.photo}
                        alt={operator.name}
                        width={56}
                        height={56}
                        className="dash-avatar-img"
                      />
                    ) : (
                      <span className="mkp-avatar-initial" aria-hidden="true">
                        {operator.firstName.charAt(0).toUpperCase()}
                      </span>
                    )}
                    <span className="dash-online-dot" aria-label="Online" title="Online" />
                  </div>
                  <div>
                    <h1 className="dash-welcome-name">Olá, {operator.firstName} 👋</h1>
                    <p className="dash-welcome-sub">
                      Gestão de vendedores, ofertas e regras da plataforma em um só lugar.
                    </p>
                  </div>
                </div>
                <div className="mkp-page-actions">
                  <button type="button" className="dash-btn-outline" onClick={handleExportSellersCsv}>
                    Exportar CSV
                  </button>
                  <button type="button" className="dash-btn-outline" onClick={refreshMarketplaceData}>
                    <RefreshCw size={14} /> Atualizar
                  </button>
                  <button type="button" className="dash-btn-outline" onClick={() => setMasterModalOpen(true)}>
                    <Plus size={14} /> Novo produto
                  </button>
                  <button type="button" className="dash-btn-dark" onClick={() => setNewSellerModalOpen(true)}>
                    <Plus size={14} /> Adicionar vendedor
                  </button>
                </div>
              </div>

              {pendingCount > 0 && (
                <InfoNotice
                  id="hub-mkp-pending-sellers"
                  tone="warning"
                  title={`${pendingCount} ${pendingCount === 1 ? 'vendedor aguardando aprovação' : 'vendedores aguardando aprovação'}`}
                  description="Revise os dados cadastrais e as regras financeiras para liberar a operação no marketplace."
                  actionLabel="Revisar vendedores"
                  onAction={() => {
                    setStatusFilter('pending')
                    setSection('vendedores')
                  }}
                />
              )}

              {/* Hero — volume de vendas real do marketplace */}
              <div className="dash-hero-lime">
                <div className="dash-hero-left">
                  <div className="dash-live-icon">
                    <span className="dash-ping-wrap">
                      <span className="dash-ping-outer"></span>
                      <span className="dash-ping-inner"></span>
                    </span>
                  </div>
                  <div>
                    <div className="dash-hero-badge-row">
                      <span className="dash-hero-label">GMV dos vendedores</span>
                      <span className="dash-hero-pill">Ao Vivo</span>
                    </div>
                    <div className="dash-hero-value">
                      <span className="dash-hero-currency">R$</span>
                      {ordersGmv.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </div>
                    <p className="dash-hero-meta">
                      {marketplaceOrders.length} {marketplaceOrders.length === 1 ? 'pedido' : 'pedidos'} •{' '}
                      {activeCount} {activeCount === 1 ? 'vendedor ativo' : 'vendedores ativos'} • Sincronização ativa
                    </p>
                  </div>
                </div>
                <div className="dash-hero-right">
                  <div className="dash-hero-gross">
                    <span className="dash-hero-gross-label">Receita da Tambli</span>
                    <span className="dash-hero-gross-val">
                      R$ {ordersCommission.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <button type="button" className="dash-hero-btn" onClick={() => navigate('/hub/pedidos')}>
                    <span>Ver pedidos</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>

              {/* Indicadores exclusivos da operação multivendedor */}
              <div className="dash-cockpit">
                <div className="dash-cockpit-header">
                  <div>
                    <span className="dash-cockpit-eyebrow">Resumo operacional</span>
                    <h2 className="dash-cockpit-title">Atividades dos vendedores</h2>
                  </div>
                  <div className="dash-cockpit-actions">
                    <button type="button" className="dash-btn-dark" onClick={() => navigate('/hub/produtos')}>
                      <Layers size={13} aria-hidden />
                      Ver produtos
                    </button>
                    <button type="button" className="dash-btn-outline" onClick={() => setSection('vendedores')}>
                      Vendedores
                    </button>
                  </div>
                </div>
                <div className="dash-cockpit-metrics">
                  <button
                    type="button"
                    className="dash-metric dash-metric-clickable"
                    onClick={() => setSection('ofertas')}
                    title="Abrir ofertas"
                  >
                    <div className="dash-metric-label"><span className="dash-dot dash-dot-green"></span>Ofertas ativas</div>
                    <div className="dash-metric-val"><strong>{activeOffers}</strong> <span>de {allOffers.length}</span></div>
                  </button>
                  <button
                    type="button"
                    className="dash-metric dash-metric-clickable"
                    onClick={() => navigate('/hub/produtos')}
                    title="Abrir produtos"
                  >
                    <div className="dash-metric-label"><span className="dash-dot dash-dot-dark"></span>Catálogo com oferta</div>
                    <div className="dash-metric-val"><strong>{catalogLinked}</strong> <span>de {masterCatalog.length}</span></div>
                  </button>
                  <button
                    type="button"
                    className="dash-metric dash-metric-clickable"
                    onClick={() => navigate('/hub/financeiro')}
                    title="Abrir financeiro"
                  >
                    <div className="dash-metric-label"><span className="dash-dot dash-dot-orange"></span>Comissão estimada</div>
                    <div className="dash-metric-val">
                      <strong>R$ {commissionEstimate.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong>
                    </div>
                  </button>
                  <button
                    type="button"
                    className="dash-metric dash-metric-clickable"
                    onClick={() => { setStatusFilter('pending'); setSection('vendedores') }}
                    title="Revisar vendedores aguardando aprovação"
                  >
                    <div className="dash-metric-label"><span className="dash-dot dash-dot-red"></span>Aguardando aprovação</div>
                    <div className="dash-metric-val"><strong>{pendingCount}</strong> <span>{pendingCount === 1 ? 'vendedor' : 'vendedores'}</span></div>
                  </button>
                </div>
              </div>

              {/* Gráfico de evolução de GMV real do Marketplace */}
              {(() => {
                const daysCount = chartPeriod === '7d' ? 7 : chartPeriod === '30d' ? 30 : 90
                const bucketCount = 7
                const bucketDays = Math.max(1, Math.ceil(daysCount / bucketCount))
                const now = new Date()
                const validMkpOrders = marketplaceOrders.filter((o) => !['cancelled', 'returned', 'refunded'].includes(o.status))
                const series = Array.from({ length: bucketCount }, (_, idx) => {
                  const end = new Date(now)
                  end.setDate(now.getDate() - (bucketCount - 1 - idx) * bucketDays)
                  const start = new Date(end)
                  start.setDate(end.getDate() - bucketDays)
                  const val = validMkpOrders
                    .filter((o) => {
                      const t = new Date(o.created_at)
                      return t > start && t <= end
                    })
                    .reduce((acc, o) => acc + (Number(o.total) || 0), 0)
                  const label = end.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')
                  return { day: label, val }
                })
                const totalInPeriod = series.reduce((acc, s) => acc + s.val, 0)
                const maxVal = Math.max(...series.map((s) => s.val), 1)
                const pts = series.map((s, idx) => {
                  const x = 16 + (idx * (560 / (series.length - 1)))
                  const y = 128 - ((s.val / maxVal) * 104)
                  return { ...s, x, y }
                })
                const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ')
                const activePt = hoveredDay !== null ? pts[hoveredDay] : null
                return (
                  <div className="mkp-chart-card">
                    <div className="mkp-chart-head">
                      <div>
                        <span className="dash-cockpit-eyebrow">Desempenho</span>
                        <h2 className="dash-cockpit-title">Evolução de faturamento</h2>
                        {!activePt && <span className="mkp-chart-hint">GMV real dos últimos {daysCount} dias</span>}
                        {activePt && (
                          <span className="mkp-chart-hint">
                            {activePt.day}: <strong>R$ {activePt.val.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong>
                          </span>
                        )}
                      </div>
                      <div className="mkp-tabs">
                        {([['7d', '7 dias'], ['30d', '30 dias'], ['90d', '90 dias']] as const).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            className={`mkp-tab-btn${chartPeriod === id ? ' active' : ''}`}
                            onClick={() => setChartPeriod(id)}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                    {totalInPeriod === 0 ? (
                      <div className="mkp-empty-box">
                        <p className="mkp-empty-box-title">Nenhuma venda registrada neste período</p>
                        <p className="mkp-empty-box-desc">O gráfico será preenchido conforme os pedidos forem confirmados.</p>
                        <button type="button" className="mkp-btn-ghost" onClick={() => setSection('pedidos')}>
                          Ver pedidos do marketplace
                        </button>
                      </div>
                    ) : (
                      <>
                        <svg viewBox="0 0 600 144" preserveAspectRatio="none" className="mkp-linechart-svg" aria-label="Evolução diária de faturamento">
                          {[100, 72, 44, 16].map((y) => (
                            <line key={y} x1="16" x2="576" y1={y} y2={y} stroke="var(--mkp-border-subtle)" strokeWidth="1" />
                          ))}
                          <path d={linePath} fill="none" stroke="var(--mkp-primary)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                          {pts.map((p, idx) => (
                            <g key={p.day}>
                              <rect
                                x={p.x - 40}
                                y="12"
                                width="80"
                                height="120"
                                fill="transparent"
                                style={{ cursor: 'pointer' }}
                                onMouseEnter={() => setHoveredDay(idx)}
                                onMouseLeave={() => setHoveredDay(null)}
                              />
                              <circle
                                cx={p.x}
                                cy={p.y}
                                r={hoveredDay === idx ? 5 : 3.5}
                                fill="var(--mkp-surface)"
                                stroke="var(--mkp-primary)"
                                strokeWidth="2"
                                pointerEvents="none"
                              />
                            </g>
                          ))}
                        </svg>
                        <div className="mkp-linechart-xlabels">
                          {pts.map((p, idx) => (
                            <span key={p.day} className={`mkp-linechart-xlabel${idx === pts.length - 1 ? ' today' : ''}`}>
                              {p.day}
                            </span>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )
              })()}

              {/* Saúde & Catálogo */}
              <div className="mkp-section-bar">
                <div>
                  <span className="dash-cockpit-eyebrow">Operação e catálogo</span>
                  <h2 className="dash-cockpit-title">Saúde da operação</h2>
                </div>
                <button type="button" className="mkp-section-link" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }} onClick={() => setSection('catalogo')}>
                  Abrir catálogo mestre <ChevronRight size={13} />
                </button>
              </div>

              <div className="mkp-two-col">
                <div className="mkp-card">
                  <div className="mkp-card-header">
                    <div>
                      <h3>Saúde</h3>
                    </div>
                  </div>
                  <div className="mkp-kv-list">
                    <div className="mkp-kv-row"><span>Vendedores aprovados</span><strong>{approvalRate}%</strong></div>
                    <div className="mkp-progress"><span style={{ width: `${approvalRate}%` }} /></div>
                    <div className="mkp-kv-row"><span>Ofertas ativas</span><strong>{allOffers.length ? Math.round((activeOffers / allOffers.length) * 100) : 0}%</strong></div>
                    <div className="mkp-progress mkp-progress--success"><span style={{ width: `${allOffers.length ? (activeOffers / allOffers.length) * 100 : 0}%` }} /></div>
                    <div className="mkp-kv-row"><span>Catálogo com oferta</span><strong>{masterCatalog.length ? Math.round((catalogLinked / masterCatalog.length) * 100) : 0}%</strong></div>
                    <div className="mkp-progress mkp-progress--warning"><span style={{ width: `${masterCatalog.length ? (catalogLinked / masterCatalog.length) * 100 : 0}%` }} /></div>
                  </div>
                </div>

                <div className="mkp-card">
                  <div className="mkp-card-header">
                    <div>
                      <h3>Catálogo mestre</h3>
                    </div>
                  </div>
                  <div className="mkp-kv-list">
                    {masterCatalog.slice(0, 3).map((p) => {
                      const count = allOffers.filter((o) => o.masterProductId === p.id).length
                      return (
                        <div className="mkp-kv-row" key={p.id}>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.title}</span>
                          <strong>{count} {count === 1 ? 'oferta' : 'ofertas'}</strong>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>

              {/* Precisam de você */}
              <div className="mkp-section-bar">
                <div>
                  <span className="dash-cockpit-eyebrow">Precisam de você</span>
                  <h2 className="dash-cockpit-title">Ações prioritárias</h2>
                </div>
              </div>

              <div className="mkp-action-list">
                <button type="button" className="mkp-action-row" onClick={() => { setStatusFilter('pending'); setSection('vendedores') }}>
                  <div className="mkp-mini-icon"><Store size={16} /></div>
                  <div className="mkp-action-row-body">
                    <div className="mkp-action-row-title">{pendingCount} {pendingCount === 1 ? 'vendedor aguardando aprovação' : 'vendedores aguardando aprovação'}</div>
                    <div className="mkp-action-row-sub">Aprovar conta</div>
                  </div>
                  <ChevronRight size={16} className="mkp-action-row-chevron" />
                </button>
                <button type="button" className="mkp-action-row" onClick={() => setSection('ofertas', { view: 'revisao' })}>
                  <div className="mkp-mini-icon"><ShoppingBag size={16} /></div>
                  <div className="mkp-action-row-body">
                    <div className="mkp-action-row-title">{pendingOffers} {pendingOffers === 1 ? 'anúncio aguardando moderação' : 'anúncios aguardando moderação'}</div>
                    <div className="mkp-action-row-sub">Revisar oferta</div>
                  </div>
                  <ChevronRight size={16} className="mkp-action-row-chevron" />
                </button>
                <button type="button" className="mkp-action-row" onClick={() => setSection('pedidos', { view: 'sla' })}>
                  <div className="mkp-mini-icon"><Clock size={16} /></div>
                  <div className="mkp-action-row-body">
                    <div className="mkp-action-row-title">{ordersAwaitingDispatch} {ordersAwaitingDispatch === 1 ? 'pedido aguardando despacho' : 'pedidos aguardando despacho'}</div>
                    <div className="mkp-action-row-sub">Acompanhar SLA</div>
                  </div>
                  <ChevronRight size={16} className="mkp-action-row-chevron" />
                </button>
                <button type="button" className="mkp-action-row" onClick={() => setSection('pedidos', { view: 'mediacoes' })}>
                  <div className="mkp-mini-icon"><AlertTriangle size={16} /></div>
                  <div className="mkp-action-row-body">
                    <div className="mkp-action-row-title">{openMediationsCount} {openMediationsCount === 1 ? 'mediação / devolução aberta' : 'mediações / devoluções abertas'}</div>
                    <div className="mkp-action-row-sub">Resolver ocorrência</div>
                  </div>
                  <ChevronRight size={16} className="mkp-action-row-chevron" />
                </button>
              </div>
            </>
          )}

          {section === 'vendedores' && (
            <>
              <div className="mkp-page-header">
                <h2 className="mkp-page-title">
                  {viewParam === 'reputacao' ? 'Reputação & SLA dos vendedores' : 'Vendedores'}
                </h2>
                <div className="mkp-page-actions">
                  <button type="button" className="mkp-btn-ghost" onClick={handleExportSellersCsv}>
                    Exportar CSV
                  </button>
                  <button type="button" className="mkp-btn-primary" onClick={() => setNewSellerModalOpen(true)}>
                    <Plus size={14} /> Adicionar vendedor
                  </button>
                  <button type="button" className="mkp-btn-ghost" onClick={refreshMarketplaceData}>
                    <RefreshCw size={14} /> Atualizar
                  </button>
                </div>
              </div>

              <MarketplaceContextSummary
                title="Base de vendedores"
                metrics={[
                  { value: totalCount, label: 'vendedores no ecossistema', onClick: () => setSection('vendedores', { status: 'all' }) },
                  { value: activeCount, label: 'ativos', tone: 'success', onClick: () => setSection('vendedores', { status: 'active' }) },
                  { value: pendingCount + underReviewCount, label: 'em aprovação ou revisão', tone: 'warning', onClick: () => setSection('vendedores', { status: pendingCount ? 'pending' : 'under_review' }) },
                  { value: suspendedCount, label: 'suspensos', tone: 'danger', onClick: () => setSection('vendedores', { status: 'suspended' }) },
                  { value: `+${sellerEntries} / -${sellerExits}`, label: 'entradas / saídas registradas' },
                ]}
              />

              {viewParam === 'reputacao' ? (() => {
                const pg = paginate(sellers)
                const cutoff = Date.now() - 60 * 24 * 60 * 60 * 1000
                const globalOrders = marketplaceOrders.filter((o) => !o.created_at || new Date(o.created_at).getTime() >= cutoff)
                const validGlobalOrders = globalOrders.filter((o) => !['cancelled', 'refunded'].includes(o.status))
                const globalLate = validGlobalOrders.filter((o) => o.deadline && (o.dispatched_at ? new Date(o.dispatched_at).getTime() > new Date(o.deadline).getTime() : Date.now() > new Date(o.deadline).getTime())).length
                const globalCanceled = globalOrders.filter((o) => o.status === 'cancelled').length
                const globalReturns = globalOrders.filter((o) => ['returned', 'refunded'].includes(o.status)).length
                const globalRates = {
                  late: validGlobalOrders.length ? (globalLate / validGlobalOrders.length) * 100 : 0,
                  canceled: validGlobalOrders.length ? (globalCanceled / validGlobalOrders.length) * 100 : 0,
                  returns: validGlobalOrders.length ? (globalReturns / validGlobalOrders.length) * 100 : 0,
                }
                return (
                <>
                <div className="mkp-kpi-strip" style={{ marginBottom: 16 }}>
                  <div className="mkp-kpi-strip-item"><div className="mkp-kpi-strip-value">{validGlobalOrders.length}</div><div className="mkp-kpi-strip-label">vendas válidas · 60 dias</div></div>
                  <div className="mkp-kpi-strip-item"><div className="mkp-kpi-strip-value">{globalRates.late.toFixed(1)}%</div><div className="mkp-kpi-strip-label">atrasos globais</div></div>
                  <div className="mkp-kpi-strip-item"><div className="mkp-kpi-strip-value">{globalRates.canceled.toFixed(1)}%</div><div className="mkp-kpi-strip-label">cancelamentos globais</div></div>
                  <div className="mkp-kpi-strip-item"><div className="mkp-kpi-strip-value">{globalRates.returns.toFixed(1)}%</div><div className="mkp-kpi-strip-label">devoluções globais</div></div>
                </div>
                <div className="mkp-card" style={{ marginBottom: 16, padding: 16 }}>
                  <div className="mkp-card-header" style={{ marginBottom: 12 }}><h3>Saúde global do ecossistema</h3><span className="mkp-cell-sub">últimos 60 dias</span></div>
                  {[['Atrasos', globalRates.late, 10, '#f59e0b'], ['Cancelamentos', globalRates.canceled, 1.5, '#ef4444'], ['Devoluções / reclamações', globalRates.returns, 2, '#8b5cf6']].map(([label, value, target, color]) => (
                    <div key={String(label)} style={{ display: 'grid', gridTemplateColumns: '170px 1fr 80px', gap: 12, alignItems: 'center', marginTop: 10, fontSize: 12 }}>
                      <span>{label}</span>
                      <div style={{ height: 8, borderRadius: 999, background: '#eef2f7', overflow: 'hidden' }}><div style={{ width: `${Math.min(100, Number(value) * 5)}%`, height: '100%', background: color, borderRadius: 999 }} /></div>
                      <strong>{Number(value).toFixed(1)}% <span className="mkp-cell-sub">/ {target}%</span></strong>
                    </div>
                  ))}
                </div>
                <div className="mkp-card mkp-table-card">
                  <div style={{ padding: '14px 16px', color: 'var(--mkp-text-muted)', fontSize: 12 }}>
                    Termômetro operacional dos últimos 60 dias. A reputação começa após 10 vendas concluídas e considera atrasos, cancelamentos e devoluções/reclamações.
                  </div>
                  <table className="mkp-table">
                    <thead>
                      <tr>
                        <th>Vendedor</th>
                        <th>Termômetro</th>
                        <th>Ofertas ativas</th>
                        <th>Vendas válidas</th>
                        <th>Atrasos</th>
                        <th>Cancelamentos</th>
                        <th>Devoluções</th>
                        <th>Liberação</th>
                        <th style={{ textAlign: 'right' }}>Ação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pg.rows.map((seller) => {
                        const sellerOffersCount = allOffers.filter((o) => o.sellerId === seller.id && o.status === 'active').length
                        const cutoff = Date.now() - 60 * 24 * 60 * 60 * 1000
                        const sellerOrders = marketplaceOrders.filter((o) => o.seller_id === seller.id && (!o.created_at || new Date(o.created_at).getTime() >= cutoff))
                        const validOrders = sellerOrders.filter((o) => !['cancelled', 'refunded'].includes(o.status))
                        const canceledCount = sellerOrders.filter((o) => o.status === 'cancelled').length
                        const returnedCount = sellerOrders.filter((o) => ['returned', 'refunded'].includes(o.status)).length
                        const lateCount = validOrders.filter((o) => {
                          if (!o.deadline) return false
                          const deadline = new Date(o.deadline).getTime()
                          return o.dispatched_at ? new Date(o.dispatched_at).getTime() > deadline : Date.now() > deadline
                        }).length
                        const volumeReady = validOrders.length >= 10
                        const cancelRate = validOrders.length ? (canceledCount / validOrders.length) * 100 : 0
                        const lateRate = validOrders.length ? (lateCount / validOrders.length) * 100 : 0
                        const returnRate = validOrders.length ? (returnedCount / validOrders.length) * 100 : 0
                        const isGreen = volumeReady && seller.status === 'active' && cancelRate <= 1.5 && lateRate <= 10 && returnRate <= 2
                        const isCritical = seller.status === 'suspended' || (volumeReady && (cancelRate > 4 || lateRate > 22 || returnRate > 8))
                        const repLabel = !volumeReady ? `Cinza (${validOrders.length}/10)` : isCritical ? 'Vermelha (crítica)' : isGreen ? 'Verde' : 'Amarela / atenção'
                        const repStyle = seller.status === 'suspended'
                          ? { background: 'var(--mkp-danger-bg)', color: 'var(--mkp-danger-text)' }
                          : isGreen
                            ? { background: 'var(--mkp-success-bg)', color: 'var(--mkp-success-text)' }
                            : { background: 'var(--mkp-warning-bg)', color: 'var(--mkp-warning-text)' }
                        return (
                          <tr key={seller.id}>
                            <td>
                              <div className="mkp-cell-title">{seller.tradeName}</div>
                              <div className="mkp-cell-sub">{seller.addressCity}/{seller.addressState}</div>
                            </td>
                            <td>
                              <span className="mkp-status-pill" style={repStyle}>{repLabel}</span>
                            </td>
                            <td>{sellerOffersCount}</td>
                            <td>{validOrders.length}</td>
                            <td>{lateCount} <span className="mkp-cell-sub">({lateRate.toFixed(1)}%)</span></td>
                            <td>{canceledCount}</td>
                            <td>{returnedCount}</td>
                            <td><strong>D+{seller.releaseDaysAfterDelivery}</strong></td>
                            <td style={{ textAlign: 'right' }}>
                              <button
                                type="button"
                                className="mkp-btn-ghost"
                                onClick={() => navigate(`/hub/marketplace/vendedor/${seller.id}`)}
                              >
                                Vendedor 360º
                              </button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                  {renderTableFooter(pg.total, pg.totalPages, pg.currentPage)}
                </div>
                </>
                ); })() : (
                <>
                  <div className="mkp-toolbar">
                    <div className="mkp-search-box">
                      <Search size={15} />
                      <input
                        type="text"
                        placeholder="Buscar por loja, razão social ou CNPJ"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                    </div>
                    {selectedSellerIds.length > 0 && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--mkp-text-title)' }}>
                          {selectedSellerIds.length} selecionado(s)
                        </span>
                        <button type="button" className="mkp-btn-primary" onClick={() => handleBulkSellerStatus('active')}>
                          Aprovar selecionados
                        </button>
                        <button type="button" className="mkp-btn-ghost" onClick={() => handleBulkSellerStatus('suspended')}>
                          Suspender selecionados
                        </button>
                      </div>
                    )}
                  </div>

                  {(() => {
                    const pg = paginate(filteredSellers)
                    return (
                  <div className="mkp-card mkp-table-card">
                    <table className="mkp-table">
                      <thead>
                        <tr>
                          <th style={{ width: 36 }}>
                            <input
                              type="checkbox"
                              aria-label="Selecionar todos"
                              checked={pg.rows.length > 0 && selectedSellerIds.length === pg.rows.length}
                              onChange={(e) =>
                                setSelectedSellerIds(e.target.checked ? pg.rows.map((s) => s.id) : [])
                              }
                            />
                          </th>
                          <th>Loja / Razão social</th>
                          <th>CNPJ</th>
                          <th>Status</th>
                          <th>Regra financeira</th>
                          <th>Split Mercado Pago</th>
                          <th style={{ textAlign: 'right' }}>Ação</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pg.rows.map((seller) => {
                          const badge = SELLER_STATUS_META[seller.status]
                          const isChecked = selectedSellerIds.includes(seller.id)
                          return (
                            <tr key={seller.id}>
                              <td>
                                <input
                                  type="checkbox"
                                  aria-label={`Selecionar ${seller.tradeName}`}
                                  checked={isChecked}
                                  onChange={(e) =>
                                    setSelectedSellerIds((prev) =>
                                      e.target.checked ? [...prev, seller.id] : prev.filter((id) => id !== seller.id)
                                    )
                                  }
                                />
                              </td>
                              <td>
                                <div className="mkp-cell-title">{seller.tradeName}</div>
                                <div className="mkp-cell-sub">{seller.legalName}</div>
                              </td>
                              <td className="mkp-cell-mono">{seller.document}</td>
                              <td>
                                <span className="mkp-status-pill" style={{ background: badge.bg, color: badge.color }}>
                                  {badge.label}
                                </span>
                              </td>
                              <td>
                                {seller.classicCommissionPct}% / {seller.premiumCommissionPct}% · <strong>D+{seller.releaseDaysAfterDelivery}</strong>
                              </td>
                              <td>
                                <span
                                  className="mkp-status-pill"
                                  style={{
                                    background: seller.mpSplitConnected ? 'var(--mkp-success-bg)' : 'var(--mkp-neutral-bg)',
                                    color: seller.mpSplitConnected ? 'var(--mkp-success-text)' : 'var(--mkp-text-secondary)',
                                  }}
                                >
                                  {seller.mpSplitConnected ? 'Conectado' : 'Pendente'}
                                </span>
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                  {seller.status !== 'active' && (
                                    <button
                                      type="button"
                                      className="mkp-btn-ghost"
                                      onClick={() => {
                                        sellersAdminStore.updateSeller(seller.id, { status: 'active' }, 'MASTER', {
                                          category: 'status',
                                          action: 'Vendedor aprovado',
                                        })
                                        refreshMarketplaceData()
                                      }}
                                    >
                                      Aprovar
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => navigate(`/hub/marketplace/vendedor/${seller.id}`)}
                                    className="mkp-btn-primary"
                                  >
                                    <Settings size={14} /> Gerenciar
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                        {pg.rows.length === 0 && (
                          <tr><td colSpan={7} className="mkp-empty">Nenhum vendedor encontrado para este filtro</td></tr>
                        )}
                      </tbody>
                    </table>
                    {renderTableFooter(pg.total, pg.totalPages, pg.currentPage)}
                  </div>
                    )
                  })()}
                </>
              )}
            </>
          )}

          {section === 'catalogo' && (
            <>
              <div className="mkp-page-header">
                <h2 className="mkp-page-title">
                  {viewParam === 'sistema'
                    ? 'Produtos do sistema'
                    : viewParam === 'buybox'
                      ? 'Regras de Buy Box'
                      : 'Catálogo mestre'}
                </h2>
                <div className="mkp-page-actions">
                  <button type="button" className="mkp-btn-primary" onClick={() => setMasterModalOpen(true)}>
                    <Plus size={14} /> Novo produto
                  </button>
                </div>
              </div>

              <MarketplaceContextSummary
                title="Catálogo"
                metrics={[
                  { value: masterCatalog.length, label: 'produtos mestre', onClick: () => setSection('catalogo') },
                  { value: catalogLinked, label: 'com oferta vinculada', tone: 'success', onClick: () => setSection('ofertas') },
                  { value: catalogWithoutOffer, label: 'sem oferta publicada', tone: catalogWithoutOffer ? 'warning' : 'default' },
                  { value: pendingOffers, label: 'anúncios em revisão', tone: pendingOffers ? 'warning' : 'default', onClick: () => setSection('ofertas', { view: 'revisao' }) },
                ]}
              />

              {viewParam === 'buybox' && (() => {
                const totalWeight = buyBoxWeights.price + buyBoxWeights.reputation + buyBoxWeights.delivery + buyBoxWeights.stock + buyBoxWeights.cancellations
                const criteria = [
                  { key: 'price', label: 'Preço final', value: buyBoxWeights.price },
                  { key: 'reputation', label: 'Reputação do vendedor', value: buyBoxWeights.reputation },
                  { key: 'delivery', label: 'Prazo de entrega', value: buyBoxWeights.delivery },
                  { key: 'stock', label: 'Disponibilidade de estoque', value: buyBoxWeights.stock },
                  { key: 'cancellations', label: 'Histórico de cancelamentos', value: buyBoxWeights.cancellations },
                ] as const
                return (
                  <div className="mkp-card">
                    <div className="mkp-card-header" style={{ marginBottom: 16 }}>
                      <div>
                        <h3>Simulador de critérios da Buy Box</h3>
                      </div>
                      <button
                        type="button"
                        className="mkp-btn-ghost"
                        onClick={() => updateBuyBoxWeights({ price: 40, reputation: 25, delivery: 20, stock: 10, cancellations: 5 })}
                      >
                        Restaurar configuração
                      </button>
                    </div>
                    <div style={{ display: 'grid', gap: 12 }}>
                      {criteria.map((c) => (
                        <div key={c.key} style={{ display: 'grid', gap: 4 }}>
                          <div className="mkp-kv-row">
                            <span>{c.label}</span>
                            <strong>{c.value}%</strong>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={c.value}
                            onChange={(e) => updateBuyBoxWeights({ ...buyBoxWeights, [c.key]: Number(e.target.value) })}
                            style={{ width: '100%', accentColor: 'var(--mkp-text-title)' }}
                          />
                        </div>
                      ))}
                      <div className="mkp-kv-row" style={{ paddingTop: 12, borderTop: '1px solid var(--mkp-surface-muted)' }}>
                        <strong>Peso total</strong>
                        <strong style={{ color: totalWeight === 100 ? 'var(--mkp-success-text)' : 'var(--mkp-warning-text)' }}>
                          {totalWeight}% {totalWeight !== 100 ? '(ajuste para 100%)' : ''}
                        </strong>
                      </div>
                    </div>
                  </div>
                )
              })()}

              {viewParam !== 'sistema' && (
                <div className="mkp-card" style={{ padding: '14px 20px' }}>
                  <div className="mkp-kv-row" style={{ flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                      <strong>Buy Box</strong>
                      <div className="mkp-tabs">
                        <button
                          type="button"
                          className={`mkp-tab-btn${buyBoxMode === 'balanced' ? ' active' : ''}`}
                          onClick={() => updateBuyBoxMode('balanced')}
                        >
                          Rotação
                        </button>
                        <button
                          type="button"
                          className={`mkp-tab-btn${buyBoxMode === 'lowest_price' ? ' active' : ''}`}
                          onClick={() => updateBuyBoxMode('lowest_price')}
                        >
                          Menor preço
                        </button>
                      </div>
                    </div>
                    {buyBoxMode === 'balanced' && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 12, color: 'var(--mkp-text-muted)' }}>Faixa</span>
                        {[2, 3, 5].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => updateBuyBoxMargin(pct)}
                            className={`mkp-tab-btn${buyBoxMarginPct === pct ? ' active' : ''}`}
                            style={{ border: '1px solid var(--mkp-border)' }}
                          >
                            +{pct}%
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {viewParam !== 'sistema' && (() => {
                const q = catalogSearch.trim().toLowerCase()
                const filteredMaster = q
                  ? masterCatalog.filter((p) =>
                      p.title.toLowerCase().includes(q) ||
                      p.ean.toLowerCase().includes(q) ||
                      p.brand.toLowerCase().includes(q) ||
                      p.category.toLowerCase().includes(q)
                    )
                  : masterCatalog
                const pg = paginate(filteredMaster)
                return (
                <>
                  <div className="mkp-toolbar">
                    <div className="mkp-search-box">
                      <Search size={15} />
                      <input
                        type="text"
                        placeholder="Buscar por título, EAN, marca ou categoria"
                        value={catalogSearch}
                        onChange={(e) => setCatalogSearch(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="mkp-card mkp-table-card">
                  <div className="mkp-table-scroll">
                    <table className="mkp-table">
                      <thead>
                        <tr>
                          <th>Produto</th><th>EAN / SKU</th><th>Marca</th><th>Categoria</th><th>Ofertas</th><th>Buy Box</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pg.rows.map((p) => {
                          const offerCount = allOffers.filter((o) => o.masterProductId === p.id).length
                          return (
                            <tr key={p.id}>
                              <td><div className="mkp-cell-title">{p.title}</div></td>
                              <td className="mkp-cell-mono">{p.ean}</td>
                              <td>{p.brand}</td>
                              <td>{p.category}</td>
                              <td><span className="mkp-count-badge">{offerCount}</span></td>
                              <td>
                                <span className="mkp-status-pill" style={{ background: 'var(--mkp-bg)', color: 'var(--mkp-neutral-text)' }}>
                                  {buyBoxMode === 'balanced' ? `Rotação +${buyBoxMarginPct}%` : 'Menor preço'}
                                </span>
                              </td>
                            </tr>
                          )
                        })}
                        {pg.rows.length === 0 && (
                          <tr><td colSpan={6} className="mkp-empty">Nenhum produto no catálogo</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  {renderTableFooter(pg.total, pg.totalPages, pg.currentPage)}
                </div>
                </>
                ); })()}

              {(viewParam === 'sistema' || (!viewParam && promotableProducts.length > 0)) && (
                <>
                  {!viewParam && (
                    <div className="mkp-section-bar">
                      <span className="mkp-section-eyebrow">Produtos do sistema ({promotableProducts.length})</span>
                    </div>
                  )}
                  {(() => {
                    const pg = paginate(promotableProducts)
                    return (
                  <div className="mkp-card mkp-table-card">
                    <div className="mkp-table-scroll">
                      <table className="mkp-table">
                        <thead>
                          <tr>
                            <th>Produto</th><th>SKU</th><th>Categoria</th><th>Preço</th><th style={{ textAlign: 'right' }}>Ação</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pg.rows.map((prod) => {
                            const catLabel = prod.category && !/^[0-9a-f-]{32,}$/i.test(prod.category) ? prod.category : 'Geral'
                            return (
                              <tr key={prod.id}>
                                <td><div className="mkp-cell-title">{prod.title || prod.name}</div></td>
                                <td className="mkp-cell-mono">{prod.sku || '—'}</td>
                                <td>{catLabel}</td>
                                <td><strong>R$ {(Number(prod.price) || 0).toFixed(2)}</strong></td>
                                <td style={{ textAlign: 'right' }}>
                                  <button type="button" className="mkp-btn-ghost" onClick={() => handlePromoteToMaster(prod)}>
                                    Tornar catálogo
                                  </button>
                                </td>
                              </tr>
                            )
                          })}
                          {pg.rows.length === 0 && (
                            <tr><td colSpan={5} className="mkp-empty">Todos os produtos do sistema já estão no catálogo mestre</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                    {renderTableFooter(pg.total, pg.totalPages, pg.currentPage)}
                  </div>
                    )
                  })()}
                </>
              )}
            </>
          )}

          {section === 'ofertas' && (() => {
            const baseOffers = viewParam === 'revisao'
              ? allOffers.filter((o) => o.status === 'under_review')
              : allOffers
            const q = offersSearch.trim().toLowerCase()
            const visibleOffers = q
              ? baseOffers.filter((o) => {
                  const master = masterCatalog.find((p) => p.id === o.masterProductId)
                  const seller = sellers.find((s) => s.id === o.sellerId)
                  return (
                    o.sellerSku.toLowerCase().includes(q) ||
                    (master?.title || '').toLowerCase().includes(q) ||
                    (seller?.tradeName || '').toLowerCase().includes(q)
                  )
                })
              : baseOffers
            const pg = paginate(visibleOffers)
            return (
              <>
                <div className="mkp-page-header">
                  <h2 className="mkp-page-title">
                    {viewParam === 'revisao' ? 'Moderação de anúncios' : 'Ofertas vinculadas'}
                  </h2>
                  <div className="mkp-page-actions">
                    <div className="mkp-tabs">
                      <button
                        type="button"
                        className={`mkp-tab-btn${viewParam !== 'revisao' ? ' active' : ''}`}
                        onClick={() => setSection('ofertas')}
                      >
                        Todas ({allOffers.length})
                      </button>
                      <button
                        type="button"
                        className={`mkp-tab-btn${viewParam === 'revisao' ? ' active' : ''}`}
                        onClick={() => setSection('ofertas', { view: 'revisao' })}
                      >
                        Em revisão ({pendingOffers})
                      </button>
                    </div>
                    <button type="button" className="mkp-btn-ghost" onClick={refreshMarketplaceData}>
                      <RefreshCw size={14} /> Atualizar
                    </button>
                  </div>
                </div>

                <MarketplaceContextSummary
                  title="Ofertas"
                  metrics={[
                    { value: allOffers.length, label: 'ofertas cadastradas' },
                    { value: activeOffers, label: 'ativas', tone: 'success' },
                    { value: pendingOffers, label: 'em moderação', tone: pendingOffers ? 'warning' : 'default', onClick: () => setSection('ofertas', { view: 'revisao' }) },
                    { value: pausedOffers, label: 'pausadas' },
                  ]}
                />

                <div className="mkp-toolbar">
                  <div className="mkp-search-box">
                    <Search size={15} />
                    <input
                      type="text"
                      placeholder="Buscar por vendedor, produto ou SKU"
                      value={offersSearch}
                      onChange={(e) => setOffersSearch(e.target.value)}
                    />
                  </div>
                </div>

                <div className="mkp-card mkp-table-card">
                  <div className="mkp-table-scroll">
                    <table className="mkp-table">
                      <thead>
                        <tr>
                          <th>Vendedor</th><th>Produto (Catálogo mestre)</th><th>SKU</th><th>Modalidade</th><th>Preço</th><th>Estoque</th><th>Status</th><th style={{ textAlign: 'right' }}>Moderação</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pg.rows.map((o) => {
                          const master = masterCatalog.find((p) => p.id === o.masterProductId)
                          const seller = sellers.find((s) => s.id === o.sellerId)
                          return (
                            <tr key={o.id}>
                              <td>
                                <button
                                  type="button"
                                  className="mkp-link-btn"
                                  onClick={() => navigate(`/hub/marketplace/vendedor/${o.sellerId}`)}
                                >
                                  {seller?.tradeName || o.sellerId}
                                </button>
                              </td>
                              <td>{master?.title || o.masterProductId}</td>
                              <td className="mkp-cell-mono">{o.sellerSku}</td>
                              <td>{o.listingType === 'premium' ? 'Premium' : 'Clássico'}</td>
                              <td><strong>R$ {o.price.toFixed(2)}</strong></td>
                              <td>{o.stock} un.</td>
                              <td>
                                <span className="mkp-status-pill" style={{
                                  background: o.status === 'active' ? 'var(--mkp-success-bg)' : o.status === 'paused' ? 'var(--mkp-neutral-bg)' : 'var(--mkp-warning-bg)',
                                  color: o.status === 'active' ? 'var(--mkp-success-text)' : o.status === 'paused' ? 'var(--mkp-neutral-text)' : 'var(--mkp-warning-text)',
                                }}>
                                  {o.status === 'active' ? 'Ativa' : o.status === 'paused' ? 'Pausada' : 'Em revisão'}
                                </span>
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                {o.status === 'active' ? (
                                  <button type="button" className="mkp-btn-ghost" onClick={() => handleToggleOfferStatus(o, 'paused')}>
                                    Pausar
                                  </button>
                                ) : (
                                  <button type="button" className="mkp-btn-primary" onClick={() => handleToggleOfferStatus(o, 'active')}>
                                    Aprovar
                                  </button>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                        {pg.rows.length === 0 && (
                          <tr><td colSpan={8} className="mkp-empty">Nenhuma oferta encontrada nesta visão</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  {renderTableFooter(pg.total, pg.totalPages, pg.currentPage)}
                </div>
              </>
            )
          })()}

          {section === 'pedidos' && (() => {
            const baseOrders = marketplaceOrders.filter((ord) => {
              if (viewParam === 'envios') {
                return ['confirmed', 'preparing', 'ready_to_ship', 'shipped', 'in_transit'].includes(ord.status)
              }
              if (viewParam === 'mediacoes') {
                return ['cancelled', 'returned', 'refunded'].includes(ord.status)
              }
              if (viewParam === 'sla') {
                return !['delivered', 'cancelled', 'returned', 'refunded'].includes(ord.status)
              }
              return true
            })
            const q = ordersSearch.trim().toLowerCase()
            const filteredOrders = q
              ? baseOrders.filter((ord) => {
                  const seller = sellers.find((s) => s.id === ord.seller_id)
                  return (
                    ord.order_number.toLowerCase().includes(q) ||
                    ord.buyer_name.toLowerCase().includes(q) ||
                    (seller?.tradeName || '').toLowerCase().includes(q)
                  )
                })
              : baseOrders
            const pg = paginate(filteredOrders)
            return (
              <>
                <div className="mkp-page-header">
                  <h2 className="mkp-page-title">
                    {viewParam === 'envios'
                      ? 'Envios & etiquetas'
                      : viewParam === 'mediacoes'
                        ? 'Devoluções & mediações'
                        : viewParam === 'sla'
                          ? 'Prazos & SLA de despacho'
                          : 'Pedidos do marketplace'}
                  </h2>
                  <div className="mkp-page-actions">
                    <div className="mkp-tabs">
                      <button
                        type="button"
                        className={`mkp-tab-btn${!viewParam ? ' active' : ''}`}
                        onClick={() => setSection('pedidos')}
                      >
                        Todos ({marketplaceOrders.length})
                      </button>
                      <button
                        type="button"
                        className={`mkp-tab-btn${viewParam === 'envios' ? ' active' : ''}`}
                        onClick={() => setSection('pedidos', { view: 'envios' })}
                      >
                        Envios
                      </button>
                      <button
                        type="button"
                        className={`mkp-tab-btn${viewParam === 'mediacoes' ? ' active' : ''}`}
                        onClick={() => setSection('pedidos', { view: 'mediacoes' })}
                      >
                        Devoluções
                      </button>
                      <button
                        type="button"
                        className={`mkp-tab-btn${viewParam === 'sla' ? ' active' : ''}`}
                        onClick={() => setSection('pedidos', { view: 'sla' })}
                      >
                        SLA despacho
                      </button>
                    </div>
                    <button type="button" className="mkp-btn-ghost" onClick={refreshMarketplaceData}>
                      <RefreshCw size={14} /> Atualizar
                    </button>
                  </div>
                </div>

                <MarketplaceContextSummary
                  title="Pedidos"
                  metrics={[
                    { value: marketplaceOrders.length, label: 'pedidos no período', onClick: () => setSection('pedidos') },
                    { value: ordersAwaitingDispatch, label: 'aguardando despacho', tone: ordersAwaitingDispatch ? 'warning' : 'default', onClick: () => setSection('pedidos', { view: 'sla' }) },
                    { value: openMediationsCount, label: 'devoluções ou mediações', tone: openMediationsCount ? 'danger' : 'default', onClick: () => setSection('pedidos', { view: 'mediacoes' }) },
                    { value: sellersWithOrders, label: 'vendedores com venda' },
                  ]}
                />

                <div className="mkp-toolbar">
                  <div className="mkp-search-box">
                    <Search size={15} />
                    <input
                      type="text"
                      placeholder="Buscar por número do pedido, comprador ou vendedor"
                      value={ordersSearch}
                      onChange={(e) => setOrdersSearch(e.target.value)}
                    />
                  </div>
                </div>

                <div className="mkp-card mkp-table-card">
                  <div className="mkp-table-scroll">
                    <table className="mkp-table">
                      <thead>
                        <tr>
                          <th>Pedido</th>
                          <th>Comprador</th>
                          <th>{viewParam === 'envios' || viewParam === 'sla' ? 'Envio / Prazo' : 'Total'}</th>
                          <th>Líquido</th>
                          <th>Status</th>
                          <th style={{ textAlign: 'right' }}>Ação</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pg.rows.map((ord) => {
                          const seller = sellers.find((s) => s.id === ord.seller_id)
                          const st = ORDER_STATUS_META[ord.status] || { label: ord.status, bg: 'var(--mkp-neutral-bg)', color: 'var(--mkp-neutral-text)' }
                          return (
                            <tr key={ord.id}>
                              <td>
                                <div className="mkp-cell-title">{ord.order_number}</div>
                                <div className="mkp-cell-sub">{ord.items[0]?.title || `${ord.items.length} item(ns)`}</div>
                              </td>
                              <td>{seller?.tradeName || ord.seller_id}</td>
                              <td>
                                <div>{ord.buyer_name}</div>
                                <div className="mkp-cell-sub">{ord.shipping_address.city}/{ord.shipping_address.state}</div>
                              </td>
                              <td>
                                {viewParam === 'envios' || viewParam === 'sla' ? (
                                  <div>
                                    <div>{ord.tracking_code || ord.shipping_method || 'Melhor Envio'}</div>
                                    <div className="mkp-cell-sub">Limite: {new Date(ord.deadline).toLocaleDateString('pt-BR')}</div>
                                  </div>
                                ) : (
                                  <strong>R$ {ord.total.toFixed(2)}</strong>
                                )}
                              </td>
                              <td>R$ {ord.net_amount.toFixed(2)}</td>
                              <td>
                                <span className="mkp-status-pill" style={{ background: st.bg, color: st.color }}>
                                  {st.label}
                                </span>
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                <div style={{ display: 'inline-flex', gap: 6 }}>
                                  <button
                                    type="button"
                                    className="mkp-btn-primary"
                                    onClick={() => setSelectedOrder(ord)}
                                  >
                                    Pedido 360º
                                  </button>
                                  <button
                                    type="button"
                                    className="mkp-btn-ghost"
                                    onClick={() => navigate(`/hub/marketplace/vendedor/${ord.seller_id}`)}
                                  >
                                    Vendedor
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                        {pg.rows.length === 0 && (
                          <tr><td colSpan={7} className="mkp-empty">Nenhum pedido encontrado nesta visão</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  {renderTableFooter(pg.total, pg.totalPages, pg.currentPage)}
                </div>
              </>
            )
          })()}

          {section === 'financeiro' && (() => {
            const totalOrdersGmv = marketplaceOrders.reduce((acc, o) => acc + (Number(o.total) || 0), 0)
            const totalPlatformFee = marketplaceOrders.reduce((acc, o) => acc + (Number(o.commission_amount) || 0), 0)
            const totalSellerNet = marketplaceOrders.reduce((acc, o) => acc + (Number(o.net_amount) || 0), 0)
            const splitConnectedCount = sellers.filter((s) => s.mpSplitConnected).length
            const refundedOrders = marketplaceOrders.filter((o) => ['cancelled', 'returned', 'refunded'].includes(o.status))

            const finTitles: Record<string, string> = {
              '': 'Visão geral financeira',
              comissoes: 'Comissões & taxas',
              repasses: 'Repasses D+X',
              reembolsos: 'Reembolsos & estornos',
              split: 'Split Mercado Pago',
              extrato: 'Extrato de movimentações',
            }

            return (
              <>
                <div className="mkp-page-header">
                  <h2 className="mkp-page-title">{finTitles[viewParam] || 'Financeiro do marketplace'}</h2>
                </div>

                <MarketplaceContextSummary
                  title="Financeiro"
                  metrics={[
                    { value: `R$ ${totalOrdersGmv.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, label: 'GMV em pedidos' },
                    { value: `R$ ${totalPlatformFee.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, label: 'receita Tambli', tone: 'success' },
                    { value: refundedOrders.length, label: 'reembolsos ou estornos', tone: refundedOrders.length ? 'danger' : 'default', onClick: () => setSection('financeiro', { view: 'reembolsos' }) },
                    { value: `${splitConnectedCount}/${sellers.length}`, label: 'split configurado', tone: splitConnectedCount === sellers.length ? 'success' : 'warning' },
                  ]}
                />

                {!viewParam && (
                  <>
                    <div className="mkp-kpi-strip">
                      <div className="mkp-kpi-strip-item">
                        <div className="mkp-kpi-strip-value">R$ {totalOrdersGmv.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div>
                        <div className="mkp-kpi-strip-label">GMV em pedidos</div>
                      </div>
                      <div className="mkp-kpi-strip-item">
                        <div className="mkp-kpi-strip-value mkp-kpi-strip-value--success">R$ {totalPlatformFee.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div>
                        <div className="mkp-kpi-strip-label">comissão Tambli</div>
                      </div>
                      <div className="mkp-kpi-strip-item">
                        <div className="mkp-kpi-strip-value">R$ {totalSellerNet.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div>
                        <div className="mkp-kpi-strip-label">líquido dos vendedores</div>
                      </div>
                      <div className="mkp-kpi-strip-item">
                        <div className="mkp-kpi-strip-value">{splitConnectedCount} / {sellers.length}</div>
                        <div className="mkp-kpi-strip-label">split Mercado Pago ativo</div>
                      </div>
                    </div>

                    <div className="mkp-card mkp-table-card">
                      <table className="mkp-table">
                        <thead>
                          <tr>
                            <th>Vendedor</th>
                            <th>Clássico / Premium</th>
                            <th>Repasse</th>
                            <th>Split MP</th>
                            <th>Chave Pix</th>
                            <th style={{ textAlign: 'right' }}>Configurar</th>
                          </tr>
                        </thead>
                        <tbody>
                          {sellers.map((seller) => (
                            <tr key={seller.id}>
                              <td className="mkp-cell-title">{seller.tradeName}</td>
                              <td>{seller.classicCommissionPct}% / {seller.premiumCommissionPct}%</td>
                              <td><strong>D+{seller.releaseDaysAfterDelivery}</strong></td>
                              <td>
                                <span
                                  className="mkp-status-pill"
                                  style={{
                                    background: seller.mpSplitConnected ? 'var(--mkp-success-bg)' : 'var(--mkp-neutral-bg)',
                                    color: seller.mpSplitConnected ? 'var(--mkp-success-text)' : 'var(--mkp-neutral-text)',
                                  }}
                                >
                                  {seller.mpSplitConnected ? 'Conectado' : 'Pendente'}
                                </span>
                              </td>
                              <td className="mkp-cell-mono">{seller.payoutPixKey}</td>
                              <td style={{ textAlign: 'right' }}>
                                <button type="button" className="mkp-btn-ghost" onClick={() => navigate(`/hub/marketplace/vendedor/${seller.id}`)}>
                                  Editar regras
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}

                {viewParam === 'comissoes' && (() => {
                  const gross = Math.max(0, Number(simPrice) || 0)
                  const tambliFee = Number(((gross * simCommissionPct) / 100).toFixed(2))
                  const procFee = Number(((gross * simProcessingPct) / 100).toFixed(2))
                  const netSeller = Math.max(0, Number((gross - tambliFee - procFee).toFixed(2)))
                  const netPct = gross > 0 ? Math.max(0, Math.round((netSeller / gross) * 100)) : 0
                  const tambliPct = gross > 0 ? Math.round((tambliFee / gross) * 100) : 0
                  const procPct = Math.max(0, 100 - netPct - tambliPct)
                  return (
                  <>
                    <div className="mkp-card" style={{ marginBottom: 16 }}>
                      <div className="mkp-card-header" style={{ marginBottom: 14 }}>
                        <div>
                          <h3>
                            Regras Globais de Comissão &amp; Split (Mercado Pago + Melhor Envio){' '}
                            <InfoPopover text="Padrão oficial da Tambli salvo no Supabase. Ao alterar aqui, todas as telas do HUB, Portal do Vendedor, simuladores e cálculo de application_fee do Split Mercado Pago atualizam automaticamente." />
                          </h3>
                        </div>
                        <button
                          type="button"
                          className="mkp-btn mkp-btn-primary"
                          disabled={ratesSaving}
                          onClick={async () => {
                            setRatesSaving(true)
                            setRatesFeedback(null)
                            const res = await saveMarketplaceRatesConfig(ratesConfig)
                            setRatesConfig(res.config)
                            setSimCommissionPct(res.config.classicCommissionPct)
                            setRatesSaving(false)
                            setRatesFeedback(
                              res.ok
                                ? 'Regras globais salvas no Supabase e aplicadas em todo o ecossistema.'
                                : `Salvo localmente (aviso Supabase: ${res.error || 'verifique permissão'}).`
                            )
                          }}
                        >
                          {ratesSaving ? 'Salvando...' : 'Salvar regras globais'}
                        </button>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                        <label className="mkp-field">
                          <span>Comissão Clássico (%)</span>
                          <input
                            type="number"
                            min={0}
                            max={50}
                            step="0.5"
                            value={ratesConfig.classicCommissionPct}
                            onChange={(e) => setRatesConfig((prev) => ({ ...prev, classicCommissionPct: Number(e.target.value) }))}
                          />
                        </label>
                        <label className="mkp-field">
                          <span>Comissão Premium (%)</span>
                          <input
                            type="number"
                            min={0}
                            max={50}
                            step="0.5"
                            value={ratesConfig.premiumCommissionPct}
                            onChange={(e) => setRatesConfig((prev) => ({ ...prev, premiumCommissionPct: Number(e.target.value) }))}
                          />
                        </label>
                        <label className="mkp-field">
                          <span>Taxa fixa &lt; R$ 79 (R$)</span>
                          <input
                            type="number"
                            min={0}
                            step="0.5"
                            value={ratesConfig.fixedFeeUnder79}
                            onChange={(e) => setRatesConfig((prev) => ({ ...prev, fixedFeeUnder79: Number(e.target.value) }))}
                          />
                        </label>
                        <label className="mkp-field">
                          <span>Liberação Verificado (dias)</span>
                          <input
                            type="number"
                            min={0}
                            max={60}
                            value={ratesConfig.releaseDaysVerified}
                            onChange={(e) => setRatesConfig((prev) => ({ ...prev, releaseDaysVerified: Number(e.target.value) }))}
                          />
                        </label>
                        <label className="mkp-field">
                          <span>Liberação Padrão (dias)</span>
                          <input
                            type="number"
                            min={0}
                            max={60}
                            value={ratesConfig.releaseDaysStandard}
                            onChange={(e) => setRatesConfig((prev) => ({ ...prev, releaseDaysStandard: Number(e.target.value) }))}
                          />
                        </label>
                        <label className="mkp-field">
                          <span>Frete Grátis (etiqueta Melhor Envio)</span>
                          <select
                            value={ratesConfig.freeShippingCostBearer}
                            onChange={(e) => setRatesConfig((prev) => ({ ...prev, freeShippingCostBearer: e.target.value as FreeShippingCostBearer }))}
                          >
                            <option value="seller">Descontar 100% do vendedor</option>
                            <option value="split_50_50">Dividir 50% Tambli / 50% vendedor</option>
                            <option value="tambli">Tambli absorve 100%</option>
                          </select>
                        </label>
                      </div>

                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 12, fontSize: 13, color: 'var(--mkp-text-secondary)', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={ratesConfig.retainMelhorEnvioInSplit}
                          onChange={(e) => setRatesConfig((prev) => ({ ...prev, retainMelhorEnvioInSplit: e.target.checked }))}
                        />
                        Reter automaticamente o valor da etiqueta Melhor Envio no <code>application_fee</code> do Split Mercado Pago (0% de comissão do Melhor Envio; apenas repasse do custo da etiqueta).
                      </label>

                      {ratesFeedback && (
                        <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--mkp-success-text)', fontWeight: 500 }}>
                          {ratesFeedback}
                        </div>
                      )}
                    </div>

                    <div className="mkp-card">
                      <div className="mkp-card-header" style={{ marginBottom: 14 }}>
                        <div>
                          <h3>
                            Simulador de uma venda{' '}
                            <InfoPopover text="Simule a divisão entre valor líquido do vendedor, comissão Tambli e taxa de processamento." />
                          </h3>
                        </div>
                      </div>
                      <div style={{ display: 'grid', gap: 14 }}>
                        <label className="mkp-field" style={{ maxWidth: 260 }}>
                          <span>Valor do produto (R$)</span>
                          <input
                            type="number"
                            min={1}
                            step="0.01"
                            value={simPrice}
                            onChange={(e) => setSimPrice(Math.max(0, Number(e.target.value)))}
                          />
                        </label>
                        <div style={{ display: 'grid', gap: 4 }}>
                          <div className="mkp-kv-row"><span>Comissão Tambli</span><strong>{simCommissionPct}%</strong></div>
                          <input type="range" min={0} max={30} value={simCommissionPct} onChange={(e) => setSimCommissionPct(Number(e.target.value))} style={{ width: '100%', accentColor: 'var(--mkp-text-title)' }} />
                        </div>
                        <div style={{ display: 'grid', gap: 4 }}>
                          <div className="mkp-kv-row"><span>Taxa de processamento</span><strong>{simProcessingPct}%</strong></div>
                          <input type="range" min={0} max={10} step={0.5} value={simProcessingPct} onChange={(e) => setSimProcessingPct(Number(e.target.value))} style={{ width: '100%', accentColor: 'var(--mkp-text-title)' }} />
                        </div>
                        <div style={{ display: 'flex', height: 8, borderRadius: 999, overflow: 'hidden', background: 'var(--mkp-surface-muted)' }}>
                          <div style={{ width: `${netPct}%`, background: 'var(--mkp-success-text)' }} />
                          <div style={{ width: `${tambliPct}%`, background: 'var(--mkp-primary)' }} />
                          <div style={{ width: `${procPct}%`, background: 'var(--mkp-text-muted)' }} />
                        </div>
                        <div className="mkp-kv-list" style={{ paddingTop: 6 }}>
                          <div className="mkp-kv-row"><span>Valor líquido do vendedor</span><strong style={{ color: 'var(--mkp-success-text)' }}>R$ {netSeller.toFixed(2)}</strong></div>
                          <div className="mkp-kv-row"><span>Receita bruta da Tambli</span><strong style={{ color: 'var(--mkp-primary)' }}>R$ {tambliFee.toFixed(2)}</strong></div>
                          <div className="mkp-kv-row"><span>Taxa de processamento</span><strong>R$ {procFee.toFixed(2)}</strong></div>
                        </div>
                      </div>
                    </div>

                    <div className="mkp-card mkp-table-card">
                      <table className="mkp-table">
                        <thead>
                          <tr>
                            <th>Vendedor</th>
                            <th>Comissão Clássico</th>
                            <th>Comissão Premium</th>
                            <th>Taxa fixa (&lt; R$ 79)</th>
                            <th style={{ textAlign: 'right' }}>Configurar</th>
                          </tr>
                        </thead>
                        <tbody>
                          {sellers.map((seller) => (
                            <tr key={seller.id}>
                              <td className="mkp-cell-title">{seller.tradeName}</td>
                              <td>{seller.classicCommissionPct}%</td>
                              <td>{seller.premiumCommissionPct}%</td>
                              <td>R$ 0,00</td>
                              <td style={{ textAlign: 'right' }}>
                                <button type="button" className="mkp-btn-ghost" onClick={() => navigate(`/hub/marketplace/vendedor/${seller.id}`)}>
                                  Editar
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                ); })()}

                {viewParam === 'repasses' && (
                  <div className="mkp-card mkp-table-card">
                    <table className="mkp-table">
                      <thead>
                        <tr>
                          <th>Vendedor</th>
                          <th>Chave Pix</th>
                          <th>Regra de liberação</th>
                          <th>Pedidos a liberar</th>
                          <th>Status</th>
                          <th style={{ textAlign: 'right' }}>Configurar</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sellers.map((seller) => {
                          const pendingAmount = marketplaceOrders
                            .filter((o) => o.seller_id === seller.id && !['cancelled', 'returned', 'refunded'].includes(o.status))
                            .reduce((acc, o) => acc + (Number(o.net_amount) || 0), 0)
                          return (
                            <tr key={seller.id}>
                              <td className="mkp-cell-title">{seller.tradeName}</td>
                              <td className="mkp-cell-mono">{seller.payoutPixKey}</td>
                              <td><strong>D+{seller.releaseDaysAfterDelivery}</strong> após entrega</td>
                              <td><strong>R$ {pendingAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong></td>
                              <td>
                                <span className="mkp-status-pill" style={{
                                  background: seller.status === 'active' ? 'var(--mkp-success-bg)' : 'var(--mkp-warning-bg)',
                                  color: seller.status === 'active' ? 'var(--mkp-success-text)' : 'var(--mkp-warning-text)',
                                }}>
                                  {seller.status === 'active' ? 'Liberado' : 'Retido até KYC'}
                                </span>
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                <button type="button" className="mkp-btn-ghost" onClick={() => navigate(`/hub/marketplace/vendedor/${seller.id}`)}>
                                  Ajustar prazo
                                </button>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {viewParam === 'reembolsos' && (
                  <div className="mkp-card mkp-table-card">
                    <table className="mkp-table">
                      <thead>
                        <tr>
                          <th>Pedido</th>
                          <th>Vendedor</th>
                          <th>Comprador</th>
                          <th>Valor estornado</th>
                          <th>Motivo / Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {refundedOrders.map((ord) => {
                          const seller = sellers.find((s) => s.id === ord.seller_id)
                          const st = ORDER_STATUS_META[ord.status] || { label: ord.status, bg: 'var(--mkp-danger-bg)', color: 'var(--mkp-danger-text)' }
                          return (
                            <tr key={ord.id}>
                              <td className="mkp-cell-title">{ord.order_number}</td>
                              <td>{seller?.tradeName || ord.seller_id}</td>
                              <td>{ord.buyer_name}</td>
                              <td><strong>R$ {ord.total.toFixed(2)}</strong></td>
                              <td>
                                <span className="mkp-status-pill" style={{ background: st.bg, color: st.color }}>
                                  {st.label}
                                </span>
                              </td>
                            </tr>
                          )
                        })}
                        {refundedOrders.length === 0 && (
                          <tr><td colSpan={5} className="mkp-empty">Nenhum reembolso ou estorno registrado</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {viewParam === 'split' && (
                  <div className="mkp-card mkp-table-card">
                    <table className="mkp-table">
                      <thead>
                        <tr>
                          <th>Vendedor</th>
                          <th>Application Fee (Clássico / Premium)</th>
                          <th>Split Mercado Pago</th>
                          <th>Chave Pix fallback</th>
                          <th style={{ textAlign: 'right' }}>Ação</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sellers.map((seller) => (
                          <tr key={seller.id}>
                            <td className="mkp-cell-title">{seller.tradeName}</td>
                            <td>{seller.classicCommissionPct}% / {seller.premiumCommissionPct}%</td>
                            <td>
                              <span
                                className="mkp-status-pill"
                                style={{
                                  background: seller.mpSplitConnected ? 'var(--mkp-success-bg)' : 'var(--mkp-warning-bg)',
                                  color: seller.mpSplitConnected ? 'var(--mkp-success-text)' : 'var(--mkp-warning-text)',
                                }}
                              >
                                {seller.mpSplitConnected ? 'OAuth Conectado' : 'Aguardando conexão'}
                              </span>
                            </td>
                            <td className="mkp-cell-mono">{seller.payoutPixKey}</td>
                            <td style={{ textAlign: 'right' }}>
                              <button type="button" className="mkp-btn-ghost" onClick={() => navigate(`/hub/marketplace/vendedor/${seller.id}`)}>
                                Gerenciar OAuth
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {viewParam === 'extrato' && (
                  <div className="mkp-card mkp-table-card">
                    <table className="mkp-table">
                      <thead>
                        <tr>
                          <th>Data</th>
                          <th>Pedido</th>
                          <th>Vendedor</th>
                          <th>Bruto</th>
                          <th>Comissão Tambli</th>
                          <th>Líquido vendedor</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(() => {
                          const pg = paginate(marketplaceOrders)
                          return pg.rows.map((ord) => {
                            const seller = sellers.find((s) => s.id === ord.seller_id)
                            return (
                              <tr key={ord.id}>
                                <td style={{ fontSize: 12, color: 'var(--mkp-text-muted)' }}>{new Date(ord.created_at).toLocaleDateString('pt-BR')}</td>
                                <td className="mkp-cell-mono">{ord.order_number}</td>
                                <td className="mkp-cell-title">{seller?.tradeName || ord.seller_id}</td>
                                <td>R$ {ord.total.toFixed(2)}</td>
                                <td style={{ color: 'var(--mkp-warning-text)' }}>− R$ {ord.commission_amount.toFixed(2)}</td>
                                <td style={{ color: 'var(--mkp-success-text)', fontWeight: 600 }}>+ R$ {ord.net_amount.toFixed(2)}</td>
                              </tr>
                            )
                          })
                        })()}
                        {marketplaceOrders.length === 0 && (
                          <tr><td colSpan={6} className="mkp-empty">Nenhuma movimentação registrada</td></tr>
                        )}
                      </tbody>
                    </table>
                    {renderTableFooter(marketplaceOrders.length, Math.max(1, Math.ceil(marketplaceOrders.length / pageSize)), Math.min(page, Math.max(1, Math.ceil(marketplaceOrders.length / pageSize))))}
                  </div>
                )}
              </>
            )
          })()}

          {section === 'governanca' && (() => {
            const promoOffers = allOffers.filter((o) => Boolean(o.promotionalPrice && o.promotionalPrice < o.price))
            return (
              <>
                <div className="mkp-page-header">
                  <h2 className="mkp-page-title">
                    {viewParam === 'campanhas' ? 'Campanhas & promoções' : 'Auditoria do marketplace'}
                  </h2>
                  <div className="mkp-page-actions">
                    <div className="mkp-tabs">
                      <button
                        type="button"
                        className={`mkp-tab-btn${viewParam !== 'campanhas' ? ' active' : ''}`}
                        onClick={() => setSection('governanca', { view: 'auditoria' })}
                      >
                        Auditoria ({auditLogs.length})
                      </button>
                      <button
                        type="button"
                        className={`mkp-tab-btn${viewParam === 'campanhas' ? ' active' : ''}`}
                        onClick={() => setSection('governanca', { view: 'campanhas' })}
                      >
                        Campanhas ({promoOffers.length})
                      </button>
                    </div>
                  </div>
                </div>

                <MarketplaceContextSummary
                  title="Governança"
                  metrics={[
                    { value: auditLogs.length, label: 'eventos auditados', onClick: () => setSection('governanca', { view: 'auditoria' }) },
                    { value: promoOffers.length, label: 'ofertas em campanha', tone: 'success', onClick: () => setSection('governanca', { view: 'campanhas' }) },
                    { value: pendingCount + underReviewCount, label: 'cadastros pendentes', tone: pendingCount + underReviewCount ? 'warning' : 'default', onClick: () => setSection('vendedores', { status: 'pending' }) },
                    { value: openMediationsCount, label: 'ocorrências abertas', tone: openMediationsCount ? 'danger' : 'default', onClick: () => setSection('pedidos', { view: 'mediacoes' }) },
                  ]}
                />

                {viewParam === 'campanhas' ? (
                  <div className="mkp-card mkp-table-card">
                    <table className="mkp-table">
                      <thead>
                        <tr>
                          <th>Vendedor</th>
                          <th>Produto</th>
                          <th>Preço original</th>
                          <th>Preço promocional</th>
                          <th>Desconto</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {promoOffers.map((o) => {
                          const seller = sellers.find((s) => s.id === o.sellerId)
                          const master = masterCatalog.find((p) => p.id === o.masterProductId)
                          const discountPct = o.promotionalPrice ? Math.round(((o.price - o.promotionalPrice) / o.price) * 100) : 0
                          return (
                            <tr key={o.id}>
                              <td className="mkp-cell-title">{seller?.tradeName || o.sellerId}</td>
                              <td>{master?.title || o.masterProductId}</td>
                              <td style={{ color: 'var(--mkp-text-muted)', textDecoration: 'line-through' }}>R$ {o.price.toFixed(2)}</td>
                              <td><strong style={{ color: 'var(--mkp-success-text)' }}>R$ {(o.promotionalPrice || 0).toFixed(2)}</strong></td>
                              <td><span className="mkp-count-badge">-{discountPct}%</span></td>
                              <td>
                                <span className="mkp-status-pill" style={{ background: 'var(--mkp-success-bg)', color: 'var(--mkp-success-text)' }}>
                                  Ativa
                                </span>
                              </td>
                            </tr>
                          )
                        })}
                        {promoOffers.length === 0 && (
                          <tr><td colSpan={6} className="mkp-empty">Nenhuma oferta promocional ativa</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="mkp-card mkp-table-card">
                    <table className="mkp-table">
                      <thead>
                        <tr>
                          <th>Data / Hora</th>
                          <th>Vendedor</th>
                          <th>Autor</th>
                          <th>Categoria</th>
                          <th>Ação</th>
                          <th>Detalhes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(() => {
                          const pg = paginate(auditLogs)
                          return pg.rows.map((log) => {
                            const seller = sellers.find((s) => s.id === log.sellerId)
                            return (
                              <tr key={log.id}>
                                <td style={{ fontSize: 12, color: 'var(--mkp-text-muted)', whiteSpace: 'nowrap' }}>
                                  {new Date(log.createdAt).toLocaleString('pt-BR')}
                                </td>
                                <td className="mkp-cell-title">{seller?.tradeName || log.sellerId}</td>
                                <td>{log.actor}</td>
                                <td><span className="mkp-count-badge">{log.category}</span></td>
                                <td className="mkp-cell-title">{log.action}</td>
                                <td>
                                  <div>{log.details}</div>
                                  {log.reason && <div className="mkp-cell-sub">Motivo: {log.reason}</div>}
                                </td>
                              </tr>
                            )
                          })
                        })()}
                        {auditLogs.length === 0 && (
                          <tr><td colSpan={6} className="mkp-empty">Nenhum registro de auditoria</td></tr>
                        )}
                      </tbody>
                    </table>
                    {renderTableFooter(auditLogs.length, Math.max(1, Math.ceil(auditLogs.length / pageSize)), Math.min(page, Math.max(1, Math.ceil(auditLogs.length / pageSize))))}
                  </div>
                )}
              </>
            )
          })()}

          {section === 'empresas' && businessesSlot}
        </div>

      {/* Modal 4 Abas do Vendedor */}
      {selectedSeller && draft && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'var(--mkp-backdrop)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
          onClick={() => setSelectedSeller(null)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 820,
              maxHeight: '90vh',
              overflowY: 'auto',
              background: 'var(--mkp-surface)',
              borderRadius: 8,
              border: '1px solid var(--mkp-border)',
              padding: 28,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: 'var(--mkp-text-title)' }}>{draft.tradeName}</h2>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--mkp-text-secondary)' }}>{draft.legalName} · CNPJ {draft.document}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSeller(null)}
                style={{ border: '1px solid var(--mkp-border)', background: 'var(--mkp-surface)', borderRadius: 8, width: 32, height: 32, display: 'grid', placeItems: 'center', cursor: 'pointer' }}
              >
                <X size={16} />
              </button>
            </div>

            {savedNotice && (
              <div style={{ marginBottom: 14, padding: '12px 16px', borderRadius: 8, background: 'var(--mkp-success-bg)', color: 'var(--mkp-success-text)', fontSize: 13, fontWeight: 600 }}>
                {savedNotice}
              </div>
            )}

            {/* 4 Abas */}
            <div style={{ display: 'flex', gap: 8, borderBottom: '1px solid var(--mkp-border)', paddingBottom: 12, marginBottom: 18, flexWrap: 'wrap' }}>
              {[
                { id: 'cadastro', label: 'Cadastro & Aprovação', icon: <ShieldCheck size={14} /> },
                { id: 'endereco', label: 'Coleta & Devolução', icon: <MapPin size={14} /> },
                { id: 'financeiro', label: 'Financeiro & Split', icon: <DollarSign size={14} /> },
                { id: 'operacao', label: 'Operação & Produtos', icon: <Package size={14} /> },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id as any)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 16px',
                    borderRadius: 8,
                    border: 'none',
                    background: activeTab === t.id ? 'var(--mkp-primary)' : 'var(--mkp-neutral-bg)',
                    color: activeTab === t.id ? 'var(--mkp-surface)' : 'var(--mkp-text-primary)',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {t.icon} {t.label}
                </button>
              ))}
            </div>

            {/* ABA 1: CADASTRO & APROVAÇÃO */}
            {activeTab === 'cadastro' && (
              <div style={{ display: 'grid', gap: 14 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', padding: 12, background: 'var(--mkp-surface-subtle)', borderRadius: 10, border: '1px solid var(--mkp-border)' }}>
                  <button type="button" onClick={() => handleSaveSeller('active')} style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: 'var(--mkp-success-text)', color: 'var(--mkp-surface)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                    Aprovar conta
                  </button>
                  <button type="button" onClick={() => handleSaveSeller('under_review')} style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: 'var(--mkp-primary)', color: 'var(--mkp-surface)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                    Colocar em revisão
                  </button>
                  <button type="button" onClick={() => handleSaveSeller('suspended')} style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: 'var(--mkp-danger-text)', color: 'var(--mkp-surface)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                    Suspender vendedor
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--mkp-text-primary)' }}>
                    Nome Fantasia
                    <input value={draft.tradeName} onChange={(e) => setDraft({ ...draft, tradeName: e.target.value })} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', fontSize: 13 }} />
                  </label>
                  <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--mkp-text-primary)' }}>
                    Razão Social
                    <input value={draft.legalName} onChange={(e) => setDraft({ ...draft, legalName: e.target.value })} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', fontSize: 13 }} />
                  </label>
                  <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--mkp-text-primary)' }}>
                    CNPJ
                    <input value={draft.document} onChange={(e) => setDraft({ ...draft, document: e.target.value })} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', fontSize: 13 }} />
                  </label>
                  <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--mkp-text-primary)' }}>
                    Inscrição Estadual
                    <input value={draft.stateRegistration || ''} onChange={(e) => setDraft({ ...draft, stateRegistration: e.target.value })} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', fontSize: 13 }} />
                  </label>
                  <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--mkp-text-primary)' }}>
                    E-mail
                    <input value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', fontSize: 13 }} />
                  </label>
                  <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--mkp-text-primary)' }}>
                    WhatsApp / Telefone
                    <input value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', fontSize: 13 }} />
                  </label>
                </div>
              </div>
            )}

            {/* ABA 2: ENDEREÇO DE COLETA & DEVOLUÇÃO */}
            {activeTab === 'endereco' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--mkp-text-primary)' }}>
                  CEP (Origem e Devoluções Melhor Envio)
                  <input value={draft.addressZip} onChange={(e) => setDraft({ ...draft, addressZip: e.target.value })} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', fontSize: 13 }} />
                </label>
                <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--mkp-text-primary)' }}>
                  Rua / Logradouro
                  <input value={draft.addressStreet} onChange={(e) => setDraft({ ...draft, addressStreet: e.target.value })} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', fontSize: 13 }} />
                </label>
                <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--mkp-text-primary)' }}>
                  Número
                  <input value={draft.addressNumber} onChange={(e) => setDraft({ ...draft, addressNumber: e.target.value })} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', fontSize: 13 }} />
                </label>
                <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--mkp-text-primary)' }}>
                  Bairro
                  <input value={draft.addressNeighborhood} onChange={(e) => setDraft({ ...draft, addressNeighborhood: e.target.value })} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', fontSize: 13 }} />
                </label>
                <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--mkp-text-primary)' }}>
                  Cidade
                  <input value={draft.addressCity} onChange={(e) => setDraft({ ...draft, addressCity: e.target.value })} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', fontSize: 13 }} />
                </label>
                <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--mkp-text-primary)' }}>
                  UF
                  <input value={draft.addressState} onChange={(e) => setDraft({ ...draft, addressState: e.target.value })} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', fontSize: 13 }} />
                </label>
              </div>
            )}

            {/* ABA 3: FINANCEIRO, COMISSÕES & SPLIT */}
            {activeTab === 'financeiro' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--mkp-text-primary)' }}>
                  Chave Pix do Vendedor
                  <input value={draft.payoutPixKey} onChange={(e) => setDraft({ ...draft, payoutPixKey: e.target.value })} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', fontSize: 13 }} />
                </label>
                <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--mkp-text-primary)' }}>
                  Prazo de liberação após entrega (dias)
                  <select
                    value={draft.releaseDaysAfterDelivery}
                    onChange={(e) => setDraft({ ...draft, releaseDaysAfterDelivery: Number(e.target.value) })}
                    style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', fontSize: 13, background: 'var(--mkp-surface)' }}
                  >
                    <option value={7}>D+7 (Padrão CDC — 7 dias após entrega)</option>
                    <option value={5}>D+5 (Intermediário)</option>
                    <option value={2}>D+2 (Vendedor Verificado / VIP)</option>
                  </select>
                </label>
                <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--mkp-text-primary)' }}>
                  Comissão Clássico (%)
                  <input type="number" min={0} max={30} value={draft.classicCommissionPct} onChange={(e) => setDraft({ ...draft, classicCommissionPct: Number(e.target.value) })} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', fontSize: 13 }} />
                </label>
                <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600, color: 'var(--mkp-text-primary)' }}>
                  Comissão Premium sem juros (%)
                  <input type="number" min={0} max={30} value={draft.premiumCommissionPct} onChange={(e) => setDraft({ ...draft, premiumCommissionPct: Number(e.target.value) })} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', fontSize: 13 }} />
                </label>
              </div>
            )}

            {/* ABA 4: OPERAÇÃO & EDIÇÃO DIRETA DE PRODUTOS DO VENDEDOR */}
            {activeTab === 'operacao' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {productSavedNotice && (
                  <div style={{ padding: '12px 16px', borderRadius: 8, background: 'var(--mkp-success-bg)', color: 'var(--mkp-success-text)', fontSize: 13, fontWeight: 600 }}>
                    {productSavedNotice}
                  </div>
                )}

                {editingProduct ? (
                  <div style={{ border: '1px solid var(--mkp-border-strong)', borderRadius: 12, padding: 16, background: 'var(--mkp-surface-subtle)', display: 'grid', gap: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: 14, color: 'var(--mkp-text-title)' }}>Editando produto para o vendedor (sincroniza no Marketplace e no Site)</strong>
                      <button type="button" onClick={() => setEditingProduct(null)} style={{ border: 'none', background: 'none', color: 'var(--mkp-text-secondary)', cursor: 'pointer', fontSize: 12 }}>
                        Cancelar
                      </button>
                    </div>
                    <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600 }}>
                      Título do produto
                      <input
                        value={editingProduct.title || editingProduct.name || ''}
                        onChange={(e) => setEditingProduct({ ...editingProduct, title: e.target.value, name: e.target.value })}
                        style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', fontSize: 13 }}
                      />
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                      <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600 }}>
                        Preço (R$)
                        <input
                          type="number"
                          step="0.01"
                          value={editingProduct.price}
                          onChange={(e) => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                          style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', fontSize: 13 }}
                        />
                      </label>
                      <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600 }}>
                        Preço Promocional (R$)
                        <input
                          type="number"
                          step="0.01"
                          value={editingProduct.promotional_price ?? ''}
                          onChange={(e) => setEditingProduct({ ...editingProduct, promotional_price: e.target.value ? Number(e.target.value) : null })}
                          style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', fontSize: 13 }}
                        />
                      </label>
                      <label style={{ display: 'grid', gap: 4, fontSize: 12, fontWeight: 600 }}>
                        Estoque
                        <input
                          type="number"
                          value={editingProduct.stock}
                          onChange={(e) => setEditingProduct({ ...editingProduct, stock: Number(e.target.value) })}
                          style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', fontSize: 13 }}
                        />
                      </label>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                      <button
                        type="button"
                        onClick={() => void handleSaveProductEdit()}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px', borderRadius: 8, border: 'none', background: 'var(--mkp-primary)', color: 'var(--mkp-surface)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
                      >
                        <Save size={14} /> Salvar produto
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gap: 8 }}>
                    {products.length === 0 ? (
                      <p style={{ fontSize: 13, color: 'var(--mkp-text-secondary)', margin: 0 }}>Nenhum produto sincronizado no catálogo ainda.</p>
                    ) : (
                      products.map((prod) => (
                        <div key={prod.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '12px 16px', borderRadius: 10, border: '1px solid var(--mkp-border)', background: 'var(--mkp-surface)' }}>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--mkp-text-title)' }}>{prod.title || prod.name}</div>
                            <div style={{ fontSize: 12, color: 'var(--mkp-text-secondary)' }}>
                              SKU: {prod.sku || '—'} · R$ {Number(prod.price || 0).toFixed(2)} · Estoque: <strong>{prod.stock}</strong> · {prod.status === 'active' ? 'Ativo' : 'Pausado'}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                            <button
                              type="button"
                              onClick={() => setEditingProduct({ ...prod })}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '8px 12px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', background: 'var(--mkp-surface)', color: 'var(--mkp-text-title)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                            >
                              <Edit3 size={13} /> Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleProductStatus(prod)}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '8px 12px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', background: 'var(--mkp-surface)', color: prod.status === 'active' ? 'var(--mkp-warning-text)' : 'var(--mkp-success-text)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                            >
                              {prod.status === 'active' ? <PauseCircle size={13} /> : <PlayCircle size={13} />}
                              {prod.status === 'active' ? 'Pausar' : 'Ativar'}
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Rodapé de salvar (Abas 1-3) */}
            {activeTab !== 'operacao' && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--mkp-border)' }}>
                <button
                  type="button"
                  onClick={() => setSelectedSeller(null)}
                  style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid var(--mkp-border-strong)', background: 'var(--mkp-surface)', color: 'var(--mkp-text-primary)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
                >
                  Fechar
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveSeller()}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px', borderRadius: 8, border: 'none', background: 'var(--mkp-primary)', color: 'var(--mkp-surface)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
                >
                  <Save size={14} /> Salvar alterações
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Fluxo Imersivo: Novo produto no Catálogo Mestre */}
      {masterModalOpen && (
        <div className="mkp-immersive-overlay" role="dialog" aria-modal="true" aria-label="Novo produto no Catálogo Mestre">
          <header className="mkp-immersive-header">
            <div>
              {masterStep === 'detalhes' && (
                <button type="button" className="mkp-btn-ghost" onClick={() => setMasterStep('identificacao')}>
                  <ArrowLeft size={14} /> Voltar
                </button>
              )}
              {masterStep === 'revisao' && (
                <button type="button" className="mkp-btn-ghost" onClick={() => setMasterStep('detalhes')}>
                  <ArrowLeft size={14} /> Voltar
                </button>
              )}
            </div>
            <button type="button" className="mkp-icon-btn" aria-label="Fechar" onClick={closeMasterFlow}>
              <X size={16} />
            </button>
          </header>
          <div className="mkp-immersive-body">
            <div className="mkp-immersive-card">
              {masterStep === 'identificacao' && (
                <>
                  <h3 className="mkp-immersive-title">Qual produto você deseja cadastrar?</h3>
                  <div className="mkp-form-grid">
                    <label className="mkp-field mkp-field--full">
                      <span>Título do produto *</span>
                      <input value={masterDraft.title} onChange={(e) => setMasterDraft({ ...masterDraft, title: e.target.value })} placeholder="Ex: Parafusadeira de Impacto 20V Brushless" />
                    </label>
                    <label className="mkp-field">
                      <span>EAN / GTIN</span>
                      <input value={masterDraft.ean} onChange={(e) => setMasterDraft({ ...masterDraft, ean: e.target.value })} placeholder="7891234567890" />
                    </label>
                    <label className="mkp-field">
                      <span>SKU base</span>
                      <input value={masterDraft.skuBase} onChange={(e) => setMasterDraft({ ...masterDraft, skuBase: e.target.value })} placeholder="MC-PF-20V-PRO" />
                    </label>
                  </div>
                  <div className="mkp-immersive-actions">
                    <button type="button" className="mkp-btn-ghost" onClick={closeMasterFlow}>Cancelar</button>
                    <button type="button" className="mkp-btn-primary" disabled={!masterDraft.title.trim()} onClick={() => setMasterStep('detalhes')}>
                      Continuar
                    </button>
                  </div>
                </>
              )}
              {masterStep === 'detalhes' && (
                <>
                  <h3 className="mkp-immersive-title">Como este produto é classificado?</h3>
                  <div className="mkp-form-grid">
                    <label className="mkp-field">
                      <span>Marca</span>
                      <input value={masterDraft.brand} onChange={(e) => setMasterDraft({ ...masterDraft, brand: e.target.value })} />
                    </label>
                    <label className="mkp-field">
                      <span>Modelo</span>
                      <input value={masterDraft.model} onChange={(e) => setMasterDraft({ ...masterDraft, model: e.target.value })} />
                    </label>
                    <label className="mkp-field">
                      <span>Categoria</span>
                      <input value={masterDraft.category} onChange={(e) => setMasterDraft({ ...masterDraft, category: e.target.value })} />
                    </label>
                    <label className="mkp-field">
                      <span>URL da imagem</span>
                      <input value={masterDraft.imageUrl} onChange={(e) => setMasterDraft({ ...masterDraft, imageUrl: e.target.value })} />
                    </label>
                    <label className="mkp-field mkp-field--full">
                      <span>Especificações (separe por •)</span>
                      <input value={masterDraft.specs} onChange={(e) => setMasterDraft({ ...masterDraft, specs: e.target.value })} placeholder="Torque 65Nm • Mandril metálico 13mm • 2 baterias" />
                    </label>
                  </div>
                  <div className="mkp-immersive-actions">
                    <button type="button" className="mkp-btn-ghost" onClick={() => setMasterStep('identificacao')}>Voltar</button>
                    <button type="button" className="mkp-btn-primary" onClick={() => setMasterStep('revisao')}>
                      Revisar produto
                    </button>
                  </div>
                </>
              )}
              {masterStep === 'revisao' && (
                <>
                  <h3 className="mkp-immersive-title">Tudo certo para publicar no catálogo?</h3>
                  <div className="mkp-kv-list">
                    <div className="mkp-kv-row"><span>Título</span><strong>{masterDraft.title}</strong></div>
                    <div className="mkp-kv-row"><span>Marca / Modelo</span><strong>{masterDraft.brand || 'TEKNIX'} · {masterDraft.model || 'Padrão'}</strong></div>
                    <div className="mkp-kv-row"><span>Categoria</span><strong>{masterDraft.category || 'Geral'}</strong></div>
                    <div className="mkp-kv-row"><span>EAN / SKU</span><strong>{masterDraft.ean || 'Automático'} / {masterDraft.skuBase || 'Automático'}</strong></div>
                  </div>
                  <div className="mkp-immersive-actions">
                    <button type="button" className="mkp-btn-ghost" onClick={() => setMasterStep('detalhes')}>Voltar</button>
                    <button type="button" className="mkp-btn-primary" onClick={handleCreateMasterProduct}>
                      <Save size={14} /> Salvar no catálogo
                    </button>
                  </div>
                </>
              )}
              {masterStep === 'sucesso' && (
                <>
                  <h3 className="mkp-immersive-title">Produto adicionado ao Catálogo Mestre</h3>
                  <p className="mkp-immersive-sub">{masterDraft.title} já está disponível para vinculação de ofertas.</p>
                  <div className="mkp-immersive-actions">
                    <button type="button" className="mkp-btn-ghost" onClick={() => { setMasterDraft({ title: '', ean: '', skuBase: '', brand: 'TEKNIX Pro', model: '', category: 'Ferramentas Elétricas', imageUrl: '', specs: '' }); setMasterStep('identificacao') }}>
                      Cadastrar outro
                    </button>
                    <button type="button" className="mkp-btn-primary" onClick={() => { closeMasterFlow(); setSection('catalogo') }}>
                      Ver catálogo mestre
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Fluxo Imersivo: Adicionar Vendedor */}
      {newSellerModalOpen && (
        <div className="mkp-immersive-overlay" role="dialog" aria-modal="true" aria-label="Adicionar vendedor">
          <header className="mkp-immersive-header">
            <div>
              {newSellerStep === 'contato' && (
                <button type="button" className="mkp-btn-ghost" onClick={() => setNewSellerStep('identificacao')}>
                  <ArrowLeft size={14} /> Voltar
                </button>
              )}
              {newSellerStep === 'revisao' && (
                <button type="button" className="mkp-btn-ghost" onClick={() => setNewSellerStep('contato')}>
                  <ArrowLeft size={14} /> Voltar
                </button>
              )}
            </div>
            <button type="button" className="mkp-icon-btn" aria-label="Fechar" onClick={closeNewSellerFlow}>
              <X size={16} />
            </button>
          </header>
          <div className="mkp-immersive-body">
            <div className="mkp-immersive-card">
              {newSellerStep === 'identificacao' && (
                <>
                  <h3 className="mkp-immersive-title">Qual loja você vai cadastrar?</h3>
                  <div className="mkp-form-grid">
                    <label className="mkp-field">
                      <span>Nome da loja *</span>
                      <input value={newSellerDraft.tradeName} onChange={(e) => setNewSellerDraft({ ...newSellerDraft, tradeName: e.target.value })} placeholder="Ex: Ferramentas Brasil" />
                    </label>
                    <label className="mkp-field">
                      <span>CNPJ *</span>
                      <input value={newSellerDraft.document} onChange={(e) => setNewSellerDraft({ ...newSellerDraft, document: e.target.value })} placeholder="00.000.000/0001-00" />
                    </label>
                    <label className="mkp-field mkp-field--full">
                      <span>Razão Social</span>
                      <input value={newSellerDraft.legalName} onChange={(e) => setNewSellerDraft({ ...newSellerDraft, legalName: e.target.value })} />
                    </label>
                  </div>
                  <div className="mkp-immersive-actions">
                    <button type="button" className="mkp-btn-ghost" onClick={closeNewSellerFlow}>Cancelar</button>
                    <button type="button" className="mkp-btn-primary" disabled={!newSellerDraft.tradeName.trim() || !newSellerDraft.document.trim()} onClick={() => setNewSellerStep('contato')}>
                      Continuar
                    </button>
                  </div>
                </>
              )}
              {newSellerStep === 'contato' && (
                <>
                  <h3 className="mkp-immersive-title">Como falar e repassar para esta loja?</h3>
                  <div className="mkp-form-grid">
                    <label className="mkp-field">
                      <span>E-mail</span>
                      <input value={newSellerDraft.email} onChange={(e) => setNewSellerDraft({ ...newSellerDraft, email: e.target.value })} />
                    </label>
                    <label className="mkp-field">
                      <span>Telefone</span>
                      <input value={newSellerDraft.phone} onChange={(e) => setNewSellerDraft({ ...newSellerDraft, phone: e.target.value })} />
                    </label>
                    <label className="mkp-field mkp-field--full">
                      <span>Chave Pix de repasse</span>
                      <input value={newSellerDraft.payoutPixKey} onChange={(e) => setNewSellerDraft({ ...newSellerDraft, payoutPixKey: e.target.value })} />
                    </label>
                  </div>
                  <div className="mkp-immersive-actions">
                    <button type="button" className="mkp-btn-ghost" onClick={() => setNewSellerStep('identificacao')}>Voltar</button>
                    <button type="button" className="mkp-btn-primary" onClick={() => setNewSellerStep('revisao')}>
                      Revisar cadastro
                    </button>
                  </div>
                </>
              )}
              {newSellerStep === 'revisao' && (
                <>
                  <h3 className="mkp-immersive-title">Confirmar cadastro do vendedor?</h3>
                  <div className="mkp-kv-list">
                    <div className="mkp-kv-row"><span>Loja</span><strong>{newSellerDraft.tradeName}</strong></div>
                    <div className="mkp-kv-row"><span>CNPJ</span><strong>{newSellerDraft.document}</strong></div>
                    <div className="mkp-kv-row"><span>Razão Social</span><strong>{newSellerDraft.legalName || '—'}</strong></div>
                    <div className="mkp-kv-row"><span>Chave Pix</span><strong>{newSellerDraft.payoutPixKey || 'Não informada'}</strong></div>
                  </div>
                  <div className="mkp-immersive-actions">
                    <button type="button" className="mkp-btn-ghost" onClick={() => setNewSellerStep('contato')}>Voltar</button>
                    <button type="button" className="mkp-btn-primary" onClick={handleCreateSeller}>
                      <Save size={14} /> Cadastrar vendedor
                    </button>
                  </div>
                </>
              )}
              {newSellerStep === 'sucesso' && (
                <>
                  <h3 className="mkp-immersive-title">{newSellerDraft.tradeName} entrou no marketplace</h3>
                  <p className="mkp-immersive-sub">Conta registrada e pronta para configuração.</p>
                  <div className="mkp-immersive-actions">
                    <button type="button" className="mkp-btn-ghost" onClick={closeNewSellerFlow}>Voltar para lista</button>
                    {createdSellerId && (
                      <button
                        type="button"
                        className="mkp-btn-primary"
                        onClick={() => {
                          const id = createdSellerId
                          closeNewSellerFlow()
                          navigate(`/hub/marketplace/vendedor/${id}`)
                        }}
                      >
                        Abrir Vendedor 360º
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Pedido 360º */}
      {selectedOrder && (() => {
        const seller = sellers.find((s) => s.id === selectedOrder.seller_id)
        const st = ORDER_STATUS_META[selectedOrder.status] || { label: selectedOrder.status, bg: 'var(--mkp-neutral-bg)', color: 'var(--mkp-neutral-text)' }
        return (
          <div className="mkp-modal-backdrop" onClick={() => setSelectedOrder(null)}>
            <div className="mkp-modal" onClick={(e) => e.stopPropagation()}>
              <div className="mkp-modal-header">
                <div>
                  <h3>Pedido #{selectedOrder.order_number}</h3>
                  <p>{seller?.tradeName || selectedOrder.seller_id} · {new Date(selectedOrder.created_at).toLocaleString('pt-BR')}</p>
                </div>
                <button type="button" className="mkp-icon-btn" onClick={() => setSelectedOrder(null)}><X size={16} /></button>
              </div>
              <div style={{ display: 'grid', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="mkp-status-pill" style={{ background: st.bg, color: st.color }}>{st.label}</span>
                  <span style={{ fontSize: 12, color: 'var(--mkp-text-muted)' }}>Prazo: {new Date(selectedOrder.deadline).toLocaleDateString('pt-BR')}</span>
                </div>
                <div className="mkp-card" style={{ padding: 14 }}>
                  <div className="mkp-kv-list">
                    <div className="mkp-kv-row"><span>Comprador</span><strong>{selectedOrder.buyer_name}</strong></div>
                    <div className="mkp-kv-row"><span>Destino</span><strong>{selectedOrder.shipping_address.city}/{selectedOrder.shipping_address.state}</strong></div>
                    <div className="mkp-kv-row"><span>Rastreio / Envio</span><strong>{selectedOrder.tracking_code || selectedOrder.shipping_method || 'Melhor Envio'}</strong></div>
                    <div className="mkp-kv-row"><span>Total do pedido</span><strong>R$ {selectedOrder.total.toFixed(2)}</strong></div>
                    <div className="mkp-kv-row"><span>Comissão Tambli</span><strong style={{ color: 'var(--mkp-primary)' }}>R$ {selectedOrder.commission_amount.toFixed(2)}</strong></div>
                    <div className="mkp-kv-row"><span>Líquido vendedor</span><strong style={{ color: 'var(--mkp-success-text)' }}>R$ {selectedOrder.net_amount.toFixed(2)}</strong></div>
                  </div>
                </div>
                <div className="mkp-card" style={{ padding: 14 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>Itens do pedido</div>
                  {selectedOrder.items.map((it, idx) => (
                    <div className="mkp-kv-row" key={idx}>
                      <span>{it.quantity}× {it.title}</span>
                      <strong>R$ {(it.unit_price * it.quantity).toFixed(2)}</strong>
                    </div>
                  ))}
                </div>
              </div>
              <div className="mkp-modal-footer">
                <button
                  type="button"
                  className="mkp-btn-ghost"
                  onClick={() => {
                    sellersAdminStore.appendAuditLog({
                      sellerId: selectedOrder.seller_id,
                      actor: 'MASTER',
                      category: 'suporte',
                      action: `Mediação registrada para pedido ${selectedOrder.order_number}`,
                      details: `Abertura administrativa via Pedido 360º`,
                    })
                    refreshMarketplaceData()
                    setSelectedOrder(null)
                  }}
                >
                  Registrar mediação
                </button>
                <button
                  type="button"
                  className="mkp-btn-primary"
                  onClick={() => {
                    const sid = selectedOrder.seller_id
                    setSelectedOrder(null)
                    navigate(`/hub/marketplace/vendedor/${sid}`)
                  }}
                >
                  Abrir Vendedor 360º
                </button>
              </div>
            </div>
          </div>
        )
      })()}
    </div>
  )
}
