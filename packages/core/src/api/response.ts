/* ==========================================================================
   Tambli MONOREPO — GLOBAL API RESPONSE ENVELOPE & STATUS CODES
   Padronização de respostas para FLOW, HUB, SITE e Serverless APIs.
   Garante respostas previsíveis, claras, rastreáveis e sanitizadas.
   ========================================================================== */

export const HttpStatus = {
  OK: 200,
  CREATED: 201,
  ACCEPTED: 202,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE_ENTITY: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
} as const

export type HttpStatusCode = typeof HttpStatus[keyof typeof HttpStatus]

export interface ApiErrorDetail {
  field?: string
  message: string
  code?: string
}

export interface ApiMeta {
  correlationId: string
  timestamp: string
  operationId?: string
  durationMs?: number
  [key: string]: unknown
}

export interface ApiResponse<T = unknown> {
  success: boolean
  data?: T
  error?: {
    code: string
    message: string
    details?: ApiErrorDetail[] | Record<string, unknown>
  }
  meta: ApiMeta
}

/**
 * Gera ou extrai o Correlation ID de headers HTTP (Next.js Request, Fetch Headers, ou VercelRequest)
 */
export function extractCorrelationId(headers?: Headers | Record<string, string | string[] | undefined> | null): string {
  if (!headers) {
    return generateId()
  }

  if (typeof (headers as Headers).get === 'function') {
    const fromHeaders = (headers as Headers).get('x-correlation-id') || (headers as Headers).get('x-request-id')
    if (fromHeaders) return fromHeaders
  } else {
    const record = headers as Record<string, string | string[] | undefined>
    const found = record['x-correlation-id'] || record['x-request-id'] || record['X-Correlation-ID'] || record['X-Request-Id']
    if (found) {
      return Array.isArray(found) ? found[0] : found
    }
  }

  return generateId()
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
}

/**
 * Sanitiza erros internos para não expor segredos, tabelas SQL ou stack traces no frontend
 */
export function sanitizeErrorMessage(err: unknown, defaultMessage = 'Ocorreu um erro interno no servidor'): { message: string; isInternal: boolean } {
  if (!err) return { message: defaultMessage, isInternal: false }
  
  const raw = typeof err === 'string' ? err : err instanceof Error ? err.message : String(err)

  // Expressões sensíveis que NUNCA devem ir para o cliente público
  const sensitivePatterns = [
    /select\s+.+\s+from/i,
    /insert\s+into/i,
    /update\s+.+\s+set/i,
    /delete\s+from/i,
    /relation\s+".+"\s+does\s+not\s+exist/i,
    /column\s+".+"\s+does\s+not\s+exist/i,
    /syntax\s+error\s+at\s+or\s+near/i,
    /postgres/i,
    /supabase_service_role_key/i,
    /secret/i,
    /password/i,
    /token/i,
    /violates foreign key constraint/i,
    /violates not-null constraint/i
  ]

  for (const pattern of sensitivePatterns) {
    if (pattern.test(raw)) {
      return { message: defaultMessage, isInternal: true }
    }
  }

  return { message: raw, isInternal: false }
}

/**
 * Construtor padrão de resposta de sucesso (200 OK)
 */
export function apiSuccess<T>(
  data: T,
  options?: { correlationId?: string; durationMs?: number; meta?: Record<string, unknown> }
): ApiResponse<T> {
  return {
    success: true,
    data,
    meta: {
      correlationId: options?.correlationId || generateId(),
      timestamp: new Date().toISOString(),
      ...(options?.durationMs !== undefined ? { durationMs: options.durationMs } : {}),
      ...(options?.meta || {}),
    },
  }
}

/**
 * Construtor padrão de resposta de criação (201 Created)
 */
export function apiCreated<T>(
  data: T,
  options?: { correlationId?: string; durationMs?: number; meta?: Record<string, unknown> }
): ApiResponse<T> {
  return apiSuccess(data, options)
}

/**
 * Construtor padrão de resposta assíncrona (202 Accepted)
 */
export function apiAccepted(
  operationId: string,
  options?: { correlationId?: string; message?: string; durationMs?: number; meta?: Record<string, unknown> }
): ApiResponse<{ operationId: string; status: 'queued'; message?: string }> {
  return {
    success: true,
    data: {
      operationId,
      status: 'queued',
      ...(options?.message ? { message: options.message } : {}),
    },
    meta: {
      correlationId: options?.correlationId || generateId(),
      timestamp: new Date().toISOString(),
      operationId,
      ...(options?.durationMs !== undefined ? { durationMs: options.durationMs } : {}),
      ...(options?.meta || {}),
    },
  }
}

/**
 * Construtor padrão de resposta de erro centralizada (400, 401, 403, 404, 409, 422, 429, 500)
 */
export function apiError(
  error: {
    code?: string
    message: string
    details?: ApiErrorDetail[] | Record<string, unknown>
  },
  options?: { correlationId?: string; durationMs?: number; meta?: Record<string, unknown> }
): ApiResponse<never> {
  const { message } = sanitizeErrorMessage(error.message)
  return {
    success: false,
    error: {
      code: error.code || 'INTERNAL_ERROR',
      message,
      ...(error.details ? { details: error.details } : {}),
    },
    meta: {
      correlationId: options?.correlationId || generateId(),
      timestamp: new Date().toISOString(),
      ...(options?.durationMs !== undefined ? { durationMs: options.durationMs } : {}),
      ...(options?.meta || {}),
    },
  }
}
