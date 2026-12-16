import { PlayCheckoutSession } from '../types/play'
import { supabase } from '../lib/supabase'

export { supabase }

export interface FetchSessionResult {
  session: PlayCheckoutSession | null
  error?: 'SESSION_NOT_FOUND' | 'SESSION_EXPIRED' | 'NETWORK_ERROR' | string
}

export class PlaySessionService {
  /**
   * Obtém os detalhes seguros da sessão via RPC pública isolada
   */
  async getSessionDetails(sessionId: string): Promise<FetchSessionResult> {
    try {
      const { data, error } = await supabase.rpc('fn_get_play_checkout_details', {
        p_session_id: sessionId
      })

      if (error) {
        console.error('[PlaySessionService] Erro ao buscar sessão via RPC:', error)
        return { session: null, error: error.message }
      }

      if (!data || data.error) {
        return { session: null, error: data?.error || 'SESSION_NOT_FOUND' }
      }

      return { session: data as PlayCheckoutSession }
    } catch (err: any) {
      return { session: null, error: err.message || 'NETWORK_ERROR' }
    }
  }

  /**
   * A confirmação de pagamento é responsabilidade exclusiva do webhook do
   * gateway (server-side). O frontend nunca marca uma sessão como paga.
   */

  /**
   * Cria sessão de teste para Platform Billing (para homologação e contratação SaaS)
   */
  async createPlatformBillingSession(params: {
    businessId: string
    moduleKey: string
    planType?: 'monthly' | 'annual'
    customerSnapshot?: Record<string, any>
  }): Promise<{ success: boolean; sessionId?: string; error?: string }> {
    try {
      const { data, error } = await supabase.rpc('fn_create_platform_billing_session', {
        p_business_id: params.businessId,
        p_module_key: params.moduleKey,
        p_plan_type: params.planType || 'monthly',
        p_customer_snapshot: params.customerSnapshot || {}
      })

      if (error) {
        return { success: false, error: error.message }
      }

      return { success: true, sessionId: data?.session_id }
    } catch (err: any) {
      return { success: false, error: err.message }
    }
  }
}

export const playSessionService = new PlaySessionService()
