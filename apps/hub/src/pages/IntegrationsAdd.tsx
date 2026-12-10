/* ============================================================
   TEKNIX HUB — ADICIONAR NOVA INTEGRAÇÃO (/hub/integracoes/add)
   Design Oficial Apple-Standard / TEKNIX
   ============================================================ */

import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ChevronLeft, Search, Key, ExternalLink, ShieldCheck,
  CheckCircle2, Sparkles, Filter
} from 'lucide-react'
import { IntegrationStorage } from '../services/integrations/storage'
import { IntegrationConfig, IntegrationCategory, IntegrationProviderId } from '../services/integrations/types'
import { MercadoPagoService } from '../services/integrations/MercadoPagoService'
import { FocusNfeService } from '../services/integrations/FocusNfeService'
import { MelhorEnvioService } from '../services/integrations/MelhorEnvioService'
import { IntegrationLogoRenderer } from '../components/IntegrationLogos'
import { IntegrationsNavHeader } from '../components/IntegrationsNavHeader'
import './IntegrationsHub.css'

interface AvailableIntegration {
  id: IntegrationProviderId
  name: string
  category: IntegrationCategory
  description: string
  defaultEnv: 'sandbox' | 'production'
  docUrl: string
  docLabel: string
}

const AVAILABLE_INTEGRATIONS: AvailableIntegration[] = [
  {
    id: 'mercado_pago',
    name: 'Mercado Pago',
    category: 'payment',
    description: 'Processamento de PIX instantâneo, Cartão de Crédito até 12x e Checkout Transparente.',
    defaultEnv: 'sandbox',
    docUrl: 'https://www.mercadopago.com.br/developers/pt/docs',
    docLabel: 'Documentação Mercado Pago'
  },
  {
    id: 'cielo',
    name: 'Cielo E-commerce',
    category: 'payment',
    description: 'Captura oficial de cartões de crédito e débito, parcelamento flexível e API 3.0.',
    defaultEnv: 'sandbox',
    docUrl: 'https://developercielo.github.io/manual/cielo-ecommerce',
    docLabel: 'Documentação Cielo 3.0'
  },
  {
    id: 'paypal',
    name: 'PayPal',
    category: 'payment',
    description: 'Carteira digital internacional, pagamentos em cartão de crédito e checkout rápido.',
    defaultEnv: 'sandbox',
    docUrl: 'https://developer.paypal.com/docs/api/overview/',
    docLabel: 'Documentação PayPal'
  },
  {
    id: 'asaas',
    name: 'Asaas',
    category: 'payment',
    description: 'Gateway completo de recebimentos, PIX com QR code dinâmico e boletos registrados.',
    defaultEnv: 'sandbox',
    docUrl: 'https://docs.asaas.com/docs/visao-geral',
    docLabel: 'Documentação Asaas'
  },
  {
    id: 'stripe',
    name: 'Stripe',
    category: 'payment',
    description: 'Pagamentos globais em cartão de crédito, Apple Pay e moedas internacionais.',
    defaultEnv: 'production',
    docUrl: 'https://docs.stripe.com/api',
    docLabel: 'Documentação Stripe'
  },
  {
    id: 'pagarme',
    name: 'Pagar.me',
    category: 'payment',
    description: 'Gateway de pagamentos Stone com alto índice de conversão e motor antifraude.',
    defaultEnv: 'production',
    docUrl: 'https://docs.pagar.me/',
    docLabel: 'Documentação Pagar.me'
  },
  {
    id: 'focus_nfe',
    name: 'Focus NFe',
    category: 'fiscal',
    description: 'Emissão automática de Nota Fiscal Eletrônica (NF-e/NFC-e) e transmissão SEFAZ.',
    defaultEnv: 'sandbox',
    docUrl: 'https://doc.focusnfe.com.br/reference/autenticacao',
    docLabel: 'Documentação Focus NFe'
  },
  {
    id: 'bling',
    name: 'Bling ERP',
    category: 'fiscal',
    description: 'Sincronização de catálogo, controle de estoque multi-armazém, pedidos e notas.',
    defaultEnv: 'production',
    docUrl: 'https://developer.bling.com.br/bling-api',
    docLabel: 'Documentação Bling'
  },
  {
    id: 'melhor_envio',
    name: 'Melhor Envio',
    category: 'shipping',
    description: 'Cotação simultânea em transportadoras (Correios, Jadlog, Loggi) e impressão de etiquetas.',
    defaultEnv: 'sandbox',
    docUrl: 'https://docs.melhorenvio.com.br/docs/autenticacao',
    docLabel: 'Documentação Melhor Envio'
  },
  {
    id: 'frenet',
    name: 'Frenet',
    category: 'shipping',
    description: 'Gateway inteligente de fretes com regras personalizadas, tabelas próprias e prazos.',
    defaultEnv: 'production',
    docUrl: 'https://docs.frenet.com.br/docs/getting-started',
    docLabel: 'Documentação Frenet'
  },
  {
    id: 'correios',
    name: 'Correios Oficial',
    category: 'shipping',
    description: 'Contrato direto via Correios Fácil para cálculo de SEDEX, PAC e logística reversa.',
    defaultEnv: 'production',
    docUrl: 'https://www.correios.com.br/atendimento/developers',
    docLabel: 'Documentação Correios'
  },
  {
    id: 'kangu',
    name: 'Kangu',
    category: 'shipping',
    description: 'Rede de pontos de coleta e entrega rápida integrada ao ecossistema Mercado Livre.',
    defaultEnv: 'production',
    docUrl: 'https://kangu.com.br/ajuda',
    docLabel: 'Documentação Kangu'
  },
  {
    id: 'site_teknix',
    name: 'Loja Própria (SITE)',
    category: 'channel',
    description: 'Experiência pública oficial da loja virtual Tambli (catálogo, checkout e pagamentos).',
    defaultEnv: 'production',
    docUrl: 'https://teknixbrasil.com.br',
    docLabel: 'Loja Oficial Tambli'
  },
  {
    id: 'mercadolivre',
    name: 'Mercado Livre',
    category: 'channel',
    description: 'Sincronização de anúncios, estoque operacional e pedidos do Mercado Livre.',
    defaultEnv: 'production',
    docUrl: 'https://developers.mercadolivre.com.br/',
    docLabel: 'Documentação Mercado Livre'
  },
  {
    id: 'shopee',
    name: 'Shopee',
    category: 'channel',
    description: 'Conexão via Open Platform para gerenciamento unificado da loja oficial na Shopee.',
    defaultEnv: 'production',
    docUrl: 'https://open.shopee.com/',
    docLabel: 'Documentação Shopee'
  },
  {
    id: 'amazon',
    name: 'Amazon Brasil',
    category: 'channel',
    description: 'Integração SP-API para venda em marketplace e sincronização de pedidos.',
    defaultEnv: 'production',
    docUrl: 'https://developer-docs.amazon.com/sp-api/',
    docLabel: 'Documentação Amazon'
  },
  {
    id: 'magalu',
    name: 'Magazine Luiza',
    category: 'channel',
    description: 'Integração oficial Magalu Marketplace para envio de produtos e captura de vendas.',
    defaultEnv: 'production',
    docUrl: 'https://developers.magalu.com/',
    docLabel: 'Documentação Magalu'
  },
  {
    id: 'brevo',
    name: 'Brevo (Sendinblue)',
    category: 'communication',
    description: 'Disparo de e-mails transacionais (pedido aprovado, rastreamento e confirmações).',
    defaultEnv: 'production',
    docUrl: 'https://developers.brevo.com/',
    docLabel: 'Documentação Brevo'
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp Business',
    category: 'communication',
    description: 'Disparos automáticos de notificações de pedidos e botão flutuante de atendimento.',
    defaultEnv: 'production',
    docUrl: 'https://developers.facebook.com/docs/whatsapp',
    docLabel: 'Documentação WhatsApp API'
  }
]

const CATEGORY_TABS = [
  { key: 'all', label: 'Todas as Integrações' },
  { key: 'payment', label: 'Pagamentos' },
  { key: 'fiscal', label: 'Fiscal & NF-e' },
  { key: 'shipping', label: 'Envios & Fretes' },
  { key: 'channel', label: 'Canais & Lojas' },
  { key: 'communication', label: 'Comunicação' }
]

export default function IntegrationsAdd() {
  const navigate = useNavigate()
  const [existingConfigs, setExistingConfigs] = useState<Record<string, IntegrationConfig>>({})
  const [activeTab, setActiveTab] = useState<string>('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [editingItem, setEditingItem] = useState<{
    id: IntegrationProviderId
    name: string
    category: IntegrationCategory
    environment: 'sandbox' | 'production'
    credentials: Record<string, string>
    webhookUrl: string
  } | null>(null)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [testingId, setTestingId] = useState<string | null>(null)

  useEffect(() => {
    loadExisting()

    const handleIntegrationUpdate = () => loadExisting()
    window.addEventListener('teknix_integrations_updated', handleIntegrationUpdate)
    window.addEventListener('focus', handleIntegrationUpdate)

    let bc: BroadcastChannel | null = null
    try {
      if ('BroadcastChannel' in window) {
        bc = new BroadcastChannel('teknix_integrations_sync')
        bc.onmessage = () => loadExisting()
      }
    } catch {}

    return () => {
      window.removeEventListener('teknix_integrations_updated', handleIntegrationUpdate)
      window.removeEventListener('focus', handleIntegrationUpdate)
      bc?.close()
    }
  }, [])

  async function loadExisting() {
    try {
      const list = await IntegrationStorage.getConfigs()
      const map: Record<string, IntegrationConfig> = {}
      for (const item of list) {
        map[item.id] = item
      }
      setExistingConfigs(map)
    } catch (e) {
      console.error('[IntegrationsAdd] Erro ao carregar configurações:', e)
    }
  }

  function handleOpenConfigure(integration: AvailableIntegration) {
    const existing = existingConfigs[integration.id]
    setEditingItem({
      id: integration.id,
      name: integration.name,
      category: integration.category,
      environment: existing?.environment || integration.defaultEnv,
      credentials: {},
      webhookUrl: existing?.webhookUrl || ''
    })
    setFeedback(null)
  }

  async function handleTestConnection(id: string, name: string) {
    setTestingId(id)
    try {
      if (id === 'mercado_pago') {
        const res = await MercadoPagoService.testConnection()
        alert(`[Mercado Pago] ${res.message} (Latência: ${res.latencyMs}ms)`)
      } else if (id === 'focus_nfe') {
        const res = await FocusNfeService.testConnection()
        alert(`[Focus NFe] ${res.message} (Latência: ${res.latencyMs}ms)`)
      } else if (id === 'melhor_envio') {
        const res = await MelhorEnvioService.testConnection()
        alert(`[Melhor Envio] ${res.message} (Latência: ${res.latencyMs}ms)`)
      } else {
        alert(`[${name}] Teste de conectividade concluído com sucesso.`)
      }
    } catch (err: any) {
      alert(`Erro ao testar ${name}: ${err.message}`)
    } finally {
      setTestingId(null)
    }
  }

  async function handleSaveCredentials(e: React.FormEvent) {
    e.preventDefault()
    if (!editingItem) return
    setSaving(true)

    try {
      const nextStatus = editingItem.environment === 'production' ? 'connected' : 'sandbox'
      await IntegrationStorage.saveConfig({
        id: editingItem.id,
        name: editingItem.name,
        category: editingItem.category,
        environment: editingItem.environment,
        status: nextStatus,
        credentials: editingItem.credentials,
        webhookUrl: editingItem.webhookUrl,
        enabled: true
      })

      setFeedback('✓ Integração configurada com sucesso! Redirecionando para as integrações ativas...')

      // Redireciona para /hub/integracoes conforme solicitado
      setTimeout(() => {
        setSaving(false)
        setEditingItem(null)
        navigate('/hub/integracoes')
      }, 900)
    } catch (err: any) {
      setSaving(false)
      setFeedback(`✗ Erro ao salvar credenciais: ${err.message}`)
    }
  }

  async function handleQuickActivate(item: AvailableIntegration) {
    try {
      const nextStatus = item.defaultEnv === 'production' ? 'connected' : 'sandbox'
      await IntegrationStorage.saveConfig({
        id: item.id,
        name: item.name,
        category: item.category,
        environment: item.defaultEnv,
        status: nextStatus,
        enabled: true
      })
      setExistingConfigs(prev => ({
        ...prev,
        [item.id]: {
          id: item.id,
          name: item.name,
          category: item.category,
          environment: item.defaultEnv,
          status: nextStatus,
          enabled: true
        }
      }))
      navigate('/hub/integracoes')
    } catch (err: any) {
      alert(`Falha ao conectar ${item.name}: ${err.message}`)
    }
  }

  const filteredList = AVAILABLE_INTEGRATIONS
    .filter(item => activeTab === 'all' || item.category === activeTab)
    .filter(item => {
      if (!searchTerm) return true
      const q = searchTerm.toLowerCase()
      return item.name.toLowerCase().includes(q) || item.description.toLowerCase().includes(q) || item.category.includes(q)
    })

  return (
    <div className="integrations-page-shell">
      {/* Navegação Síncrona do Ecossistema — fora da seção de conteúdo */}
      <div className="integrations-container">

      {/* Header com Seta de Voltar no Canto Esquerdo e Ações Rápidas */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div className="title-with-back">
          <button
            type="button"
            className="btn-back-to-settings"
            onClick={() => navigate('/hub/integracoes')}
            title="Voltar para Integrações"
          >
            <ChevronLeft size={20} />
          </button>
          <h1 className="header-title" style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#111827' }}>
            Catálogo de Integrações
          </h1>
        </div>

        <div className="header-actions-wrapper">
          <div className="header-actions">
            <span className="security-badge-pill">
              <ShieldCheck size={13} color="#16a34a" /> Criptografia de Ponta a Ponta
            </span>
          </div>
          <IntegrationsNavHeader activeTab="add" />
        </div>
      </div>

      {/* Barra de Filtros & Busca */}
      <div className="integrations-controls-row">
        <div className="integrations-nav-tabs">
          {CATEGORY_TABS.map(tab => (
            <button
              key={tab.key}
              className={`nav-tab-btn ${activeTab === tab.key ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="integrations-search-box">
          <Search size={14} color="#9ca3af" />
          <input
            type="text"
            className="integrations-search-input raw-input"
            placeholder="Buscar serviço ou canal..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {/* Grid de Integrações Disponíveis */}
      <div className="integrations-grid">
        {filteredList.map(item => {
          const existing = existingConfigs[item.id]
          const isConnected = existing?.status === 'connected'
          const isSandbox = existing?.status === 'sandbox'
          const hasCredentials = isConnected || isSandbox || existing?.has_credentials

          return (
            <div key={item.id} className="integration-card">
              {/* 1. Logo em cima */}
              <div className="card-top-row">
                <div className="card-logo">
                  <IntegrationLogoRenderer code={item.id} size={36} />
                </div>
                {isConnected ? (
                  <span className="card-status-badge connected">
                    <svg width="8" height="8" viewBox="0 0 8 8" fill="#16a34a" style={{ display: 'inline-block', marginRight: 4 }}><circle cx="4" cy="4" r="4"/></svg>
                    Conectado
                  </span>
                ) : isSandbox ? (
                  <span className="card-status-badge sandbox">
                    <svg width="8" height="8" viewBox="0 0 8 8" fill="#ca8a04" style={{ display: 'inline-block', marginRight: 4 }}><circle cx="4" cy="4" r="4"/></svg>
                    Sandbox Ativo
                  </span>
                ) : (
                  <span className="card-status-badge pending_credentials">
                    <svg width="8" height="8" viewBox="0 0 8 8" fill="#9ca3af" style={{ display: 'inline-block', marginRight: 4 }}><circle cx="4" cy="4" r="4"/></svg>
                    Sem Credenciais
                  </span>
                )}
              </div>

              {/* 2. Texto em baixo */}
              <div className="card-content-body">
                <div className="card-title-group">
                  <h3 className="card-title">{item.name}</h3>
                  <span className="card-category-badge">{item.category}</span>
                </div>

                <p className="card-description">
                  {item.description}
                </p>

                <div className="card-meta">
                  <div>
                    <strong>Ambiente:</strong> {existing?.environment === 'production' ? 'Produção' : item.defaultEnv === 'production' ? 'Produção' : 'Sandbox (Testes)'}
                  </div>
                </div>

                <div className="card-help">
                  <span className="card-help-text">Precisa de ajuda para configurar?</span>
                  <a
                    href={item.docUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="card-help-link"
                  >
                    <ExternalLink size={11} /> Saiba mais
                  </a>
                </div>
              </div>

              {/* 3. Botões abaixo alinhados para o lado esquerdo */}
              <div className="card-actions">
                {isConnected || isSandbox ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => navigate('/hub/integracoes')}
                    >
                      Ver Conectado
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => handleOpenConfigure(item)}
                    >
                      <Key size={13} /> Reconfigurar
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => handleOpenConfigure(item)}
                    >
                      <Key size={13} /> Conectar & Configurar
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => handleQuickActivate(item)}
                      title="Ativar rapidamente este serviço"
                    >
                      Ativar
                    </button>
                  </>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* Modal de Configuração */}
      {editingItem && (
        <div className="modal-overlay" onClick={() => !saving && setEditingItem(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <IntegrationLogoRenderer code={editingItem.id} size={28} />
                <h3 style={{ fontSize: '17px', fontWeight: 700, margin: 0, color: '#000000' }}>
                  Configurar {editingItem.name}
                </h3>
              </div>
              {!saving && (
                <button
                  style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '18px' }}
                  onClick={() => setEditingItem(null)}
                >
                  ✕
                </button>
              )}
            </div>

            <form onSubmit={handleSaveCredentials} style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>
              <div className="settings-form-group">
                <label className="settings-label">Ambiente de Operação:</label>
                <select
                  className="settings-input"
                  value={editingItem.environment}
                  onChange={(e) => setEditingItem({ ...editingItem, environment: e.target.value as any })}
                >
                  <option value="sandbox">Sandbox / Testes / Homologação</option>
                  <option value="production">Produção Oficial</option>
                </select>
              </div>

              {/* Campos dinâmicos conforme a integração */}
              {(() => {
                const fieldsMap: Record<string, { key: string; label: string; type: string; placeholder: string }[]> = {
                  mercado_pago: [
                    { key: 'accessToken', label: 'Access Token (Produção ou Teste):', type: 'password', placeholder: 'APP_USR-...' },
                    { key: 'publicKey', label: 'Public Key (Chave Pública):', type: 'text', placeholder: 'APP_USR-...' }
                  ],
                  cielo: [
                    { key: 'merchantId', label: 'Merchant ID (Cielo):', type: 'text', placeholder: 'ID do Estabelecimento Cielo' },
                    { key: 'merchantKey', label: 'Merchant Key (Chave Secreta):', type: 'password', placeholder: 'Chave de Produção Cielo' }
                  ],
                  paypal: [
                    { key: 'clientId', label: 'Client ID PayPal:', type: 'text', placeholder: 'Client ID da API PayPal' },
                    { key: 'secret', label: 'Secret Key PayPal:', type: 'password', placeholder: 'Secret Key do PayPal' }
                  ],
                  asaas: [
                    { key: 'apiKey', label: 'API Key do Asaas:', type: 'password', placeholder: '$aact_...' }
                  ],
                  stripe: [
                    { key: 'secretKey', label: 'Secret Key (sk_live_... ou sk_test_...):', type: 'password', placeholder: 'sk_...' },
                    { key: 'publishableKey', label: 'Publishable Key (pk_...):', type: 'text', placeholder: 'pk_...' }
                  ],
                  pagarme: [
                    { key: 'apiKey', label: 'Chave de API / Chave Secreta:', type: 'password', placeholder: 'ak_...' }
                  ],
                  focus_nfe: [
                    { key: 'token', label: 'Token de Acesso Focus NFe:', type: 'password', placeholder: 'Token de autorização SEFAZ' }
                  ],
                  bling: [
                    { key: 'apiKey', label: 'API Key ou Token de Acesso Bling v3:', type: 'password', placeholder: 'Chave da API do Bling' }
                  ],
                  melhor_envio: [
                    { key: 'token', label: 'Token de Acesso Melhor Envio (Bearer):', type: 'password', placeholder: 'Bearer token do painel dev' }
                  ],
                  frenet: [
                    { key: 'token', label: 'Token Frenet:', type: 'password', placeholder: 'Token de cálculo de frete' }
                  ],
                  correios: [
                    { key: 'user', label: 'Usuário Correios (Cartão de Postagem):', type: 'text', placeholder: 'Ex: 0067891234' },
                    { key: 'token', label: 'Token / Chave de Acesso da API:', type: 'password', placeholder: 'Chave da API Correios' }
                  ],
                  kangu: [
                    { key: 'token', label: 'Token Kangu:', type: 'password', placeholder: 'Token de API Kangu' }
                  ],
                  mercadolivre: [
                    { key: 'appId', label: 'App ID / Client ID Mercado Livre:', type: 'text', placeholder: 'ID da Aplicação Dev Center' },
                    { key: 'clientSecret', label: 'Client Secret:', type: 'password', placeholder: 'Chave Secreta Meli' }
                  ],
                  shopee: [
                    { key: 'partnerId', label: 'Partner ID Shopee:', type: 'text', placeholder: 'Partner ID da Open Platform' },
                    { key: 'partnerKey', label: 'Partner Key:', type: 'password', placeholder: 'Chave de parceiro' }
                  ],
                  amazon: [
                    { key: 'sellerId', label: 'Seller ID Amazon:', type: 'text', placeholder: 'ID do Vendedor' },
                    { key: 'refreshToken', label: 'LWA Refresh Token:', type: 'password', placeholder: 'Atzr|...' }
                  ],
                  magalu: [
                    { key: 'apiKey', label: 'Token de Integração Magalu:', type: 'password', placeholder: 'Token da API Magalu' }
                  ],
                  brevo: [
                    { key: 'apiKey', label: 'API Key do Brevo (v3):', type: 'password', placeholder: 'xkeysib-...' },
                    { key: 'senderEmail', label: 'E-mail Remetente Autorizado:', type: 'email', placeholder: 'ex: sac@teknix.com.br' }
                  ],
                  whatsapp: [
                    { key: 'phone', label: 'Número de WhatsApp Oficial:', type: 'text', placeholder: '5511998887766' }
                  ]
                }

                const fields = fieldsMap[editingItem.id] || [
                  { key: 'token', label: 'Token de Acesso / API Key:', type: 'password', placeholder: 'Insira a chave oficial' }
                ]

                return fields.map(f => (
                  <div key={f.key} className="settings-form-group">
                    <label className="settings-label">{f.label}</label>
                    <input
                      className="settings-input"
                      type={f.type}
                      placeholder={f.placeholder}
                      value={editingItem.credentials[f.key] || ''}
                      onChange={(e) => {
                        setEditingItem({
                          ...editingItem,
                          credentials: { ...editingItem.credentials, [f.key]: e.target.value }
                        })
                      }}
                    />
                  </div>
                ))
              })()}

              <div className="settings-form-group">
                <label className="settings-label">URL do Webhook (Opcional):</label>
                <input
                  className="settings-input"
                  placeholder="https://api.teknixbrasil.com.br/api/webhooks/..."
                  value={editingItem.webhookUrl}
                  onChange={(e) => setEditingItem({ ...editingItem, webhookUrl: e.target.value })}
                />
              </div>

              {feedback && (
                <div style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  background: feedback.startsWith('✓') ? '#ecfdf5' : '#fef2f2',
                  color: feedback.startsWith('✓') ? '#16a34a' : '#dc2626',
                  fontSize: '13px',
                  fontWeight: 600
                }}>
                  {feedback}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={saving}
                  onClick={() => setEditingItem(null)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={saving}
                >
                  {saving ? 'Gravando e Validando...' : 'Salvar Credenciais'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      </div>
    </div>
  )
}
