import { NextRequest, NextResponse } from 'next/server'
import { requireStaff } from '@/lib/require-staff'
import { getServiceSupabase } from '@/lib/fiscal/fiscalPipeline'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const access = await requireStaff()
  if ('response' in access) return access.response

  const orderId = req.nextUrl.searchParams.get('orderId')?.trim()
  const channel = (req.nextUrl.searchParams.get('channel') || 'mercadolivre').toLowerCase()
  if (!orderId) {
    return NextResponse.json({ error: 'orderId obrigatório' }, { status: 400 })
  }

  const supabase = getServiceSupabase()

  let customerName = ''
  let customerDoc = ''
  let customerEmail = ''
  let cep = ''
  let uf = 'SP'
  let municipio = ''
  let codigoIbge = ''
  let bairro = ''
  let endereco = ''
  let numero = ''
  let complemento = ''
  const items: Array<{
    sku: string
    descricao: string
    ncm: string
    quantidade: number
    valorUnitario: number
  }> = []

  if (channel === 'mercadolivre') {
    const [{ data: mOrd }, { data: acc }, { data: conn }] = await Promise.all([
      supabase
        .from('marketplace_orders')
        .select('external_order_id, total_amount, raw_data')
        .eq('external_order_id', orderId)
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

    const raw = (mOrd?.raw_data && typeof mOrd.raw_data === 'object' ? mOrd.raw_data : {}) as Record<string, any>
    const buyer = raw.buyer || {}
    customerName = [buyer.first_name, buyer.last_name].filter(Boolean).join(' ').trim() || buyer.nickname || ''

    // Extract items from raw_data.order_items
    if (Array.isArray(raw.order_items)) {
      for (const oi of raw.order_items) {
        const it = oi?.item || {}
        const title = String(it.title || 'Produto Mercado Livre')
        const sku = String(it.seller_sku || it.seller_custom_field || it.id || 'SKU')
        const qty = Number(oi?.quantity || 1)
        const unitPrice = Number(oi?.unit_price || mOrd?.total_amount || 0)
        items.push({
          sku,
          descricao: title,
          ncm: '',
          quantidade: qty,
          valorUnitario: unitPrice,
        })
      }
    }

    // Fetch live billing_info + shipment address from Mercado Livre API
    const token = acc?.access_token || conn?.access_token
    if (token) {
      try {
        const billRes = await fetch(`https://api.mercadolibre.com/orders/${orderId}/billing_info`, {
          headers: {
            Authorization: `Bearer ${token}`,
            'x-version': '2',
          },
          cache: 'no-store',
        })
        if (billRes.ok) {
          const billData = await billRes.json()
          const b = billData?.buyer?.billing_info || billData?.billing_info || {}
          if (b.identification?.number) customerDoc = String(b.identification.number)
          else if (b.doc_number) customerDoc = String(b.doc_number)

          const fullName = [b.name, b.last_name].filter(Boolean).join(' ').trim()
          if (fullName) customerName = fullName

          const addr = b.address || {}
          if (addr.zip_code) cep = String(addr.zip_code).replace(/\D/g, '')
          if (addr.street_name) endereco = String(addr.street_name)
          if (addr.street_number) numero = String(addr.street_number)
          if (addr.neighborhood) bairro = String(addr.neighborhood)
          if (addr.city_name) municipio = String(addr.city_name)
          if (addr.state?.name) uf = String(addr.state.name).slice(0, 2).toUpperCase()
          if (addr.comment) complemento = String(addr.comment)

          // Also support ML v1 additional_info array format
          if (Array.isArray(b.additional_info)) {
            const infoMap = new Map<string, string>()
            for (const entry of b.additional_info) {
              if (entry?.type && entry?.value) infoMap.set(String(entry.type).toUpperCase(), String(entry.value))
            }
            if (!customerDoc && infoMap.get('DOC_NUMBER')) customerDoc = infoMap.get('DOC_NUMBER')!
            const v1Name = [infoMap.get('FIRST_NAME'), infoMap.get('LAST_NAME')].filter(Boolean).join(' ').trim()
            if (v1Name) customerName = v1Name
            if (!cep && infoMap.get('ZIP_CODE')) cep = infoMap.get('ZIP_CODE')!.replace(/\D/g, '')
            if (!endereco && infoMap.get('STREET_NAME')) endereco = infoMap.get('STREET_NAME')!
            if (!numero && infoMap.get('STREET_NUMBER')) numero = infoMap.get('STREET_NUMBER')!
            if (!bairro && infoMap.get('NEIGHBORHOOD')) bairro = infoMap.get('NEIGHBORHOOD')!
            if (!municipio && infoMap.get('CITY_NAME')) municipio = infoMap.get('CITY_NAME')!
            if (infoMap.get('STATE_NAME')) uf = infoMap.get('STATE_NAME')!.slice(0, 2).toUpperCase()
            if (!complemento && infoMap.get('COMMENT')) complemento = infoMap.get('COMMENT')!
          }
        }
      } catch {
        // fallback below
      }

      const shippingId = raw.shipping?.id
      if ((!cep || !endereco) && shippingId) {
        try {
          const shipRes = await fetch(`https://api.mercadolibre.com/shipments/${shippingId}`, {
            headers: { Authorization: `Bearer ${token}` },
            cache: 'no-store',
          })
          if (shipRes.ok) {
            const ship = await shipRes.json()
            const ra = ship?.receiver_address || {}
            if (!cep && ra.zip_code) cep = String(ra.zip_code).replace(/\D/g, '')
            if (!endereco && ra.street_name) endereco = String(ra.street_name)
            if (!numero && ra.street_number) numero = String(ra.street_number)
            if (!bairro && ra.neighborhood?.name) bairro = String(ra.neighborhood.name)
            if (!municipio && ra.city?.name) municipio = String(ra.city.name)
            if (ra.state?.id) uf = String(ra.state.id).replace(/^BR-/, '').toUpperCase()
            if (!complemento && ra.comment) complemento = String(ra.comment)
            if ((!customerName || customerName.startsWith('LC20')) && ra.receiver_name) {
              customerName = String(ra.receiver_name)
            }
          }
        } catch {
          // ignore
        }
      }
    }
  }

  // Enrich IBGE & address via ViaCEP if we have a valid 8-digit CEP
  if (cep.length === 8) {
    try {
      const viaRes = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { cache: 'no-store' })
      if (viaRes.ok) {
        const via = await viaRes.json()
        if (via && !via.erro) {
          if (via.ibge) codigoIbge = String(via.ibge)
          if (via.uf) uf = String(via.uf)
          if (!municipio && via.localidade) municipio = String(via.localidade)
          if (!bairro && via.bairro) bairro = String(via.bairro)
          if (!endereco && via.logradouro) endereco = String(via.logradouro)
        }
      }
    } catch {
      // ignore
    }
  }

  return NextResponse.json({
    orderId,
    channel,
    customer: {
      name: customerName,
      doc: customerDoc.replace(/\D/g, ''),
      email: customerEmail,
      cep,
      uf: uf || 'SP',
      municipio,
      codigoIbge,
      bairro,
      endereco,
      numero,
      complemento,
    },
    items,
  })
}
