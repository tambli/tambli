import { requireStaffAuth } from '../_auth'

type VercelRequest = {
  method?: string
  headers?: Record<string, string | string[] | undefined>
  body?: {
    action?: 'create_pix' | 'check_status' | 'test_connection'
    amount?: number
    description?: string
    payerEmail?: string
    payerName?: string
    payerCpf?: string
    externalReference?: string
    paymentId?: string | number
  }
}

type VercelResponse = {
  status(code: number): VercelResponse
  json(body: unknown): VercelResponse
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'OPTIONS') return res.status(200).json({})
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido' })

  // Este endpoint cria cobranças Pix e consulta pagamentos com o token da loja.
  // Sem sessão de equipe interna ele permitiria gerar cobranças e enumerar
  // pagamentos de terceiros em nome da Tambli.
  const staff = await requireStaffAuth(req, res)
  if (!staff) return res

  const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN
  if (!accessToken) {
    return res.status(503).json({ success: false, error: 'MERCADOPAGO_ACCESS_TOKEN não configurado no servidor' })
  }

  const { action = 'create_pix', amount, description, payerEmail, payerName, payerCpf, externalReference, paymentId } = req.body || {}

  try {
    if (action === 'test_connection') {
      const r = await fetch('https://api.mercadopago.com/v1/payment_methods', {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!r.ok) {
        const err = await r.json().catch(() => ({}))
        return res.status(r.status).json({ success: false, error: err?.message || 'Token Mercado Pago inválido' })
      }
      return res.status(200).json({ success: true, status: 'connected', mode: accessToken.startsWith('TEST-') ? 'sandbox' : 'production' })
    }

    if (action === 'check_status') {
      if (!paymentId) return res.status(400).json({ success: false, error: 'paymentId obrigatório' })
      const r = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(String(paymentId))}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      const data = await r.json().catch(() => ({}))
      if (!r.ok) return res.status(r.status).json({ success: false, error: data?.message || 'Erro ao consultar pagamento' })
      return res.status(200).json({ success: true, id: data.id, status: data.status, status_detail: data.status_detail })
    }

    // create_pix
    const numericAmount = Number(amount)
    if (!numericAmount || numericAmount <= 0) {
      return res.status(400).json({ success: false, error: 'Valor inválido para pagamento Pix' })
    }

    const cleanCpf = String(payerCpf || '').replace(/\D/g, '')
    const [firstName, ...restName] = String(payerName || 'Cliente Tambli').trim().split(/\s+/)
    const lastName = restName.join(' ') || 'Tambli'

    const payload: Record<string, unknown> = {
      transaction_amount: Number(numericAmount.toFixed(2)),
      description: description || 'Pedido Tambli',
      payment_method_id: 'pix',
      external_reference: externalReference || `tambli-${Date.now()}`,
      payer: {
        email: payerEmail || 'cliente@tambli.com.br',
        first_name: firstName,
        last_name: lastName,
        ...(cleanCpf.length === 11 ? { identification: { type: 'CPF', number: cleanCpf } } : {}),
      },
    }

    const r = await fetch('https://api.mercadopago.com/v1/payments', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': `tambli-pix-${externalReference || Date.now()}`,
      },
      body: JSON.stringify(payload),
    })

    const data = await r.json().catch(() => ({}))
    if (!r.ok) {
      return res.status(r.status).json({ success: false, error: data?.message || 'Erro ao criar Pix no Mercado Pago', details: data?.cause })
    }

    const tx = data?.point_of_interaction?.transaction_data || {}
    return res.status(200).json({
      success: true,
      paymentId: data.id,
      status: data.status,
      qrCode: tx.qr_code || '',
      qrCodeBase64: tx.qr_code_base64 || '',
      ticketUrl: tx.ticket_url || '',
    })
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Erro interno Mercado Pago' })
  }
}
