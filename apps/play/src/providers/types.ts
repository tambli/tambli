import { PlayCheckoutSession, PaymentStatus } from '../types/play'

export interface PayerData {
  name: string
  email: string
  document: string
  phone?: string
}

export interface CardPaymentData {
  token?: string
  cardNumber: string
  cardHolder: string
  expiryMonth: string
  expiryYear: string
  cvv: string
  installments: number
  payer: PayerData
}

export interface PixPaymentResponse {
  success: boolean
  qrCodeBase64?: string
  qrCodeCopyPaste: string
  txid: string
  expiresAt: string
  error?: string
}

export interface CardPaymentResponse {
  success: boolean
  paymentId: string
  status: PaymentStatus
  message?: string
  error?: string
}

export interface PaymentProvider {
  readonly id: string
  readonly name: string
  
  generatePix(session: PlayCheckoutSession, payer: PayerData): Promise<PixPaymentResponse>
  
  processCreditCard(session: PlayCheckoutSession, cardData: CardPaymentData): Promise<CardPaymentResponse>
  
  checkPaymentStatus(sessionId: string): Promise<PaymentStatus>
}
