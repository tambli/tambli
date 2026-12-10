import { createClient } from '@supabase/supabase-js'

export interface MinimalReq {
  headers?: Record<string, string | string[] | undefined>
}

export interface MinimalRes {
  status(code: number): MinimalRes
  json(body: unknown): MinimalRes
}

export async function requireStaffAuth(req: MinimalReq, res: MinimalRes): Promise<{ userId: string; email?: string } | null> {
  const rawAuth = req.headers?.authorization || req.headers?.Authorization
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth
  const token = typeof authHeader === 'string' && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''

  if (!token) {
    res.status(401).json({ error: 'Autenticação obrigatória (Bearer token ausente)' })
    return null
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) {
    res.status(500).json({ error: 'Configuração de autenticação do Supabase ausente' })
    return null
  }

  const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data?.user) {
    res.status(401).json({ error: 'Sessão inválida ou expirada' })
    return null
  }

  return { userId: data.user.id, email: data.user.email }
}
