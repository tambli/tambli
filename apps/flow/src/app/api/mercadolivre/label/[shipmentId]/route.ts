import { NextRequest, NextResponse } from 'next/server'
import { requireStaff } from '@/lib/require-staff'
import { getServiceSupabase } from '@/lib/fiscal/fiscalPipeline'

export const dynamic = 'force-dynamic'

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ shipmentId: string }> }
) {
  const access = await requireStaff()
  if ('response' in access) return access.response

  const { shipmentId } = await context.params
  const cleanShipmentId = String(shipmentId || '').replace(/\D/g, '')
  if (!cleanShipmentId) {
    return NextResponse.json({ error: 'shipmentId inválido' }, { status: 400 })
  }

  const supabase = getServiceSupabase()
  const [{ data: acc }, { data: conn }] = await Promise.all([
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

  const token = acc?.access_token || conn?.access_token
  if (!token) {
    return NextResponse.json({ error: 'Conta do Mercado Livre não conectada.' }, { status: 400 })
  }

  const mlRes = await fetch(
    `https://api.mercadolibre.com/shipment_labels?shipment_ids=${encodeURIComponent(cleanShipmentId)}&response_type=pdf`,
    {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    }
  )

  if (!mlRes.ok) {
    const errText = await mlRes.text().catch(() => '')
    return NextResponse.json(
      { error: `Mercado Livre retornou ${mlRes.status} ao gerar etiqueta.`, detail: errText.slice(0, 300) },
      { status: mlRes.status }
    )
  }

  const pdfBuffer = await mlRes.arrayBuffer()
  return new NextResponse(pdfBuffer, {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="etiqueta-ml-${cleanShipmentId}.pdf"`,
    },
  })
}
