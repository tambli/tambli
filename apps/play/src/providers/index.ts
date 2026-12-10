import { PaymentProvider } from './types'
import { MercadoPagoAdapter } from './MercadoPagoAdapter'

const defaultProvider = new MercadoPagoAdapter()

export function getPaymentProvider(providerId = 'mercadopago'): PaymentProvider {
  switch (providerId) {
    case 'mercadopago':
      return defaultProvider
    default:
      return defaultProvider
  }
}

export * from './types'
export * from './MercadoPagoAdapter'
