import { createClient } from '@supabase/supabase-js'

export interface MinimalReq {
  headers?: Record<string, string | string[] | undefined>
}

export interface MinimalRes {
  status(code: number): MinimalRes
  json(body: unknown): MinimalRes
}

export async function requireStaffAuth(req: MinimalReq, res: MinimalRes): Promise<{ userId: string; email?: string; role?: string } | null> {
  const rawAuth = req.headers?.authorization || req.headers?.Authorization
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth
  const token = typeof authHeader === 'string' && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''

  if (!token) {
    res.status(401).json({ error: 'Autenticação obrigatória (Bearer token ausente)' })
    return null
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
  // Operações fiscais exigem privilégio de servidor. Nunca usar a anon key
  // aqui: ela permitiria que qualquer sessão de cliente disparasse a operação.
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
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

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, status, is_master')
    .eq('id', data.user.id)
    .maybeSingle()

  const role = String(profile?.role || '').toUpperCase()
  const isActive = String(profile?.status || '').toUpperCase() === 'ACTIVE'
  const isStaff = profile?.is_master === true || ['MASTER', 'ADMIN', 'GERENTE'].includes(role)

  if (!isActive || !isStaff) {
    res.status(403).json({ error: 'Acesso restrito à equipe interna autorizada' })
    return null
  }

  return { userId: data.user.id, email: data.user.email, role }
}
