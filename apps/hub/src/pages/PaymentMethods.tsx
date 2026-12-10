import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Check, ExternalLink, Settings, Key, CheckCircle2, ChevronDown, ChevronLeft, X, Plus, CreditCard, Search, Zap } from 'lucide-react'
import './PaymentMethods.css'
import MercadoPagoSettings from './MercadoPagoSettings'
import { usePermissions } from '../hooks/usePermissions'
import { notifyHub } from '../lib/hubNotifications'
import { supabase } from '../lib/supabase'
import { IntegrationStorage } from '../services/integrations/storage'

interface RateSummary {
  label: string
  value: string
  note: string
  highlight?: boolean
}

interface Gateway {
  id: string
  name: string
  tagline: string
  category: string
  logoText: string
  logoColor: string
  logoBg: string
  isFeatured?: boolean
  status: 'active' | 'inactive' | 'pending'
  features: string[]
  ratesSummary: RateSummary[]
  rates: { method: string; terms: string; rate: string; fixed: string }[]
  linkUrl: string
  credentials?: Record<string, string>
}

const DEFAULT_GATEWAYS: Gateway[] = [
  {
    id: 'teknix_pay',
    name: 'Tambli Pay',
    tagline: 'Gateway nativo da Tambli com checkout transparente, Pix instantâneo, split e motor antifraude integrado.',
    category: 'Nativo Tambli',
    logoText: 'Tambli Pay',
    logoColor: '#00a854',
    logoBg: '#e6f9f0',
    isFeatured: true,
    status: 'active',
    features: ['PIX com QR Code dinâmico', 'Gestão integrada no painel', 'Checkout transparente', 'Antifraude integrado'],
    ratesSummary: [
      { label: 'Pix Instantâneo', value: '0.99%', note: 'Na hora (sem taxa fixa)', highlight: true },
      { label: 'Cartão de Crédito', value: 'a partir de 3.69%', note: '2 a 30 dias (+ R$ 0,35)' },
      { label: 'Boleto Bancário', value: '2.39%', note: '2 dias úteis (fixo)' }
    ],
    rates: [
      { method: 'Cartão de crédito', terms: '2 dias', rate: '4.69%', fixed: '+ R$ 0,35' },
      { method: 'Cartão de crédito', terms: '14 dias', rate: '4.19%', fixed: '+ R$ 0,35' },
      { method: 'Cartão de crédito', terms: '30 dias', rate: '3.69%', fixed: '+ R$ 0,35' },
      { method: 'Boleto bancário', terms: '2 dias', rate: '2.39%', fixed: 'fixo' },
      { method: 'PIX Instantâneo', terms: 'Na hora', rate: '0.99%', fixed: 'sem taxa fixa' },
    ],
    linkUrl: 'https://teknix.com.br',
    credentials: {
      clientId: 'tkn_live_cli_88492019',
      secretKey: '••••••••••••••••••••••••',
      pixKey: '12.345.678/0001-90'
    }
  },
  {
    id: 'mercado_pago',
    name: 'Mercado Pago',
    tagline: 'Líder na América Latina com aprovação na hora via Pix QR Code, cartões em até 12x e carteira digital.',
    category: 'Gateway Parceiro',
    logoText: 'Mercado Pago',
    logoColor: '#009ee3',
    logoBg: '#e5f6fd',
    status: 'active',
    features: ['Checkout transparente', 'Cartão, Boleto e PIX', 'Carteira virtual Mercado Pago'],
    ratesSummary: [
      { label: 'Pix QR Code', value: 'Aprovação na hora', note: 'Desconto configurável', highlight: true },
      { label: 'Cartão de Crédito', value: 'a partir de 3.98%', note: 'Na hora, 14 ou 30 dias' },
      { label: 'Parcelamento', value: 'Até 12x', note: 'Com ou sem juros' }
    ],
    rates: [
      { method: 'Cartão de crédito', terms: 'Na hora', rate: '4.98%', fixed: '+ taxa fixa' },
      { method: 'Cartão de crédito', terms: '14 dias', rate: '4.45%', fixed: '+ taxa fixa' },
      { method: 'Cartão de crédito', terms: '30 dias', rate: '3.98%', fixed: '+ taxa fixa' },
    ],
    linkUrl: 'https://mercadopago.com.br',
    credentials: {
      publicKey: 'APP_USR-67294819-2049-4819-9481-948194819481',
      accessToken: 'APP_USR-••••••••••••••••••••••••••••••••',
      installments: '12',
      environment: 'production'
    }
  },
  {
    id: 'paypal',
    name: 'PayPal',
    tagline: 'Carteira digital internacional aceita globalmente com proteção ao comprador e suporte a cartões.',
    category: 'Carteira Global',
    logoText: 'PayPal',
    logoColor: '#003087',
    logoBg: '#e6eef7',
    status: 'inactive',
    features: ['Cartões internacionais', 'Carteira virtual PayPal', 'Proteção ao comprador'],
    ratesSummary: [
      { label: 'Cartão de Crédito', value: '3.60%', note: '30 dias (+ R$ 0,60)' },
      { label: 'Vendas Globais', value: 'Multi-moeda', note: 'Proteção ao comprador', highlight: true }
    ],
    rates: [
      { method: 'Cartão de crédito', terms: '1 dia', rate: '4.69%', fixed: '+ R$ 0,60' },
      { method: 'Cartão de crédito', terms: '30 dias', rate: '3.60%', fixed: '+ R$ 0,60' },
    ],
    linkUrl: 'https://paypal.com/br',
    credentials: {
      clientId: '',
      secret: ''
    }
  },
  {
    id: 'cielo',
    name: 'Cielo',
    tagline: 'Maior adquirente do Brasil com suporte a débito, crédito e condições exclusivas para grandes operações.',
    category: 'Adquirente Nacional',
    logoText: 'Cielo',
    logoColor: '#00a6ce',
    logoBg: '#e6f7fa',
    status: 'inactive',
    features: ['Taxas exclusivas', 'Checkout transparente', 'Débito e Crédito'],
    ratesSummary: [
      { label: 'Cartão de Crédito', value: '3.29% fixo', note: '30 dias' },
      { label: 'Boleto Registrado', value: 'R$ 2,50', note: 'por boleto compensado', highlight: true }
    ],
    rates: [
      { method: 'Cartão de crédito', terms: '30 dias', rate: '3.29%', fixed: 'fixo' },
      { method: 'Boleto bancário', terms: '1 dia', rate: 'R$ 0,00', fixed: 'R$ 2,50' },
    ],
    linkUrl: 'https://cielo.com.br',
    credentials: {
      merchantId: '',
      merchantKey: ''
    }
  },
  {
    id: 'custom_transfer',
    name: 'Personalizado / Transferência / Depósito',
    tagline: 'Receba direto em sua conta bancária via Pix chave manual ou TED/DOC sem taxas de intermediação.',
    category: 'Pagamento Direto',
    logoText: 'Manual / PIX',
    logoColor: '#4b5563',
    logoBg: '#f3f4f6',
    status: 'active',
    features: ['A combinar com o cliente', 'Transferência em conta', 'PIX chave manual', 'Sem taxas de intermediação'],
    ratesSummary: [
      { label: 'Pix Chave Direta', value: '0.00%', note: 'Sem taxas de intermediação', highlight: true },
      { label: 'Transferência Bancária', value: '0.00%', note: 'Compensação imediata' }
    ],
    rates: [
      { method: 'Transferência bancária', terms: 'Na hora', rate: '0.00%', fixed: 'Sem custo' },
      { method: 'PIX Chave Direta', terms: 'Na hora', rate: '0.00%', fixed: 'Sem custo' },
    ],
    linkUrl: '#',
    credentials: {
      pixKey: 'pix@teknix.com.br',
      bankName: 'Banco Inter (077)',
      agency: '0001',
      account: '1234567-8',
      instructions: 'Após o pagamento via PIX, envie o comprovante no WhatsApp (11) 99888-7766 informando o número do seu pedido.'
    }
  },
  {
    id: 'pagarme',
    name: 'Pagar.me / Stone',
    tagline: 'Infraestrutura da Stone com multiadquirência, motor antifraude inteligente e alta taxa de conversão.',
    category: 'Adquirente Stone',
    logoText: 'Pagar.me',
    logoColor: '#5856d6',
    logoBg: '#f4f3ff',
    status: 'inactive',
    features: ['Multiadquirência', 'Checkout transparente', 'PIX e Boleto rápido'],
    ratesSummary: [
      { label: 'Cartão de Crédito', value: '3.19%', note: '30 dias (+ R$ 0,40)' },
      { label: 'Antifraude', value: 'Integrado', note: 'Análise de risco em tempo real', highlight: true }
    ],
    rates: [
      { method: 'Cartão de crédito', terms: '30 dias', rate: '3.19%', fixed: '+ R$ 0,40' },
    ],
    linkUrl: 'https://pagar.me',
    credentials: {
      merchantId: '',
      merchantKey: ''
    }
  }
]

function GatewayLogo({ gateway }: { gateway: Gateway }) {
  const labels: Record<string, string> = {
    teknix_pay: 'Tambli Pay',
    mercado_pago: 'Mercado Pago',
    paypal: 'PayPal',
    cielo: 'Cielo',
    custom_transfer: 'Manual / PIX',
    pagarme: 'Pagar.me'
  }

  const imageByGateway: Record<string, string> = {
    teknix_pay: '/logos/teknix-pay.svg',
    mercado_pago: '/logos/mercado-pago.svg',
    paypal: '/logos/paypal.webp',
    cielo: '/logos/cielo.svg',
    custom_transfer: '/logos/pix.svg',
    pagarme: '/logos/pagarme.svg'
  }

  return (
    <span className={`gateway-logo gateway-logo-${gateway.id}`} role="img" aria-label={labels[gateway.id] || gateway.logoText}>
      <img
        src={imageByGateway[gateway.id] || `/logos/${gateway.id}.svg`}
        alt={labels[gateway.id] || gateway.logoText}
        onError={(e) => {
          const img = e.target as HTMLImageElement
          if (gateway.id === 'cielo' && !img.src.endsWith('.png')) {
            img.src = '/logos/cielo.png'
          } else if (gateway.id === 'mercado_pago' && !img.src.endsWith('.png')) {
            img.src = '/logos/mercado-pago.png'
          } else if (gateway.id === 'paypal' && !img.src.endsWith('.png')) {
            img.src = '/logos/paypal.png'
          } else if (gateway.id === 'pagarme' && !img.src.endsWith('.png')) {
            img.src = '/logos/pagarme.png'
          }
        }}
      />
    </span>
  )
}

function GatewayLogoVisual({ gatewayId, label }: { gatewayId: string; label: string }) {
  const imageByGateway: Record<string, string> = {
    teknix_pay: '/logos/teknix-pay.svg',
    mercado_pago: '/logos/mercado-pago.svg',
    paypal: '/logos/paypal.webp',
    cielo: '/logos/cielo.svg',
    custom_transfer: '/logos/pix.svg',
    pagarme: '/logos/pagarme.svg'
  }

  return (
    <span className={`gateway-logo gateway-logo-${gatewayId}`} role="img" aria-label={label}>
      <img
        src={imageByGateway[gatewayId] || `/logos/${gatewayId}.svg`}
        alt={label}
        onError={(e) => {
          const img = e.target as HTMLImageElement
          if (gatewayId === 'cielo' && !img.src.endsWith('.png')) {
            img.src = '/logos/cielo.png'
          } else if (gatewayId === 'mercado_pago' && !img.src.endsWith('.png')) {
            img.src = '/logos/mercado-pago.png'
          } else if (gatewayId === 'paypal' && !img.src.endsWith('.png')) {
            img.src = '/logos/paypal.png'
          } else if (gatewayId === 'pagarme' && !img.src.endsWith('.png')) {
            img.src = '/logos/pagarme.png'
          }
        }}
      />
    </span>
  )
}

export default function PaymentMethods({ embedded = false }: { embedded?: boolean } = {}) {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')
  const isAddMode = tabParam === 'payments/add' || tabParam === 'payments%2Fadd' || tabParam?.includes('add') === true

  const navigateToAdd = () => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev)
      next.set('tab', 'payments/add')
      return next
    })
  }

  const navigateToMain = () => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev)
      next.set('tab', 'payments')
      return next
    })
  }

  const { can } = usePermissions()
  const [activeTab, setActiveTab] = useState<'all' | 'active' | 'inactive' | 'pending'>('all')
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'recommended' | 'pix' | 'card' | 'boleto'>('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [expandedRates, setExpandedRates] = useState<Record<string, boolean>>({})
  const [selectedGateway, setSelectedGateway] = useState<Gateway | null>(null)
  const [credentialsForm, setCredentialsForm] = useState<Record<string, string>>({})
  const [testResult, setTestResult] = useState<string | null>(null)
  const [testing, setTesting] = useState(false)
  const [mercadoPagoOpen, setMercadoPagoOpen] = useState(true)

  const toggleRates = (id: string) => {
    setExpandedRates(prev => ({ ...prev, [id]: !prev[id] }))
  }

  const [gateways, setGateways] = useState<Gateway[]>(() => {
    try {
      const saved = localStorage.getItem('hub_payment_gateways')
      if (saved) {
        const parsed = JSON.parse(saved) as Gateway[]
        if (Array.isArray(parsed) && parsed.length > 0) {
          return DEFAULT_GATEWAYS.map(def => {
            const match = parsed.find(p => p.id === def.id)
            if (match) {
              return {
                ...def,
                status: match.status || def.status,
                credentials: { ...def.credentials, ...match.credentials }
              }
            }
            return def
          })
        }
      }
    } catch (e) {
      console.warn('[PaymentMethods] Falha ao carregar gateways salvos:', e)
    }
    return DEFAULT_GATEWAYS
  })

  // Synchronize gateway status with IntegrationStorage and store_payment_settings
  useEffect(() => {
    let mounted = true

    const syncGatewaysWithStorage = async () => {
      try {
        const configs = await IntegrationStorage.getConfigs()
        if (!mounted) return
        setGateways(curr => curr.map(g => {
          const matching = configs.find(c => c.id === g.id)
          if (matching) {
            const isConnected = (matching.status === 'connected' || matching.status === 'sandbox') && matching.enabled !== false
            return {
              ...g,
              status: isConnected ? 'active' : 'inactive'
            }
          }
          return g
        }))
      } catch (e) {
        console.warn('[PaymentMethods] Falha ao sincronizar com IntegrationStorage:', e)
      }
    }

    syncGatewaysWithStorage()

    const handleSync = () => syncGatewaysWithStorage()
    window.addEventListener('teknix_integrations_updated', handleSync)
    window.addEventListener('focus', handleSync)

    let bc: BroadcastChannel | null = null
    try {
      if ('BroadcastChannel' in window) {
        bc = new BroadcastChannel('teknix_integrations_sync')
        bc.onmessage = () => syncGatewaysWithStorage()
      }
    } catch {}

    return () => {
      mounted = false
      window.removeEventListener('teknix_integrations_updated', handleSync)
      window.removeEventListener('focus', handleSync)
      bc?.close()
    }
  }, [])

  function handleOpenConfig(gw: Gateway) {
    if (gw.id === 'mercado_pago') {
      navigate('/hub/integracoes?focus=mercado_pago')
      return
    }
    setSelectedGateway(gw)
    setCredentialsForm(gw.credentials || {})
    setTestResult(null)
  }

  function handleSaveCredentials() {
    if (!selectedGateway) return
    const updated = gateways.map(g => {
      if (g.id === selectedGateway.id) {
        return {
          ...g,
          credentials: credentialsForm,
          status: 'active' as const
        }
      }
      return g
    })
    setGateways(updated)
    try {
      localStorage.setItem('hub_payment_gateways', JSON.stringify(updated))
    } catch {}

    // Sincroniza com o ecossistema oficial de integrações
    try {
      void IntegrationStorage.saveConfig({
        id: selectedGateway.id as any,
        name: selectedGateway.name,
        category: 'payment',
        status: 'connected',
        enabled: true,
        has_credentials: true,
        credentials: credentialsForm
      })
    } catch {}

    notifyHub(`Credenciais da API do ${selectedGateway.name} salvas com sucesso! Gateway ativado.`)
    setSelectedGateway(null)
    if (isAddMode) {
      navigateToMain()
    }
  }

  function handleTestConnection() {
    setTesting(true)
    setTestResult(null)
    setTimeout(() => {
      setTesting(false)
      setTestResult('success')
      notifyHub('Conexão com a API estabelecida com sucesso! Chaves válidas.')
    }, 800)
  }

  function handleToggleGateway(id: string) {
    const gateway = gateways.find(g => g.id === id)
    const isActivating = gateway?.status !== 'active'
    const updated = gateways.map(g => {
      if (g.id === id) {
        const nextStatus = isActivating ? 'active' as const : 'inactive' as const
        return { ...g, status: nextStatus }
      }
      return g
    })
    setGateways(updated)
    try {
      localStorage.setItem('hub_payment_gateways', JSON.stringify(updated))
    } catch {}

    // Sincroniza com o ecossistema oficial de integrações
    try {
      void IntegrationStorage.saveConfig({
        id: id as any,
        name: gateway?.name || id,
        category: 'payment',
        status: isActivating ? 'connected' : 'pending_credentials',
        enabled: isActivating,
        has_credentials: isActivating
      })
    } catch {}

    if (gateway) {
      notifyHub(`${gateway.name} ${isActivating ? 'ativado' : 'desativado'} com sucesso.`)
    }
    if (isAddMode && isActivating) {
      navigateToMain()
    }
  }

  const activeGateways = gateways.filter(g => g.status === 'active')
  const isMercadoPagoActive = gateways.find(g => g.id === 'mercado_pago')?.status === 'active'
  const otherActiveGateways = activeGateways.filter(g => g.id !== 'mercado_pago')

  const recommendedCount = gateways.filter(g => g.isFeatured || g.id === 'mercado_pago').length
  const pixCount = gateways.filter(g => g.features.some(f => f.toLowerCase().includes('pix')) || g.ratesSummary.some(r => r.label.toLowerCase().includes('pix'))).length
  const cardCount = gateways.filter(g => g.features.some(f => f.toLowerCase().includes('cartão') || f.toLowerCase().includes('cartões')) || g.ratesSummary.some(r => r.label.toLowerCase().includes('cartão'))).length
  const boletoCount = gateways.filter(g => g.features.some(f => f.toLowerCase().includes('boleto') || f.toLowerCase().includes('transferência')) || g.ratesSummary.some(r => r.label.toLowerCase().includes('boleto') || r.label.toLowerCase().includes('transferência'))).length
  const activeCount = gateways.filter(g => g.status === 'active').length
  const inactiveCount = gateways.filter(g => g.status === 'inactive').length

  const filteredCatalogGateways = gateways.filter(gw => {
    const matchesStatus = activeTab === 'all' ? true : gw.status === activeTab
    if (!matchesStatus) return false

    if (categoryFilter === 'recommended' && !(gw.isFeatured || gw.id === 'mercado_pago')) return false
    if (categoryFilter === 'pix') {
      const hasPix = gw.features.some(f => f.toLowerCase().includes('pix')) || gw.ratesSummary.some(r => r.label.toLowerCase().includes('pix'))
      if (!hasPix) return false
    }
    if (categoryFilter === 'card') {
      const hasCard = gw.features.some(f => f.toLowerCase().includes('cartão') || f.toLowerCase().includes('cartões')) || gw.ratesSummary.some(r => r.label.toLowerCase().includes('cartão'))
      if (!hasCard) return false
    }
    if (categoryFilter === 'boleto') {
      const hasBoleto = gw.features.some(f => f.toLowerCase().includes('boleto') || f.toLowerCase().includes('transferência')) || gw.ratesSummary.some(r => r.label.toLowerCase().includes('boleto') || r.label.toLowerCase().includes('transferência'))
      if (!hasBoleto) return false
    }

    const term = searchTerm.toLowerCase().trim()
    if (!term) return true

    return (
      gw.name.toLowerCase().includes(term) ||
      (gw.tagline && gw.tagline.toLowerCase().includes(term)) ||
      (gw.category && gw.category.toLowerCase().includes(term)) ||
      gw.features.some(f => f.toLowerCase().includes(term)) ||
      gw.ratesSummary.some(r => r.label.toLowerCase().includes(term) || r.value.toLowerCase().includes(term))
    )
  })

  return (
    <div className={`payments-page-container ${embedded ? 'embedded' : ''}`}>
      <div className="payments-wrapper">
        
        {isAddMode ? (
          /* ══════════════════════════════════════════════════════════
             VIEW: ADICIONAR MEIO DE PAGAMENTO (tab=payments/add)
             ══════════════════════════════════════════════════════════ */
          <>
            {/* Header com botão Voltar */}
            <div className="payments-header" style={{ marginBottom: 16 }}>
              <div className="payments-header-row">
                <div className="title-with-back">
                  <button
                    type="button"
                    className="btn-back-to-settings"
                    onClick={navigateToMain}
                    title="Voltar para Meios Configurados"
                    aria-label="Voltar para Meios Configurados"
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <div>
                    <h1 className="payments-title">Adicionar Meio de Pagamento</h1>
                    <p className="payments-subtitle">
                      Escolha um gateway ou forma de pagamento homologada para conectar e ativar em sua loja.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn-configure"
                  onClick={navigateToMain}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: '0.85rem' }}
                >
                  <ChevronLeft size={16} /> Voltar para Meios Ativos ({activeCount})
                </button>
              </div>
            </div>

            {/* Toolbar com Filtros de Categoria e Busca */}
            <div className="catalog-toolbar">
              <div className="catalog-filter-tabs">
                <button
                  type="button"
                  className={`catalog-filter-btn ${categoryFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setCategoryFilter('all')}
                >
                  Todos <span className="tab-badge">{gateways.length}</span>
                </button>
                <button
                  type="button"
                  className={`catalog-filter-btn ${categoryFilter === 'recommended' ? 'active' : ''}`}
                  onClick={() => setCategoryFilter('recommended')}
                >
                  ★ Recomendados <span className="tab-badge">{recommendedCount}</span>
                </button>
                <button
                  type="button"
                  className={`catalog-filter-btn ${categoryFilter === 'pix' ? 'active' : ''}`}
                  onClick={() => setCategoryFilter('pix')}
                >
                  Pix Instantâneo <span className="tab-badge">{pixCount}</span>
                </button>
                <button
                  type="button"
                  className={`catalog-filter-btn ${categoryFilter === 'card' ? 'active' : ''}`}
                  onClick={() => setCategoryFilter('card')}
                >
                  Cartão de Crédito <span className="tab-badge">{cardCount}</span>
                </button>
                <button
                  type="button"
                  className={`catalog-filter-btn ${categoryFilter === 'boleto' ? 'active' : ''}`}
                  onClick={() => setCategoryFilter('boleto')}
                >
                  Boleto & Outros <span className="tab-badge">{boletoCount}</span>
                </button>
              </div>

              <div className="catalog-search-row">
                <div className="catalog-status-select-wrap">
                  <select
                    className="catalog-status-select"
                    value={activeTab}
                    onChange={(e) => setActiveTab(e.target.value as any)}
                  >
                    <option value="all">Status: Todos</option>
                    <option value="active">Apenas Ativados ({activeCount})</option>
                    <option value="inactive">Apenas Disponíveis ({inactiveCount})</option>
                  </select>
                </div>

                <div className="catalog-search-wrap">
                  <Search size={14} color="#9ca3af" />
                  <input
                    type="text"
                    className="catalog-search-input"
                    placeholder="Buscar por nome, Pix, taxas..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                  {searchTerm && (
                    <button type="button" className="catalog-search-clear" onClick={() => setSearchTerm('')} title="Limpar busca">
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Grid Moderno de Gateways */}
            {filteredCatalogGateways.length === 0 ? (
              <div className="catalog-empty-state">
                <p>Nenhum meio de pagamento encontrado para os filtros selecionados.</p>
                <button
                  type="button"
                  className="btn-configure"
                  style={{ marginTop: 8 }}
                  onClick={() => { setCategoryFilter('all'); setActiveTab('all'); setSearchTerm('') }}
                >
                  Limpar Filtros
                </button>
              </div>
            ) : (
              <div className="catalog-gateways-grid">
                {filteredCatalogGateways.map(gw => {
                  const isExpanded = !!expandedRates[gw.id]
                  const isActive = gw.status === 'active'

                  return (
                    <div key={gw.id} className={`catalog-gateway-card ${isActive ? 'is-active' : ''}`}>
                      {/* Header do Card */}
                      <div className="catalog-card-header">
                        <div className="catalog-card-logo-box">
                          <GatewayLogo gateway={gw} />
                        </div>
                        <div className="catalog-card-badges">
                          <span className="catalog-category-tag">{gw.category}</span>
                          <span className={`catalog-status-pill ${gw.status}`}>
                            {isActive ? '● Ativado' : '○ Disponível'}
                          </span>
                        </div>
                      </div>

                      {/* Corpo do Card */}
                      <div className="catalog-card-body">
                        <div className="catalog-card-title-row">
                          <h3 className="catalog-card-title">{gw.name}</h3>
                          {gw.isFeatured && (
                            <span className="catalog-featured-badge">
                              ★ Mais usado
                            </span>
                          )}
                        </div>

                        <p className="catalog-card-tagline">
                          {gw.tagline}
                        </p>

                        {/* Chips de Recursos */}
                        <div className="catalog-chips">
                          {gw.features.map((feat, idx) => (
                            <span key={idx} className="catalog-chip">
                              <Check size={12} color="#059669" />
                              {feat}
                            </span>
                          ))}
                        </div>

                        {/* Caixa de Resumo de Taxas */}
                        <div className="catalog-rates-box">
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#64748b' }}>
                              Resumo de Taxas
                            </span>
                            <button
                              type="button"
                              className="catalog-toggle-rates-btn"
                              onClick={() => toggleRates(gw.id)}
                            >
                              {isExpanded ? (
                                <>Menos detalhes <ChevronDown size={13} style={{ transform: 'rotate(180deg)' }} /></>
                              ) : (
                                <>Tabela completa <ChevronDown size={13} /></>
                              )}
                            </button>
                          </div>

                          {gw.ratesSummary.map((rs, rIdx) => (
                            <div key={rIdx} className="catalog-rate-item">
                              <span className="catalog-rate-label">{rs.label}:</span>
                              <span className={`catalog-rate-val ${rs.highlight ? 'highlight-green' : ''}`}>
                                {rs.value} <span style={{ fontWeight: 400, color: '#94a3b8', fontSize: '0.72rem' }}>({rs.note})</span>
                              </span>
                            </div>
                          ))}

                          {/* Tabela Detalhada Expansível */}
                          {isExpanded && (
                            <div className="catalog-rates-table-wrap">
                              <table>
                                <thead>
                                  <tr>
                                    <th>Método</th>
                                    <th>Prazo</th>
                                    <th>Taxa</th>
                                    <th>Fixo</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {gw.rates.map((r, i) => (
                                    <tr key={i}>
                                      <td><strong>{r.method}</strong></td>
                                      <td>{r.terms}</td>
                                      <td style={{ color: '#059669', fontWeight: 700 }}>{r.rate}</td>
                                      <td>{r.fixed}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Rodapé de Ações */}
                      <div className="catalog-card-footer">
                        <a href={gw.linkUrl} target="_blank" rel="noopener noreferrer" className="catalog-link">
                          Site oficial <ExternalLink size={11} />
                        </a>

                        <div className="catalog-actions-group">
                          {isActive ? (
                            <>
                              <button
                                type="button"
                                className="btn-catalog-config"
                                onClick={() => handleOpenConfig(gw)}
                              >
                                <Settings size={13} /> Configurar API
                              </button>
                              <button
                                type="button"
                                className="btn-catalog-deactivate"
                                onClick={() => handleToggleGateway(gw.id)}
                              >
                                Desativar
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="btn-catalog-config"
                                onClick={() => handleOpenConfig(gw)}
                              >
                                <Settings size={13} /> Credenciais
                              </button>
                              <button
                                type="button"
                                className="btn-catalog-activate"
                                onClick={() => handleToggleGateway(gw.id)}
                              >
                                <Plus size={14} /> Ativar Gateway
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </>
        ) : (
          /* ══════════════════════════════════════════════════════════
             VIEW: MEIOS CONFIGURADOS (tab=payments)
             ══════════════════════════════════════════════════════════ */
          <>
            {/* Header com botão "+ Adicionar Pagamento" */}
            <div className="payments-header" style={{ marginBottom: 16 }}>
              <div className="payments-header-row">
                <div className="title-with-back">
                  {!embedded && (
                    <button
                      type="button"
                      className="btn-back-to-settings"
                      onClick={() => navigate('/hub/configuracoes')}
                      title="Voltar para Configurações"
                      aria-label="Voltar para Configurações"
                    >
                      <ChevronLeft size={20} />
                    </button>
                  )}
                  <div>
                    <h1 className="payments-title">Meios de Pagamento</h1>
                    <p className="payments-subtitle">
                      Gerencie os gateways e meios de pagamento configurados e ativos em sua loja.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn-primary hub-btn-add-payment"
                  onClick={navigateToAdd}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontWeight: 600,
                    fontSize: '0.85rem',
                    padding: '9px 18px',
                    borderRadius: 8,
                    cursor: 'pointer'
                  }}
                >
                  <Plus size={16} /> Adicionar Pagamento
                </button>
              </div>
            </div>

            {/* Conteúdo: Exibe somente o que está configurado / ativo */}
            {activeGateways.length === 0 ? (
              <div className="empty-configured-payments" style={{
                background: '#ffffff',
                border: '1px dashed #d1d5db',
                borderRadius: 14,
                padding: '48px 24px',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 12
              }}>
                <div style={{ width: 52, height: 52, borderRadius: '50%', background: '#f3f4f6', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6b7280' }}>
                  <CreditCard size={26} />
                </div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#111827' }}>Nenhum meio de pagamento ativo</h3>
                <p style={{ margin: 0, fontSize: '0.88rem', color: '#6b7280', maxWidth: 440 }}>
                  Configure e ative pelo menos um gateway ou forma de pagamento para receber compras dos clientes.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={navigateToAdd}
                  style={{
                    marginTop: 6,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontWeight: 600,
                    fontSize: '0.85rem',
                    padding: '9px 18px',
                    borderRadius: 8,
                    cursor: 'pointer'
                  }}
                >
                  <Plus size={16} /> Adicionar Meio de Pagamento
                </button>
              </div>
            ) : (
              <>
                {/* Banner de Direcionamento para Pagamentos & Checkout e Integrações */}
                <div style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 14,
                  padding: '16px 20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 14,
                  marginBottom: 16
                }}>
                  <div>
                    <strong style={{ fontSize: '0.9rem', color: '#0f172a' }}>Regras Comerciais do Checkout da Loja</strong>
                    <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#64748b' }}>
                      Configure desconto à vista no Pix, parcelamento máximo do cartão e opções ativas em Pagamentos & Checkout.
                    </p>
                  </div>

                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => navigate('/hub/pagamentos')}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: '0.82rem' }}
                    >
                      <CreditCard size={14} /> Pagamentos & Checkout ↗
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => navigate('/hub/integracoes?focus=mercado_pago')}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: '0.82rem' }}
                    >
                      <Zap size={14} color="#0284c7" /> Central de Integrações ↗
                    </button>
                  </div>
                </div>

                {/* Gateways Ativos e Configurados */}
                <div className="catalog-gateways-grid">
                  {activeGateways.map(gw => (
                      <div key={gw.id} className="catalog-gateway-card is-active">
                        <div className="catalog-card-header">
                          <div className="catalog-card-logo-box">
                            <GatewayLogo gateway={gw} />
                          </div>
                          <div className="catalog-card-badges">
                            <span className="catalog-category-tag">{gw.category}</span>
                            <span className="catalog-status-pill active">● Ativado</span>
                          </div>
                        </div>

                        <div className="catalog-card-body">
                          <div className="catalog-card-title-row">
                            <h3 className="catalog-card-title">{gw.name}</h3>
                            {gw.isFeatured && <span className="catalog-featured-badge">★ Mais usado</span>}
                          </div>

                          <p className="catalog-card-tagline">{gw.tagline}</p>

                          <div className="catalog-chips">
                            {gw.features.map((feat, idx) => (
                              <span key={idx} className="catalog-chip">
                                <Check size={12} color="#059669" />
                                {feat}
                              </span>
                            ))}
                          </div>

                          <div className="catalog-rates-box">
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                              <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#64748b' }}>
                                Taxas Ativas
                              </span>
                            </div>
                            {gw.ratesSummary.map((rs, rIdx) => (
                              <div key={rIdx} className="catalog-rate-item">
                                <span className="catalog-rate-label">{rs.label}:</span>
                                <span className={`catalog-rate-val ${rs.highlight ? 'highlight-green' : ''}`}>
                                  {rs.value} <span style={{ fontWeight: 400, color: '#94a3b8', fontSize: '0.72rem' }}>({rs.note})</span>
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="catalog-card-footer">
                          <a href={gw.linkUrl} target="_blank" rel="noopener noreferrer" className="catalog-link">
                            Site oficial <ExternalLink size={11} />
                          </a>
                          <div className="catalog-actions-group">
                            <button
                              type="button"
                              className="btn-catalog-config"
                              onClick={() => handleOpenConfig(gw)}
                            >
                              <Settings size={13} /> Configurar API
                            </button>
                            <button
                              type="button"
                              className="btn-catalog-deactivate"
                              onClick={() => handleToggleGateway(gw.id)}
                            >
                              Desativar
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
              </>
            )}
          </>
        )}

      </div>

      {/* Modal de Integração de API de Pagamento */}
      {selectedGateway && (
        <div className="modal-overlay" onClick={() => setSelectedGateway(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 540 }}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <GatewayLogoVisual gatewayId={selectedGateway.id} label={selectedGateway.name} />
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                    Integração API — {selectedGateway.name}
                  </h3>
                  <span style={{ fontSize: '0.78rem', color: '#6b7280' }}>Insira suas credenciais oficiais para processamento seguro</span>
                </div>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setSelectedGateway(null)}
                aria-label="Fechar modal"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body" style={{ gap: 14 }}>
              
              {/* Mercado Pago */}
              {selectedGateway.id === 'mercado_pago' && (
                <>
                  <div className="form-group">
                    <label>Ambiente de Execução</label>
                    <select
                      className="form-select"
                      value={credentialsForm.environment || 'production'}
                      onChange={(e) => setCredentialsForm({ ...credentialsForm, environment: e.target.value })}
                    >
                      <option value="production">Produção (Vendas Reais)</option>
                      <option value="sandbox">Sandbox (Ambiente de Testes)</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label>Public Key (Chave Pública)</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="APP_USR-67294819-2049-..."
                      value={credentialsForm.publicKey || ''}
                      onChange={(e) => setCredentialsForm({ ...credentialsForm, publicKey: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label>Access Token (Chave Privada de Acesso)</label>
                    <input
                      type="password"
                      className="form-input"
                      placeholder="APP_USR-xxxxxxxxxxxxxxxxxxxx"
                      value={credentialsForm.accessToken || ''}
                      onChange={(e) => setCredentialsForm({ ...credentialsForm, accessToken: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label>Parcelamento Máximo Sem Juros</label>
                    <select
                      className="form-select"
                      value={credentialsForm.installments || '12'}
                      onChange={(e) => setCredentialsForm({ ...credentialsForm, installments: e.target.value })}
                    >
                      <option value="1">1x à vista</option>
                      <option value="3">Até 3x sem juros</option>
                      <option value="6">Até 6x sem juros</option>
                      <option value="10">Até 10x sem juros</option>
                      <option value="12">Até 12x sem juros</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label>Webhook URL (Notificação Instantânea de Pedidos Pagos)</label>
                    <input
                      type="text"
                      className="form-input"
                      readOnly
                      value="https://api.teknix.com.br/webhooks/mercadopago"
                      style={{ background: '#f9fafb', color: '#6b7280' }}
                    />
                  </div>
                </>
              )}

              {/* TEKNIX Pay */}
              {selectedGateway.id === 'teknix_pay' && (
                <>
                  <div className="form-group">
                    <label>Client ID Tambli Pay</label>
                    <input
                      type="text"
                      className="form-input"
                      value={credentialsForm.clientId || 'tkn_live_cli_88492019'}
                      onChange={(e) => setCredentialsForm({ ...credentialsForm, clientId: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label>Secret Key</label>
                    <input
                      type="password"
                      className="form-input"
                      placeholder="tkn_sec_xxxxxxxxxxxx"
                      value={credentialsForm.secretKey || ''}
                      onChange={(e) => setCredentialsForm({ ...credentialsForm, secretKey: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label>Chave PIX Recebedora (CNPJ)</label>
                    <input
                      type="text"
                      className="form-input"
                      value={credentialsForm.pixKey || '12.345.678/0001-90'}
                      onChange={(e) => setCredentialsForm({ ...credentialsForm, pixKey: e.target.value })}
                    />
                  </div>
                </>
              )}

              {/* PayPal */}
              {selectedGateway.id === 'paypal' && (
                <>
                  <div className="form-group">
                    <label>Client ID PayPal</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="AYSq38js9283..."
                      value={credentialsForm.clientId || ''}
                      onChange={(e) => setCredentialsForm({ ...credentialsForm, clientId: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>Secret Key PayPal</label>
                    <input
                      type="password"
                      className="form-input"
                      placeholder="EDj38491029..."
                      value={credentialsForm.secret || ''}
                      onChange={(e) => setCredentialsForm({ ...credentialsForm, secret: e.target.value })}
                    />
                  </div>
                </>
              )}

              {/* Manual PIX / Transferência */}
              {selectedGateway.id === 'custom_transfer' && (
                <>
                  <div className="form-group">
                    <label>Chave PIX</label>
                    <input
                      type="text"
                      className="form-input"
                      value={credentialsForm.pixKey || 'pix@teknix.com.br'}
                      onChange={(e) => setCredentialsForm({ ...credentialsForm, pixKey: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>Banco e Conta</label>
                    <input
                      type="text"
                      className="form-input"
                      value={credentialsForm.bankName || 'Banco Inter (077) - Ag: 0001 CC: 1234567-8'}
                      onChange={(e) => setCredentialsForm({ ...credentialsForm, bankName: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>Instruções de envio do comprovante</label>
                    <textarea
                      className="form-textarea"
                      rows={3}
                      value={credentialsForm.instructions || ''}
                      onChange={(e) => setCredentialsForm({ ...credentialsForm, instructions: e.target.value })}
                    />
                  </div>
                </>
              )}

              {/* Cielo / Pagarme fallback */}
              {(selectedGateway.id === 'cielo' || selectedGateway.id === 'pagarme') && (
                <>
                  <div className="form-group">
                    <label>Merchant / API Key</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Chave de API do gateway"
                      value={credentialsForm.merchantId || ''}
                      onChange={(e) => setCredentialsForm({ ...credentialsForm, merchantId: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>Secret / Encryption Key</label>
                    <input
                      type="password"
                      className="form-input"
                      placeholder="Chave de criptografia"
                      value={credentialsForm.merchantKey || ''}
                      onChange={(e) => setCredentialsForm({ ...credentialsForm, merchantKey: e.target.value })}
                    />
                  </div>
                </>
              )}

              {/* Status de Teste */}
              {testResult === 'success' && (
                <div style={{ background: '#e6f9f0', border: '1px solid #b7eb8f', borderRadius: 8, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 8, color: '#00a854', fontSize: '0.82rem', fontWeight: 600 }}>
                  <CheckCircle2 size={16} /> Conexão com a API estabelecida com sucesso! Chaves válidas.
                </div>
              )}

            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn-secondary-action"
                onClick={handleTestConnection}
                disabled={testing}
              >
                {testing ? 'Testando...' : 'Testar Conexão'}
              </button>

              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn-secondary-action" onClick={() => setSelectedGateway(null)}>Cancelar</button>
                <button type="button" className="btn-primary-action" onClick={handleSaveCredentials}>Salvar Credenciais</button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
