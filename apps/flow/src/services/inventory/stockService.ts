import { createClient } from '@supabase/supabase-js'

let _adminClientPromise: Promise<any> | null = null

async function getAdminClient() {
  if (!_adminClientPromise) {
    _adminClientPromise = (async () => {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ykgprfzfnffooqmfbeox.supabase.co'
      const key = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
      if (!key) {
        throw new Error('[StockService] Credencial segura do servidor ausente nas variáveis de ambiente.')
      }
      return createClient(supabaseUrl, key, { auth: { autoRefreshToken: false, persistSession: false } })
    })()
  }
  return _adminClientPromise
}

export interface SaleEventParams {
  productId: string
  channel: string // 'site' | 'mercadolivre' | 'shopee' | 'magalu'
  listingExternalId?: string | null // e.g. 'MLB222'
  orderId: string
  quantity: number
  unitPriceSold: number
  customerName?: string | null
  soldAt?: string | null
}

export interface CancellationParams {
  productId: string
  channel: string
  orderId: string
  quantity: number
  listingExternalId?: string | null
  reason?: string
}

export interface ReservationParams {
  productId: string
  orderId: string
  channel?: string
  quantity: number
  ttlMinutes?: number // Default: 15 minutos (tempo padrão do Pix)
}

/**
 * 1. Processa baixa de estoque físico central por venda em qualquer canal/anúncio.
 *
 * BLINDAGENS DE CONCORRÊNCIA E SEGURANÇA:
 * - O estoque físico central é ÚNICO.
 * - Idempotente: evita duplicidade caso o webhook seja recebido mais de uma vez.
 * - Concorrência protegida: utiliza trava condicional (.gte('stock', quantity)).
 * - NUNCA permite que o estoque fique negativo (< 0).
 */
import { propagateCentralStock } from './stockPropagationService'

/**
 * 1. Processa baixa de estoque físico central por venda em qualquer canal/anúncio.
 *
 * BLINDAGENS DE CONCORRÊNCIA E SEGURANÇA:
 * - O estoque físico central é ÚNICO.
 * - Idempotente: evita duplicidade caso o webhook seja recebido mais de uma vez.
 * - Concorrência protegida via RPC transacional Postgres (deduct_central_stock_atomic) com .gte('stock', quantity).
 * - NUNCA permite que o estoque fique negativo (< 0).
 * - PROPAGAÇÃO AUTOMÁTICA: Dispara a nova quantidade disponível para todas as ofertas vinculadas nos demais canais.
 */
export async function processSaleDeduction(sale: SaleEventParams) {
  const { productId, channel, listingExternalId, orderId, quantity, unitPriceSold, customerName, soldAt } = sale
  const supabase = await getAdminClient()

  if (quantity <= 0) throw new Error('Quantidade inválida para venda')

  // 1. Tenta executar a RPC atômica do PostgreSQL
  const { data: rpcResult, error: rpcErr } = await supabase.rpc('deduct_central_stock_atomic', {
    p_product_id: productId,
    p_quantity: quantity,
    p_order_id: orderId,
    p_channel: channel,
    p_listing_external_id: listingExternalId || null,
    p_unit_price: unitPriceSold || 0,
    p_customer_name: customerName || null
  })

  if (!rpcErr && rpcResult) {
    if (rpcResult.duplicate) {
      console.log(`[StockService] Venda do pedido ${orderId} já processada anteriormente (idempotência). Ignorando duplicata.`)
      return { ok: true, duplicate: true }
    }

    if (!rpcResult.success) {
      if (rpcResult.error === 'INSUFFICIENT_STOCK') {
        throw new Error(`INSUFFICIENT_STOCK: Saldo físico insuficiente (solicitado: ${quantity}, disponível em estoque: ${rpcResult.current_stock || 0})`)
      }
      throw new Error(`Erro na baixa de estoque: ${rpcResult.error}`)
    }

    console.log(`[StockService] Baixa atômica via RPC com sucesso: Produto ${productId} | Novo Saldo Central: ${rpcResult.new_stock} | Canal: ${channel}`)

    // 2. Dispara a propagação automática para todos os demais canais vinculados
    void propagateCentralStock(productId, {
      originListingExternalId: listingExternalId,
      originChannel: channel,
      soldQuantity: quantity,
      orderId
    }).catch(err => {
      console.error(`[StockService] Erro na propagação pós-venda para SKU do produto ${productId}:`, err.message)
    })

    return {
      ok: true,
      productId,
      newStock: rpcResult.new_stock,
      channel,
      listingExternalId
    }
  }

  // ─── Fallback Condicional (caso a RPC não esteja acessível) ───
  console.warn(`[StockService] RPC falhou ou ausente (${rpcErr?.message}), usando fallback transacional direto.`)

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)
  const { data: existingMovement } = await supabase
    .from('inventory_movements')
    .select('id')
    .eq('product_id', productId)
    .eq('type', 'VENDA')
    .ilike('notes', `%[ORDER:${orderId}]%`)
    .maybeSingle()

  if (existingMovement) {
    console.log(`[StockService] Venda do pedido ${orderId} já processada anteriormente (fallback).`)
    return { ok: true, duplicate: true }
  }

  const { data: product, error: pErr } = await supabase
    .from('products')
    .select('id, name, sku, stock, reserved_stock')
    .eq('id', productId)
    .single()

  if (pErr || !product) throw new Error(`Produto central não encontrado: ${productId}`)
  const currentStock = Number(product.stock) || 0
  if (currentStock < quantity) {
    throw new Error(`INSUFFICIENT_STOCK: Saldo físico insuficiente (solicitado: ${quantity}, disponível: ${currentStock})`)
  }

  const newStock = currentStock - quantity
  const { data: updatedProduct, error: updErr } = await supabase
    .from('products')
    .update({ stock: newStock, updated_at: new Date().toISOString() })
    .eq('id', productId)
    .gte('stock', quantity)
    .select('id, stock')
    .maybeSingle()

  if (updErr || !updatedProduct) {
    throw new Error(`RACE_CONDITION_BLOCKED: Estoque concorrente esgotado ou erro: ${updErr?.message}`)
  }

  const notes = `[ORDER:${orderId}] Venda via ${channel.toUpperCase()}${listingExternalId ? ` (${listingExternalId})` : ''} — Preço unitário: R$ ${unitPriceSold.toFixed(2)} — Comprador: ${customerName || 'Cliente'}`
  await supabase.from('inventory_movements').insert({
    product_id: productId,
    type: 'VENDA',
    quantity: -quantity,
    reference_id: isUuid ? orderId : null,
    notes,
    created_at: soldAt || new Date().toISOString()
  })

  // Propagação aos demais canais
  void propagateCentralStock(productId, {
    originListingExternalId: listingExternalId,
    originChannel: channel,
    soldQuantity: quantity,
    orderId
  }).catch(err => {
    console.error(`[StockService] Erro na propagação pós-venda:`, err.message)
  })

  return {
    ok: true,
    productId,
    oldStock: currentStock,
    newStock: updatedProduct.stock,
    channel,
    listingExternalId
  }
}

/**
 * 2. Processa cancelamento / devolução de venda, restaurando o estoque físico central.
 *
 * GARANTIAS:
 * - Evita estorno duplicado (idempotência por orderId + tipo DEVOLUCAO).
 * - Restaura o estoque central exatamente na quantidade devolvida.
 * - Registra movimentação de auditoria.
 * - Dispara a propagação do saldo restaurado para todos os canais.
 */
export async function processSaleCancellation(cancellation: CancellationParams) {
  const { productId, channel, orderId, quantity, listingExternalId, reason } = cancellation
  const supabase = await getAdminClient()

  if (quantity <= 0) throw new Error('Quantidade inválida para cancelamento')

  // 1. Tenta restaurar via RPC atômica Postgres
  const { data: rpcResult, error: rpcErr } = await supabase.rpc('restore_central_stock_atomic', {
    p_product_id: productId,
    p_quantity: quantity,
    p_order_id: orderId,
    p_channel: channel,
    p_reason: reason || 'Cancelamento de Pedido'
  })

  if (!rpcErr && rpcResult) {
    if (rpcResult.duplicate) {
      console.log(`[StockService] Cancelamento do pedido ${orderId} já estornado anteriormente (idempotência). Ignorando duplicata.`)
      return { ok: true, duplicate: true }
    }

    console.log(`[StockService] Estoque restaurado via RPC: Produto ${productId} | Novo Saldo Central: ${rpcResult.new_stock}`)

    // Re-propaga o novo saldo restaurado para todos os canais vinculados
    void propagateCentralStock(productId, {
      originChannel: channel,
      orderId
    }).catch(err => {
      console.error(`[StockService] Erro na propagação pós-cancelamento:`, err.message)
    })

    return {
      ok: true,
      productId,
      newStock: rpcResult.new_stock,
      channel,
      restoredQuantity: quantity
    }
  }

  // ─── Fallback Direto ───
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)
  const { data: existingReturn } = await supabase
    .from('inventory_movements')
    .select('id')
    .eq('product_id', productId)
    .eq('type', 'DEVOLUCAO')
    .ilike('notes', `%[ORDER:${orderId}]%`)
    .maybeSingle()

  if (existingReturn) {
    console.log(`[StockService] Devolução do pedido ${orderId} já processada anteriormente (fallback).`)
    return { ok: true, duplicate: true }
  }

  const { data: product, error: pErr } = await supabase
    .from('products')
    .select('id, name, sku, stock')
    .eq('id', productId)
    .single()

  if (pErr || !product) throw new Error(`Produto não encontrado: ${productId}`)
  const currentStock = Number(product.stock) || 0
  const newStock = currentStock + quantity

  await supabase.from('products').update({ stock: newStock, updated_at: new Date().toISOString() }).eq('id', productId)

  await supabase.from('inventory_movements').insert({
    product_id: productId,
    type: 'DEVOLUCAO',
    quantity,
    reference_id: isUuid ? orderId : null,
    notes: `[ORDER:${orderId}] Cancelamento/Estorno via ${channel.toUpperCase()} — Motivo: ${reason || 'Cancelamento de Pedido'}`,
    created_at: new Date().toISOString()
  })

  // Re-propaga aos canais
  void propagateCentralStock(productId, {
    originChannel: channel,
    orderId
  }).catch(err => {
    console.error(`[StockService] Erro na propagação pós-cancelamento:`, err.message)
  })

  return {
    ok: true,
    productId,
    oldStock: currentStock,
    newStock,
    channel,
    restoredQuantity: quantity
  }
}

/**
 * 3. Reserva estoque temporário para Checkout / Pix com TTL de expiração.
 */
export async function reserveStockWithTTL(params: ReservationParams) {
  const { productId, orderId, channel = 'site', quantity, ttlMinutes = 15 } = params
  const supabase = await getAdminClient()

  if (quantity <= 0) throw new Error('Quantidade inválida para reserva')

  const { data: product, error: pErr } = await supabase
    .from('products')
    .select('id, sku, stock, reserved_stock')
    .eq('id', productId)
    .single()

  if (pErr || !product) throw new Error(`Produto não encontrado: ${productId}`)

  const currentStock = Number(product.stock) || 0
  const currentReserved = Number(product.reserved_stock) || 0
  const availableStock = currentStock - currentReserved

  if (availableStock < quantity) {
    throw new Error(`INSUFFICIENT_AVAILABLE_STOCK: Saldo disponível insuficiente para reserva (disponível: ${availableStock}, solicitado: ${quantity})`)
  }

  const newReserved = currentReserved + quantity
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString()

  // Atualiza reserved_stock no produto
  const { error: updErr } = await supabase
    .from('products')
    .update({
      reserved_stock: newReserved,
      updated_at: new Date().toISOString()
    })
    .eq('id', productId)

  if (updErr) throw new Error(`Erro ao reservar estoque: ${updErr.message}`)

  // Registra movimentação RESERVA com data de expiração no notes
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)
  await supabase
    .from('inventory_movements')
    .insert({
      product_id: productId,
      type: 'RESERVA',
      quantity: -quantity,
      reference_id: isUuid ? orderId : null,
      notes: `[ORDER:${orderId}] Reserva temporária via ${channel.toUpperCase()} — Expira em: ${expiresAt} (${ttlMinutes} min)`,
      created_at: new Date().toISOString()
    })

  return {
    ok: true,
    productId,
    reservedQuantity: quantity,
    totalReserved: newReserved,
    availableStock: currentStock - newReserved,
    expiresAt
  }
}

/**
 * 4. Libera reserva de estoque (ex: Pix expirado ou checkout abandonado).
 */
export async function releaseReservedStock(params: { productId: string; orderId: string; quantity: number; reason?: string }) {
  const { productId, orderId, quantity, reason = 'Pix expirado / Checkout cancelado' } = params
  const supabase = await getAdminClient()

  const { data: product, error: pErr } = await supabase
    .from('products')
    .select('id, sku, stock, reserved_stock')
    .eq('id', productId)
    .single()

  if (pErr || !product) throw new Error(`Produto não encontrado: ${productId}`)

  const currentReserved = Number(product.reserved_stock) || 0
  const newReserved = Math.max(0, currentReserved - quantity)

  await supabase
    .from('products')
    .update({
      reserved_stock: newReserved,
      updated_at: new Date().toISOString()
    })
    .eq('id', productId)

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)
  await supabase
    .from('inventory_movements')
    .insert({
      product_id: productId,
      type: 'LIBERACAO_RESERVA',
      quantity: quantity,
      reference_id: isUuid ? orderId : null,
      notes: `[ORDER:${orderId}] Liberação de reserva — Motivo: ${reason}`,
      created_at: new Date().toISOString()
    })

  return {
    ok: true,
    productId,
    releasedQuantity: quantity,
    remainingReserved: newReserved,
    availableStock: Number(product.stock) - newReserved
  }
}
