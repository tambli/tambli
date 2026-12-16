import { useState, useMemo, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowUpRight,
  Store,
  LayoutDashboard,
  FileText,
  Package,
  ShoppingBag,
  DollarSign,
  Truck,
  Plug,
  History,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Save,
  Plus,
  Headphones,
  LogOut,
  ShieldCheck,
  Pencil,
  Search,
  X,
  ExternalLink,
  MessageSquare,
  RefreshCw,
  Send,
} from 'lucide-react'
import {
  sellersAdminStore,
  unifiedCatalogService,
  marketplaceCoreService,
  calculateListingEconomics,
  getMelhorEnvioDropOffInfo,
  getReverseLogisticsInfo,
  listSupportTickets,
  replySupportTicket,
  updateSupportTicketStatus,
  type ManagedSeller,
  type ManagedSellerStatus,
  type MasterCatalogProduct,
  type SellerOffer,
  type SellerAuditLog,
  type SellerSupportSession,
  type SellerOrder,
  type SellerOrderStatus,
  type SellerFinancialLedger,
  type MarketplaceSupportTicket,
  type SupportTicketStatus,
} from '../../../../packages/core/src/index'
import { InfoPopover, InfoNotice } from '../components/InfoPopover'
import './Seller360Page.css'

type SellerTab =
  | 'overview'
  | 'cadastro'
  | 'catalogo'
  | 'pedidos'
  | 'chamados'
  | 'financeiro'
  | 'logistica'
  | 'integracoes'
  | 'auditoria'

type OfferFilter = 'all' | 'active' | 'paused' | 'zero_stock'
type OrderFilter = 'all' | 'pending_ship' | 'in_transit' | 'delivered' | 'cancelled'
type AuditFilter = 'all' | SellerAuditLog['category']
type TicketFilter = 'all' | SupportTicketStatus

const TICKET_STATUS_META: Record<SupportTicketStatus, { label: string; badgeCls: string }> = {
  open: { label: 'Aberto', badgeCls: 's360-badge--primary' },
  in_progress: { label: 'Em andamento', badgeCls: 's360-badge--warning' },
  resolved: { label: 'Resolvido', badgeCls: 's360-badge--success' },
  closed: { label: 'Encerrado', badgeCls: 's360-badge--neutral' },
}

const TICKET_PRIORITY_LABELS: Record<string, string> = {
  low: 'Baixa',
  normal: 'Normal',
  high: 'Alta',
  urgent: 'Urgente',
}

const STATUS_META: Record<ManagedSellerStatus, { label: string; badgeCls: string; dotCls: string }> = {
  active: { label: 'Ativo', badgeCls: 's360-badge--success', dotCls: 's360-dot--success' },
  pending: { label: 'Aguardando aprovação', badgeCls: 's360-badge--warning', dotCls: 's360-dot--warning' },
  under_review: { label: 'Em revisão', badgeCls: 's360-badge--primary', dotCls: 's360-dot--primary' },
  suspended: { label: 'Suspenso', badgeCls: 's360-badge--danger', dotCls: 's360-dot--danger' },
}

const ORDER_STATUS_META: Record<SellerOrderStatus, { label: string; badgeCls: string }> = {
  paid: { label: 'Pago', badgeCls: 's360-badge--primary' },
  preparing: { label: 'Em preparo', badgeCls: 's360-badge--warning' },
  packed: { label: 'Embalado', badgeCls: 's360-badge--warning' },
  ready_to_ship: { label: 'Pronto para envio', badgeCls: 's360-badge--warning' },
  label_generated: { label: 'Etiqueta gerada', badgeCls: 's360-badge--primary' },
  label_printed: { label: 'Etiqueta impressa', badgeCls: 's360-badge--primary' },
  dispatched_by_seller: { label: 'Despachado', badgeCls: 's360-badge--primary' },
  shipped: { label: 'Enviado', badgeCls: 's360-badge--primary' },
  in_transit: { label: 'Em trânsito', badgeCls: 's360-badge--primary' },
  out_for_delivery: { label: 'Saiu para entrega', badgeCls: 's360-badge--primary' },
  delivered: { label: 'Entregue', badgeCls: 's360-badge--success' },
  completed: { label: 'Concluído', badgeCls: 's360-badge--success' },
  cancelled: { label: 'Cancelado', badgeCls: 's360-badge--danger' },
  refunded: { label: 'Reembolsado', badgeCls: 's360-badge--danger' },
}

const fmtBRL = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })

export default function Seller360Page() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [seller, setSeller] = useState<ManagedSeller | null>(() => (id ? sellersAdminStore.getById(id) : null))
  const [draft, setDraft] = useState<ManagedSeller | null>(() => (id ? sellersAdminStore.getById(id) : null))
  const [activeTab, setActiveTab] = useState<SellerTab>('overview')
  const [notice, setNotice] = useState<string | null>(null)
  const [editingCadastro, setEditingCadastro] = useState(false)
  const [editingFinanceiro, setEditingFinanceiro] = useState(false)

  // Dados reais do Core & Store
  const [masterCatalog, setMasterCatalog] = useState<MasterCatalogProduct[]>(() => sellersAdminStore.listMasterCatalog())
  const [offers, setOffers] = useState<SellerOffer[]>(() => (id ? sellersAdminStore.listOffers(id) : []))
  const [auditLogs, setAuditLogs] = useState<SellerAuditLog[]>(() => (id ? sellersAdminStore.listAuditLogs(id) : []))
  const [supportSession, setSupportSession] = useState<SellerSupportSession | null>(() =>
    id ? sellersAdminStore.getActiveSupportSession(id) : null
  )
  const [orders, setOrders] = useState<SellerOrder[]>(() => (id ? marketplaceCoreService.getOrders(id) : []))
  const [ledger, setLedger] = useState<SellerFinancialLedger | null>(() =>
    id ? marketplaceCoreService.getFinancialLedger(id) : null
  )
  const [supportTickets, setSupportTickets] = useState<MarketplaceSupportTicket[]>([])
  const [loadingTickets, setLoadingTickets] = useState(false)
  const [ticketFilter, setTicketFilter] = useState<TicketFilter>('all')
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null)
  const [ticketReplyText, setTicketReplyText] = useState('')
  const [sendingTicketReply, setSendingTicketReply] = useState(false)
  const [updatingTicketStatus, setUpdatingTicketStatus] = useState(false)

  // Filtros de tabelas
  const [offerFilter, setOfferFilter] = useState<OfferFilter>('all')
  const [offerSearch, setOfferSearch] = useState('')
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('all')
  const [auditFilter, setAuditFilter] = useState<AuditFilter>('all')

  // Edição inline de oferta
  const [editingOfferId, setEditingOfferId] = useState<string | null>(null)
  const [editOfferPrice, setEditOfferPrice] = useState('')
  const [editOfferStock, setEditOfferStock] = useState('')
  const [editOfferListing, setEditOfferListing] = useState<'classic' | 'premium'>('classic')

  // Fluxo imersivo: Operar como suporte
  const [supportFlowOpen, setSupportFlowOpen] = useState(false)
  const [supportReason, setSupportReason] = useState('')

  // Fluxo imersivo: Alterar status (Suspender / Aprovar)
  const [statusFlowTarget, setStatusFlowTarget] = useState<ManagedSellerStatus | null>(null)
  const [statusFlowReason, setStatusFlowReason] = useState('')

  // Fluxo imersivo: Vincular Produto do Catálogo Mestre
  const [offerFlowOpen, setOfferFlowOpen] = useState(false)
  const [offerFlowStage, setOfferFlowStage] = useState<'product' | 'pricing' | 'confirm'>('product')
  const [selectedMasterId, setSelectedMasterId] = useState<string>(() => masterCatalog[0]?.id || '')
  const [newOfferSku, setNewOfferSku] = useState('')
  const [newOfferPrice, setNewOfferPrice] = useState('499.90')
  const [newOfferStock, setNewOfferStock] = useState('10')
  const [newOfferHandling, setNewOfferHandling] = useState('1')
  const [newOfferListing, setNewOfferListing] = useState<'classic' | 'premium'>('classic')

  useEffect(() => {
    if (!id) return
    const found = sellersAdminStore.getById(id)
    setSeller(found)
    setDraft(found ? { ...found } : null)
    setOffers(sellersAdminStore.listOffers(id))
    setAuditLogs(sellersAdminStore.listAuditLogs(id))
    setSupportSession(sellersAdminStore.getActiveSupportSession(id))
    setMasterCatalog(sellersAdminStore.listMasterCatalog())
    setOrders(marketplaceCoreService.getOrders(id))
    setLedger(marketplaceCoreService.getFinancialLedger(id))

    let active = true
    const loadTickets = async () => {
      setLoadingTickets(true)
      try {
        const list = await listSupportTickets(id)
        if (active) setSupportTickets(list)
      } finally {
        if (active) setLoadingTickets(false)
      }
    }
    void loadTickets()

    const onSync = () => {
      void loadTickets()
    }
    window.addEventListener('tambli:mkp-sync', onSync)
    return () => {
      active = false
      window.removeEventListener('tambli:mkp-sync', onSync)
    }
  }, [id])

  const flashNotice = (msg: string) => {
    setNotice(msg)
    setTimeout(() => setNotice(null), 3500)
  }

  const refreshAudit = () => {
    if (!id) return
    setAuditLogs(sellersAdminStore.listAuditLogs(id))
  }

  const masterById = useMemo(() => {
    const map = new Map<string, MasterCatalogProduct>()
    masterCatalog.forEach((p) => map.set(p.id, p))
    return map
  }, [masterCatalog])

  const kpis = useMemo(() => {
    const activeOffers = offers.filter((o) => o.status === 'active').length
    const pausedOffers = offers.filter((o) => o.status !== 'active').length
    const zeroStockOffers = offers.filter((o) => Number(o.stock) <= 0).length
    const totalStock = offers.reduce((acc, o) => acc + (Number(o.stock) || 0), 0)
    const totalOrders = orders.length
    const gmv = orders
      .filter((o) => o.status !== 'cancelled' && o.status !== 'refunded')
      .reduce((acc, o) => acc + Number(o.total || 0), 0)
    const pendingShip = orders.filter((o) =>
      ['paid', 'preparing', 'packed', 'ready_to_ship', 'label_generated', 'label_printed'].includes(o.status)
    ).length
    const cancelledOrRefunded = orders.filter((o) => o.status === 'cancelled' || o.status === 'refunded').length
    const deliveredOrders = orders.filter((o) => o.status === 'delivered' || o.status === 'completed').length
    const cancellationRate = totalOrders > 0 ? (cancelledOrRefunded / totalOrders) * 100 : 0
    const deliveryRate = totalOrders > 0 ? (deliveredOrders / totalOrders) * 100 : 100

    return {
      activeOffers,
      pausedOffers,
      zeroStockOffers,
      totalStock,
      totalOrders,
      gmv,
      pendingShip,
      cancelledOrRefunded,
      cancellationRate,
      deliveryRate,
    }
  }, [offers, orders])

  const filteredOffers = useMemo(() => {
    const q = offerSearch.trim().toLowerCase()
    return offers.filter((o) => {
      if (offerFilter === 'active' && o.status !== 'active') return false
      if (offerFilter === 'paused' && o.status === 'active') return false
      if (offerFilter === 'zero_stock' && Number(o.stock) > 0) return false
      if (!q) return true
      const master = masterById.get(o.masterProductId)
      return (
        o.sellerSku.toLowerCase().includes(q) ||
        (master?.title || '').toLowerCase().includes(q) ||
        (master?.ean || '').toLowerCase().includes(q)
      )
    })
  }, [offers, offerFilter, offerSearch, masterById])

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (orderFilter === 'all') return true
      if (orderFilter === 'pending_ship') {
        return ['paid', 'preparing', 'packed', 'ready_to_ship', 'label_generated', 'label_printed'].includes(o.status)
      }
      if (orderFilter === 'in_transit') {
        return ['dispatched_by_seller', 'shipped', 'in_transit', 'out_for_delivery'].includes(o.status)
      }
      if (orderFilter === 'delivered') {
        return o.status === 'delivered' || o.status === 'completed'
      }
      return o.status === 'cancelled' || o.status === 'refunded'
    })
  }, [orders, orderFilter])

  const filteredAuditLogs = useMemo(() => {
    if (auditFilter === 'all') return auditLogs
    return auditLogs.filter((l) => l.category === auditFilter)
  }, [auditLogs, auditFilter])

  const filteredTickets = useMemo(() => {
    if (ticketFilter === 'all') return supportTickets
    return supportTickets.filter((t) => t.status === ticketFilter)
  }, [supportTickets, ticketFilter])

  const selectedTicket = useMemo(
    () => supportTickets.find((t) => t.id === selectedTicketId) || null,
    [supportTickets, selectedTicketId]
  )

  if (!seller || !draft) {
    return (
      <div className="hub-page s360-page">
        <div className="s360-card">
          <div className="s360-empty">
            <div className="s360-empty-icon">
              <Store size={18} />
            </div>
            <h2 className="s360-empty-title">Vendedor não encontrado</h2>
            <p className="s360-empty-desc">Vendedor não localizado no marketplace.</p>
            <button
              type="button"
              className="s360-btn s360-btn--secondary"
              onClick={() => navigate('/hub/marketplace/vendedores')}
            >
              <ArrowLeft size={14} /> Voltar para Vendedores
            </button>
          </div>
        </div>
      </div>
    )
  }

  const statusMeta = STATUS_META[seller.status]
  const actorLabel = supportSession ? `SUPORTE (${supportSession.actor})` : 'MASTER'
  const fullAddress = `${seller.addressStreet}, ${seller.addressNumber}${seller.addressNeighborhood ? ` — ${seller.addressNeighborhood}` : ''}, ${seller.addressCity}/${seller.addressState} (CEP ${seller.addressZip})`
  const dropOffInfo = getMelhorEnvioDropOffInfo(seller.addressZip)
  const reverseInfo = getReverseLogisticsInfo(fullAddress)

  const navGroups = [
    {
      title: 'Operação',
      items: [
        { key: 'overview' as SellerTab, label: 'Visão Geral', icon: LayoutDashboard },
        { key: 'catalogo' as SellerTab, label: 'Catálogo & Ofertas', icon: Package, count: offers.length },
        { key: 'pedidos' as SellerTab, label: 'Pedidos & Pós-venda', icon: ShoppingBag, count: orders.length },
        { key: 'chamados' as SellerTab, label: 'Chamados & Suporte', icon: MessageSquare, count: supportTickets.length },
        { key: 'logistica' as SellerTab, label: 'Logística & Fiscal', icon: Truck },
      ],
    },
    {
      title: 'Administração',
      items: [
        { key: 'cadastro' as SellerTab, label: 'Cadastro', icon: FileText },
        { key: 'financeiro' as SellerTab, label: 'Financeiro', icon: DollarSign },
        { key: 'integracoes' as SellerTab, label: 'Integrações & Usuários', icon: Plug },
        { key: 'auditoria' as SellerTab, label: 'Auditoria', icon: History, count: auditLogs.length },
      ],
    },
  ]

  const handleRefreshTickets = async () => {
    if (!id) return
    setLoadingTickets(true)
    try {
      const list = await listSupportTickets(id)
      setSupportTickets(list)
    } finally {
      setLoadingTickets(false)
    }
  }

  const handleReplyTicket = async () => {
    if (!selectedTicket || !ticketReplyText.trim() || sendingTicketReply) return
    setSendingTicketReply(true)
    try {
      const updated = await replySupportTicket(
        selectedTicket.id,
        'hub',
        actorLabel,
        ticketReplyText.trim()
      )
      if (updated) {
        setSupportTickets((prev) => [updated, ...prev.filter((t) => t.id !== updated.id)])
        setTicketReplyText('')
        sellersAdminStore.appendAuditLog({
          sellerId: seller.id,
          actor: actorLabel,
          category: 'suporte',
          action: `Resposta no chamado ${selectedTicket.id.slice(0, 12)}`,
          details: selectedTicket.subject,
          reason: supportSession?.reason,
        })
        refreshAudit()
        flashNotice('Resposta enviada ao vendedor.')
      }
    } finally {
      setSendingTicketReply(false)
    }
  }

  const handleUpdateTicketStatus = async (ticketId: string, nextStatus: SupportTicketStatus) => {
    if (updatingTicketStatus) return
    setUpdatingTicketStatus(true)
    try {
      const updated = await updateSupportTicketStatus(ticketId, nextStatus)
      if (updated) {
        setSupportTickets((prev) => [updated, ...prev.filter((t) => t.id !== updated.id)])
        sellersAdminStore.appendAuditLog({
          sellerId: seller.id,
          actor: actorLabel,
          category: 'suporte',
          action: `Status do chamado ${ticketId.slice(0, 12)} alterado`,
          details: `Novo status: ${TICKET_STATUS_META[nextStatus].label}`,
          reason: supportSession?.reason,
        })
        refreshAudit()
        flashNotice(`Status do chamado atualizado para ${TICKET_STATUS_META[nextStatus].label}.`)
      }
    } finally {
      setUpdatingTicketStatus(false)
    }
  }

  const handleSaveSeller = (
    overrideStatus?: ManagedSellerStatus,
    category: SellerAuditLog['category'] = 'cadastro',
    action?: string,
    reason?: string
  ) => {
    const patch: Partial<ManagedSeller> = {
      ...draft,
      ...(overrideStatus ? { status: overrideStatus } : {}),
    }
    const next = sellersAdminStore.updateSeller(seller.id, patch, actorLabel, {
      category: overrideStatus ? 'status' : category,
      action:
        action ||
        (overrideStatus ? `Status alterado para ${STATUS_META[overrideStatus].label}` : 'Dados atualizados no Vendedor 360'),
      details: `${draft.tradeName} • Comissão ${draft.classicCommissionPct}%/${draft.premiumCommissionPct}% • Repasse D+${draft.releaseDaysAfterDelivery}`,
      reason,
    })
    const updated = next.find((s) => s.id === seller.id) || null
    setSeller(updated)
    setDraft(updated ? { ...updated } : null)
    refreshAudit()
    setEditingCadastro(false)
    setEditingFinanceiro(false)
    setStatusFlowTarget(null)
    setStatusFlowReason('')
    flashNotice('Alterações salvas e registradas na auditoria')
  }

  const handleStartSupport = () => {
    if (!supportReason.trim()) return
    const session = sellersAdminStore.startSupportSession(seller.id, supportReason.trim(), 'MASTER')
    setSupportSession(session)
    setSupportFlowOpen(false)
    setSupportReason('')
    refreshAudit()
    flashNotice('Sessão de suporte iniciada e auditada')
  }

  const handleEndSupport = () => {
    sellersAdminStore.endSupportSession(seller.id, 'MASTER')
    setSupportSession(null)
    refreshAudit()
    flashNotice('Sessão de suporte encerrada')
  }

  const openOfferFlow = () => {
    setSelectedMasterId(masterCatalog[0]?.id || '')
    setNewOfferSku('')
    setNewOfferPrice('499.90')
    setNewOfferStock('10')
    setNewOfferHandling('1')
    setNewOfferListing('classic')
    setOfferFlowStage('product')
    setOfferFlowOpen(true)
  }

  const handleCreateOffer = async () => {
    const master = masterById.get(selectedMasterId)
    if (!master) return
    const priceNum = Math.max(0.01, Number(newOfferPrice) || 0)
    const stockNum = Math.max(0, Number(newOfferStock) || 0)
    const sku = newOfferSku.trim() || `${seller.tradeName.slice(0, 3).toUpperCase()}-${master.skuBase}`

    const updatedOffers = sellersAdminStore.upsertOffer(
      {
        sellerId: seller.id,
        masterProductId: master.id,
        sellerSku: sku,
        price: priceNum,
        promotionalPrice: null,
        stock: stockNum,
        condition: 'new',
        handlingDays: Math.max(0, Number(newOfferHandling) || 1),
        shippingMode: 'tambli_envios',
        listingType: newOfferListing,
        status: 'active',
      },
      actorLabel
    )
    setOffers(updatedOffers)
    setOfferFlowOpen(false)
    refreshAudit()

    await unifiedCatalogService.publishProduct({
      sku,
      title: master.title,
      brand: master.brand,
      model: master.model,
      category: master.category,
      price: priceNum,
      stock: stockNum,
      status: 'active',
      images: [master.imageUrl],
      image_url: master.imageUrl,
      description: master.specs,
    })

    flashNotice(`Oferta ${sku} vinculada ao Catálogo Mestre e sincronizada`)
  }

  const handleToggleOfferStatus = (offer: SellerOffer) => {
    const nextStatus = offer.status === 'active' ? 'paused' : 'active'
    const updatedOffers = sellersAdminStore.upsertOffer({ ...offer, status: nextStatus }, actorLabel)
    setOffers(updatedOffers)
    refreshAudit()
    flashNotice(`Oferta ${offer.sellerSku} ${nextStatus === 'active' ? 'ativada' : 'pausada'}`)
  }

  const startEditOffer = (offer: SellerOffer) => {
    setEditingOfferId(offer.id)
    setEditOfferPrice(String(offer.price))
    setEditOfferStock(String(offer.stock))
    setEditOfferListing(offer.listingType)
  }

  const saveEditOffer = (offer: SellerOffer) => {
    const priceNum = Math.max(0.01, Number(editOfferPrice) || offer.price)
    const stockNum = Math.max(0, Number(editOfferStock) || 0)
    const updatedOffers = sellersAdminStore.upsertOffer(
      {
        ...offer,
        price: priceNum,
        stock: stockNum,
        listingType: editOfferListing,
      },
      actorLabel
    )
    setOffers(updatedOffers)
    setEditingOfferId(null)
    refreshAudit()
    flashNotice(`Oferta ${offer.sellerSku} atualizada`)
  }

  const selectedMaster = masterById.get(selectedMasterId)
  const offerPreviewEconomics = calculateListingEconomics(Number(newOfferPrice) || 0, newOfferListing)

  return (
    <div className="hub-page s360-page">
      <div className="s360-layout">
        <aside className="s360-sidebar" aria-label="Seções do vendedor">
          {navGroups.map((group) => (
            <div key={group.title} className="s360-sidebar-group">
              <span className="s360-sidebar-title">{group.title}</span>
              {group.items.map((tab) => {
                const Icon = tab.icon
                return (
                  <button
                    key={tab.key}
                    type="button"
                    className={`s360-nav-item ${activeTab === tab.key ? 'active' : ''}`}
                    onClick={() => setActiveTab(tab.key)}
                  >
                    <Icon size={16} strokeWidth={1.6} />
                    <span>{tab.label}</span>
                    {tab.count !== undefined && <em>{tab.count}</em>}
                  </button>
                )
              })}
            </div>
          ))}
          <div className="s360-sidebar-foot">
            <ShieldCheck size={14} strokeWidth={1.6} />
            <span>Ações auditadas no HUB</span>
          </div>
        </aside>

        <div className="s360-content">
          {/* Topbar & Breadcrumb */}
          <div className="s360-topbar">
            <div className="s360-breadcrumb">
              <button
                type="button"
                className="s360-btn s360-btn--secondary s360-btn--sm"
                onClick={() => navigate('/hub/marketplace/vendedores')}
              >
                <ArrowLeft size={14} /> Voltar
              </button>
              <nav className="s360-breadcrumb-path" aria-label="Navegação estrutural">
                <Link to="/hub/marketplace/resumo" className="s360-breadcrumb-link">Marketplace</Link>
                <span>/</span>
                <Link to="/hub/marketplace/vendedores" className="s360-breadcrumb-link">Vendedores</Link>
                <span>/</span>
                <span className="s360-breadcrumb-current">{seller.tradeName}</span>
              </nav>
            </div>
            {notice && (
              <div className="s360-notice" role="status">
                <CheckCircle2 size={14} />
                <span>{notice}</span>
              </div>
            )}
          </div>

          {/* Banner de Sessão de Suporte Auditada */}
          {supportSession && (
            <div className="s360-support-banner" role="alert">
              <div className="s360-support-banner-info">
                <Headphones size={16} className="s360-support-banner-icon" />
                <div>
                  <strong>Operando como suporte</strong> (sessão auditada) · Motivo: {supportSession.reason}
                </div>
              </div>
              <button type="button" className="s360-btn s360-btn--danger s360-btn--sm" onClick={handleEndSupport}>
                <LogOut size={14} /> Encerrar sessão
              </button>
            </div>
          )}

          {/* Cabeçalho do Vendedor */}
          <header className="s360-header-card">
            <div className="s360-header-identity">
              <div className="s360-avatar" aria-label={`Logotipo de ${seller.tradeName}`}>
                {seller.avatarUrl ? <img src={seller.avatarUrl} alt="" /> : <Store size={20} strokeWidth={1.6} />}
              </div>
              <div>
                <div className="s360-header-title-row">
                  <h1 className="s360-seller-name">{seller.tradeName}</h1>
                  <span className={`s360-badge ${statusMeta.badgeCls}`}>
                    <span className={`s360-dot ${statusMeta.dotCls}`} />
                    {statusMeta.label}
                  </span>
                </div>
                <p className="s360-seller-meta">
                  {seller.legalName} · CNPJ {seller.document} · {seller.addressCity}/{seller.addressState}
                </p>
              </div>
            </div>

            <div className="s360-header-actions">
              {!supportSession && (
                <button
                  type="button"
                  className="s360-btn s360-btn--secondary"
                  onClick={() => setSupportFlowOpen(true)}
                >
                  <Headphones size={14} /> Operar como suporte
                </button>
              )}
              {seller.status !== 'active' && (
                <button
                  type="button"
                  className="s360-btn s360-btn--primary"
                  onClick={() => setStatusFlowTarget('active')}
                >
                  <CheckCircle2 size={14} /> Aprovar vendedor
                </button>
              )}
              {seller.status === 'active' && (
                <button
                  type="button"
                  className="s360-btn s360-btn--danger"
                  onClick={() => setStatusFlowTarget('suspended')}
                >
                  <PauseCircle size={14} /> Suspender
                </button>
              )}
            </div>
          </header>

          {/* ── ABA: VISÃO GERAL ── */}
          {activeTab === 'overview' && (
            <>
              {!seller.mpSplitConnected && (
                <InfoNotice
                  id={`s360-split-pending-${seller.id}`}
                  tone="warning"
                  title="Split Mercado Pago pendente"
                  description="Os repasses deste vendedor permanecem retidos até a conexão e validação do Split Mercado Pago."
                  actionLabel="Configurar"
                  onAction={() => setActiveTab('financeiro')}
                />
              )}

              <section className="s360-metrics-grid" aria-label="Indicadores do vendedor">
                <div className="s360-metric-card">
                  <span className="s360-metric-label">
                    Ofertas ativas
                    <InfoPopover text={`${kpis.pausedOffers} pausada(s) · ${kpis.zeroStockOffers} sem estoque.`} />
                  </span>
                  <strong className="s360-metric-value">{kpis.activeOffers}</strong>
                </div>

                <div className="s360-metric-card">
                  <span className="s360-metric-label">
                    Pedidos e GMV
                    <InfoPopover text={`${kpis.totalOrders} pedido(s) no total · ${kpis.pendingShip} aguardando envio.`} />
                  </span>
                  <strong className="s360-metric-value">{fmtBRL(kpis.gmv)}</strong>
                </div>

                <div className="s360-metric-card">
                  <span className="s360-metric-label">
                    Saldo disponível
                    <InfoPopover
                      text={`A liberar: ${fmtBRL(ledger?.to_release_balance ?? 0)} (prazo D+${seller.releaseDaysAfterDelivery} após entrega).`}
                    />
                  </span>
                  <strong className="s360-metric-value">
                    {fmtBRL(ledger?.available_balance ?? 0)}
                  </strong>
                </div>

                <div className="s360-metric-card">
                  <span className="s360-metric-label">
                    Comissão e repasse
                    <InfoPopover
                      text={`Liberação D+${seller.releaseDaysAfterDelivery} após entrega · Split Mercado Pago ${seller.mpSplitConnected ? 'conectado' : 'pendente'}.`}
                    />
                  </span>
                  <strong className="s360-metric-value">
                    {seller.classicCommissionPct}% / {seller.premiumCommissionPct}%
                  </strong>
                </div>
              </section>

              <div className="s360-two-col">
                <section className="s360-card">
                  <div className="s360-card-head">
                    <div>
                      <h2 className="s360-title">Alertas e pendências</h2>
                    </div>
                  </div>
                  <div className="s360-alert-list">
                    {!seller.mpSplitConnected && (
                      <div className="s360-alert-row s360-alert-row--warning">
                        <div className="s360-alert-left">
                          <span className="s360-dot s360-dot--warning" />
                          <span>Split Mercado Pago pendente. Repasses permanecem retidos até validação.</span>
                        </div>
                        <button
                          type="button"
                          className="s360-btn s360-btn--secondary s360-btn--sm"
                          onClick={() => setActiveTab('financeiro')}
                        >
                          Configurar
                        </button>
                      </div>
                    )}
                    {kpis.pendingShip > 0 && (
                      <div className="s360-alert-row s360-alert-row--warning">
                        <div className="s360-alert-left">
                          <span className="s360-dot s360-dot--warning" />
                          <span>
                            {kpis.pendingShip} {kpis.pendingShip === 1 ? 'pedido aguardando' : 'pedidos aguardando'} preparo ou despacho.
                          </span>
                        </div>
                        <button
                          type="button"
                          className="s360-btn s360-btn--secondary s360-btn--sm"
                          onClick={() => setActiveTab('pedidos')}
                        >
                          Ver pedidos
                        </button>
                      </div>
                    )}
                    {kpis.zeroStockOffers > 0 && (
                      <div className="s360-alert-row">
                        <div className="s360-alert-left">
                          <span className="s360-dot s360-dot--danger" />
                          <span>
                            {kpis.zeroStockOffers} {kpis.zeroStockOffers === 1 ? 'oferta com' : 'ofertas com'} estoque zerado.
                          </span>
                        </div>
                        <button
                          type="button"
                          className="s360-btn s360-btn--secondary s360-btn--sm"
                          onClick={() => {
                            setOfferFilter('zero_stock')
                            setActiveTab('catalogo')
                          }}
                        >
                          Revisar
                        </button>
                      </div>
                    )}
                    {kpis.pausedOffers > 0 && (
                      <div className="s360-alert-row">
                        <div className="s360-alert-left">
                          <span className="s360-dot s360-dot--neutral" />
                          <span>
                            {kpis.pausedOffers}{' '}
                            {kpis.pausedOffers === 1 ? 'oferta pausada' : 'ofertas pausadas'} ou em moderação.
                          </span>
                        </div>
                        <button
                          type="button"
                          className="s360-btn s360-btn--secondary s360-btn--sm"
                          onClick={() => {
                            setOfferFilter('paused')
                            setActiveTab('catalogo')
                          }}
                        >
                          Abrir catálogo
                        </button>
                      </div>
                    )}
                    {seller.mpSplitConnected && kpis.pendingShip === 0 && kpis.zeroStockOffers === 0 && kpis.pausedOffers === 0 && (
                      <div className="s360-alert-row s360-alert-row--success">
                        <div className="s360-alert-left">
                          <span className="s360-dot s360-dot--success" />
                          <span>Operação regular: split ativo, estoque abastecido e sem pendências críticas.</span>
                        </div>
                      </div>
                    )}
                  </div>
                </section>

                <section className="s360-card">
                  <div className="s360-card-head">
                    <div>
                      <h2 className="s360-title">Desempenho real</h2>
                    </div>
                  </div>
                  <div className="s360-health-grid">
                    <div className="s360-health-item">
                      <span className="s360-metric-label">
                        {kpis.cancellationRate > 3 && <span className="s360-dot s360-dot--danger" />}
                        Cancelamentos
                        <InfoPopover text={`${kpis.cancelledOrRefunded} de ${kpis.totalOrders} pedidos cancelados ou reembolsados.`} />
                      </span>
                      <strong className="s360-health-value">{kpis.cancellationRate.toFixed(1)}%</strong>
                    </div>
                    <div className="s360-health-item">
                      <span className="s360-metric-label">
                        Entregas concluídas
                        <InfoPopover text="Percentual de pedidos entregues. Meta operacional: ≥ 95%." />
                      </span>
                      <strong className="s360-health-value">{kpis.deliveryRate.toFixed(0)}%</strong>
                    </div>
                    <div className="s360-health-item">
                      <span className="s360-metric-label">
                        Estoque total
                        <InfoPopover text={`Distribuído em ${offers.length} ${offers.length === 1 ? 'oferta' : 'ofertas'}.`} />
                      </span>
                      <strong className="s360-health-value">{kpis.totalStock} un.</strong>
                    </div>
                  </div>

                  <div className="s360-section-divider" style={{ marginTop: 16, marginBottom: 12 }}>
                    Atalhos do HUB Marketplace
                  </div>
                  <div className="s360-quick-links">
                    <Link to="/hub/marketplace/pedidos" className="s360-btn s360-btn--secondary s360-btn--sm">
                      Todos os pedidos <ArrowUpRight size={13} />
                    </Link>
                    <Link to="/hub/marketplace/ofertas" className="s360-btn s360-btn--secondary s360-btn--sm">
                      Ofertas e Buy Box <ArrowUpRight size={13} />
                    </Link>
                    <Link to="/hub/marketplace/financeiro" className="s360-btn s360-btn--secondary s360-btn--sm">
                      Financeiro geral <ArrowUpRight size={13} />
                    </Link>
                    <Link to="/hub/marketplace/catalogo" className="s360-btn s360-btn--secondary s360-btn--sm">
                      Catálogo Mestre <ArrowUpRight size={13} />
                    </Link>
                  </div>
                </section>
              </div>
            </>
          )}

          {/* ── ABA: CADASTRO ── */}
          {activeTab === 'cadastro' && (
            <section className="s360-card">
              <div className="s360-card-head">
                <div>
                  <h2 className="s360-title">Empresa e endereço de coleta</h2>
                </div>
                <div className="s360-card-actions">
                  {!editingCadastro ? (
                    <button
                      type="button"
                      className="s360-btn s360-btn--secondary"
                      onClick={() => setEditingCadastro(true)}
                    >
                      <Pencil size={14} /> Editar dados
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="s360-btn s360-btn--secondary"
                        onClick={() => {
                          setDraft({ ...seller })
                          setEditingCadastro(false)
                        }}
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        className="s360-btn s360-btn--primary"
                        onClick={() => handleSaveSeller(undefined, 'cadastro', 'Dados cadastrais atualizados')}
                      >
                        <Save size={14} /> Salvar cadastro
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="s360-section-divider" style={{ marginBottom: 12 }}>Dados da empresa</div>
              <div className="s360-form-grid">
                <div className="s360-field">
                  <label>Foto ou logotipo (URL)</label>
                  <input
                    disabled={!editingCadastro}
                    value={draft.avatarUrl || ''}
                    placeholder="https://..."
                    onChange={(e) => setDraft({ ...draft, avatarUrl: e.target.value })}
                  />
                </div>
                <div className="s360-field">
                  <label>Nome Fantasia</label>
                  <input
                    disabled={!editingCadastro}
                    value={draft.tradeName}
                    onChange={(e) => setDraft({ ...draft, tradeName: e.target.value })}
                  />
                </div>
                <div className="s360-field">
                  <label>Razão Social</label>
                  <input
                    disabled={!editingCadastro}
                    value={draft.legalName}
                    onChange={(e) => setDraft({ ...draft, legalName: e.target.value })}
                  />
                </div>
                <div className="s360-field">
                  <label>CNPJ</label>
                  <input
                    disabled={!editingCadastro}
                    value={draft.document}
                    onChange={(e) => setDraft({ ...draft, document: e.target.value })}
                  />
                </div>
                <div className="s360-field">
                  <label>Inscrição Estadual</label>
                  <input
                    disabled={!editingCadastro}
                    value={draft.stateRegistration || ''}
                    onChange={(e) => setDraft({ ...draft, stateRegistration: e.target.value })}
                  />
                </div>
                <div className="s360-field">
                  <label>Regime Tributário</label>
                  <input
                    disabled={!editingCadastro}
                    value={draft.taxRegime || ''}
                    onChange={(e) => setDraft({ ...draft, taxRegime: e.target.value })}
                  />
                </div>
                <div className="s360-field">
                  <label>E-mail</label>
                  <input
                    disabled={!editingCadastro}
                    value={draft.email}
                    onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                  />
                </div>
                <div className="s360-field">
                  <label>Telefone</label>
                  <input
                    disabled={!editingCadastro}
                    value={draft.phone}
                    onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                  />
                </div>
              </div>

              <div className="s360-section-divider" style={{ marginTop: 20, marginBottom: 12 }}>
                Endereço de coleta e devolução
              </div>
              <div className="s360-form-grid">
                <div className="s360-field">
                  <label>CEP</label>
                  <input
                    disabled={!editingCadastro}
                    value={draft.addressZip}
                    onChange={(e) => setDraft({ ...draft, addressZip: e.target.value })}
                  />
                </div>
                <div className="s360-field">
                  <label>Logradouro</label>
                  <input
                    disabled={!editingCadastro}
                    value={draft.addressStreet}
                    onChange={(e) => setDraft({ ...draft, addressStreet: e.target.value })}
                  />
                </div>
                <div className="s360-field">
                  <label>Número</label>
                  <input
                    disabled={!editingCadastro}
                    value={draft.addressNumber}
                    onChange={(e) => setDraft({ ...draft, addressNumber: e.target.value })}
                  />
                </div>
                <div className="s360-field">
                  <label>Bairro</label>
                  <input
                    disabled={!editingCadastro}
                    value={draft.addressNeighborhood}
                    onChange={(e) => setDraft({ ...draft, addressNeighborhood: e.target.value })}
                  />
                </div>
                <div className="s360-field">
                  <label>Cidade</label>
                  <input
                    disabled={!editingCadastro}
                    value={draft.addressCity}
                    onChange={(e) => setDraft({ ...draft, addressCity: e.target.value })}
                  />
                </div>
                <div className="s360-field">
                  <label>UF</label>
                  <input
                    disabled={!editingCadastro}
                    value={draft.addressState}
                    onChange={(e) => setDraft({ ...draft, addressState: e.target.value })}
                  />
                </div>
              </div>
            </section>
          )}

          {/* ── ABA: CATÁLOGO & OFERTAS ── */}
          {activeTab === 'catalogo' && (
            <section className="s360-card s360-card--flush">
              <div className="s360-card-head">
                <div>
                  <h2 className="s360-title">Ofertas do vendedor</h2>
                </div>
                <div className="s360-card-actions">
                  <button type="button" className="s360-btn s360-btn--primary" onClick={openOfferFlow}>
                    <Plus size={14} /> Vincular produto
                  </button>
                </div>
              </div>

              <div className="s360-toolbar">
                <div className="s360-pills">
                  <button
                    type="button"
                    className={`s360-pill ${offerFilter === 'all' ? 'active' : ''}`}
                    onClick={() => setOfferFilter('all')}
                  >
                    Todas ({offers.length})
                  </button>
                  <button
                    type="button"
                    className={`s360-pill ${offerFilter === 'active' ? 'active' : ''}`}
                    onClick={() => setOfferFilter('active')}
                  >
                    Ativas ({kpis.activeOffers})
                  </button>
                  <button
                    type="button"
                    className={`s360-pill ${offerFilter === 'paused' ? 'active' : ''}`}
                    onClick={() => setOfferFilter('paused')}
                  >
                    Pausadas ({kpis.pausedOffers})
                  </button>
                  <button
                    type="button"
                    className={`s360-pill ${offerFilter === 'zero_stock' ? 'active' : ''}`}
                    onClick={() => setOfferFilter('zero_stock')}
                  >
                    Sem estoque ({kpis.zeroStockOffers})
                  </button>
                </div>
                <div className="s360-search-box">
                  <Search size={14} className="s360-search-icon" />
                  <input
                    className="s360-search-input"
                    placeholder="Buscar SKU, título ou EAN"
                    value={offerSearch}
                    onChange={(e) => setOfferSearch(e.target.value)}
                  />
                </div>
              </div>

              {filteredOffers.length === 0 ? (
                <div className="s360-empty">
                  <div className="s360-empty-icon">
                    <Package size={18} />
                  </div>
                  <h3 className="s360-empty-title">Nenhuma oferta encontrada</h3>
                  <p className="s360-empty-desc">Vincule um produto do Catálogo Mestre para publicar ofertas.</p>
                  <button type="button" className="s360-btn s360-btn--primary" onClick={openOfferFlow}>
                    <Plus size={14} /> Vincular produto
                  </button>
                </div>
              ) : (
                <div className="s360-table-wrap">
                  <table className="s360-table">
                    <thead>
                      <tr>
                        <th>Produto</th>
                        <th>SKU</th>
                        <th className="is-num">Preço</th>
                        <th className="is-num">Líquido est.</th>
                        <th className="is-num">Estoque</th>
                        <th>Modalidade</th>
                        <th>Status</th>
                        <th>Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredOffers.map((offer) => {
                        const master = masterById.get(offer.masterProductId)
                        const isEditing = editingOfferId === offer.id
                        const econ = calculateListingEconomics(
                          isEditing ? Number(editOfferPrice) || 0 : offer.price,
                          isEditing ? editOfferListing : offer.listingType
                        )
                        return (
                          <tr key={offer.id}>
                            <td>
                              <div className="s360-table-primary">{master?.title || offer.masterProductId}</div>
                              <div className="s360-table-sub">
                                EAN {master?.ean || '—'} · {master?.brand || '—'}
                              </div>
                            </td>
                            <td>
                              <span className="s360-code">{offer.sellerSku}</span>
                            </td>
                            <td className="is-num">
                              {isEditing ? (
                                <input
                                  type="number"
                                  step="0.01"
                                  className="s360-inline-input"
                                  value={editOfferPrice}
                                  onChange={(e) => setEditOfferPrice(e.target.value)}
                                />
                              ) : (
                                <span className="s360-table-primary">{fmtBRL(offer.price)}</span>
                              )}
                            </td>
                            <td className="is-num">{fmtBRL(econ.netSellerAmount)}</td>
                            <td className="is-num">
                              {isEditing ? (
                                <input
                                  type="number"
                                  className="s360-inline-input"
                                  style={{ width: 64 }}
                                  value={editOfferStock}
                                  onChange={(e) => setEditOfferStock(e.target.value)}
                                />
                              ) : (
                                <span>{offer.stock} un.</span>
                              )}
                            </td>
                            <td>
                              {isEditing ? (
                                <select
                                  className="s360-inline-input"
                                  style={{ width: 108, textAlign: 'left' }}
                                  value={editOfferListing}
                                  onChange={(e) => setEditOfferListing(e.target.value as 'classic' | 'premium')}
                                >
                                  <option value="classic">Clássico</option>
                                  <option value="premium">Premium</option>
                                </select>
                              ) : offer.listingType === 'premium' ? (
                                'Premium'
                              ) : (
                                'Clássico'
                              )}
                            </td>
                            <td>
                              <span
                                className={`s360-badge ${
                                  offer.status === 'active' ? 's360-badge--success' : 's360-badge--warning'
                                }`}
                              >
                                {offer.status === 'active'
                                  ? 'Ativa'
                                  : offer.status === 'paused'
                                  ? 'Pausada'
                                  : 'Em revisão'}
                              </span>
                            </td>
                            <td>
                              <div className="s360-card-actions">
                                {isEditing ? (
                                  <>
                                    <button
                                      type="button"
                                      className="s360-btn s360-btn--primary s360-btn--sm"
                                      onClick={() => saveEditOffer(offer)}
                                    >
                                      Salvar
                                    </button>
                                    <button
                                      type="button"
                                      className="s360-btn s360-btn--secondary s360-btn--sm"
                                      onClick={() => setEditingOfferId(null)}
                                    >
                                      Cancelar
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      className="s360-btn s360-btn--secondary s360-btn--sm"
                                      onClick={() => startEditOffer(offer)}
                                    >
                                      <Pencil size={12} /> Editar
                                    </button>
                                    <button
                                      type="button"
                                      className="s360-btn s360-btn--secondary s360-btn--sm"
                                      onClick={() => handleToggleOfferStatus(offer)}
                                    >
                                      {offer.status === 'active' ? (
                                        <>
                                          <PauseCircle size={12} /> Pausar
                                        </>
                                      ) : (
                                        <>
                                          <PlayCircle size={12} /> Ativar
                                        </>
                                      )}
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* ── ABA: PEDIDOS & PÓS-VENDA ── */}
          {activeTab === 'pedidos' && (
            <section className="s360-card s360-card--flush">
              <div className="s360-card-head">
                <div>
                  <h2 className="s360-title">Pedidos e pós-venda</h2>
                </div>
                <div className="s360-card-actions">
                  <Link to="/hub/marketplace/pedidos" className="s360-btn s360-btn--secondary s360-btn--sm">
                    Central de pedidos <ArrowUpRight size={13} />
                  </Link>
                </div>
              </div>

              <div className="s360-toolbar">
                <div className="s360-pills">
                  <button
                    type="button"
                    className={`s360-pill ${orderFilter === 'all' ? 'active' : ''}`}
                    onClick={() => setOrderFilter('all')}
                  >
                    Todos ({orders.length})
                  </button>
                  <button
                    type="button"
                    className={`s360-pill ${orderFilter === 'pending_ship' ? 'active' : ''}`}
                    onClick={() => setOrderFilter('pending_ship')}
                  >
                    A enviar ({kpis.pendingShip})
                  </button>
                  <button
                    type="button"
                    className={`s360-pill ${orderFilter === 'in_transit' ? 'active' : ''}`}
                    onClick={() => setOrderFilter('in_transit')}
                  >
                    Em trânsito
                  </button>
                  <button
                    type="button"
                    className={`s360-pill ${orderFilter === 'delivered' ? 'active' : ''}`}
                    onClick={() => setOrderFilter('delivered')}
                  >
                    Entregues
                  </button>
                  <button
                    type="button"
                    className={`s360-pill ${orderFilter === 'cancelled' ? 'active' : ''}`}
                    onClick={() => setOrderFilter('cancelled')}
                  >
                    Cancelados ({kpis.cancelledOrRefunded})
                  </button>
                </div>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="s360-empty">
                  <div className="s360-empty-icon">
                    <ShoppingBag size={18} />
                  </div>
                  <h3 className="s360-empty-title">Nenhum pedido neste filtro</h3>
                  <p className="s360-empty-desc">Os pedidos deste vendedor aparecerão aqui.</p>
                  <Link to="/hub/marketplace/pedidos" className="s360-btn s360-btn--secondary">
                    Abrir central de pedidos
                  </Link>
                </div>
              ) : (
                <div className="s360-table-wrap">
                  <table className="s360-table">
                    <thead>
                      <tr>
                        <th>Pedido</th>
                        <th>Comprador</th>
                        <th>Itens</th>
                        <th className="is-num">Total</th>
                        <th className="is-num">Líquido</th>
                        <th>Rastreio</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredOrders.map((order) => {
                        const oMeta = ORDER_STATUS_META[order.status] || {
                          label: order.status,
                          badgeCls: 's360-badge--neutral',
                        }
                        const firstItem = order.items[0]
                        return (
                          <tr key={order.id}>
                            <td>
                              <div className="s360-table-primary">{order.order_number}</div>
                              <div className="s360-table-sub">{fmtDateTime(order.created_at)}</div>
                            </td>
                            <td>
                              <div className="s360-table-primary">{order.buyer_name}</div>
                              <div className="s360-table-sub">
                                {order.shipping_address.city}/{order.shipping_address.state}
                              </div>
                            </td>
                            <td>
                              <div className="s360-table-primary">
                                {firstItem ? firstItem.title : 'Item'}
                              </div>
                              <div className="s360-table-sub">
                                {order.items.length} item(ns) · Prazo {order.deadline}
                              </div>
                            </td>
                            <td className="is-num">{fmtBRL(order.total)}</td>
                            <td className="is-num">{fmtBRL(order.net_amount)}</td>
                            <td>
                              {order.tracking_code ? (
                                <span className="s360-code">{order.tracking_code}</span>
                              ) : (
                                <span className="s360-table-sub">Aguardando etiqueta</span>
                              )}
                            </td>
                            <td>
                              <span className={`s360-badge ${oMeta.badgeCls}`}>{oMeta.label}</span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* ── ABA: FINANCEIRO ── */}
          {activeTab === 'financeiro' && (
            <>
              <section className="s360-metrics-grid" aria-label="Saldos financeiros do vendedor">
                <div className="s360-metric-card">
                  <span className="s360-metric-label">
                    Disponível
                    <InfoPopover
                      text={`Pronto para repasse via Pix${seller.payoutPixKey ? ` (${seller.payoutPixKey})` : ''}.`}
                    />
                  </span>
                  <strong className="s360-metric-value">{fmtBRL(ledger?.available_balance ?? 0)}</strong>
                </div>
                <div className="s360-metric-card">
                  <span className="s360-metric-label">
                    A liberar
                    <InfoPopover text={`Prazo de liberação: D+${seller.releaseDaysAfterDelivery} após a confirmação de entrega.`} />
                  </span>
                  <strong className="s360-metric-value">{fmtBRL(ledger?.to_release_balance ?? 0)}</strong>
                </div>
                <div className="s360-metric-card">
                  <span className="s360-metric-label">
                    {(ledger?.withheld_balance ?? 0) > 0 && <span className="s360-dot s360-dot--warning" />}
                    Retido
                    <InfoPopover text="Valores temporariamente retidos por mediações, devoluções ou verificações." />
                  </span>
                  <strong className="s360-metric-value">{fmtBRL(ledger?.withheld_balance ?? 0)}</strong>
                </div>
                <div className="s360-metric-card">
                  <span className="s360-metric-label">
                    Total transferido
                    <InfoPopover text="Histórico acumulado de repasses já transferidos ao vendedor." />
                  </span>
                  <strong className="s360-metric-value">{fmtBRL(ledger?.transferred_balance ?? 0)}</strong>
                </div>
              </section>

              <section className="s360-card">
                <div className="s360-card-head">
                  <div>
                    <h2 className="s360-title">Comissões, prazo e Split Mercado Pago</h2>
                  </div>
                  <div className="s360-card-actions">
                    {!editingFinanceiro ? (
                      <button
                        type="button"
                        className="s360-btn s360-btn--secondary"
                        onClick={() => setEditingFinanceiro(true)}
                      >
                        <Pencil size={14} /> Editar regras
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="s360-btn s360-btn--secondary"
                          onClick={() => {
                            setDraft({ ...seller })
                            setEditingFinanceiro(false)
                          }}
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          className="s360-btn s360-btn--primary"
                          onClick={() =>
                            handleSaveSeller(undefined, 'financeiro', 'Regras financeiras e split atualizados')
                          }
                        >
                          <Save size={14} /> Salvar regras
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="s360-form-grid">
                  <div className="s360-field">
                    <label>Chave Pix para repasse</label>
                    <input
                      disabled={!editingFinanceiro}
                      value={draft.payoutPixKey}
                      onChange={(e) => setDraft({ ...draft, payoutPixKey: e.target.value })}
                    />
                  </div>
                  <div className="s360-field">
                    <label>Comissão Clássico (%)</label>
                    <input
                      type="number"
                      disabled={!editingFinanceiro}
                      value={draft.classicCommissionPct}
                      onChange={(e) => setDraft({ ...draft, classicCommissionPct: Number(e.target.value) })}
                    />
                  </div>
                  <div className="s360-field">
                    <label>Comissão Premium (%)</label>
                    <input
                      type="number"
                      disabled={!editingFinanceiro}
                      value={draft.premiumCommissionPct}
                      onChange={(e) => setDraft({ ...draft, premiumCommissionPct: Number(e.target.value) })}
                    />
                  </div>
                  <div className="s360-field">
                    <label>Prazo de liberação (dias após entrega)</label>
                    <input
                      type="number"
                      disabled={!editingFinanceiro}
                      value={draft.releaseDaysAfterDelivery}
                      onChange={(e) => setDraft({ ...draft, releaseDaysAfterDelivery: Number(e.target.value) })}
                    />
                  </div>
                  <div className="s360-field">
                    <label>Split Mercado Pago</label>
                    <select
                      disabled={!editingFinanceiro}
                      value={draft.mpSplitConnected ? 'yes' : 'no'}
                      onChange={(e) => setDraft({ ...draft, mpSplitConnected: e.target.value === 'yes' })}
                    >
                      <option value="yes">Conectado</option>
                      <option value="no">Pendente</option>
                    </select>
                  </div>
                </div>
              </section>

              <section className="s360-card s360-card--flush">
                <div className="s360-card-head">
                  <div>
                    <h2 className="s360-title">Últimos lançamentos no ledger</h2>
                  </div>
                </div>
                {!ledger || ledger.transactions.length === 0 ? (
                  <div className="s360-empty">
                    <div className="s360-empty-icon">
                      <DollarSign size={18} />
                    </div>
                    <h3 className="s360-empty-title">Sem movimentações registradas</h3>
                    <p className="s360-empty-desc">Vendas, comissões e repasses aparecerão aqui.</p>
                  </div>
                ) : (
                  <div className="s360-table-wrap">
                    <table className="s360-table">
                      <thead>
                        <tr>
                          <th>Data</th>
                          <th>Descrição</th>
                          <th>Tipo</th>
                          <th className="is-num">Valor</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ledger.transactions.slice(0, 10).map((tx) => (
                          <tr key={tx.id}>
                            <td>{fmtDateTime(tx.date)}</td>
                            <td className="s360-table-primary">{tx.description}</td>
                            <td>
                              <span className="s360-badge s360-badge--neutral">{tx.type}</span>
                            </td>
                            <td className="is-num">{fmtBRL(tx.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}

          {/* ── ABA: LOGÍSTICA & FISCAL ── */}
          {activeTab === 'logistica' && (
            <section className="s360-card">
              <div className="s360-card-head">
                <div>
                  <h2 className="s360-title">Logística e dados fiscais</h2>
                </div>
                <div className="s360-card-actions">
                  <a
                    href={dropOffInfo.mapUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="s360-btn s360-btn--secondary s360-btn--sm"
                  >
                    Mapa de postagem <ExternalLink size={13} />
                  </a>
                  <button
                    type="button"
                    className="s360-btn s360-btn--secondary s360-btn--sm"
                    onClick={() => {
                      setEditingCadastro(true)
                      setActiveTab('cadastro')
                    }}
                  >
                    Editar endereço
                  </button>
                </div>
              </div>

              <div className="s360-kv-grid">
                <div className="s360-kv-item">
                  <span className="s360-kv-label">Endereço de coleta e devolução</span>
                  <span className="s360-kv-value">{fullAddress}</span>
                </div>
                <div className="s360-kv-item">
                  <span className="s360-kv-label">Redes de postagem ({dropOffInfo.provider})</span>
                  <span className="s360-kv-value">{dropOffInfo.networks.join(' · ')}</span>
                </div>
                <div className="s360-kv-item">
                  <span className="s360-kv-label">Logística reversa</span>
                  <span className="s360-kv-value">
                    Janela de {reverseInfo.returnWindowDays} dias (CDC). {reverseInfo.instructions}
                  </span>
                </div>
                <div className="s360-kv-item">
                  <span className="s360-kv-label">Regime tributário e IE</span>
                  <span className="s360-kv-value">
                    {seller.taxRegime || 'Não informado'} · IE {seller.stateRegistration || 'Não informada'}
                  </span>
                </div>
              </div>
            </section>
          )}

          {/* ── ABA: INTEGRAÇÕES & USUÁRIOS ── */}
          {activeTab === 'integracoes' && (
            <section className="s360-card">
              <div className="s360-card-head">
                <div>
                  <h2 className="s360-title">Integrações e contato principal</h2>
                </div>
                <div className="s360-card-actions">
                  <Link to="/hub/marketplace/governanca" className="s360-btn s360-btn--secondary s360-btn--sm">
                    Governança <ArrowUpRight size={13} />
                  </Link>
                </div>
              </div>

              <div className="s360-kv-grid">
                <div className="s360-kv-item">
                  <span className="s360-kv-label">Business ID vinculado</span>
                  <span className="s360-kv-value">
                    <span className="s360-code">{seller.businessId}</span>
                  </span>
                </div>
                <div className="s360-kv-item">
                  <span className="s360-kv-label">Sincronização de catálogo</span>
                  <span className="s360-kv-value">Ativa com Catálogo Unificado (Site e HUB)</span>
                </div>
                <div className="s360-kv-item">
                  <span className="s360-kv-label">Contato operacional</span>
                  <span className="s360-kv-value">{seller.email} · {seller.phone}</span>
                </div>
                <div className="s360-kv-item">
                  <span className="s360-kv-label">Última atualização</span>
                  <span className="s360-kv-value">
                    {fmtDateTime(seller.updatedAt)}{seller.updatedBy ? ` por ${seller.updatedBy}` : ''}
                  </span>
                </div>
              </div>
            </section>
          )}

          {/* ── ABA: CHAMADOS & SUPORTE (BIDIRECIONAL) ── */}
          {activeTab === 'chamados' && (
            <>
              <section className="s360-card s360-card--flush">
                <div className="s360-card-head">
                  <div>
                    <h2 className="s360-title">Chamados do vendedor ({supportTickets.length})</h2>
                  </div>
                  <div className="s360-card-actions">
                    <button
                      type="button"
                      className="s360-btn s360-btn--secondary s360-btn--sm"
                      onClick={() => void handleRefreshTickets()}
                      disabled={loadingTickets}
                    >
                      <RefreshCw size={13} /> Atualizar
                    </button>
                  </div>
                </div>

                <div className="s360-toolbar">
                  <div className="s360-pills">
                    {(
                      [
                        { key: 'all', label: `Todos (${supportTickets.length})` },
                        { key: 'open', label: 'Abertos' },
                        { key: 'in_progress', label: 'Em andamento' },
                        { key: 'resolved', label: 'Resolvidos' },
                        { key: 'closed', label: 'Encerrados' },
                      ] as { key: TicketFilter; label: string }[]
                    ).map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        className={`s360-pill ${ticketFilter === item.key ? 'active' : ''}`}
                        onClick={() => setTicketFilter(item.key)}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredTickets.length === 0 ? (
                  <div className="s360-empty">
                    <div className="s360-empty-icon">
                      <MessageSquare size={18} />
                    </div>
                    <h3 className="s360-empty-title">
                      {supportTickets.length === 0 ? 'Nenhum chamado registrado' : 'Nenhum chamado neste filtro'}
                    </h3>
                    <p className="s360-empty-desc">Chamados abertos pelo vendedor aparecerão aqui.</p>
                  </div>
                ) : (
                  <div className="s360-table-wrap">
                    <table className="s360-table">
                      <thead>
                        <tr>
                          <th>Protocolo</th>
                          <th>Assunto</th>
                          <th>Categoria</th>
                          <th>Prioridade</th>
                          <th>Mensagens</th>
                          <th>Atualizado</th>
                          <th>Status</th>
                          <th>Ação</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredTickets.map((ticket) => {
                          const st = TICKET_STATUS_META[ticket.status] || TICKET_STATUS_META.open
                          const isActive = selectedTicketId === ticket.id
                          return (
                            <tr
                              key={ticket.id}
                              className={`s360-ticket-row ${isActive ? 'is-active' : ''}`}
                              onClick={() => setSelectedTicketId(isActive ? null : ticket.id)}
                            >
                              <td><span className="s360-code">{ticket.id.slice(0, 12)}</span></td>
                              <td className="s360-table-primary">{ticket.subject}</td>
                              <td><span className="s360-badge s360-badge--neutral">{ticket.category}</span></td>
                              <td>{TICKET_PRIORITY_LABELS[ticket.priority] || ticket.priority}</td>
                              <td>{ticket.messages.length}</td>
                              <td style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(ticket.updatedAt)}</td>
                              <td>
                                <span className={`s360-badge ${st.badgeCls}`}>{st.label}</span>
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className="s360-btn s360-btn--secondary s360-btn--sm"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setSelectedTicketId(isActive ? null : ticket.id)
                                  }}
                                >
                                  {isActive ? 'Ocultar' : 'Abrir'}
                                </button>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {selectedTicket && (
                <section className="s360-card s360-ticket-thread">
                  <div className="s360-card-head">
                    <div>
                      <h2 className="s360-title">{selectedTicket.subject}</h2>
                      <div className="s360-ticket-meta">
                        <span className="s360-code">{selectedTicket.id.slice(0, 12)}</span>
                        <span
                          className={`s360-badge ${(TICKET_STATUS_META[selectedTicket.status] || TICKET_STATUS_META.open).badgeCls}`}
                        >
                          {(TICKET_STATUS_META[selectedTicket.status] || TICKET_STATUS_META.open).label}
                        </span>
                        <span>Categoria: {selectedTicket.category}</span>
                        <span>Prioridade: {TICKET_PRIORITY_LABELS[selectedTicket.priority] || selectedTicket.priority}</span>
                        <span>Aberto em {fmtDateTime(selectedTicket.createdAt)}</span>
                      </div>
                    </div>
                    <div className="s360-card-actions">
                      <select
                        aria-label="Alterar status do chamado"
                        className="s360-ticket-status-select"
                        value={selectedTicket.status}
                        disabled={updatingTicketStatus}
                        onChange={(e) =>
                          void handleUpdateTicketStatus(
                            selectedTicket.id,
                            e.target.value as SupportTicketStatus
                          )
                        }
                      >
                        <option value="open">Aberto</option>
                        <option value="in_progress">Em andamento</option>
                        <option value="resolved">Resolvido</option>
                        <option value="closed">Encerrado</option>
                      </select>
                      <button
                        type="button"
                        className="s360-btn s360-btn--secondary s360-btn--sm"
                        onClick={() => setSelectedTicketId(null)}
                      >
                        <X size={13} /> Fechar
                      </button>
                    </div>
                  </div>

                  <div className="s360-ticket-messages">
                    {selectedTicket.messages.length === 0 ? (
                      <p className="s360-subtitle">Nenhuma mensagem registrada neste chamado.</p>
                    ) : (
                      selectedTicket.messages.map((msg) => {
                        const isHub = msg.authorRole === 'hub' || msg.authorRole === 'admin'
                        return (
                          <div
                            key={msg.id}
                            className={`s360-ticket-msg ${isHub ? 's360-ticket-msg--hub' : 's360-ticket-msg--seller'}`}
                          >
                            <div className="s360-ticket-msg-head">
                              <span className="s360-ticket-msg-author">
                                {isHub ? `${msg.authorName} · HUB` : `${msg.authorName} · Vendedor`}
                              </span>
                              <span>{fmtDateTime(msg.createdAt)}</span>
                            </div>
                            <p className="s360-ticket-msg-body">{msg.message}</p>
                          </div>
                        )
                      })
                    )}
                  </div>

                  <div className="s360-ticket-composer">
                    <textarea
                      className="s360-ticket-textarea"
                      placeholder="Escreva uma resposta para o vendedor…"
                      value={ticketReplyText}
                      onChange={(e) => setTicketReplyText(e.target.value)}
                    />
                    <div className="s360-ticket-composer-foot">
                      <span className="s360-subtitle">Responder altera o status para Em andamento.</span>
                      <button
                        type="button"
                        className="s360-btn s360-btn--primary s360-btn--sm"
                        disabled={!ticketReplyText.trim() || sendingTicketReply}
                        onClick={() => void handleReplyTicket()}
                      >
                        <Send size={13} />
                        {sendingTicketReply ? 'Enviando…' : 'Enviar resposta'}
                      </button>
                    </div>
                  </div>
                </section>
              )}
            </>
          )}

          {/* ── ABA: AUDITORIA ── */}
          {activeTab === 'auditoria' && (
            <section className="s360-card s360-card--flush">
              <div className="s360-card-head">
                <div>
                  <h2 className="s360-title">Trilha de auditoria</h2>
                </div>
              </div>

              <div className="s360-toolbar">
                <div className="s360-pills">
                  {(['all', 'status', 'cadastro', 'financeiro', 'oferta', 'suporte'] as AuditFilter[]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`s360-pill ${auditFilter === cat ? 'active' : ''}`}
                      onClick={() => setAuditFilter(cat)}
                    >
                      {cat === 'all' ? `Todos (${auditLogs.length})` : cat}
                    </button>
                  ))}
                </div>
              </div>

              {filteredAuditLogs.length === 0 ? (
                <div className="s360-empty">
                  <div className="s360-empty-icon">
                    <History size={18} />
                  </div>
                  <h3 className="s360-empty-title">Nenhum evento nesta categoria</h3>
                  <p className="s360-empty-desc">Alterações administrativas e sessões de suporte ficam registradas aqui.</p>
                </div>
              ) : (
                <div className="s360-table-wrap">
                  <table className="s360-table">
                    <thead>
                      <tr>
                        <th>Data e hora</th>
                        <th>Autor</th>
                        <th>Categoria</th>
                        <th>Ação</th>
                        <th>Detalhes e motivo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAuditLogs.map((log) => (
                        <tr key={log.id}>
                          <td style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(log.createdAt)}</td>
                          <td className="s360-table-primary">{log.actor}</td>
                          <td>
                            <span className="s360-badge s360-badge--neutral">{log.category}</span>
                          </td>
                          <td className="s360-table-primary">{log.action}</td>
                          <td>
                            <div>{log.details}</div>
                            {log.reason && (
                              <div className="s360-table-sub">Motivo: {log.reason}</div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* ── FLUXO IMERSIVO: OPERAR COMO SUPORTE ── */}
      {supportFlowOpen && (
        <div className="s360-immersive-overlay" role="dialog" aria-modal="true" aria-label="Operar como suporte">
          <div className="s360-immersive-topbar">
            <button
              type="button"
              className="s360-btn s360-btn--secondary s360-btn--sm"
              onClick={() => setSupportFlowOpen(false)}
            >
              <ArrowLeft size={14} /> Voltar
            </button>
            <button
              type="button"
              className="s360-btn s360-btn--secondary s360-btn--sm"
              onClick={() => setSupportFlowOpen(false)}
              aria-label="Fechar"
            >
              <X size={14} />
            </button>
          </div>
          <div className="s360-immersive-body">
            <div className="s360-immersive-box">
              <div>
                <h2 className="s360-immersive-title">Por que você vai operar como suporte?</h2>
                <p className="s360-immersive-sub">
                  As ações na conta de {seller.tradeName} serão vinculadas a este motivo na auditoria.
                </p>
              </div>
              <div className="s360-field">
                <label>Motivo ou número do chamado</label>
                <input
                  autoFocus
                  placeholder="Ex: Ajuste de estoque solicitado no chamado #4821"
                  value={supportReason}
                  onChange={(e) => setSupportReason(e.target.value)}
                />
              </div>
              <div className="s360-immersive-actions">
                <button
                  type="button"
                  className="s360-btn s360-btn--secondary"
                  onClick={() => setSupportFlowOpen(false)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="s360-btn s360-btn--primary"
                  disabled={!supportReason.trim()}
                  onClick={handleStartSupport}
                >
                  Iniciar sessão auditada
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── FLUXO IMERSIVO: ALTERAR STATUS (APROVAR / SUSPENDER) ── */}
      {statusFlowTarget && (
        <div className="s360-immersive-overlay" role="dialog" aria-modal="true" aria-label="Alterar status do vendedor">
          <div className="s360-immersive-topbar">
            <button
              type="button"
              className="s360-btn s360-btn--secondary s360-btn--sm"
              onClick={() => setStatusFlowTarget(null)}
            >
              <ArrowLeft size={14} /> Voltar
            </button>
            <button
              type="button"
              className="s360-btn s360-btn--secondary s360-btn--sm"
              onClick={() => setStatusFlowTarget(null)}
              aria-label="Fechar"
            >
              <X size={14} />
            </button>
          </div>
          <div className="s360-immersive-body">
            <div className="s360-immersive-box">
              <div>
                <h2 className="s360-immersive-title">
                  {statusFlowTarget === 'suspended'
                    ? `Suspender ${seller.tradeName}?`
                    : `Aprovar e ativar ${seller.tradeName}?`}
                </h2>
                <p className="s360-immersive-sub">
                  {statusFlowTarget === 'suspended'
                    ? 'As ofertas deixarão de aparecer no site até nova reativação.'
                    : 'O vendedor poderá publicar ofertas e receber pedidos imediatamente.'}
                </p>
              </div>
              <div className="s360-field">
                <label>Motivo da decisão</label>
                <input
                  autoFocus
                  placeholder={
                    statusFlowTarget === 'suspended'
                      ? 'Ex: Divergência fiscal ou atrasos recorrentes de envio'
                      : 'Ex: Documentação e dados bancários validados'
                  }
                  value={statusFlowReason}
                  onChange={(e) => setStatusFlowReason(e.target.value)}
                />
              </div>
              <div className="s360-immersive-actions">
                <button
                  type="button"
                  className="s360-btn s360-btn--secondary"
                  onClick={() => setStatusFlowTarget(null)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className={`s360-btn ${statusFlowTarget === 'suspended' ? 's360-btn--danger' : 's360-btn--primary'}`}
                  disabled={!statusFlowReason.trim()}
                  onClick={() =>
                    handleSaveSeller(
                      statusFlowTarget,
                      'status',
                      `Status alterado para ${STATUS_META[statusFlowTarget].label}`,
                      statusFlowReason.trim()
                    )
                  }
                >
                  {statusFlowTarget === 'suspended' ? 'Confirmar suspensão' : 'Confirmar aprovação'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── FLUXO IMERSIVO: VINCULAR PRODUTO DO CATÁLOGO MESTRE ── */}
      {offerFlowOpen && (
        <div className="s360-immersive-overlay" role="dialog" aria-modal="true" aria-label="Vincular produto do Catálogo Mestre">
          <div className="s360-immersive-topbar">
            <button
              type="button"
              className="s360-btn s360-btn--secondary s360-btn--sm"
              onClick={() => {
                if (offerFlowStage === 'product') setOfferFlowOpen(false)
                else if (offerFlowStage === 'pricing') setOfferFlowStage('product')
                else setOfferFlowStage('pricing')
              }}
            >
              <ArrowLeft size={14} /> Voltar
            </button>
            <button
              type="button"
              className="s360-btn s360-btn--secondary s360-btn--sm"
              onClick={() => setOfferFlowOpen(false)}
              aria-label="Fechar"
            >
              <X size={14} />
            </button>
          </div>
          <div className="s360-immersive-body">
            <div className="s360-immersive-box">
              {offerFlowStage === 'product' && (
                <>
                  <div>
                    <h2 className="s360-immersive-title">Qual produto do Catálogo Mestre deseja vincular?</h2>
                  </div>
                  <div className="s360-immersive-options">
                    {masterCatalog.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={`s360-option-card ${selectedMasterId === item.id ? 'selected' : ''}`}
                        onClick={() => setSelectedMasterId(item.id)}
                      >
                        <div>
                          <div className="s360-table-primary">{item.title}</div>
                          <div className="s360-table-sub">
                            EAN {item.ean} · {item.brand} · {item.category}
                          </div>
                        </div>
                        <span className="s360-code">{item.skuBase}</span>
                      </button>
                    ))}
                  </div>
                  <div className="s360-immersive-actions">
                    <button
                      type="button"
                      className="s360-btn s360-btn--primary"
                      disabled={!selectedMasterId}
                      onClick={() => setOfferFlowStage('pricing')}
                    >
                      Continuar
                    </button>
                  </div>
                </>
              )}

              {offerFlowStage === 'pricing' && (
                <>
                  <div>
                    <h2 className="s360-immersive-title">Defina preço, estoque e modalidade</h2>
                    <p className="s360-immersive-sub">{selectedMaster?.title}</p>
                  </div>
                  <div className="s360-form-grid">
                    <div className="s360-field">
                      <label>SKU do vendedor (opcional)</label>
                      <input
                        placeholder="Gerado automaticamente se vazio"
                        value={newOfferSku}
                        onChange={(e) => setNewOfferSku(e.target.value)}
                      />
                    </div>
                    <div className="s360-field">
                      <label>Preço de venda (R$)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={newOfferPrice}
                        onChange={(e) => setNewOfferPrice(e.target.value)}
                      />
                    </div>
                    <div className="s360-field">
                      <label>Estoque inicial</label>
                      <input
                        type="number"
                        value={newOfferStock}
                        onChange={(e) => setNewOfferStock(e.target.value)}
                      />
                    </div>
                    <div className="s360-field">
                      <label>Prazo de expedição (dias)</label>
                      <input
                        type="number"
                        value={newOfferHandling}
                        onChange={(e) => setNewOfferHandling(e.target.value)}
                      />
                    </div>
                    <div className="s360-field">
                      <label>Modalidade</label>
                      <select
                        value={newOfferListing}
                        onChange={(e) => setNewOfferListing(e.target.value as 'classic' | 'premium')}
                      >
                        <option value="classic">Clássico ({seller.classicCommissionPct}%)</option>
                        <option value="premium">Premium ({seller.premiumCommissionPct}%)</option>
                      </select>
                    </div>
                  </div>
                  <div className="s360-immersive-summary">
                    <div className="s360-immersive-summary-row">
                      <span>Comissão estimada ({Math.round(offerPreviewEconomics.commissionRate * 100)}%)</span>
                      <strong>{fmtBRL(offerPreviewEconomics.commissionAmount)}</strong>
                    </div>
                    <div className="s360-immersive-summary-row">
                      <span>Valor líquido ao vendedor</span>
                      <strong>{fmtBRL(offerPreviewEconomics.netSellerAmount)}</strong>
                    </div>
                  </div>
                  <div className="s360-immersive-actions">
                    <button
                      type="button"
                      className="s360-btn s360-btn--primary"
                      disabled={!(Number(newOfferPrice) > 0)}
                      onClick={() => setOfferFlowStage('confirm')}
                    >
                      Revisar publicação
                    </button>
                  </div>
                </>
              )}

              {offerFlowStage === 'confirm' && (
                <>
                  <div>
                    <h2 className="s360-immersive-title">Tudo pronto para publicar a oferta?</h2>
                  </div>
                  <div className="s360-immersive-summary">
                    <div className="s360-immersive-summary-row">
                      <span>Produto</span>
                      <strong>{selectedMaster?.title}</strong>
                    </div>
                    <div className="s360-immersive-summary-row">
                      <span>Preço de venda</span>
                      <strong>{fmtBRL(Number(newOfferPrice) || 0)}</strong>
                    </div>
                    <div className="s360-immersive-summary-row">
                      <span>Estoque</span>
                      <strong>{newOfferStock} un.</strong>
                    </div>
                    <div className="s360-immersive-summary-row">
                      <span>Modalidade</span>
                      <strong>{newOfferListing === 'premium' ? 'Premium' : 'Clássico'}</strong>
                    </div>
                    <div className="s360-immersive-summary-row">
                      <span>Líquido estimado</span>
                      <strong>{fmtBRL(offerPreviewEconomics.netSellerAmount)}</strong>
                    </div>
                  </div>
                  <div className="s360-immersive-actions">
                    <button
                      type="button"
                      className="s360-btn s360-btn--primary"
                      onClick={handleCreateOffer}
                    >
                      Publicar oferta
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
