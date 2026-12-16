import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'

/**
 * API privada para ERPs/integradores do Marketplace.
 * Nunca habilita acesso quando a chave não foi configurada no servidor.
 */
export function requireMarketplaceApiKey(request: Request): NextResponse | null {
  const configured = process.env.MARKETPLACE_INTEGRATION_API_KEY?.trim()
  const received = request.headers.get('x-marketplace-api-key')?.trim()

  if (!configured || !received) {
    return NextResponse.json({
      error: 'integration_not_configured',
      message: 'Configure MARKETPLACE_INTEGRATION_API_KEY no servidor.'
    }, { status: 503 })
  }

  const expected = Buffer.from(configured)
  const actual = Buffer.from(received)
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  return null
}

