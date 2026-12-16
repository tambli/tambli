/**
 * ============================================================================
 * TAMBLI MARKETPLACE — E-MAILS TRANSACIONAIS OFICIAIS DO VENDEDOR
 * ============================================================================
 * Utiliza 100% o layout mestre oficial (renderTambliMasterEmail) já aprovado
 * no site, adaptado com os 12 eventos essenciais do ciclo de vida do vendedor
 * (padrão Mercado Livre Vendedores): vendas, envio, financeiro, devoluções,
 * mediações, perguntas e aprovação de conta.
 */

import { renderTambliMasterEmail } from './masterTemplate'
import { calculateListingEconomics, type ListingTier } from '../marketplace/sellerEconomics'

export type SellerEmailEventType =
  | 'new_sale'
  | 'label_ready'
  | 'shipping_sla_warning'
  | 'order_delivered'
  | 'payout_released'
  | 'payout_transferred'
  | 'return_opened'
  | 'return_received'
  | 'mediation_opened'
  | 'order_cancelled'
  | 'new_question'
  | 'seller_approved'

export interface SellerEmailPayload {
  event: SellerEmailEventType
  sellerEmail: string
  sellerName: string
  orderNumber?: string
  productTitle?: string
  grossAmount?: number
  netAmount?: number
  commissionAmount?: number
  tier?: ListingTier
  trackingCode?: string
  carrier?: string
  deadlineText?: string
  reason?: string
  questionText?: string
  pixKey?: string
  portalBaseUrl?: string
}

export interface RenderedSellerEmail {
  event: SellerEmailEventType
  toEmail: string
  toName: string
  subject: string
  htmlContent: string
}

const fmtBRL = (value?: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
    : undefined

export const SELLER_EMAIL_CATALOG: Array<{
  event: SellerEmailEventType
  category: 'Vendas & Envio' | 'Financeiro' | 'Devoluções & Mediação' | 'Atendimento & Conta'
  title: string
  description: string
}> = [
  { event: 'new_sale', category: 'Vendas & Envio', title: 'Nova venda realizada', description: 'Envia valor bruto, comissão Tambli, valor líquido e prazo para despacho.' },
  { event: 'label_ready', category: 'Vendas & Envio', title: 'Etiqueta Melhor Envio liberada', description: 'Código de rastreio, transportadora e lembrete de postagem até 17h.' },
  { event: 'shipping_sla_warning', category: 'Vendas & Envio', title: 'Alerta de prazo de envio (SLA)', description: 'Aviso preventivo antes de vencer o prazo para proteger a reputação verde.' },
  { event: 'order_delivered', category: 'Vendas & Envio', title: 'Pedido entregue ao comprador', description: 'Confirma entrega e informa o prazo de liberação do saldo.' },
  { event: 'payout_released', category: 'Financeiro', title: 'Saldo liberado para saque', description: 'Avisa que o valor líquido já está disponível para transferência Pix.' },
  { event: 'payout_transferred', category: 'Financeiro', title: 'Transferência Pix enviada', description: 'Comprovante de repasse enviado para a chave Pix cadastrada.' },
  { event: 'return_opened', category: 'Devoluções & Mediação', title: 'Devolução solicitada', description: 'Motivo informado pelo comprador, valor em retenção e prazo de análise.' },
  { event: 'return_received', category: 'Devoluções & Mediação', title: 'Devolução concluída / reembolso', description: 'Confirmação do encerramento da devolução e ajuste no extrato.' },
  { event: 'mediation_opened', category: 'Devoluções & Mediação', title: 'Mediação / reclamação aberta', description: 'Alerta prioritário com prazo de resposta para evitar impacto na reputação.' },
  { event: 'order_cancelled', category: 'Devoluções & Mediação', title: 'Pedido cancelado', description: 'Informa cancelamento e retorno automático do estoque.' },
  { event: 'new_question', category: 'Atendimento & Conta', title: 'Nova pergunta no anúncio', description: 'Notifica pergunta do comprador com link direto para responder rápido.' },
  { event: 'seller_approved', category: 'Atendimento & Conta', title: 'Conta de vendedor aprovada', description: 'Boas-vindas ao Portal do Vendedor com link para publicar ofertas.' },
]

export function renderSellerEmail(payload: SellerEmailPayload): RenderedSellerEmail {
  const baseUrl = (payload.portalBaseUrl || 'https://marketplace.teknixbrasil.com.br').replace(/\/$/, '')
  const sellerName = payload.sellerName || 'Vendedor Tambli'
  const order = payload.orderNumber || 'Pedido Tambli'

  // Calcula automaticamente comissão e líquido usando as regras dinâmicas do HUB caso não sejam passados
  const econ =
    typeof payload.grossAmount === 'number'
      ? calculateListingEconomics(payload.grossAmount, payload.tier || 'classic')
      : null
  const netVal = typeof payload.netAmount === 'number' ? payload.netAmount : econ?.netSellerAmount
  const commVal = typeof payload.commissionAmount === 'number' ? payload.commissionAmount : econ?.commissionAmount
  const commPct = econ ? Math.round(econ.commissionRate * 100) : undefined

  const infoLines: Array<{ label: string; value: string }> = []
  if (payload.orderNumber) infoLines.push({ label: 'Pedido', value: payload.orderNumber })
  if (payload.productTitle) infoLines.push({ label: 'Produto', value: payload.productTitle })

  let subject = ''
  let statusBadge = ''
  let categoryLabel = ''
  let titlePrefix = ''
  let titleHighlight = ''
  let subtitle = ''
  let infoMain: string | undefined
  let ctaLabel = 'Abrir Portal do Vendedor'
  let ctaUrl = `${baseUrl}/painel`

  switch (payload.event) {
    case 'new_sale':
      subject = `Nova venda realizada (${order}) • Tambli Vendedores`
      statusBadge = 'NOVA VENDA'
      categoryLabel = 'VENDAS MARKETPLACE'
      titlePrefix = 'Você fez uma '
      titleHighlight = 'nova venda.'
      subtitle = `Olá, ${sellerName}. O pedido ${order} foi aprovado e já está pronto para preparação e envio.`
      infoMain = fmtBRL(netVal ?? payload.grossAmount)
      if (typeof payload.grossAmount === 'number') infoLines.push({ label: 'Valor bruto', value: fmtBRL(payload.grossAmount)! })
      if (typeof commVal === 'number') infoLines.push({ label: `Comissão Tambli${commPct ? ` (${commPct}%)` : ''}`, value: `− ${fmtBRL(commVal)}` })
      if (typeof netVal === 'number') infoLines.push({ label: 'Valor líquido a receber', value: fmtBRL(netVal)! })
      if (payload.deadlineText) infoLines.push({ label: 'Prazo de envio', value: payload.deadlineText })
      ctaLabel = 'Preparar pedido'
      ctaUrl = `${baseUrl}/pedidos`
      break

    case 'label_ready':
      subject = `Etiqueta Melhor Envio liberada (${order}) • Tambli Vendedores`
      statusBadge = 'ETIQUETA PRONTA'
      categoryLabel = 'ENVIO E LOGÍSTICA'
      titlePrefix = 'Etiqueta pronta '
      titleHighlight = 'para postagem.'
      subtitle = `Olá, ${sellerName}. A etiqueta do pedido ${order} já pode ser impressa e postada até às 17h.`
      if (payload.carrier) infoLines.push({ label: 'Transportadora', value: payload.carrier })
      if (payload.trackingCode) infoLines.push({ label: 'Rastreamento', value: payload.trackingCode })
      ctaLabel = 'Imprimir etiqueta'
      ctaUrl = `${baseUrl}/envios`
      break

    case 'shipping_sla_warning':
      subject = `Atenção: prazo de envio vencendo (${order}) • Tambli Vendedores`
      statusBadge = 'PRAZO HOJE'
      categoryLabel = 'ALERTA DE SLA'
      titlePrefix = 'Despache hoje para '
      titleHighlight = 'manter reputação.'
      subtitle = `Olá, ${sellerName}. O prazo de postagem do pedido ${order} vence em breve.`
      if (payload.deadlineText) infoLines.push({ label: 'Limite de postagem', value: payload.deadlineText })
      ctaLabel = 'Ver envio urgente'
      ctaUrl = `${baseUrl}/envios`
      break

    case 'order_delivered':
      subject = `Pedido ${order} entregue ao comprador • Tambli Vendedores`
      statusBadge = 'ENTREGUE'
      categoryLabel = 'ENTREGA CONFIRMADA'
      titlePrefix = 'Pedido entregue '
      titleHighlight = 'com sucesso.'
      subtitle = `Olá, ${sellerName}. O comprador recebeu o pedido ${order}. Seu saldo entrará na fila de liberação.`
      infoMain = fmtBRL(netVal)
      if (payload.deadlineText) infoLines.push({ label: 'Previsão de liberação', value: payload.deadlineText })
      ctaLabel = 'Ver próximos pagamentos'
      ctaUrl = `${baseUrl}/financeiro/proximos-pagamentos`
      break

    case 'payout_released':
      subject = `Saldo liberado para saque • Tambli Vendedores`
      statusBadge = 'SALDO LIBERADO'
      categoryLabel = 'FINANCEIRO'
      titlePrefix = 'Seu saldo já está '
      titleHighlight = 'disponível.'
      subtitle = `Olá, ${sellerName}. O valor líquido referente ao pedido ${order} foi liberado para transferência via Pix.`
      infoMain = fmtBRL(netVal ?? payload.grossAmount)
      ctaLabel = 'Transferir via Pix'
      ctaUrl = `${baseUrl}/financeiro/transferencias`
      break

    case 'payout_transferred':
      subject = `Transferência Pix enviada • Tambli Vendedores`
      statusBadge = 'PIX ENVIADO'
      categoryLabel = 'REPASSE CONCLUÍDO'
      titlePrefix = 'Repasse Pix '
      titleHighlight = 'confirmado.'
      subtitle = `Olá, ${sellerName}. Enviamos a transferência solicitada para a sua chave Pix cadastrada.`
      infoMain = fmtBRL(netVal ?? payload.grossAmount)
      if (payload.pixKey) infoLines.push({ label: 'Chave Pix', value: payload.pixKey })
      ctaLabel = 'Ver extrato financeiro'
      ctaUrl = `${baseUrl}/financeiro/extrato`
      break

    case 'return_opened':
      subject = `Devolução solicitada (${order}) • Tambli Vendedores`
      statusBadge = 'DEVOLUÇÃO ABERTA'
      categoryLabel = 'DEVOLUÇÕES'
      titlePrefix = 'Nova solicitação '
      titleHighlight = 'de devolução.'
      subtitle = `Olá, ${sellerName}. O comprador solicitou devolução no pedido ${order}. O valor fica retido temporariamente até a conclusão.`
      infoMain = fmtBRL(payload.grossAmount)
      if (payload.reason) infoLines.push({ label: 'Motivo informado', value: payload.reason })
      if (payload.deadlineText) infoLines.push({ label: 'Prazo de resposta', value: payload.deadlineText })
      ctaLabel = 'Analisar devolução'
      ctaUrl = `${baseUrl}/devolucoes`
      break

    case 'return_received':
      subject = `Devolução concluída (${order}) • Tambli Vendedores`
      statusBadge = 'DEVOLUÇÃO CONCLUÍDA'
      categoryLabel = 'DEVOLUÇÕES'
      titlePrefix = 'Devolução '
      titleHighlight = 'finalizada.'
      subtitle = `Olá, ${sellerName}. A devolução do pedido ${order} foi encerrada e o extrato financeiro foi atualizado.`
      infoMain = fmtBRL(payload.grossAmount)
      ctaLabel = 'Ver detalhes'
      ctaUrl = `${baseUrl}/devolucoes`
      break

    case 'mediation_opened':
      subject = `Mediação aberta no pedido ${order} • Tambli Vendedores`
      statusBadge = 'MEDIAÇÃO'
      categoryLabel = 'ATENDIMENTO PRIORITÁRIO'
      titlePrefix = 'Mediação aberta '
      titleHighlight = 'no pedido.'
      subtitle = `Olá, ${sellerName}. Responda rapidamente no Portal do Vendedor para resolver o caso e proteger sua reputação.`
      if (payload.reason) infoLines.push({ label: 'Motivo', value: payload.reason })
      if (payload.deadlineText) infoLines.push({ label: 'Responder até', value: payload.deadlineText })
      ctaLabel = 'Responder mediação'
      ctaUrl = `${baseUrl}/devolucoes`
      break

    case 'order_cancelled':
      subject = `Pedido ${order} cancelado • Tambli Vendedores`
      statusBadge = 'CANCELADO'
      categoryLabel = 'CANCELAMENTO'
      titlePrefix = 'Pedido '
      titleHighlight = 'cancelado.'
      subtitle = `Olá, ${sellerName}. O pedido ${order} foi cancelado e o estoque foi estornado automaticamente.`
      if (payload.reason) infoLines.push({ label: 'Motivo', value: payload.reason })
      ctaLabel = 'Ver pedidos'
      ctaUrl = `${baseUrl}/pedidos`
      break

    case 'new_question':
      subject = `Nova pergunta no seu anúncio • Tambli Vendedores`
      statusBadge = 'NOVA PERGUNTA'
      categoryLabel = 'PERGUNTAS'
      titlePrefix = 'Um comprador fez '
      titleHighlight = 'uma pergunta.'
      subtitle = `Olá, ${sellerName}. Responder rápido aumenta em até 3x a chance de conversão.`
      if (payload.questionText) infoLines.push({ label: 'Pergunta', value: payload.questionText })
      ctaLabel = 'Responder agora'
      ctaUrl = `${baseUrl}/perguntas`
      break

    case 'seller_approved':
      subject = `Sua loja foi aprovada na Tambli! • Tambli Vendedores`
      statusBadge = 'LOJA ATIVA'
      categoryLabel = 'BOAS-VINDAS'
      titlePrefix = 'Sua loja está '
      titleHighlight = 'aprovada.'
      subtitle = `Olá, ${sellerName}. Seu cadastro no Marketplace Tambli foi aprovado. Você já pode conectar seu Mercado Pago e anunciar no Catálogo Mestre.`
      ctaLabel = 'Acessar Portal do Vendedor'
      ctaUrl = `${baseUrl}/painel`
      break
  }

  const htmlContent = renderTambliMasterEmail({
    documentTitle: subject,
    previewText: subtitle,
    statusBadge,
    categoryLabel,
    titlePrefix,
    titleHighlight,
    subtitle,
    infoMain,
    infoLines,
    ctaLabel,
    ctaUrl,
  })

  return {
    event: payload.event,
    toEmail: payload.sellerEmail.trim(),
    toName: sellerName,
    subject,
    htmlContent,
  }
}

export async function triggerSellerEmail(payload: SellerEmailPayload): Promise<{ ok: boolean; error?: string }> {
  const email = payload.sellerEmail?.trim()
  if (!email) return { ok: false, error: 'E-mail do vendedor não informado.' }

  const rendered = renderSellerEmail(payload)
  try {
    const res = await fetch('/api/notifications/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        toEmail: rendered.toEmail,
        toName: rendered.toName,
        subject: rendered.subject,
        htmlContent: rendered.htmlContent,
      }),
    })
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` }
    }
    return { ok: true }
  } catch (err) {
    console.warn('[sellerEmails] Falha ao disparar e-mail do vendedor:', err)
    return { ok: false, error: err instanceof Error ? err.message : 'Erro de rede' }
  }
}
