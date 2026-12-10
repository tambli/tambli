/* ==========================================================================
   TAMBLI HUB — BUSINESS ADMIN & MODULE GOVERNANCE SERVICE
   Operações atômicas via RPC com auditoria integrada e RBAC seguro no banco
   ========================================================================== */

import { supabase } from '../lib/supabase'
import type {
  Business,
  BusinessMember,
  BusinessModule,
  BusinessModuleRequest
} from '@tambli/types'

export interface BusinessWithStats extends Business {
  active_modules_count?: number
  members_count?: number
  pending_requests_count?: number
}

export class BusinessAdminService {
  /**
   * Busca todas as empresas com contadores de capacidades
   */
  static async listBusinesses(): Promise<BusinessWithStats[]> {
    try {
      const { data: businesses, error: bizErr } = await supabase
        .from('businesses')
        .select('*')
        .order('created_at', { ascending: false })

      if (bizErr) throw bizErr
      if (!businesses) return []

      // Hidrata com contadores de módulos e membros
      const { data: modules } = await supabase
        .from('business_modules')
        .select('business_id, status')
        .eq('status', 'active')

      const { data: members } = await supabase
        .from('business_members')
        .select('business_id')
        .eq('is_active', true)

      const { data: pendingReqs } = await supabase
        .from('business_module_requests')
        .select('business_id')
        .eq('status', 'pending')

      const activeModMap = new Map<string, number>()
      modules?.forEach(m => activeModMap.set(m.business_id, (activeModMap.get(m.business_id) || 0) + 1))

      const memberMap = new Map<string, number>()
      members?.forEach(m => memberMap.set(m.business_id, (memberMap.get(m.business_id) || 0) + 1))

      const pendingMap = new Map<string, number>()
      pendingReqs?.forEach(r => pendingMap.set(r.business_id, (pendingMap.get(r.business_id) || 0) + 1))

      return businesses.map(b => ({
        ...b,
        active_modules_count: activeModMap.get(b.id) || 0,
        members_count: memberMap.get(b.id) || 0,
        pending_requests_count: pendingMap.get(b.id) || 0
      }))
    } catch (e: any) {
      console.error('[BusinessAdminService.listBusinesses] Falha ao carregar empresas do banco:', e)
      throw new Error(e?.message || 'Falha na conexão com o banco de dados.')
    }
  }

  /**
   * Busca uma empresa individual com seus membros e módulos
   */
  static async getBusinessDetails(businessId: string): Promise<{
    business: Business | null
    members: BusinessMember[]
    modules: BusinessModule[]
    requestsHistory: BusinessModuleRequest[]
  }> {
    try {
      const { data: business, error: bizErr } = await supabase
        .from('businesses')
        .select('*')
        .eq('id', businessId)
        .single()

      if (bizErr) throw bizErr

      const { data: members, error: memErr } = await supabase
        .from('business_members')
        .select('*')
        .eq('business_id', businessId)

      if (memErr) throw memErr

      const { data: modules, error: modErr } = await supabase
        .from('business_modules')
        .select('*')
        .eq('business_id', businessId)

      if (modErr) throw modErr

      const { data: requestsHistory, error: reqErr } = await supabase
        .from('business_module_requests')
        .select('*')
        .eq('business_id', businessId)
        .order('requested_at', { ascending: false })

      if (reqErr) throw reqErr

      return {
        business: business || null,
        members: members || [],
        modules: modules || [],
        requestsHistory: requestsHistory || []
      }
    } catch (e: any) {
      console.error('[BusinessAdminService.getBusinessDetails] Falha ao buscar detalhes:', e)
      throw new Error(e?.message || 'Falha ao buscar dados da empresa no banco de dados.')
    }
  }

  /**
   * Busca todas as solicitações pendentes de aprovação na mesa de moderação
   */
  static async listPendingRequests(): Promise<BusinessModuleRequest[]> {
    try {
      const { data: requests, error } = await supabase
        .from('business_module_requests')
        .select('*, businesses(trade_name, legal_name, document)')
        .eq('status', 'pending')
        .order('requested_at', { ascending: true })

      if (error) throw error
      if (!requests) return []

      return requests.map(r => ({
        ...r,
        business: r.businesses ? {
          trade_name: r.businesses.trade_name,
          legal_name: r.businesses.legal_name,
          document: r.businesses.document
        } : undefined
      }))
    } catch (e: any) {
      console.error('[BusinessAdminService.listPendingRequests] Falha ao listar solicitações:', e)
      throw new Error(e?.message || 'Falha ao carregar solicitações pendentes do banco.')
    }
  }

  /**
   * Modera atômica e transacionalmente uma solicitação (Aprovar ou Rejeitar)
   * Invoca a Stored Procedure RPC fn_govern_module_request
   */
  static async governRequest(
    requestId: string,
    decision: 'approved' | 'rejected',
    reason?: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const { data, error } = await supabase.rpc('fn_govern_module_request', {
        p_request_id: requestId,
        p_decision: decision,
        p_reason: reason || null
      })

      if (error) throw error
      return { success: true }
    } catch (e: any) {
      console.warn('[BusinessAdminService.governRequest] Falha na moderação:', e)
      return { success: false, error: e?.message || 'Falha ao processar decisão de moderação.' }
    }
  }

  /**
   * Altera atômica e auditavelmente o status geral da empresa (Ativar, Suspender, Bloquear)
   */
  static async setBusinessStatus(
    businessId: string,
    newStatus: 'active' | 'suspended' | 'blocked',
    reason: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const { data, error } = await supabase.rpc('fn_set_business_status', {
        p_business_id: businessId,
        p_new_status: newStatus,
        p_reason: reason
      })

      if (error) throw error
      return { success: true }
    } catch (e: any) {
      console.warn('[BusinessAdminService.setBusinessStatus] Falha:', e)
      return { success: false, error: e?.message || 'Falha ao alterar status da empresa.' }
    }
  }

  /**
   * Altera diretamente a capacidade de um módulo (Conceder, Suspender, Bloquear)
   */
  static async setModuleStatus(
    businessId: string,
    moduleKey: string,
    newStatus: 'active' | 'suspended' | 'blocked' | 'available',
    reason?: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const { data, error } = await supabase.rpc('fn_set_business_module_status', {
        p_business_id: businessId,
        p_module_key: moduleKey,
        p_new_status: newStatus,
        p_reason: reason || null
      })

      if (error) throw error
      return { success: true }
    } catch (e: any) {
      console.warn('[BusinessAdminService.setModuleStatus] Falha:', e)
      return { success: false, error: e?.message || 'Falha ao alterar capacidade do módulo.' }
    }
  }
}
