import { NextRequest, NextResponse } from 'next/server'
import { requireStaff } from '@/lib/require-staff'
import { executeUnifiedFiscalEmission, getServiceSupabase } from '@/lib/fiscal/fiscalPipeline'

export const dynamic = 'force-dynamic'

export interface StoredFiscalNote {
  id: string
  numero: number
  serie: number
  accessKey: string
  protocolNumber?: string | null
  orderId?: string | null
  status: string
  sourceSystem: string
  canal: string
  cliente: string
  valor: number
  impostos: number
  taxBreakdown: {
    icms: number
    pisCofins: number
    difalFcp: number
    ipiSt: number
  }
  sefazStatus: string
  channelStatus: string
  environment: 'homologacao' | 'producao'
  xml: string
  danfeUrl?: string | null
  createdAt: string
}

export async function GET() {
  const access = await requireStaff()
  if ('response' in access) return access.response

  const supabase = getServiceSupabase()
  const [{ data }, { data: storeOrders }] = await Promise.all([
    supabase
      .from('fiscal_invoices')
      .select('id, numero, serie, access_key, protocol_number, order_id, channel, recipient_name, total_invoice, total_tax_estimated, status, source_system, sefaz_cstat, sefaz_xmotivo, distribution_status, environment, xml_authorized, danfe_url, created_at, fiscal_invoice_items(icms_amount, pis_amount, cofins_amount, difal_amount, fcp_amount, icms_st_amount, ipi_amount)')
      .order('created_at', { ascending: false })
      .limit(150),
    supabase.from('store_orders').select('id, order_number').limit(100),
  ])

  const billedOrders = new Set(
    (data || [])
      .filter((r) => r.order_id && r.status !== 'cancelled')
      .map((r) => String(r.order_id))
  )
  const pendingOrdersCount = (storeOrders || []).filter(
    (o) => !billedOrders.has(String(o.order_number || o.id))
  ).length

  const notes: StoredFiscalNote[] = (data || []).map((row) => {
    const items = Array.isArray(row.fiscal_invoice_items) ? row.fiscal_invoice_items : []
    const sum = (k: string) =>
      Number(items.reduce((acc: number, it: Record<string, unknown>) => acc + (Number(it[k]) || 0), 0).toFixed(2))
    const icms = sum('icms_amount')
    const pisCofins = Number((sum('pis_amount') + sum('cofins_amount')).toFixed(2))
    const difalFcp = Number((sum('difal_amount') + sum('fcp_amount')).toFixed(2))
    const ipiSt = Number((sum('ipi_amount') + sum('icms_st_amount')).toFixed(2))
    const computedTax = Number((icms + pisCofins + difalFcp + ipiSt).toFixed(2))

    return {
      id: row.id,
      numero: row.numero,
      serie: row.serie,
      accessKey: row.access_key || '',
      protocolNumber: row.protocol_number,
      orderId: row.order_id,
      status: row.status,
      sourceSystem: row.source_system || 'tambli_fiscal',
      canal: row.channel,
      cliente: row.recipient_name,
      valor: Number(row.total_invoice || 0),
      impostos: Number(row.total_tax_estimated || 0) || computedTax,
      taxBreakdown: { icms, pisCofins, difalFcp, ipiSt },
      sefazStatus: row.status === 'cancelled'
        ? `Cancelada (cStat ${row.sefaz_cstat || '135'})`
        : row.sefaz_cstat
          ? `SEFAZ-SP cStat ${row.sefaz_cstat}${row.protocol_number ? ` · Prot. ${row.protocol_number}` : ''}`
          : row.status,
      channelStatus: row.distribution_status || 'not_applicable',
      environment: (row.environment as 'homologacao' | 'producao') || 'homologacao',
      xml: row.xml_authorized || '',
      danfeUrl: row.xml_authorized ? `/api/fiscal/sefaz/danfe/${row.id}` : null,
      createdAt: row.created_at,
    }
  })

  return NextResponse.json({ notes, pendingOrdersCount })
}

export async function POST(request: NextRequest) {
  const access = await requireStaff()
  if ('response' in access) return access.response

  const body = await request.json().catch(() => ({}))
  const recipientUf = String(body.uf || 'SP').toUpperCase()
  const valorItem = Number(body.valor) > 0 ? Number(body.valor) : 98.0

  // Delega 100% ao Pipeline Único (mesmo FiscalGate, mesma reserva, mesma assinatura e recuperação)
  const res = await executeUnifiedFiscalEmission({
    environment: 'homologacao',
    channel: (body.channel as 'site') || 'site',
    orderId: body.orderId ? String(body.orderId) : undefined,
    emittedBy: 'manual_test_button',
    recipient: {
      name: 'NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL',
      cpfCnpj: '00000000191',
      uf: recipientUf,
      city: 'Sao Paulo',
      cMun: '3550308',
      neighborhood: 'Bela Vista',
      street: 'Avenida Paulista',
      number: '1000',
      cep: '01310100',
    },
    items: [
      {
        sku: String(body.sku || 'NMI-54'),
        description: String(body.produto || 'NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL'),
        ncm: String(body.ncm || '85181090'),
        quantity: 1,
        unitPrice: valorItem,
      },
    ],
  })

  if (!res.ok) {
    return NextResponse.json(res, { status: res.status || 422 })
  }

  return NextResponse.json({
    ok: true,
    note: {
      id: res.invoiceId,
      numero: res.numero,
      serie: res.serie,
      accessKey: res.accessKey,
      protocolNumber: res.protocolNumber,
      canal: body.channel || 'site',
      cliente: 'NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL',
      valor: res.totalNota,
      impostos: res.totalTaxEstimated,
      sefazStatus: `SEFAZ-SP Autorizada (cStat ${res.cStat} · Prot. ${res.protocolNumber})`,
      channelStatus: 'Homologação (sem valor fiscal)',
      environment: 'homologacao',
      danfeUrl: res.danfeUrl,
      createdAt: new Date().toISOString(),
    },
    sefaz: {
      cStat: res.cStat,
      xMotivo: res.xMotivo,
      protocolNumber: res.protocolNumber,
      latencyMs: res.latencyMs,
    },
  })
}
