import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { requireStaff } from '@/lib/require-staff'

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Configuração segura do Supabase ausente no servidor.')
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
}

export async function GET(req: NextRequest) {
  try {
    const access = await requireStaff()
    if ('response' in access) return access.response

    const { searchParams } = new URL(req.url)
    const conversationId = searchParams.get('conversation_id')

    if (!conversationId) {
      return NextResponse.json({ messages: [] })
    }

    const supabase = getAdminClient()

    // Canal "Geral" = mensagens do canal conv-geral
    if (conversationId === 'conv-geral') {
      const { data, error } = await supabase
        .from('internal_messages')
        .select('*')
        .eq('conversation_id', 'conv-geral')
        .order('created_at', { ascending: true })
        .limit(500)

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 })
      }

      const formatted = (data || []).map((m: any) => ({
        ...m,
        sender_photo: m.metadata?.sender_photo || undefined
      }))

      return NextResponse.json({ messages: formatted })
    }

    // Outros canais: filtrar por conversation_id
    const { data, error } = await supabase
      .from('internal_messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    const formatted = (data || []).map((m: any) => ({
      ...m,
      sender_photo: m.metadata?.sender_photo || undefined
    }))

    return NextResponse.json({ messages: formatted })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const access = await requireStaff()
    if ('response' in access) return access.response

    const body = await req.json()
    const supabase = getAdminClient()

    // Valida se o sender_id é um UUID válido para evitar erros de sintaxe do Postgres
    let senderId = body.sender_id
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    if (!senderId || !uuidRegex.test(senderId)) {
      // Se não for UUID válido (ex: 'user-current'), usa UUID padrão zerado seguro
      senderId = '00000000-0000-0000-0000-000000000000'
    }

    let senderPhoto = body.sender_photo || body.metadata?.sender_photo || null
    if (!senderPhoto && senderId && senderId !== '00000000-0000-0000-0000-000000000000') {
      const { data: prof } = await supabase.from('profiles').select('avatar_url, photo_url').eq('id', senderId).maybeSingle()
      if (prof) {
        senderPhoto = prof.avatar_url || prof.photo_url || null
      }
    }

    const mergedMetadata = {
      ...(body.metadata || {}),
      ...(senderPhoto ? { sender_photo: senderPhoto } : {})
    }

    const { data, error } = await supabase
      .from('internal_messages')
      .insert({
        id: body.id || `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        conversation_id: body.conversation_id,
        sender_id: senderId,
        sender_name: body.sender_name || 'Usuário',
        content: body.content || '',
        message_type: body.message_type || 'TEXT',
        metadata: mergedMetadata,
        reply_to: body.reply_to || null,
        created_at: body.created_at || new Date().toISOString()
      })

    if (error) {
      console.error('[API /api/chat/messages POST Error]:', error)
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    // Touch conversation updated_at
    await supabase
      .from('internal_conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', body.conversation_id)

    return NextResponse.json({ success: true, message: data })
  } catch (err: any) {
    console.error('[API /api/chat/messages POST Exception]:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
