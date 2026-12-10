import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'
import { renderTambliMasterEmail } from '../../packages/core/src/notifications/masterTemplate'

/**
 * Cron de Recuperação de Carrinho Abandonado (1h) — Padrão Mercado Livre → Tambli
 * Protegido por CRON_SECRET. Dispara e-mail oficial Tambli via Brevo.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const cronSecret = process.env.CRON_SECRET
  const authHeader = req.headers.authorization || ''
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY
  const brevoKey = process.env.BREVO_API_KEY || process.env.VITE_BREVO_API_KEY
  const senderEmail = process.env.BREVO_SENDER_EMAIL || 'noreply@tambli.com.br'

  if (!supabaseUrl || !supabaseKey || !brevoKey) {
    return res.status(200).json({ ok: false, skipped: true, reason: 'Missing Supabase or Brevo env vars' })
  }

  const supabase = createClient(supabaseUrl, supabaseKey)
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

  try {
    const { data: pendingOrders, error } = await supabase
      .from('store_orders')
      .select('id, order_number, customer_email, customer_name, total, created_at, notes')
      .in('status', ['pending', 'awaiting_payment'])
      .lte('created_at', oneHourAgo)
      .gte('created_at', twentyFourHoursAgo)
      .limit(25)

    if (error) {
      return res.status(500).json({ ok: false, error: error.message })
    }

    let sent = 0
    for (const order of pendingOrders || []) {
      const email = String(order.customer_email || '').trim()
      if (!email) continue
      if (String(order.notes || '').includes('[ABANDONED_EMAIL_SENT]')) continue

      const customerName = order.customer_name || 'Cliente Tambli'
      const orderNumber = order.order_number || order.id
      const amount = typeof order.total === 'number'
        ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(order.total)
        : undefined

      const subject = `Você esqueceu itens na sua sacola (${orderNumber}) • Tambli`
      const htmlContent = renderTambliMasterEmail({
        documentTitle: subject,
        previewText: 'Seus produtos ainda estão reservados. Conclua sua compra agora.',
        statusBadge: 'CARRINHO RESERVADO',
        categoryLabel: 'CARRINHO ABANDONADO',
        titlePrefix: 'Seus itens ainda ',
        titleHighlight: 'estão esperando.',
        subtitle: `Olá, ${customerName}. Notamos que você não concluiu o pedido ${orderNumber}. Finalize agora com 5% de desconto no Pix.`,
        infoMain: amount,
        infoLines: [{ label: 'Pedido', value: orderNumber }],
        ctaLabel: 'Retomar minha compra',
        ctaUrl: 'https://tambli.com.br/sacola',
      })

      const brevoRes = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'api-key': brevoKey },
        body: JSON.stringify({
          sender: { email: senderEmail, name: 'Tambli' },
          to: [{ email, name: customerName }],
          subject,
          htmlContent,
        }),
      })

      if (brevoRes.ok) {
        sent++
        await supabase
          .from('store_orders')
          .update({ notes: `${order.notes || ''} [ABANDONED_EMAIL_SENT]`.trim() })
          .eq('id', order.id)
      }
    }

    return res.status(200).json({ ok: true, checked: (pendingOrders || []).length, sent })
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message || 'Unexpected error' })
  }
}
