import { supabase } from '../lib/supabase'

export interface MelhorEnvioQuote {
  id?: number | string
  name?: string
  price?: number | string
  delivery_time?: number | string
  delivery_range?: { min?: number; max?: number }
  company?: { name?: string }
  error?: string
}

interface ProxyResponse {
  success?: boolean
  status?: string
  message?: string
  error?: string
  user?: string
  quotes?: MelhorEnvioQuote[]
}

const originPostalCode = (import.meta.env.VITE_MELHOR_ENVIO_ORIGIN_POSTAL_CODE || '01310-100').replace(/\D/g, '')

async function invoke(action: string, payload: Record<string, unknown> = {}): Promise<ProxyResponse> {
  const { data, error } = await supabase.functions.invoke('integrations-proxy', {
    body: { provider: 'melhor_envio', action, payload },
  })

  if (error) throw new Error(error.message || 'Não foi possível acessar a API da Tambli.')
  if (!data || data.success === false) throw new Error(data?.error || 'A API da Tambli retornou um erro.')
  return data
}

export async function checkMelhorEnvio(): Promise<ProxyResponse> {
  return invoke('health_check')
}

export async function calculateMelhorEnvioQuote(toPostalCode: string, products?: any[], orderValue?: number): Promise<MelhorEnvioQuote[]> {
  const mappedProducts = Array.isArray(products) && products.length > 0
    ? products.map((p, idx) => ({
        id: String(p?.id || p?.sku || `item-${idx + 1}`),
        width: Number(p?.width || p?.dimensions?.width || 20),
        height: Number(p?.height || p?.dimensions?.height || 15),
        length: Number(p?.length || p?.dimensions?.length || 30),
        weight: Number(p?.weight || p?.dimensions?.weight || 1.2),
        quantity: Math.max(1, Number(p?.quantity || 1)),
        insurance_value: Number(p?.price || p?.unit_price || orderValue || 100),
      }))
    : [{ id: 'tambli-item-default', width: 20, height: 15, length: 30, weight: 1.2, quantity: 1, insurance_value: Number(orderValue || 100) }]

  const response = await invoke('calculate_quote', {
    from: { postal_code: originPostalCode },
    to: { postal_code: toPostalCode.replace(/\D/g, '') },
    products: mappedProducts,
  })

  if (response.status === 'pending_credentials' || response.status === 'error') {
    throw new Error(response.message || 'A integração Melhor Envio não está disponível para testes.')
  }
  return Array.isArray(response.quotes) ? response.quotes : []
}