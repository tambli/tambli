import { NextRequest, NextResponse } from 'next/server'
import { requireStaff } from '@/lib/require-staff'
import { classifyProductFiscally } from '@/lib/fiscal/productClassificationEngine'
import { checkKnowledgeFreshness } from '@/lib/fiscal/fiscalKnowledgeEngine'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const access = await requireStaff()
  if ('response' in access) return access.response

  const body = await request.json().catch(() => ({}))
  const classification = classifyProductFiscally({
    sku: body.sku ? String(body.sku) : undefined,
    name: String(body.name || ''),
    description: body.description ? String(body.description) : undefined,
    material: body.material ? String(body.material) : undefined,
    purpose: body.purpose ? String(body.purpose) : undefined,
    origin: body.origin ? String(body.origin) : '0',
    supplierInvoiceNcm: body.supplierInvoiceNcm ? String(body.supplierInvoiceNcm) : undefined,
  })

  return NextResponse.json({
    ok: true,
    classification,
    knowledgeBase: checkKnowledgeFreshness(),
  })
}
