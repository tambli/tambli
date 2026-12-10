import { requireStaffAuth } from '../_auth'

type VercelRequest = {
  method?: string
  headers?: Record<string, string | string[] | undefined>
  body?: { url?: unknown; secret?: unknown; payload?: unknown }
}

type VercelResponse = {
  status(code: number): VercelResponse
  json(body: unknown): VercelResponse
}

function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase()
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '::1' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    /^10\./.test(h) ||
    /^192\.168\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(h) ||
    /^169\.254\./.test(h)
  )
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const auth = await requireStaffAuth(req, res)
  if (!auth) return

  const url = typeof req.body?.url === 'string' ? req.body.url : ''
  let endpoint: URL
  try {
    endpoint = new URL(url)
  } catch {
    return res.status(400).json({ error: 'URL inválida' })
  }
  if (endpoint.protocol !== 'https:' || isBlockedHost(endpoint.hostname)) {
    return res.status(400).json({ error: 'O endpoint precisa usar HTTPS público válido' })
  }

  const startedAt = Date.now()
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(typeof req.body?.secret === 'string' && req.body.secret
          ? { 'X-TEKNIX-Signature': req.body.secret }
          : {})
      },
      body: JSON.stringify(req.body?.payload ?? {})
    })
    return res.status(200).json({ status: response.status, ok: response.ok, durationMs: Date.now() - startedAt })
  } catch (error) {
    return res.status(502).json({ error: error instanceof Error ? error.message : 'Falha ao conectar ao endpoint', durationMs: Date.now() - startedAt })
  }
}
