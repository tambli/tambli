import { NextRequest, NextResponse } from 'next/server'
import { createHash, randomBytes } from 'crypto'
import { createClient } from '@supabase/supabase-js'
import { requireStaff } from '@/lib/require-staff'

function getAdminClient() {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceRoleKey) throw new Error('Configuração segura do servidor ausente.')
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || '', serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  })
}

function hashKey(value: string) {
  return createHash('sha256').update(value).digest('hex')
}

export async function GET() {
  const access = await requireStaff()
  if ('response' in access) return access.response

  const { data, error } = await getAdminClient()
    .from('api_keys')
    .select('id, name, key_prefix, permissions, last_used_at, expires_at, is_active, created_at')
    .order('created_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ keys: data || [] })
}

export async function POST(request: NextRequest) {
  const access = await requireStaff()
  if ('response' in access) return access.response

  const body = await request.json().catch(() => ({}))
  const name = String(body.name || 'Nova chave de API').trim().slice(0, 120)
  if (!name) return NextResponse.json({ error: 'Nome da chave é obrigatório.' }, { status: 400 })

  const rawKey = `tk_live_${randomBytes(32).toString('hex')}`
  const { data, error } = await getAdminClient()
    .from('api_keys')
    .insert({
      user_id: access.user.id,
      name,
      key_hash: hashKey(rawKey),
      key_prefix: rawKey.slice(0, 12),
      permissions: Array.isArray(body.permissions) ? body.permissions.map(String).slice(0, 20) : [],
      is_active: true
    })
    .select('id, name, key_prefix, permissions, last_used_at, expires_at, is_active, created_at')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  // The raw value is intentionally returned exactly once and never persisted.
  return NextResponse.json({ key: data, secret: rawKey }, { status: 201 })
}

export async function DELETE(request: NextRequest) {
  const access = await requireStaff()
  if ('response' in access) return access.response
  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'ID da chave é obrigatório.' }, { status: 400 })

  const { error } = await getAdminClient().from('api_keys').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return new NextResponse(null, { status: 204 })
}
