import { createClient } from '@supabase/supabase-js'
import { getValidTokenBySellerId } from './client'
import { matchAndLinkExternalListing } from '../catalog/matcher'
import { processSaleDeduction, processSaleCancellation } from '../inventory/stockService'

function getSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export type MercadoLivreSyncOptions = {
  /** Sincroniza anúncios em products/marketplace_listings (legado). Desligado por padrão — use productSync. */
  syncCatalog?: boolean
  /** Sincroniza pedidos recentes. */
  syncOrders?: boolean
}

export async function syncMercadoLivreAccount(
  sellerId: string,
  options: MercadoLivreSyncOptions = {}
) {
  const { syncCatalog = false, syncOrders = true } = options
  const supabase = getSupabase()

  const results = {
    productsSynced: 0,
    ordersSynced: 0,
    errors: [] as string[]
  }

  // 1. Get authenticated seller token
  let token: string
  try {
    token = await getValidTokenBySellerId(sellerId)
  } catch (err: any) {
    console.error(`[Sync ML] Token error for seller ${sellerId}:`, err.message)
    results.errors.push(err.message)
    return results
  }

  // Resolve Marketplace ID & Account ID
  let marketplaceId = 'mercadolivre'
  const { data: mp } = await supabase
    .from('marketplaces')
    .select('id')
    .or('code.eq.MERCADO_LIVRE,code.eq.mercadolivre')
    .single()
  if (mp) marketplaceId = mp.id

  const { data: mpAcc } = await supabase
    .from('marketplace_accounts')
    .select('id')
    .eq('seller_id', sellerId)
    .single()
  const marketplaceAccountId = mpAcc?.id || null

  // ----------------------------------------------------
  // 2. Fetch & Sync Seller's Active Items (legado — opt-in)
  // ----------------------------------------------------
  if (!syncCatalog) {
    // Catálogo fica a cargo do productSync (ml_listings) para evitar corrida de dados
  } else try {
    const statuses = ['active', 'paused', 'closed']
    const itemIdsSet = new Set<string>()

    for (const st of statuses) {
      try {
        const searchRes = await fetch(`https://api.mercadolibre.com/users/${sellerId}/items/search?status=${st}&limit=50`, {
          headers: { Authorization: `Bearer ${token}` }
        })
        if (searchRes.ok) {
          const searchData = await searchRes.json()
          for (const id of (searchData.results || [])) {
            itemIdsSet.add(id)
          }
        }
      } catch (err) {
        console.warn(`[Sync ML] Erro ao buscar anúncios com status=${st}:`, err)
      }
    }

    const itemIds: string[] = Array.from(itemIdsSet)

    if (itemIds.length > 0) {
      for (let i = 0; i < itemIds.length; i += 20) {
        const batchIds = itemIds.slice(i, i + 20).join(',')
        const multiGetRes = await fetch(`https://api.mercadolibre.com/items?ids=${batchIds}`, {
          headers: { Authorization: `Bearer ${token}` }
        })

        if (multiGetRes.ok) {
          const itemsData: { code: number; body: any }[] = await multiGetRes.json()

          for (const wrapper of itemsData) {
            if (wrapper.code !== 200 || !wrapper.body) continue
            const item = wrapper.body

            const sellerSku = item.seller_custom_field || null
            const title = item.title
            const price = Number(item.price) || 0
            const stock = Number(item.available_quantity) || 0
            const itemStatus = item.status ? String(item.status).toUpperCase() : 'ACTIVE'

            const brandAttr = item.attributes?.find((a: any) => a.id === 'BRAND')?.value_name || null
            const modelAttr = item.attributes?.find((a: any) => a.id === 'MODEL')?.value_name || null
            const gtinAttr = item.attributes?.find((a: any) => a.id === 'GTIN' || a.id === 'EAN')?.value_name || null
            const primaryPic = (item.pictures?.[0]?.secure_url || item.pictures?.[0]?.url || item.thumbnail || '').replace('http://', 'https://')

            // Vinculação Anti-Duplicação: NUNCA cria produto duplicado
            const matchResult = await matchAndLinkExternalListing({
              channel: 'mercadolivre',
              externalId: item.id,
              title,
              price,
              stock,
              status: itemStatus,
              sellerSku,
              gtin: gtinAttr,
              brand: brandAttr,
              model: modelAttr,
              catalogProductId: item.catalog_product_id || null,
              thumbnailUrl: primaryPic,
              permalink: item.permalink,
              marketplaceAccountId: marketplaceAccountId || sellerId
            })

            // Se o produto central foi vinculado e não tem imagens, cadastra
            if (matchResult.productId && item.pictures?.length) {
              const { count } = await supabase
                .from('product_images')
                .select('*', { count: 'exact', head: true })
                .eq('product_id', matchResult.productId)

              if ((count || 0) === 0) {
                for (let pi = 0; pi < item.pictures.length; pi++) {
                  const picUrl = (item.pictures[pi].secure_url || item.pictures[pi].url || '').replace('http://', 'https://')
                  if (picUrl) {
                    await supabase.from('product_images').insert({
                      product_id: matchResult.productId,
                      url: picUrl,
                      is_primary: pi === 0,
                      sort_order: pi
                    })
                  }
                }
              }
            }

            results.productsSynced++
          }
        }
      }
    }
  } catch (err: any) {
    console.error('[Sync ML] Error fetching items:', err)
    results.errors.push(err.message)
  }

  // ----------------------------------------------------
  // 3. Fetch & Reconcile Recent Orders
  // ----------------------------------------------------
  if (!syncOrders) {
    return results
  }

  try {
    const ordersRes = await fetch(`https://api.mercadolibre.com/orders/search?seller=${sellerId}&limit=50&sort=date_desc`, {
      headers: { Authorization: `Bearer ${token}` }
    })

    if (ordersRes.ok) {
      const ordersData = await ordersRes.json()
      const orders: any[] = ordersData.results || []

      for (const ord of orders) {
        const orderId = ord.id.toString()
        const orderNumber = `MLB-${orderId}`
        const totalAmount = Number(ord.total_amount) || 0
        const dateCreated = ord.date_created ? ord.date_created.split('T')[0] : new Date().toISOString().split('T')[0]
        const customerName = `${ord.buyer?.first_name || ''} ${ord.buyer?.last_name || ''}`.trim() || ord.buyer?.nickname || 'Cliente Mercado Livre'

        // Resolve shipment details
        let tracking = ''
        let address = ''
        let city = ''
        let state = ''
        let zip = ''
        let shippingMethod = 'Mercado Envios'
        let shippingCost = 0

        if (ord.shipping?.id) {
          try {
            const shipRes = await fetch(`https://api.mercadolibre.com/shipments/${ord.shipping.id}`, {
              headers: { Authorization: `Bearer ${token}` }
            })
            if (shipRes.ok) {
              const shipData = await shipRes.json()
              tracking = shipData.tracking_number || shipData.tracking_id || `MEL${ord.shipping.id}`
              address = `${shipData.receiver_address?.street_name || ''} ${shipData.receiver_address?.street_number || ''}`.trim() || 'Endereço Mercado Envios'
              city = shipData.receiver_address?.city?.name || 'São Paulo'
              state = shipData.receiver_address?.state?.id || 'SP'
              zip = shipData.receiver_address?.zip_code || '06412-270'
              shippingCost = Number(shipData.base_cost || 0)
              shippingMethod = shipData.logistic_type ? `Mercado Envios (${shipData.logistic_type.toUpperCase()})` : 'Mercado Envios'
            }
          } catch (e) {
            console.warn('[Sync ML] Shipping fetch warning:', e)
          }
        }

        const statusMap: Record<string, string> = {
          paid: 'PAGO',
          confirmed: 'PAGO',
          payment_required: 'NOVO',
          payment_in_process: 'NOVO',
          partially_paid: 'NOVO',
          cancelled: 'CANCELADO',
          invalid: 'CANCELADO'
        }
        const orderStatus = statusMap[ord.status] || 'PAGO'

        // A. Upsert into orders com verificação estrita e remoção de duplicatas
        const { data: existingOrders } = await supabase
          .from('orders')
          .select('id')
          .eq('order_number', orderNumber)

        let dbOrderId: string | null = (existingOrders && existingOrders.length > 0) ? existingOrders[0].id : null
        if (existingOrders && existingOrders.length > 0) {
          await supabase
            .from('orders')
            .update({
              customer_name: customerName,
              total_amount: totalAmount,
              status: orderStatus,
              tracking_code: tracking,
              carrier: shippingMethod,
              notes: `${address}, ${city} - BR-${state} CEP: ${zip}`,
              updated_at: new Date().toISOString()
            })
            .eq('id', existingOrders[0].id)

          if (existingOrders.length > 1) {
            const dupOrderIds = existingOrders.slice(1).map(o => o.id)
            await supabase.from('orders').delete().in('id', dupOrderIds)
          }
        } else {
          const { data: newOrder } = await supabase
            .from('orders')
            .insert({
              order_number: orderNumber,
              marketplace_id: marketplaceId,
              customer_name: customerName,
              total_amount: totalAmount,
              status: orderStatus,
              tracking_code: tracking,
              carrier: shippingMethod,
              notes: `${address}, ${city} - BR-${state} CEP: ${zip}`,
              created_at: ord.date_created || new Date().toISOString(),
              updated_at: new Date().toISOString()
            })
            .select('id')
            .single()
          dbOrderId = newOrder?.id || null
        }

        // B. Upsert into sales com verificação estrita e remoção de duplicatas
        const { data: existingSales } = await supabase
          .from('sales')
          .select('id')
          .eq('order_id', orderNumber)

        let dbSaleId: string | null = (existingSales && existingSales.length > 0) ? existingSales[0].id : null
        if (existingSales && existingSales.length > 0) {
          await supabase
            .from('sales')
            .update({
              total_revenue: totalAmount,
              status: ord.status === 'paid' ? 'COMPLETED' : 'PENDING',
              updated_at: new Date().toISOString()
            })
            .eq('id', existingSales[0].id)

          if (existingSales.length > 1) {
            const dupSaleIds = existingSales.slice(1).map(s => s.id)
            await supabase.from('sales').delete().in('id', dupSaleIds)
          }
        } else {
          const { data: newSale } = await supabase
            .from('sales')
            .insert({
              order_id: orderNumber,
              marketplace_id: marketplaceId,
              date: dateCreated,
              total_revenue: totalAmount,
              status: ord.status === 'paid' ? 'COMPLETED' : 'PENDING',
              created_at: ord.date_created || new Date().toISOString(),
              updated_at: new Date().toISOString()
            })
            .select('id')
            .single()
          dbSaleId = newSale?.id || null
        }

        // C. Upsert into marketplace_orders
        await supabase
          .from('marketplace_orders')
          .upsert({
            marketplace_id: 'mercadolivre',
            external_order_id: orderId,
            seller_id: sellerId,
            status: ord.status,
            total_amount: totalAmount,
            currency: ord.currency_id || 'BRL',
            order_date: ord.date_created,
            paid_at: ord.payments?.[0]?.date_approved || null,
            raw_data: ord,
            updated_at: new Date().toISOString()
          }, { onConflict: 'marketplace_id, external_order_id' })

        // D. Order Items & Sale Items
        if (ord.order_items?.length) {
          for (const it of ord.order_items) {
            const itemSku = it.item?.seller_custom_field || it.item?.seller_sku || it.item?.id
            const itemTitle = it.item?.title || 'Produto Mercado Livre'
            const itemQty = Number(it.quantity) || 1
            const itemPrice = Number(it.unit_price) || 0
            const itemFee = Number(it.sale_fee) || 0

            // Localizar o produto central correspondente (por listing external_id ou SKU)
            let resolvedProductId: string | null = null
            let resolvedCost = 0

            const itemId = it.item?.id
            if (itemId) {
              const { data: listingMatch } = await supabase
                .from('marketplace_listings')
                .select('product_id')
                .or(`external_id.eq.${itemId},external_listing_id.eq.${itemId}`)
                .maybeSingle()
              if (listingMatch?.product_id) {
                resolvedProductId = listingMatch.product_id
              }
            }

            if (!resolvedProductId && itemSku) {
              const { data: prodBySku } = await supabase
                .from('products')
                .select('id, cost_purchase')
                .eq('sku', itemSku)
                .maybeSingle()
              if (prodBySku) {
                resolvedProductId = prodBySku.id
                resolvedCost = Number(prodBySku.cost_purchase || 0)
              }
            }

            if (resolvedProductId && !resolvedCost) {
              const { data: prodCost } = await supabase
                .from('products')
                .select('cost_purchase')
                .eq('id', resolvedProductId)
                .maybeSingle()
              resolvedCost = Number(prodCost?.cost_purchase || 0)
            }

            // Baixa de estoque físico central idempotente para pedidos pagos
            if (resolvedProductId && (ord.status === 'paid' || ord.status === 'confirmed')) {
              try {
                await processSaleDeduction({
                  productId: resolvedProductId,
                  channel: 'mercadolivre',
                  listingExternalId: itemId || null,
                  orderId: orderNumber,
                  quantity: itemQty,
                  unitPriceSold: itemPrice,
                  customerName,
                  soldAt: ord.date_created
                })
              } catch (stockErr: any) {
                console.warn('[Sync ML] Stock deduction warning:', stockErr.message)
              }
            } else if (resolvedProductId && (ord.status === 'cancelled' || ord.status === 'invalid')) {
              try {
                await processSaleCancellation({
                  productId: resolvedProductId,
                  channel: 'mercadolivre',
                  orderId: orderNumber,
                  quantity: itemQty,
                  listingExternalId: itemId || null,
                  reason: 'Cancelamento via Reconciliação Periódica ML'
                })
              } catch (stockErr: any) {
                console.warn('[Sync ML] Stock cancellation restore warning:', stockErr.message)
              }
            }

            if (dbOrderId) {
              const { data: existingItems } = await supabase
                .from('order_items')
                .select('id')
                .eq('order_id', dbOrderId)
                .eq('sku', itemSku)

              if (existingItems && existingItems.length > 0) {
                // Atualizar o primeiro registro
                await supabase.from('order_items').update({
                  product_id: resolvedProductId,
                  product_name: itemTitle,
                  quantity: itemQty,
                  unit_price: itemPrice,
                  total_price: itemQty * itemPrice
                }).eq('id', existingItems[0].id)

                // Deletar quaisquer duplicatas excedentes no banco
                if (existingItems.length > 1) {
                  const dupIds = existingItems.slice(1).map(i => i.id)
                  await supabase.from('order_items').delete().in('id', dupIds)
                }
              } else {
                await supabase.from('order_items').insert({
                  order_id: dbOrderId,
                  product_id: resolvedProductId,
                  product_name: itemTitle,
                  sku: itemSku,
                  quantity: itemQty,
                  unit_price: itemPrice,
                  total_price: itemQty * itemPrice
                })
              }
            }

            if (dbSaleId) {
              const profit = (itemPrice * itemQty) - (resolvedCost * itemQty) - itemFee
              const margin = itemPrice > 0 ? (profit / (itemPrice * itemQty)) * 100 : 0

              const { data: existingSaleItems } = await supabase
                .from('sale_items')
                .select('id')
                .eq('sale_id', dbSaleId)
                .eq('product_id', resolvedProductId)

              if (existingSaleItems && existingSaleItems.length > 0) {
                await supabase.from('sale_items').update({
                  quantity: itemQty,
                  unit_price: itemPrice,
                  cost_at_sale: resolvedCost,
                  profit,
                  margin
                }).eq('id', existingSaleItems[0].id)

                if (existingSaleItems.length > 1) {
                  const dupIds = existingSaleItems.slice(1).map(i => i.id)
                  await supabase.from('sale_items').delete().in('id', dupIds)
                }
              } else {
                await supabase.from('sale_items').insert({
                  sale_id: dbSaleId,
                  product_id: resolvedProductId,
                  quantity: itemQty,
                  unit_price: itemPrice,
                  cost_at_sale: resolvedCost,
                  profit,
                  margin
                })
              }
            }
          }
        }

        results.ordersSynced++
      }
    }
  } catch (err: any) {
    console.error('[Sync ML] Error fetching orders:', err)
    results.errors.push(err.message)
  }

  // 4. Update last_sync_at timestamps
  const now = new Date().toISOString()
  await supabase
    .from('marketplace_accounts')
    .update({ last_sync_at: now })
    .eq('seller_id', sellerId)

  await supabase
    .from('marketplace_connections')
    .update({ last_sync_at: now })
    .eq('seller_id', sellerId)

  return results
}
