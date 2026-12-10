import { createClient, type SupabaseClient } from '@supabase/supabase-js'

declare const process: any

const env = ((typeof import.meta !== 'undefined' && import.meta.env) ? import.meta.env : (typeof process !== 'undefined' && process.env) ? process.env : {}) as Record<string, string | undefined>
const supabaseUrl = env.VITE_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || 'https://iyfdahsdvmqcwlnygyuc.supabase.co'
const supabaseAnonKey = env.VITE_SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_kJv4d1qid10kklhw--_f_Q_G4lFkz4_'

const g = globalThis as unknown as { __tambli_supabase_client?: SupabaseClient }
export const supabase: SupabaseClient =
  g.__tambli_supabase_client ||
  (g.__tambli_supabase_client = createClient(supabaseUrl, supabaseAnonKey))
