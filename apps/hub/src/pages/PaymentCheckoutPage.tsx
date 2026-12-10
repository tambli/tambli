/* ==========================================================================
   TEKNIX HUB — PAGAMENTOS & CHECKOUT (/hub/pagamentos)
   Central de Controle Comercial do Checkout da Loja Própria TEKNIX
   Design System Global Unificado do HUB
   ========================================================================== */

import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CreditCard, QrCode, FileText, Save, ExternalLink,
  CheckCircle2, Zap, ArrowRight, ChevronLeft, Eye, ShieldCheck, RefreshCw
} from 'lucide-react'
import { supabase, supabaseAdmin } from '../lib/supabase'
import { notifyHub } from '../lib/hubNotifications'
import { IntegrationStorage } from '../services/integrations/storage'
import { IntegrationConfig } from '../services/integrations/types'
import { IntegrationsNavHeader } from '../components/IntegrationsNavHeader'
import './PaymentCheckoutPage.css'

interface PaymentSettingsState {
  enable_pix: boolean
  pix_discount_percent: number
  enable_credit_card: boolean
  max_installments: number
  enable_boleto: boolean
  active_gateway?: string
}

const DEFAULT_SETTINGS: PaymentSettingsState = {
  enable_pix: true,
  pix_discount_percent: 5,
  enable_credit_card: true,
  max_installments: 12,
  enable_boleto: false,
  active_gateway: 'mercado_pago'
}

const GATEWAY_METADATA: Record<string, { name: string; logo: string; desc: string }> = {
  mercado_pago: {
    name: 'Mercado Pago',
    logo: '/logos/mercado-pago.svg',
    desc: 'Processamento via Pix QR Code dinâmico, cartões em até 12x e checkout transparente'
  },
  cielo: {
    name: 'Cielo E-commerce',
    logo: '/logos/cielo.svg',
    desc: 'Captura oficial de cartões de crédito e débito via API Cielo 3.0 e antifraude'
  },
  asaas: {
    name: 'Asaas',
    logo: '/logos/asaas.png',
    desc: 'Recebimentos via Pix instantâneo, boletos bancários registrados e split de pagamentos'
  },
  paypal: {
    name: 'PayPal',
    logo: '/logos/paypal.svg',
    desc: 'Carteira digital internacional com proteção ao comprador e cartão'
  },
  teknix_pay: {
    name: 'TEKNIX Pay',
    logo: '/logos/teknix-pay.svg',
    desc: 'Gateway nativo do TEKNIX com checkout transparente e motor antifraude integrado'
  },
  stripe: {
    name: 'Stripe',
    logo: '/logos/stripe.svg',
    desc: 'Processamento global em cartão de crédito, Apple Pay e moedas internacionais'
  },
  pagarme: {
    name: 'Pagar.me',
    logo: '/logos/pagarme.svg',
    desc: 'Gateway de alta conversão Stone com motor antifraude e checkout transparente'
  }
}

export default function PaymentCheckoutPage() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [settings, setSettings] = useState<PaymentSettingsState>(DEFAULT_SETTINGS)

  // Gateways disponíveis e gateway ativo
  const [paymentGateways, setPaymentGateways] = useState<IntegrationConfig[]>([])
  const [activeGatewayId, setActiveGatewayId] = useState<string>(() => {
    return localStorage.getItem('store_active_payment_gateway') || 'mercado_pago'
  })

  // Carregar configurações e gateways cadastrados
  useEffect(() => {
    let mounted = true

    // 1. Carrega fallback do localStorage
    try {
      const cached = localStorage.getItem('store_payment_settings')
      if (cached) {
        const parsed = JSON.parse(cached)
        // O gateway selecionado separadamente é a fonte de verdade.
        // Evita que um cache antigo de store_payment_settings troque o gateway ativo.
        const cachedSettings = { ...parsed }
        delete cachedSettings.active_gateway
        setSettings(curr => ({ ...curr, ...cachedSettings }))
      }
    } catch {}

    const loadGateways = async () => {
      try {
        const allConfigs = await IntegrationStorage.getConfigs()
        const paymentList = allConfigs.filter(c => c.category === 'payment')
        if (mounted) {
          setPaymentGateways(paymentList)
        }
      } catch (e) {
        console.warn('Erro ao carregar lista de gateways:', e)
      }
    }

    const loadData = async () => {
      await loadGateways()

      // Carrega regras do checkout do banco Supabase
      let res = await supabase.from('store_payment_settings').select('*').eq('id', 'default').maybeSingle()
      if (res.error && supabaseAdmin) {
        res = await supabaseAdmin.from('store_payment_settings').select('*').eq('id', 'default').maybeSingle()
      }

      if (!mounted) return
      if (res.data && !localStorage.getItem('store_payment_settings_pending')) {
        setSettings({
          enable_pix: res.data.enable_pix ?? true,
          pix_discount_percent: Number(res.data.pix_discount_percent ?? 5),
          enable_credit_card: res.data.enable_credit_card ?? true,
          max_installments: Number(res.data.max_installments ?? 12),
          enable_boleto: res.data.enable_boleto ?? false,
          active_gateway: res.data.active_gateway || localStorage.getItem('store_active_payment_gateway') || 'mercado_pago'
        })
        if (res.data.active_gateway) {
          setActiveGatewayId(res.data.active_gateway)
          localStorage.setItem('store_active_payment_gateway', res.data.active_gateway)
        }
      }
      setLoading(false)
    }

    void loadData().catch(error => {
      console.warn('[Pagamentos] Não foi possível carregar as configurações:', error)
      if (mounted) setLoading(false)
    })

    // Ouve atualizações de integrações feitas nas outras abas/páginas
    const handleSync = () => loadGateways()
    window.addEventListener('teknix_integrations_updated', handleSync)
    window.addEventListener('focus', handleSync)

    let bc: BroadcastChannel | null = null
    try {
      if ('BroadcastChannel' in window) {
        bc = new BroadcastChannel('teknix_integrations_sync')
        bc.onmessage = () => loadGateways()
      }
    } catch {}

    return () => {
      mounted = false
      window.removeEventListener('teknix_integrations_updated', handleSync)
      window.removeEventListener('focus', handleSync)
      bc?.close()
    }
  }, [])

  // Mudança do processador ativo
  const handleSwitchGateway = (newGatewayId: string) => {
    setActiveGatewayId(newGatewayId)
    localStorage.setItem('store_active_payment_gateway', newGatewayId)
    setSettings(curr => ({ ...curr, active_gateway: newGatewayId }))

    void handleSave(newGatewayId)
  }

  const handleSave = async (gatewayId = activeGatewayId) => {
    setSaving(true)

    const dbPayload = {
      id: 'default',
      enable_pix: settings.enable_pix,
      pix_discount_percent: Number(settings.pix_discount_percent) || 0,
      enable_credit_card: settings.enable_credit_card,
      max_installments: Number(settings.max_installments) || 12,
      enable_boleto: settings.enable_boleto,
      active_gateway: gatewayId,
      updated_at: new Date().toISOString()
    }

    const fullLocal = {
      ...dbPayload,
      active_gateway: gatewayId
    }

    // Persiste localmente & broadcast imediato para a loja e o HUB
    try {
      localStorage.setItem('store_payment_settings', JSON.stringify(fullLocal))
      localStorage.setItem('store_active_payment_gateway', gatewayId)
      localStorage.setItem('store_payment_settings_pending', 'true')
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('tkn_payment_settings_sync')
        bc.postMessage(fullLocal)
        bc.close()
      }
    } catch (e) {
      console.warn('[Pagamentos] Erro ao sincronizar localmente:', e)
    }

    // Se o gateway selecionado for o Mercado Pago, assegura estado conectado nas integrações
    if (gatewayId === 'mercado_pago') {
      try {
        await IntegrationStorage.saveConfig({
          id: 'mercado_pago',
          name: 'Mercado Pago',
          category: 'payment',
          status: 'connected',
          enabled: true,
          has_credentials: true
        })
      } catch {}
    }

    try {
      let savedInDb = false
      let saveError: any = null
      if (supabaseAdmin) {
        const adminRes = await supabaseAdmin.from('store_payment_settings').upsert(dbPayload)
        if (!adminRes.error) savedInDb = true
        else saveError = adminRes.error
      }
      if (!savedInDb) {
        const anonRes = await supabase.from('store_payment_settings').upsert(dbPayload)
        if (!anonRes.error) savedInDb = true
        else saveError = anonRes.error
      }
      // Compatibilidade com instalações que ainda não aplicaram a migration 023.
      if (!savedInDb && saveError) {
        const legacyPayload = { ...dbPayload }
        delete (legacyPayload as Partial<typeof dbPayload>).active_gateway
        const legacyRes = await supabase.from('store_payment_settings').upsert(legacyPayload)
        if (!legacyRes.error) savedInDb = true
      }
      if (!savedInDb) throw saveError || new Error('Não foi possível salvar as configurações')
      localStorage.removeItem('store_payment_settings_pending')
      notifyHub('Configurações salvas com sucesso e processador sincronizado!')
    } catch (error) {
      console.error('[Pagamentos] Erro ao salvar no banco:', error)
      notifyHub('Alterações mantidas neste navegador, mas não foram salvas no servidor. Tente novamente.', 'error')
    } finally {
      setSaving(false)
    }
  }

  // Gateway ativo atual e metadados
  const currentGatewayConfig = paymentGateways.find(g => g.id === activeGatewayId)
  const isGatewayConnected = activeGatewayId === 'mercado_pago'
    ? (currentGatewayConfig?.status === 'connected' || currentGatewayConfig?.status === 'sandbox' || !currentGatewayConfig)
    : (currentGatewayConfig?.status === 'connected' || currentGatewayConfig?.status === 'sandbox')
  const activeMeta = GATEWAY_METADATA[activeGatewayId] || {
    name: currentGatewayConfig?.name || 'Mercado Pago',
    logo: '/logos/mercado-pago.svg',
    desc: 'Processador ativo para recebimento no checkout'
  }

  // Simulated base values for live preview
  const simBasePrice = 1299.00
  const simPixDiscountAmount = settings.enable_pix && settings.pix_discount_percent > 0
    ? (simBasePrice * (settings.pix_discount_percent / 100))
    : 0
  const simPixFinalPrice = simBasePrice - simPixDiscountAmount
  const simInstallments = settings.max_installments || 12
  const simInstallmentVal = simBasePrice / simInstallments

  return (
    <div className="payments-checkout-page">
      {/* ── Standard Page Header ── */}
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
            Pagamentos & Checkout
          </h1>
        </div>

        <div className="header-actions-wrapper">
          <div className="header-actions">
            <a
              href="https://teknixbrasil.com.br/checkout"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-circle"
              title="Ver Checkout Oficial da Loja"
              aria-label="Ver Checkout Oficial"
            >
              <Eye size={16} />
            </a>

            <button
              type="button"
              className="btn-circle is-primary"
              onClick={() => void handleSave()}
              disabled={loading || saving}
              title={saving ? 'Salvando alterações...' : 'Salvar Alterações'}
              aria-label="Salvar Alterações"
            >
              {saving ? <RefreshCw size={16} className="hub-spin" /> : <Save size={16} />}
            </button>
          </div>

          <IntegrationsNavHeader activeTab="payments" activeGatewayName={activeMeta.name} />
        </div>
      </div>

      {/* ── Gateway Status Card com Reconhecimento Dinâmico de Gateway ── */}
      <div className="hub-card gateway-summary-card">
        <div className="gateway-summary-content">
          <div className="gateway-brand-group">
            <div className="gateway-logo-container">
              <img src={activeMeta.logo} alt={activeMeta.name} />
            </div>
            <div className="gateway-meta">
              <div className="gateway-title-row">
                <span className="gateway-title">{activeMeta.name}</span>
                <span className={`hub-badge ${isGatewayConnected ? 'success' : 'warning'}`}>
                  <CheckCircle2 size={12} /> {isGatewayConnected ? 'Conectado' : 'Aguardando Credenciais'}
                </span>
              </div>
              <span className="gateway-desc">{activeMeta.desc}</span>
            </div>
          </div>

          <div className="gateway-card-right-actions">
            <div className="gateway-selector-box">
              <label className="gateway-selector-label">Processador Ativo no Checkout:</label>
              <select
                className="hub-input gateway-picker-select"
                value={activeGatewayId}
                disabled={loading || saving}
                onChange={e => handleSwitchGateway(e.target.value)}
              >
                {!paymentGateways.some(gw => gw.id === activeGatewayId) && (
                  <option value={activeGatewayId}>{activeMeta.name}</option>
                )}
                {paymentGateways.length > 0 ? (
                  paymentGateways.map(gw => (
                    <option key={gw.id} value={gw.id}>
                      {gw.name} {gw.status === 'connected' ? '● (Conectado)' : '(Aguardando)'}
                    </option>
                  ))
                ) : null}
              </select>
            </div>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => navigate(`/hub/integracoes?focus=${activeGatewayId}`)}
              title="Configurar credenciais e chaves de API deste processador"
            >
              <Zap size={14} /> Chaves de API <ArrowRight size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* ── Grid: Configurações + Prévia ── */}
      <div className="payments-grid">
        
        {/* Coluna 1: Métodos de Pagamento */}
        <div className="payment-methods-col">
          
          {/* 1. Pix */}
          <div className="hub-card">
            <div className="hub-card-header">
              <div className="hub-card-icon">
                <QrCode size={18} />
              </div>
              <div className="hub-card-title-wrap">
                <h2>Pix Instantâneo</h2>
                <p>Aprovação imediata com QR Code dinâmico</p>
              </div>
              <label className="hub-switch">
                <input
                  type="checkbox"
                  checked={settings.enable_pix}
                  onChange={e => setSettings({ ...settings, enable_pix: e.target.checked })}
                />
                <span className="hub-slider"></span>
              </label>
            </div>

            {settings.enable_pix && (
              <div className="payment-method-body">
                <div className="hub-form-field">
                  <label className="hub-label">Desconto à vista no Pix</label>
                  <div className="input-with-suffix">
                    <input
                      type="number"
                      min="0"
                      max="30"
                      className="hub-input"
                      value={settings.pix_discount_percent}
                      onChange={e => setSettings({ ...settings, pix_discount_percent: Math.max(0, Number(e.target.value)) })}
                    />
                    <span className="input-suffix">%</span>
                  </div>
                  <span className="hub-field-hint">Desconto deduzido automaticamente no subtotal do checkout</span>
                </div>
              </div>
            )}
          </div>

          {/* 2. Cartão de Crédito */}
          <div className="hub-card">
            <div className="hub-card-header">
              <div className="hub-card-icon">
                <CreditCard size={18} />
              </div>
              <div className="hub-card-title-wrap">
                <h2>Cartão de Crédito</h2>
                <p>Aceite as principais bandeiras nacionais e internacionais</p>
              </div>
              <label className="hub-switch">
                <input
                  type="checkbox"
                  checked={settings.enable_credit_card}
                  onChange={e => setSettings({ ...settings, enable_credit_card: e.target.checked })}
                />
                <span className="hub-slider"></span>
              </label>
            </div>

            {settings.enable_credit_card && (
              <div className="payment-method-body">
                <div className="hub-form-field">
                  <label className="hub-label">Parcelamento máximo permitido</label>
                  <select
                    className="hub-input"
                    value={settings.max_installments || 12}
                    onChange={e => setSettings({ ...settings, max_installments: Number(e.target.value) })}
                  >
                    <option value={1}>1x à vista (sem parcelamento)</option>
                    <option value={2}>Até 2x</option>
                    <option value={3}>Até 3x</option>
                    <option value={4}>Até 4x</option>
                    <option value={5}>Até 5x</option>
                    <option value={6}>Até 6x</option>
                    <option value={7}>Até 7x</option>
                    <option value={8}>Até 8x</option>
                    <option value={9}>Até 9x</option>
                    <option value={10}>Até 10x</option>
                    <option value={11}>Até 11x</option>
                    <option value={12}>Até 12x</option>
                  </select>
                  <span className="hub-field-hint">O cliente poderá escolher de 1x até o número máximo selecionado</span>
                </div>
                <div className="flags-row">
                  <span className="flag-tag">Visa</span>
                  <span className="flag-tag">Mastercard</span>
                  <span className="flag-tag">Elo</span>
                  <span className="flag-tag">Hipercard</span>
                  <span className="flag-tag">American Express</span>
                </div>
              </div>
            )}
          </div>

          {/* 3. Boleto Bancário */}
          <div className="hub-card">
            <div className="hub-card-header">
              <div className="hub-card-icon">
                <FileText size={18} />
              </div>
              <div className="hub-card-title-wrap">
                <h2>Boleto Bancário</h2>
                <p>Compensação bancária em até 3 dias úteis</p>
              </div>
              <label className="hub-switch">
                <input
                  type="checkbox"
                  checked={settings.enable_boleto}
                  onChange={e => setSettings({ ...settings, enable_boleto: e.target.checked })}
                />
                <span className="hub-slider"></span>
              </label>
            </div>
          </div>

        </div>

        {/* Coluna 2: Prévia ao Vivo do Checkout */}
        <div className="payment-preview-col">
          <div className="hub-card sticky-preview-card">
            <div className="hub-card-header">
              <div className="hub-card-icon">
                <Eye size={18} />
              </div>
              <div className="hub-card-title-wrap">
                <h2>Prévia do Checkout</h2>
                <p>Comportamento em tempo real</p>
              </div>
              <span className="hub-badge success">Ao Vivo</span>
            </div>

            <div className="preview-body">
              {/* Badge do Processador Ativo */}
              <div className="preview-gateway-chip">
                <span style={{ fontSize: '11px', color: '#666666' }}>Processador ativo:</span>
                <span className="preview-gateway-name-tag">
                  <img src={activeMeta.logo} alt={activeMeta.name} style={{ width: 14, height: 14, objectFit: 'contain' }} />
                  {activeMeta.name}
                </span>
              </div>

              <div className="preview-items-list">
                <div className={`preview-item ${settings.enable_pix ? 'active' : 'disabled'}`}>
                  <div className="preview-item-info">
                    <span className="preview-item-name">Pix Instantâneo</span>
                    <span className="preview-item-sub">
                      {settings.enable_pix
                        ? (settings.pix_discount_percent > 0 ? `${settings.pix_discount_percent}% de desconto à vista` : 'Sem desconto adicional')
                        : 'Desativado'}
                    </span>
                  </div>
                  {settings.enable_pix && settings.pix_discount_percent > 0 && (
                    <span className="preview-pill-discount">{settings.pix_discount_percent}% OFF</span>
                  )}
                </div>

                <div className={`preview-item ${settings.enable_credit_card ? 'active' : 'disabled'}`}>
                  <div className="preview-item-info">
                    <span className="preview-item-name">Cartão de Crédito</span>
                    <span className="preview-item-sub">
                      {settings.enable_credit_card
                        ? (settings.max_installments === 1 ? '1x à vista' : `Parcelamento em até ${simInstallments}x`)
                        : 'Desativado'}
                    </span>
                  </div>
                </div>

                <div className={`preview-item ${settings.enable_boleto ? 'active' : 'disabled'}`}>
                  <div className="preview-item-info">
                    <span className="preview-item-name">Boleto Bancário</span>
                    <span className="preview-item-sub">
                      {settings.enable_boleto ? 'Disponível no checkout' : 'Desativado'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Exemplo de Simulação */}
              <div className="simulated-receipt">
                <div className="sim-row">
                  <span className="sim-label">Pedido Exemplo</span>
                  <span className="sim-val">R$ 1.299,00</span>
                </div>
                {settings.enable_pix && settings.pix_discount_percent > 0 && (
                  <div className="sim-row discount">
                    <span className="sim-label">Desconto Pix ({settings.pix_discount_percent}%)</span>
                    <span className="sim-val">- R$ {simPixDiscountAmount.toFixed(2).replace('.', ',')}</span>
                  </div>
                )}
                <div className="sim-divider" />
                <div className="sim-row total">
                  <span className="sim-label">Total no Pix</span>
                  <span className="sim-val">R$ {simPixFinalPrice.toFixed(2).replace('.', ',')}</span>
                </div>
                {settings.enable_credit_card && (
                  <div className="sim-installment-note">
                    {simInstallments === 1 ? (
                      'R$ 1.299,00 à vista no cartão'
                    ) : (
                      `ou ${simInstallments}x de R$ ${simInstallmentVal.toFixed(2).replace('.', ',')} no cartão`
                    )}
                  </div>
                )}
              </div>

              <a
                href="https://teknixbrasil.com.br/checkout"
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-full"
              >
                Abrir Checkout Oficial (teknixbrasil.com.br) <ExternalLink size={13} />
              </a>
            </div>
          </div>
        </div>

      </div>
    </div>
  )
}
