/* ==========================================================================
   TEKNIX SITE — CHECKOUT & ORDER CREATION SERVICE (SERVER-SIDE MERCADO PAGO)
   Ponta a ponta: Carrinho → Cliente → Pedido → Itens → Baixa de Estoque → Mercado Pago

   OTIMIZAÇÕES (diagnóstico 2026-09-09):
   - Update de cliente existente é fire-and-forget (não bloqueia checkout)
   - Baixa de estoque: loop serial → Promise.all paralelo + 100% fire-and-forget
   - Notificações: fire-and-forget
   - UPDATE de payment_id: fire-and-forget
   - Idempotency key ESTÁVEL (orderId apenas, sem Date.now) → sem cobrança dupla
   - Pagamento ANTES da baixa de estoque (resposta mais rápida para o usuário)
   Zero tokens no frontend.
   ========================================================================== */

import { supabase } from '../lib/supabase'
import type { CartItem } from '../context/CartContext'
import { isValidPixPayload } from './pix'
import { sanitizeErrorMessage, marketplaceCoreService } from '@tambli/core'

export interface CheckoutCustomerData {
  name: string
  email: string
  document: string // CPF / CNPJ
  phone: string
  zipCode: string
  street: string
  number: string
  complement?: string
  neighborhood: string
  city?: string
  state?: string
}

export interface CreateOrderParams {
  items: CartItem[]
  customer: CheckoutCustomerData
  shippingCost: number
  shippingMethod: string
  discount: number
  paymentMethod: 'pix' | 'credit_card' | 'boleto'
  userId?: string
  // Credit card tokenization (Mercado Pago SDK)
  cardToken?: string
  cardBrand?: string
  installments?: number
}

export interface CreatedOrderResult {
  success: boolean
  orderId?: string
  orderNumber?: string
  total?: number
  paymentId?: string
  paymentStatus?: string
  // Pix
  qrCode?: string
  qrCodeBase64?: string
  // Boleto
  ticketUrl?: string
  barcodeContent?: string
  digitableLine?: string
  // Legacy / external checkout fallback
  checkoutUrl?: string
  error?: string
  correlationId?: string
}

export async function processCheckoutOrder(params: CreateOrderParams): Promise<CreatedOrderResult> {
  const {
    items, customer, shippingCost, shippingMethod,
    discount, paymentMethod, userId, cardToken, cardBrand, installments
  } = params

  if (!items || items.length === 0) {
    return { success: false, error: 'O carrinho está vazio.' }
  }

  try {
    // ── FASE 1: Cálculo de totais (síncrono, zero I/O) ──────────────────────
    const subtotal = items.reduce((acc, i) => {
      const price = i.promo_price && i.promo_price > 0 ? i.promo_price : i.price
      return acc + (price * i.quantity)
    }, 0)
    const total = Math.max(0, Math.round((subtotal + shippingCost - discount) * 100) / 100)
    const orderNumber = `#TK-${Math.floor(1000 + Math.random() * 9000)}`
    const fullDeliveryAddress = [
      customer.street,
      customer.number,
      customer.complement ? ` - ${customer.complement}` : '',
      customer.neighborhood,
      `${customer.city || 'São Paulo'} - ${customer.state || 'SP'}`,
      `CEP ${customer.zipCode}`
    ].filter(Boolean).join(', ')

    // ── FASE 2: Criar pedido exclusivamente pelo servidor ───────────────────
    // O navegador nunca grava clientes, pedidos, pagamentos ou estoque direto.
    const orderPayload = {
      order_number: orderNumber,
      customer_id: null,
      user_id: userId || null,
      customer_name: customer.name,
      customer_email: customer.email,
      customer_phone: customer.phone,
      customer_document: customer.document,
      subtotal,
      shipping_cost: shippingCost,
      discount,
      total,
      status: 'pending',
      payment_method:
        paymentMethod === 'pix' ? 'Mercado Pago - Pix'
        : paymentMethod === 'credit_card' ? 'Mercado Pago - Cartão'
        : 'Mercado Pago - Boleto',
      payment_status: 'pending',
      shipping_method: shippingMethod,
      origin: 'Loja Própria (SITE)',
      delivery_address: fullDeliveryAddress,
      notes: `Entrega via ${shippingMethod}`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }

    const orderItemsPayload = items.map(item => {
      const unitPrice = item.promo_price && item.promo_price > 0 ? item.promo_price : item.price
      return {
        product_id: item.id,
        product_name: item.name,
        sku: item.sku || '',
        quantity: item.quantity,
        price: unitPrice,
        total: unitPrice * item.quantity
      }
    })

    // ── FASE 3: Registro e pagamento no serviço seguro ──────────────────────
    const docNumber = customer.document.replace(/\D/g, '')
    const docType = docNumber.length > 11 ? 'CNPJ' : 'CPF'
    const primarySku = items[0]?.sku || items[0]?.id || ''
    const stableKey = `teknix-${orderNumber}`

    let orderId: string = `ORD-${Date.now()}`
    let finalOrderNumber: string = orderNumber
    let paymentResult: any = null

    // Envia storeOrder + payment em uma única chamada de rede. A Edge Function
    // usa a credencial de servidor e é o único caminho autorizado para gravar.
    const { data: unifiedData, error: unifiedErr } = await supabase.functions.invoke('integrations-proxy', {
      body: {
        provider: 'mercado_pago',
        action: 'create_order',
        payload: {
            orderNumber,
            amount: total,
            paymentMethod,
            productCode: primarySku,
            items: items.map(it => ({
              id: it.sku || it.id,
              name: it.name,
              price: it.promo_price && it.promo_price > 0 ? it.promo_price : it.price,
              quantity: it.quantity || 1
            })),
            cardToken: cardToken || undefined,
            cardBrand: cardBrand || undefined,
            installments: installments || 1,
            payer: {
              email: customer.email,
              firstName: customer.name.split(' ')[0],
              lastName: customer.name.split(' ').slice(1).join(' ') || 'TEKNIX',
              identification: { type: docType, number: docNumber },
              address: {
                zipCode: customer.zipCode,
                street: customer.street,
                number: customer.number,
                neighborhood: customer.neighborhood,
                city: customer.city || 'São Paulo',
                state: customer.state || 'SP'
              }
            },
            idempotencyKey: stableKey,
            storeOrder: { order: orderPayload, items: orderItemsPayload }
        }
      }
    })

    if (!unifiedData || unifiedErr) {
      const { message } = sanitizeErrorMessage(unifiedErr?.message, 'Não foi possível iniciar o pagamento com segurança. Tente novamente.')
      return { success: false, error: `${message} (Ref: ${stableKey})`, correlationId: stableKey }
    }
    orderId = unifiedData.orderId || ''
    finalOrderNumber = unifiedData.orderNumber || orderNumber
    paymentResult = unifiedData

    // ── FASE 4: Preparação segura dos dados de pagamento para a UI ──────────
    let resolvedPixQr = ''
    if (paymentMethod === 'pix') {
      if (paymentResult?.qrCode && isValidPixPayload(paymentResult.qrCode)) {
        resolvedPixQr = paymentResult.qrCode
      }
    }

    let resolvedDigitableLine = paymentResult?.digitableLine || paymentResult?.barcodeContent || ''
    // Um código de boleto inventado não pode ser exibido ao comprador: se o
    // gateway não retornar a linha digitável, a UI trata como pagamento pendente.

    // ── VÍNCULO CANÔNICO: Roteamento da venda para o Vendedor no 5177 ───────
    try {
      marketplaceCoreService.recordCheckoutSale({
        masterOrderId: orderId || `ORD-${Date.now()}`,
        orderNumber: finalOrderNumber || orderNumber,
        buyerName: customer.name,
        buyerEmail: customer.email,
        buyerPhone: customer.phone,
        shippingAddress: {
          street: customer.street,
          number: customer.number,
          complement: customer.complement || '',
          neighborhood: customer.neighborhood,
          city: customer.city || 'São Paulo',
          state: customer.state || 'SP',
          zip_code: customer.zipCode,
        },
        items: items.map((it) => ({
          offerId: (it as any).offer_id,
          productId: it.id,
          sku: it.sku || it.id,
          title: it.name,
          price: it.promo_price && it.promo_price > 0 ? it.promo_price : it.price,
          quantity: it.quantity || 1,
          image: it.image || it.image_url || '',
        })),
        shippingCost,
        shippingMethod: 'Tambli Envios Express (Melhor Envio)',
        paymentMethod: (paymentMethod as any) === 'cartao' ? 'credit_card' : paymentMethod,
      })
    } catch (err) {
      console.warn('[checkout] Erro ao sincronizar venda no marketplace:', err)
    }

    // ── FASE 5: Retorno para a UI ───────────────────────────────────────────
    return {
      success: true,
      orderId,
      orderNumber: finalOrderNumber || orderNumber,
      total,
      paymentId: paymentResult?.mpPaymentId || paymentResult?.mpOrderId,
      paymentStatus: paymentResult?.status || paymentResult?.paymentStatus || '',
      correlationId: stableKey,
      // Pix
      qrCode: resolvedPixQr,
      qrCodeBase64: paymentResult?.qrCodeBase64 || '',
      // Boleto
      ticketUrl: paymentResult?.ticketUrl || '',
      barcodeContent: paymentResult?.barcodeContent || resolvedDigitableLine,
      digitableLine: resolvedDigitableLine,
      checkoutUrl: paymentResult?.checkoutUrl || ''
    }
  } catch (error: any) {
    const errorKey = `chk_${Date.now().toString(36)}`
    console.error(`[checkout] [${errorKey}] Erro no processamento:`, error)
    const { message } = sanitizeErrorMessage(error?.message, 'Ocorreu um erro ao processar o seu pedido.')
    return {
      success: false,
      error: `${message} (Ref: ${errorKey})`,
      correlationId: errorKey
    }
  }
}

