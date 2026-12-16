import { NextRequest, NextResponse } from 'next/server'
import { createClient, SupabaseClient } from '@supabase/supabase-js'
import { requireStaff } from '@/lib/require-staff'

let _supabase: SupabaseClient<any> | null = null
function getSupabase(): SupabaseClient<any> {
  if (!_supabase) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !key) throw new Error('Configuração segura do Supabase ausente no servidor.')
    _supabase = createClient(url, key)
  }
  return _supabase
}

export async function POST(request: NextRequest) {
  try {
    const access = await requireStaff()
    if ('response' in access) return access.response

    // O dono do arquivo é sempre o usuário autenticado. Nunca confiar em
    // userId vindo do FormData (poderia sobrescrever o avatar de outra conta).
    const userId = access.user.id

    const formData = await request.formData()
    const file = formData.get('file') as File | null

    if (!file) {
      return NextResponse.json({ error: 'File is required' }, { status: 400 })
    }

    const supabase = getSupabase()

    const ext = file.name.split('.').pop()
    const fileName = `${userId}-${Date.now()}.${ext}`
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('user-avatars')
      .upload(fileName, file, {
        upsert: true,
      })

    if (uploadError) {
      console.error('Avatar upload error:', uploadError)
      return NextResponse.json({ error: uploadError.message }, { status: 500 })
    }

    const { data: publicUrlData } = supabase.storage
      .from('user-avatars')
      .getPublicUrl(fileName)

    const avatarUrl = publicUrlData.publicUrl

    const { error: dbError } = await supabase
      .from('profiles')
      .update({ photo_url: avatarUrl, avatar_url: avatarUrl, updated_at: new Date().toISOString() })
      .eq('id', userId)

    if (dbError) {
      console.error('Profile update error:', dbError)
      return NextResponse.json({ error: dbError.message }, { status: 500 })
    }

    return NextResponse.json({ avatarUrl, success: true })
  } catch (error) {
    console.error('Upload error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
