type VercelRequest = {
  method?: string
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

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'OPTIONS') return res.status(200).json({})
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido' })

  const apiKey = process.env.BREVO_API_KEY
  if (!apiKey) {
    return res.status(503).json({ success: false, error: 'BREVO_API_KEY não configurada no servidor' })
  }

  const { toEmail, toName, subject, htmlContent } = req.body || {}
  if (!toEmail || !subject || !htmlContent) {
    return res.status(400).json({ success: false, error: 'Campos obrigatórios: toEmail, subject, htmlContent' })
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
        to: [{ email: toEmail, name: toName || toEmail }],
        subject,
        htmlContent,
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
