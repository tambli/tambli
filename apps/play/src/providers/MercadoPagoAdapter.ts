import { PaymentProvider, PayerData, CardPaymentData, PixPaymentResponse, CardPaymentResponse } from './types'
import { PlayCheckoutSession, PaymentStatus } from '../types/play'
import { supabase } from '../lib/supabase'

/**
 * Adapter do Mercado Pago para o Play.
 *
 * Regra: nenhuma cobrança é montada no navegador. O Pix é criado pela Edge
 * Function `integrations-proxy` (server-side, com o access token da loja) e o
 * cartão exige tokenização oficial — nunca "aprovar" localmente.
 */
export class MercadoPagoAdapter implements PaymentProvider {
  readonly id = 'mercadopago'
  readonly name = 'Mercado Pago'

  async generatePix(session: PlayCheckoutSession, payer: PayerData): Promise<PixPaymentResponse> {
    try {
      const { data, error } = await supabase.functions.invoke('integrations-proxy', {
        body: {
          action: 'create_pix',
          amount: session.total_amount,
          orderId: session.id,
          orderNumber: session.id,
          description: session.billing_context === 'platform_billing'
            ? 'Assinatura Tambli'
            : `Pedido ${session.id}`,
          payer: {
            email: payer.email,
            firstName: payer.name?.split(' ')[0] || 'Cliente',
            lastName: payer.name?.split(' ').slice(1).join(' ') || '',
            identification: payer.document
              ? { type: 'CPF', number: String(payer.document).replace(/\D/g, '') }
              : undefined,
          },
        },
      })

      if (error) {
        return {
          success: false,
          qrCodeCopyPaste: '',
          txid: '',
          expiresAt: '',
          error: error.message || 'Falha ao gerar cobrança Pix',
        }
      }

      const qrCode = typeof data?.qrCode === 'string' ? data.qrCode : ''
      const qrCodeBase64 = typeof data?.qrCodeBase64 === 'string' ? data.qrCodeBase64 : ''

      if (!data?.success || (!qrCode && !qrCodeBase64)) {
        return {
          success: false,
          qrCodeCopyPaste: '',
          txid: '',
          expiresAt: '',
          error: data?.error || 'O gateway não retornou uma cobrança Pix válida',
        }
      }

      return {
        success: true,
        qrCodeCopyPaste: qrCode,
        qrCodeBase64,
        txid: String(data?.paymentId || ''),
        expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      }
    } catch (err: any) {
      return {
        success: false,
        qrCodeCopyPaste: '',
        txid: '',
        expiresAt: '',
        error: err.message || 'Falha ao gerar cobrança Pix via Mercado Pago',
      }
    }
  }

  async processCreditCard(_session: PlayCheckoutSession, _cardData: CardPaymentData): Promise<CardPaymentResponse> {
    // Pagamento com cartão exige tokenização no SDK oficial do Mercado Pago.
    // Aprovar localmente marcaria um pedido como pago sem transação real.
    return {
      success: false,
      paymentId: '',
      status: 'failed',
      error: 'Pagamento com cartão indisponível neste checkout. Use Pix ou finalize pelo checkout oficial.',
    }
  }

  async checkPaymentStatus(_sessionId: string): Promise<PaymentStatus> {
    // O status real chega por webhook do gateway e é refletido via Realtime.
    return 'pending'
  }
}
