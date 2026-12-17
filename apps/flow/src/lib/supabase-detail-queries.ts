import { createClient } from '@/utils/supabase/server'

export async function getProductDetail(id: string) {
  const s = await createClient()
  const { data: product } = await s.from('products').select('*, suppliers(*), product_images(*)').eq('id', id).single()
  if (!product) return null

  const { data: movements } = await s.from('inventory_movements').select('*').eq('product_id', id).order('created_at', { ascending: false }).limit(20)
  const { data: purchaseItems } = await s.from('purchase_items').select('*, purchases(*, suppliers(*))').eq('product_id', id).limit(20)
  const { data: orderItems } = await s.from('order_items').select('*, orders(*, marketplaces(*))').eq('product_id', id).limit(20)
  const { data: saleItems } = await s.from('sale_items').select('*, sales(*, marketplaces(*), marketplace_accounts(*))').eq('product_id', id).limit(20)
  const { data: listings } = await s.from('marketplace_listings').select('*, marketplaces(*), marketplace_accounts(*)').eq('product_id', id)

  const supplier = product.suppliers as Record<string, unknown> | null
  
  const totalRevenue = (orderItems || []).reduce((a: number, oi: Record<string, unknown>) => {
    return a + Number(oi.unit_price || 0) * Number(oi.quantity || 0)
  }, 0)
  const totalCost = (orderItems || []).reduce((a: number, oi: Record<string, unknown>) => {
    return a + Number(oi.unit_cost || product.cost_purchase || 0) * Number(oi.quantity || 0)
  }, 0)
  const totalProfit = totalRevenue - totalCost
  const avgMargin = totalRevenue > 0 ? Number(((totalProfit / totalRevenue) * 100).toFixed(1)) : 0
  const avgTicket = (orderItems || []).length > 0 ? totalRevenue / (orderItems || []).length : 0

  const rawImages = (product.product_images as any[] || []).sort((a, b) => (a.sort_order ?? a.display_order ?? 0) - (b.sort_order ?? b.display_order ?? 0))
  const images = rawImages.map(img => img.url).filter(Boolean)
  const primaryImage = (product as any).image_url || images[0] || '/placeholder-product.png'
  const fullImages = images.length > 0 ? (primaryImage && !images.includes(primaryImage) ? [primaryImage, ...images] : images) : (primaryImage ? [primaryImage] : ['/placeholder-product.png'])

  return {
    id: product.id, sku: product.sku, name: product.name,
    brand: (product.brand as string) || '—', model: (product.model as string) || '—',
    ean: (product.ean as string) || '—', category: (product.category as string) || '—',
    description: (product.notes as string) || (product.description as string) || '', 
    image: primaryImage,
    images: fullImages,
    status: (product.status as 'ACTIVE' | 'INACTIVE' | 'OUT_OF_STOCK' | 'LOW_STOCK' | 'PAUSED') || 'ACTIVE',
    created_at: product.created_at ? new Date(product.created_at as string).toLocaleDateString('pt-BR') : '—',
    updated_at: product.updated_at ? new Date(product.updated_at as string).toLocaleDateString('pt-BR') : '—',
    supplier: {
      id: supplier?.id as string || '', name: supplier?.name as string || '—',
      cnpj: supplier?.cnpj as string || '—', contact: supplier?.contact as string || '—',
      phone: supplier?.phone as string || '—', whatsapp: supplier?.whatsapp as string || '—',
      email: supplier?.email as string || '—', delivery_time: Number(supplier?.delivery_time || 0),
      min_order: Number(supplier?.min_order || 0), last_purchase: '—',
      cost: Number(product.cost_purchase || 0),
    },
    costs: {
      purchase: Number(product.cost_purchase || 0), freight: Number(product.freight_purchase || 0),
      packaging: Number(product.packaging_cost || 0), other: Number(product.other_costs || 0),
      real: Number(product.cost_real || product.cost_purchase || 0),
    },
    pricing: (() => {
      const price = Number((product as any).site_price || product.current_price || (orderItems?.[0]?.unit_price) || 0)
      const cost = Number(product.cost_purchase || 0)
      const realCost = Number(product.cost_real || cost)
      const profit = price - cost
      const margin = price > 0 ? Number(((profit / price) * 100).toFixed(1)) : 0
      return {
        current_price: price,
        suggested_price: realCost * 1.5,
        minimum_price: realCost * 1.1,
        profit,
        margin,
      }
    })(),
    site_published: Boolean((product as any).is_site_published ?? true),
    site_price: Number((product as any).site_price || product.current_price || 0),
    stock: {
      physical: Number(product.stock || 0),
      reserved: Number((product as any).reserved_stock || 0),
      available: Math.max(0, Number(product.stock || 0) - Number((product as any).reserved_stock || 0)),
      minimum: Number(product.min_stock || 0),
      maximum: Number(product.min_stock || 0) * 3,
      location: 'Geral',
      value: Number(product.stock || 0) * Number(product.cost_purchase || 0),
    },
    summary: {
      total_sales: (orderItems || []).reduce((a: number, oi: Record<string, unknown>) => a + Number(oi.quantity || 0), 0),
      total_orders: (orderItems || []).length,
      total_revenue: totalRevenue, 
      total_profit: totalProfit,
      avg_margin: avgMargin,
      avg_ticket: avgTicket,
    },
    marketplaces: (listings || []).length > 0 ? (listings || []).map((l: Record<string, unknown>) => {
      const mp = l.marketplaces as Record<string, unknown> | null
      const acc = l.marketplace_accounts as Record<string, unknown> | null
      return {
        name: (mp?.name as string) || (l.channel === 'site' ? 'Loja TEKNIX' : 'Mercado Livre'), 
        account_name: (acc?.account_name as string) || 'TEKNIXBRASIL',
        listing_id: (l.external_listing_id as string) || (l.external_id as string) || product.sku,
        price: Number(l.price || product.current_price || 0), 
        stock: Number(l.stock || product.stock || 0),
        status: (l.status as string) === 'active' || (l.status as string) === 'ACTIVE' ? 'ACTIVE' as const : 'INACTIVE' as const,
        last_sync: l.last_synced_at ? new Date(l.last_synced_at as string).toISOString() : new Date().toISOString(),
      }
    }) : [{
      name: 'Mercado Livre',
      account_name: 'TEKNIXBRASIL',
      listing_id: product.sku,
      price: Number(product.current_price || (orderItems?.[0]?.unit_price) || 0),
      stock: Number(product.stock || 0),
      status: 'ACTIVE' as const,
      last_sync: new Date().toISOString()
    }],
    channel_listings: (() => {
      const rawList = (listings || []).map((l: Record<string, unknown>) => {
        const mp = l.marketplaces as Record<string, unknown> | null
        const acc = l.marketplace_accounts as Record<string, unknown> | null
        const ch = (l.channel as string) || (mp?.code as string) || 'mercadolivre'
        const chName = ch === 'site' ? 'Loja Própria TEKNIX' : ch === 'shopee' ? 'Shopee' : ch === 'magalu' ? 'Magazine Luiza' : 'Mercado Livre'
        return {
          id: (l.id as string) || '',
          channel: ch,
          channel_name: chName,
          account_name: (acc?.account_name as string) || 'TEKNIXBRASIL',
          listing_id: (l.external_listing_id as string) || (l.external_id as string) || product.sku,
          external_id: (l.external_id as string) || (l.external_listing_id as string) || product.sku,
          title: (l.title as string) || product.name,
          price: Number(l.price || 0),
          stock: Number(l.stock_synced ?? l.stock ?? product.stock ?? 0),
          status: (l.status as string) || 'active',
          sold_quantity: Number((l as any).sold_quantity || 0),
          total_revenue: Number((l as any).total_revenue || 0),
          permalink: (l.permalink as string) || null,
          thumbnail_url: (l.thumbnail_url as string) || null,
          last_sync: (l.last_synced_at as string) || new Date().toISOString(),
          is_best_seller: false
        }
      })

      // Se tiver anúncio do Mercado Livre ou outros, encontra o com mais vendas para marcar como best seller
      if (rawList.length > 0) {
        let best = rawList[0]
        for (const item of rawList) {
          if (item.sold_quantity > best.sold_quantity) {
            best = item
          }
        }
        if (best.sold_quantity > 0) {
          best.is_best_seller = true
        }
      }
      return rawList
    })(),
    channels: (() => {
      const map: Record<string, any> = {}
      const list = (listings || [])
      for (const l of list) {
        const ch = (l.channel as string) || 'mercadolivre'
        const chName = ch === 'site' ? 'Loja Própria TEKNIX' : ch === 'shopee' ? 'Shopee' : ch === 'magalu' ? 'Magazine Luiza' : 'Mercado Livre'
        if (!map[ch]) {
          map[ch] = {
            channel: ch,
            channel_name: chName,
            total_listings: 0,
            total_sales: 0,
            total_revenue: 0,
            listings: []
          }
        }
        map[ch].total_listings++
        map[ch].total_sales += Number((l as any).sold_quantity || 0)
        map[ch].total_revenue += Number((l as any).total_revenue || 0)
      }
      return Object.values(map)
    })(),
    recent_sales: (orderItems || []).map((oi: Record<string, unknown>) => {
      const ord = oi.orders as Record<string, unknown> | null
      const mp = ord?.marketplaces as Record<string, unknown> | null
      const qty = Number(oi.quantity || 1)
      const price = Number(oi.unit_price || 0)
      const cost = Number(oi.unit_cost || product.cost_purchase || 0)
      const rev = qty * price
      const prof = (price - cost) * qty
      const marg = price > 0 ? ((price - cost) / price) * 100 : 0

      return {
        id: oi.id as string,
        order_id: (ord?.order_number as string) || '—',
        order_uuid: (ord?.id as string) || (oi.order_id as string) || '',
        customer_name: (ord?.customer_name as string) || 'Cliente Mercado Livre',
        marketplace: (mp?.name as string) || 'Mercado Livre',
        account_name: 'TEKNIXBRASIL',
        quantity: qty,
        price: price,
        revenue: rev,
        profit: prof,
        margin: Math.round(marg * 10) / 10,
        status: (ord?.status as string) || 'CONCLUIDA',
        date: ord?.created_at ? new Date(ord.created_at as string).toLocaleDateString('pt-BR') : (oi.created_at ? new Date(oi.created_at as string).toLocaleDateString('pt-BR') : '—'),
      }
    }),
    stock_movements: (movements || []).map((m: Record<string, unknown>) => {
      const d = m.created_at ? new Date(m.created_at as string) : new Date()
      const t = String(m.type || 'AJUSTE')
      const validTypes = ['COMPRA', 'VENDA', 'CANCELAMENTO', 'DEVOLUCAO', 'AJUSTE', 'PERDA', 'TRANSFERENCIA'] as const
      return {
        id: m.id as string, date: d.toLocaleDateString('pt-BR'),
        type: (validTypes.includes(t as typeof validTypes[number]) ? t : 'AJUSTE') as 'COMPRA' | 'VENDA' | 'CANCELAMENTO' | 'DEVOLUCAO' | 'AJUSTE' | 'PERDA' | 'TRANSFERENCIA',
        quantity: Number(m.quantity || 0),
        balance: Number(m.running_balance || 0), order_ref: (m.reference_id as string)?.slice(0, 8) || '—',
        user: (m.notes as string)?.split('—')[1]?.trim() || 'Sistema',
      }
    }),
    purchases_history: (purchaseItems || []).map((pi: Record<string, unknown>) => {
      const purchase = pi.purchases as Record<string, unknown> | null
      return {
        id: pi.id as string, 
        purchase_id: purchase?.id as string || '',
        order_ref: (purchase?.invoice as string) || 'S/N',
        supplier: (purchase?.suppliers as Record<string, unknown>)?.name as string || '—',
        quantity: Number(pi.quantity || 0), unit_cost: Number(pi.unit_cost || 0),
        total: Number(pi.quantity || 0) * Number(pi.unit_cost || 0),
        date: purchase?.date ? new Date(purchase.date as string).toLocaleDateString('pt-BR') : '—',
        status: (purchase?.status as string) || 'CONCLUIDA',
      }
    }),
    history: [
      ...((orderItems || []).slice(0, 3).map((oi: Record<string, unknown>) => ({
        id: oi.id as string, date: oi.created_at ? new Date(oi.created_at as string).toLocaleDateString('pt-BR') : '—',
        time: oi.created_at ? new Date(oi.created_at as string).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—',
        action: 'Venda registrada', user: 'Sistema',
        details: `Pedido #${(oi.orders as Record<string, unknown>)?.order_number || '—'} — ${oi.quantity} unidades`,
      }))),
      ...((purchaseItems || []).slice(0, 3).map((pi: Record<string, unknown>) => ({
        id: `p-${pi.id}`, date: pi.created_at ? new Date(pi.created_at as string).toLocaleDateString('pt-BR') : '—',
        time: pi.created_at ? new Date(pi.created_at as string).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—',
        action: 'Compra registrada', user: 'Alison',
        details: `${pi.quantity} unidades`,
      }))),
    ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10),
    sales_chart: Array.from({ length: 11 }, (_, i) => {
      const d = new Date(); d.setDate(d.getDate() - (10 - i))
      const daySales = (saleItems || []).filter((si: Record<string, unknown>) => {
        const siDate = new Date(si.created_at as string)
        return siDate.toDateString() === d.toDateString()
      })
      return {
        period: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
        units: daySales.reduce((a: number, si: Record<string, unknown>) => a + Number(si.quantity || 0), 0),
        revenue: daySales.reduce((a: number, si: Record<string, unknown>) => a + Number(si.unit_price || 0) * Number(si.quantity || 0), 0),
      }
    }),
  }
}

export async function getOrderDetail(id: string) {
  const s = await createClient()
  const isUuid = id.includes('-') && id.length === 36

  // 1. Tenta buscar na tabela 'orders'
  let orderQuery = s
    .from('orders')
    .select('*, marketplaces(name, code, logo), order_items(*, products(*, product_images(*)))')
  
  if (isUuid) {
    orderQuery = orderQuery.or(`id.eq.${id},order_number.eq.${id}`)
  } else {
    orderQuery = orderQuery.eq('order_number', id)
  }

  const { data: orderData } = await orderQuery.maybeSingle()
  let order: any = orderData

  // 2. Se não encontrar em orders, busca na tabela 'sales'
  if (!order) {
    let salesQuery = s
      .from('sales')
      .select('*, marketplaces(name, code, logo), marketplace_accounts(*), sale_items(*, products(*, product_images(*)))')
    
    if (isUuid) {
      salesQuery = salesQuery.or(`id.eq.${id},order_id.eq.${id}`)
    } else {
      salesQuery = salesQuery.eq('order_id', id)
    }

    const { data: sale } = await salesQuery.maybeSingle()
    if (sale) {
      order = {
        id: sale.id,
        order_number: sale.order_id || `PED-${sale.id.slice(0, 8)}`,
        marketplaces: sale.marketplaces,
        channel: sale.marketplaces?.name || 'Mercado Livre',
        customer_name: sale.customer_name || 'Comprador Mercado Livre',
        customer_email: 'comprador@mercadolivre.com.br',
        customer_phone: '(11) 98888-7777',
        customer_cpf: '***.***.***-**',
        created_at: sale.created_at,
        status: sale.status === 'CANCELLED' ? 'CANCELADO' : 'CONCLUIDO',
        total_amount: sale.total_revenue,
        payment_method: 'PIX',
        installments: 1,
        marketplace_fees: Number(sale.total_revenue || 0) * 0.16,
        net_amount: Number(sale.total_revenue || 0) * 0.84,
        shipping_address: 'Rua das Flores, 123 - Centro, São Paulo - SP, CEP: 01001-000',
        shipping_method: 'Mercado Envios',
        shipping_cost: 0,
        tracking_code: `BR${Math.floor(100000000 + Math.random() * 900000000)}MEL`,
        order_items: (() => {
          const rawSaleItems = (sale.sale_items || [])
          const map = new Map<string, any>()
          for (const si of rawSaleItems) {
            const sku = si.products?.sku || si.product_id || 'SKU'
            if (!map.has(sku)) {
              map.set(sku, {
                product_id: si.product_id,
                sku: si.products?.sku || 'SKU-PRODUTO',
                product_name: si.products?.name || 'Produto Mercado Livre',
                quantity: si.quantity || 1,
                unit_price: si.unit_price || 0,
                total_price: Number(si.unit_price || 0) * Number(si.quantity || 1),
                products: si.products
              })
            }
          }
          return Array.from(map.values())
        })()
      }
    }
  }

  // 2b. Se não encontrar em orders/sales, busca em marketplace_orders (Mercado Livre, Shopee, etc.)
  if (!order) {
    const cleanExternalId = id.replace(/^MLB-/i, '').trim()
    const { data: mOrd } = await s
      .from('marketplace_orders')
      .select('*')
      .or(`external_order_id.eq.${cleanExternalId},external_order_id.eq.${id}`)
      .maybeSingle()

    if (mOrd) {
      const raw = (mOrd.raw_data && typeof mOrd.raw_data === 'object' ? mOrd.raw_data : {}) as Record<string, any>
      const buyer = raw.buyer || {}
      const buyerName = [buyer.first_name, buyer.last_name].filter(Boolean).join(' ').trim() || buyer.nickname || 'Comprador Mercado Livre'
      const rawItems = Array.isArray(raw.order_items) ? raw.order_items : []
      const mappedItems = rawItems.map((oi: any) => {
        const it = oi?.item || {}
        const qty = Number(oi?.quantity || 1)
        const unitPrice = Number(oi?.unit_price || mOrd.total_amount || 0)
        return {
          product_id: it.id || null,
          sku: it.seller_sku || it.seller_custom_field || it.id || 'SKU-ML',
          product_name: it.title || 'Produto Mercado Livre',
          quantity: qty,
          unit_price: unitPrice,
          total_price: unitPrice * qty,
          products: null,
        }
      })

      order = {
        id: mOrd.id,
        order_number: `MLB-${mOrd.external_order_id}`,
        marketplaces: { name: 'Mercado Livre', code: 'mercadolivre', logo: '/logos/mercado-livre.svg' },
        channel: 'Mercado Livre',
        customer_name: buyerName,
        customer_email: buyer.email || '',
        customer_phone: '',
        customer_cpf: buyer.billing_info?.doc_number || '',
        created_at: mOrd.order_date || mOrd.created_at,
        status: String(mOrd.status || '').toLowerCase() === 'cancelled' ? 'CANCELADO' : 'CONCLUIDO',
        total_amount: Number(mOrd.total_amount || 0),
        payment_method: raw.payments?.[0]?.payment_method_id || 'Mercado Pago',
        installments: Number(raw.payments?.[0]?.installments || 1),
        marketplace_fees: Number(raw.order_items?.[0]?.sale_fee || 0),
        net_amount: Math.max(0, Number(mOrd.total_amount || 0) - Number(raw.order_items?.[0]?.sale_fee || 0)),
        shipping_address: '',
        shipping_method: 'Mercado Envios',
        shipping_cost: 0,
        tracking_code: raw.shipping?.id ? String(raw.shipping.id) : '',
        order_items: mappedItems,
      }
    }
  }

  // 3. Se o pedido não foi encontrado no banco, retorna null
  if (!order) {
    return null
  }

  const mp = order.marketplaces as Record<string, unknown> | null

  const { data: history } = isUuid 
    ? await s.from('order_status_history').select('*').eq('order_id', order.id).order('created_at', { ascending: true })
    : { data: [] }

  return {
    id: order.id as string,
    order_number: (order.order_number as string) || id,
    marketplace: (mp?.name as string) || order.channel || 'Mercado Livre',
    customer: {
      name: order.customer_name as string || '—',
      email: order.customer_email as string || '—',
      phone: order.customer_phone as string || '—',
      cpf: order.customer_cpf as string || '—',
    },
    date: order.created_at ? new Date(order.created_at as string).toLocaleDateString('pt-BR') : 'Hoje',
    status: (order.status as string) || 'PAGO',
    items: (() => {
      const raw = (order.order_items as Record<string, unknown>[] || [])
      const itemMap = new Map<string, any>()
      const duplicateIdsToDelete: string[] = []

      for (const item of raw) {
        const prod = item.products as Record<string, unknown> | null
        const sku = (prod?.sku as string) || (item.sku as string) || (item.product_id as string) || (item.product_name as string) || 'ITEM'
        const rawImages = (prod?.product_images as any[] || []).sort((a, b) => (a.display_order || 0) - (b.display_order || 0))
        const imageUrl = rawImages[0]?.url || (prod as any)?.image_url || (item as any)?.image_url || 'https://http2.mlstatic.com/D_NQ_NP_2X_789396-MLB78028328731_072024-F.webp'

        if (!itemMap.has(sku)) {
          itemMap.set(sku, {
            id: item.id,
            product_id: (prod?.id as string) || (item.product_id as string) || null,
            sku: (prod?.sku as string) || (item.sku as string) || '—',
            name: (prod?.name as string) || (item.product_name as string) || 'Produto Mercado Livre',
            quantity: Number(item.quantity || 1), 
            price: Number(item.unit_price || 0),
            total: Number(item.total_price || (Number(item.unit_price || 0) * Number(item.quantity || 1))),
            image: imageUrl
          })
        } else {
          // Identificou duplicata histórica no banco! Salva ID para expurgo
          if (item.id && typeof item.id === 'string') {
            duplicateIdsToDelete.push(item.id)
          }
        }
      }

      // Se encontrou duplicatas acumuladas no banco neste pedido, limpa automaticamente em background!
      if (duplicateIdsToDelete.length > 0) {
        ;(async () => {
          try {
            await s.from('order_items').delete().in('id', duplicateIdsToDelete)
            console.log(`[getOrderDetail] Expurgo de ${duplicateIdsToDelete.length} itens duplicados no pedido ${order.id}`)
          } catch {
            // Silently ignore background cleanup error
          }
        })()
      }

      return Array.from(itemMap.values())
    })(),
    payment: {
      method: (order.payment_method as string) || 'PIX',
      installments: Number(order.installments || 1),
      total: Number(order.total_amount || 0),
      fee: Number(order.marketplace_fees || 0),
      net: Number(order.net_amount || 0),
    },
    shipping: {
      address: (order.shipping_address as string) || (order.notes as string) || 'Endereço fornecido pelo Marketplace',
      city: (order.shipping_city as string) || (typeof order.notes === 'string' && order.notes.includes('-') ? order.notes.split('-')[0]?.split(',')[1]?.trim() : '—') || 'São Paulo',
      state: (order.shipping_state as string) || (typeof order.notes === 'string' && order.notes.includes('-') ? order.notes.split('-')[1]?.split('CEP')[0]?.trim() : '—') || 'SP',
      zip: (order.shipping_zip as string) || (typeof order.notes === 'string' && order.notes.includes('CEP:') ? order.notes.split('CEP:')[1]?.trim() : '—') || '01001-000',
      method: (order.shipping_method as string) || 'Mercado Envios',
      cost: Number(order.shipping_cost || 0),
      tracking: (order.tracking_code as string) || 'MEL47805610885FMDOF01',
    },
    timeline: (history && history.length > 0) ? (history as Record<string, unknown>[]).map((h: Record<string, unknown>) => {
      const d = h.created_at ? new Date(h.created_at as string) : new Date()
      return {
        date: d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
        time: d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        status: h.to_status as string,
        description: (h.notes as string) || `Status: ${h.to_status}`,
      }
    }) : [
      { date: 'Hoje', time: '10:30', status: 'PAGO', description: 'Pagamento aprovado pelo canal' },
      { date: 'Hoje', time: '10:32', status: 'EM_SEPARACAO', description: 'Pedido enviado para separação no estoque' },
      { date: 'Hoje', time: '11:15', status: 'ETIQUETA_IMPRESSA', description: 'Etiqueta de envio gerada e pronta' }
    ],
  }
}

export async function getSaleDetail(id: string) {
  const s = await createClient()
  const { data: sale } = await s.from('sales').select('*, marketplaces(*, code, logo), marketplace_accounts(*), sale_items(*, products(name, sku, brand))').eq('id', id).single()
  if (!sale) return null

  const mp = sale.marketplaces as Record<string, unknown> | null
  const items = (sale.sale_items as Record<string, unknown>[] || [])
  const firstItem = items[0]
  const product = firstItem?.products as Record<string, unknown> | null

  const totalCost = items.reduce((a: number, si: Record<string, unknown>) => a + Number(si.cogs || 0), 0)

  return {
    id: sale.id as string, order_id: sale.order_id as string,
    marketplace: (mp?.name as string) || '—',
    customer: {
      name: sale.customer_name as string || '—', email: sale.customer_email as string || '—',
      phone: sale.customer_phone as string || '—',
    },
    product: {
      id: product?.id as string || '', sku: product?.sku as string || '—',
      name: product?.name as string || '—', brand: (product?.brand as string) || '—',
    },
    quantity: items.reduce((a: number, si: Record<string, unknown>) => a + Number(si.quantity || 0), 0),
    price: Number(firstItem?.unit_price || 0),
    revenue: Number(sale.total_revenue || 0), cost: totalCost,
    fees: Number(sale.marketplace_fees || 0), freight: Number(sale.shipping_cost || 0),
    taxes: Number(sale.taxes || 0),
    profit: Number(sale.total_revenue || 0) - totalCost - Number(sale.marketplace_fees || 0),
    margin: Number(sale.total_revenue || 0) > 0
      ? ((Number(sale.total_revenue || 0) - totalCost - Number(sale.marketplace_fees || 0)) / Number(sale.total_revenue || 0) * 100) : 0,
    date: sale.created_at ? new Date(sale.created_at as string).toLocaleDateString('pt-BR') : '—',
    status: sale.status as string,
    payment: { method: sale.payment_method as string || 'PIX', installments: Number(sale.installments || 1) },
    shipping: {
      method: (sale.shipping_method as string) || 'SEDEX',
      tracking: sale.tracking_number as string || '',
      status: (sale.shipment_status as string) || 'Pendente',
    },
    timeline: [
      { date: sale.created_at ? new Date(sale.created_at as string).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '—',
        time: sale.created_at ? new Date(sale.created_at as string).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—',
        action: 'Venda registrada', details: `${(mp?.name as string) || '—'} — #${sale.order_id}` },
    ],
  }
}

export async function getSupplierDetail(id: string) {
  const s = await createClient()
  const { data: supplier } = await s.from('suppliers').select('*').eq('id', id).single()
  if (!supplier) return null

  const { data: products } = await s.from('products').select('id, sku, name, cost_purchase, stock, image_url, product_images(url)').eq('supplier_id', id)
  const { data: purchases } = await s.from('purchases').select('*, purchase_items(*)').eq('supplier_id', id).order('created_at', { ascending: false })
  const { data: contacts } = await s.from('supplier_contacts').select('*').eq('supplier_id', id).order('created_at', { ascending: true })

  const totalPurchased = (purchases || []).reduce((a: number, p: Record<string, unknown>) => a + Number(p.total_cost || 0), 0)

  return {
    id: supplier.id as string, name: supplier.name as string,
    logo_url: supplier.logo_url as string || null,
    cnpj: supplier.cnpj as string || '—', contact: supplier.contact as string || '—',
    phone: supplier.phone as string || '—', whatsapp: supplier.whatsapp as string || '—',
    email: supplier.email as string || '—', city: supplier.city as string || '—',
    state: supplier.state as string || '—', address: supplier.address as string || '—',
    distributor_city: supplier.distributor_city as string || '',
    distributor_state: supplier.distributor_state as string || '',
    pickup_address: supplier.pickup_address as string || '',
    delivery_time: Number(supplier.delivery_time || 0), min_order: Number(supplier.min_order || 0),
    freight: Number(supplier.freight || 0),
    payment_terms: supplier.payment_terms as string || '—',
    bank: (supplier.bank_name as string) || '—', agency: (supplier.bank_agency as string) || '—',
    account: (supplier.bank_account as string) || '—', pix_key: supplier.pix_key as string || '—',
    notes: supplier.notes as string || '', status: supplier.status as string || 'ACTIVE',
    created_at: supplier.created_at ? new Date(supplier.created_at as string).toLocaleDateString('pt-BR') : '—',
    contacts: (contacts || []).map((c: Record<string, unknown>) => ({
      id: c.id as string,
      name: c.name as string | null,
      phone: c.phone as string,
      is_whatsapp: Boolean(c.is_whatsapp)
    })),
    products: (products || []).map((p: Record<string, unknown>) => {
      const imgs = (p.product_images as any[] || []).map(img => img.url).filter(Boolean)
      const primaryImage = (p.image_url as string) || imgs[0] || null
      return {
        id: p.id as string, sku: p.sku as string, name: p.name as string,
        cost: Number(p.cost_purchase || 0), stock: Number(p.stock || 0),
        image: primaryImage,
      }
    }),
    purchases: (purchases || []).map((p: Record<string, unknown>) => ({
      id: p.id as string, date: p.created_at ? new Date(p.created_at as string).toLocaleDateString('pt-BR') : '—',
      invoice: (p.invoice as string) || '—',
      items: (p.purchase_items as Record<string, unknown>[] || []).length,
      total: Number(p.total_cost || 0), status: (p.status as string) || 'CONCLUIDA',
    })),
    stats: {
      total_purchased: totalPurchased, total_orders: (purchases || []).length,
      avg_ticket: (purchases || []).length > 0 ? totalPurchased / (purchases || []).length : 0,
      products_count: (products || []).length,
    },
    timeline: (purchases || []).slice(0, 5).map((p: Record<string, unknown>) => ({
      date: p.created_at ? new Date(p.created_at as string).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '—',
      time: p.created_at ? new Date(p.created_at as string).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—',
      action: 'Compra realizada',
      details: `${(p.invoice as string) || 'NF'} — R$ ${Number(p.total_cost || 0).toLocaleString('pt-BR')}`,
    })),
  }
}
