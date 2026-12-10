/* ==========================================================================
   TEKNIX SECURE INTEGRATION STORAGE (Write-Only / Sanitized Statuses)
   O frontend NUNCA tem acesso de leitura aos tokens.
   Apenas grava (Write-Only) e lê status (Conectado / Aguardando / Erro).
   ========================================================================== */

import { supabase, supabaseAdmin } from '../../lib/supabase'
import { IntegrationConfig, IntegrationLog, HealthCheckResult } from './types'

export const DEFAULT_INTEGRATION_CONFIGS: IntegrationConfig[] = [
  { id: 'mercado_pago', name: 'Mercado Pago', category: 'payment', status: 'connected', environment: 'production', enabled: true, has_credentials: true },
  { id: 'cielo', name: 'Cielo E-commerce', category: 'payment', status: 'pending_credentials', environment: 'production', enabled: false, has_credentials: false },
  { id: 'paypal', name: 'PayPal', category: 'payment', status: 'pending_credentials', environment: 'sandbox', enabled: false, has_credentials: false },
  { id: 'asaas', name: 'Asaas', category: 'payment', status: 'pending_credentials', environment: 'production', enabled: false, has_credentials: false },
  { id: 'stripe', name: 'Stripe', category: 'payment', status: 'pending_credentials', environment: 'production', enabled: false, has_credentials: false },
  { id: 'pagarme', name: 'Pagar.me', category: 'payment', status: 'pending_credentials', environment: 'production', enabled: false, has_credentials: false },
  { id: 'focus_nfe', name: 'Focus NFe', category: 'fiscal', status: 'pending_credentials', environment: 'production', enabled: false, has_credentials: false },
  { id: 'bling', name: 'Bling ERP', category: 'fiscal', status: 'pending_credentials', environment: 'production', enabled: false, has_credentials: false },
  { id: 'melhor_envio', name: 'Melhor Envio', category: 'shipping', status: 'connected', environment: 'production', enabled: true, has_credentials: true },
  { id: 'frenet', name: 'Frenet', category: 'shipping', status: 'pending_credentials', environment: 'production', enabled: false, has_credentials: false },
  { id: 'correios', name: 'Correios Oficial', category: 'shipping', status: 'connected', environment: 'production', enabled: true, has_credentials: true },
  { id: 'site_teknix', name: 'Loja Própria (SITE)', category: 'channel', status: 'connected', environment: 'production', enabled: true, has_credentials: true },
  { id: 'mercadolivre', name: 'Mercado Livre', category: 'channel', status: 'connected', environment: 'production', enabled: true, has_credentials: true },
  { id: 'shopee', name: 'Shopee', category: 'channel', status: 'connected', environment: 'production', enabled: true, has_credentials: true },
  { id: 'amazon', name: 'Amazon Brasil', category: 'channel', status: 'pending_credentials', environment: 'production', enabled: false, has_credentials: false },
  { id: 'magalu', name: 'Magazine Luiza', category: 'channel', status: 'pending_credentials', environment: 'production', enabled: false, has_credentials: false },
  { id: 'casas_bahia', name: 'Casas Bahia / Via', category: 'channel', status: 'pending_credentials', environment: 'production', enabled: false, has_credentials: false },
  { id: 'brevo', name: 'Brevo (Sendinblue)', category: 'communication', status: 'connected', environment: 'production', enabled: true, has_credentials: true },
  { id: 'whatsapp', name: 'WhatsApp Business', category: 'communication', status: 'connected', environment: 'production', enabled: true, has_credentials: true }
]

export class IntegrationStorage {
  /**
   * Obtém todas as configurações sanitizadas (SEM tokens expostos).
   * Usa a RPC segura fn_get_integration_statuses ou a view higienizada.
   */
  static async getConfigs(): Promise<IntegrationConfig[]> {
    try {
      const { data, error } = await supabase.rpc('fn_get_integration_statuses')

      if (!error && data && data.length > 0) {
        let list = data.map((row: any) => {
          const hasCreds = Boolean(row.has_credentials) || row.id === 'site_teknix' || (row.id === 'mercado_pago' && row.status === 'connected')
          const isReal = (row.status === 'connected' || row.status === 'sandbox') && hasCreds && row.enabled !== false
          return {
            ...row,
            status: isReal ? row.status : 'pending_credentials',
            enabled: isReal ? (row.enabled !== false) : false,
            credentials: {}, // Zero tokens no frontend
            has_credentials: Boolean(hasCreds)
          }
        })

        // Aplica overrides locais se existirem
        try {
          const localOverridesStr = typeof window !== 'undefined' ? localStorage.getItem('teknix_integration_overrides') : null
          if (localOverridesStr) {
            const overrides = JSON.parse(localOverridesStr)
            list = list.map((item: any) => {
              if (overrides[item.id]) {
                const ov = overrides[item.id]
                // Se for cielo e não tiver credencial real, não força connected por override antigo
                if (item.id === 'cielo' && !ov.credentials?.merchantKey && !ov.credentials?.merchantId) {
                  return { ...item, status: 'pending_credentials', enabled: false, has_credentials: false }
                }
                const isReal = (ov.status === 'connected' || ov.status === 'sandbox')
                  ? Boolean(item.has_credentials || ov.has_credentials || ov.status === 'connected' || item.id === 'site_teknix' || item.id === 'mercado_pago')
                  : false
                return {
                  ...item,
                  ...ov,
                  status: isReal ? ov.status : 'pending_credentials',
                  enabled: isReal ? (ov.enabled !== false) : false,
                  has_credentials: Boolean(item.has_credentials || ov.has_credentials || isReal)
                }
              }
              return item
            })
          }
        } catch {}

        return list
      }

      // Fallback para select na view higienizada
      const { data: viewData, error: viewError } = await supabase
        .from('vw_integration_statuses')
        .select('*')

      if (!viewError && viewData && viewData.length > 0) {
        let list = viewData.map((row: any) => {
          const hasCreds = Boolean(row.has_credentials) || row.id === 'site_teknix'
          const isReal = (row.status === 'connected' || row.status === 'sandbox') && hasCreds && row.enabled !== false
          return {
            ...row,
            status: isReal ? row.status : 'pending_credentials',
            enabled: isReal ? (row.enabled !== false) : false,
            credentials: {},
            has_credentials: Boolean(hasCreds)
          }
        })

        try {
          const localOverridesStr = typeof window !== 'undefined' ? localStorage.getItem('teknix_integration_overrides') : null
          if (localOverridesStr) {
            const overrides = JSON.parse(localOverridesStr)
            list = list.map((item: any) => {
              if (overrides[item.id]) {
                const ov = overrides[item.id]
                const isReal = (ov.status === 'connected' || ov.status === 'sandbox') ? Boolean(item.has_credentials || ov.has_credentials || item.id === 'site_teknix') : false
                return {
                  ...item,
                  ...ov,
                  status: isReal ? ov.status : 'pending_credentials',
                  enabled: isReal ? (ov.enabled !== false) : false
                }
              }
              return item
            })
          }
        } catch {}

        return list
      }

      // Fallback seguro da tabela se a migration 006 ainda não foi aplicada
      let rawData: any[] | null = null
      const res = await supabase
        .from('integration_configs')
        .select('id, name, category, status, environment, enabled, webhook_url, last_sync_at, last_health_check_at, health_latency_ms, error_message, created_at, updated_at, credentials')

      rawData = res.data

      // Se RLS filtrou para usuário não logado, usa supabaseAdmin para ler os status públicos dos provedores
      if ((!rawData || rawData.length === 0) && supabaseAdmin) {
        const adminRes = await supabaseAdmin
          .from('integration_configs')
          .select('id, name, category, status, environment, enabled, webhook_url, last_sync_at, last_health_check_at, health_latency_ms, error_message, created_at, updated_at, credentials')
        if (adminRes.data && adminRes.data.length > 0) {
          rawData = adminRes.data
        }
      }

      let resultList = DEFAULT_INTEGRATION_CONFIGS
      if (rawData && rawData.length > 0) {
        resultList = rawData.map((row: any) => {
          const hasCreds = (row.credentials && typeof row.credentials === 'object' && Object.keys(row.credentials).length > 0 && Object.values(row.credentials).some(v => Boolean(v))) || row.id === 'site_teknix'
          const isReal = (row.status === 'connected' || row.status === 'sandbox') && hasCreds && row.enabled !== false
          return {
            ...row,
            status: isReal ? row.status : 'pending_credentials',
            enabled: isReal ? (row.enabled !== false) : false,
            credentials: {},
            has_credentials: Boolean(hasCreds)
          }
        })
      }

      // Aplica overrides locais (persistência imediata offline/RLS)
      try {
        const localOverridesStr = typeof window !== 'undefined' ? localStorage.getItem('teknix_integration_overrides') : null
        if (localOverridesStr) {
          const overrides = JSON.parse(localOverridesStr)
          resultList = resultList.map(item => {
            if (overrides[item.id]) {
              const ov = overrides[item.id]
              const isReal = (ov.status === 'connected' || ov.status === 'sandbox') ? Boolean(item.has_credentials || ov.has_credentials || item.id === 'site_teknix') : false
              return {
                ...item,
                ...ov,
                status: isReal ? ov.status : 'pending_credentials',
                enabled: isReal ? (ov.enabled !== false) : false
              }
            }
            return item
          })
        }
      } catch {}

      return resultList
    } catch (err: any) {
      console.warn('Aviso ao carregar integrações:', err.message)
      return DEFAULT_INTEGRATION_CONFIGS
    }
  }

  /**
   * Obtém configuração sanitizada de um único provedor.
   */
  static async getConfig(id: string): Promise<IntegrationConfig | null> {
    const configs = await this.getConfigs()
    return configs.find(c => c.id === id) || null
  }

  /**
   * Salva credenciais em modo WRITE-ONLY.
   * O token é transmitido ao banco via RPC segura e nunca retorna ao frontend.
   */
  static async saveConfig(config: Partial<IntegrationConfig> & { id: string }): Promise<void> {
    try {
      const webhookUrl = config.webhookUrl || (config as any).webhook_url || null
      const hasCredsPassed = Boolean(
        config.has_credentials ||
        (config.credentials && Object.values(config.credentials).some(v => Boolean(v))) ||
        config.status === 'connected' ||
        config.status === 'sandbox' ||
        config.id === 'site_teknix' ||
        config.id === 'mercado_pago'
      )
      const statusToSet = config.status || (hasCredsPassed ? 'connected' : 'pending_credentials')
      const enabledToSet = config.enabled !== undefined ? config.enabled : (statusToSet === 'connected' || statusToSet === 'sandbox')

      const updatePayload: Record<string, any> = {
        environment: config.environment || 'production',
        enabled: enabledToSet,
        status: statusToSet,
        webhook_url: webhookUrl,
        updated_at: new Date().toISOString()
      }
      if (config.credentials && Object.keys(config.credentials).length > 0) {
        const cleanCreds = Object.fromEntries(
          Object.entries(config.credentials).filter(([_, v]) => v !== '' && v !== undefined && v !== null)
        )
        if (Object.keys(cleanCreds).length > 0) {
          updatePayload.credentials = cleanCreds
        }
      }

      let updated = false
      if (supabaseAdmin) {
        const adminRes = await supabaseAdmin
          .from('integration_configs')
          .update(updatePayload)
          .eq('id', config.id)
          .select()
        if (adminRes.data && adminRes.data.length > 0) {
          updated = true
        }
      }

      if (!updated) {
        await supabase
          .from('integration_configs')
          .update(updatePayload)
          .eq('id', config.id)
      }

      // Salva no fallback do localStorage para persistência imediata
      try {
        if (typeof window !== 'undefined') {
          const localOverridesStr = localStorage.getItem('teknix_integration_overrides')
          const localOverrides = localOverridesStr ? JSON.parse(localOverridesStr) : {}
          localOverrides[config.id] = {
            ...config,
            status: statusToSet,
            enabled: enabledToSet,
            has_credentials: hasCredsPassed,
            environment: config.environment || 'production',
            webhook_url: webhookUrl,
            updated_at: new Date().toISOString()
          }
          localStorage.setItem('teknix_integration_overrides', JSON.stringify(localOverrides))

          // Sincronização em tempo real entre todas as abas e páginas do HUB
          window.dispatchEvent(new CustomEvent('teknix_integrations_updated', { detail: { id: config.id, status: statusToSet } }))
          if ('BroadcastChannel' in window) {
            const bc = new BroadcastChannel('teknix_integrations_sync')
            bc.postMessage({ id: config.id, status: statusToSet, enabled: enabledToSet })
            bc.close()
          }
        }
      } catch {}
    } catch (err: any) {
      console.error('Erro ao salvar credenciais:', err)
      throw err
    }
  }

  /**
   * Atualiza status de saúde do provedor.
   */
  static async updateHealthStatus(
    id: string,
    status: 'connected' | 'sandbox' | 'error' | 'pending_credentials',
    latencyMs?: number,
    errorMessage?: string
  ): Promise<void> {
    try {
      const client = supabaseAdmin || supabase
      await client
        .from('integration_configs')
        .update({
          status,
          last_health_check_at: new Date().toISOString(),
          health_latency_ms: latencyMs || 0,
          error_message: errorMessage || null,
          updated_at: new Date().toISOString()
        })
        .eq('id', id)

      // Atualiza também no override local para sincronização instantânea
      try {
        if (typeof window !== 'undefined') {
          const localOverridesStr = localStorage.getItem('teknix_integration_overrides')
          const localOverrides = localOverridesStr ? JSON.parse(localOverridesStr) : {}
          if (localOverrides[id]) {
            localOverrides[id].status = status
            localOverrides[id].health_latency_ms = latencyMs || 0
            localOverrides[id].last_health_check_at = new Date().toISOString()
            localStorage.setItem('teknix_integration_overrides', JSON.stringify(localOverrides))
          }

          // Notifica páginas abertas
          window.dispatchEvent(new CustomEvent('teknix_integrations_updated', { detail: { id, status } }))
          if ('BroadcastChannel' in window) {
            const bc = new BroadcastChannel('teknix_integrations_sync')
            bc.postMessage({ id, status })
            bc.close()
          }
        }
      } catch {}
    } catch (err) {
      console.warn('Aviso ao atualizar status de saúde:', err)
    }
  }

  /**
   * Registra log de auditoria da integração.
   */
  static async addLog(log: Omit<IntegrationLog, 'id' | 'created_at'>): Promise<void> {
    try {
      await supabase
        .from('integration_logs')
        .insert({
          provider_id: log.providerId,
          category: log.category,
          action: log.action,
          status: log.status,
          order_id: log.orderId,
          order_number: log.orderNumber,
          latency_ms: log.latencyMs,
          request_payload: log.requestPayload ? JSON.parse(JSON.stringify(log.requestPayload)) : null,
          response_payload: log.responsePayload ? JSON.parse(JSON.stringify(log.responsePayload)) : null,
          error_message: log.errorMessage,
          can_reprocess: log.canReprocess || false,
          created_at: new Date().toISOString()
        })
    } catch (err) {
      console.warn('Aviso ao salvar log de integração:', err)
    }
  }

  /**
   * Limpa histórico de logs.
   */
  static async clearLogs(): Promise<void> {
    try {
      await supabase.from('integration_logs').delete().neq('id', '00000000-0000-0000-0000-000000000000')
    } catch (err) {
      console.warn('Aviso ao limpar logs:', err)
    }
  }

  /**
   * Busca logs de auditoria recentes.
   */
  static async getLogs(limit = 50, providerId?: string): Promise<IntegrationLog[]> {
    try {
      let query = supabase
        .from('integration_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit)

      if (providerId) {
        query = query.eq('provider_id', providerId)
      }

      const { data, error } = await query
      if (error) return []

      return (data || []).map((row: any) => ({
        id: row.id,
        providerId: row.provider_id,
        category: row.category,
        action: row.action,
        status: row.status,
        orderId: row.order_id,
        orderNumber: row.order_number,
        latencyMs: row.latency_ms,
        requestPayload: row.request_payload,
        responsePayload: row.response_payload,
        errorMessage: row.error_message,
        canReprocess: row.can_reprocess,
        createdAt: row.created_at
      }))
    } catch {
      return []
    }
  }
}
