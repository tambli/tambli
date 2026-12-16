/**
 * ============================================================================
 * TAMBLI TAX APURATION & REFORMA TRIBUTÁRIA (IBS/CBS 2026-2027)
 * ============================================================================
 * Separa claramente:
 *  - Tributos destacados nas NF-e emitidas
 *  - Tributos retidos anteriormente (ICMS-ST / Monofásico)
 *  - Créditos tributários aproveitáveis (Lucro Real / entradas)
 *  - Apuração mensal estimada (NUNCA gera guias ou pagamentos automáticos)
 */

export interface IbsCbsCalculationInput {
  year: 2026 | 2027 | number
  baseCalculo: number
  cst?: string
  cClassTrib?: string
  reductionPct?: number
}

export interface IbsCbsCalculationResult {
  cst: string
  cClassTrib: string
  baseCalculo: number
  pIbsUf: number
  pIbsMun: number
  pCbs: number
  vIbsUf: number
  vIbsMun: number
  vIbs: number
  vCbs: number
  totalIbsCbs: number
  note: string
}

function round2(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100
}

/**
 * Calcula IBS e CBS conforme transição oficial da Reforma Tributária (EC 132/2023 + NT 2025.002).
 * Em 2026 (ano-teste): IBS UF 0,10% + CBS 0,90% (compensáveis com PIS/COFINS).
 */
export function calculateIbsCbs(input: IbsCbsCalculationInput): IbsCbsCalculationResult {
  const bc = Math.max(0, round2(input.baseCalculo))
  const factor = Math.max(0, 1 - (input.reductionPct || 0) / 100)
  const effectiveBc = round2(bc * factor)

  const pIbsUf = input.year === 2026 ? 0.1 : 0.1
  const pIbsMun = 0.0
  const pCbs = input.year === 2026 ? 0.9 : 0.9

  const vIbsUf = round2((effectiveBc * pIbsUf) / 100)
  const vIbsMun = round2((effectiveBc * pIbsMun) / 100)
  const vIbs = round2(vIbsUf + vIbsMun)
  const vCbs = round2((effectiveBc * pCbs) / 100)

  return {
    cst: input.cst || '000',
    cClassTrib: input.cClassTrib || '000001',
    baseCalculo: effectiveBc,
    pIbsUf,
    pIbsMun,
    pCbs,
    vIbsUf,
    vIbsMun,
    vIbs,
    vCbs,
    totalIbsCbs: round2(vIbs + vCbs),
    note:
      input.year === 2026
        ? 'Ano-teste 2026 (EC 132/2023): IBS 0,1% + CBS 0,9% destacáveis e compensáveis com PIS/COFINS.'
        : 'Regra sujeita à regulamentação complementar vigente do ano-calendário.',
  }
}

export interface MonthlyApurationSummary {
  highlightedOnInvoices: {
    icms: number
    difal: number
    fcp: number
    icmsSt: number
    ipi: number
    pis: number
    cofins: number
    ibsCbs: number
    totalHighlighted: number
  }
  creditsAvailable: {
    icmsCredits: number
    pisCofinsCredits: number
    totalCredits: number
  }
  estimatedNetPayable: {
    icmsNet: number
    difalAndFcp: number
    pisCofinsNet: number
    totalNetPayable: number
  }
  autoGuideGenerationBlocked: true
  disclaimer: string
}

export function computeMonthlyTaxApuration(params: {
  invoices: Array<{
    icms: number
    difal: number
    fcp: number
    icmsSt: number
    ipi: number
    pis: number
    cofins: number
    ibsCbs?: number
  }>
  icmsCredits?: number
  pisCofinsCredits?: number
}): MonthlyApurationSummary {
  const sum = (fn: (i: (typeof params.invoices)[number]) => number) =>
    round2(params.invoices.reduce((acc, item) => acc + (Number(fn(item)) || 0), 0))

  const icms = sum((i) => i.icms)
  const difal = sum((i) => i.difal)
  const fcp = sum((i) => i.fcp)
  const icmsSt = sum((i) => i.icmsSt)
  const ipi = sum((i) => i.ipi)
  const pis = sum((i) => i.pis)
  const cofins = sum((i) => i.cofins)
  const ibsCbs = sum((i) => i.ibsCbs || 0)

  const icmsCredits = round2(Math.max(0, params.icmsCredits || 0))
  const pisCofinsCredits = round2(Math.max(0, params.pisCofinsCredits || 0))

  const icmsNet = round2(Math.max(0, icms - icmsCredits))
  const difalAndFcp = round2(difal + fcp)
  const pisCofinsNet = round2(Math.max(0, pis + cofins - pisCofinsCredits))
  const totalNetPayable = round2(icmsNet + difalAndFcp + icmsSt + ipi + pisCofinsNet)

  return {
    highlightedOnInvoices: {
      icms,
      difal,
      fcp,
      icmsSt,
      ipi,
      pis,
      cofins,
      ibsCbs,
      totalHighlighted: round2(icms + difal + fcp + icmsSt + ipi + pis + cofins + ibsCbs),
    },
    creditsAvailable: {
      icmsCredits,
      pisCofinsCredits,
      totalCredits: round2(icmsCredits + pisCofinsCredits),
    },
    estimatedNetPayable: {
      icmsNet,
      difalAndFcp,
      pisCofinsNet,
      totalNetPayable,
    },
    autoGuideGenerationBlocked: true,
    disclaimer:
      'Estimativa gerencial para conferência contábil. Não substitui a apuração oficial (SPED/EFD) e não gera guias automaticamente.',
  }
}
