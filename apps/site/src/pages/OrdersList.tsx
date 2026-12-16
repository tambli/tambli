import { Editable } from '../components/page-widgets/PageWidgets'
/* ==========================================================================
   TEKNIX SITE — HISTÓRICO DE PEDIDOS OFICIAL (1:1 PADRÃO APPLE STORE)
   Referência de design: Identidade Oficial TEKNIX / Apple Store
   Integrado a auth, Supabase orders, tracking, NF-e e CartContext
   ========================================================================== */

import { useState, useEffect, useMemo } from 'react'
import { Link, useNavigate, Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { getOrdersByUserId, type Order as DbOrder } from '../services/customer'
import { marketplaceCoreService } from '@tambli/core'
import TambliLoader from '../components/TambliLoader'
import OrderReturnModal from '../components/OrderReturnModal'
import {
  Package,
  Truck,
  CheckCircle2,
  Clock,
  ChevronDown,
  ChevronUp,
  Search,
  Copy,
  Check,
  FileText,
  HelpCircle,
  ShoppingBag,
  ExternalLink,
  MapPin,
  CreditCard,
  X,
  User,
  Heart,
  CirclePlay,
  ArrowRight,
  MessageSquare
} from 'lucide-react'
import './OrdersList.css'

interface OrderItemDisplay {
  id: string
  title: string
  sku: string
  price: number
  quantity: number
  img: string
  link: string
}

interface OrderDisplay {
  id: string
  orderNumber: string
  date: string
  timestamp: number
  status: 'pending' | 'delivered' | 'in_transit' | 'preparing' | 'canceled'
  statusLabel: string
  statusMessage: string
  progressStep: number // 1: recebido, 2: pago/preparando, 3: em transporte, 4: entregue
  trackingCode?: string
  trackingUrl?: string
  nfeKey?: string
  carrierName?: string
  shippingAddress: {
    name: string
    street: string
    number: string
    neighborhood: string
    city: string
    state: string
    cep: string
  }
  payment: {
    method: string
    subtotal: number
    shipping: number
    discount: number
    total: number
  }
  items: OrderItemDisplay[]
}


function formatCurrency(val: number) {
  return val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export default function OrdersList() {
  const { user, loading: authLoading } = useAuth()
  const navigate = useNavigate()

  const [orders, setOrders] = useState<OrderDisplay[]>([])
  const [loading, setLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<'all' | 'in_transit' | 'delivered' | 'canceled'>('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [expandedOrders, setExpandedOrders] = useState<Record<string, boolean>>({})
  const [openOrderCardId, setOpenOrderCardId] = useState<string | null>(null)

  // Modais de Nota Fiscal e Suporte
  const [activeNfeKey, setActiveNfeKey] = useState<string | null>(null)
  const [showHelpModal, setShowHelpModal] = useState<OrderDisplay | null>(null)
  const [returnOrderModal, setReturnOrderModal] = useState<OrderDisplay | null>(null)
  const [copiedKey, setCopiedKey] = useState(false)
  const [copiedTracking, setCopiedTracking] = useState<string | null>(null)

function mapSellerOrderToDisplay(so: any): OrderDisplay {
  const rawStatus = (so.status || 'preparing').toLowerCase()
  let status: OrderDisplay['status'] = 'preparing'
  let statusLabel = 'Em Preparação'
  let statusMessage = 'Vendedor preparando o pacote para despacho.'
  let progressStep = 2

  if (rawStatus === 'delivered') {
    status = 'delivered'
    statusLabel = 'Entregue'
    statusMessage = 'Entrega realizada com sucesso.'
    progressStep = 4
  } else if (rawStatus === 'shipped') {
    status = 'in_transit'
    statusLabel = 'A caminho'
    statusMessage = 'Pacote despachado e em trânsito com a transportadora.'
    progressStep = 3
  } else if (rawStatus === 'ready_to_ship') {
    status = 'preparing'
    statusLabel = 'Etiqueta Emitida'
    statusMessage = 'Etiqueta de postagem emitida pelo vendedor. Aguardando coleta.'
    progressStep = 2
  } else if (rawStatus === 'cancelled' || rawStatus === 'refunded') {
    status = 'canceled'
    statusLabel = 'Cancelado'
    statusMessage = 'Pedido cancelado.'
    progressStep = 1
  }

  return {
    id: so.order_number || so.id,
    orderNumber: so.order_number || so.id,
    date: new Date(so.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }),
    timestamp: new Date(so.created_at).getTime(),
    status,
    statusLabel,
    statusMessage,
    progressStep,
    trackingCode: so.tracking_code || undefined,
    trackingUrl: so.tracking_code ? `https://rastreamento.correios.com.br` : undefined,
    carrierName: so.shipping_method,
    shippingAddress: {
      name: so.buyer_name || 'Comprador',
      street: so.shipping_address?.street || '',
      number: so.shipping_address?.number || '',
      neighborhood: so.shipping_address?.neighborhood || '',
      city: so.shipping_address?.city || '',
      state: so.shipping_address?.state || '',
      cep: so.shipping_address?.zip_code || '',
    },
    payment: {
      method: so.payment_method === 'pix' ? 'Pix' : 'Cartão de Crédito',
      subtotal: so.subtotal,
      shipping: so.shipping_cost,
      discount: 0,
      total: so.total,
    },
    items: (so.items || []).map((it: any, idx: number) => ({
      id: it.product_id || `it-${idx}`,
      title: it.title,
      sku: it.sku,
      price: it.unit_price,
      quantity: it.quantity,
      img: it.image || 'https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=600&q=80',
      link: `/${it.sku || it.product_id}`,
    })),
  }
}

  // Carrega pedidos reais do usuário do Supabase e do Marketplace
  useEffect(() => {
    let isMounted = true
    setLoading(true)

    const loadOrders = async () => {
      let dbMapped: OrderDisplay[] = []
      if (user) {
        try {
          const dbOrders = await getOrdersByUserId(user.id)
          if (dbOrders && dbOrders.length > 0) {
            dbMapped = dbOrders.map((o) => {
              const rawStatus = (o.status || 'pending').toLowerCase()
              let status: OrderDisplay['status'] = 'preparing'
              let statusLabel = 'Processando'
              let statusMessage = 'Aguardando confirmação do pedido.'
              let progressStep = 1
              if (['paid', 'preparing', 'processing'].includes(rawStatus)) {
                statusMessage = 'Seu pedido está sendo preparado para envio.'
                progressStep = 2
              }

              if (rawStatus === 'delivered') {
                status = 'delivered'
                statusLabel = 'Entregue'
                statusMessage = 'Entrega finalizada com sucesso.'
                progressStep = 4
              } else if (rawStatus === 'shipped' || rawStatus === 'in_transit') {
                status = 'in_transit'
                statusLabel = 'A caminho'
                statusMessage = o.delivery_estimate ? `Previsão: ${o.delivery_estimate}` : 'Pacote em trânsito para o seu endereço.'
                progressStep = 3
              } else if (rawStatus === 'canceled' || rawStatus === 'cancelled') {
                status = 'canceled'
                statusLabel = 'Cancelado'
                statusMessage = 'Este pedido foi cancelado.'
                progressStep = 1
              }

              const items: OrderItemDisplay[] = (o.items || []).map((it, idx) => ({
                id: it.id || `item-${idx}`,
                title: it.product_name || 'Produto Tambli',
                sku: it.product_sku || 'Não informado',
                price: Number(it.price || 0),
                quantity: Number(it.quantity || 1),
                img: it.product_image || '',
                link: it.product_id ? `/${encodeURIComponent(it.product_id)}` : '/produtos'
              }))

              const dateStr = o.created_at
                ? new Date(o.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })
                : 'Recente'

              return {
                id: o.order_number || o.id,
                orderNumber: o.order_number || o.id,
                date: dateStr,
                timestamp: o.created_at ? new Date(o.created_at).getTime() : Date.now(),
                status,
                statusLabel,
                statusMessage,
                progressStep,
                trackingCode: o.tracking_code || undefined,
                trackingUrl: o.tracking_code ? `https://rastreamento.correios.com.br` : undefined,
                shippingAddress: {
                  name: o.customer_name || user.user_metadata?.full_name || 'Cliente Tambli',
                  street: o.shipping_address?.street || o.delivery_address || 'Endereço não informado',
                  number: o.shipping_address?.number || '',
                  neighborhood: o.shipping_address?.neighborhood || '',
                  city: o.shipping_address?.city || '',
                  state: o.shipping_address?.state || '',
                  cep: o.shipping_address?.zip_code || ''
                },
                payment: {
                  method: o.payment_method === 'pix' ? 'Pix' : o.payment_method === 'credit_card' ? 'Cartão de Crédito' : 'Pagamento Online',
                  subtotal: Number(o.subtotal ?? o.total ?? 0),
                  shipping: Number(o.shipping_cost ?? o.shipping ?? 0),
                  discount: Number(o.discount || 0),
                  total: Number(o.total || 0)
                },
                items
              }
            })
          }
        } catch (err) {
          console.warn('Erro ao carregar pedidos do usuário:', err)
        }
      }

      // Mescla com os pedidos canônicos do Marketplace Tambli
      const mpOrders = marketplaceCoreService.getOrders()
      const mappedMp = mpOrders.map(mapSellerOrderToDisplay)

      const existingNumbers = new Set(dbMapped.map((o) => o.orderNumber.toLowerCase()))
      for (const mpO of mappedMp) {
        if (!existingNumbers.has(mpO.orderNumber.toLowerCase())) {
          dbMapped.unshift(mpO)
        }
      }

      if (isMounted) {
        setOrders(dbMapped)
        setLoading(false)
      }
    }

    loadOrders()

    // Sincronização em tempo real caso o vendedor gere etiqueta ou despache no 5177
    const handleSync = () => loadOrders()
    window.addEventListener('tambli_marketplace_updated', handleSync)
    window.addEventListener('storage', handleSync)

    return () => {
      isMounted = false
      window.removeEventListener('tambli_marketplace_updated', handleSync)
      window.removeEventListener('storage', handleSync)
    }
  }, [user])

  // Filtragem por tab e busca
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      // Filtro de tab
      if (activeTab === 'in_transit' && order.status !== 'in_transit' && order.status !== 'preparing') {
        return false
      }
      if (activeTab === 'delivered' && order.status !== 'delivered') {
        return false
      }
      if (activeTab === 'canceled' && order.status !== 'canceled') {
        return false
      }

      // Filtro de busca
      if (!searchTerm.trim()) return true
      const term = searchTerm.toLowerCase().trim()
      const matchNumber = order.orderNumber.toLowerCase().includes(term)
      const matchTracking = order.trackingCode?.toLowerCase().includes(term)
      const matchItem = order.items.some((i) => i.title.toLowerCase().includes(term) || i.sku.toLowerCase().includes(term))
      return matchNumber || matchTracking || matchItem
    })
  }, [orders, activeTab, searchTerm])

  // O mesmo convite completo deve acompanhar todas as abas enquanto não há pedidos.
  const emptyStateCopy = { title: 'Seus pedidos vão aparecer aqui' }

  const toggleOrder = (orderId: string) => {
    setExpandedOrders((prev) => ({
      ...prev,
      [orderId]: !prev[orderId]
    }))
  }

  const handleCopyNfe = (key: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(key)
      setCopiedKey(true)
      setTimeout(() => setCopiedKey(false), 2200)
    }
  }

  const handleCopyTracking = (code: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code)
      setCopiedTracking(code)
      setTimeout(() => setCopiedTracking(null), 2200)
    }
  }

  const handleBuyAgain = (item: OrderItemDisplay) => {
    navigate(item.link)
  }

  // Redirecionamento imediato para login caso o usuário não esteja autenticado
  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/login?redirect=/pedidos', { replace: true })
    }
  }, [user, authLoading, navigate])

  if (authLoading) {
    return (
      <div className="teknix-orders-page">
        <div className="teknix-orders-container" style={{ padding: '80px 20px', textAlign: 'center' }}>
          <TambliLoader compact active size={32} />
          <p style={{ marginTop: 16, color: '#86868b', fontSize: '15px' }}>Carregando seus pedidos...</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login?redirect=/pedidos" replace />
  }

  return (
    <div className="teknix-orders-page">
      {/* ── LOCAL NAV OFICIAL ESTILO APPLE STORE ── */}
      <div className="teknix-orders-localnav">
        <div className="teknix-orders-container">
          <div className="teknix-orders-localnav-inner">
            <nav className="teknix-orders-localnav-links" aria-label="Navegação da conta">
              <Link to="/conta" className="teknix-orders-localnav-link">
                <User size={15} />
                <span>Perfil</span>
              </Link>
              <Link to="/pedidos" className="teknix-orders-localnav-link active" aria-current="page">
                <Package size={15} />
                <span>Pedidos</span>
              </Link>
              <Link to="/itens-salvos" className="teknix-orders-localnav-link">
                <Heart size={15} />
                <span>Salvos</span>
              </Link>
              <Link to="/buscar-pedido" className="teknix-orders-localnav-link">
                <Truck size={15} />
                <span>Entregas</span>
              </Link>
            </nav>
          </div>
        </div>
      </div>

      <div className="teknix-orders-container">
        {/* ── BARRA DE CONTROLE: ABAS + CAMPO DE BUSCA ── */}
        <div className="teknix-orders-toolbar">
          <div className="teknix-orders-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'all'}
              className={`teknix-orders-tab ${activeTab === 'all' ? 'active' : ''}`}
              onClick={() => setActiveTab('all')}
            >
              Todos <span className="order-tab-count">{orders.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'in_transit'}
              className={`teknix-orders-tab ${activeTab === 'in_transit' ? 'active' : ''}`}
              onClick={() => setActiveTab('in_transit')}
            >
              Em transporte <span className="order-tab-count">{orders.filter(o => o.status === 'in_transit' || o.status === 'preparing').length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'delivered'}
              className={`teknix-orders-tab ${activeTab === 'delivered' ? 'active' : ''}`}
              onClick={() => setActiveTab('delivered')}
            >
              Entregues <span className="order-tab-count">{orders.filter(o => o.status === 'delivered').length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'canceled'}
              className={`teknix-orders-tab ${activeTab === 'canceled' ? 'active' : ''}`}
              onClick={() => setActiveTab('canceled')}
            >
              Cancelados <span className="order-tab-count">{orders.filter(o => o.status === 'canceled').length}</span>
            </button>
          </div>

          <div className="teknix-orders-search-box">
            <Search size={16} className="teknix-orders-search-icon" />
            <input
              type="text"
              placeholder="Buscar por pedido ou produto..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="teknix-orders-search-input"
              aria-label="Buscar pedidos"
            />
            {searchTerm && (
              <button
                type="button"
                className="teknix-orders-search-clear"
                onClick={() => setSearchTerm('')}
                aria-label="Limpar busca"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* ── LISTAGEM DOS CARDS DE PEDIDO ── */}
        {loading || authLoading ? (
          <div className="teknix-orders-loading">
            <TambliLoader compact active size={32} />
          </div>
        ) : filteredOrders.length === 0 ? (
          <section className="teknix-orders-empty orders-empty-showcase" aria-label={emptyStateCopy.title}>
            <img
              className="orders-empty-showcase__image"
              src="/orders-empty-tambli.webp"
              alt="Ilustração Tambli de pedido e entrega"
              style={{ filter: 'grayscale(100%)', opacity: 0.35 }}
            />
            <div className="orders-empty-showcase__copy">
              <Editable as="h2" widgetId="orderslist-5">
                {activeTab === 'canceled'
                  ? 'Sem pedidos cancelados'
                  : activeTab === 'delivered'
                  ? 'Sem pedidos entregues'
                  : activeTab === 'in_transit'
                  ? 'Sem pedidos em transporte'
                  : emptyStateCopy.title}
              </Editable>
            </div>
          </section>
        ) : (
          <div className="teknix-orders-list">
            {filteredOrders.map((order) => {
              const isExpanded = expandedOrders[order.id] === true
              const isCardOpen = openOrderCardId === order.id

              return (
                <article className={`teknix-order-card ${isCardOpen ? 'is-open' : 'is-collapsed'}`} key={order.id}>
                  {/* Cabeçalho do Card (Accordion exclusivo: só 1 aberto por vez) */}
                  <div
                    className="teknix-order-card-header"
                    onClick={() => setOpenOrderCardId((prev) => (prev === order.id ? null : order.id))}
                    style={{ cursor: 'pointer' }}
                  >
                    <div className="teknix-order-card-meta">
                      {!isCardOpen && order.items[0] && (
                        <div className="tkn-order-preview-row" style={{ display: 'flex', alignItems: 'center', gap: 14, paddingRight: 18, borderRight: '1px solid #f0f0f0', maxWidth: 300 }}>
                          <img
                            className="tkn-order-preview-img"
                            src={order.items[0].img}
                            alt={order.items[0].title}
                            style={{ width: 56, height: 56, borderRadius: 10, objectFit: 'cover', border: '1px solid #e5e7eb', flexShrink: 0 }}
                          />
                          <span style={{ fontSize: 13, fontWeight: 600, color: '#111827', lineHeight: 1.35, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                            {order.items[0].title}
                          </span>
                        </div>
                      )}
                      <div className="meta-block">
                        <span className="meta-label">Data</span>
                        <span className="meta-value">{order.date}</span>
                      </div>
                      <div className="meta-block">
                        <span className="meta-label">Total</span>
                        <span className="meta-value total-highlight">{formatCurrency(order.payment.total)}</span>
                      </div>
                      <div className="meta-block">
                        <span className="meta-label">Número do pedido</span>
                        <div className="meta-order-id">
                          <span className="meta-value id-code">{order.orderNumber}</span>
                          <button
                            type="button"
                            className="btn-copy-id"
                            title="Copiar número do pedido"
                            onClick={(e) => {
                              e.stopPropagation()
                              navigator.clipboard.writeText(order.orderNumber)
                            }}
                          >
                            <Copy size={13} />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="teknix-order-card-status-badge-wrap" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className={`status-pill status-${order.status}`}>
                        {order.status === 'delivered' && <CheckCircle2 size={14} />}
                        {order.status === 'in_transit' && <Truck size={14} />}
                        {order.status === 'preparing' && <Clock size={14} />}
                        {order.statusLabel}
                      </span>
                      <button
                        type="button"
                        className={`teknix-order-collapse-btn ${isCardOpen ? 'open' : ''}`}
                        aria-expanded={isCardOpen}
                        aria-label={isCardOpen ? 'Encolher pedido' : 'Expandir pedido'}
                        onClick={(e) => {
                          e.stopPropagation()
                          setOpenOrderCardId((prev) => (prev === order.id ? null : order.id))
                        }}
                      >
                        <ChevronDown size={18} />
                      </button>
                    </div>
                  </div>

                  {/* Corpo do Card (Exibido apenas quando expandido) */}
                  {isCardOpen && (
                  <div className="teknix-order-card-body">
                    {/* Barra de Progresso / Stepper Estilo Apple (NOVA ONDA) */}
                    <div className="order-stepper-card tracker-loading" style={{ padding: '32px 0 48px 0', border: 'none', background: 'transparent', boxShadow: 'none' }}>
                      {(() => {
                        const isPending = order.status === 'pending';
                        const isPaid = order.status !== 'pending' && order.status !== 'canceled';
                        const isPreparing = ['preparing', 'in_transit', 'delivered'].includes(order.status);
                        const isShipped = ['in_transit', 'delivered'].includes(order.status);
                        const isDelivered = order.status === 'delivered';
                        const isCancelled = order.status === 'canceled';

                        if (isCancelled) {
                          return (
                            <div className="order-card" style={{ padding: '16px 20px', background: '#fef2f2', borderColor: '#fecaca', display: 'flex', alignItems: 'center', gap: 12 }}>
                              <Package size={20} color="#dc2626" />
                              <div>
                                <div style={{ fontWeight: 600, fontSize: 14, color: '#991b1b' }}>Pedido Cancelado</div>
                                <div style={{ fontSize: 12, color: '#b91c1c' }}>Este pedido foi cancelado e não terá continuidade no fluxo de expedição.</div>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <>
                            {/* DESKTOP: ONDA HORIZONTAL (DISTRIBUIÇÃO EQUILIBRADA + DEGRADÊ TAMBLI) */}
                            <div className="tracker-wave-desktop desktop-only" aria-label="Linha do tempo do pedido">
                              <svg className="tracker-wave-desktop-svg" viewBox="0 0 1000 180" fill="none" preserveAspectRatio="none">
                                <defs>
                                  <linearGradient id={`tambli-wave-grad-${order.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
                                    <stop offset="0%" stopColor="#1D5EFF" />
                                    <stop offset="50%" stopColor="#FFFFFF" />
                                    <stop offset="100%" stopColor="#B5F500" />
                                  </linearGradient>
                                </defs>
                                <path
                                  d="M 100,48 C 200,48 200,92 300,92 C 400,92 400,48 500,48 C 600,48 600,92 700,92 C 800,92 800,48 900,48"
                                  stroke="#e2e8f0"
                                  strokeWidth="5"
                                  strokeLinecap="round"
                                />
                                <path
                                  className="wave-active-path desktop-active-path"
                                  pathLength="1"
                                  d={
                                    isDelivered
                                      ? "M 100,48 C 200,48 200,92 300,92 C 400,92 400,48 500,48 C 600,48 600,92 700,92 C 800,92 800,48 900,48"
                                      : isShipped
                                      ? "M 100,48 C 200,48 200,92 300,92 C 400,92 400,48 500,48 C 600,48 600,92 700,92"
                                      : isPreparing
                                      ? "M 100,48 C 200,48 200,92 300,92 C 400,92 400,48 500,48"
                                      : isPaid
                                      ? "M 100,48 C 200,48 200,92 300,92"
                                      : "M 100,48 C 100,48 100,48 100,48"
                                  }
                                  stroke={`url(#tambli-wave-grad-${order.id})`}
                                  strokeWidth="5"
                                  strokeLinecap="round"
                                />
                              </svg>

                              {/* Step 1: Pedido Criado (Alto) */}
                              <div className="d-wave-step step-1 completed">
                                <div className="d-wave-bullet anim-bullet-1">
                                  <Package size={25} strokeWidth={2} />
                                </div>
                                <div className="d-wave-content">
                                  <strong className="d-wave-title">Pedido Criado</strong>
                                  <span className="d-wave-sub">{order.date}</span>
                                </div>
                              </div>

                              {/* Step 2: Pagamento (Baixo) */}
                              <div className={`d-wave-step step-2 ${isPaid ? 'completed' : isPending ? 'active' : 'upcoming'}`}>
                                <div className={`d-wave-bullet anim-bullet-2 ${isPending ? 'active-halo' : ''}`}>
                                  <CreditCard size={25} strokeWidth={2} />
                                </div>
                                <div className="d-wave-content">
                                  <strong className="d-wave-title">Pagamento</strong>
                                  <span className="d-wave-sub">
                                    {isPaid ? 'Aprovado' : 'Aguardando'}
                                  </span>
                                </div>
                              </div>

                              {/* Step 3: Preparação (Alto) */}
                              <div className={`d-wave-step step-3 ${isShipped ? 'completed' : isPreparing && !isShipped ? 'active' : 'upcoming'}`}>
                                <div className={`d-wave-bullet anim-bullet-3 ${isPreparing && !isShipped ? 'active-halo' : ''}`}>
                                  <Package size={25} strokeWidth={2} />
                                </div>
                                <div className="d-wave-content">
                                  <strong className="d-wave-title">Preparação</strong>
                                  <span className={`d-wave-sub ${isPreparing && !isShipped ? 'active-green' : ''}`}>
                                    {isShipped ? 'Pronto' : isPreparing ? 'Em Separação' : 'Separação'}
                                  </span>
                                </div>
                              </div>

                              {/* Step 4: Despachado (Baixo) */}
                              <div className={`d-wave-step step-4 ${isDelivered ? 'completed' : isShipped && !isDelivered ? 'active' : 'upcoming'}`}>
                                <div className={`d-wave-bullet anim-bullet-4 ${isShipped && !isDelivered ? 'active-halo' : ''}`}>
                                  <Truck size={25} strokeWidth={2} />
                                </div>
                                <div className="d-wave-content">
                                  <strong className="d-wave-title">Despachado</strong>
                                  <span className={`d-wave-sub ${isShipped && !isDelivered ? 'active-green' : ''}`}>
                                    {isDelivered ? 'Concluído' : isShipped ? 'Em Transporte' : 'Aguardando'}
                                  </span>
                                </div>
                              </div>

                              {/* Step 5: Entregue (Alto) */}
                              <div className={`d-wave-step step-5 ${isDelivered ? 'completed' : 'upcoming'}`}>
                                <div className={`d-wave-bullet ${isDelivered ? '' : 'upcoming-bullet'}`}>
                                  <CheckCircle2 size={24} strokeWidth={2} />
                                </div>
                                <div className="d-wave-content">
                                  <strong className="d-wave-title">Entregue</strong>
                                  <span className="d-wave-sub">
                                    {isDelivered ? 'Concluído' : 'Aguardando'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* MOBILE: SERPENTINA ONDULADA CURVA */}
                            <div className="tracker-wave-mobile mobile-only" aria-label="Linha do tempo do pedido">
                              <svg className="tracker-wave-svg" viewBox="0 0 320 530" fill="none" preserveAspectRatio="xMidYMid meet">
                                <defs>
                                  <linearGradient id={`tambli-wave-mobile-grad-${order.id}`} x1="0%" y1="0%" x2="0%" y2="100%">
                                    <stop offset="0%" stopColor="#1D5EFF" />
                                    <stop offset="50%" stopColor="#FFFFFF" />
                                    <stop offset="100%" stopColor="#B5F500" />
                                  </linearGradient>
                                </defs>
                                <path
                                  d="M 45,45 C 45,100 95,100 95,155 C 95,210 45,210 45,265 C 45,320 95,320 95,375 C 95,430 45,430 45,485"
                                  stroke="#e2e8f0"
                                  strokeWidth="4"
                                  strokeLinecap="round"
                                />
                                <path
                                  className="wave-active-path mobile-active-path"
                                  pathLength="1"
                                  d={
                                    isDelivered
                                      ? "M 45,45 C 45,100 95,100 95,155 C 95,210 45,210 45,265 C 45,320 95,320 95,375 C 95,430 45,430 45,485"
                                      : isShipped
                                      ? "M 45,45 C 45,100 95,100 95,155 C 95,210 45,210 45,265 C 45,320 95,320 95,375"
                                      : isPreparing
                                      ? "M 45,45 C 45,100 95,100 95,155 C 95,210 45,210 45,265"
                                      : isPaid
                                      ? "M 45,45 C 45,100 95,100 95,155"
                                      : "M 45,45"
                                  }
                                  stroke={`url(#tambli-wave-mobile-grad-${order.id})`}
                                  strokeWidth="4"
                                  strokeLinecap="round"
                                />
                              </svg>

                              <div className="wave-step step-1 completed">
                                <div className="wave-bullet anim-bullet-1">
                                  <Package size={25} strokeWidth={2} />
                                </div>
                                <div className="wave-content">
                                  <strong className="wave-title">Pedido Criado</strong>
                                  <span className="wave-sub">{order.date}</span>
                                </div>
                              </div>

                              <div className={`wave-step step-2 ${isPaid ? 'completed' : isPending ? 'active' : 'upcoming'}`}>
                                <div className={`wave-bullet anim-bullet-2 ${isPending ? 'active-halo' : ''}`}>
                                  <CreditCard size={25} strokeWidth={2} />
                                </div>
                                <div className="wave-content">
                                  <strong className="wave-title">Pagamento</strong>
                                  <span className="wave-sub">
                                    {isPaid ? 'Aprovado' : 'Aguardando'}
                                  </span>
                                </div>
                              </div>

                              <div className={`wave-step step-3 ${isShipped ? 'completed' : isPreparing && !isShipped ? 'active' : 'upcoming'}`}>
                                <div className={`wave-bullet anim-bullet-3 ${isPreparing && !isShipped ? 'active-halo' : ''}`}>
                                  <Package size={25} strokeWidth={2} />
                                </div>
                                <div className="wave-content">
                                  <strong className="wave-title">Preparação</strong>
                                  <span className={`wave-sub ${isPreparing && !isShipped ? 'active-green' : ''}`}>
                                    {isShipped ? 'Pronto' : isPreparing ? 'Em Separação' : 'Separação'}
                                  </span>
                                </div>
                              </div>

                              <div className={`wave-step step-4 ${isDelivered ? 'completed' : isShipped && !isDelivered ? 'active' : 'upcoming'}`}>
                                <div className={`wave-bullet anim-bullet-4 ${isShipped && !isDelivered ? 'active-halo' : ''}`}>
                                  <Truck size={25} strokeWidth={2} />
                                </div>
                                <div className="wave-content">
                                  <strong className="wave-title">Despachado</strong>
                                  <span className={`wave-sub ${isShipped && !isDelivered ? 'active-green' : ''}`}>
                                    {isDelivered ? 'Concluído' : isShipped ? 'Em Transporte' : 'Aguardando'}
                                  </span>
                                </div>
                              </div>

                              <div className={`wave-step step-5 ${isDelivered ? 'completed' : 'upcoming'}`}>
                                <div className={`wave-bullet ${isDelivered ? '' : 'upcoming-bullet'}`}>
                                  <CheckCircle2 size={24} strokeWidth={2} />
                                </div>
                                <div className="wave-content">
                                  <strong className="wave-title">Entregue</strong>
                                  <span className="wave-sub">
                                    {isDelivered ? 'Concluído' : 'Aguardando'}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </>
                        );
                      })()}
                    </div>

                    {/* Mensagem de Status em Destaque */}
                    <div className="teknix-order-status-banner">
                      <div className="status-banner-content">
                        {order.status === 'delivered' ? (
                          <CheckCircle2 size={20} className="status-banner-icon success" />
                        ) : order.status === 'in_transit' ? (
                          <Truck size={20} className="status-banner-icon info" />
                        ) : (
                          <Clock size={20} className="status-banner-icon warning" />
                        )}
                        <div>
                          <strong className="status-banner-title">{order.statusMessage}</strong>
                          {order.trackingCode && (
                            <p className="status-banner-tracking">
                              Rastreio:{' '}
                              <span className="tracking-code">{order.trackingCode}</span>
                              <button
                                type="button"
                                className="btn-copy-code"
                                onClick={() => handleCopyTracking(order.trackingCode!)}
                                title="Copiar código"
                              >
                                {copiedTracking === order.trackingCode ? <Check size={13} color="#059669" /> : <Copy size={13} />}
                              </button>
                            </p>
                          )}
                        </div>
                      </div>

                      {order.trackingCode && (
                        <a
                          href={`https://rastreamento.correios.com.br/app/index.php?codigo=${order.trackingCode}`}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-track-external"
                        >
                          Rastrear envio
                          <ExternalLink size={13} />
                        </a>
                      )}
                    </div>

                    {/* Lista de Itens do Pedido */}
                    <div className="teknix-order-items-list">
                      {order.items.map((item) => (
                        <div className="teknix-order-item" key={item.id}>
                          <Link to={item.link} className="item-thumbnail" aria-label={`Ver ${item.title}`}>
                            {item.img ? <img src={item.img} alt={item.title} /> : <Package size={32} aria-label="Imagem indisponível" />}
                          </Link>
                          <div className="item-info">
                            <Link to={item.link} className="item-title">
                              {item.title}
                            </Link>
                            <div className="item-subinfo">
                              <span>SKU: {item.sku}</span>
                              <span className="bullet">•</span>
                              <span>Qtd: {item.quantity} {item.quantity === 1 ? 'unidade' : 'unidades'}</span>
                            </div>
                          </div>
                          <div className="item-actions">
                            <span className="item-price">{formatCurrency(item.price)}</span>
                            <button
                              type="button"
                              className="btn-buy-again"
                              onClick={() => handleBuyAgain(item)}
                              title="Colocar na sacola novamente"
                            >
                              <ShoppingBag size={14} />
                              Comprar novamente
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Alternador de Detalhes Completo + Devolução/Troca Self-Service */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'nowrap' }}>
                      <button
                        type="button"
                        className="btn-toggle-details"
                        onClick={() => toggleOrder(order.id)}
                        style={{ width: 'auto', flex: '0 0 auto' }}
                      >
                        <span>{isExpanded ? 'Ocultar detalhes' : 'Ver detalhes'}</span>
                        {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </button>
                      <button
                        type="button"
                        className="btn-toggle-details"
                        onClick={() => setReturnOrderModal(order)}
                        style={{ color: '#2454e8', width: 'auto', flex: '0 0 auto' }}
                      >
                        <span>Devolver ou trocar</span>
                      </button>
                    </div>

                    {/* Painel Expandido: Endereço, Pagamento e Nota Fiscal */}
                    {isExpanded && (
                      <div className="teknix-order-expanded-panel">
                        <div className="detail-col">
                          <h4 className="detail-title">
                            <MapPin size={15} />
                            Endereço de entrega
                          </h4>
                          <p className="detail-text bold">{order.shippingAddress.name}</p>
                          <p className="detail-text">{order.shippingAddress.street} {order.shippingAddress.number}</p>
                          {order.shippingAddress.neighborhood && (
                            <p className="detail-text">{order.shippingAddress.neighborhood}</p>
                          )}
                          <p className="detail-text">
                            {order.shippingAddress.city} {order.shippingAddress.state && `- ${order.shippingAddress.state}`}
                          </p>
                          {order.shippingAddress.cep && <p className="detail-text cep">{order.shippingAddress.cep}</p>}
                        </div>

                        <div className="detail-col">
                          <h4 className="detail-title">
                            <CreditCard size={15} />
                            Pagamento & Valores
                          </h4>
                          <p className="detail-text bold">{order.payment.method}</p>
                          <div className="payment-summary-rows">
                            <div className="summary-row">
                              <span>Subtotal</span>
                              <span>{formatCurrency(order.payment.subtotal)}</span>
                            </div>
                            <div className="summary-row">
                              <span>Frete</span>
                              <span className="free-badge">{order.payment.shipping === 0 ? 'Grátis' : formatCurrency(order.payment.shipping)}</span>
                            </div>
                            {order.payment.discount > 0 && (
                              <div className="summary-row discount">
                                <span>Desconto</span>
                                <span>-{formatCurrency(order.payment.discount)}</span>
                              </div>
                            )}
                            <div className="summary-row total">
                              <span>Total</span>
                              <span>{formatCurrency(order.payment.total)}</span>
                            </div>
                          </div>
                        </div>

                        <div className="detail-col">
                          <h4 className="detail-title">
                            <FileText size={15} />
                            Documento Fiscal & Ajuda
                          </h4>
                          {order.nfeKey ? (
                            <div className="nfe-box">
                              <span className="nfe-label">Nota Fiscal Eletrônica (NF-e)</span>
                              <div className="nfe-key-row">
                                <span className="nfe-key-text">{order.nfeKey.slice(0, 18)}...{order.nfeKey.slice(-6)}</span>
                                <button
                                  type="button"
                                  className="btn-copy-nfe"
                                  onClick={() => handleCopyNfe(order.nfeKey!)}
                                  title="Copiar chave de acesso completa"
                                >
                                  {copiedKey ? <Check size={13} color="#059669" /> : <Copy size={13} />}
                                </button>
                              </div>
                              <button
                                type="button"
                                className="btn-view-nfe"
                                onClick={() => setActiveNfeKey(order.nfeKey!)}
                              >
                                Visualizar DANFE / NF-e
                              </button>
                            </div>
                          ) : (
                            <p className="detail-text muted">NF-e será gerada após emissão na transportadora.</p>
                          )}

                          <button
                            type="button"
                            className="btn-help-order"
                            onClick={() => setShowHelpModal(order)}
                          >
                            <HelpCircle size={14} />
                            Preciso de atendimento neste pedido
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  )}
                </article>
              )
            })}
          </div>
        )}

      </div>

      {/* ── MODAL: ESPELHO DA NOTA FISCAL (DANFE) ── */}
      {activeNfeKey && (
        <div className="teknix-modal-backdrop" onClick={() => setActiveNfeKey(null)}>
          <div className="teknix-modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="teknix-modal-header">
              <div className="modal-title-group">
                <FileText size={20} className="modal-title-icon" />
                <Editable as="h3" widgetId="orderslist-10">Nota Fiscal Eletrônica (NF-e)</Editable>
              </div>
              <button
                type="button"
                className="btn-modal-close"
                onClick={() => setActiveNfeKey(null)}
                aria-label="Fechar modal"
              >
                <X size={18} />
              </button>
            </div>

            <div className="teknix-modal-body">
              <div className="nfe-preview-card">
                <div className="nfe-preview-top">
                  <div>
                    <strong>Tambli Ferramentas & Tecnologia Ltda.</strong>
                    <Editable as="p" widgetId="orderslist-11">CNPJ: 45.129.890/0001-32 • Inscrição Estadual: 083.412.980</Editable>
                    <Editable as="p" widgetId="orderslist-12">Rodovia Governador Mário Covas, Km 281 • Cariacica - ES</Editable>
                  </div>
                  <div className="danfe-badge">
                    <span>DANFE</span>
                    <small>Documento Auxiliar</small>
                  </div>
                </div>

                <div className="nfe-preview-key">
                  <span>Chave de Acesso da Receita Federal:</span>
                  <code>{activeNfeKey}</code>
                  <button
                    type="button"
                    className="btn-copy-full-key"
                    onClick={() => handleCopyNfe(activeNfeKey)}
                  >
                    {copiedKey ? '✓ Chave Copiada!' : 'Copiar Chave Completa'}
                  </button>
                </div>

                <Editable as="p" widgetId="orderslist-13" className="nfe-notice">
                  A consulta completa da validade e autenticidade jurídica deste documento pode ser efetuada no Portal Nacional da NF-e (www.nfe.fazenda.gov.br) ou junto à SEFAZ autorizadora.
                </Editable>
              </div>
            </div>

            <div className="teknix-modal-footer">
              <a
                href={`https://www.nfe.fazenda.gov.br/portal/consultaRecaptcha.aspx?tipoConsulta=completa&tipoConteudo=XbSeqxE8pl8=&nfe=${activeNfeKey}`}
                target="_blank"
                rel="noreferrer"
                className="btn-modal-primary"
              >
                Consultar na SEFAZ Nacional
                <ExternalLink size={14} />
              </a>
              <button
                type="button"
                className="btn-modal-secondary"
                onClick={() => setActiveNfeKey(null)}
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: SUPORTE & ATENDIMENTO DO PEDIDO ── */}
      {showHelpModal && (
        <div className="teknix-modal-backdrop" onClick={() => setShowHelpModal(null)}>
          <div className="teknix-modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="teknix-modal-header">
              <div className="modal-title-group">
                <HelpCircle size={20} className="modal-title-icon" />
                <Editable content={{}} as="h3" widgetId="orderslist-14">Ajuda com o Pedido {showHelpModal.orderNumber}</Editable>
              </div>
              <button
                type="button"
                className="btn-modal-close"
                onClick={() => setShowHelpModal(null)}
                aria-label="Fechar"
              >
                <X size={18} />
              </button>
            </div>

            <div className="teknix-modal-body">
              <Editable as="p" widgetId="orderslist-15" className="help-intro">
                Selecione o canal de sua preferência para atendimento prioritário sobre o pedido <strong>{showHelpModal.orderNumber}</strong>:
              </Editable>

              <div className="help-options-grid">
                <a
                  href={`https://wa.me/5511920505472?text=Olá!%20Preciso%20de%20ajuda%20com%20meu%20pedido%20${showHelpModal.orderNumber}`}
                  target="_blank"
                  rel="noreferrer"
                  className="help-tile"
                >
                  <div className="help-tile-icon whatsapp">
                    <MessageSquare size={22} />
                  </div>
                  <div className="help-tile-text">
                    <strong>Atendimento WhatsApp</strong>
                    <span>Resposta média em até 5 minutos em horário comercial</span>
                  </div>
                </a>

                <Link
                  to="/contato"
                  className="help-tile"
                  onClick={() => setShowHelpModal(null)}
                >
                  <div className="help-tile-icon return">
                    <Package size={22} />
                  </div>
                  <div className="help-tile-text">
                    <strong>Trocas e Devoluções</strong>
                    <span>Garantia de 7 dias para devolução e suporte técnico</span>
                  </div>
                </Link>

                <Link
                  to="/contato"
                  className="help-tile"
                  onClick={() => setShowHelpModal(null)}
                >
                  <div className="help-tile-icon mail">
                    <FileText size={22} />
                  </div>
                  <div className="help-tile-text">
                    <strong>Abrir Chamado por E-mail</strong>
                    <span>Envie fotos, documentos ou relatos para a equipe Tambli</span>
                  </div>
                </Link>
              </div>
            </div>

            <div className="teknix-modal-footer">
              <button
                type="button"
                className="btn-modal-secondary"
                onClick={() => setShowHelpModal(null)}
              >
                Voltar aos pedidos
              </button>
            </div>
          </div>
        </div>
      )}
      {returnOrderModal && (
        <OrderReturnModal
          orderNumber={returnOrderModal.orderNumber}
          customerEmail={user?.email}
          customerName={returnOrderModal.shippingAddress?.name || user?.user_metadata?.full_name}
          onClose={() => setReturnOrderModal(null)}
        />
      )}
    </div>
  )
}
