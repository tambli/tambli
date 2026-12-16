/**
 * ============================================================================
 * TAMBLI FISCAL — MOTOR TRIBUTÁRIO DETERMINÍSTICO & AUDITOR INDEPENDENTE
 * ============================================================================
 * Fontes oficiais:
 *  - Resolução do Senado Federal nº 22/1989 (alíquotas interestaduais 7% / 12%)
 *  - Resolução do Senado Federal nº 13/2012 (alíquota interestadual 4% importados)
 *  - Convênios CONFAZ / SEFAZ estaduais (alíquotas internas ICMS + FCP por UF)
 *  - NT 2020.006 (intermediadores de marketplace)
 */

export const TAX_ENGINE_VERSION = '2026.12-sp-27ufs-sf13-v3'

export const MARKETPLACE_INTERMEDIARIES_MAP: Record<string, { indIntermed: '0' | '1'; cnpj?: string }> = {
  site: { indIntermed: '0' },
  mercadolivre: { indIntermed: '1', cnpj: '03007331000141' },
  shopee: { indIntermed: '1', cnpj: '35635824000112' },
  magalu: { indIntermed: '1', cnpj: '47960950000121' },
  shein: { indIntermed: '1', cnpj: '44916298000127' },
}

/** Alíquotas internas padrão de ICMS (%) por UF (referência 2026) */
export const UF_INTERNAL_ICMS_RATE: Record<string, number> = {
  AC: 19, AL: 19, AM: 20, AP: 18, BA: 20.5, CE: 20, DF: 20, ES: 17, GO: 19,
  MA: 22, MG: 18, MS: 17, MT: 17, PA: 19, PB: 20, PE: 20.5, PI: 21, PR: 19.5,
  RJ: 20, RN: 18, RO: 19.5, RR: 20, RS: 17, SC: 17, SE: 19, SP: 18, TO: 20,
}

/** FCP (Fundo de Combate à Pobreza) referencial (%) por UF */
export const UF_FCP_RATE: Record<string, number> = {
  AL: 1, BA: 2, CE: 2, DF: 2, ES: 2, GO: 2, MA: 2, MG: 2, MS: 2, MT: 2,
  PB: 2, PE: 2, PI: 2, PR: 2, RJ: 2, RN: 2, RO: 2, RS: 2, SE: 2, SP: 0, TO: 2,
}

/** Origens de mercadoria importada sujeitas à alíquota de 4% (Resolução SF 13/2012) */
const IMPORTED_ORIGINS_4PCT = new Set(['1', '2', '3', '8'])
const SOUTH_SOUTHEAST_12 = new Set(['MG', 'PR', 'RJ', 'RS', 'SC'])

export function resolveCfopForSp(recipientUf: string, hasSt = false): string {
  const isSp = (recipientUf || 'SP').toUpperCase() === 'SP'
  if (hasSt) return isSp ? '5405' : '6404'
  return isSp ? '5102' : '6102'
}

export function getInterstateIcmsRateFromSp(destUf: string, origin = '0'): number {
  const uf = (destUf || '').toUpperCase()
  if (uf === 'SP') return UF_INTERNAL_ICMS_RATE.SP
  if (IMPORTED_ORIGINS_4PCT.has(String(origin))) return 4
  return SOUTH_SOUTHEAST_12.has(uf) ? 12 : 7
}

export function round2(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100
}

export interface TaxSimulationInput {
  emitterCnpj: string
  emitterIe: string
  emitterCrt: '1' | '2' | '3'
  environment?: 'homologacao' | 'producao'
  accountantApproved?: boolean
  recipientDoc: string
  recipientUf: string
  channel: string
  ncm: string
  cest?: string
  hasSt?: boolean
  mvaPct?: number
  ipiRatePct?: number
  monofasico?: boolean
  origin?: string
  unitPrice: number
  quantity: number
  freight?: number
  discount?: number
}

export interface TaxValidationIssue {
  code: string
  severity: 'block' | 'warning'
  message: string
}

export interface TaxCalculationMemory {
  engineVersion: string
  calculatedAt: string
  cfop: string
  cstOrCsosn: string
  intermediaryCnpj: string | null
  baseCalculo: number
  icmsRatePct: number
  icmsAmount: number
  fcpRatePct: number
  fcpAmount: number
  difalRatePct: number
  difalAmount: number
  icmsStAmount: number
  ipiAmount: number
  pisRatePct: number
  pisAmount: number
  cofinsRatePct: number
  cofinsAmount: number
  ibsCbsReady: boolean
  totalEstimatedTax: number
  blocked: boolean
  issues: TaxValidationIssue[]
}

function onlyDigits(v: string): string {
  return String(v || '').replace(/\D/g, '')
}

/**
 * Auditor Tributário Independente: re-valida a memória calculada por regras
 * independentes para detectar pagamento indevido ou inconsistência matemática.
 */
export function auditTaxMemoryIndependently(
  input: TaxSimulationInput,
  memory: TaxCalculationMemory
): TaxValidationIssue[] {
  const findings: TaxValidationIssue[] = []
  const uf = (input.recipientUf || '').trim().toUpperCase()
  const isSp = uf === 'SP'
  const isImported = IMPORTED_ORIGINS_4PCT.has(String(input.origin || '0'))

  if (isSp && (memory.difalAmount > 0 || memory.fcpAmount > 0)) {
    findings.push({ code: 'AUDIT_DIFAL_SP', severity: 'block', message: 'Auditor: DIFAL/FCP interestadual indevido em operação interna dentro de SP.' })
  }
  if (!isSp && isImported && input.emitterCrt === '3' && !input.hasSt && memory.icmsRatePct !== 4) {
    findings.push({ code: 'AUDIT_SF13_4PCT', severity: 'block', message: 'Auditor: mercadoria importada (Resolução SF 13/2012) em venda interestadual deve usar alíquota de 4%.' })
  }
  if (input.hasSt && (memory.icmsAmount > 0 || memory.difalAmount > 0)) {
    findings.push({ code: 'AUDIT_ST_DOUBLE_TAX', severity: 'block', message: 'Auditor: produto com ST anterior (CST 60/CSOSN 500) não pode destacar ICMS/DIFAL novamente.' })
  }
  if (input.monofasico && (memory.pisAmount > 0 || memory.cofinsAmount > 0)) {
    findings.push({ code: 'AUDIT_MONOFASIA_DOUBLE', severity: 'block', message: 'Auditor: produto monofásico não deve recolher PIS/COFINS novamente na revenda.' })
  }
  const recomputedTotal = round2(
    memory.icmsAmount + memory.fcpAmount + memory.difalAmount + memory.icmsStAmount + memory.ipiAmount + memory.pisAmount + memory.cofinsAmount
  )
  if (Math.abs(recomputedTotal - memory.totalEstimatedTax) > 0.01) {
    findings.push({ code: 'AUDIT_SUM_MISMATCH', severity: 'block', message: 'Auditor: divergência matemática entre soma dos tributos e total.' })
  }
  return findings
}

export function validateAndSimulateTax(input: TaxSimulationInput): TaxCalculationMemory {
  const issues: TaxValidationIssue[] = []
  const cnpj = onlyDigits(input.emitterCnpj)
  const ie = onlyDigits(input.emitterIe)
  const doc = onlyDigits(input.recipientDoc)
  const ncm = onlyDigits(input.ncm)
  const cest = onlyDigits(input.cest || '')
  const uf = (input.recipientUf || '').trim().toUpperCase()
  const origin = String(input.origin || '0')
  const qty = Math.max(0, Number(input.quantity) || 0)
  const price = Math.max(0, Number(input.unitPrice) || 0)
  const freight = Math.max(0, Number(input.freight) || 0)
  const discount = Math.max(0, Number(input.discount) || 0)
  const env = input.environment || 'homologacao'

  if (cnpj.length !== 14) issues.push({ code: 'EMIT_CNPJ', severity: 'block', message: 'CNPJ do emissor inválido (deve ter 14 dígitos).' })
  if (ie.length < 8) issues.push({ code: 'EMIT_IE', severity: 'block', message: 'Inscrição Estadual (IE) do emissor ausente ou inválida.' })
  if (doc.length !== 11 && doc.length !== 14) {
    issues.push({ code: 'DEST_DOC', severity: 'block', message: 'CPF (11 dígitos) ou CNPJ (14 dígitos) do destinatário inválido.' })
  }
  if (!UF_INTERNAL_ICMS_RATE[uf]) {
    issues.push({ code: 'DEST_UF', severity: 'block', message: `UF de destino inválida ("${uf}"). Informe uma das 27 UFs oficiais.` })
  }
  if (ncm.length !== 8 || ncm === '00000000') {
    issues.push({ code: 'PROD_NCM', severity: 'block', message: 'NCM inválido ou genérico (00000000). Informe o NCM oficial de 8 dígitos.' })
  }
  if (input.hasSt && cest.length !== 7) {
    issues.push({ code: 'PROD_CEST', severity: 'block', message: 'Produto com Substituição Tributária (ST) exige CEST oficial de 7 dígitos.' })
  }

  const gross = round2(qty * price)
  const baseCalculo = Math.max(0, round2(gross + freight - discount))
  if (qty <= 0 || price <= 0 || baseCalculo <= 0) {
    issues.push({ code: 'VAL_ZERO', severity: 'block', message: 'Quantidade, preço unitário e base de cálculo devem ser maiores que zero.' })
  }
  if (discount >= gross + freight && gross > 0) {
    issues.push({ code: 'DISC_EXCESS', severity: 'block', message: 'Desconto não pode ser igual ou superior ao valor total da operação.' })
  }

  const isRegimeNormal = input.emitterCrt === '3'
  if (env === 'producao' && !input.accountantApproved) {
    issues.push({
      code: 'CONTABIL_APPROVAL_REQUIRED',
      severity: 'block',
      message: 'Emissão em Produção bloqueada até confirmação formal do regime tributário (CRT) e alíquotas pela contabilidade.',
    })
  }

  const cfop = resolveCfopForSp(uf || 'SP', Boolean(input.hasSt))
  const cstOrCsosn = isRegimeNormal
    ? (input.hasSt ? 'CST 60 (ICMS cobrado anteriormente por ST)' : 'CST 00 (Tributada integralmente)')
    : (input.hasSt ? 'CSOSN 500 (ICMS ST anterior)' : 'CSOSN 102 (Simples Nacional sem permissão de crédito)')

  const intermed = MARKETPLACE_INTERMEDIARIES_MAP[input.channel] || MARKETPLACE_INTERMEDIARIES_MAP.site

  const isSp = uf === 'SP'
  const destInternalRate = UF_INTERNAL_ICMS_RATE[uf] ?? 18
  const interstateRate = getInterstateIcmsRateFromSp(uf || 'SP', origin)

  const icmsRatePct = isRegimeNormal ? (input.hasSt ? 0 : interstateRate) : 0
  const fcpRatePct = isRegimeNormal && !isSp && !input.hasSt ? (UF_FCP_RATE[uf] || 0) : 0
  const difalRatePct = isRegimeNormal && !isSp && !input.hasSt ? Math.max(0, round2(destInternalRate - interstateRate)) : 0
  const pisRatePct = isRegimeNormal && !input.monofasico ? 1.65 : 0
  const cofinsRatePct = isRegimeNormal && !input.monofasico ? 7.6 : 0
  const ipiRatePct = Math.max(0, Number(input.ipiRatePct) || 0)

  const icmsAmount = round2((baseCalculo * icmsRatePct) / 100)
  const fcpAmount = round2((baseCalculo * fcpRatePct) / 100)
  const difalAmount = round2((baseCalculo * difalRatePct) / 100)
  const ipiAmount = round2((baseCalculo * ipiRatePct) / 100)

  // ICMS-ST com MVA quando informado explicitamente para operação sujeita a retenção
  let icmsStAmount = 0
  if (isRegimeNormal && !input.hasSt && Number(input.mvaPct) > 0) {
    const bcSt = round2((baseCalculo + ipiAmount) * (1 + Number(input.mvaPct) / 100))
    icmsStAmount = Math.max(0, round2((bcSt * destInternalRate) / 100 - icmsAmount))
  }

  const pisAmount = round2((baseCalculo * pisRatePct) / 100)
  const cofinsAmount = round2((baseCalculo * cofinsRatePct) / 100)
  const totalEstimatedTax = round2(icmsAmount + fcpAmount + difalAmount + icmsStAmount + ipiAmount + pisAmount + cofinsAmount)

  if (isRegimeNormal && env === 'homologacao') {
    issues.push({
      code: 'CONTABIL_REVIEW',
      severity: 'warning',
      message: 'Alíquotas referenciais de Regime Normal (CRT 3) em Homologação. Confirme Lucro Presumido vs. Real com a contabilidade.',
    })
  }

  const memory: TaxCalculationMemory = {
    engineVersion: TAX_ENGINE_VERSION,
    calculatedAt: new Date().toISOString(),
    cfop,
    cstOrCsosn,
    intermediaryCnpj: intermed.cnpj || null,
    baseCalculo,
    icmsRatePct,
    icmsAmount,
    fcpRatePct,
    fcpAmount,
    difalRatePct,
    difalAmount,
    icmsStAmount,
    ipiAmount,
    pisRatePct,
    pisAmount,
    cofinsRatePct,
    cofinsAmount,
    ibsCbsReady: true,
    totalEstimatedTax,
    blocked: false,
    issues,
  }

  // Executa o Auditor Tributário Independente
  const auditIssues = auditTaxMemoryIndependently(input, memory)
  memory.issues = [...issues, ...auditIssues]
  memory.blocked = memory.issues.some((i) => i.severity === 'block')

  return memory
}
