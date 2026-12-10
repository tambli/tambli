import { NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'

/**
 * Protects server routes that expose operational or integration data.
 * Service-role clients must only be reached after the current session is
 * verified as an active internal user.
 */
export async function requireStaff() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { response: NextResponse.json({ error: 'Não autenticado.' }, { status: 401 }) }
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, status, is_master')
    .eq('id', user.id)
    .maybeSingle()

  const role = String(profile?.role || '')
  const allowed = profile?.status === 'ACTIVE' && (
    profile?.is_master === true || ['MASTER', 'ADMIN', 'GERENTE'].includes(role)
  )

  if (!allowed) {
    return { response: NextResponse.json({ error: 'Acesso restrito à equipe interna.' }, { status: 403 }) }
  }

  return { user }
}
