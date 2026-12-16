/**
 * ============================================================================
 * TAMBLI FISCAL CANCELLATION — CANCELAMENTO DE NF-E AUTORIZADA (SEFAZ-SP)
 * ============================================================================
 * Fonte única para cancelamento manual (UI) e automático (ex.: pedido cancelado
 * no Mercado Livre). Persiste evento fiscal com as colunas reais da tabela
 * `fiscal_events` (justification/protocol_number/sefaz_cstat/sefaz_xmotivo) e
 * registra auditoria em `fiscal_audit_logs`.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { getServiceSupabase } from './fiscalPipeline'
import { decryptFiscalSecret } from './certCrypto'
import { extractA1FromPfx } from './sefazSigner'
import { sendCancelamentoNfe } from './sefazEvents'

/**
 * Prazo legal geral de cancelamento da NF-e após a autorização.
 * Na SEFAZ-SP a regra geral é de até 24 horas da autorização.
 */
export const NFE_CANCELLATION_DEADLINE_MS = 24 * 60 * 60 * 1000

export function isWithinCancellationDeadline(
  authorizedAt: string | null | undefined,
  now: number = Date.now()
): boolean {
  if (!authorizedAt) return false
  const authorizedMs = new Date(authorizedAt).getTime()
  if (!Number.isFinite(authorizedMs)) return false
  const elapsed = now - authorizedMs
  // Pequena tolerância para relógios levemente adiantados (até 5 min no futuro)
  if (elapsed < -5 * 60 * 1000) return false
  return elapsed <= NFE_CANCELLATION_DEADLINE_MS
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
    // Auditoria não pode mascarar o resultado do cancelamento
  }
}

export interface CancelAuthorizedInvoiceInput {
  invoiceId: string
  justificativa: string
  createdBy: string
  actor?: string
  /** Quando true, bloqueia localmente cancelamento após o prazo legal (24h). */
  enforceDeadline?: boolean
  now?: number
  supabase?: SupabaseClient
}

export interface CancelAuthorizedInvoiceResult {
  ok: boolean
  status: number
  code?: 'invalid_justification' | 'not_found' | 'not_authorized' | 'past_deadline' | 'missing_certificate' | 'sefaz_rejected' | 'sefaz_error'
  error?: string
  cancel?: {
    ok: boolean
    cStat?: string
    xMotivo?: string
    protocolNumber?: string
    latencyMs?: number
    raw?: string
  }
}

export async function cancelAuthorizedInvoiceBySefaz(
  input: CancelAuthorizedInvoiceInput
): Promise<CancelAuthorizedInvoiceResult> {
  const supabase = input.supabase || getServiceSupabase()
  const actor = input.actor || input.createdBy
  const just = String(input.justificativa || '').trim().slice(0, 255)

  if (just.length < 15) {
    return {
      ok: false,
      status: 422,
      code: 'invalid_justification',
      error: 'Justificativa de cancelamento deve ter no mínimo 15 caracteres.',
    }
  }

  const { data: inv, error: invErr } = await supabase
    .from('fiscal_invoices')
    .select('id, emitter_cnpj, environment, access_key, protocol_number, status, authorized_at, channel, order_id, distribution_status')
    .eq('id', input.invoiceId)
    .maybeSingle()

  if (invErr) {
    return { ok: false, status: 500, error: invErr.message }
  }
  if (!inv || !inv.access_key || !inv.protocol_number) {
    return { ok: false, status: 404, code: 'not_found', error: 'NF-e autorizada não encontrada para cancelamento.' }
  }
  if (inv.status !== 'authorized') {
    return {
      ok: false,
      status: 409,
      code: 'not_authorized',
      error: `NF-e não está autorizada para cancelamento (status atual: ${inv.status}).`,
    }
  }

  if (input.enforceDeadline && !isWithinCancellationDeadline(inv.authorized_at, input.now)) {
    await safeAudit(supabase, {
      invoice_id: inv.id,
      actor,
      action: 'nfe_cancel_blocked_deadline',
      details: {
        invoiceId: inv.id,
        orderId: inv.order_id,
        channel: inv.channel,
        authorizedAt: inv.authorized_at,
        deadlineHours: 24,
      },
    })
    return {
      ok: false,
      status: 409,
      code: 'past_deadline',
      error: 'Prazo legal de cancelamento da NF-e (24h após a autorização) expirado. Emita NF-e de devolução referenciando a nota original.',
    }
  }

  const { data: cfgRow } = await supabase
    .from('integration_configs')
    .select('credentials')
    .eq('id', 'sefaz_sp_direct')
    .maybeSingle()

  const creds = (cfgRow?.credentials || {}) as Record<string, string | number>
  const pfxBase64 = decryptFiscalSecret(String(creds.pfxBase64 || ''))
  const passphrase = decryptFiscalSecret(String(creds.passphrase || ''))
  if (!pfxBase64 || !passphrase) {
    return { ok: false, status: 400, code: 'missing_certificate', error: 'Certificado A1 não configurado.' }
  }

  let cancel: CancelAuthorizedInvoiceResult['cancel']
  try {
    const pfxBuffer = Buffer.from(pfxBase64, 'base64')
    const a1 = extractA1FromPfx(pfxBuffer, passphrase)
    cancel = await sendCancelamentoNfe({
      environment: inv.environment === 'producao' ? 'producao' : 'homologacao',
      emitterCnpj: inv.emitter_cnpj,
      accessKey: inv.access_key,
      protocolNumber: inv.protocol_number,
      justificativa: just,
      pfxBuffer,
      passphrase,
      a1,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao transmitir cancelamento à SEFAZ.'
    await safeAudit(supabase, {
      invoice_id: inv.id,
      actor,
      action: 'nfe_cancel_error',
      details: { invoiceId: inv.id, orderId: inv.order_id, error: message },
    })
    return { ok: false, status: 502, code: 'sefaz_error', error: message }
  }

  if (!cancel?.ok) {
    await safeAudit(supabase, {
      invoice_id: inv.id,
      actor,
      action: 'nfe_cancel_rejected',
      details: {
        invoiceId: inv.id,
        orderId: inv.order_id,
        cStat: cancel?.cStat,
        xMotivo: cancel?.xMotivo,
      },
    })
    return {
      ok: false,
      status: 422,
      code: 'sefaz_rejected',
      error: cancel?.xMotivo || 'Cancelamento rejeitado pela SEFAZ.',
      cancel,
    }
  }

  await supabase
    .from('fiscal_invoices')
    .update({
      status: 'cancelled',
      sefaz_cstat: cancel.cStat || null,
      sefaz_xmotivo: cancel.xMotivo || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', inv.id)

  await supabase.from('fiscal_events').insert({
    invoice_id: inv.id,
    event_type: 'cancelamento',
    protocol_number: cancel.protocolNumber || null,
    sefaz_cstat: cancel.cStat || null,
    sefaz_xmotivo: cancel.xMotivo || null,
    justification: just,
    created_by: input.createdBy,
  })

  await safeAudit(supabase, {
    invoice_id: inv.id,
    actor,
    action: 'nfe_cancelled',
    details: {
      invoiceId: inv.id,
      orderId: inv.order_id,
      channel: inv.channel,
      environment: inv.environment,
      cStat: cancel.cStat,
      xMotivo: cancel.xMotivo,
      protocolNumber: cancel.protocolNumber,
      justification: just,
    },
  })

  return { ok: true, status: 200, cancel }
}
