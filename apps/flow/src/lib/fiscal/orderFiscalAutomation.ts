/**
 * ============================================================================
 * TAMBLI FISCAL — NÚCLEO DE AUTOMAÇÃO FISCAL MULTICANAL
 * ============================================================================
 * Ponto único para todos os canais (Site, Mercado Livre, Shopee, Magalu,
 * Shein, Amazon):
 *   1. Pedido pago/confirmado + canal `automatic` + responsável `tambli_flow`:
 *      emite NF-e pelo pipeline fiscal único (idempotente por canal + order_id).
 *   2. Após autorizada em produção, com `auto_distribute`:
 *      envia XML/DANFE ao canal/comprador e atualiza `distribution_status`.
 *   3. Pedido cancelado/inválido:
 *      cancela a NF-e autorizada na SEFAZ respeitando o prazo legal de 24h;
 *      fora do prazo registra auditoria e exige NF-e de devolução.
 *
 * Garantias:
 *   - Nunca lança exceção para o chamador (pedido/estoque nunca quebram).
 *   - Homologação nunca distribui XML a marketplace ou cliente real.
 *   - Toda falha/bloqueio fica registrado em `fiscal_audit_logs`.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  executeUnifiedFiscalEmission,
  getServiceSupabase,
  type UnifiedFiscalEmissionRequest,
  type UnifiedFiscalItemInput,
} from './fiscalPipeline'
import { distributeAuthorizedNfe } from './fiscalDistribution'
import { cancelAuthorizedInvoiceBySefaz } from './fiscalCancellation'
import type { SefazEnvironment } from './sefazSpEngine'
import type { FetchLike, FiscalRecipientInput } from './fiscalRecipient'

export type FiscalAutomationChannel = 'site' | 'mercadolivre' | 'shopee' | 'magalu' | 'shein' | 'amazon'

const AUTOMATION_CHANNELS: FiscalAutomationChannel[] = [
  'site',
  'mercadolivre',
  'shopee',
  'magalu',
  'shein',
  'amazon',
]

const PAID_STATUSES = new Set([
  'paid',
  'approved',
  'confirmed',
  'ready_to_ship',
  'ready_to_invoice',
  'processing',
  'invoiced',
  'shipped',
  'delivered',
  'completed',
])

const CANCELLED_STATUSES = new Set([
  'cancelled',
  'canceled',
  'invalid',
  'refunded',
  'chargeback',
  'canceled_by_buyer',
  'canceled_by_seller',
])

export function isPaidOrderStatus(status: unknown): boolean {
  return PAID_STATUSES.has(String(status || '').trim().toLowerCase())
}

export function isCancelledOrderStatus(status: unknown): boolean {
  return CANCELLED_STATUSES.has(String(status || '').trim().toLowerCase())
}

function isValidChannel(channel: string): channel is FiscalAutomationChannel {
  return (AUTOMATION_CHANNELS as string[]).includes(channel)
}

async function safeAudit(
  supabase: SupabaseClient,
  row: { invoice_id?: string | null; actor: string; action: string; details: Record<string, unknown> }
) {
  try {
    await supabase.from('fiscal_audit_logs').insert({
      invoice_id: row.invoice_id || null,
      actor: row.actor,
      action: row.action,
      details: row.details,
    })
  } catch {
    // Auditoria nunca pode derrubar o fluxo do pedido
  }
}

export interface OrderFiscalDistributionContext {
  accessToken?: string
  shipmentId?: string
  customerEmail?: string
  customerName?: string
}

export interface OrderFiscalAutomationInput {
  channel: string
  orderId: string
  orderStatus: string
  recipient?: FiscalRecipientInput | null
  /** Motivo já resolvido quando os dados do destinatário não puderam ser extraídos. */
  recipientError?: string
  items?: UnifiedFiscalItemInput[]
  freight?: number
  discount?: number
  naturezaOperacao?: string
  actor?: string
  distribution?: OrderFiscalDistributionContext
  fetchImpl?: FetchLike
  supabase?: SupabaseClient
  now?: number
}

export type OrderFiscalAutomationStatus =
  | 'emitted'
  | 'already_authorized'
  | 'cancelled'
  | 'no_authorized_invoice'
  | 'past_deadline'
  | 'blocked'
  | 'skipped_not_paid'
  | 'skipped_manual'
  | 'skipped_disabled'
  | 'error'

export interface OrderFiscalAutomationResult {
  ok: boolean
  status: OrderFiscalAutomationStatus
  channel: string
  orderId: string
  invoiceId?: string
  environment?: SefazEnvironment
  distribution?: { status: string; detail?: string }
  error?: string
  cStat?: string
  xMotivo?: string
}

export async function processOrderFiscalAutomation(
  input: OrderFiscalAutomationInput
): Promise<OrderFiscalAutomationResult> {
  const supabase = input.supabase || getServiceSupabase()
  const channel = String(input.channel || '')
  const orderId = String(input.orderId || '').trim()
  const actor = input.actor || `auto_${channel || 'unknown'}`
  const orderStatus = String(input.orderStatus || '').trim().toLowerCase()

  if (!channel || !orderId) {
    return { ok: false, status: 'error', channel, orderId, error: 'Canal e orderId são obrigatórios.' }
  }

  if (isCancelledOrderStatus(orderStatus)) {
    const cancelRes = await cancelOrderFiscalAutomation({
      channel,
      orderId,
      reason: `Cancelamento do pedido ${orderId} no canal ${channel}`,
      actor,
      now: input.now,
      supabase,
    })
    return { ...cancelRes, channel, orderId }
  }

  if (!isPaidOrderStatus(orderStatus)) {
    return { ok: true, status: 'skipped_not_paid', channel, orderId }
  }

  if (!isValidChannel(channel)) {
    return { ok: true, status: 'skipped_disabled', channel, orderId }
  }

  try {
    const { data: setting, error: settingErr } = await supabase
      .from('fiscal_channel_settings')
      .select('channel, responsible_emitter, emission_mode, auto_distribute, default_natureza')
      .eq('channel', channel)
      .maybeSingle()

    if (settingErr) {
      return { ok: false, status: 'error', channel, orderId, error: 'Não foi possível consultar a configuração fiscal do canal.' }
    }
    if (!setting) {
      return { ok: true, status: 'skipped_disabled', channel, orderId }
    }
    if (setting.emission_mode === 'disabled' || setting.emission_mode !== 'automatic') {
      return {
        ok: true,
        status: setting.emission_mode === 'disabled' ? 'skipped_disabled' : 'skipped_manual',
        channel,
        orderId,
      }
    }
    if (setting.responsible_emitter !== 'tambli_flow') {
      return { ok: true, status: 'skipped_manual', channel, orderId }
    }

    const { data: cfgRow } = await supabase
      .from('integration_configs')
      .select('environment')
      .eq('id', 'sefaz_sp_direct')
      .maybeSingle()
    const environment: SefazEnvironment = cfgRow?.environment === 'producao' ? 'producao' : 'homologacao'

    const recipient = input.recipient || null
    if (input.recipientError || !recipient) {
      const error = input.recipientError || 'Dados fiscais do destinatário ausentes.'
      await safeAudit(supabase, {
        actor,
        action: `${channel}_auto_emit_blocked`,
        details: { channel, orderId, environment, reason: error },
      })
      return { ok: false, status: 'blocked', channel, orderId, environment, error }
    }

    const doc = String(recipient.cpfCnpj || '').replace(/\D/g, '')
    if (doc.length !== 11 && doc.length !== 14) {
      const error = 'CPF/CNPJ do destinatário inválido para emissão fiscal.'
      await safeAudit(supabase, {
        actor,
        action: `${channel}_auto_emit_blocked`,
        details: { channel, orderId, environment, reason: error },
      })
      return { ok: false, status: 'blocked', channel, orderId, environment, error }
    }

    const items = (input.items || []).filter(
      (it) => it && String(it.sku || '').trim() && String(it.description || '').trim() && Number(it.quantity) > 0
    )
    if (items.length === 0) {
      const error = 'Pedido sem itens válidos para emissão fiscal.'
      await safeAudit(supabase, {
        actor,
        action: `${channel}_auto_emit_blocked`,
        details: { channel, orderId, environment, reason: error },
      })
      return { ok: false, status: 'blocked', channel, orderId, environment, error }
    }

    const emission = await executeUnifiedFiscalEmission({
      environment,
      channel: channel as UnifiedFiscalEmissionRequest['channel'],
      orderId,
      naturezaOperacao: setting.default_natureza ? String(setting.default_natureza) : undefined,
      emittedBy: actor,
      recipient,
      items,
      freight: Number(input.freight || 0),
      discount: Number(input.discount || 0),
    })

    if (!emission.ok) {
      const error =
        'error' in emission && emission.error ? String(emission.error) : 'Emissão fiscal bloqueada.'
      await safeAudit(supabase, {
        actor,
        action: `${channel}_auto_emit_blocked`,
        details: {
          channel,
          orderId,
          environment,
          reason: error,
          blocked: 'blocked' in emission ? Boolean(emission.blocked) : false,
        },
      })
      return { ok: false, status: 'blocked', channel, orderId, environment, error }
    }

    const invoiceId =
      'invoiceId' in emission && emission.invoiceId ? String(emission.invoiceId) : undefined
    const recovered = 'recovered' in emission && Boolean(emission.recovered)

    let distribution: { status: string; detail?: string } = {
      status: environment === 'homologacao' ? 'not_applicable' : 'pending',
      detail:
        environment === 'homologacao'
          ? 'Homologação protegida: XML não é enviado a compradores ou marketplaces reais.'
          : 'Distribuição automática desativada para o canal.',
    }

    if (invoiceId && environment === 'producao' && setting.auto_distribute) {
      const { data: invRow } = await supabase
        .from('fiscal_invoices')
        .select('id, access_key, status, xml_authorized, distribution_status, numero, protocol_number')
        .eq('id', invoiceId)
        .maybeSingle()

      if (invRow && invRow.status === 'authorized') {
        if (invRow.distribution_status === 'sent') {
          distribution = { status: 'sent', detail: 'XML já enviado anteriormente ao canal/comprador.' }
        } else {
          let brevo: { apiKey?: string; senderEmail?: string; senderName?: string } | undefined
          if (channel === 'site') {
            const { data: brevoCfg } = await supabase
              .from('integration_configs')
              .select('credentials')
              .eq('id', 'brevo')
              .maybeSingle()
            const creds = (brevoCfg?.credentials || {}) as Record<string, unknown>
            brevo = {
              apiKey: creds.apiKey ? String(creds.apiKey) : undefined,
              senderEmail: creds.senderEmail ? String(creds.senderEmail) : undefined,
              senderName: creds.senderName ? String(creds.senderName) : undefined,
            }
          }

          const xml = String(invRow.xml_authorized || '')
          const shipmentId = input.distribution?.shipmentId
          const distRes = await distributeAuthorizedNfe({
            environment,
            channel,
            invoiceId,
            accessKey: String(invRow.access_key || ''),
            nfeProcXml: xml,
            mlAccessToken: input.distribution?.accessToken,
            mlShipmentId: shipmentId,
            customerEmail: input.distribution?.customerEmail,
            customerName: input.distribution?.customerName,
            invoiceNumber: invRow.numero,
            protocolNumber: invRow.protocol_number,
            brevo,
            fetchImpl: input.fetchImpl,
          })
          const newStatus =
            distRes.status === 'sent' ? 'sent' : distRes.status === 'failed' ? 'failed' : 'not_applicable'
          await supabase
            .from('fiscal_invoices')
            .update({ distribution_status: newStatus, updated_at: new Date().toISOString() })
            .eq('id', invoiceId)
          await safeAudit(supabase, {
            invoice_id: invoiceId,
            actor,
            action:
              newStatus === 'sent'
                ? 'nfe_distributed'
                : newStatus === 'failed'
                  ? 'nfe_distribution_failed'
                  : 'nfe_distribution_not_applicable',
            details: {
              channel,
              orderId,
              status: newStatus,
              detail: distRes.detail,
              shipmentId: shipmentId || null,
            },
          })
          distribution = { status: newStatus, detail: distRes.detail }
        }
      }
    }

    return {
      ok: true,
      status: recovered ? 'already_authorized' : 'emitted',
      channel,
      orderId,
      invoiceId,
      environment,
      distribution,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro inesperado no fluxo fiscal automático.'
    console.error(`[Fiscal Auto ${channel}] Erro no pedido ${orderId}:`, message)
    await safeAudit(supabase, {
      actor,
      action: `${channel}_auto_emit_error`,
      details: { channel, orderId, error: message },
    })
    return { ok: false, status: 'error', channel, orderId, error: message }
  }
}

export async function cancelOrderFiscalAutomation(input: {
  channel: string
  orderId: string
  reason?: string
  actor?: string
  createdBy?: string
  enforceDeadline?: boolean
  now?: number
  supabase?: SupabaseClient
}): Promise<OrderFiscalAutomationResult> {
  const supabase = input.supabase || getServiceSupabase()
  const channel = String(input.channel || '')
  const orderId = String(input.orderId || '').trim()
  const actor = input.actor || `auto_cancel_${channel || 'unknown'}`

  try {
    const { data: inv, error: invErr } = await supabase
      .from('fiscal_invoices')
      .select('id')
      .eq('channel', channel)
      .eq('order_id', orderId)
      .eq('status', 'authorized')
      .limit(1)
      .maybeSingle()

    if (invErr) {
      return { ok: false, status: 'error', channel, orderId, error: invErr.message }
    }
    if (!inv?.id) {
      return { ok: true, status: 'no_authorized_invoice', channel, orderId }
    }

    const reasonRaw = String(input.reason || '').trim()
    const justificativa =
      reasonRaw.length >= 15 ? reasonRaw : `Cancelamento do pedido ${orderId} no canal ${channel}`

    const result = await cancelAuthorizedInvoiceBySefaz({
      invoiceId: inv.id,
      justificativa,
      createdBy: input.createdBy || actor,
      actor,
      enforceDeadline: input.enforceDeadline !== false,
      now: input.now,
      supabase,
    })

    if (result.ok) {
      return {
        ok: true,
        status: 'cancelled',
        channel,
        orderId,
        invoiceId: inv.id,
        cStat: result.cancel?.cStat,
        xMotivo: result.cancel?.xMotivo,
      }
    }

    if (result.code === 'past_deadline') {
      return {
        ok: false,
        status: 'past_deadline',
        channel,
        orderId,
        invoiceId: inv.id,
        error: result.error,
      }
    }

    return {
      ok: false,
      status: 'failed' as OrderFiscalAutomationStatus,
      channel,
      orderId,
      invoiceId: inv.id,
      error: result.error,
      cStat: result.cancel?.cStat,
      xMotivo: result.cancel?.xMotivo,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro inesperado ao cancelar NF-e.'
    console.error(`[Fiscal Auto ${channel}] Erro ao cancelar pedido ${orderId}:`, message)
    return { ok: false, status: 'error', channel, orderId, error: message }
  }
}
