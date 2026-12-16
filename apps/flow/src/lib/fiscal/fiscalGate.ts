/**
 * ============================================================================
 * TAMBLI FISCAL GATE — BLOQUEIO DETERMINÍSTICO OBRIGATÓRIO (24H SERVER-SIDE)
 * ============================================================================
 * Executa no backend do FLOW em TODA emissão (manual, automática, Site ou
 * Marketplace), mesmo com o computador local desligado.
 *
 * Nenhuma NF-e pode ser transmitida à SEFAZ se o FiscalGate retornar approved=false.
 */

import { validateAndSimulateTax, type TaxCalculationMemory, type TaxSimulationInput } from './taxValidator'

export interface FiscalGateResult {
  approved: boolean
  memory: TaxCalculationMemory
  blockingReasons: string[]
}

export function runFiscalGate(input: TaxSimulationInput): FiscalGateResult {
  const memory = validateAndSimulateTax(input)
  const blockingReasons = memory.issues
    .filter((i) => i.severity === 'block')
    .map((i) => `[${i.code}] ${i.message}`)

  return {
    approved: !memory.blocked && blockingReasons.length === 0,
    memory,
    blockingReasons,
  }
}
