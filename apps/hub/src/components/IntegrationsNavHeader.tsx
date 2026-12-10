/* ============================================================
   TEKNIX HUB — NAVEGAÇÃO UNIFICADA DO ECOSSISTEMA DE INTEGRAÇÕES
   Barra de navegação síncrona com ícones em formato bolinha à direita
   - /hub/integracoes (Visão Geral & Health Check)
   - /hub/integracoes/add (Catálogo & Adicionar)
   - /hub/integracoes/api (Central de APIs & Webhooks)
   - /hub/pagamentos (Pagamentos & Checkout Comercial)
   ============================================================ */

import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Activity, Plus, Key, CreditCard, ShieldCheck } from 'lucide-react'
import { IntegrationStorage } from '../services/integrations/storage'
import './IntegrationsNavHeader.css'

export type IntegrationsNavTab = 'overview' | 'add' | 'api' | 'payments'

interface IntegrationsNavHeaderProps {
  activeTab: IntegrationsNavTab
  connectedCount?: number
  activeGatewayName?: string
}

const TAB_LABELS: Record<IntegrationsNavTab, string> = {
  overview: 'Integrações',
  add: 'Catálogo de Integrações',
  api: 'APIs & Webhooks',
  payments: 'Pagamentos & Checkout'
}

export const IntegrationsNavHeader: React.FC<IntegrationsNavHeaderProps> = ({
  activeTab,
  connectedCount: propConnectedCount,
  activeGatewayName: propActiveGatewayName
}) => {
  const navigate = useNavigate()
  const [connectedCount, setConnectedCount] = useState<number>(propConnectedCount ?? 9)
  const [activeGateway, setActiveGateway] = useState<string>(propActiveGatewayName ?? 'Mercado Pago')

  useEffect(() => {
    let mounted = true

    const loadStats = async () => {
      try {
        const configs = await IntegrationStorage.getConfigs()
        if (!mounted) return
        const activeList = configs.filter(c => (c.status === 'connected' || c.status === 'sandbox') && c.enabled !== false)
        setConnectedCount(activeList.length > 0 ? activeList.length : 9)

        const savedGw = localStorage.getItem('store_active_payment_gateway') || 'mercado_pago'
        const gwNames: Record<string, string> = {
          mercado_pago: 'Mercado Pago',
          cielo: 'Cielo',
          asaas: 'Asaas',
          paypal: 'PayPal',
          stripe: 'Stripe',
          pagarme: 'Pagar.me',
          teknix_pay: 'TEKNIX Pay'
        }
        setActiveGateway(gwNames[savedGw] || savedGw)
      } catch (e) {
        console.warn('[IntegrationsNavHeader] Erro ao carregar contadores:', e)
      }
    }

    loadStats()

    const handleUpdate = () => loadStats()
    window.addEventListener('teknix_integrations_updated', handleUpdate)

    let bc: BroadcastChannel | null = null
    let bcPayment: BroadcastChannel | null = null
    try {
      if ('BroadcastChannel' in window) {
        bc = new BroadcastChannel('teknix_integrations_sync')
        bc.onmessage = handleUpdate

        bcPayment = new BroadcastChannel('tkn_payment_settings_sync')
        bcPayment.onmessage = (ev) => {
          if (ev.data?.active_gateway) {
            const gwNames: Record<string, string> = {
              mercado_pago: 'Mercado Pago',
              cielo: 'Cielo',
              asaas: 'Asaas',
              paypal: 'PayPal',
              stripe: 'Stripe',
              pagarme: 'Pagar.me',
              teknix_pay: 'TEKNIX Pay'
            }
            setActiveGateway(gwNames[ev.data.active_gateway] || ev.data.active_gateway)
          }
        }
      }
    } catch {}

    return () => {
      mounted = false
      window.removeEventListener('teknix_integrations_updated', handleUpdate)
      bc?.close()
      bcPayment?.close()
    }
  }, [])

  return (
    <div className="tkn-integrations-nav-row">
      {/* Ícones de navegação independentes, fora da faixa */}
      <div className="tkn-subnav-circles-group">
        {/* 1. Visão Geral (Bolinha) */}
        <button
          type="button"
          className={`tkn-circle-nav-btn ${activeTab === 'overview' ? 'is-active' : ''}`}
          onClick={() => navigate('/hub/integracoes')}
          title={`Integrações (${connectedCount} ativas)`}
          aria-label="Integrações"
        >
          <Activity size={17} />
          {connectedCount > 0 && (
            <span className="tkn-circle-counter-badge" title={`${connectedCount} integrações ativas`}>
              {connectedCount}
            </span>
          )}
        </button>

        {/* 2. Catálogo / Adicionar (Bolinha) */}
        <button
          type="button"
          className={`tkn-circle-nav-btn tkn-circle-nav-btn-add ${activeTab === 'add' ? 'is-active' : ''}`}
          onClick={() => navigate('/hub/integracoes/add')}
          title="Catálogo & Adicionar Nova Integração"
          aria-label="Adicionar Integração"
        >
          <Plus size={18} />
        </button>

        {/* 3. APIs & Webhooks (Bolinha) */}
        <button
          type="button"
          className={`tkn-circle-nav-btn ${activeTab === 'api' ? 'is-active' : ''}`}
          onClick={() => navigate('/hub/integracoes/api')}
          title="Central de APIs & Webhooks (Tokens REST & Hooks)"
          aria-label="Central de APIs e Webhooks"
        >
          <Key size={16} />
        </button>

        {/* 4. Pagamentos & Checkout (Bolinha) */}
        <button
          type="button"
          className={`tkn-circle-nav-btn ${activeTab === 'payments' ? 'is-active' : ''}`}
          onClick={() => navigate('/hub/pagamentos')}
          title={`Pagamentos & Checkout Comercial (Gateway Ativo: ${activeGateway})`}
          aria-label="Pagamentos e Checkout"
        >
          <CreditCard size={16} />
          <span className="tkn-circle-status-dot" title={`Gateway Ativo: ${activeGateway}`} />
        </button>
      </div>
    </div>
  )
}
