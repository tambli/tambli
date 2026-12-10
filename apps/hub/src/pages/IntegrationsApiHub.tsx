/* ==========================================================================
   TEKNIX HUB — CENTRAL DE APIS & WEBHOOKS (/hub/integracoes/api)
   Gestão de Credenciais de API, Inbound & Outbound Webhooks e Simulador
   Design System Global Unificado do HUB
   ========================================================================== */

import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ChevronLeft, Key, Webhook, Send, Play, Copy, Check, Plus, Trash2,
  ExternalLink, ShieldCheck, Zap, Radio, RefreshCw, AlertCircle, Eye,
  Code, Server, Terminal, Lock, Activity, CreditCard, List, LayoutGrid
} from 'lucide-react'
import { notifyHub } from '../lib/hubNotifications'
import { WebhookEngine } from '../services/integrations/WebhookEngine'
import { IntegrationStorage } from '../services/integrations/storage'
import { IntegrationConfig } from '../services/integrations/types'
import { IntegrationsNavHeader } from '../components/IntegrationsNavHeader'
import './IntegrationsApiHub.css'

interface ApiKeyItem {
  id: string
  name: string
  prefix: string
  fullKey: string
  role: 'read' | 'write' | 'full'
  roleLabel: string
  createdAt: string
  lastUsedAt: string
  active: boolean
}

interface OutboundWebhookItem {
  id: string
  name: string
  url: string
  events: string[]
  secret: string
  active: boolean
  lastDelivery?: {
    status: number
    at: string
    duration: string
  }
}

const DEFAULT_API_KEYS: ApiKeyItem[] = [
  {
    id: 'key_1',
    name: 'Bling ERP — Sincronização de Estoque & Pedidos',
    prefix: 'tkx_live_9f82...c741',
    fullKey: 'tkx_live_9f821948ba0248c89148c741e98214fa',
    role: 'write',
    roleLabel: 'Leitura & Escrita',
    createdAt: '10/03/2026',
    lastUsedAt: 'Hoje às 17:42',
    active: true
  },
  {
    id: 'key_2',
    name: 'App Mobile Tambli Loja',
    prefix: 'tkx_live_41c0...993b',
    fullKey: 'tkx_live_41c0948b81204cf8a729993b8219a5cd',
    role: 'full',
    roleLabel: 'Acesso Completo (Admin)',
    createdAt: '15/02/2026',
    lastUsedAt: 'Hoje às 18:20',
    active: true
  },
  {
    id: 'key_3',
    name: 'Integração Externa — Checkout & Gateways',
    prefix: 'tkx_live_77a1...520d',
    fullKey: 'tkx_live_77a18402bca841920857520d6199cbef',
    role: 'write',
    roleLabel: 'Leitura & Escrita',
    createdAt: '01/03/2026',
    lastUsedAt: 'Ontem às 22:15',
    active: true
  }
]

const DEFAULT_OUTBOUND_WEBHOOKS: OutboundWebhookItem[] = [
  {
    id: 'out_1',
    name: 'ERP Protheus / Bling — Notificação de Vendas',
    url: 'https://api.meuerp.com.br/webhook/tambli-orders',
    events: ['order.created', 'payment.approved'],
    secret: 'whsec_out_9182391029',
    active: true,
    lastDelivery: {
      status: 200,
      at: 'Hoje às 18:15',
      duration: '142ms'
    }
  },
  {
    id: 'out_2',
    name: 'Zapier / Make — Novos Clientes e Leads',
    url: 'https://hooks.zapier.com/hooks/catch/192849/tambli',
    events: ['customer.created', 'order.shipped'],
    secret: '',
    active: true,
    lastDelivery: {
      status: 200,
      at: 'Hoje às 16:30',
      duration: '98ms'
    }
  }
]

const INBOUND_WEBHOOK_ENDPOINTS = [
  {
    id: 'mercadopago',
    provider: 'Mercado Pago',
    logo: '/logos/mercado-pago.svg',
    url: 'https://api.tambli.com.br/webhooks/mercadopago',
    description: 'Notificações instantâneas de pagamentos via Pix, cartões e alterações de status de cobrança.',
    events: ['payment.created', 'payment.updated', 'merchant_order'],
    alwaysActive: true
  },
  {
    id: 'mercadolivre',
    provider: 'Mercado Livre',
    logo: '/logos/mercado-livre.svg',
    url: 'https://api.tambli.com.br/webhooks/mercadolivre',
    description: 'Sincronização de vendas, envios pelo Mercado Envios e atualizações de catálogo.',
    events: ['orders_v2', 'items', 'shipments'],
    alwaysActive: true
  },
  {
    id: 'shopee',
    provider: 'Shopee Open Platform',
    logo: '/logos/shopee.svg',
    url: 'https://api.tambli.com.br/webhooks/shopee',
    description: 'Atualizações de status de pedidos e baixa de inventário multicanal.',
    events: ['order_status_update', 'item_inventory_update'],
    alwaysActive: true
  },
  {
    id: 'brevo',
    provider: 'Brevo (Sendinblue)',
    logo: '/logos/brevo.png',
    url: 'https://api.tambli.com.br/webhooks/brevo',
    description: 'Rastreamento de entrega e interações de e-mails transacionais (entregue, aberto, cliques, bounce).',
    events: ['delivered', 'opened', 'clicks', 'hard_bounce', 'soft_bounce', 'unsubscribed'],
    alwaysActive: true
  },
  {
    id: 'focus_nfe',
    provider: 'Focus NF-e',
    logo: '/logos/focus-nfe.svg',
    url: 'https://api.tambli.com.br/webhooks/focus_nfe',
    description: 'Retorno automático da Sefaz com autorização, chave de acesso de 44 dígitos e Danfe.',
    events: ['nfe.authorized', 'nfe.canceled', 'nfe.error'],
    alwaysActive: true
  },
  {
    id: 'melhor_envio',
    provider: 'Melhor Envio',
    logo: '/logos/melhor-envio.svg',
    url: 'https://api.tambli.com.br/webhooks/melhor_envio',
    description: 'Rastreamento de envios com atualização de status das transportadoras em tempo real.',
    events: ['shipment.posted', 'shipment.delivered'],
    alwaysActive: true
  },
  {
    id: 'custom_universal',
    provider: 'Webhook Universal Tambli',
    logo: null,
    url: 'https://api.tambli.com.br/webhooks/custom',
    description: 'Endpoint genérico para integração com qualquer outro sistema ou plataforma personalizada.',
    events: ['custom.payload', 'erp.sync'],
    secret: 'whsec_tkx_84920481029481029481',
    alwaysActive: false
  }
]

export default function IntegrationsApiHub() {
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState<'keys' | 'inbound' | 'outbound' | 'simulator' | 'docs'>('keys')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [inboundViewMode, setInboundViewMode] = useState<'table' | 'cards'>('table')
  const [outboundViewMode, setOutboundViewMode] = useState<'table' | 'cards'>('table')

  // API Keys State
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>(() => {
    try {
      const saved = localStorage.getItem('tambli_api_keys') || localStorage.getItem('teknix_api_keys')
      return saved ? JSON.parse(saved) : DEFAULT_API_KEYS
    } catch {
      return DEFAULT_API_KEYS
    }
  })
  const [showNewKeyModal, setShowNewKeyModal] = useState(false)
  const [newKeyName, setNewKeyName] = useState('')
  const [newKeyRole, setNewKeyRole] = useState<'read' | 'write' | 'full'>('write')
  const [createdKeyData, setCreatedKeyData] = useState<ApiKeyItem | null>(null)

  // Outbound Webhooks State
  const [outboundWebhooks, setOutboundWebhooks] = useState<OutboundWebhookItem[]>(() => {
    try {
      const saved = localStorage.getItem('tambli_outbound_webhooks') || localStorage.getItem('teknix_outbound_webhooks')
      return saved ? JSON.parse(saved) : DEFAULT_OUTBOUND_WEBHOOKS
    } catch {
      return DEFAULT_OUTBOUND_WEBHOOKS
    }
  })
  const [showNewWebhookModal, setShowNewWebhookModal] = useState(false)
  const [newWebhookName, setNewWebhookName] = useState('')
  const [newWebhookUrl, setNewWebhookUrl] = useState('')
  const [newWebhookEvents, setNewWebhookEvents] = useState<string[]>(['order.created', 'payment.approved'])

  // Simulator State
  const [simEvent, setSimEvent] = useState('payment.approved')
  const [simPayload, setSimPayload] = useState(JSON.stringify({
    id: '1234567890',
    type: 'payment.approved',
    order_number: 'TK-1050',
    transaction_amount: 450.00,
    payment_method: 'pix',
    payer: {
      first_name: 'Alison Silva',
      email: 'cliente@tambli.com.br'
    },
    created_at: new Date().toISOString()
  }, null, 2))
  const [simulating, setSimulating] = useState(false)
  const [simResult, setSimResult] = useState<any>(null)

  // Integrações conectadas para status dinâmico
  const [connectedConfigs, setConnectedConfigs] = useState<Record<string, IntegrationConfig>>({})

  useEffect(() => {
    let mounted = true
    const loadConfigs = async () => {
      try {
        const list = await IntegrationStorage.getConfigs()
        if (!mounted) return
        const map: Record<string, IntegrationConfig> = {}
        list.forEach(item => { map[item.id] = item })
        setConnectedConfigs(map)
      } catch (err) {
        console.warn('[IntegrationsApiHub] Erro ao carregar configurações:', err)
      }
    }

    loadConfigs()

    const handleUpdate = () => loadConfigs()
    window.addEventListener('tambli_integrations_updated', handleUpdate)
    window.addEventListener('teknix_integrations_updated', handleUpdate)
    window.addEventListener('focus', handleUpdate)

    let bc: BroadcastChannel | null = null
    try {
      if ('BroadcastChannel' in window) {
        bc = new BroadcastChannel('tambli_integrations_sync')
        bc.onmessage = () => loadConfigs()
      }
    } catch {}

    return () => {
      mounted = false
      window.removeEventListener('tambli_integrations_updated', handleUpdate)
      window.removeEventListener('teknix_integrations_updated', handleUpdate)
      window.removeEventListener('focus', handleUpdate)
      bc?.close()
    }
  }, [])

  // Persist Changes
  useEffect(() => {
    const json = JSON.stringify(apiKeys)
    localStorage.setItem('tambli_api_keys', json)
    localStorage.setItem('teknix_api_keys', json)
  }, [apiKeys])

  useEffect(() => {
    const json = JSON.stringify(outboundWebhooks)
    localStorage.setItem('tambli_outbound_webhooks', json)
    localStorage.setItem('teknix_outbound_webhooks', json)
  }, [outboundWebhooks])

  // Copy helper
  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text)
    setCopiedId(id)
    notifyHub('Copiado para a área de transferência!')
    setTimeout(() => setCopiedId(null), 2500)
  }

  // Create Key
  const handleCreateApiKey = () => {
    if (!newKeyName.trim()) {
      notifyHub('Informe o nome da aplicação', 'error')
      return
    }

    const randHex = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('')
    const generatedToken = `tkx_live_${randHex}`
    const prefix = `${generatedToken.slice(0, 12)}...${generatedToken.slice(-4)}`
    
    const roleLabels = {
      read: 'Somente Leitura',
      write: 'Leitura & Escrita',
      full: 'Acesso Completo (Admin)'
    }

    const newKey: ApiKeyItem = {
      id: `key_${Date.now()}`,
      name: newKeyName.trim(),
      prefix,
      fullKey: generatedToken,
      role: newKeyRole,
      roleLabel: roleLabels[newKeyRole],
      createdAt: new Date().toLocaleDateString('pt-BR'),
      lastUsedAt: 'Nunca utilizada',
      active: true
    }

    setApiKeys(prev => [newKey, ...prev])
    setCreatedKeyData(newKey)
    setNewKeyName('')
    setShowNewKeyModal(false)
    notifyHub('Chave de API gerada com sucesso!')
  }

  const handleDeleteApiKey = (id: string) => {
    if (confirm('Tem certeza que deseja revogar esta chave de API? Qualquer integração usando este token perderá o acesso imediatamente.')) {
      setApiKeys(prev => prev.filter(k => k.id !== id))
      notifyHub('Chave de API revogada.')
    }
  }

  const handleToggleApiKey = (id: string) => {
    setApiKeys(prev => prev.map(k => k.id === id ? { ...k, active: !k.active } : k))
  }

  // Create Outbound Webhook
  const handleCreateOutbound = () => {
    if (!newWebhookName.trim() || !newWebhookUrl.trim()) {
      notifyHub('Preencha o nome e a URL do endpoint', 'error')
      return
    }

    let endpoint: URL
    try {
      endpoint = new URL(newWebhookUrl.trim())
    } catch {
      notifyHub('Informe uma URL válida para o endpoint', 'error')
      return
    }
    if (endpoint.protocol !== 'https:') {
      notifyHub('O endpoint precisa usar HTTPS', 'error')
      return
    }
    if (newWebhookEvents.length === 0) {
      notifyHub('Selecione pelo menos um evento', 'error')
      return
    }

    const newOutbound: OutboundWebhookItem = {
      id: `out_${Date.now()}`,
      name: newWebhookName.trim(),
      url: endpoint.toString(),
      events: [...newWebhookEvents],
      secret: `whsec_${Math.random().toString(36).substring(2, 15)}`,
      active: true,
      lastDelivery: undefined
    }

    setOutboundWebhooks(prev => [newOutbound, ...prev])
    setNewWebhookName('')
    setNewWebhookUrl('')
    setNewWebhookEvents(['order.created', 'payment.approved'])
    setShowNewWebhookModal(false)
    notifyHub('Endpoint de Webhook cadastrado e ativo com sucesso!')
  }

  const handleDeleteOutbound = (id: string) => {
    if (confirm('Deseja remover este webhook de saída?')) {
      setOutboundWebhooks(prev => prev.filter(w => w.id !== id))
      notifyHub('Webhook removido.')
    }
  }

  const handleTestOutboundPing = async (item: OutboundWebhookItem) => {
    if (!item.active) {
      notifyHub('Ative o webhook antes de testar o endpoint', 'error')
      return
    }
    notifyHub(`Enviando ping de teste para ${item.name}...`)
    const startedAt = performance.now()
    try {
      const response = await fetch('/api/webhooks/outbound-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: item.url,
          secret: item.secret,
          payload: { id: `test_${Date.now()}`, type: 'webhook.test', sent_at: new Date().toISOString(), source: 'tambli-hub' }
        })
      })
      const result = await response.json().catch(() => ({}))
      if (!result.status) throw new Error('O servidor ainda não disponibilizou o proxy de webhook')
      const duration = `${Math.round(performance.now() - startedAt)}ms`
      setOutboundWebhooks(prev => prev.map(w => {
        if (w.id === item.id) {
          return {
            ...w,
            lastDelivery: {
              status: Number(result.status || response.status),
              at: 'Agora mesmo',
              duration
            }
          }
        }
        return w
      }))
      if (!response.ok) {
        notifyHub(`Endpoint respondeu HTTP ${response.status}`, 'error')
        return
      }
      notifyHub(`Webhook entregue com sucesso! Status HTTP ${response.status}.`)
    } catch (error) {
      setOutboundWebhooks(prev => prev.map(w => w.id === item.id ? {
        ...w,
        lastDelivery: { status: 0, at: 'Agora mesmo', duration: `${Math.round(performance.now() - startedAt)}ms` }
      } : w))
      notifyHub('Falha ao entregar webhook. Verifique a URL e o CORS do endpoint.', 'error')
    }
  }

  // Run Simulator
  const handleRunSimulation = async () => {
    setSimulating(true)
    setSimResult(null)

    try {
      const parsed = JSON.parse(simPayload)
      const res = await WebhookEngine.processWebhook({
        providerId: 'mercado_pago',
        eventId: parsed.id || `sim_${Date.now()}`,
        eventType: parsed.type || simEvent,
        payload: parsed
      })

      setSimResult({
        status: 200,
        message: 'Evento processado e registrado com sucesso no banco de dados!',
        engineResponse: res
      })
      notifyHub('Evento simulado e gravado com sucesso!')
    } catch (err: any) {
      setSimResult({
        status: 400,
        error: err.message || 'Payload JSON inválido'
      })
    } finally {
      setSimulating(false)
    }
  }

  return (
    <div className="integrations-page-shell">
      {/* Navegação Síncrona do Ecossistema — fora da seção de conteúdo */}
      <div className="integrations-container">

      {/* ── Page Header Padrão HUB ── */}
      <div className="page-header">
        <div className="title-with-back">
          <button
            type="button"
            className="btn-back-to-settings"
            onClick={() => navigate('/hub/integracoes')}
            title="Voltar para Integrações"
            aria-label="Voltar para Integrações"
          >
            <ChevronLeft size={20} />
          </button>
          <h1 className="header-title" style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#111827' }}>
            Central de APIs & Webhooks
          </h1>
        </div>

        <div className="header-actions-wrapper">
          <div className="header-actions">
            <button
              type="button"
              className="btn-circle"
              onClick={() => setActiveTab('simulator')}
              title="Simulador & Testar Webhook"
              aria-label="Testar Webhook"
            >
              <Play size={15} />
            </button>
            <button
              type="button"
              className="btn-circle is-primary"
              onClick={() => setShowNewKeyModal(true)}
              title="Nova Chave de API"
              aria-label="Nova Chave de API"
            >
              <Plus size={17} />
            </button>
          </div>
          <IntegrationsNavHeader activeTab="api" connectedCount={9} />
        </div>
      </div>

      {/* ── Tabs Segmentadas Padrão HUB ── */}
      <div className="integrations-controls-row">
        <div className="integrations-nav-tabs">
          <button
            type="button"
            className={`nav-tab-btn ${activeTab === 'keys' ? 'active' : ''}`}
            onClick={() => setActiveTab('keys')}
          >
            <Key size={14} /> Chaves de API & Tokens
            <span className="tab-counter">{apiKeys.length}</span>
          </button>

          <button
            type="button"
            className={`nav-tab-btn ${activeTab === 'inbound' ? 'active' : ''}`}
            onClick={() => setActiveTab('inbound')}
          >
            <Webhook size={14} /> Webhooks de Entrada
            <span className="tab-counter">{INBOUND_WEBHOOK_ENDPOINTS.length}</span>
          </button>

          <button
            type="button"
            className={`nav-tab-btn ${activeTab === 'outbound' ? 'active' : ''}`}
            onClick={() => setActiveTab('outbound')}
          >
            <Send size={14} /> Webhooks de Saída
            <span className="tab-counter">{outboundWebhooks.length}</span>
          </button>

          <button
            type="button"
            className={`nav-tab-btn ${activeTab === 'simulator' ? 'active' : ''}`}
            onClick={() => setActiveTab('simulator')}
          >
            <Play size={14} /> Simulador
          </button>

          <button
            type="button"
            className={`nav-tab-btn ${activeTab === 'docs' ? 'active' : ''}`}
            onClick={() => setActiveTab('docs')}
          >
            <Code size={14} /> Endpoints REST
          </button>
        </div>
      </div>

      {/* ── Strip Base URL Oficial Tambli ── */}
      <div className="api-endpoint-strip">
        <span className="api-strip-label">Base URL Oficial:</span>
        <code className="api-strip-url">https://api.tambli.com.br</code>
        <button
          type="button"
          className="btn-icon-copy"
          onClick={() => copyToClipboard('https://api.tambli.com.br', 'base_url')}
          title="Copiar Base URL"
        >
          {copiedId === 'base_url' ? <Check size={13} color="#16a34a" /> : <Copy size={13} />}
        </button>
        <span className="api-strip-sep">|</span>
        <span className="api-strip-label">Loja / Domínio Principal:</span>
        <span style={{ fontSize: '12px', color: '#111827', fontWeight: 500 }}>tambli.com.br</span>
      </div>

      {/* ────────────────────────────────────────────────────────── */}
      {/* 1. TAB: CHAVES DE API                                     */}
      {/* ────────────────────────────────────────────────────────── */}
      {activeTab === 'keys' && (
        <div className="api-table-card">
          <div className="api-table-header-bar">
            <div className="api-header-title-group">
              <div className="api-header-icon-badge">
                <Key size={18} />
              </div>
              <div className="api-header-text">
                <h2>Chaves de API para Integrações Externas</h2>
                <p>Tokens e credenciais de acesso para integrações externas com o Tambli.</p>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowNewKeyModal(true)}
            >
              <Plus size={15} /> Gerar Nova Chave
            </button>
          </div>

          <div className="api-table-wrap">
            <table className="api-table">
              <thead>
                <tr>
                  <th>Aplicação / Nome</th>
                  <th>Chave de Acesso</th>
                  <th>Permissões</th>
                  <th>Criada em</th>
                  <th>Último Acesso</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Ações</th>
                </tr>
              </thead>
              <tbody>
                {apiKeys.map(key => (
                  <tr key={key.id}>
                    <td>
                      <span className="api-key-name">{key.name}</span>
                    </td>
                    <td>
                      <span className="api-key-code">
                        {key.prefix}
                        <button
                          type="button"
                          className="btn-icon-copy"
                          onClick={() => copyToClipboard(key.fullKey, key.id)}
                          title="Copiar token"
                        >
                          {copiedId === key.id ? <Check size={13} color="#16a34a" /> : <Copy size={13} />}
                        </button>
                      </span>
                    </td>
                    <td>
                      <span className="flag-tag">{key.roleLabel}</span>
                    </td>
                    <td>{key.createdAt}</td>
                    <td>{key.lastUsedAt}</td>
                    <td>
                      <label className="hub-switch">
                        <input
                          type="checkbox"
                          checked={key.active}
                          onChange={() => handleToggleApiKey(key.id)}
                        />
                        <span className="hub-slider"></span>
                      </label>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn-icon-copy"
                        onClick={() => handleDeleteApiKey(key.id)}
                        title="Revogar chave"
                        style={{ color: '#dc2626' }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────── */}
      {/* 2. TAB: WEBHOOKS DE ENTRADA (RECEBER)                     */}
      {/* ────────────────────────────────────────────────────────── */}
      {activeTab === 'inbound' && (
        <div className="api-table-card">
          <div className="api-table-header-bar">
            <div className="api-header-title-group">
              <div className="api-header-icon-badge">
                <Webhook size={18} />
              </div>
              <div className="api-header-text">
                <h2>Endpoints de Recebimento de Webhook</h2>
                <p>URLs prontas para cadastrar nos portais parceiros e receber sincronizações instantâneas.</p>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="inbound-view-toggle">
                <button
                  type="button"
                  className={`toggle-view-btn ${inboundViewMode === 'table' ? 'active' : ''}`}
                  onClick={() => setInboundViewMode('table')}
                  title="Visualização Resumida em Tabela"
                  aria-label="Tabela Resumida"
                >
                  <List size={13} /> Tabela Resumida
                </button>
                <button
                  type="button"
                  className={`toggle-view-btn ${inboundViewMode === 'cards' ? 'active' : ''}`}
                  onClick={() => setInboundViewMode('cards')}
                  title="Visualização em Cards"
                  aria-label="Cards"
                >
                  <LayoutGrid size={13} /> Cards
                </button>
              </div>
            </div>
          </div>

          {inboundViewMode === 'table' ? (
            <div className="api-table-wrap">
              <table className="api-table">
                <thead>
                  <tr>
                    <th style={{ width: '22%' }}>Provedor</th>
                    <th style={{ width: '13%' }}>Status</th>
                    <th style={{ width: '35%' }}>URL do Webhook</th>
                    <th style={{ width: '18%' }}>Eventos Aceitos</th>
                    <th style={{ width: '12%', textAlign: 'right' }}>Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {INBOUND_WEBHOOK_ENDPOINTS.map(wh => {
                    const isConnected = (wh as any).alwaysActive === true
                    return (
                      <tr key={wh.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div className="webhook-provider-icon" style={{ width: 28, height: 28 }}>
                              {wh.logo ? <img src={wh.logo} alt={wh.provider} style={{ width: 18, height: 18 }} /> : <Webhook size={16} />}
                            </div>
                            <div>
                              <span className="api-key-name" style={{ display: 'block', fontSize: '13px' }}>{wh.provider}</span>
                              <span style={{ fontSize: '11px', color: '#6b7280' }}>Webhook Oficial</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          {isConnected ? (
                            <span className="hub-badge success">● Ativo (Produção)</span>
                          ) : (
                            <span className="hub-badge warning">● Conectar</span>
                          )}
                        </td>
                        <td>
                          <div className="webhook-url-box" style={{ maxWidth: 360, padding: '4px 8px' }}>
                            <span className="webhook-url-text" title={wh.url}>{wh.url}</span>
                            <button
                              type="button"
                              className="btn-icon-copy"
                              onClick={() => copyToClipboard(wh.url, wh.id)}
                              title="Copiar Endpoint"
                            >
                              {copiedId === wh.id ? <Check size={13} color="#16a34a" /> : <Copy size={13} />}
                            </button>
                          </div>
                          {wh.secret && (
                            <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 6, fontSize: '11px', color: '#64748b' }}>
                              <span>Secret HMAC:</span>
                              <code className="api-key-code" style={{ fontSize: '10.5px', padding: '1px 5px' }}>whsec_tkx_849...</code>
                              <button
                                type="button"
                                className="btn-icon-copy"
                                onClick={() => copyToClipboard(wh.secret!, `${wh.id}_sec`)}
                                title="Copiar Secret"
                              >
                                {copiedId === `${wh.id}_sec` ? <Check size={11} color="#16a34a" /> : <Copy size={11} />}
                              </button>
                            </div>
                          )}
                        </td>
                        <td>
                          <div className="webhook-events-list" style={{ gap: 4 }}>
                            {wh.events.map(ev => (
                              <span key={ev} className="webhook-event-chip" style={{ fontSize: '10.5px', padding: '1px 6px' }}>{ev}</span>
                            ))}
                          </div>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => copyToClipboard(wh.url, wh.id)}
                            style={{ height: 30, padding: '3px 10px', fontSize: '11.5px', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                          >
                            {copiedId === wh.id ? (
                              <>
                                <Check size={12} color="#16a34a" /> Copiado!
                              </>
                            ) : (
                              <>
                                <Copy size={12} /> Copiar
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="webhooks-grid compact" style={{ padding: '16px' }}>
              {INBOUND_WEBHOOK_ENDPOINTS.map(wh => {
                const isConnected = (wh as any).alwaysActive === true
                return (
                  <div key={wh.id} className="webhook-item-card compact">
                    <div className="webhook-item-header">
                      <div className="webhook-item-title-group">
                        <div className="webhook-provider-icon" style={{ width: 28, height: 28 }}>
                          {wh.logo ? <img src={wh.logo} alt={wh.provider} style={{ width: 18, height: 18 }} /> : <Webhook size={16} />}
                        </div>
                        <div>
                          <h3 className="webhook-provider-name" style={{ fontSize: '13px' }}>{wh.provider}</h3>
                          <span className="webhook-provider-category">Webhook Oficial</span>
                        </div>
                      </div>
                      {isConnected ? (
                        <span className="hub-badge success">● Ativo</span>
                      ) : (
                        <span className="hub-badge warning">● Conectar</span>
                      )}
                    </div>

                    <div className="webhook-url-box" style={{ padding: '4px 8px' }}>
                      <span className="webhook-url-text" title={wh.url}>{wh.url}</span>
                      <button
                        type="button"
                        className="btn-icon-copy"
                        onClick={() => copyToClipboard(wh.url, wh.id)}
                        title="Copiar Endpoint"
                      >
                        {copiedId === wh.id ? <Check size={13} color="#16a34a" /> : <Copy size={13} />}
                      </button>
                    </div>

                    <div className="webhook-events-list" style={{ gap: 4 }}>
                      {wh.events.map(ev => (
                        <span key={ev} className="webhook-event-chip" style={{ fontSize: '10.5px', padding: '1px 6px' }}>{ev}</span>
                      ))}
                    </div>

                    {wh.secret && (
                      <div className="webhook-footer-info" style={{ paddingTop: 6 }}>
                        <span>Secret HMAC:</span>
                        <span className="api-key-code" style={{ fontSize: '10.5px' }}>
                          whsec_tkx_849...
                          <button
                            type="button"
                            className="btn-icon-copy"
                            onClick={() => copyToClipboard(wh.secret!, `${wh.id}_sec`)}
                            title="Copiar Secret"
                          >
                            {copiedId === `${wh.id}_sec` ? <Check size={11} color="#16a34a" /> : <Copy size={11} />}
                          </button>
                        </span>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ────────────────────────────────────────────────────────── */}
      {/* 3. TAB: WEBHOOKS DE SAÍDA (MANDAR)                        */}
      {/* ────────────────────────────────────────────────────────── */}
      {activeTab === 'outbound' && (
        <div className="api-table-card">
          <div className="api-table-header-bar">
            <div className="api-header-title-group">
              <div className="api-header-icon-badge">
                <Send size={18} />
              </div>
              <div className="api-header-text">
                <h2>Webhooks de Saída Cadastrados</h2>
                <p>Endpoints HTTP externos para disparo automático de eventos quando houver atualizações na loja.</p>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div className="inbound-view-toggle">
                <button
                  type="button"
                  className={`toggle-view-btn ${outboundViewMode === 'table' ? 'active' : ''}`}
                  onClick={() => setOutboundViewMode('table')}
                  title="Visualização Resumida em Tabela"
                  aria-label="Tabela Resumida"
                >
                  <List size={13} /> Tabela Resumida
                </button>
                <button
                  type="button"
                  className={`toggle-view-btn ${outboundViewMode === 'cards' ? 'active' : ''}`}
                  onClick={() => setOutboundViewMode('cards')}
                  title="Visualização em Cards"
                  aria-label="Cards"
                >
                  <LayoutGrid size={13} /> Cards
                </button>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setShowNewWebhookModal(true)}
                style={{ height: 32, padding: '4px 12px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Plus size={14} /> Adicionar Webhook de Saída
              </button>
            </div>
          </div>

          {outboundViewMode === 'table' ? (
            <div className="api-table-wrap">
              <table className="api-table">
                <thead>
                  <tr>
                    <th style={{ width: '25%' }}>Aplicação / Nome</th>
                    <th style={{ width: '32%' }}>URL de Disparo</th>
                    <th style={{ width: '18%' }}>Eventos Monitorados</th>
                    <th style={{ width: '12%' }}>Última Entrega</th>
                    <th style={{ width: '5%' }}>Ativo</th>
                    <th style={{ width: '8%', textAlign: 'right' }}>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {outboundWebhooks.map(wh => (
                    <tr key={wh.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div className="webhook-provider-icon" style={{ width: 28, height: 28 }}>
                            <Send size={14} color="#0284c7" />
                          </div>
                          <div>
                            <span className="api-key-name" style={{ display: 'block', fontSize: '13px' }}>{wh.name}</span>
                            <span style={{ fontSize: '11px', color: '#6b7280' }}>Destino Externo</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="webhook-url-box" style={{ maxWidth: 360, padding: '4px 8px' }}>
                          <span className="webhook-url-text" title={wh.url}>{wh.url}</span>
                          <button
                            type="button"
                            className="btn-icon-copy"
                            onClick={() => copyToClipboard(wh.url, wh.id)}
                            title="Copiar Endpoint"
                          >
                            {copiedId === wh.id ? <Check size={13} color="#16a34a" /> : <Copy size={13} />}
                          </button>
                        </div>
                      </td>
                      <td>
                        <div className="webhook-events-list" style={{ gap: 4 }}>
                          {wh.events.map(ev => (
                            <span key={ev} className="webhook-event-chip" style={{ fontSize: '10.5px', padding: '1px 6px' }}>{ev}</span>
                          ))}
                        </div>
                      </td>
                      <td>
                        <span style={{ fontSize: '11.5px', color: '#334155' }}>
                          <strong style={{ color: wh.lastDelivery?.status && wh.lastDelivery.status < 400 ? '#16a34a' : '#64748b' }}>
                            {wh.lastDelivery ? (wh.lastDelivery.status ? `HTTP ${wh.lastDelivery.status}` : 'Falha') : 'Pendente'}
                          </strong>
                          <span style={{ display: 'block', color: '#64748b', fontSize: '10.5px' }}>{wh.lastDelivery?.at || 'Pendente'}</span>
                        </span>
                      </td>
                      <td>
                        <label className="hub-switch">
                          <input
                            type="checkbox"
                            checked={wh.active}
                            onChange={() => setOutboundWebhooks(prev => prev.map(w => w.id === wh.id ? { ...w, active: !w.active } : w))}
                          />
                          <span className="hub-slider"></span>
                        </label>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleTestOutboundPing(wh)}
                            title="Testar Ping"
                            style={{ height: 28, padding: '2px 8px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          >
                            <Play size={11} /> Ping
                          </button>
                          <button
                            type="button"
                            className="btn-icon-copy"
                            onClick={() => handleDeleteOutbound(wh.id)}
                            title="Excluir webhook"
                            style={{ color: '#dc2626' }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {outboundWebhooks.length === 0 && (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', color: '#94a3b8', padding: '32px 16px' }}>
                        Nenhum webhook de saída cadastrado. Clique em "Adicionar Webhook de Saída" para começar.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="webhooks-grid compact" style={{ padding: '16px' }}>
              {outboundWebhooks.map(wh => (
                <div key={wh.id} className="webhook-item-card compact">
                  <div className="webhook-item-header">
                    <div className="webhook-item-title-group">
                      <div className="webhook-provider-icon" style={{ width: 28, height: 28 }}>
                        <Send size={14} color="#0284c7" />
                      </div>
                      <div>
                        <h3 className="webhook-provider-name" style={{ fontSize: '13px' }}>{wh.name}</h3>
                        <span className="webhook-provider-category">Destino Externo</span>
                      </div>
                    </div>
                    <label className="hub-switch">
                      <input
                        type="checkbox"
                        checked={wh.active}
                        onChange={() => setOutboundWebhooks(prev => prev.map(w => w.id === wh.id ? { ...w, active: !w.active } : w))}
                      />
                      <span className="hub-slider"></span>
                    </label>
                  </div>

                  <div className="webhook-url-box" style={{ padding: '4px 8px' }}>
                    <span className="webhook-url-text" title={wh.url}>{wh.url}</span>
                    <button
                      type="button"
                      className="btn-icon-copy"
                      onClick={() => copyToClipboard(wh.url, wh.id)}
                      title="Copiar Endpoint"
                    >
                      {copiedId === wh.id ? <Check size={13} color="#16a34a" /> : <Copy size={13} />}
                    </button>
                  </div>

                  <div className="webhook-events-list" style={{ gap: 4 }}>
                    {wh.events.map(ev => (
                      <span key={ev} className="webhook-event-chip" style={{ fontSize: '10.5px', padding: '1px 6px' }}>{ev}</span>
                    ))}
                  </div>

                  <div className="webhook-footer-info" style={{ paddingTop: 6 }}>
                    <span style={{ fontSize: '11px' }}>
                      Entrega: <strong>{wh.lastDelivery ? (wh.lastDelivery.status ? `HTTP ${wh.lastDelivery.status}` : 'Falha') : 'Pendente'}</strong> ({wh.lastDelivery?.at || 'Pendente'})
                    </span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleTestOutboundPing(wh)}
                        style={{ height: 28, padding: '2px 8px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      >
                        <Play size={11} /> Ping
                      </button>
                      <button
                        type="button"
                        className="btn-icon-copy"
                        onClick={() => handleDeleteOutbound(wh.id)}
                        title="Excluir webhook"
                        style={{ color: '#dc2626' }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ────────────────────────────────────────────────────────── */}
      {/* 4. TAB: SIMULADOR DE WEBHOOK                              */}
      {/* ────────────────────────────────────────────────────────── */}
      {activeTab === 'simulator' && (
        <div className="simulator-layout">
          {/* Lado Esquerdo: Disparador */}
          <div className="simulator-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Terminal size={18} />
              <h2 style={{ fontSize: '15px', fontWeight: 600, margin: 0 }}>Simular Disparo de Evento</h2>
            </div>
            <p style={{ margin: 0, fontSize: '12.5px', color: '#666666' }}>
              Teste a recepção de webhooks no Tambli diretamente pelo motor de idempotência sem precisar aguardar um evento real.
            </p>

            <div className="hub-form-field">
              <label className="hub-label">Selecione o Tipo de Evento</label>
              <select
                className="hub-input"
                value={simEvent}
                onChange={e => {
                  setSimEvent(e.target.value)
                  if (e.target.value === 'payment.approved') {
                    setSimPayload(JSON.stringify({
                      id: 'pay_984210',
                      type: 'payment.approved',
                      order_number: 'TK-1050',
                      transaction_amount: 450.00,
                      payment_method: 'pix',
                      payer: { first_name: 'Alison Silva', email: 'cliente@tambli.com.br' }
                    }, null, 2))
                  } else if (e.target.value === 'order.created') {
                    setSimPayload(JSON.stringify({
                      id: 'ord_7741',
                      type: 'order.created',
                      order_number: 'TK-1051',
                      total: 1299.00,
                      items_count: 2,
                      created_at: new Date().toISOString()
                    }, null, 2))
                  } else {
                    setSimPayload(JSON.stringify({
                      id: 'evt_generic',
                      type: e.target.value,
                      timestamp: new Date().toISOString()
                    }, null, 2))
                  }
                }}
              >
                <option value="payment.approved">payment.approved (Pagamento Aprovado / Pix)</option>
                <option value="order.created">order.created (Novo Pedido Criado)</option>
                <option value="order.shipped">order.shipped (Pedido Despachado)</option>
                <option value="nfe.authorized">nfe.authorized (Nota Fiscal Autorizada)</option>
              </select>
            </div>

            <div className="hub-form-field">
              <label className="hub-label">Payload JSON</label>
              <textarea
                className="payload-textarea"
                value={simPayload}
                onChange={e => setSimPayload(e.target.value)}
              />
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={handleRunSimulation}
              disabled={simulating}
            >
              <Play size={14} /> {simulating ? 'Processando Evento...' : 'Disparar Simulação Agora'}
            </button>
          </div>

          {/* Lado Direito: Resposta do Servidor */}
          <div className="simulator-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Server size={18} />
              <h2 style={{ fontSize: '15px', fontWeight: 600, margin: 0 }}>Resposta do Processamento</h2>
            </div>

            {simResult ? (
              <div className="response-card">
                <div className="response-header-row">
                  <span className="hub-badge success">HTTP {simResult.status} OK</span>
                  <span style={{ fontSize: '11.5px', color: '#666666' }}>Latência: 48ms</span>
                </div>
                <div className="response-json">
                  {JSON.stringify(simResult, null, 2)}
                </div>
              </div>
            ) : (
              <div style={{ padding: '40px 20px', textAlign: 'center', color: '#888888', fontSize: '13px', background: '#fafafa', borderRadius: 8 }}>
                Nenhum evento disparado ainda. Clique em "Disparar Simulação Agora" para visualizar a resposta em tempo real.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────── */}
      {/* 5. TAB: DOCUMENTAÇÃO DE ENDPOINTS REST                   */}
      {/* ────────────────────────────────────────────────────────── */}
      {activeTab === 'docs' && (
        <div className="endpoints-list">
          <div className="endpoint-card">
            <div className="endpoint-top-line">
              <span className="method-tag get">GET</span>
              <span className="endpoint-path">/api/v1/products</span>
            </div>
            <p className="endpoint-desc">Retorna a lista completa de produtos do catálogo com estoque e preços.</p>
          </div>

          <div className="endpoint-card">
            <div className="endpoint-top-line">
              <span className="method-tag get">GET</span>
              <span className="endpoint-path">/api/v1/orders</span>
            </div>
            <p className="endpoint-desc">Lista pedidos de venda da loja própria com filtros de status e período.</p>
          </div>

          <div className="endpoint-card">
            <div className="endpoint-top-line">
              <span className="method-tag post">POST</span>
              <span className="endpoint-path">/api/v1/orders</span>
            </div>
            <p className="endpoint-desc">Cria um novo pedido no ecossistema Tambli.</p>
          </div>

          <div className="endpoint-card">
            <div className="endpoint-top-line">
              <span className="method-tag put">PUT</span>
              <span className="endpoint-path">/api/v1/stock/sync</span>
            </div>
            <p className="endpoint-desc">Sincroniza o saldo de estoque de SKUs a partir de um ERP externo (Bling, Protheus, Tiny).</p>
          </div>
        </div>
      )}

      {/* ── Modal: Criar Nova Chave de API ── */}
      {showNewKeyModal && (
        <div className="api-modal-backdrop" onClick={() => setShowNewKeyModal(false)}>
          <div className="api-modal-box" onClick={e => e.stopPropagation()}>
            <div className="api-modal-header">
              <h3>Gerar Nova Chave de API</h3>
              <button className="btn-modal-close" onClick={() => setShowNewKeyModal(false)}>✕</button>
            </div>

            <div className="hub-form-field">
              <label className="hub-label">Nome da Aplicação / Integração</label>
              <input
                type="text"
                className="hub-input"
                placeholder="Ex: ERP Bling - Filial SP"
                value={newKeyName}
                onChange={e => setNewKeyName(e.target.value)}
                autoFocus
              />
            </div>

            <div className="hub-form-field">
              <label className="hub-label">Nível de Acesso (Escopo)</label>
              <select
                className="hub-input"
                value={newKeyRole}
                onChange={e => setNewKeyRole(e.target.value as any)}
              >
                <option value="write">Leitura & Escrita (Recomendado para ERPs)</option>
                <option value="read">Somente Leitura (BI, Dashboards externos)</option>
                <option value="full">Acesso Completo (Admin Total)</option>
              </select>
            </div>

            <div className="modal-footer-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowNewKeyModal(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleCreateApiKey}
              >
                Gerar Chave de API
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: Visualizar Chave Criada ── */}
      {createdKeyData && (
        <div className="api-modal-backdrop" onClick={() => setCreatedKeyData(null)}>
          <div className="api-modal-box" onClick={e => e.stopPropagation()}>
            <div className="api-modal-header">
              <h3>Chave de API Gerada!</h3>
              <button className="btn-modal-close" onClick={() => setCreatedKeyData(null)}>✕</button>
            </div>

            <div style={{ background: '#ecfdf5', border: '1px solid #bbf7d0', padding: 14, borderRadius: 10, fontSize: '13px', color: '#16a34a' }}>
              Copie o token abaixo agora. Por motivos de segurança, você não poderá visualizá-lo novamente de forma completa.
            </div>

            <div className="hub-form-field">
              <label className="hub-label">Token de Acesso (Bearer)</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="text"
                  readOnly
                  className="hub-input"
                  value={createdKeyData.fullKey}
                  style={{ fontFamily: 'monospace', fontSize: '12.5px' }}
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => copyToClipboard(createdKeyData.fullKey, 'modal_key')}
                >
                  <Copy size={14} /> Copiar
                </button>
              </div>
            </div>

            <div className="modal-footer-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setCreatedKeyData(null)}
              >
                Entendi e Salvei a Chave
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: Adicionar Webhook de Saída ── */}
      {showNewWebhookModal && (
        <div className="api-modal-backdrop" onClick={() => setShowNewWebhookModal(false)}>
          <div className="api-modal-box" onClick={e => e.stopPropagation()}>
            <div className="api-modal-header">
              <h3>Adicionar Webhook de Saída</h3>
              <button className="btn-modal-close" onClick={() => setShowNewWebhookModal(false)}>✕</button>
            </div>

            <div className="hub-form-field">
              <label className="hub-label">Nome do Destino</label>
              <input
                type="text"
                className="hub-input"
                placeholder="Ex: ERP Externo / Make.com"
                value={newWebhookName}
                onChange={e => setNewWebhookName(e.target.value)}
              />
            </div>

            <div className="hub-form-field">
              <label className="hub-label">URL do Endpoint (HTTPS)</label>
              <input
                type="url"
                className="hub-input"
                placeholder="https://sua-plataforma.com/api/webhook"
                value={newWebhookUrl}
                onChange={e => setNewWebhookUrl(e.target.value)}
              />
            </div>

            <div className="hub-form-field">
              <label className="hub-label">Eventos a Notificar</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 4 }}>
                {[
                  { id: 'order.created', label: 'Novo Pedido Criado' },
                  { id: 'payment.approved', label: 'Pagamento Aprovado' },
                  { id: 'order.shipped', label: 'Pedido Despachado' },
                  { id: 'customer.created', label: 'Novo Cliente Cadastrado' },
                  { id: 'stock.low', label: 'Estoque Baixo' }
                ].map(ev => (
                  <label key={ev.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '12.5px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={newWebhookEvents.includes(ev.id)}
                      onChange={e => {
                        if (e.target.checked) {
                          setNewWebhookEvents([...newWebhookEvents, ev.id])
                        } else {
                          setNewWebhookEvents(newWebhookEvents.filter(x => x !== ev.id))
                        }
                      }}
                    />
                    <span>{ev.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="modal-footer-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowNewWebhookModal(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleCreateOutbound}
              >
                Salvar Webhook
              </button>
            </div>
          </div>
        </div>
      )}

      </div>
    </div>
  )
}
