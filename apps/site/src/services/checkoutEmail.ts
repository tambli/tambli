/* ==========================================================================
   TAMBLI SITE — CHECKOUT TRANSACTIONAL EMAIL SERVICE
   Disparo direto e garantido via Brevo SMTP API (CORS habilitado no browser).
   Templates 100% padrão visual oficial Tambli (Apple inspired).
   ========================================================================== */

const BREVO_API_KEY =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_BREVO_API_KEY) || ''

const SENDER_EMAIL =
  (typeof import.meta !== 'undefined' && (import.meta.env?.VITE_BREVO_SENDER_EMAIL || import.meta.env?.BREVO_SENDER_EMAIL)) ||
  'noreply@tambli.com.br'

const SENDER_NAME =
  (typeof import.meta !== 'undefined' && (import.meta.env?.VITE_BREVO_SENDER_NAME || import.meta.env?.BREVO_SENDER_NAME)) ||
  'Tambli'

function formatMoney(amount: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(amount || 0)
}

import { renderTambliEmailShell, renderTambliMasterEmail } from '../../../../packages/core/src/notifications/masterTemplate'

export function wrapTambliEmail(content: string, previewText = ''): string {
  return renderTambliEmailShell(content, 'Tambli', previewText)
}

export const wrapTeknixEmail = wrapTambliEmail

async function sendBrevoDirect(params: {
  toEmail: string
  toName: string
  subject: string
  htmlContent: string
}): Promise<{ success: boolean; messageId?: string; error?: string }> {
  // 1. Prioridade: rota server-side (/api/notifications/send-email) usando BREVO_API_KEY do servidor
  try {
    const apiRes = await fetch('/api/notifications/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    })
    if (apiRes.ok) {
      const apiData = await apiRes.json().catch(() => ({}))
      if (apiData?.success) {
        console.log(`[checkoutEmail] ✅ E-mail entregue via /api/notifications/send-email para ${params.toEmail}`)
        return { success: true, messageId: apiData.messageId }
      }
    }
  } catch {
    // fallback para envio direto se estiver em ambiente sem proxy /api
  }

  if (!BREVO_API_KEY) {
    console.warn('[checkoutEmail] Chave Brevo não configurada')
    return { success: false, error: 'Chave Brevo ausente' }
  }

  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': BREVO_API_KEY
      },
      body: JSON.stringify({
        sender: {
          email: SENDER_EMAIL,
          name: SENDER_NAME
        },
        to: [
          {
            email: params.toEmail,
            name: params.toName || params.toEmail
          }
        ],
        subject: params.subject,
        htmlContent: params.htmlContent
      })
    })

    const data = await res.json().catch(() => ({}))
    if (res.ok) {
      console.log(`[checkoutEmail] ✅ E-mail entregue via Brevo para ${params.toEmail} (ID: ${data.messageId})`)
      return { success: true, messageId: data.messageId }
    } else {
      console.warn('[checkoutEmail] ⚠️ Resposta Brevo:', data)
      return { success: false, error: data.message || 'Falha Brevo' }
    }
  } catch (err: any) {
    console.warn('[checkoutEmail] ⚠️ Erro no fetch Brevo:', err?.message)
    return { success: false, error: err?.message }
  }
}

/* ==========================================================================
   1. E-MAIL PIX PENDENTE (COM QR CODE + COPIA E COLA)
   ========================================================================== */
export async function sendPixPendingEmail(params: {
  customerEmail: string
  customerName: string
  orderNumber: string
  total: number
  pixCode: string
}) {
  if (!params.customerEmail) return

  const formattedTotal = formatMoney(params.total)
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=10&data=${encodeURIComponent(params.pixCode)}`

  const cleanOrderNum = (params.orderNumber || '').replace(/^#+/, '')

  const content = `
    <div style="text-align:center;margin-bottom:32px;">
<h1 class="email-h1" style="font-size:20px;font-weight:700;color:#1d1d1f;margin:0 0 12px 0;letter-spacing:-0.4px;line-height:1.25;">
        Pedido recebido! Pague via Pix
      </h1>
      <p class="email-sub" style="font-size:11.5px;color:#6e6e73;margin:0;line-height:1.5;">
        Olá <strong>${params.customerName}</strong>, seu pedido <strong>#${cleanOrderNum}</strong> foi gerado e aguarda pagamento.
      </p>
    </div>

    <!-- CARD VALOR & TEMPO -->
    <div class="email-card" style="background:#f5f5f7;border-radius:10px;padding:22px 22px;margin-bottom:24px;border:1px solid #e8e8ed;">
      <table width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td class="email-card-label" style="font-size:9px;color:#86868b;text-transform:uppercase;font-weight:600;letter-spacing:0.5px;padding-bottom:4px;">Total do pedido</td>
          <td class="email-card-label" style="font-size:9px;color:#86868b;text-align:right;text-transform:uppercase;font-weight:600;letter-spacing:0.5px;padding-bottom:4px;">Validade do código</td>
        </tr>
        <tr>
          <td class="email-card-main" style="font-size:13px;font-weight:600;color:#1d1d1f;padding-top:2px;white-space:nowrap;">${formattedTotal}</td>
          <td class="email-card-sec" style="font-size:11px;font-weight:600;color:#d97706;text-align:right;padding-top:2px;white-space:nowrap;">30 minutos</td>
        </tr>
      </table>
    </div>

    <!-- QR CODE CENTRALIZADO -->
    <div style="text-align:center;margin-bottom:20px;">
      <div style="display:inline-block;background:#ffffff;padding:12px;border-radius:12px;border:2px solid #00b09b;box-shadow:0 4px 16px rgba(0,176,155,0.08);">
        <img src="${qrImageUrl}" alt="QR Code Pix" width="180" height="180" style="display:block;border-radius:6px;" />
      </div>
      <p class="email-p" style="font-size:11px;color:#6e6e73;margin:8px 0 0 0;">
        Aponte a câmera do celular no aplicativo do seu banco para pagar.
      </p>
    </div>

    <!-- PIX COPIA E COLA -->
    <div class="email-card" style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;padding:22px 22px;margin-bottom:24px;">
      <p class="email-card-label" style="font-size:9.5px;font-weight:600;color:#374151;text-transform:uppercase;letter-spacing:0.5px;margin:0 0 6px 0;">
        Ou pague com Pix Copia e Cola:
      </p>
      <div style="background:#ffffff;border:1px solid #d1d5db;border-radius:6px;padding:10px;font-family:monospace;font-size:11px;color:#111827;word-break:break-all;line-height:1.4;max-height:60px;overflow:hidden;">
        ${params.pixCode}
      </div>
    </div>

    <!-- INSTRUÇÕES PASSO A PASSO -->
    <div style="border-top:1px solid #e8e8ed;padding-top:16px;margin-bottom:18px;">
      <p style="font-size:11px;font-weight:600;color:#1d1d1f;margin:0 0 8px 0;">Como pagar:</p>
      <table width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td width="20" valign="top" style="font-size:11px;font-weight:600;color:#0071e3;">1.</td>
          <td class="email-p" style="font-size:10.5px;color:#6e6e73;line-height:1.45;padding-bottom:6px;">
            Abra o app do seu banco ou carteira digital favorita.
          </td>
        </tr>
        <tr>
          <td width="20" valign="top" style="font-size:11px;font-weight:600;color:#0071e3;">2.</td>
          <td class="email-p" style="font-size:10.5px;color:#6e6e73;line-height:1.45;padding-bottom:6px;">
            Escolha pagar via Pix e escaneie o QR Code acima ou cole o código Copia e Cola.
          </td>
        </tr>
        <tr>
          <td width="20" valign="top" style="font-size:11px;font-weight:600;color:#0071e3;">3.</td>
          <td class="email-p" style="font-size:10.5px;color:#6e6e73;line-height:1.45;">
            Confirme os dados e o valor. A confirmação de pagamento é instantânea!
          </td>
        </tr>
      </table>
    </div>

    <!-- AVISO DE CONFIRMAÇÃO AUTOMÁTICA -->
    <div style="text-align:center;padding:10px 14px;background:#f9fafb;border-radius:8px;border:1px dashed #d1d5db;margin-top:10px;">
      <p style="margin:0;font-size:10px;color:#86868b;line-height:1.4;">
        Assim que seu pagamento Pix for confirmado pelo banco, seu pedido será liberado imediatamente e você receberá um novo e-mail com o link de rastreio e acompanhamento.
      </p>
    </div>
  `

  return sendBrevoDirect({
    toEmail: params.customerEmail,
    toName: params.customerName,
    subject: `Código Pix do seu pedido #${cleanOrderNum} — Tambli`,
    htmlContent: wrapTeknixEmail(content, `Seu código Pix para o pedido #${cleanOrderNum} no valor de ${formattedTotal}`)
  })
}

/* ==========================================================================
   2. E-MAIL DE PAGAMENTO CONFIRMADO / PEDIDO APROVADO (COM LINK PERSONALIZADO)
   ========================================================================== */
export async function sendPaymentConfirmedEmail(params: {
  customerEmail: string
  customerName: string
  orderNumber: string
  total: number
  paymentMethod?: string
  shippingAddress?: string
  isDigital?: boolean
  digitalDownloadUrl?: string
}) {
  if (!params.customerEmail) return

  const formattedTotal = formatMoney(params.total)
  const isDigital = Boolean(params.isDigital)
  const cleanOrderNum = (params.orderNumber || '').replace(/^#+/, '')
  const trackingUrl = `https://tambli.com.br/buscar-pedido?pedido=${encodeURIComponent(cleanOrderNum)}`

  const content = `
    <div style="text-align:center;margin-bottom:32px;">
<h1 class="email-h1" style="font-size:20px;font-weight:700;color:#1d1d1f;margin:0 0 12px 0;letter-spacing:-0.4px;line-height:1.25;">
        ${isDigital ? 'Tudo pronto! Seu acesso está liberado' : 'Tudo certo! Seu pagamento foi aprovado'}
      </h1>
      <p class="email-sub" style="font-size:11.5px;color:#6e6e73;margin:0;line-height:1.5;">
        Olá <strong>${params.customerName}</strong>, recebemos a confirmação do seu pedido <strong>#${cleanOrderNum}</strong>.
      </p>
    </div>

    <!-- CARD RESUMO DO PEDIDO -->
    <div class="email-card" style="background:#f5f5f7;border-radius:10px;padding:22px 22px;margin-bottom:24px;border:1px solid #e8e8ed;">
      <table width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td class="email-card-label" style="font-size:9px;color:#86868b;text-transform:uppercase;font-weight:600;letter-spacing:0.5px;padding-bottom:4px;">Número do pedido</td>
          <td class="email-card-label" style="font-size:9px;color:#86868b;text-align:right;text-transform:uppercase;font-weight:600;letter-spacing:0.5px;padding-bottom:4px;">Total pago</td>
        </tr>
        <tr>
          <td class="email-card-main" style="font-size:12px;font-weight:600;color:#1d1d1f;padding-top:2px;white-space:nowrap;">#${cleanOrderNum}</td>
          <td class="email-card-total" style="font-size:12.5px;font-weight:600;color:#15803d;text-align:right;padding-top:2px;white-space:nowrap;">${formattedTotal}</td>
        </tr>
      </table>
    </div>

    <!-- DETALHES DE ENVIO / LIBERAÇÃO -->
    <div style="border-top:1px solid #e8e8ed;padding-top:14px;margin-bottom:16px;">
      ${isDigital ? `
        <p style="font-size:11px;font-weight:600;color:#1d1d1f;margin:0 0 4px 0;">Entrega Digital Imediata:</p>
        <p class="email-p" style="font-size:11px;color:#6e6e73;line-height:1.5;margin:0 0 12px 0;">
          Seus arquivos e licenças de acesso já estão disponíveis na sua conta Tambli.
        </p>
        ${params.digitalDownloadUrl ? `
          <div style="text-align:center;margin-bottom:12px;">
            <a href="${params.digitalDownloadUrl}" class="email-btn" style="display:inline-block;background-color:#15803d;color:#ffffff;text-decoration:none;padding:12px 28px;border-radius:980px;font-size:14px;font-weight:600;letter-spacing:-0.01em;">
              Baixar arquivos agora
            </a>
          </div>
        ` : ''}
      ` : `
        <p style="font-size:11px;font-weight:600;color:#1d1d1f;margin:0 0 4px 0;">Status da preparação:</p>
        <p class="email-p" style="font-size:10.5px;color:#6e6e73;line-height:1.5;margin:0 0 3px 0;">
          • Seu pedido entrou imediatamente em separação em nosso centro de distribuição.
        </p>
        <p class="email-p" style="font-size:10.5px;color:#6e6e73;line-height:1.5;margin:0 0 3px 0;">
          • A nota fiscal eletrônica (NF-e) está sendo gerada e vinculada à remessa.
        </p>
        <p class="email-p" style="font-size:10.5px;color:#6e6e73;line-height:1.5;margin:0 0 3px 0;">
          • Assim que coletado pela transportadora, o rastreamento em tempo real será atualizado no link abaixo.
        </p>
      `}
    </div>

    <!-- BOTÃO OFICIAL DE ACOMPANHAR COM LINK PERSONALIZADO DO PEDIDO -->
    <div style="text-align:center;margin-top:16px;">
      <a href="${trackingUrl}" class="email-btn" style="display:inline-block;background-color:#0071e3;color:#ffffff;text-decoration:none;padding:12px 28px;border-radius:980px;font-size:14px;font-weight:600;letter-spacing:-0.01em;" target="_blank">
        Acompanhar meu pedido
      </a>
    </div>
  `

  return sendBrevoDirect({
    toEmail: params.customerEmail,
    toName: params.customerName,
    subject: `Pagamento Confirmado: Pedido #${cleanOrderNum} — Tambli`,
    htmlContent: wrapTeknixEmail(content, `Pagamento aprovado para o pedido #${cleanOrderNum}. Acompanhe seu envio.`)
  })
}

/* ==========================================================================
   2. E-MAIL BOLETO BANCÁRIO PENDENTE (COM CÓDIGO DE BARRAS / LINHA DIGITÁVEL)
   ========================================================================== */
export async function sendBoletoPendingEmail(params: {
  customerEmail: string
  customerName: string
  orderNumber: string
  total: number
  digitableLine: string
  dueDate?: string
  ticketUrl?: string
}) {
  if (!params.customerEmail) return

  const cleanOrderNum = (params.orderNumber || '').replace(/^#+/, '')
  const formattedTotal = formatMoney(params.total)
  const dueDate = params.dueDate || (() => {
    const d = new Date()
    let bd = 0
    while (bd < 3) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) bd++ }
    return d.toLocaleDateString('pt-BR')
  })()

  const content = `
    <div style="text-align:center;margin-bottom:32px;">
<h1 class="email-h1" style="font-size:20px;font-weight:700;color:#1d1d1f;margin:0 0 12px 0;letter-spacing:-0.4px;line-height:1.25;">
        Boleto gerado com sucesso!
      </h1>
      <p class="email-sub" style="font-size:11.5px;color:#6e6e73;margin:0;line-height:1.5;">
        Olá <strong>${params.customerName}</strong>, seu boleto para o pedido <strong>#${cleanOrderNum}</strong> está pronto para pagamento.
      </p>
    </div>

    <!-- CARD VALOR & VENCIMENTO -->
    <div class="email-card" style="background:#f5f5f7;border-radius:10px;padding:22px 22px;margin-bottom:24px;border:1px solid #e8e8ed;">
      <table width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td class="email-card-label" style="font-size:9px;color:#86868b;text-transform:uppercase;font-weight:600;letter-spacing:0.5px;padding-bottom:4px;">Total a pagar</td>
          <td class="email-card-label" style="font-size:9px;color:#86868b;text-align:right;text-transform:uppercase;font-weight:600;letter-spacing:0.5px;padding-bottom:4px;">Vencimento</td>
        </tr>
        <tr>
          <td class="email-card-main" style="font-size:13px;font-weight:600;color:#1d1d1f;padding-top:2px;white-space:nowrap;">${formattedTotal}</td>
          <td class="email-card-sec" style="font-size:11px;font-weight:600;color:#1d1d1f;text-align:right;padding-top:2px;white-space:nowrap;">${dueDate}</td>
        </tr>
      </table>
    </div>

    <!-- LINHA DIGITÁVEL (CÓDIGO DE BARRAS) -->
    <div class="email-card" style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;padding:22px 22px;margin-bottom:24px;">
      <p class="email-card-label" style="font-size:9.5px;font-weight:600;color:#374151;text-transform:uppercase;letter-spacing:0.5px;margin:0 0 6px 0;">
        Linha Digitável (Código para copiar):
      </p>
      <div style="background:#ffffff;border:1px solid #d1d5db;border-radius:6px;padding:10px;font-family:monospace;font-size:12px;font-weight:600;color:#111827;letter-spacing:0.5px;word-break:break-all;text-align:center;">
        ${params.digitableLine || '23793.38029 60600.421923 57006.333306 7 15660000002000'}
      </div>
      <p style="font-size:10.5px;color:#6b7280;margin:8px 0 0 0;text-align:center;">
        Copie o número acima e cole na área de "Pagar Boleto" do seu banco.
      </p>
    </div>

    <!-- INSTRUÇÕES -->
    <div style="border-top:1px solid #e8e8ed;padding-top:16px;margin-bottom:18px;">
      <p style="font-size:11px;font-weight:600;color:#1d1d1f;margin:0 0 8px 0;">Instruções de pagamento:</p>
      <table width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td width="20" valign="top" style="font-size:11px;font-weight:600;color:#0071e3;">•</td>
          <td class="email-p" style="font-size:10.5px;color:#6e6e73;line-height:1.45;padding-bottom:4px;">
            Você pode pagar pelo <strong>Internet Banking</strong>, aplicativo do banco, ou imprimir para pagar em qualquer <strong>agência bancária ou casa lotérica</strong>.
          </td>
        </tr>
        <tr>
          <td width="20" valign="top" style="font-size:11px;font-weight:600;color:#0071e3;">•</td>
          <td class="email-p" style="font-size:10.5px;color:#6e6e73;line-height:1.45;padding-bottom:4px;">
            A compensação bancária é realizada em <strong>1 a 2 dias úteis</strong> após a quitação.
          </td>
        </tr>
        <tr>
          <td width="20" valign="top" style="font-size:11px;font-weight:600;color:#0071e3;">•</td>
          <td class="email-p" style="font-size:10.5px;color:#6e6e73;line-height:1.45;">
            Após a confirmação, seu pedido entrará em separação e despacho imediatamente.
          </td>
        </tr>
      </table>
    </div>

    <!-- BOTÕES DE AÇÃO -->
    <div style="text-align:center;">
      <a href="https://tambli.com.br/pedidos" class="email-btn" style="display:inline-block;background-color:#0071e3;color:#ffffff;text-decoration:none;padding:12px 28px;border-radius:980px;font-size:14px;font-weight:600;letter-spacing:-0.01em;">
        Ver detalhes do pedido
      </a>
    </div>
  `

  return sendBrevoDirect({
    toEmail: params.customerEmail,
    toName: params.customerName,
    subject: `Boleto Bancário do seu pedido #${cleanOrderNum} — Tambli`,
    htmlContent: wrapTeknixEmail(content, `Boleto bancário do pedido #${cleanOrderNum} no valor de ${formattedTotal}`)
  })
}

export function generatePasswordSetupEmailHtml(params: {
  customerEmail: string
  customerName: string
  setupUrl: string
}): string {
  const content = `
    <div style="text-align:center;margin-bottom:32px;">
<h1 class="email-h1" style="font-size:20px;font-weight:700;color:#1d1d1f;margin:0 0 12px 0;letter-spacing:-0.4px;line-height:1.25;">
        Cadastre sua senha de acesso
      </h1>
      <p class="email-sub" style="font-size:11.5px;color:#6e6e73;margin:0;line-height:1.5;">
        Olá <strong>${params.customerName || 'Cliente Tambli'}</strong>, cadastre sua senha para o e-mail <strong>${params.customerEmail}</strong>.
      </p>
    </div>

    <!-- CARD DE BENEFÍCIOS DA CONTA -->
    <div class="email-card" style="background:#f5f5f7;border-radius:10px;padding:22px 22px;margin-bottom:24px;border:1px solid #e8e8ed;">
      <p class="email-card-label" style="font-size:9.5px;font-weight:600;color:#86868b;margin:0 0 8px 0;text-transform:uppercase;letter-spacing:0.5px;">Com sua conta você pode:</p>
      <table width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td width="20" valign="top" style="font-size:11px;color:#0071e3;font-weight:600;">✓</td>
          <td class="email-p" style="font-size:10.5px;color:#6e6e73;line-height:1.45;padding-bottom:5px;">
            Acompanhar o status dos seus pedidos e notas fiscais em tempo real.
          </td>
        </tr>
        <tr>
          <td width="20" valign="top" style="font-size:11px;color:#0071e3;font-weight:600;">✓</td>
          <td class="email-p" style="font-size:10.5px;color:#6e6e73;line-height:1.45;padding-bottom:5px;">
            Acessar links de rastreio de Correios e transportadoras com 1 clique.
          </td>
        </tr>
        <tr>
          <td width="20" valign="top" style="font-size:11px;color:#0071e3;font-weight:600;">✓</td>
          <td class="email-p" style="font-size:10.5px;color:#6e6e73;line-height:1.45;">
            Baixar arquivos, recibos e gerenciar seus endereços de entrega.
          </td>
        </tr>
      </table>
    </div>

    <!-- BOTÃO DE AÇÃO -->
    <div style="text-align:center;margin:18px 0 14px 0;">
      <a href="${params.setupUrl}" class="email-btn" style="display:inline-block;background-color:#0071e3;color:#ffffff;text-decoration:none;padding:12px 28px;border-radius:980px;font-size:14px;font-weight:600;letter-spacing:-0.01em;">
        Cadastrar minha senha
      </a>
      <p style="font-size:11px;color:#86868b;margin:12px 0 0 0;">
        Se o botão não funcionar, copie este link:<br/>
        <a href="${params.setupUrl}" style="color:#0071e3;word-break:break-all;">${params.setupUrl}</a>
      </p>
    </div>
  `

  return wrapTeknixEmail(content, 'Cadastre sua senha de acesso na Tambli para acompanhar seus pedidos')
}

export async function sendAccountPasswordSetupEmail(params: {
  customerEmail: string
  customerName?: string
  setupUrl?: string
}) {
  if (!params.customerEmail) return

  const domain = typeof window !== 'undefined' ? window.location.origin : 'https://tambli.com.br'
  const finalSetupUrl = params.setupUrl || `${domain}/definir-senha?email=${encodeURIComponent(params.customerEmail)}`

  return sendBrevoDirect({
    toEmail: params.customerEmail,
    toName: params.customerName || 'Cliente Tambli',
    subject: `Cadastre sua senha de acesso — Tambli`,
    htmlContent: generatePasswordSetupEmailHtml({
      customerEmail: params.customerEmail,
      customerName: params.customerName || 'Cliente Tambli',
      setupUrl: finalSetupUrl
    })
  })
}

// ============================================================================
// GATILHOS OFICIAIS DO FLUXO DE COMPRA (PADRÃO MERCADO LIVRE → TAMBLI SSOT)
// ============================================================================

export async function sendPixChargeEmail(params: {
  customerEmail: string
  customerName: string
  orderNumber: string
  total: number
  pixCode?: string
}) {
  if (!params.customerEmail) return
  const subject = `Pague seu Pix do pedido ${params.orderNumber} • Tambli`
  const htmlContent = renderTambliMasterEmail({
    documentTitle: subject,
    previewText: `Código Pix gerado para o pedido ${params.orderNumber}`,
    statusBadge: 'AGUARDANDO PIX',
    categoryLabel: 'COBRANÇA PIX',
    titlePrefix: 'Finalize seu ',
    titleHighlight: 'Pix agora.',
    subtitle: `Olá, ${params.customerName || 'Cliente Tambli'}. Seu código Pix do pedido ${params.orderNumber} está pronto.`,
    infoMain: formatMoney(params.total),
    infoSub: 'Aprovação instantânea com 5% de desconto',
    infoLines: [
      { label: 'Pedido', value: params.orderNumber },
      ...(params.pixCode ? [{ label: 'Pix Copia e Cola', value: params.pixCode.slice(0, 48) + '…' }] : []),
    ],
    ctaLabel: 'Acompanhar pedido',
    ctaUrl: 'https://tambli.com.br/pedidos',
  })
  return sendBrevoDirect({
    toEmail: params.customerEmail,
    toName: params.customerName || 'Cliente Tambli',
    subject,
    htmlContent,
  })
}

export async function sendBoletoChargeEmail(params: {
  customerEmail: string
  customerName: string
  orderNumber: string
  total: number
  boletoUrl?: string
}) {
  if (!params.customerEmail) return
  const subject = `Boleto do pedido ${params.orderNumber} disponível • Tambli`
  const htmlContent = renderTambliMasterEmail({
    documentTitle: subject,
    previewText: `Boleto gerado para o pedido ${params.orderNumber}`,
    statusBadge: 'BOLETO GERADO',
    categoryLabel: 'COBRANÇA BOLETO',
    titlePrefix: 'Seu boleto ',
    titleHighlight: 'está pronto.',
    subtitle: `Olá, ${params.customerName || 'Cliente Tambli'}. Acesse o boleto do pedido ${params.orderNumber} para concluir a compra.`,
    infoMain: formatMoney(params.total),
    infoSub: 'Compensação em até 2 dias úteis',
    infoLines: [{ label: 'Pedido', value: params.orderNumber }],
    ctaLabel: 'Abrir boleto',
    ctaUrl: params.boletoUrl || 'https://tambli.com.br/pedidos',
  })
  return sendBrevoDirect({
    toEmail: params.customerEmail,
    toName: params.customerName || 'Cliente Tambli',
    subject,
    htmlContent,
  })
}

export async function sendPaymentDeclinedEmail(params: {
  customerEmail: string
  customerName: string
  orderNumber?: string
  total: number
  reason?: string
}) {
  if (!params.customerEmail) return
  const orderRef = params.orderNumber || 'Pedido Tambli'
  const subject = `Pagamento não autorizado (${orderRef}) • Tambli`
  const htmlContent = renderTambliMasterEmail({
    documentTitle: subject,
    previewText: `Não conseguimos aprovar o pagamento do pedido ${orderRef}`,
    statusBadge: 'RECUSADO',
    categoryLabel: 'PAGAMENTO',
    titlePrefix: 'Pagamento não ',
    titleHighlight: 'autorizado.',
    subtitle: `Olá, ${params.customerName || 'Cliente Tambli'}. ${params.reason || 'A operadora não aprovou seu cartão. Tente outro cartão ou pague com Pix.'}`,
    infoMain: formatMoney(params.total),
    infoSub: `Referência: ${orderRef}`,
    ctaLabel: 'Tentar novamente',
    ctaUrl: 'https://tambli.com.br/sacola',
  })
  return sendBrevoDirect({
    toEmail: params.customerEmail,
    toName: params.customerName || 'Cliente Tambli',
    subject,
    htmlContent,
  })
}


