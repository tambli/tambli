type VercelRequest = {
  method?: string
  headers?: Record<string, string | string[] | undefined>
  body?: {
    toEmail?: string
    toName?: string
    subject?: string
    htmlContent?: string
  }
}

type VercelResponse = {
  status(code: number): VercelResponse
  json(body: unknown): VercelResponse
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const OFFICIAL_DOMAINS = ['teknixbrasil.com.br', 'tambli.com.br']

// Rate limit em memória: melhor esforço por instância. O gateway/WAF deve
// reforçar em produção; aqui evitamos rajadas triviais de spam.
const WINDOW_MS = 60_000
const MAX_PER_WINDOW = 20
const hits = new Map<string, { count: number; resetAt: number }>()

function clientIp(req: VercelRequest): string {
  const raw = req.headers?.['x-forwarded-for'] || req.headers?.['x-real-ip']
  const value = Array.isArray(raw) ? raw[0] : raw
  return String(value || 'unknown').split(',')[0].trim()
}

function rateLimited(ip: string): boolean {
  const now = Date.now()
  const entry = hits.get(ip)
  if (!entry || entry.resetAt < now) {
    hits.set(ip, { count: 1, resetAt: now + WINDOW_MS })
    return false
  }
  entry.count += 1
  return entry.count > MAX_PER_WINDOW
}

function originAllowed(req: VercelRequest): boolean {
  const raw = req.headers?.origin || req.headers?.referer
  const value = Array.isArray(raw) ? raw[0] : raw
  if (!value) return false

  let host: string
  try {
    host = new URL(String(value)).hostname.toLowerCase()
  } catch {
    return false
  }

  if (host === 'localhost' || host === '127.0.0.1') {
    return process.env.NODE_ENV !== 'production'
  }

  const extra = (process.env.ALLOWED_EMAIL_ORIGINS || '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)

  return [...OFFICIAL_DOMAINS, ...extra].some(
    (domain) => host === domain || host.endsWith(`.${domain}`)
  )
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'OPTIONS') return res.status(200).json({})
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido' })

  const apiKey = process.env.BREVO_API_KEY
  if (!apiKey) {
    return res.status(503).json({ success: false, error: 'BREVO_API_KEY não configurada no servidor' })
  }

  if (!originAllowed(req)) {
    return res.status(403).json({ success: false, error: 'Origem não autorizada' })
  }

  const ip = clientIp(req)
  if (rateLimited(ip)) {
    return res.status(429).json({ success: false, error: 'Muitas solicitações. Tente novamente em instantes.' })
  }

  const { toEmail, toName, subject, htmlContent } = req.body || {}

  if (!toEmail || !subject || !htmlContent) {
    return res.status(400).json({ success: false, error: 'Campos obrigatórios: toEmail, subject, htmlContent' })
  }

  if (!EMAIL_RE.test(String(toEmail))) {
    return res.status(400).json({ success: false, error: 'Destinatário inválido' })
  }

  if (String(subject).length > 200 || String(htmlContent).length > 200_000) {
    return res.status(413).json({ success: false, error: 'Conteúdo do e-mail excede o limite' })
  }

  const senderEmail = process.env.BREVO_SENDER_EMAIL || 'contato@tambli.com.br'
  const senderName = process.env.BREVO_SENDER_NAME || 'Tambli'

  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': apiKey,
      },
      body: JSON.stringify({
        sender: { email: senderEmail, name: senderName },
        to: [{ email: String(toEmail), name: toName ? String(toName) : String(toEmail) }],
        subject: String(subject),
        htmlContent: String(htmlContent),
      }),
    })

    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      return res.status(response.status).json({ success: false, error: data?.message || 'Erro Brevo' })
    }

    return res.status(200).json({ success: true, messageId: data?.messageId })
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Erro interno ao enviar e-mail' })
  }
}
