import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'

type Encoding = 'hex' | 'base64'

function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

export function hmacSha256(secret: string, payload: string, encoding: Encoding = 'hex'): string {
  return crypto.createHmac('sha256', secret).update(payload).digest(encoding)
}

export interface WebhookGuardOptions {
  /** Env var holding the shared secret. */
  secretEnv: string
  /** Header that carries the signature. Defaults to `x-tambli-signature`. */
  header?: string
  encoding?: Encoding
  /** Some providers sign `prefix + body` (e.g. Shopee signs `url|body`). */
  prefix?: string
}

/**
 * Autenticação de webhook fail-closed.
 *
 * Retorna uma `NextResponse` quando a requisição deve ser recusada e `null`
 * quando a assinatura é válida. Sem segredo configurado a rota responde 503:
 * nunca aceitamos payload sem comprovação de origem.
 */
export function requireWebhookSignature(
  request: NextRequest,
  rawBody: string,
  options: WebhookGuardOptions
): NextResponse | null {
  const secret = process.env[options.secretEnv]

  if (!secret) {
    console.error(`[webhook] ${options.secretEnv} ausente — requisição recusada (fail-closed)`)
    return NextResponse.json(
      { error: 'Webhook não configurado no servidor' },
      { status: 503 }
    )
  }

  const headerName = options.header || 'x-tambli-signature'
  const provided = (request.headers.get(headerName) || '').trim().replace(/^sha256=/i, '')

  if (!provided) {
    return NextResponse.json({ error: 'Assinatura ausente' }, { status: 401 })
  }

  const expected = hmacSha256(secret, `${options.prefix || ''}${rawBody}`, options.encoding || 'hex')

  if (!safeEqual(provided, expected)) {
    return NextResponse.json({ error: 'Assinatura inválida' }, { status: 401 })
  }

  return null
}
