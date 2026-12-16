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

  const role = String(profile?.role || '').toUpperCase()
  const status = String(profile?.status || '').toUpperCase()
  const isMaster = profile?.is_master === true
  const allowed = status === 'ACTIVE' && (isMaster || ['MASTER', 'ADMIN', 'GERENTE'].includes(role))

  if (!allowed) {
    return { response: NextResponse.json({ error: 'Acesso restrito à equipe interna.' }, { status: 403 }) }
  }

  return { user, role, isMaster }
}

/**
 * Restringe operações administrativas (criação/edição/exclusão de usuários e
 * permissões) a MASTER/ADMIN. Usado no início de cada Server Action.
 */
export async function requireAdmin() {
  const access = await requireStaff()

  if ('response' in access) return access

  if (!access.isMaster && !['MASTER', 'ADMIN'].includes(access.role)) {
    return { response: NextResponse.json({ error: 'Apenas MASTER ou ADMIN.' }, { status: 403 }) }
  }

  return access
}
