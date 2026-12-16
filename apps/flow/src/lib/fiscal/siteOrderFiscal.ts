/**
 * ============================================================================
 * TAMBLI FISCAL — ADAPTADOR SITE TAMBLI (store_orders)
 * ============================================================================
 * Lê pedidos pagos do Site (store_orders + store_order_items), resolve o
 * destinatário fiscal (documento + endereço textual do checkout + ViaCEP) e
 * delega emissão/distribuição/cancelamento ao núcleo multicanal.
 *
 * Também expõe `processSiteOrdersFiscal` para o cron reconciliação:
 *   - Emite automaticamente NF-e de pedidos pagos ainda sem nota.
 *   - Cancela automaticamente NF-e de pedidos cancelados/estornados.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { getServiceSupabase, type UnifiedFiscalItemInput } from './fiscalPipeline'
import {
  onlyDigits,
  lookupIbgeByCep,
  parseDeliveryAddressString,
  type FetchLike,
  type FiscalRecipientInput,
} from './fiscalRecipient'
import {
  processOrderFiscalAutomation,
  isPaidOrderStatus,
  isCancelledOrderStatus,
  type OrderFiscalAutomationResult,
} from './orderFiscalAutomation'

export interface SiteRecipientResult {
  ok: boolean
  recipient?: FiscalRecipientInput
  error?: string
}

export function buildSiteFiscalItems(rows: Array<Record<string, any>> | null | undefined): UnifiedFiscalItemInput[] {
  const items: UnifiedFiscalItemInput[] = []
  for (const row of rows || []) {
    const sku = String(row?.sku || row?.product_id || '').trim()
    const description = String(row?.product_name || '').trim()
    const quantity = Number(row?.quantity) || 0
    const unitPrice = Number(row?.price ?? row?.unit_price ?? 0)
    if (!sku || !description || quantity <= 0 || unitPrice < 0) continue
    items.push({ sku, description, quantity, unitPrice })
  }
  return items
}

export async function resolveSiteRecipientFromOrder(params: {
  orderData: Record<string, any>
  fetchImpl?: FetchLike
}): Promise<SiteRecipientResult> {
  const { orderData } = params
  const fetchImpl = params.fetchImpl || fetch

  const doc = onlyDigits(orderData?.customer_document)
  if (doc.length !== 11 && doc.length !== 14) {
    return { ok: false, error: 'CPF/CNPJ do cliente ausente ou inválido no pedido do Site.' }
  }

  let parsed = parseDeliveryAddressString(orderData?.delivery_address)
  // Aceita também JSON estruturado em delivery_address (compatibilidade futura)
  if (!parsed.cep && /^\{/.test(String(orderData?.delivery_address || '').trim())) {
    try {
      const addr = JSON.parse(String(orderData.delivery_address))
      parsed = {
        street: String(addr.street || addr.logradouro || addr.street_name || '').trim(),
        number: String(addr.number || addr.numero || addr.street_number || '').trim(),
        neighborhood: String(addr.neighborhood || addr.bairro || '').trim(),
        city: String(addr.city || addr.municipio || addr.localidade || '').trim(),
        uf: String(addr.state || addr.uf || '').toUpperCase().trim(),
        cep: onlyDigits(addr.zipCode || addr.zip_code || addr.cep || addr.postal_code),
      }
    } catch {
      // mantém o parse textual
    }
  }

  const cep = onlyDigits(parsed.cep || orderData?.shipping_cep)
  if (cep.length !== 8) {
    return { ok: false, error: 'CEP do endereço de entrega ausente ou inválido no pedido do Site.' }
  }

  const via = await lookupIbgeByCep(cep, fetchImpl)
  if (!via.ok || !via.ibge) {
    return { ok: false, error: via.error || 'Não foi possível resolver o código IBGE do município pelo CEP.' }
  }

  const street = String(parsed.street || via.logradouro || '').trim()
  const neighborhood = String(parsed.neighborhood || via.bairro || '').trim()
  const city = String(via.localidade || parsed.city || '').trim()
  const uf = String(via.uf || parsed.uf || '').toUpperCase()
  const number = String(parsed.number || 'SN').trim()

  const missing: string[] = []
  if (!street) missing.push('logradouro')
  if (!neighborhood) missing.push('bairro')
  if (!city) missing.push('município')
  if (!/^[A-Z]{2}$/.test(uf)) missing.push('UF')
  if (missing.length > 0) {
    return { ok: false, error: `Endereço fiscal incompleto no pedido do Site: ${missing.join(', ')}.` }
  }

  const name = String(orderData?.customer_name || '').trim() || 'Cliente Site'
  const email = orderData?.customer_email ? String(orderData.customer_email) : undefined

  return {
    ok: true,
    recipient: {
      name,
      cpfCnpj: doc,
      email,
      uf,
      city,
      cMun: via.ibge,
      neighborhood,
      street,
      number,
      cep,
    },
  }
}

function siteOrderLifecycleStatus(order: Record<string, any>): 'paid' | 'cancelled' | 'pending' {
  const status = String(order?.status || '').toLowerCase()
  const paymentStatus = String(order?.payment_status || '').toLowerCase()
  if (isCancelledOrderStatus(status) || isCancelledOrderStatus(paymentStatus)) return 'cancelled'
  if (status === 'paid' || status === 'approved' || paymentStatus === 'approved' || paymentStatus === 'paid') {
    return 'paid'
  }
  return 'pending'
}

export async function processSiteOrderFiscal(input: {
  orderId?: string
  orderNumber?: string
  orderRow?: Record<string, any>
  supabase?: SupabaseClient
  fetchImpl?: FetchLike
  now?: number
}): Promise<OrderFiscalAutomationResult> {
  const supabase = input.supabase || getServiceSupabase()
  const actor = 'site_auto'
  let order: Record<string, any> | null = input.orderRow || null

  try {
    if (!order) {
      const ref = String(input.orderNumber || input.orderId || '').trim()
      if (!ref) {
        return { ok: false, status: 'error', channel: 'site', orderId: '', error: 'Pedido do Site não informado.' }
      }
      // Busca por UUID (id) e depois por order_number
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ref)
      if (isUuid) {
        const { data } = await supabase.from('store_orders').select('*').eq('id', ref).maybeSingle()
        order = data || null
      }
      if (!order) {
        const { data } = await supabase.from('store_orders').select('*').eq('order_number', ref).maybeSingle()
        order = data || null
      }
      if (!order) {
        return { ok: false, status: 'error', channel: 'site', orderId: ref, error: 'Pedido do Site não encontrado.' }
      }
    }

    const orderKey = String(order.order_number || order.id)
    const lifecycle = siteOrderLifecycleStatus(order)

    if (lifecycle === 'pending') {
      return { ok: true, status: 'skipped_not_paid', channel: 'site', orderId: orderKey }
    }

    if (lifecycle === 'cancelled') {
      return processOrderFiscalAutomation({
        channel: 'site',
        orderId: orderKey,
        orderStatus: 'cancelled',
        actor,
        now: input.now,
        supabase,
      })
    }

    const { data: itemRows } = await supabase
      .from('store_order_items')
      .select('sku, product_id, product_name, quantity, price')
      .eq('order_id', order.id)

    const items = buildSiteFiscalItems(itemRows as Array<Record<string, any>> | null)
    const recipientRes = await resolveSiteRecipientFromOrder({
      orderData: order,
      fetchImpl: input.fetchImpl,
    })

    return processOrderFiscalAutomation({
      channel: 'site',
      orderId: orderKey,
      orderStatus: 'paid',
      recipient: recipientRes.ok ? recipientRes.recipient : undefined,
      recipientError: recipientRes.ok ? undefined : recipientRes.error,
      items,
      freight: Number(order.shipping_cost || 0),
      discount: Number(order.discount || 0),
      actor,
      distribution: {
        customerEmail: order.customer_email ? String(order.customer_email) : undefined,
        customerName: order.customer_name ? String(order.customer_name) : undefined,
      },
      fetchImpl: input.fetchImpl,
      now: input.now,
      supabase,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro inesperado no fluxo fiscal do Site.'
    console.error('[Site Fiscal] Erro no processamento fiscal:', message)
    return { ok: false, status: 'error', channel: 'site', orderId: String(order?.order_number || order?.id || ''), error: message }
  }
}

export interface SiteFiscalSyncSummary {
  scannedPaid: number
  emitted: number
  alreadyAuthorized: number
  blocked: number
  scannedCancelled: number
  cancelled: number
  pastDeadline: number
  errors: string[]
}

export async function processSiteOrdersFiscal(options?: {
  supabase?: SupabaseClient
  fetchImpl?: FetchLike
  limit?: number
  lookbackHours?: number
}): Promise<SiteFiscalSyncSummary> {
  const supabase = options?.supabase || getServiceSupabase()
  const limit = Math.max(1, Math.min(100, Number(options?.limit) || 40))
  const lookbackHours = Math.max(1, Math.min(24 * 30, Number(options?.lookbackHours) || 48))
  const summary: SiteFiscalSyncSummary = {
    scannedPaid: 0,
    emitted: 0,
    alreadyAuthorized: 0,
    blocked: 0,
    scannedCancelled: 0,
    cancelled: 0,
    pastDeadline: 0,
    errors: [],
  }

  try {
    const { data: paidOrders } = await supabase
      .from('store_orders')
      .select('id, order_number, status, payment_status, customer_name, customer_email, customer_document, delivery_address, shipping_cost, discount, total, created_at')
      .or('status.in.(paid,approved),payment_status.eq.approved')
      .order('created_at', { ascending: false })
      .limit(limit)

    for (const order of paidOrders || []) {
      summary.scannedPaid++
      try {
        const orderKey = String(order.order_number || order.id)
        const { data: existingInv } = await supabase
          .from('fiscal_invoices')
          .select('id, status')
          .eq('channel', 'site')
          .eq('order_id', orderKey)
          .neq('status', 'cancelled')
          .limit(1)
          .maybeSingle()
        if (existingInv) continue

        const res = await processSiteOrderFiscal({
          orderRow: order as Record<string, any>,
          supabase,
          fetchImpl: options?.fetchImpl,
        })
        if (res.status === 'emitted') summary.emitted++
        else if (res.status === 'already_authorized') summary.alreadyAuthorized++
        else if (res.status === 'blocked' && res.error) {
          summary.blocked++
          summary.errors.push(`${orderKey}: ${res.error}`)
        } else if (res.status === 'error' && res.error) {
          summary.errors.push(`${orderKey}: ${res.error}`)
        }
      } catch (err) {
        summary.errors.push(err instanceof Error ? err.message : 'Erro desconhecido')
      }
    }

    const since = new Date(Date.now() - lookbackHours * 60 * 60 * 1000).toISOString()
    const { data: cancelledOrders } = await supabase
      .from('store_orders')
      .select('id, order_number, status, payment_status, updated_at')
      .or('status.in.(cancelled,canceled,refunded,chargeback),payment_status.in.(cancelled,canceled,refunded,chargeback)')
      .gte('updated_at', since)
      .order('updated_at', { ascending: false })
      .limit(limit)

    for (const order of cancelledOrders || []) {
      summary.scannedCancelled++
      try {
        const orderKey = String(order.order_number || order.id)
        const { data: authorizedInv } = await supabase
          .from('fiscal_invoices')
          .select('id')
          .eq('channel', 'site')
          .eq('order_id', orderKey)
          .eq('status', 'authorized')
          .limit(1)
          .maybeSingle()
        if (!authorizedInv) continue

        const res = await processOrderFiscalAutomation({
          channel: 'site',
          orderId: orderKey,
          orderStatus: 'cancelled',
          actor: 'site_auto',
          supabase,
        })
        if (res.status === 'cancelled') summary.cancelled++
        else if (res.status === 'past_deadline') summary.pastDeadline++
        else if (!res.ok && res.error) summary.errors.push(`${orderKey}: ${res.error}`)
      } catch (err) {
        summary.errors.push(err instanceof Error ? err.message : 'Erro desconhecido')
      }
    }
  } catch (err) {
    summary.errors.push(err instanceof Error ? err.message : 'Erro inesperado na reconciliação fiscal do Site.')
  }

  return summary
}
