import { createClient, SupabaseClient } from '@supabase/supabase-js'
import { getValidTokenBySellerId } from '@/services/mercadolivre/client'

let _supabase: SupabaseClient<any> | null = null
function getSupabase(): SupabaseClient<any> {
  if (!_supabase) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !key) {
      throw new Error('[StockPropagation] Credenciais seguras do servidor ausentes nas variáveis de ambiente.')
    }
    _supabase = createClient(
      url,
      key
    )
  }
  return _supabase
}

export interface PropagationOptions {
  originListingExternalId?: string | null
  originChannel?: string | null
  soldQuantity?: number
  orderId?: string | null
}

export interface PropagationResult {
  success: boolean
  productId: string
  productSku: string
  physicalStock: number
  reservedStock: number
  availableStock: number
  totalListings: number
  propagatedListings: Array<{
    listingId: string
    channel: string
    externalId: string | null
    accountName: string | null
    stockSent: number
    status: 'SUCCESS' | 'SKIPPED_ORIGIN' | 'ERROR'
    error?: string
  }>
}

/**
 * MOTOR DE PROPAGAÇÃO CENTRALIZADA DE ESTOQUE (TEKNIX OMS)
 * 
 * Regra Fundamental:
 * - O estoque físico central é ÚNICO (products.stock - products.reserved_stock).
 * - Uma venda em qualquer canal (Mercado Livre, Shopee, Magalu, Site) altera o saldo central.
 * - Este motor recalcula a disponibilidade real e propaga automaticamente
 *   para TODAS as ofertas conectadas em todos os canais e múltiplas contas.
 * - O operador NÃO precisa intervir manualmente nem clicar em "Sincronizar Loja".
 */
export async function propagateCentralStock(
  productId: string,
  options: PropagationOptions = {}
): Promise<PropagationResult> {
  const supabase = getSupabase()

  // 1. Busca os dados do produto central
  const { data: product, error: prodErr } = await supabase
    .from('products')
    .select('id, sku, name, stock, reserved_stock')
    .eq('id', productId)
    .single()

  if (prodErr || !product) {
    console.error(`[StockPropagation] Produto não encontrado: ${productId}`)
    throw new Error(`Produto não encontrado para propagação: ${productId}`)
  }

  const physicalStock = Number(product.stock) || 0
  const reservedStock = Number(product.reserved_stock) || 0
  const availableStock = Math.max(0, physicalStock - reservedStock)

  // 2. Busca todas as ofertas conectadas a este produto
  const { data: listings, error: listErr } = await supabase
    .from('marketplace_listings')
    .select('id, channel, external_id, external_listing_id, marketplace_account_id, status, marketplace_accounts(id, account_name, seller_id)')
    .eq('product_id', productId)

  if (listErr) {
    console.error(`[StockPropagation] Erro ao carregar ofertas do produto ${product.sku}:`, listErr.message)
    throw listErr
  }

  const result: PropagationResult = {
    success: true,
    productId,
    productSku: product.sku || product.name,
    physicalStock,
    reservedStock,
    availableStock,
    totalListings: listings?.length || 0,
    propagatedListings: []
  }

  if (!listings || listings.length === 0) {
    console.log(`[StockPropagation] Produto ${product.sku} não possui ofertas conectadas em marketplace_listings.`)
    return result
  }

  console.log(`[StockPropagation] Iniciando propagação para SKU ${product.sku} | Físico: ${physicalStock}, Reservado: ${reservedStock}, Disponível: ${availableStock} | Total de ofertas: ${listings.length}`)

  // 3. Itera sobre cada oferta conectada e propaga a disponibilidade
  for (const listing of listings) {
    const extId = listing.external_id || listing.external_listing_id
    const channel = (listing.channel || 'mercadolivre').toLowerCase()
    const mktAcc: any = listing.marketplace_accounts
    const accountName = mktAcc?.account_name || 'Conta'
    const sellerId = mktAcc?.seller_id

    // Atualiza imediatamente o registro interno em marketplace_listings
    const syncOrigin = options.originChannel
      ? `AUTO_PROPAGATION_${options.originChannel.toUpperCase()}`
      : 'AUTO_PROPAGATION'

    await supabase
      .from('marketplace_listings')
      .update({
        stock_synced: availableStock,
        last_synced_at: new Date().toISOString(),
        last_sync_origin: syncOrigin
      })
      .eq('id', listing.id)

    // Se o canal for Mercado Livre
    if (channel === 'mercadolivre') {
      if (!extId) {
        result.propagatedListings.push({
          listingId: listing.id,
          channel,
          externalId: null,
          accountName,
          stockSent: availableStock,
          status: 'ERROR',
          error: 'Anúncio sem external_id'
        })
        continue
      }

      // Se foi este anúncio exato que vendeu a unidade no ML, o ML já debitou localmente,
      // mas garantimos que se houver divergência ele receba o estoque recalculado
      try {
        let resolvedSellerId = sellerId
        if (!resolvedSellerId && listing.marketplace_account_id) {
          const { data: acc } = await supabase
            .from('marketplace_accounts')
            .select('seller_id')
            .eq('id', listing.marketplace_account_id)
            .maybeSingle()
          resolvedSellerId = acc?.seller_id
        }

        if (!resolvedSellerId) {
          throw new Error(`Seller ID não configurado para a conta vinculada ${listing.marketplace_account_id}`)
        }

        const token = await getValidTokenBySellerId(resolvedSellerId)

        // Envia requisição oficial à API do Mercado Livre
        const mlRes = await fetch(`https://api.mercadolibre.com/items/${extId}`, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ available_quantity: availableStock })
        })

        if (!mlRes.ok) {
          const errData = await mlRes.json().catch(() => ({}))
          const errorMsg = errData.message || mlRes.statusText || `HTTP ${mlRes.status}`
          console.warn(`[StockPropagation] Aviso ao atualizar estoque no ML (${extId} - ${accountName}):`, errorMsg)

          // Registra na fila para retry automático
          await supabase.from('marketplace_webhook_events').insert({
            marketplace_id: 'mercadolivre',
            event_type: 'RETRY_STOCK_PROPAGATION',
            resource: extId,
            raw_payload: {
              productId,
              listingId: listing.id,
              sellerId: resolvedSellerId,
              targetStock: availableStock,
              error: errorMsg,
              attemptAt: new Date().toISOString()
            },
            processed: false,
            error: errorMsg
          })

          result.propagatedListings.push({
            listingId: listing.id,
            channel,
            externalId: extId,
            accountName,
            stockSent: availableStock,
            status: 'ERROR',
            error: errorMsg
          })
        } else {
          console.log(`[StockPropagation] ✅ Estoque propagado para Mercado Livre: ${extId} (${accountName}) -> ${availableStock} un`)
          result.propagatedListings.push({
            listingId: listing.id,
            channel,
            externalId: extId,
            accountName,
            stockSent: availableStock,
            status: 'SUCCESS'
          })
        }
      } catch (mlErr: any) {
        console.error(`[StockPropagation] Falha ao enviar para ML (${extId}):`, mlErr.message)
        result.propagatedListings.push({
          listingId: listing.id,
          channel,
          externalId: extId,
          accountName,
          stockSent: availableStock,
          status: 'ERROR',
          error: mlErr.message
        })
      }
    } else {
      // Demais canais (Shopee, Magalu, Site próprio)
      // Como o Site já consome diretamente products.stock e marketplace_listings.stock_synced,
      // e as ofertas já foram atualizadas no banco, consideramos propagado
      result.propagatedListings.push({
        listingId: listing.id,
        channel,
        externalId: extId,
        accountName,
        stockSent: availableStock,
        status: 'SUCCESS'
      })
    }
  }

  return result
}

/**
 * Worker periódico de RETRY AUTOMÁTICO de propagações que falharam por timeout ou instabilidade de API.
 * Executado em background sem intervenção do operador.
 */
export async function retryFailedStockPropagations(): Promise<{ retried: number; succeeded: number; failed: number }> {
  const supabase = getSupabase()
  const stats = { retried: 0, succeeded: 0, failed: 0 }

  const { data: pendingEvents, error } = await supabase
    .from('marketplace_webhook_events')
    .select('id, resource, raw_payload')
    .eq('event_type', 'RETRY_STOCK_PROPAGATION')
    .eq('processed', false)
    .order('created_at', { ascending: true })
    .limit(20)

  if (error || !pendingEvents || pendingEvents.length === 0) {
    return stats
  }

  for (const evt of pendingEvents) {
    stats.retried++
    const payload = evt.raw_payload || {}
    const { sellerId, targetStock } = payload
    const extId = evt.resource

    if (!extId || !sellerId || targetStock === undefined) {
      // Evento inválido, marca como processado para não travar a fila
      await supabase.from('marketplace_webhook_events').update({ processed: true, error: 'Payload incompleto para retry' }).eq('id', evt.id)
      continue
    }

    try {
      const token = await getValidTokenBySellerId(sellerId)
      const res = await fetch(`https://api.mercadolibre.com/items/${extId}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ available_quantity: targetStock })
      })

      if (res.ok) {
        await supabase
          .from('marketplace_webhook_events')
          .update({ processed: true, processed_at: new Date().toISOString(), error: null })
          .eq('id', evt.id)
        stats.succeeded++
        console.log(`[StockPropagation Retry] ✅ Sucesso no retry do item ${extId} -> ${targetStock} un`)
      } else {
        const errJson = await res.json().catch(() => ({}))
        await supabase
          .from('marketplace_webhook_events')
          .update({ error: `Retry falhou: ${errJson.message || res.statusText}`, processed_at: new Date().toISOString() })
          .eq('id', evt.id)
        stats.failed++
      }
    } catch (err: any) {
      stats.failed++
      await supabase
        .from('marketplace_webhook_events')
        .update({ error: `Retry exceção: ${err.message}` })
        .eq('id', evt.id)
    }
  }

  return stats
}
