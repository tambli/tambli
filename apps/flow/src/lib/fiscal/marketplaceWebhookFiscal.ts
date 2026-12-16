/**
 * ============================================================================
 * TAMBLI FISCAL — ADAPTADOR GENÉRICO DE WEBHOOKS DE MARKETPLACE
 * ============================================================================
 * Shopee, Magalu, Amazon, TikTok Shop e Shein: tenta normalizar o payload do
 * webhook para o modelo fiscal canônico e chama o núcleo multicanal.
 *
 * Quando o webhook traz apenas o ID do pedido (sem comprador/documento/itens),
 * registra `fiscal_order_intake_incomplete` em `fiscal_audit_logs` e não emite
 * com dados inventados. Assim que o payload completo (ou o endpoint
 * `/api/fiscal/webhooks/order-paid`) chegar, a emissão ocorre automaticamente.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { getServiceSupabase } from './fiscalPipeline'
import {
  onlyDigits,
  lookupIbgeByCep,
  parseDeliveryAddressString,
  type FetchLike,
  type FiscalRecipientInput,
} from './fiscalRecipient'
import { buildSiteFiscalItems } from './siteOrderFiscal'
import {
  processOrderFiscalAutomation,
  isPaidOrderStatus,
  isCancelledOrderStatus,
  type OrderFiscalAutomationResult,
} from './orderFiscalAutomation'

const CHANNEL_PREFIX: Record<string, string> = {
  shopee: 'SHP-',
  magalu: 'MGL-',
  amazon: 'AMZ-',
  tiktok: 'TIK-',
  shein: 'SHN-',
  mercadolivre: 'MLB-',
  site: '',
}

export interface MarketplaceWebhookFiscalOutcome {
  relevant: boolean
  orderId?: string
  result?: OrderFiscalAutomationResult | null
  reason?: string
}

function isRecord(v: unknown): v is Record<string, any> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

function asString(v: unknown): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'string') return v.trim()
  if (typeof v === 'number') return String(v)
  return ''
}

function pickFirstString(objs: Array<Record<string, any> | null | undefined>, keys: string[]): string {
  for (const key of keys) {
    for (const obj of objs) {
      if (!obj) continue
      const v = asString(obj[key])
      if (v) return v
    }
  }
  return ''
}

function pickObjects(objs: Array<Record<string, any> | null | undefined>, keys: string[]): Record<string, any>[] {
  const found: Record<string, any>[] = []
  for (const key of keys) {
    for (const obj of objs) {
      if (!obj) continue
      const v = obj[key]
      if (isRecord(v)) found.push(v)
    }
  }
  return found
}

function pickFirstObject(objs: Array<Record<string, any> | null | undefined>, keys: string[]): Record<string, any> | null {
  const found = pickObjects(objs, keys)
  return found[0] || null
}

export function extractWebhookOrderId(payload: Record<string, any>, eventText: string): string {
  const data = isRecord(payload.data) ? payload.data : null
  const order = isRecord(payload.order)
    ? payload.order
    : data && isRecord(data.order)
      ? data.order
      : null
  const objs = [order, data, payload]
  const explicit = pickFirstString(objs, [
    'order_id',
    'orderId',
    'order_sn',
    'ordersn',
    'order_number',
    'orderNumber',
    'external_order_id',
    'externalOrderId',
    'order_code',
    'pedido',
  ])
  if (explicit) return explicit

  if (eventText.includes('order') || eventText.includes('pedido') || eventText.includes('ordersn')) {
    const inOrder = order ? pickFirstString([order], ['id', 'number', 'code']) : ''
    if (inOrder) return inOrder
    const inData = data ? pickFirstString([data], ['id', 'number', 'code']) : ''
    if (inData) return inData
  }
  return ''
}

function normalizeStatus(payload: Record<string, any>, data: Record<string, any> | null, order: Record<string, any> | null): string {
  const objs = [order, data, payload]
  return pickFirstString(objs, [
    'order_status',
    'orderStatus',
    'payment_status',
    'paymentStatus',
    'status',
    'state',
  ]).toLowerCase()
}

function extractAddress(objs: Array<Record<string, any> | null | undefined>): Record<string, any> {
  const addr = pickFirstObject(objs, [
    'shipping_address',
    'shippingAddress',
    'delivery_address',
    'deliveryAddress',
    'receiver_address',
    'address',
  ])
  if (addr) return addr
  for (const obj of objs) {
    if (!obj) continue
    const raw = obj.delivery_address || obj.shipping_address
    if (typeof raw === 'string') {
      const parsed = parseDeliveryAddressString(raw)
      return {
        street: parsed.street,
        number: parsed.number,
        neighborhood: parsed.neighborhood,
        city: parsed.city,
        state: parsed.uf,
        zip_code: parsed.cep,
      }
    }
  }
  return {}
}

async function resolveWebhookRecipient(
  payload: Record<string, any>,
  data: Record<string, any> | null,
  order: Record<string, any> | null,
  fetchImpl: FetchLike
): Promise<{ ok: boolean; recipient?: FiscalRecipientInput; error?: string }> {
  const people = pickObjects(
    [order, data, payload],
    ['recipient', 'customer', 'buyer', 'payer', 'receiver', 'client']
  )
  const searchObjs = [...people, order, data, payload].filter(Boolean) as Array<Record<string, any>>

  let doc = ''
  for (const obj of searchObjs) {
    const identification = isRecord(obj.identification) ? obj.identification : null
    const billing = isRecord(obj.billing_info) ? obj.billing_info : null
    const billingIdent = billing && isRecord(billing.identification) ? billing.identification : null
    const candidates = [
      obj.cpf,
      obj.cnpj,
      obj.cpf_cnpj,
      obj.document,
      obj.document_number,
      obj.customer_document,
      obj.tax_id,
      obj.taxId,
      obj.buyer_cpf,
      identification?.number,
      billingIdent?.number,
    ]
    for (const c of candidates) {
      const d = onlyDigits(c)
      if (d.length === 11 || d.length === 14) {
        doc = d
        break
      }
    }
    if (doc) break
  }
  if (!doc) {
    return { ok: false, error: 'CPF/CNPJ do comprador ausente no payload do webhook.' }
  }

  let name = ''
  for (const obj of searchObjs) {
    const full = [asString(obj.first_name), asString(obj.last_name)].filter(Boolean).join(' ').trim()
    const candidate = pickFirstString([obj], [
      'recipient_name',
      'customer_name',
      'buyer_name',
      'full_name',
      'fullName',
      'name',
      'nickname',
    ])
    name = candidate || full
    if (name) break
  }

  const email = pickFirstString(searchObjs, ['email', 'customer_email', 'buyer_email'])

  const addr = extractAddress(searchObjs)
  const cep = onlyDigits(
    addr.zip_code ?? addr.zipCode ?? addr.cep ?? addr.postal_code ?? addr.postalCode ?? addr.zip
  )
  if (cep.length !== 8) {
    return { ok: false, error: 'CEP do destinatário ausente ou inválido no payload do webhook.' }
  }

  const via = await lookupIbgeByCep(cep, fetchImpl)
  if (!via.ok || !via.ibge) {
    return { ok: false, error: via.error || 'Não foi possível resolver o código IBGE pelo CEP.' }
  }

  const stateObj = isRecord(addr.state) ? addr.state : null
  const cityObj = isRecord(addr.city) ? addr.city : null
  const street = String(
    addr.street_name ?? addr.street ?? addr.logradouro ?? addr.address_line1 ?? addr.address_line ?? via.logradouro ?? ''
  ).trim()
  const number = String(
    addr.street_number ?? addr.number ?? addr.numero ?? addr.address_number ?? ''
  ).trim() || 'SN'
  const neighborhood = String(
    addr.neighborhood ?? addr.bairro ?? addr.district ?? addr.city_district ?? via.bairro ?? ''
  ).trim()
  const city = String(
    addr.city_name ??
      (typeof addr.city === 'string' ? addr.city : cityObj?.name) ??
      addr.localidade ??
      addr.municipio ??
      via.localidade ??
      ''
  ).trim()
  const ufRaw = String(
    addr.state_code ??
      addr.uf ??
      addr.province ??
      (typeof addr.state === 'string' ? addr.state : stateObj?.code ?? stateObj?.id ?? '') ??
      ''
  ).toUpperCase()
  const uf = /^[A-Z]{2}$/.test(ufRaw) ? ufRaw : (via.uf || '')

  const missing: string[] = []
  if (!street) missing.push('logradouro')
  if (!neighborhood) missing.push('bairro')
  if (!city) missing.push('município')
  if (!/^[A-Z]{2}$/.test(uf)) missing.push('UF')
  if (missing.length > 0) {
    return { ok: false, error: `Endereço fiscal incompleto no webhook: ${missing.join(', ')}.` }
  }

  return {
    ok: true,
    recipient: {
      name: name || 'Cliente Marketplace',
      cpfCnpj: doc,
      email: email || undefined,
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

function extractItems(objs: Array<Record<string, any> | null | undefined>): Array<Record<string, any>> {
  for (const key of ['items', 'order_items', 'orderItems', 'line_items', 'lineItems', 'products']) {
    for (const obj of objs) {
      if (!obj) continue
      const arr = obj[key]
      if (Array.isArray(arr)) {
        return arr.map((line: any) => {
          const it = isRecord(line?.item) ? line.item : line
          return {
            sku:
              it?.sku ||
              it?.seller_sku ||
              it?.seller_custom_field ||
              it?.item_sku ||
              it?.product_sku ||
              it?.product_id ||
              it?.item_id ||
              it?.id,
            product_name: it?.title || it?.name || it?.product_name || it?.item_name || it?.description,
            quantity: line?.quantity ?? it?.quantity ?? it?.qty ?? 1,
            price: line?.unit_price ?? line?.price ?? it?.unit_price ?? it?.price ?? it?.sale_price ?? it?.amount,
          }
        })
      }
    }
  }
  return []
}

export async function handleMarketplaceWebhookFiscal(
  channel: string,
  payload: Record<string, any>,
  options?: { supabase?: SupabaseClient; fetchImpl?: FetchLike }
): Promise<MarketplaceWebhookFiscalOutcome> {
  const supabase = options?.supabase || getServiceSupabase()
  const fetchImpl = options?.fetchImpl || fetch
  const root = isRecord(payload) ? payload : {}

  try {
    const data = isRecord(root.data) ? root.data : null
    const order = isRecord(root.order)
      ? root.order
      : data && isRecord(data.order)
        ? data.order
        : null

    const eventText = [
      root.topic,
      root.type,
      root.event,
      root.event_type,
      root.NotificationType,
      root.push_code,
      root.action,
      root.code,
    ]
      .map((v) => asString(v).toLowerCase())
      .filter(Boolean)
      .join(' ')

    const rawOrderId = extractWebhookOrderId(root, eventText)
    const status = normalizeStatus(root, data, order)
    const itemsRaw = extractItems([order, data, root])

    const looksOrderEvent =
      !!rawOrderId &&
      (eventText.includes('order') ||
        eventText.includes('pedido') ||
        eventText.includes('status') ||
        eventText.includes('payment') ||
        eventText.includes('paid') ||
        eventText.includes('cancel') ||
        !!status ||
        itemsRaw.length > 0)

    if (!looksOrderEvent) {
      return { relevant: false, reason: 'Evento sem pedido reconhecível.' }
    }

    const prefix = CHANNEL_PREFIX[channel] || ''
    const orderId = prefix && !rawOrderId.startsWith(prefix) ? `${prefix}${rawOrderId}` : rawOrderId

    if (isCancelledOrderStatus(status)) {
      const result = await processOrderFiscalAutomation({
        channel,
        orderId,
        orderStatus: 'cancelled',
        actor: `webhook_${channel}`,
        supabase,
      })
      return { relevant: true, orderId, result }
    }

    if (!isPaidOrderStatus(status)) {
      return { relevant: true, orderId, result: null, reason: `Status não elegível para emissão (${status || 'ausente'}).` }
    }

    const items = buildSiteFiscalItems(itemsRaw)
    const recipientRes = await resolveWebhookRecipient(root, data, order, fetchImpl)
    const reasons: string[] = []
    if (!recipientRes.ok) reasons.push(recipientRes.error || 'Destinatário incompleto.')
    if (items.length === 0) reasons.push('Itens do pedido ausentes ou inválidos.')

    if (reasons.length > 0) {
      const reason = reasons.join(' | ')
      try {
        await supabase.from('fiscal_audit_logs').insert({
          invoice_id: null,
          actor: `webhook_${channel}`,
          action: 'fiscal_order_intake_incomplete',
          details: { channel, orderId, status, reason },
        })
      } catch {
        // auditoria não crítica
      }
      return { relevant: true, orderId, result: null, reason }
    }

    const freight = Number(
      order?.shipping_cost ?? order?.freight ?? root?.shipping_cost ?? root?.freight ?? root?.shipping?.cost ?? 0
    )
    const discount = Number(order?.discount ?? root?.discount ?? 0)

    const result = await processOrderFiscalAutomation({
      channel,
      orderId,
      orderStatus: 'paid',
      recipient: recipientRes.recipient,
      items,
      freight: Number.isFinite(freight) ? freight : 0,
      discount: Number.isFinite(discount) ? discount : 0,
      actor: `webhook_${channel}`,
      distribution: {
        customerEmail: recipientRes.recipient?.email,
        customerName: recipientRes.recipient?.name,
      },
      fetchImpl,
      supabase,
    })
    return { relevant: true, orderId, result }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro no processamento fiscal do webhook.'
    console.error(`[Fiscal Webhook ${channel}]`, message)
    return { relevant: false, reason: message }
  }
}
