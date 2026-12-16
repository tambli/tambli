import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { requireStaff } from '@/lib/require-staff'
import { generateDanfePdfBuffer } from '@/lib/fiscal/danfeGenerator'

export const dynamic = 'force-dynamic'

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const access = await requireStaff()
  if ('response' in access) return access.response

  const { id } = await context.params
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const { data: invoice, error } = await supabase
    .from('fiscal_invoices')
    .select('id, numero, serie, access_key, xml_authorized')
    .eq('id', id)
    .maybeSingle()

  if (error || !invoice?.xml_authorized) {
    return NextResponse.json({ error: 'XML autorizado não encontrado para esta NF-e.' }, { status: 404 })
  }

  const pdfBuffer = await generateDanfePdfBuffer(invoice.xml_authorized)
  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="DANFE-${invoice.serie}-${invoice.numero}.pdf"`,
      'Cache-Control': 'no-store',
    },
  })
}
