import { createClient, type SupabaseClient } from '@supabase/supabase-js'

declare const process: any

const env = ((typeof import.meta !== 'undefined' && import.meta.env) ? import.meta.env : (typeof process !== 'undefined' && process.env) ? process.env : {}) as Record<string, string | undefined>
// Projeto Supabase oficial do ecossistema Tambli. A chave publishable é
// pública por definição; o acesso real continua limitado por RLS.
const supabaseUrl = env.VITE_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = env.VITE_SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Configuração pública do Supabase ausente: defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.')
}

// Os módulos Tambli rodam em portas diferentes durante o desenvolvimento
// (Marketplace, HUB e Developers). O localStorage é isolado por porta; por
// isso a sessão não chegava ao Portal Developers mesmo com o usuário logado.
// Esta ponte mantém um espelho curto da sessão em cookie no domínio local,
// preservando localStorage como fallback para ambientes legados.
const sharedStorage = {
  getItem(key: string): string | null {
    if (typeof document !== 'undefined') {
      const cookie = document.cookie.split('; ').find(item => item.startsWith(`${encodeURIComponent(key)}=`))
      if (cookie) return decodeURIComponent(cookie.slice(cookie.indexOf('=') + 1))
    }
    if (typeof localStorage !== 'undefined') {
      const legacyValue = localStorage.getItem(key)
      if (legacyValue && typeof document !== 'undefined') {
        const secure = window.location.protocol === 'https:' ? '; Secure' : ''
        document.cookie = `${encodeURIComponent(key)}=${encodeURIComponent(legacyValue)}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`
      }
      return legacyValue
    }
    return null
  },
  setItem(key: string, value: string): void {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value)
    if (typeof document !== 'undefined') {
      const secure = window.location.protocol === 'https:' ? '; Secure' : ''
      document.cookie = `${encodeURIComponent(key)}=${encodeURIComponent(value)}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`
    }
  },
  removeItem(key: string): void {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key)
    if (typeof document !== 'undefined') document.cookie = `${encodeURIComponent(key)}=; Path=/; Max-Age=0; SameSite=Lax`
  }
}

const g = globalThis as unknown as { __tambli_supabase_client?: SupabaseClient }
export const supabase: SupabaseClient =
  g.__tambli_supabase_client ||
  (g.__tambli_supabase_client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { storage: sharedStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  }))
