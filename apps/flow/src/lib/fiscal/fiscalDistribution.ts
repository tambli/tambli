/**
 * ============================================================================
 * TAMBLI FISCAL DISTRIBUTION ENGINE — MERCADO LIVRE, SITE (BREVO) & CANAIS
 * ============================================================================
 * Distribui o XML autorizado (nfeProc) aos canais oficiais:
 *   - Mercado Livre: POST https://api.mercadolibre.com/shipments/{shipmentId}/invoice_data?siteId=MLB
 *   - Site Tambli: e-mail transacional ao cliente via Brevo com XML (+ DANFE PDF)
 *   - Demais marketplaces: XML disponível no portal do vendedor / painel FLOW
 *
 * REGRA CRÍTICA DE SEGURANÇA:
 *   - Documentos em `homologacao` NUNCA são enviados a APIs reais de marketplaces
 *     nem a clientes finais (`skipped_homologacao`).
 *   - Falha na distribuição marca `distribution_status = 'failed'` para retry
 *     isolado, NUNCA provocando uma segunda emissão fiscal!
 */

import type { SefazEnvironment } from './sefazSpEngine'
import type { FetchLike } from './fiscalRecipient'

export interface FiscalDistributionInput {
  environment: SefazEnvironment
  channel: string
  invoiceId: string
  accessKey: string
  nfeProcXml: string
  mlAccessToken?: string
  mlShipmentId?: string
  // Envio ao comprador (Site / canais com e-mail)
  customerEmail?: string
  customerName?: string
  invoiceNumber?: number | string
  protocolNumber?: string | null
  brevo?: {
    apiKey?: string
    senderEmail?: string
    senderName?: string
  }
  fetchImpl?: FetchLike
}

export interface FiscalDistributionResult {
  status: 'sent' | 'not_applicable' | 'failed'
  detail: string
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

async function sendInvoiceEmailToCustomer(
  input: FiscalDistributionInput,
  fetchImpl: FetchLike
): Promise<FiscalDistributionResult> {
  const email = String(input.customerEmail || '').trim()
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { status: 'failed', detail: 'E-mail do cliente ausente ou inválido para envio da NF-e.' }
  }

  const apiKey = input.brevo?.apiKey || process.env.BREVO_API_KEY || ''
  const senderEmail = input.brevo?.senderEmail || process.env.BREVO_SENDER_EMAIL || ''
  const senderName = input.brevo?.senderName || process.env.BREVO_SENDER_NAME || 'Tambli'
  if (!apiKey || !senderEmail) {
    return { status: 'failed', detail: 'Credenciais Brevo ausentes no servidor para envio da NF-e ao cliente.' }
  }

  const attachments: Array<{ content: string; name: string }> = [
    {
      content: Buffer.from(input.nfeProcXml, 'utf8').toString('base64'),
      name: `NFe-${input.accessKey}.xml`,
    },
  ]

  try {
    const { generateDanfePdfBuffer } = await import('./danfeGenerator')
    const pdf = await generateDanfePdfBuffer(input.nfeProcXml)
    attachments.push({
      content: pdf.toString('base64'),
      name: `DANFE-${input.invoiceNumber || input.accessKey.slice(-8)}.pdf`,
    })
  } catch {
    // PDF é um adicional; o XML oficial é sempre anexado
  }

  const numero = input.invoiceNumber ? ` nº ${escapeHtml(input.invoiceNumber)}` : ''
  const htmlContent = `
    <div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#0f172a;line-height:1.55">
      <h2 style="margin:0 0 12px">Sua Nota Fiscal Eletrônica${numero}</h2>
      <p>Olá${input.customerName ? `, ${escapeHtml(input.customerName)}` : ''}!</p>
      <p>O pagamento do seu pedido foi aprovado e a sua Nota Fiscal Eletrônica já foi emitida e autorizada pela SEFAZ.</p>
      <p><strong>Chave de acesso:</strong><br><span style="font-family:monospace;font-size:12px;word-break:break-all">${escapeHtml(input.accessKey)}</span></p>
      ${input.protocolNumber ? `<p><strong>Protocolo de autorização:</strong> ${escapeHtml(input.protocolNumber)}</p>` : ''}
      <p>Em anexo estão o XML oficial da NF-e e o DANFE em PDF.</p>
      <p style="color:#64748b;font-size:12.5px;margin-top:20px">Tambli · Nota Fiscal Eletrônica</p>
    </div>
  `

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12000)
  try {
    const res = await fetchImpl('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email, name: input.customerName || undefined }],
        subject: `Nota Fiscal Eletrônica${numero ? ` ${input.invoiceNumber}` : ''} - Tambli`,
        htmlContent,
        attachment: attachments,
      }),
      signal: controller.signal,
    })
    if (res.ok) {
      return { status: 'sent', detail: `NF-e enviada ao cliente por e-mail (${email}).` }
    }
    const text = await res.text().catch(() => '')
    return { status: 'failed', detail: `Brevo HTTP ${res.status}: ${text.slice(0, 180)}` }
  } catch (err) {
    return { status: 'failed', detail: `Erro de rede ao enviar NF-e por e-mail: ${(err as Error).message}` }
  } finally {
    clearTimeout(timer)
  }
}

export async function distributeAuthorizedNfe(
  input: FiscalDistributionInput
): Promise<FiscalDistributionResult> {
  if (input.environment === 'homologacao') {
    return {
      status: 'not_applicable',
      detail: 'Homologação protegida: XML sem valor fiscal nunca é enviado a marketplaces ou clientes reais.',
    }
  }

  const fetchImpl: FetchLike = input.fetchImpl || fetch

  if (input.channel === 'mercadolivre') {
    if (!input.mlAccessToken || !input.mlShipmentId) {
      return {
        status: 'failed',
        detail: 'Token OAuth ou shipmentId do Mercado Livre pendente para upload do XML.',
      }
    }
    try {
      const res = await fetchImpl(
        `https://api.mercadolibre.com/shipments/${encodeURIComponent(input.mlShipmentId)}/invoice_data?siteId=MLB`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${input.mlAccessToken}`,
            'Content-Type': 'application/xml',
          },
          body: input.nfeProcXml,
        }
      )
      if (res.ok) {
        return { status: 'sent', detail: 'XML enviado com sucesso ao Mercado Livre (etiqueta liberada).' }
      }
      const errText = await res.text().catch(() => '')
      return { status: 'failed', detail: `Mercado Livre HTTP ${res.status}: ${errText.slice(0, 180)}` }
    } catch (err) {
      return { status: 'failed', detail: `Erro de rede ao enviar XML ao Mercado Livre: ${(err as Error).message}` }
    }
  }

  if (input.channel === 'site') {
    return sendInvoiceEmailToCustomer(input, fetchImpl)
  }

  return {
    status: 'not_applicable',
    detail: `Distribuição direta disponível via portal do cliente / XML armazenado (${input.channel}).`,
  }
}
