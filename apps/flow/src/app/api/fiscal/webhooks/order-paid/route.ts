import { NextRequest, NextResponse } from 'next/server'
import { getServiceSupabase } from '@/lib/fiscal/fiscalPipeline'
import { processOrderFiscalAutomation } from '@/lib/fiscal/orderFiscalAutomation'

export const dynamic = 'force-dynamic'

/**
 * Webhook / Gatilho interno unificado para pedidos de qualquer canal:
 * Site Tambli, Mercado Livre, Shopee, Magalu, Shein, Amazon e Automações.
 *
 * - Fail-closed: exige header x-fiscal-secret === CRON_SECRET (ou INTERNAL_API_SECRET).
 * - Emissão automática conforme `fiscal_channel_settings` (responsible + emission_mode).
 * - Idempotente por (emitter_cnpj, environment, channel, order_id).
 * - Após autorizada em produção, distribui o XML/DANFE se `auto_distribute` estiver ativo.
 * - Pedido com status cancelado/inválido cancela a NF-e autorizada respeitando o prazo legal.
 */
export async function POST(request: NextRequest) {
  const expectedSecret = process.env.CRON_SECRET || process.env.INTERNAL_API_SECRET
  const providedSecret = request.headers.get('x-fiscal-secret')
  if (!expectedSecret || !providedSecret || providedSecret !== expectedSecret) {
    return NextResponse.json({ ok: false, error: 'Não autorizado (fail-closed).' }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  if (!body?.orderId || !body?.channel) {
    return NextResponse.json(
      { ok: false, error: 'Payload incompleto (orderId e channel obrigatórios).' },
      { status: 400 }
    )
  }

  const orderStatus = String(body.orderStatus || 'paid').toLowerCase()
  const isCancellation = orderStatus === 'cancelled' || orderStatus === 'canceled' || orderStatus === 'invalid' || orderStatus === 'refunded'
  if (!isCancellation && (!body?.recipient || !Array.isArray(body?.items))) {
    return NextResponse.json(
      { ok: false, error: 'Payload de pedido incompleto (orderId, channel, recipient, items obrigatórios).' },
      { status: 400 }
    )
  }

  const supabase = getServiceSupabase()
  if (!isCancellation) {
    const { data: channelSetting, error: channelError } = await supabase
      .from('fiscal_channel_settings')
      .select('responsible_emitter, emission_mode')
      .eq('channel', String(body.channel))
      .maybeSingle()
    if (channelError || !channelSetting) {
      return NextResponse.json({ ok: false, error: 'Configuração fiscal do canal indisponível.' }, { status: 503 })
    }
    if (channelSetting.responsible_emitter !== 'tambli_flow' || channelSetting.emission_mode !== 'automatic') {
      return NextResponse.json({ ok: false, blocked: true, error: 'Emissão automática desativada neste canal.' }, { status: 409 })
    }
  }

  const result = await processOrderFiscalAutomation({
    channel: String(body.channel),
    orderId: String(body.orderId),
    orderStatus,
    recipient: body.recipient || undefined,
    items: Array.isArray(body.items) ? body.items : [],
    freight: Number(body.freight || 0),
    discount: Number(body.discount || 0),
    naturezaOperacao: body.naturezaOperacao ? String(body.naturezaOperacao) : undefined,
    actor: `webhook_${String(body.channel)}`,
    distribution: {
      accessToken: body?.distribution?.accessToken ? String(body.distribution.accessToken) : undefined,
      shipmentId: body?.distribution?.shipmentId ? String(body.distribution.shipmentId) : undefined,
      customerEmail: body?.distribution?.customerEmail || body?.recipient?.email || undefined,
      customerName: body?.distribution?.customerName || body?.recipient?.name || undefined,
    },
    supabase,
  })

  const httpStatus =
    result.ok && (result.status === 'emitted' || result.status === 'already_authorized' || result.status === 'cancelled')
      ? 200
      : result.ok
        ? 409
        : result.status === 'past_deadline'
          ? 409
          : result.status === 'blocked'
            ? 422
            : 500

  return NextResponse.json(result, { status: httpStatus })
}
