/* ==========================================================================
   TEKNIX FLOW — CENTRAL API ROUTE HANDLER & STANDARDIZATION ENGINE
   Request → Validação → Processamento → Response
   ========================================================================== */

import { NextRequest, NextResponse } from 'next/server'
import {
  apiSuccess,
  apiError,
  apiAccepted,
  HttpStatus,
  extractCorrelationId,
  sanitizeErrorMessage,
  type ApiResponse,
  type ApiErrorDetail
} from '../../../../packages/core/src/index'

export * from '../../../../packages/core/src/index'
export { HttpStatus }

export interface ApiHandlerContext {
  correlationId: string
  startTime: number
  req: NextRequest
  params?: Record<string, string>
}

/**
 * Retorna uma resposta NextResponse com os headers e envelope canônicos da TEKNIX
 */
export function sendJsonResponse<T>(
  body: ApiResponse<T>,
  status: number = HttpStatus.OK,
  correlationId?: string
): NextResponse {
  const corr = correlationId || body.meta.correlationId
  return NextResponse.json(body, {
    status,
    headers: {
      'x-correlation-id': corr,
      'Content-Type': 'application/json',
    },
  })
}

/**
 * Resposta de sucesso (200 OK) compatível com padrões legados e novo schema
 */
export function flowSuccess<T extends Record<string, any>>(
  data: T,
  ctx: { correlationId: string; startTime: number },
  status: number = HttpStatus.OK
): NextResponse {
  const durationMs = Date.now() - ctx.startTime
  const envelope = apiSuccess(data, {
    correlationId: ctx.correlationId,
    durationMs,
  })

  // Mantém retrocompatibilidade mesclando campos de nível superior para clientes legados
  const compatiblePayload = {
    ...data,
    ...envelope,
  }

  return sendJsonResponse(compatiblePayload as any, status, ctx.correlationId)
}

/**
 * Resposta assíncrona (202 Accepted) com operationId
 */
export function flowAccepted(
  operationId: string,
  ctx: { correlationId: string; startTime: number },
  message = 'Operação em processamento em segundo plano.'
): NextResponse {
  const durationMs = Date.now() - ctx.startTime
  const envelope = apiAccepted(operationId, {
    correlationId: ctx.correlationId,
    message,
    durationMs,
  })

  const compatiblePayload = {
    operationId,
    status: 'queued',
    message,
    ...envelope,
  }

  return sendJsonResponse(compatiblePayload as any, HttpStatus.ACCEPTED, ctx.correlationId)
}

/**
 * Resposta de erro padronizada e sanitizada (400, 401, 403, 404, 409, 422, 429, 500)
 */
export function flowError(
  message: string,
  status: number = HttpStatus.INTERNAL_SERVER_ERROR,
  ctx: { correlationId: string; startTime: number },
  details?: ApiErrorDetail[] | Record<string, unknown>,
  code?: string
): NextResponse {
  const durationMs = Date.now() - ctx.startTime
  const { message: safeMessage, isInternal } = sanitizeErrorMessage(message)

  if (isInternal || status >= 500) {
    console.error(`[API Error] [${ctx.correlationId}] [Status ${status}] Mensagem original:`, message)
  }

  const envelope = apiError({
    code: code || (status === 422 ? 'VALIDATION_ERROR' : status === 404 ? 'NOT_FOUND' : status === 409 ? 'CONFLICT' : 'API_ERROR'),
    message: safeMessage,
    details,
  }, {
    correlationId: ctx.correlationId,
    durationMs,
  })

  const compatiblePayload = {
    error: safeMessage,
    ...envelope,
  }

  return sendJsonResponse(compatiblePayload as any, status, ctx.correlationId)
}

/**
 * Higher-Order Function para encapsular rotas Next.js com fail-safe e logs estruturados
 */
export function withApiHandler(
  handler: (req: NextRequest, ctx: ApiHandlerContext) => Promise<NextResponse | Response>
) {
  return async (req: NextRequest, routeContext: { params: Promise<Record<string, string>> }): Promise<NextResponse | Response> => {
    const startTime = Date.now()
    const correlationId = extractCorrelationId(req.headers)

    let params: Record<string, string> | undefined
    if (routeContext?.params) {
      params = typeof (routeContext.params as any)?.then === 'function'
        ? await routeContext.params
        : routeContext.params as any
    }

    const context: ApiHandlerContext = {
      correlationId,
      startTime,
      req,
      params,
    }

    try {
      return await handler(req, context)
    } catch (err: unknown) {
      const errMessage = err instanceof Error ? err.message : String(err)
      return flowError(errMessage, HttpStatus.INTERNAL_SERVER_ERROR, context)
    }
  }
}

