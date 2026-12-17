import { NextRequest, NextResponse } from 'next/server'
import { requireStaff } from '@/lib/require-staff'
import { getServiceSupabase } from '@/lib/fiscal/fiscalPipeline'
import { distributeAuthorizedFiscalDocument } from '@/lib/fiscal/fiscalDistribution'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const access = await requireStaff()
  if ('response' in access) return access.response

  const body = await req.json().catch(() => ({}))
  const invoiceId = String(body.invoiceId || '').trim()
  let shipmentId = String(body.shipmentId || '').trim()
  if (!invoiceId) {
    return NextResponse.json({ ok: false, error: 'invoiceId obrigatório' }, { status: 400 })
  }

  const supabase = getServiceSupabase()
  const [{ data: inv }, { data: acc }, { data: conn }] = await Promise.all([
    supabase
      .from('fiscal_invoices')
      .select('id, order_id, access_key, xml_authorized, environment, channel, numero, protocol_number')
      .eq('id', invoiceId)
      .maybeSingle(),
    supabase
      .from('marketplace_accounts')
      .select('access_token')
      .eq('marketplace_id', 'mercadolivre')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('marketplace_connections')
      .select('access_token')
      .eq('marketplace_id', 'mercadolivre')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])

  if (!inv || !inv.xml_authorized) {
    return NextResponse.json({ ok: false, error: 'NF-e autorizada não encontrada.' }, { status: 404 })
  }

  if (!shipmentId && inv.order_id) {
    const cleanId = String(inv.order_id).replace(/^MLB-/i, '')
    const { data: mOrd } = await supabase
      .from('marketplace_orders')
      .select('raw_data')
      .eq('external_order_id', cleanId)
      .maybeSingle()
    const raw = (mOrd?.raw_data && typeof mOrd.raw_data === 'object' ? mOrd.raw_data : {}) as Record<string, any>
    if (raw.shipping?.id) shipmentId = String(raw.shipping.id)
  }

  const mlAccessToken = acc?.access_token || conn?.access_token || ''
  if (!mlAccessToken || !shipmentId) {
    return NextResponse.json({ ok: false, error: 'Token do Mercado Livre ou shipmentId ausente.' }, { status: 400 })
  }

  const result = await distributeAuthorizedFiscalDocument({
    environment: inv.environment === 'producao' ? 'producao' : 'homologacao',
    channel: 'mercadolivre',
    invoiceId: String(inv.id),
    accessKey: String(inv.access_key || ''),
    nfeProcXml: String(inv.xml_authorized),
    mlAccessToken,
    mlShipmentId: shipmentId,
    invoiceNumber: inv.numero,
    protocolNumber: inv.protocol_number,
  })

  await supabase
    .from('fiscal_invoices')
    .update({ distribution_status: result.status, updated_at: new Date().toISOString() })
    .eq('id', inv.id)

  return NextResponse.json({ ok: result.status === 'sent', shipmentId, result })
}
