import { NextRequest, NextResponse } from 'next/server'
import { requireStaff } from '@/lib/require-staff'
import { getServiceSupabase } from '@/lib/fiscal/fiscalPipeline'
import { computeMonthlyTaxApuration } from '@/lib/fiscal/taxApuration'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const access = await requireStaff()
  if ('response' in access) return access.response

  const { searchParams } = new URL(request.url)
  const format = searchParams.get('format') || 'csv'
  const month = searchParams.get('month') // YYYY-MM opcional
  const envFilter = searchParams.get('env') // homologacao | producao | all

  const supabase = getServiceSupabase()
  let query = supabase
    .from('fiscal_invoices')
    .select('*, fiscal_invoice_items(*)')
    .order('created_at', { ascending: false })

  if (envFilter === 'homologacao' || envFilter === 'producao') {
    query = query.eq('environment', envFilter)
  }
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    const [y, m] = month.split('-').map(Number)
    const start = new Date(Date.UTC(y, m - 1, 1)).toISOString()
    const end = new Date(Date.UTC(y, m, 1)).toISOString()
    query = query.gte('created_at', start).lt('created_at', end)
  }

  const { data: rows, error } = await query
  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
  }

  const invoices = rows || []
  const authorizedOnly = invoices.filter((r) => r.status === 'authorized')

  const apuration = computeMonthlyTaxApuration({
    invoices: authorizedOnly.map((inv) => {
      const items = Array.isArray(inv.fiscal_invoice_items) ? inv.fiscal_invoice_items : []
      const sumCol = (col: string) =>
        items.reduce((acc: number, it: Record<string, unknown>) => acc + (Number(it[col]) || 0), 0)
      return {
        icms: sumCol('icms_amount'),
        difal: sumCol('difal_amount'),
        fcp: sumCol('fcp_amount'),
        icmsSt: sumCol('icms_st_amount'),
        ipi: sumCol('ipi_amount'),
        pis: sumCol('pis_amount'),
        cofins: sumCol('cofins_amount'),
      }
    }),
  })

  if (format === 'bundle') {
    const bundle = {
      generatedAt: new Date().toISOString(),
      emitter: 'Tambli Comercio LTDA · 38.068.360/0001-06',
      period: month || 'all',
      totalDocuments: invoices.length,
      apurationSummary: apuration,
      documents: invoices.map((inv) => ({
        numero: inv.numero,
        serie: inv.serie,
        environment: inv.environment,
        status: inv.status,
        accessKey: inv.access_key,
        protocolNumber: inv.protocol_number,
        channel: inv.channel,
        orderId: inv.order_id,
        totalInvoice: Number(inv.total_invoice || 0),
        createdAt: inv.created_at,
        xml: inv.xml_authorized || null,
      })),
    }
    return new NextResponse(JSON.stringify(bundle, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="pacote-contabil-tambli-${month || 'completo'}.json"`,
      },
    })
  }

  // CSV padrão contábil brasileiro (UTF-8 com BOM, separador ';')
  const header = [
    'Numero',
    'Serie',
    'Ambiente',
    'Status',
    'Chave_Acesso',
    'Protocolo_SEFAZ',
    'Canal',
    'Pedido',
    'Destinatario',
    'UF',
    'Valor_Produtos',
    'Frete',
    'Desconto',
    'Valor_Total_NFe',
    'ICMS_Destacado',
    'PIS_COFINS',
    'DIFAL_FCP',
    'Impostos_Estimados',
    'Origem_Sistema',
    'Data_Emissao',
  ].join(';')

  const lines = invoices.map((inv) => {
    const items = Array.isArray(inv.fiscal_invoice_items) ? inv.fiscal_invoice_items : []
    const sumCol = (col: string) =>
      items.reduce((acc: number, it: Record<string, unknown>) => acc + (Number(it[col]) || 0), 0)
    const icms = sumCol('icms_amount')
    const pisCofins = sumCol('pis_amount') + sumCol('cofins_amount')
    const difalFcp = sumCol('difal_amount') + sumCol('fcp_amount')
    const safe = (v: unknown) => String(v ?? '').replace(/;/g, ',').replace(/[\r\n]+/g, ' ')

    return [
      safe(inv.numero),
      safe(inv.serie),
      safe(inv.environment),
      safe(inv.status),
      safe(inv.access_key),
      safe(inv.protocol_number),
      safe(inv.channel),
      safe(inv.order_id),
      safe(inv.recipient_name),
      safe(inv.recipient_uf),
      Number(inv.total_products || 0).toFixed(2),
      Number(inv.total_freight || 0).toFixed(2),
      Number(inv.total_discount || 0).toFixed(2),
      Number(inv.total_invoice || 0).toFixed(2),
      icms.toFixed(2),
      pisCofins.toFixed(2),
      difalFcp.toFixed(2),
      Number(inv.total_tax_estimated || 0).toFixed(2),
      safe(inv.source_system),
      safe(inv.created_at),
    ].join(';')
  })

  const csvContent = `\uFEFF${[header, ...lines].join('\r\n')}`
  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="relatorio-contabil-tambli-${month || 'completo'}.csv"`,
    },
  })
}
