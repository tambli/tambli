import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

type InvitePayload = {
  name?: string
  email?: string
  role?: string
  permissions?: Array<{ permission_code?: string; granted?: boolean }>
  redirectTo?: string
}

function json(body: unknown, status = 200, origin?: string | null) {
  const response = NextResponse.json(body, { status })
  if (origin && (origin === 'http://localhost:5174' || origin === 'http://localhost:3000' || /^https:\/\/([a-z0-9-]+\.)?teknixbrasil\.com\.br$/i.test(origin))) {
    response.headers.set('Access-Control-Allow-Origin', origin)
    response.headers.set('Vary', 'Origin')
    response.headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    response.headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS')
  }
  return response
}

function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceRoleKey) throw new Error('Configuração segura do Supabase ausente.')
  return createClient(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
}

export async function OPTIONS(request: NextRequest) {
  return json({}, 200, request.headers.get('origin'))
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin')
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'Sessão não encontrada.' }, 401, origin)

  let payload: InvitePayload
  try {
    payload = await request.json()
  } catch {
    return json({ error: 'Dados do convite inválidos.' }, 400, origin)
  }

  const name = payload.name?.trim()
  const email = payload.email?.trim().toLowerCase()
  const role = payload.role?.trim().toUpperCase()
  const requestedPermissions = Array.isArray(payload.permissions) ? payload.permissions : []
  const requestedRedirect = payload.redirectTo?.trim()

  if (!name || !email || !role) return json({ error: 'Nome, e-mail e perfil são obrigatórios.' }, 400, origin)
  if (!/^\S+@\S+\.\S+$/.test(email)) return json({ error: 'Informe um e-mail válido.' }, 400, origin)

  try {
    const supabase = adminClient()
    const { data: authData, error: authError } = await supabase.auth.getUser(token)
    if (authError || !authData.user) return json({ error: 'Sua sessão expirou. Entre novamente.' }, 401, origin)

    const { data: caller, error: callerError } = await supabase
      .from('profiles')
      .select('role, status, is_master')
      .eq('id', authData.user.id)
      .single()

    if (callerError || !caller || String(caller.status || '').toUpperCase() !== 'ACTIVE' || (!caller.is_master && !['MASTER', 'ADMIN'].includes(String(caller.role).toUpperCase()))) {
      return json({ error: 'Você não tem autorização para convidar colaboradores.' }, 403, origin)
    }

    const isAllowedRedirect = (() => {
      if (!requestedRedirect || !origin) return false
      try {
        const target = new URL(requestedRedirect)
        if (target.origin !== origin) return false
        return target.pathname === '/redefinir-senha' || target.pathname === '/auth/callback'
      } catch {
        return false
      }
    })()
    const redirectTo = isAllowedRedirect ? requestedRedirect : undefined
    const { data: invitation, error: inviteError } = await supabase.auth.admin.inviteUserByEmail(email, {
      data: { name },
      ...(redirectTo ? { redirectTo } : {})
    })
    if (inviteError || !invitation.user) return json({ error: inviteError?.message || 'Não foi possível enviar o convite.' }, 400, origin)

    const userId = invitation.user.id
    const { error: profileError } = await supabase
      .from('profiles')
      .upsert({ id: userId, name, email, role, status: 'ACTIVE', is_master: false })
    if (profileError) return json({ error: profileError.message }, 500, origin)

    const deduped = [...new Map(
      requestedPermissions
        .filter(item => typeof item.permission_code === 'string' && item.permission_code.length > 0)
        .map(item => [item.permission_code!, { user_id: userId, permission_code: item.permission_code!, granted: item.granted === true }])
    ).values()]

    if (deduped.length > 0) {
      const { data: validCodes, error: catalogError } = await supabase
        .from('permissions')
        .select('code')
        .in('code', deduped.map(item => item.permission_code))
      if (catalogError) return json({ error: catalogError.message }, 500, origin)
      if ((validCodes || []).length !== deduped.length) return json({ error: 'Uma ou mais permissões não existem no catálogo do Supabase.' }, 400, origin)

      const { error: permissionsError } = await supabase
        .from('user_permissions')
        .upsert(deduped, { onConflict: 'user_id,permission_code' })
      if (permissionsError) return json({ error: permissionsError.message }, 500, origin)
    }

    return json({
      collaborator: { id: userId, name, email, role, status: 'ACTIVE', is_master: false },
      message: 'Convite enviado e permissões aplicadas.'
    }, 201, origin)
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Erro ao criar colaborador.' }, 500, origin)
  }
}
