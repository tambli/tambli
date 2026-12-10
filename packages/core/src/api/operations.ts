/* ==========================================================================
   Tambli MONOREPO — ASYNC OPERATIONS REGISTRY (202 ACCEPTED)
   Rastreamento de tarefas assíncronas de longa duração.
   ========================================================================== */

export type OperationStatus = 'pending' | 'processing' | 'completed' | 'failed'

export interface AsyncOperation {
  id: string
  type: string
  status: OperationStatus
  progress: number // 0 a 100
  message?: string
  result?: unknown
  error?: string
  createdAt: string
  updatedAt: string
}

// In-memory cache com retenção por tempo
const operationsMap = new Map<string, AsyncOperation>()

export const AsyncOperations = {
  create(type: string, initialMessage?: string): AsyncOperation {
    const id = `op_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    const op: AsyncOperation = {
      id,
      type,
      status: 'pending',
      progress: 0,
      message: initialMessage || 'Operação registrada e aguardando processamento.',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    operationsMap.set(id, op)
    return op
  },

  update(
    id: string,
    updates: Partial<Pick<AsyncOperation, 'status' | 'progress' | 'message' | 'result' | 'error'>>
  ): AsyncOperation | null {
    const op = operationsMap.get(id)
    if (!op) return null

    const updated: AsyncOperation = {
      ...op,
      ...updates,
      updatedAt: new Date().toISOString(),
    }
    operationsMap.set(id, updated)
    return updated
  },

  get(id: string): AsyncOperation | null {
    return operationsMap.get(id) || null
  },

  complete(id: string, result?: unknown, message?: string): AsyncOperation | null {
    return this.update(id, {
      status: 'completed',
      progress: 100,
      message: message || 'Operação finalizada com sucesso.',
      result,
    })
  },

  fail(id: string, error: string): AsyncOperation | null {
    return this.update(id, {
      status: 'failed',
      error,
      message: `Falha na operação: ${error}`,
    })
  }
}
