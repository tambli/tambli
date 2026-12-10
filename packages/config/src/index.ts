/* ==========================================================================
   TAMBLI MONOREPO — CENTRAL DOMAINS & ENVIRONMENT CONFIG (@tambli/config)
   Fonte oficial e única de domínios, portas locais, CORS e Webhooks
   ========================================================================== */

export type AppEnvironment = 'development' | 'preview' | 'production'

/**
 * Tabela Oficial de Domínios de Produção
 */
export const TAMBLI_PRODUCTION_DOMAINS = {
  SITE: 'https://tambli.com.br',
  SITE_WWW: 'https://www.tambli.com.br',
  API: 'https://api.tambli.com.br',
  AUTH: 'https://auth.tambli.com.br',
  FLOW: 'https://flow.tambli.com.br',
  HUB: 'https://hub.tambli.com.br',
  MAIL: 'https://mail.tambli.com.br',
  MAIL_DOMAIN: 'mail.tambli.com.br',
  PLAY: 'https://play.tambli.com.br',
  PLAY_CHECKOUT: 'https://play.tambli.com.br',
  SECURITY: 'https://security.tambli.com.br',
  NOTIFICATIONS: 'https://notifications.tambli.com.br',
  BUSINESS: 'https://business.tambli.com.br',
} as const

export const TEKNIX_PRODUCTION_DOMAINS = TAMBLI_PRODUCTION_DOMAINS

/**
 * Tabela Oficial de Portas e URLs Locais de Desenvolvimento
 */
export const TAMBLI_DEVELOPMENT_DOMAINS = {
  SITE: 'http://localhost:5173',
  SITE_WWW: 'http://localhost:5173',
  API: 'http://localhost:3000/api',
  AUTH: 'http://localhost:5173/login',
  FLOW: 'http://localhost:3000',
  HUB: 'http://localhost:5174',
  MAIL: 'http://localhost:3000/api/mail',
  MAIL_DOMAIN: 'localhost',
  PLAY: 'http://localhost:5173/checkout',
  PLAY_CHECKOUT: 'http://localhost:5173/checkout',
  SECURITY: 'http://localhost:3000/api/security',
  NOTIFICATIONS: 'http://localhost:3000/api/notifications',
} as const

export const TEKNIX_DEVELOPMENT_DOMAINS = TAMBLI_DEVELOPMENT_DOMAINS

/**
 * Mapeamento Detalhado do Ecossistema Tambli
 */
export const TAMBLI_ECOSYSTEM = [
  {
    domain: 'tambli.com.br',
    role: 'Site oficial / e-commerce da Tambli',
    devUrl: 'http://localhost:5173',
    app: 'site'
  },
  {
    domain: 'api.tambli.com.br',
    role: 'API central — concentra as APIs e integrações do ecossistema',
    devUrl: 'http://localhost:3000/api',
    app: 'flow'
  },
  {
    domain: 'auth.tambli.com.br',
    role: 'Autenticação — login, sessão, tokens, 2FA e recuperação de acesso',
    devUrl: 'http://localhost:5173/login',
    app: 'auth'
  },
  {
    domain: 'flow.tambli.com.br',
    role: 'Tambli Flow — operação de marketplaces, pedidos, vendas, estoque, expedição etc.',
    devUrl: 'http://localhost:3000',
    app: 'flow'
  },
  {
    domain: 'hub.tambli.com.br',
    role: 'Tambli Hub — administração e gerenciamento da loja/site',
    devUrl: 'http://localhost:5174',
    app: 'hub'
  },
  {
    domain: 'mail.tambli.com.br',
    role: 'Serviço de e-mails transacionais e comunicações',
    devUrl: 'localhost',
    app: 'mail'
  },
  {
    domain: 'play.tambli.com.br',
    role: 'Tambli Play — checkout e fluxo de pagamento',
    devUrl: 'http://localhost:5173/checkout',
    app: 'play'
  },
  {
    domain: 'security.tambli.com.br',
    role: 'Central de Segurança — segurança da conta e do ecossistema',
    devUrl: 'http://localhost:3000/api/security',
    app: 'security'
  }
] as const

export const TEKNIX_ECOSYSTEM = TAMBLI_ECOSYSTEM

export const TAMBLI_WEBHOOK_ENDPOINTS = {
  MERCADO_LIVRE: 'https://api.tambli.com.br/webhooks/mercadolivre',
  SHOPEE: 'https://api.tambli.com.br/webhooks/shopee',
  AMAZON: 'https://api.tambli.com.br/webhooks/amazon',
  PAYMENTS: 'https://api.tambli.com.br/webhooks/payment',
  BREVO: 'https://api.tambli.com.br/webhooks/brevo'
} as const

export const TEKNIX_WEBHOOK_ENDPOINTS = TAMBLI_WEBHOOK_ENDPOINTS

/**
 * Origens autorizadas para CORS em Produção e Desenvolvimento
 */
export const TAMBLI_CORS_ALLOWED_ORIGINS = [
  'https://tambli.com.br',
  'https://www.tambli.com.br',
  'https://flow.tambli.com.br',
  'https://hub.tambli.com.br',
  'https://play.tambli.com.br',
  'https://auth.tambli.com.br',
  'https://api.tambli.com.br',
  'https://notifications.tambli.com.br',
  'https://security.tambli.com.br',
  'https://business.tambli.com.br',
  'https://tamblibrasil.com.br',
  'https://teknixbrasil.com.br',
  'https://www.teknixbrasil.com.br',
  'https://flow.teknixbrasil.com.br',
  'https://hub.teknixbrasil.com.br',
  'https://play.teknixbrasil.com.br',
  'https://auth.teknixbrasil.com.br',
  'https://api.teknixbrasil.com.br',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:3000'
] as const

export const TEKNIX_CORS_ALLOWED_ORIGINS = TAMBLI_CORS_ALLOWED_ORIGINS

/**
 * URLs de Redirecionamento e Callback Autorizadas no Supabase Auth
 */
export const SUPABASE_AUTH_REDIRECT_URLS = [
  'https://tambli.com.br/conta',
  'https://tambli.com.br/login',
  'https://auth.tambli.com.br',
  'https://flow.tambli.com.br',
  'https://hub.tambli.com.br',
  'https://play.tambli.com.br',
  'https://teknixbrasil.com.br/conta',
  'https://teknixbrasil.com.br/login',
  'http://localhost:5173/conta',
  'http://localhost:5173/login',
  'http://localhost:5174',
  'http://localhost:3000'
] as const

export const APP_PROJECTS = {
  SITE: 'site',
  FLOW: 'flow',
  HUB: 'hub',
  PLAY: 'play',
  AUTH: 'auth',
  API: 'api'
} as const

export const SYSTEM_DEFAULTS = {
  CURRENCY: 'BRL',
  LOCALE: 'pt-BR',
  COUNTRY: 'Brasil',
  STORE_NAME: 'Tambli Store'
} as const

export function getAppUrl(
  app: keyof typeof TAMBLI_PRODUCTION_DOMAINS,
  env: AppEnvironment = 'production'
): string {
  if (env === 'development') {
    const developmentDomains = TAMBLI_DEVELOPMENT_DOMAINS as Partial<Record<keyof typeof TAMBLI_PRODUCTION_DOMAINS, string>>
    return developmentDomains[app] || TAMBLI_PRODUCTION_DOMAINS[app]
  }
  return TAMBLI_PRODUCTION_DOMAINS[app]
}

export * from './productRegistry'
