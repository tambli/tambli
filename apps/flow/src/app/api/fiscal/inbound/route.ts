import { NextRequest, NextResponse } from 'next/server'
import { requireStaff } from '@/lib/require-staff'
import { getServiceSupabase } from '@/lib/fiscal/fiscalPipeline'
import { parseNfeXmlForDanfe } from '@/lib/fiscal/danfeGenerator'
import { classifyProductFiscally } from '@/lib/fiscal/productClassificationEngine'

export const dynamic = 'force-dynamic'

export async function GET() {
  const access = await requireStaff()
  if ('response' in access) return access.response

  const supabase = getServiceSupabase()
  const { data } = await supabase
    .from('fiscal_inbound_invoices')
    .select('id, access_key, numero, serie, supplier_cnpj, supplier_name, supplier_uf, total_invoice, highlighted_icms, highlighted_pis, highlighted_cofins, eligible_icms_credit, eligible_pis_cofins_credit, credit_review_status, divergences, created_at')
    .order('created_at', { ascending: false })
    .limit(50)

  return NextResponse.json({ inboundInvoices: data || [] })
}

export async function POST(request: NextRequest) {
  const access = await requireStaff()
  if ('response' in access) return access.response

  const body = await request.json().catch(() => ({}))
  const xml = typeof body.xml === 'string' ? body.xml : ''
  if (!xml.includes('<infNFe')) {
    return NextResponse.json({ ok: false, error: 'XML de NF-e de fornecedor inválido.' }, { status: 400 })
  }

  const parsed = parseNfeXmlForDanfe(xml)
  if (!parsed.accessKey || parsed.accessKey.length !== 44) {
    return NextResponse.json({ ok: false, error: 'Chave de acesso de 44 dígitos ausente no XML de entrada.' }, { status: 400 })
  }

  const divergences: string[] = []
  const itemsSnapshot = parsed.items.map((it) => {
    const check = classifyProductFiscally({
      sku: it.cProd,
      name: it.xProd,
      supplierInvoiceNcm: it.ncm,
    })
    if (check.warnings.length > 0) {
      divergences.push(...check.warnings.map((w) => `[Item ${it.cProd}] ${w}`))
    }
    return {
      ...it,
      suggestedNcm: check.recommended?.ncm || null,
      confidencePct: check.recommended?.confidencePct || 0,
    }
  })

  // NUNCA presume que crédito destacado é automaticamente aproveitável: nasce bloqueado em 0 até aprovação contábil
  const supabase = getServiceSupabase()
  const { data, error } = await supabase
    .from('fiscal_inbound_invoices')
    .upsert(
      {
        access_key: parsed.accessKey,
        numero: Number(parsed.nNF || 0),
        serie: Number(parsed.serie || 1),
        supplier_cnpj: (parsed.emit.cnpj || '').replace(/\D/g, ''),
        supplier_name: parsed.emit.nome || 'Fornecedor',
        supplier_uf: parsed.dest.uf || 'SP',
        total_products: Number(parsed.totals.vProd || 0),
        total_invoice: Number(parsed.totals.vNF || 0),
        highlighted_icms: Number(parsed.totals.vICMS || 0),
        highlighted_pis: Number(parsed.totals.vPIS || 0),
        highlighted_cofins: Number(parsed.totals.vCOFINS || 0),
        eligible_icms_credit: 0,
        eligible_pis_cofins_credit: 0,
        credit_review_status: 'pending_accountant',
        items_snapshot: itemsSnapshot,
        divergences,
        xml_raw: xml,
      },
      { onConflict: 'access_key' }
    )
    .select('*')
    .single()

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
  }

  return NextResponse.json({
    ok: true,
    inbound: data,
    divergences,
    creditNotice: 'Créditos destacados registrados em quarentena (R$ 0 aproveitável) até validação contábil do regime (Lucro Presumido vs Real) e natureza da entrada.',
  })
}
