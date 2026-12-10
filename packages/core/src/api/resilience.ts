/* ==========================================================================
   Tambli MONOREPO — NETWORK RESILIENCE & EXTERNAL CALL ENGINE
   Timeouts automáticos, exponential backoff com jitter e logs estruturados.
   ========================================================================== */

export interface ResilientFetchOptions extends RequestInit {
  timeoutMs?: number
  maxRetries?: number
  initialDelayMs?: number
  backoffFactor?: number
  correlationId?: string
  isRetryable?: boolean // Permitir override explícito para mutações que são comprovadamente idempotentes
}

export interface ResilientFetchResult<T = unknown> {
  ok: boolean
  status: number
  data?: T
  rawResponse: Response
  durationMs: number
  attempts: number
  correlationId: string
}

/**
 * Verifica se o método HTTP é intrinsecamente idempotente/seguro para retries automáticos
 */
function isSafeMethod(method?: string): boolean {
  const m = (method || 'GET').toUpperCase()
  return ['GET', 'HEAD', 'OPTIONS', 'PUT', 'DELETE'].includes(m)
}

/**
 * Verifica se um status code HTTP ou erro de rede justifica retry
 */
function shouldRetryStatus(status: number): boolean {
  // 429 = Rate Limit, 502/503/504 = Problemas temporários de infraestrutura externa
  return status === 429 || status === 502 || status === 503 || status === 504
}

/**
 * Wrapper de fetch com timeout integrado e exponential backoff com jitter
 */
export async function resilientFetch<T = unknown>(
  url: string,
  options: ResilientFetchOptions = {}
): Promise<ResilientFetchResult<T>> {
  const {
    timeoutMs = 8000, // 8 segundos default para evitar bloqueio da aplicação
    maxRetries = 2,
    initialDelayMs = 300,
    backoffFactor = 2,
    correlationId = (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `res_${Date.now()}`),
    isRetryable,
    headers,
    ...fetchOptions
  } = options

  const safeToRetry = isRetryable ?? isSafeMethod(fetchOptions.method)
  const startTime = Date.now()

  let attempt = 0
  let lastError: Error | null = null
  let lastResponse: Response | null = null

  // Injeta headers de rastreamento
  const reqHeaders = new Headers(headers || {})
  if (!reqHeaders.has('x-correlation-id')) {
    reqHeaders.set('x-correlation-id', correlationId)
  }

  while (attempt <= (safeToRetry ? maxRetries : 0)) {
    attempt++
    const attemptStartTime = Date.now()

    // Configura o timeout por tentativa
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)

    try {
      const response = await fetch(url, {
        ...fetchOptions,
        headers: reqHeaders,
        signal: controller.signal,
      })

      clearTimeout(timer)
      lastResponse = response

      // Se a resposta for bem sucedida (2xx ou 3xx)
      if (response.ok) {
        let parsedData: T | undefined
        const contentType = response.headers.get('content-type') || ''
        if (contentType.includes('application/json')) {
          parsedData = (await response.json()) as T
        }

        const durationMs = Date.now() - startTime
        return {
          ok: true,
          status: response.status,
          data: parsedData,
          rawResponse: response,
          durationMs,
          attempts: attempt,
          correlationId,
        }
      }

      // Se falhou e status permite retry
      if (safeToRetry && shouldRetryStatus(response.status) && attempt <= maxRetries) {
        const jitter = Math.random() * 100
        const delay = initialDelayMs * Math.pow(backoffFactor, attempt - 1) + jitter
        console.warn(`[ResilientFetch] Tentativa ${attempt} falhou (status ${response.status}). Retentando em ${Math.round(delay)}ms... Correlation: ${correlationId}`)
        await new Promise((resolve) => setTimeout(resolve, delay))
        continue
      }

      // Falha não elegível para retry
      let errorData: unknown
      try {
        errorData = await response.json()
      } catch {
        errorData = await response.text().catch(() => null)
      }

      const durationMs = Date.now() - startTime
      return {
        ok: false,
        status: response.status,
        data: errorData as T,
        rawResponse: response,
        durationMs,
        attempts: attempt,
        correlationId,
      }
    } catch (err: unknown) {
      clearTimeout(timer)
      const isAbort = (err as any)?.name === 'AbortError'
      lastError = isAbort
        ? new Error(`Timeout de ${timeoutMs}ms excedido ao chamar: ${url}`)
        : (err as Error)

      if (safeToRetry && attempt <= maxRetries) {
        const jitter = Math.random() * 100
        const delay = initialDelayMs * Math.pow(backoffFactor, attempt - 1) + jitter
        console.warn(`[ResilientFetch] Falha de conexão na tentativa ${attempt} (${lastError.message}). Retentando em ${Math.round(delay)}ms... Correlation: ${correlationId}`)
        await new Promise((resolve) => setTimeout(resolve, delay))
        continue
      }

      break
    }
  }

  const durationMs = Date.now() - startTime
  throw new Error(`[ResilientFetch] Falha definitiva após ${attempt} tentativa(s) (${durationMs}ms): ${lastError?.message || lastResponse?.statusText || 'Erro desconhecido'} [Correlation: ${correlationId}]`)
}
