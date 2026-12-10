import { renderTambliMasterEmail } from '../../../../packages/core/src/notifications/masterTemplate'

interface LifecycleCopy {
  subject: (order: string) => string
  statusBadge: string
  categoryLabel: string
  titlePrefix: string
  titleHighlight: string
  subtitle: (name: string, order: string) => string
  ctaLabel: string
}

const STATUS_COPY: Record<string, LifecycleCopy> = {
  paid: {
    subject: (o) => `Pagamento aprovado (${o}) • Tambli`,
    statusBadge: 'APROVADO',
    categoryLabel: 'PAGAMENTO',
    titlePrefix: 'Pagamento ',
    titleHighlight: 'aprovado.',
    subtitle: (n, o) => `Olá, ${n}. Recebemos o pagamento do pedido ${o}.`,
    ctaLabel: 'Acompanhar pedido',
  },
  confirmed: {
    subject: (o) => `Pedido ${o} confirmado • Tambli`,
    statusBadge: 'CONFIRMADO',
    categoryLabel: 'PEDIDO',
    titlePrefix: 'Pedido ',
    titleHighlight: 'confirmado.',
    subtitle: (n, o) => `Olá, ${n}. Seu pedido ${o} já está confirmado.`,
    ctaLabel: 'Ver pedido',
  },
  preparing: {
    subject: (o) => `Pedido ${o} em preparação • Tambli`,
    statusBadge: 'EM PREPARAÇÃO',
    categoryLabel: 'SEPARAÇÃO',
    titlePrefix: 'Estamos preparando ',
    titleHighlight: 'seu pedido.',
    subtitle: (n, o) => `Olá, ${n}. O pedido ${o} está sendo embalado para envio.`,
    ctaLabel: 'Acompanhar pedido',
  },
  invoiced: {
    subject: (o) => `Nota Fiscal do pedido ${o} emitida • Tambli`,
    statusBadge: 'NF-E EMITIDA',
    categoryLabel: 'NOTA FISCAL',
    titlePrefix: 'Sua Nota Fiscal ',
    titleHighlight: 'foi emitida.',
    subtitle: (n, o) => `Olá, ${n}. A NF-e do pedido ${o} já está disponível.`,
    ctaLabel: 'Ver Nota Fiscal',
  },
  shipped: {
    subject: (o) => `Pedido ${o} enviado • Tambli`,
    statusBadge: 'ENVIADO',
    categoryLabel: 'ENVIO E RASTREIO',
    titlePrefix: 'Seu pedido está ',
    titleHighlight: 'a caminho.',
    subtitle: (n, o) => `Olá, ${n}. O pedido ${o} foi despachado com a transportadora.`,
    ctaLabel: 'Rastrear entrega',
  },
  in_transit: {
    subject: (o) => `Pedido ${o} em transporte • Tambli`,
    statusBadge: 'EM TRANSPORTE',
    categoryLabel: 'RASTREAMENTO',
    titlePrefix: 'Sua entrega está ',
    titleHighlight: 'chegando.',
    subtitle: (n, o) => `Olá, ${n}. O pedido ${o} está em rota de entrega.`,
    ctaLabel: 'Acompanhar entrega',
  },
  delivered: {
    subject: (o) => `Pedido ${o} entregue • Tambli`,
    statusBadge: 'ENTREGUE',
    categoryLabel: 'ENTREGA CONCLUÍDA',
    titlePrefix: 'Seu pedido foi ',
    titleHighlight: 'entregue.',
    subtitle: (n, o) => `Olá, ${n}. Confirmamos a entrega do pedido ${o}.`,
    ctaLabel: 'Ver detalhes',
  },
  cancelled: {
    subject: (o) => `Pedido ${o} cancelado • Tambli`,
    statusBadge: 'CANCELADO',
    categoryLabel: 'CANCELAMENTO',
    titlePrefix: 'Pedido ',
    titleHighlight: 'cancelado.',
    subtitle: (n, o) => `Olá, ${n}. O pedido ${o} foi cancelado conforme solicitado.`,
    ctaLabel: 'Ver meus pedidos',
  },
  refunded: {
    subject: (o) => `Reembolso confirmado (${o}) • Tambli`,
    statusBadge: 'REEMBOLSADO',
    categoryLabel: 'REEMBOLSO',
    titlePrefix: 'Reembolso ',
    titleHighlight: 'confirmado.',
    subtitle: (n, o) => `Olá, ${n}. O reembolso do pedido ${o} foi processado.`,
    ctaLabel: 'Ver detalhes',
  },
}

export async function triggerOrderStatusEmail(params: {
  status: string
  customerEmail?: string | null
  customerName?: string | null
  orderNumber?: string | null
  total?: number | null
  trackingCode?: string | null
  carrier?: string | null
}): Promise<void> {
  const email = params.customerEmail?.trim()
  if (!email) return

  const key = String(params.status || '').toLowerCase().trim()
  const copy = STATUS_COPY[key]
  if (!copy) return

  const customerName = params.customerName || 'Cliente Tambli'
  const orderNumber = params.orderNumber || 'Pedido Tambli'
  const amount = typeof params.total === 'number'
    ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(params.total)
    : undefined

  const infoLines: Array<{ label: string; value: string }> = [{ label: 'Pedido', value: orderNumber }]
  if (params.trackingCode) infoLines.push({ label: 'Rastreamento', value: params.trackingCode })
  if (params.carrier) infoLines.push({ label: 'Transportadora', value: params.carrier })

  const subject = copy.subject(orderNumber)
  const htmlContent = renderTambliMasterEmail({
    documentTitle: subject,
    previewText: copy.subtitle(customerName, orderNumber),
    statusBadge: copy.statusBadge,
    categoryLabel: copy.categoryLabel,
    titlePrefix: copy.titlePrefix,
    titleHighlight: copy.titleHighlight,
    subtitle: copy.subtitle(customerName, orderNumber),
    infoMain: amount,
    infoLines,
    ctaLabel: copy.ctaLabel,
    ctaUrl: 'https://tambli.com.br/pedidos',
  })

  try {
    await fetch('/api/notifications/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        toEmail: email,
        toName: customerName,
        subject,
        htmlContent,
      }),
    })
  } catch (err) {
    console.warn('[orderLifecycleEmail] Falha ao disparar e-mail de status:', err)
  }
}
