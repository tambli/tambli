/* ==========================================================================
   TEKNIX EDGE PROXY CLIENT
   Invoca a Edge Function / RPC do Supabase para executar chamadas externas
   no SERVIDOR. O navegador nunca envia nem recebe tokens de autenticação.
   ========================================================================== */

import { supabase } from '../../lib/supabase'

export class EdgeProxy {
  static async invoke(provider: string, action: string, payload: any = {}): Promise<any> {
    try {
      // 1. Tenta invocar a Edge Function do Supabase (Server-side)
      const { data, error } = await supabase.functions.invoke('integrations-proxy', {
        body: { provider, action, payload }
      })

      if (!error && data) {
        return data
      }

      // 2. Se a Edge Function não estiver implantada, utiliza a RPC interna fn_execute_integration
      const { data: rpcData, error: rpcError } = await supabase.rpc('fn_execute_integration', {
        p_provider_id: provider,
        p_action: action,
        p_payload: payload
      })

      if (!rpcError && rpcData) {
        return rpcData
      }

      // 3. Retorna erro real sem mascarar falha de integração
      const errorMsg = rpcError?.message || error?.message || 'Integração indisponível no servidor.'
      return {
        success: false,
        isMock: false,
        status: 'error',
        error: errorMsg,
        message: errorMsg
      }
    } catch (err: any) {
      console.warn(`[EdgeProxy] Erro em ${provider}/${action}:`, err?.message)
      return {
        success: false,
        isMock: false,
        status: 'error',
        error: err?.message || 'Falha de comunicação com o servidor.',
        message: err?.message || 'Falha de comunicação com o servidor.'
      }
    }
  }
}
