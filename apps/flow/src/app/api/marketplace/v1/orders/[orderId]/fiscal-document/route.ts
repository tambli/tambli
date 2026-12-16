import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireMarketplaceApiKey } from '../../../_auth'

const FiscalDocumentSchema = z.object({
  seller_id: z.string().trim().min(1),
  document_type: z.enum(['nfe', 'dce']),
  status: z.enum(['pending', 'issued', 'cancelled']),
  key: z.string().trim().max(80).optional(),
  number: z.string().trim().max(30).optional(),
  series: z.string().trim().max(20).optional(),
  xml_url: z.string().url().max(2048).optional(),
  danfe_url: z.string().url().max(2048).optional(),
  issued_at: z.string().datetime().optional()
})

let supabase: SupabaseClient | null = null
function getSupabase() {
  if (!supabase) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !key) throw new Error('Supabase server configuration is missing')
    supabase = createClient(url, key)
  }
  return supabase
}

type Params = { params: Promise<{ orderId: string }> }

export async function GET(request: NextRequest, { params }: Params) {
  const denied = requireMarketplaceApiKey(request)
  if (denied) return denied
  const { orderId } = await params
  if (!orderId.trim()) return NextResponse.json({ error: 'order_id_required' }, { status: 400 })

  try {
    const { data, error } = await getSupabase()
      .from('marketplace_order_nfe')
      .select('order_id,seller_id,document_type,nfe_key,nfe_number,nfe_series,nfe_xml_url,nfe_danfe_url,status,issued_at,updated_at')
      .eq('order_id', orderId)
      .maybeSingle()
    if (error) throw error
    return NextResponse.json({ data: data ?? null })
  } catch (error) {
    console.error('[Marketplace API] fiscal document read failed', error)
    return NextResponse.json({ error: 'fiscal_document_read_failed' }, { status: 500 })
  }
}

export async function POST(request: NextRequest, { params }: Params) {
  const denied = requireMarketplaceApiKey(request)
  if (denied) return denied
  const { orderId } = await params
  let payload: unknown
  try { payload = await request.json() } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }) }
  const parsed = FiscalDocumentSchema.safeParse(payload)
  if (!parsed.success) return NextResponse.json({ error: 'invalid_fiscal_document', details: parsed.error.flatten() }, { status: 400 })

  const value = parsed.data
  const row = {
    order_id: orderId,
    seller_id: value.seller_id,
    document_type: value.document_type,
    nfe_key: value.key ?? null,
    nfe_number: value.number ?? null,
    nfe_series: value.series ?? null,
    nfe_xml_url: value.xml_url ?? null,
    nfe_danfe_url: value.danfe_url ?? null,
    status: value.status,
    issued_at: value.issued_at ?? (value.status === 'issued' ? new Date().toISOString() : null),
    updated_at: new Date().toISOString()
  }

  try {
    const { data, error } = await getSupabase()
      .from('marketplace_order_nfe')
      .upsert(row, { onConflict: 'order_id' })
      .select('order_id,seller_id,document_type,nfe_key,nfe_number,nfe_series,nfe_xml_url,nfe_danfe_url,status,issued_at,updated_at')
      .single()
    if (error) throw error
    return NextResponse.json({ data }, { status: 200 })
  } catch (error) {
    console.error('[Marketplace API] fiscal document write failed', error)
    return NextResponse.json({ error: 'fiscal_document_write_failed' }, { status: 500 })
  }
}

