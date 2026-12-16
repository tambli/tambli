import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { requireStaff } from '@/lib/require-staff'
import { parseNfeXmlForDanfe } from '@/lib/fiscal/danfeGenerator'
import { validateAndSimulateTax } from '@/lib/fiscal/taxValidator'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const access = await requireStaff()
  if ('response' in access) return access.response

  const body = await request.json().catch(() => ({}))
  const xmlList: string[] = Array.isArray(body.xmls)
    ? body.xmls.filter((x: unknown) => typeof x === 'string' && x.includes('<infNFe'))
    : typeof body.xml === 'string' && body.xml.includes('<infNFe')
      ? [body.xml]
      : []

  if (xmlList.length === 0) {
    return NextResponse.json(
      { ok: false, error: 'Envie um ou mais XMLs autorizados do Bling no campo xmls[] ou xml.' },
      { status: 400 }
    )
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const results: Array<{
    numero: string
    serie: string
    accessKey: string
    imported: boolean
    divergences: string[]
    error?: string
  }> = []

  for (const xml of xmlList) {
    const parsed = parseNfeXmlForDanfe(xml)
    const divergences: string[] = []

    // Reconcilia cada item contra o motor tributário determinístico (não assume que o Bling está certo)
    for (const item of parsed.items) {
      const sim = validateAndSimulateTax({
        emitterCnpj: parsed.emit.cnpj || '38068360000106',
        emitterIe: parsed.emit.ie || '162444428114',
        emitterCrt: '3',
        environment: 'homologacao',
        recipientDoc: parsed.dest.doc || '00000000191',
        recipientUf: parsed.dest.uf || 'SP',
        channel: 'site',
        ncm: item.ncm,
        unitPrice: Number(item.vUnCom || 0),
        quantity: Number(item.qCom || 1),
      })
      if (item.cfop && sim.cfop && item.cfop !== sim.cfop) {
        divergences.push(`Item ${item.cProd}: CFOP Bling (${item.cfop}) difere do motor (${sim.cfop}).`)
      }
      if (sim.issues.length > 0) {
        divergences.push(`Item ${item.cProd}: ${sim.issues.map((i) => i.code).join(', ')}`)
      }
    }

    const { error } = await supabase.from('fiscal_invoices').insert({
      emitter_cnpj: (parsed.emit.cnpj || '38068360000106').replace(/\D/g, ''),
      environment: parsed.tpAmb === '1' ? 'producao' : 'homologacao',
      modelo: '55',
      serie: Number(parsed.serie || 1),
      numero: Number(parsed.nNF || 0),
      access_key: parsed.accessKey || null,
      protocol_number: parsed.protocolNumber || null,
      status: parsed.protocolNumber ? 'authorized' : 'draft',
      distribution_status: 'sent',
      channel: 'bling_import',
      natureza_operacao: parsed.natOp || 'Venda de mercadoria',
      recipient_name: parsed.dest.nome || 'Cliente Bling',
      recipient_doc: (parsed.dest.doc || '').replace(/\D/g, ''),
      recipient_uf: parsed.dest.uf || 'SP',
      total_products: Number(parsed.totals.vProd || 0),
      total_freight: Number(parsed.totals.vFrete || 0),
      total_discount: Number(parsed.totals.vDesc || 0),
      total_tax_estimated:
        Number(parsed.totals.vICMS || 0) +
        Number(parsed.totals.vPIS || 0) +
        Number(parsed.totals.vCOFINS || 0),
      total_invoice: Number(parsed.totals.vNF || 0),
      sefaz_cstat: parsed.protocolNumber ? '100' : null,
      sefaz_xmotivo: parsed.protocolNumber ? 'Importado do Bling (Autorizado)' : 'Importado sem protocolo',
      xml_authorized: xml,
      emitted_by: 'bling_import',
      source_system: 'bling_import',
    })

    results.push({
      numero: parsed.nNF,
      serie: parsed.serie,
      accessKey: parsed.accessKey,
      imported: !error,
      divergences,
      error: error?.message,
    })
  }

  return NextResponse.json({ ok: true, count: results.length, results })
}
