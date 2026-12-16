/**
 * ============================================================================
 * TAMBLI FISCAL — RESOLUÇÃO DE DESTINATÁRIO (CEP/IBGE/ENDEREÇO)
 * ============================================================================
 * Helpers compartilhados por todos os canais para transformar dados de pedido
 * em destinatário fiscal válido, sem inventar município/IBGE.
 */

export type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>

export interface FiscalRecipientInput {
  name: string
  cpfCnpj: string
  email?: string
  uf: string
  city: string
  cMun?: string
  neighborhood: string
  street: string
  number: string
  cep: string
}

export function onlyDigits(value: unknown): string {
  return String(value ?? '').replace(/\D/g, '')
}

export interface ViaCepResult {
  ok: boolean
  ibge?: string
  logradouro?: string
  bairro?: string
  localidade?: string
  uf?: string
  error?: string
}

export async function lookupIbgeByCep(cepRaw: string, fetchImpl: FetchLike = fetch): Promise<ViaCepResult> {
  const cep = onlyDigits(cepRaw)
  if (cep.length !== 8) return { ok: false, error: 'CEP inválido (8 dígitos obrigatórios).' }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const res = await fetchImpl(`https://viacep.com.br/ws/${cep}/json/`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!res.ok) return { ok: false, error: `ViaCEP HTTP ${res.status}` }
    const data: any = await res.json()
    if (data?.erro) return { ok: false, error: 'CEP não encontrado no ViaCEP.' }
    const ibge = onlyDigits(data?.ibge)
    if (ibge.length !== 7) return { ok: false, error: 'Código IBGE do município não retornado pelo ViaCEP.' }
    return {
      ok: true,
      ibge,
      logradouro: data?.logradouro ? String(data.logradouro) : undefined,
      bairro: data?.bairro ? String(data.bairro) : undefined,
      localidade: data?.localidade ? String(data.localidade) : undefined,
      uf: data?.uf ? String(data.uf).toUpperCase() : undefined,
    }
  } catch (err) {
    return { ok: false, error: `Falha ao consultar ViaCEP: ${err instanceof Error ? err.message : 'erro de rede'}` }
  } finally {
    clearTimeout(timer)
  }
}

export interface ParsedDeliveryAddress {
  street: string
  number: string
  neighborhood: string
  city: string
  uf: string
  cep: string
}

/**
 * Interpreta o endereço textual do checkout do Site:
 * "Rua X, 123 - Compl, Bairro, Cidade - UF, CEP 00000-000"
 */
export function parseDeliveryAddressString(raw: unknown): ParsedDeliveryAddress {
  const text = String(raw || '').trim()
  const result: ParsedDeliveryAddress = { street: '', number: '', neighborhood: '', city: '', uf: '', cep: '' }
  if (!text) return result

  const cepMatch = text.match(/\b(\d{5}-?\d{3})\b/)
  if (cepMatch) result.cep = onlyDigits(cepMatch[1])

  const parts = text
    .split(/\s*,\s*/)
    .map((p) => p.trim())
    .filter(Boolean)

  const cleaned = parts.filter((p) => !/^cep\b/i.test(p) && !/^cep\s*\d/i.test(p) && !/^\d{5}-?\d{3}$/.test(p))

  // Cidade - UF normalmente é o último bloco sem CEP
  for (let i = cleaned.length - 1; i >= 0; i--) {
    const m = cleaned[i].match(/^(.+?)\s*[-/]\s*([A-Za-z]{2})$/)
    if (m) {
      result.city = m[1].trim()
      result.uf = m[2].toUpperCase()
      cleaned.splice(i, 1)
      break
    }
  }

  if (cleaned[0]) {
    result.street = cleaned[0]
  }
  if (cleaned[1]) {
    // "123 - complemento" → apenas o número
    const num = cleaned[1].split(/\s*[-–]\s*/)[0].trim()
    result.number = num
  }
  if (cleaned.length >= 3 && cleaned[2]) {
    result.neighborhood = cleaned[2]
  }

  return result
}
