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
    const {
      platform_id,
      platform_code,
      account_name,
      seller_id,
      access_token,
      refresh_token,
      secret_key
    } = body

    if (!seller_id && !account_name) {
      return NextResponse.json(
        { error: 'ID da conta / Vendedor ou Nome da conta é obrigatório.' },
        { status: 400 }
      )
    }

    const supabase = getSupabase()
    const cleanSellerId = (seller_id || `acc_${Date.now()}`).toString().trim()
    let cleanAccountName = (account_name || `Conta ${cleanSellerId}`).trim()
    const token = (access_token || secret_key || '').trim()

    // 1. Se for Mercado Livre e tiver token, tenta buscar dados reais da conta via API
    const isMercadoLivre =
      platform_id === 'mercadolivre' ||
      platform_code === 'MERCADO_LIVRE' ||
      platform_id === 'mercado_livre'

    if (isMercadoLivre && token) {
      try {
        const userRes = await fetch('https://api.mercadolibre.com/users/me', {
          headers: { Authorization: `Bearer ${token}` }
        })
        if (userRes.ok) {
          const userData = await userRes.json()
          if (userData.nickname && !account_name) {
            cleanAccountName = userData.nickname
          }
        }
      } catch (e) {
        console.warn('Não foi possível validar dados na API do ML:', e)
      }
    }

    // 2. Localiza ou cria o registro do marketplace
    let marketplaceUuid: string | null = null
    const { data: mp } = await supabase
      .from('marketplaces')
      .select('id, code')
      .or(`code.eq.${platform_code || 'MERCADO_LIVRE'},code.ilike.%${platform_id || 'mercadolivre'}%`)
      .limit(1)
      .maybeSingle()

    if (mp) {
      marketplaceUuid = mp.id
    } else {
      const { data: newMp, error: mpErr } = await supabase
        .from('marketplaces')
        .insert({
          name: cleanAccountName,
          code: platform_code || (platform_id ? platform_id.toUpperCase() : 'OUTRO'),
          type: 'MARKETPLACE',
          status: 'ACTIVE'
        })
        .select('id')
        .single()

      if (!mpErr && newMp) {
        marketplaceUuid = newMp.id
      }
    }

    // 3. Salva / Atualiza em marketplace_connections (sem depender de constraint ON CONFLICT)
    const { data: existingConn } = await supabase
      .from('marketplace_connections')
      .select('id, user_id')
      .eq('seller_id', cleanSellerId)
      .maybeSingle()

    const connectionUserId = existingConn?.user_id || null

    if (existingConn) {
      const { error: updateConnErr } = await supabase
        .from('marketplace_connections')
        .update({
          account_name: cleanAccountName,
          access_token: token || null,
          refresh_token: refresh_token || null,
          is_active: true,
          last_sync_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', existingConn.id)

      if (updateConnErr) {
        console.error('Erro ao atualizar marketplace_connections:', updateConnErr)
        throw new Error(`Erro ao atualizar conexão: ${updateConnErr.message}`)
      }
    } else {
      const { error: insertConnErr } = await supabase
        .from('marketplace_connections')
        .insert({
          user_id: connectionUserId,
          marketplace_id: platform_id || 'mercadolivre',
          seller_id: cleanSellerId,
          account_name: cleanAccountName,
          access_token: token || null,
          refresh_token: refresh_token || null,
          is_active: true,
          last_sync_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })

      if (insertConnErr) {
        console.error('Erro ao inserir em marketplace_connections:', insertConnErr)
        throw new Error(`Erro ao salvar conexão: ${insertConnErr.message}`)
      }
    }

    // 4. Salva / Atualiza em marketplace_accounts (sem depender de constraint ON CONFLICT)
    const { data: existingAcc } = await supabase
      .from('marketplace_accounts')
      .select('id')
      .eq('seller_id', cleanSellerId)
      .maybeSingle()

    if (existingAcc) {
      const { error: updateAccErr } = await supabase
        .from('marketplace_accounts')
        .update({
          marketplace_id: marketplaceUuid || existingAcc.id,
          account_name: cleanAccountName,
          access_token: token || null,
          refresh_token: refresh_token || null,
          status: 'ACTIVE',
          last_sync_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', existingAcc.id)

      if (updateAccErr) {
        console.error('Erro ao atualizar marketplace_accounts:', updateAccErr)
        throw new Error(`Erro ao atualizar conta: ${updateAccErr.message}`)
      }
    } else {
      const { error: insertAccErr } = await supabase
        .from('marketplace_accounts')
        .insert({
          marketplace_id: marketplaceUuid,
          user_id: connectionUserId,
          account_name: cleanAccountName,
          seller_id: cleanSellerId,
          access_token: token || null,
          refresh_token: refresh_token || null,
          status: 'ACTIVE',
          auto_sync_stock: true,
          auto_sync_prices: true,
          auto_import_orders: true,
          last_sync_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })

      if (insertAccErr) {
        console.error('Erro ao inserir em marketplace_accounts:', insertAccErr)
        throw new Error(`Erro ao salvar conta: ${insertAccErr.message}`)
      }
    }

    // 5. Se for Mercado Livre, dispara a sincronização inicial
    if (isMercadoLivre && token) {
      try {
        await syncMercadoLivreAccount(cleanSellerId)
      } catch (syncErr) {
        console.warn('Aviso na sincronização inicial:', syncErr)
      }
    }

    return NextResponse.json({
      success: true,
      message: `Conta "${cleanAccountName}" conectada com sucesso!`,
      account: {
        account_name: cleanAccountName,
        seller_id: cleanSellerId,
        status: 'ACTIVE'
      }
    })
  } catch (error: any) {
    console.error('Erro ao conectar marketplace:', error)
    return NextResponse.json(
      { error: error.message || 'Erro ao conectar canal de venda no banco de dados.' },
      { status: 500 }
    )
  }
}
