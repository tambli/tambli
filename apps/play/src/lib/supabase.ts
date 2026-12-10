import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Missing Supabase environment variables. Check the Play deployment configuration.')
}

const globalClient = globalThis as typeof globalThis & { __tambli_play_supabase_client?: SupabaseClient }

// Reuse one browser client for authentication, Realtime and the ecosystem bus.
export const supabase: SupabaseClient =
  globalClient.__tambli_play_supabase_client ||
  (globalClient.__tambli_play_supabase_client = createClient(
    supabaseUrl || 'https://placeholder.supabase.co',
    supabaseAnonKey || 'placeholder-key'
  ))
