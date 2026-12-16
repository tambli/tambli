/**
 * ============================================================================
 * TAMBLI FISCAL — ADAPTADOR MERCADO LIVRE
 * ============================================================================
 * Extrai os dados fiscais oficiais do pedido do Mercado Livre (billing-info,
 * shipment, itens) e delega emissão/distribuição/cancelamento ao núcleo
 * multicanal `orderFiscalAutomation`.
 *
 * Regras:
 *   - Homologação nunca envia XML ao ML/cliente.
 *   - Falhas fiscais nunca interrompem o processamento do pedido/estoque.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { getServiceSupabase, type UnifiedFiscalItemInput } from './fiscalPipeline'
import type { SefazEnvironment } from './sefazSpEngine'
import {
  onlyDigits,
  lookupIbgeByCep,
  type FetchLike,
  type FiscalRecipientInput,
  type ViaCepResult,
} from './fiscalRecipient'
import {
  processOrderFiscalAutomation,
  cancelOrderFiscalAutomation,
} from './orderFiscalAutomation'

export { lookupIbgeByCep }
export type { ViaCepResult, FetchLike }

export interface MercadoLivreFiscalInput {
  orderData: Record<string, any>
  shipmentData?: Record<string, any> | null
  sellerId: string
  accessToken: string
  /** Dados de billing-info já carregados (opcional; senão busca na API do ML). */
  billingInfo?: Record<string, any> | null
  fetchImpl?: FetchLike
  supabase?: SupabaseClient
}

export interface MercadoLivreFiscalOutcome {
  ok: boolean
  status:
    | 'emitted'
    | 'already_authorized'
    | 'blocked'
    | 'skipped_not_paid'
    | 'skipped_manual'
    | 'skipped_disabled'
    | 'error'
  orderId: string
  invoiceId?: string
  environment?: SefazEnvironment
  distribution?: { status: string; detail?: string }
  error?: string
}

export function buildMlFiscalItems(orderData: Record<string, any> | null | undefined): UnifiedFiscalItemInput[] {
  const rawItems = Array.isArray(orderData?.order_items) ? orderData!.order_items : []
  const items: UnifiedFiscalItemInput[] = []
  for (const line of rawItems) {
    const item = line?.item || {}
    const sku = String(item.seller_custom_field || item.seller_sku || item.id || '').trim()
    const description = String(item.title || '').trim()
    const quantity = Number(line?.quantity) || 0
    const unitPrice = Number(line?.unit_price) || 0
    if (!sku || !description || quantity <= 0 || unitPrice < 0) continue
    items.push({ sku, description, quantity, unitPrice })
  }
  return items
}

export function extractMlBuyerDoc(
  orderData: Record<string, any> | null | undefined,
  billingInfo?: Record<string, any> | null
): string {
  const billing = billingInfo?.buyer?.billing_info || billingInfo?.billing_info || billingInfo || {}
  const candidates = [
    billing?.identification?.number,
    orderData?.buyer?.identification?.number,
    orderData?.buyer?.billing_info?.identification?.number,
  ]
  for (const candidate of candidates) {
    const doc = onlyDigits(candidate)
    if (doc.length === 11 || doc.length === 14) return doc
  }
  return ''
}

export interface MlRecipientResult {
  ok: boolean
  recipient?: FiscalRecipientInput
  error?: string
}

export async function resolveMlRecipientFromOrder(params: {
  orderData: Record<string, any>
  shipmentData?: Record<string, any> | null
  billingInfo?: Record<string, any> | null
  fetchImpl?: FetchLike
}): Promise<MlRecipientResult> {
  const { orderData, shipmentData, billingInfo } = params
  const fetchImpl = params.fetchImpl || fetch

  const billing = billingInfo?.buyer?.billing_info || billingInfo?.billing_info || billingInfo || {}
  const receiver = shipmentData?.receiver_address || {}
  const buyer = orderData?.buyer || {}

  const cpfCnpj = extractMlBuyerDoc(orderData, billingInfo)
  if (!cpfCnpj) {
    return { ok: false, error: 'CPF/CNPJ do comprador ausente no billing-info do Mercado Livre.' }
  }

  const cep = onlyDigits(billing?.address?.zip_code || receiver?.zip_code)
  if (cep.length !== 8) {
    return { ok: false, error: 'CEP do destinatário ausente ou inválido no pedido do Mercado Livre.' }
  }

  const via = await lookupIbgeByCep(cep, fetchImpl)
  if (!via.ok || !via.ibge) {
    return { ok: false, error: via.error || 'Não foi possível resolver o código IBGE do município pelo CEP.' }
  }

  const billingAddress = billing?.address || {}
  const buyerName =
    [billing?.name, billing?.last_name].filter(Boolean).join(' ').trim() ||
    [buyer?.first_name, buyer?.last_name].filter(Boolean).join(' ').trim() ||
    String(buyer?.nickname || '').trim()

  const name = buyerName || 'Cliente Mercado Livre'
  const street = String(billingAddress?.street_name || receiver?.street_name || via.logradouro || '').trim()
  const numberRaw = String(billingAddress?.street_number || receiver?.street_number || '').trim()
  const number = numberRaw || 'SN'
  const neighborhood = String(billingAddress?.neighborhood || receiver?.neighborhood || via.bairro || '').trim()
  const city = String(billingAddress?.city_name || receiver?.city?.name || via.localidade || '').trim()
  const billingUf = String(billingAddress?.state?.code || '').toUpperCase()
  const shippingUf = String(receiver?.state?.id || '').toUpperCase()
  const uf = /^[A-Z]{2}$/.test(billingUf) ? billingUf : /^[A-Z]{2}$/.test(shippingUf) ? shippingUf : (via.uf || '')

  const missing: string[] = []
  if (!street) missing.push('logradouro')
  if (!neighborhood) missing.push('bairro')
  if (!city) missing.push('município')
  if (!/^[A-Z]{2}$/.test(uf)) missing.push('UF')
  if (!number) missing.push('número')
  if (missing.length > 0) {
    return { ok: false, error: `Endereço fiscal incompleto no Mercado Livre: ${missing.join(', ')}.` }
  }

  const email = buyer?.email ? String(buyer.email) : undefined

  return {
    ok: true,
    recipient: {
      name,
      cpfCnpj,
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

async function fetchMlBillingInfo(params: {
  orderData: Record<string, any>
  accessToken: string
  fetchImpl: FetchLike
}): Promise<Record<string, any> | null> {
  const { orderData, accessToken, fetchImpl } = params
  const billingInfoId = orderData?.buyer?.billing_info?.id
  if (!billingInfoId || !orderData?.id) return null
  const siteId = String(orderData?.site_id || 'MLB')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 10000)
  try {
    const res = await fetchImpl(
      `https://api.mercadolibre.com/orders/billing-info/${encodeURIComponent(siteId)}/${encodeURIComponent(String(billingInfoId))}?order.id=${encodeURIComponent(String(orderData.id))}`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
        signal: controller.signal,
      }
    )
    if (!res.ok) return null
    return (await res.json()) as Record<string, any>
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export async function processMercadoLivreOrderFiscal(
  input: MercadoLivreFiscalInput
): Promise<MercadoLivreFiscalOutcome> {
  const supabase = input.supabase || getServiceSupabase()
  const orderData = input.orderData || {}
  const orderNumber = `MLB-${String(orderData.id ?? '')}`
  const actor = `ml_auto_${input.sellerId}`
  const orderStatus = String(orderData.status || '').toLowerCase()

  if (orderStatus !== 'paid' && orderStatus !== 'confirmed') {
    return { ok: true, status: 'skipped_not_paid', orderId: orderNumber }
  }

  try {
    const { data: setting, error: settingErr } = await supabase
      .from('fiscal_channel_settings')
      .select('emission_mode, responsible_emitter')
      .eq('channel', 'mercadolivre')
      .maybeSingle()
    if (settingErr) {
      return { ok: false, status: 'error', orderId: orderNumber, error: 'Não foi possível consultar a configuração fiscal do Mercado Livre.' }
    }
    if (!setting) {
      return { ok: true, status: 'skipped_disabled', orderId: orderNumber }
    }
    if (setting.responsible_emitter !== 'tambli_flow' || setting.emission_mode !== 'automatic') {
      return {
        ok: true,
        status: setting.emission_mode === 'disabled' ? 'skipped_disabled' : 'skipped_manual',
        orderId: orderNumber,
      }
    }

    const fetchImpl = input.fetchImpl || fetch
    const billingInfo =
      input.billingInfo !== undefined
        ? input.billingInfo
        : await fetchMlBillingInfo({ orderData, accessToken: input.accessToken, fetchImpl })

    const recipientRes = await resolveMlRecipientFromOrder({
      orderData,
      shipmentData: input.shipmentData,
      billingInfo,
      fetchImpl,
    })

    const items = buildMlFiscalItems(orderData)
    const result = await processOrderFiscalAutomation({
      channel: 'mercadolivre',
      orderId: orderNumber,
      orderStatus: 'paid',
      recipient: recipientRes.ok ? recipientRes.recipient : undefined,
      recipientError: recipientRes.ok ? undefined : recipientRes.error,
      items,
      actor,
      distribution: {
        accessToken: input.accessToken,
        shipmentId: input.shipmentData?.id || orderData?.shipping?.id
          ? String(input.shipmentData?.id || orderData?.shipping?.id)
          : undefined,
        customerEmail: orderData?.buyer?.email,
        customerName: [orderData?.buyer?.first_name, orderData?.buyer?.last_name].filter(Boolean).join(' ').trim() || undefined,
      },
      fetchImpl,
      supabase,
    })

    const mappedStatus: MercadoLivreFiscalOutcome['status'] =
      result.status === 'emitted' ||
      result.status === 'already_authorized' ||
      result.status === 'blocked' ||
      result.status === 'skipped_not_paid' ||
      result.status === 'skipped_manual' ||
      result.status === 'skipped_disabled'
        ? result.status
        : result.ok
          ? 'emitted'
          : 'error'

    return {
      ok: result.ok,
      status: mappedStatus,
      orderId: orderNumber,
      invoiceId: result.invoiceId,
      environment: result.environment,
      distribution: result.distribution,
      error: result.error,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro inesperado no fluxo fiscal do Mercado Livre.'
    console.error('[ML Fiscal] Erro no processamento fiscal do pedido:', message)
    return { ok: false, status: 'error', orderId: orderNumber, error: message }
  }
}

export async function cancelMercadoLivreOrderFiscal(input: {
  orderId: string | number
  reason?: string
  supabase?: SupabaseClient
  now?: number
}): Promise<{
  ok: boolean
  status: 'no_authorized_invoice' | 'cancelled' | 'past_deadline' | 'failed'
  orderId: string
  invoiceId?: string
  error?: string
  cStat?: string
  xMotivo?: string
}> {
  const orderNumber = `MLB-${String(input.orderId)}`
  const result = await cancelOrderFiscalAutomation({
    channel: 'mercadolivre',
    orderId: orderNumber,
    reason: input.reason,
    actor: 'ml_order_cancel',
    createdBy: 'ml_order_cancel',
    enforceDeadline: true,
    now: input.now,
    supabase: input.supabase,
  })

  const status =
    result.status === 'cancelled' || result.status === 'no_authorized_invoice' || result.status === 'past_deadline'
      ? result.status
      : 'failed'

  return {
    ok: result.ok,
    status,
    orderId: orderNumber,
    invoiceId: result.invoiceId,
    error: result.error,
    cStat: result.cStat,
    xMotivo: result.xMotivo,
  }
}
