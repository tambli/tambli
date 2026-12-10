/* ==========================================================================
   TAMBLI CORE — PLATFORM CONTEXT & MULTI-TENANT HOSTNAME RESOLVER
   Resolve dinamicamente o produto/experiência solicitado via hostname,
   o login contextual futuro e o negócio ativo do usuário.
   ========================================================================== */

export type ProductContextKey =
  | 'agenda'
  | 'link'
  | 'orcamentos'
  | 'loja'
  | 'pedidos'
  | 'encomendas'
  | 'recorrencia'
  | 'reservas'
  | 'locacao'
  | 'eventos'
  | 'fidelidade'
  | 'cardapio'
  | 'catalogo'
  | 'compras'
  | 'perto'
  | 'commerce'

export interface ProductContextMeta {
  key: ProductContextKey
  title: string
  loginPrompt: string
  tagline: string
  associatedModule: string
}

export const PRODUCT_CONTEXT_METADATA: Record<ProductContextKey, ProductContextMeta> = {
  agenda: {
    key: 'agenda',
    title: 'Agenda Tambli',
    loginPrompt: 'Entre na sua Agenda Tambli',
    tagline: 'Organize seus atendimentos.',
    associatedModule: 'agenda'
  },
  link: {
    key: 'link',
    title: 'Link Tambli',
    loginPrompt: 'Entre no Link Tambli',
    tagline: 'Criou. Enviou. Recebeu.',
    associatedModule: 'link'
  },
  orcamentos: {
    key: 'orcamentos',
    title: 'Orçamentos Tambli',
    loginPrompt: 'Entre em Orçamentos Tambli',
    tagline: 'Do orçamento ao fechamento.',
    associatedModule: 'orcamentos'
  },
  loja: {
    key: 'loja',
    title: 'Loja Tambli',
    loginPrompt: 'Entre na sua Loja Tambli',
    tagline: 'Sua loja. Seus clientes. Sua operação.',
    associatedModule: 'loja'
  },
  pedidos: {
    key: 'pedidos',
    title: 'Pedidos Tambli',
    loginPrompt: 'Entre no Gestor de Pedidos Tambli',
    tagline: 'Todos os seus pedidos organizados.',
    associatedModule: 'pedidos'
  },
  cardapio: {
    key: 'cardapio',
    title: 'Cardápio Tambli',
    loginPrompt: 'Entre no Cardápio Tambli',
    tagline: 'Seu cardápio pronto para vender.',
    associatedModule: 'loja'
  },
  catalogo: {
    key: 'catalogo',
    title: 'Catálogo Tambli',
    loginPrompt: 'Entre no Catálogo Tambli',
    tagline: 'Mostre tudo o que você oferece.',
    associatedModule: 'loja'
  },
  encomendas: {
    key: 'encomendas',
    title: 'Encomendas Tambli',
    loginPrompt: 'Entre em Encomendas Tambli',
    tagline: 'Da encomenda à entrega.',
    associatedModule: 'encomendas'
  },
  recorrencia: {
    key: 'recorrencia',
    title: 'Recorrência Tambli',
    loginPrompt: 'Entre em Recorrência Tambli',
    tagline: 'Cobranças recorrentes sob controle.',
    associatedModule: 'recorrencia'
  },
  reservas: {
    key: 'reservas',
    title: 'Reservas Tambli',
    loginPrompt: 'Entre em Reservas Tambli',
    tagline: 'Disponibilidade sem conflito.',
    associatedModule: 'reservas'
  },
  locacao: {
    key: 'locacao',
    title: 'Locação Tambli',
    loginPrompt: 'Entre na sua Locação Tambli',
    tagline: 'Seus ativos trabalhando por você.',
    associatedModule: 'locacao'
  },
  eventos: {
    key: 'eventos',
    title: 'Eventos Tambli',
    loginPrompt: 'Entre em Eventos Tambli',
    tagline: 'Do convite ao check-in.',
    associatedModule: 'eventos'
  },
  fidelidade: {
    key: 'fidelidade',
    title: 'Fidelidade Tambli',
    loginPrompt: 'Entre em Fidelidade Tambli',
    tagline: 'Faça seu cliente voltar.',
    associatedModule: 'fidelidade'
  },
  compras: {
    key: 'compras',
    title: 'Compras Tambli',
    loginPrompt: 'Entre em Compras Tambli',
    tagline: 'Inteligência de abastecimento.',
    associatedModule: 'compras'
  },
  perto: {
    key: 'perto',
    title: 'Tambli Perto',
    loginPrompt: 'Entre no Tambli Perto',
    tagline: 'Descoberta local & balcão.',
    associatedModule: 'perto'
  },
  commerce: {
    key: 'commerce',
    title: 'Tambli Empresas',
    loginPrompt: 'Entre na sua Empresa Tambli',
    tagline: 'Uma casa. Várias portas.',
    associatedModule: 'commerce'
  }
}

/**
 * Extrai o contexto do produto a partir do hostname solicitado
 * Ex: agenda.tambli.com.br -> 'agenda'
 *     orcamentos.tambli.com.br -> 'orcamentos'
 *     localhost:5174 ou localhost:5173 -> fallback para 'commerce'
 */
export function resolveHostnameContext(hostname: string = ''): {
  contextKey: ProductContextKey
  meta: ProductContextMeta
  isDedicatedSubdomain: boolean
} {
  const cleanHost = hostname.trim().toLowerCase()

  const subdomains: Array<{ prefix: string; key: ProductContextKey }> = [
    { prefix: 'agenda.', key: 'agenda' },
    { prefix: 'link.', key: 'link' },
    { prefix: 'orcamentos.', key: 'orcamentos' },
    { prefix: 'loja.', key: 'loja' },
    { prefix: 'pedidos.', key: 'pedidos' },
    { prefix: 'encomendas.', key: 'encomendas' },
    { prefix: 'recorrencia.', key: 'recorrencia' },
    { prefix: 'reservas.', key: 'reservas' },
    { prefix: 'locacao.', key: 'locacao' },
    { prefix: 'eventos.', key: 'eventos' },
    { prefix: 'fidelidade.', key: 'fidelidade' },
    { prefix: 'cardapio.', key: 'cardapio' },
    { prefix: 'catalogo.', key: 'catalogo' },
    { prefix: 'compras.', key: 'compras' },
    { prefix: 'perto.', key: 'perto' },
    { prefix: 'empresas.', key: 'commerce' }
  ]

  for (const { prefix, key } of subdomains) {
    if (cleanHost.startsWith(prefix) || cleanHost.includes(`.${prefix}`)) {
      return {
        contextKey: key,
        meta: PRODUCT_CONTEXT_METADATA[key],
        isDedicatedSubdomain: true
      }
    }
  }

  // Fallback padrão: workspace base Commerce
  return {
    contextKey: 'commerce',
    meta: PRODUCT_CONTEXT_METADATA.commerce,
    isDedicatedSubdomain: false
  }
}

/**
 * Armazenamento do negócio ativo no cliente
 */
const ACTIVE_BUSINESS_KEY = 'tambli_active_business_id'

export function getStoredActiveBusinessId(): string | null {
  if (typeof window === 'undefined') return null
  try {
    return localStorage.getItem(ACTIVE_BUSINESS_KEY)
  } catch {
    return null
  }
}

export function setStoredActiveBusinessId(businessId: string): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(ACTIVE_BUSINESS_KEY, businessId)
  } catch {}
}

export function clearStoredActiveBusinessId(): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.removeItem(ACTIVE_BUSINESS_KEY)
  } catch {}
}
