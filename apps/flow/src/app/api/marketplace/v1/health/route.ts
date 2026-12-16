import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json({
    service: 'tambli-marketplace-api',
    version: 'v1',
    status: 'ok',
    capabilities: ['oauth.mercadolivre', 'webhooks', 'fiscal_documents', 'orders'],
    timestamp: new Date().toISOString()
  })
}

