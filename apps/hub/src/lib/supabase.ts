import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const globalProc = typeof globalThis !== 'undefined' ? (globalThis as any).process : undefined
const envProcess = globalProc && typeof globalProc.env === 'object' ? globalProc.env : {}

const supabaseUrl = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) || envProcess?.VITE_SUPABASE_URL || ''
const supabaseAnonKey = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) || envProcess?.VITE_SUPABASE_ANON_KEY || ''

if (!supabaseUrl || !supabaseAnonKey) {
  if (typeof window !== 'undefined') {
    console.error('Missing Supabase environment variables. Check .env file.')
  }
}

const g = globalThis as unknown as { __tambli_supabase_client?: SupabaseClient }
export const supabase: SupabaseClient =
  g.__tambli_supabase_client ||
  (g.__tambli_supabase_client = createClient(supabaseUrl || 'https://placeholder.supabase.co', supabaseAnonKey || 'placeholder-key'))

// The Hub runs in the browser. It must never contain a service-role key.
// Kept as an alias temporarily for existing callers; it always uses the
// authenticated visitor session and therefore remains subject to RLS.
export const supabaseAdmin = supabase
