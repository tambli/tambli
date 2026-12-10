/* ==========================================================================
   TAMBLI CORE — MÓDULO DE GOVERNANÇA, POLÍTICAS E WORKSPACES
   Regras agnósticas a valores hardcoded para controle de acesso multitenant
   ========================================================================== */

import type {
  BusinessModule,
  WorkspaceType,
  ModuleActivationPolicy,
  ModuleStatus,
  ModuleVisibility
} from '../../../types/index'

export * from '../../../types/index'

/**
 * Mapeamento entre Workspaces Focados e os módulos necessários para autorização
 */
export const WORKSPACE_REQUIRED_MODULES: Record<WorkspaceType, string | null> = {
  commerce: null, // Espaço base de visão geral
  empresas: null, // Espaço executivo empresarial
  agenda: 'agenda',
  link: 'link',
  orcamentos: 'orcamentos',
  loja: 'loja',
  pedidos: 'pedidos',
  cardapio: 'cardapio',
  catalogo: 'catalogo',
  encomendas: 'encomendas',
  recorrencia: 'recorrencia',
  reservas: 'reservas',
  locacao: 'locacao',
  eventos: 'eventos',
  fidelidade: 'fidelidade',
  compras: 'compras',
  perto: 'perto'
}

/**
 * Validação rigorosa de autorização de workspace
 * Retorna true se a empresa tiver o módulo ativo, ou se estiver em modo desenvolvimento/demonstração.
 */
export function canAccessWorkspace(modules: BusinessModule[] = [], workspace: WorkspaceType): boolean {
  if (workspace === 'commerce' || workspace === 'empresas') {
    return true
  }

  // Em ambiente sem restrição de licença ou catálogo livre, permite visualização
  if (modules.length === 0) {
    return true
  }

  if (workspace === 'agenda') {
    return modules.some(
      m => (m.module_key === 'agenda' || m.module_key === 'servicos') && m.status === 'active'
    )
  }

  const requiredModuleKey = WORKSPACE_REQUIRED_MODULES[workspace]
  if (!requiredModuleKey) return true

  return modules.some(
    m => (m.module_key === requiredModuleKey || m.module_key === 'commerce') && m.status === 'active'
  )
}

/**
 * Verifica se um módulo específico está ativo e operacional
 */
export function isModuleActive(modules: BusinessModule[] = [], moduleKey: string): boolean {
  return modules.some(m => m.module_key === moduleKey && m.status === 'active')
}

/**
 * Determina se o usuário pode autoativar o módulo de imediato (self_service)
 */
export function isSelfService(module: BusinessModule): boolean {
  return module.activation_policy === 'self_service' && module.status === 'available'
}

/**
 * Determina se o módulo necessita de aprovação manual no HUB
 */
export function requiresHubApproval(module: BusinessModule): boolean {
  return module.activation_policy === 'approval'
}

/**
 * Contexto de Entrada / Experiência Principal da Empresa
 * Determina o subdomínio e menu de acolhida inicial da empresa na Platform.
 * Ex: 'agenda', 'locacao', 'loja', 'link', 'orcamento'
 */
export function resolveEntryExperience(business?: { primary_experience?: string; entry_context?: string } | null): string {
  return business?.primary_experience || business?.entry_context || 'loja'
}


/**
 * Filtra módulos visíveis no catálogo para o lojista
 */
export function filterVisibleModules(modules: BusinessModule[] = []): BusinessModule[] {
  return modules.filter(m => m.visibility !== 'hidden' && m.visibility !== 'internal')
}
