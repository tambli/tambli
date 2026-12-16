import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { syncMercadoLivreAccount } from '@/services/mercadolivre/syncCatalog'
import { requireStaff } from '@/lib/require-staff'

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Configuração segura do Supabase ausente no servidor.')
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
}

export async function POST(request: Request) {
  try {
    const access = await requireStaff()
    if ('response' in access) return access.response

    const body = await request.json()
    const { access_token, refresh_token, seller_id: providedSellerId, account_name: providedName } = body

    if (!access_token) {
      return NextResponse.json({ error: 'access_token é obrigatório.' }, { status: 400 })
    }

    // 1. Validate token with Mercado Livre API and fetch user details
    let sellerId = providedSellerId
    let sellerNickname = providedName || 'TEKNIXBRASIL'

    try {
      const userRes = await fetch('https://api.mercadolibre.com/users/me', {
        headers: { Authorization: `Bearer ${access_token.trim()}` }
      })
      if (userRes.ok) {
        const userData = await userRes.json()
        if (userData.id) sellerId = userData.id.toString()
        if (userData.nickname) sellerNickname = userData.nickname
      } else if (providedSellerId) {
        const fallbackRes = await fetch(`https://api.mercadolibre.com/users/${providedSellerId}`, {
          headers: { Authorization: `Bearer ${access_token.trim()}` }
        })
        if (fallbackRes.ok) {
          const userData = await fallbackRes.json()
          if (userData.nickname) sellerNickname = userData.nickname
        }
      }
    } catch (e) {
      console.warn('Could not fetch ML user from token:', e)
    }

    if (!sellerId) {
      return NextResponse.json({ error: 'Não foi possível identificar o seller_id do token.' }, { status: 400 })
    }

    const supabase = getSupabase()
    const expiresAt = new Date(Date.now() + 6 * 3600 * 1000).toISOString() // 6 hours default

    // 2. Resolve marketplace record
    let marketplaceId = 'mercadolivre'
    const { data: mp } = await supabase
      .from('marketplaces')
      .select('id')
      .or('code.eq.MERCADO_LIVRE,code.eq.mercadolivre')
      .single()
    if (mp) marketplaceId = mp.id

    // 3. Upsert marketplace_connections
    const { data: existingConn } = await supabase
      .from('marketplace_connections')
      .select('id, user_id')
      .eq('seller_id', sellerId.toString())
      .single()

    let connectionUserId = existingConn?.user_id || null

    if (existingConn) {
      await supabase
        .from('marketplace_connections')
        .update({
          account_name: sellerNickname,
          access_token: access_token.trim(),
          refresh_token: refresh_token?.trim() || null,
          token_expires_at: expiresAt,
          is_active: true,
          last_sync_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', existingConn.id)
    } else {
      const { data: newConn, error: insertErr } = await supabase
        .from('marketplace_connections')
        .insert({
          user_id: connectionUserId,
          marketplace_id: 'mercadolivre',
          seller_id: sellerId.toString(),
          account_name: sellerNickname,
          access_token: access_token.trim(),
          refresh_token: refresh_token?.trim() || null,
          token_expires_at: expiresAt,
          is_active: true,
          last_sync_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select('user_id')
        .single()

      if (newConn) connectionUserId = newConn.user_id
    }

    // 4. Salva / Atualiza marketplace_accounts sem erro de constraint
    const { data: existingAcc } = await supabase
      .from('marketplace_accounts')
      .select('id')
      .eq('seller_id', sellerId.toString())
      .maybeSingle()

    if (existingAcc) {
      await supabase
        .from('marketplace_accounts')
        .update({
          marketplace_id: marketplaceId,
          account_name: sellerNickname,
          access_token: access_token.trim(),
          refresh_token: refresh_token?.trim() || null,
          token_expires_at: expiresAt,
          status: 'ACTIVE',
          connection_status: 'CONNECTED',
          last_sync_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', existingAcc.id)
    } else {
      await supabase
        .from('marketplace_accounts')
        .insert({
          marketplace_id: marketplaceId,
          user_id: connectionUserId,
          account_name: sellerNickname,
          seller_id: sellerId.toString(),
          access_token: access_token.trim(),
          refresh_token: refresh_token?.trim() || null,
          token_expires_at: expiresAt,
          status: 'ACTIVE',
          connection_status: 'CONNECTED',
          auto_sync_stock: true,
          auto_sync_prices: true,
          auto_import_orders: true,
          last_sync_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
    }

    // 5. Trigger immediate sync of orders & catalog
    let syncResults: any = { productsSynced: 0, ordersSynced: 0 }
    try {
      syncResults = await syncMercadoLivreAccount(sellerId.toString())
    } catch (syncErr: any) {
      console.error('Error during immediate token sync:', syncErr)
    }

    return NextResponse.json({
      success: true,
      message: `Conta ${sellerNickname} conectada e sincronizada com sucesso!`,
      seller_id: sellerId,
      seller_nickname: sellerNickname,
      ...syncResults
    })
  } catch (error: any) {
    console.error('Save token error:', error)
    return NextResponse.json({ error: error.message || 'Erro ao salvar token' }, { status: 500 })
  }
}
