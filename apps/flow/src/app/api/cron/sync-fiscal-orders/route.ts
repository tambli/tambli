import { NextResponse } from 'next/server'
import { processSiteOrdersFiscal } from '@/lib/fiscal/siteOrderFiscal'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * Cron de reconciliação fiscal do Site:
 *   - Emite automaticamente NF-e de pedidos pagos ainda sem nota.
 *   - Cancela automaticamente NF-e de pedidos cancelados/estornados (respeitando 24h).
 * Fail-closed via CRON_SECRET (Bearer), igual aos demais crons do FLOW.
 */
export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET || process.env.INTERNAL_API_SECRET
  const authHeader = request.headers.get('authorization')
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const summary = await processSiteOrdersFiscal()
    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      summary,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro inesperado na reconciliação fiscal.'
    console.error('[Cron Fiscal Sync] Erro:', message)
    return NextResponse.json({ success: false, error: message }, { status: 500 })
  }
}
