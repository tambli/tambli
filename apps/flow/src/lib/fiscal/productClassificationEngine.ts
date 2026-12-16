/**
 * ============================================================================
 * TAMBLI PRODUCT CLASSIFICATION ENGINE — CLASSIFICAÇÃO FISCAL INTELIGENTE
 * ============================================================================
 * Analisa nome, descrição, material, finalidade e NCM da nota de compra (se houver)
 * contra a FiscalKnowledgeEngine oficial.
 *
 * REGRAS DE SEGURANÇA:
 *  - NUNCA inventa NCM ou CEST.
 *  - Se confiança < 85% ou sem match oficial, bloqueia auto-aprovação e exige revisão contábil.
 *  - Apresenta fundamento legal, exceções e alternativas ordenadas por aderência.
 */

import {
  OFFICIAL_NCM_KNOWLEDGE,
  lookupNcmKnowledge,
  type FiscalKnowledgeNcmEntry,
} from './fiscalKnowledgeEngine'

export interface ProductClassificationInput {
  sku?: string
  name: string
  description?: string
  material?: string
  purpose?: string
  origin?: string
  supplierInvoiceNcm?: string
}

export interface ProductClassificationCandidate {
  ncm: string
  description: string
  cest?: string
  confidencePct: number
  matchedTerms: string[]
  legalBasis: string
  exceptions: string[]
  monofasicoPisCofins: boolean
  hasStSp: boolean
  ipiRatePct: number
  ibsCbsCst2026: string
  ibsCbsClassTrib2026: string
}

export interface ProductClassificationResult {
  status: 'suggested_high_confidence' | 'needs_accountant_review' | 'unclassified_blocked'
  canAutoUseInProduction: false
  requiresAccountantReview: boolean
  recommended?: ProductClassificationCandidate
  alternatives: ProductClassificationCandidate[]
  warnings: string[]
  supplierNcmCrossCheck?: {
    supplierNcm: string
    matchesKnowledgeBase: boolean
    agreesWithSuggestion: boolean
  }
}

function normalizeText(text: string): string {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function scoreEntry(corpus: string, entry: FiscalKnowledgeNcmEntry): { score: number; matched: string[] } {
  const matched: string[] = []
  for (const kw of entry.keywords) {
    const normKw = normalizeText(kw)
    if (corpus.includes(normKw)) {
      matched.push(kw)
    }
  }
  if (matched.length === 0) return { score: 0, matched: [] }
  // 1 match = 70%, 2 matches = 88%, 3+ matches = 95%
  const score = matched.length === 1 ? 70 : matched.length === 2 ? 88 : 95
  return { score, matched }
}

export function classifyProductFiscally(
  input: ProductClassificationInput
): ProductClassificationResult {
  const warnings: string[] = []
  const corpus = normalizeText(
    [input.name, input.description, input.material, input.purpose].filter(Boolean).join(' ')
  )

  if (corpus.trim().length < 3) {
    return {
      status: 'unclassified_blocked',
      canAutoUseInProduction: false,
      requiresAccountantReview: true,
      alternatives: [],
      warnings: ['Descrição insuficiente para classificação fiscal segura. Informe nome, material e finalidade.'],
    }
  }

  const scored: ProductClassificationCandidate[] = OFFICIAL_NCM_KNOWLEDGE.map((entry) => {
    const { score, matched } = scoreEntry(corpus, entry)
    return {
      ncm: entry.ncm,
      description: entry.description,
      cest: entry.cest,
      confidencePct: score,
      matchedTerms: matched,
      legalBasis: entry.legalBasis,
      exceptions: entry.exceptions,
      monofasicoPisCofins: entry.monofasicoPisCofins,
      hasStSp: entry.hasStSp,
      ipiRatePct: entry.ipiRatePct,
      ibsCbsCst2026: entry.ibsCbsCst2026,
      ibsCbsClassTrib2026: entry.ibsCbsClassTrib2026,
    }
  })
    .filter((c) => c.confidencePct > 0)
    .sort((a, b) => b.confidencePct - a.confidencePct)

  const supplierDigits = String(input.supplierInvoiceNcm || '').replace(/\D/g, '')
  let supplierNcmCrossCheck: ProductClassificationResult['supplierNcmCrossCheck']

  if (supplierDigits.length === 8) {
    const known = lookupNcmKnowledge(supplierDigits)
    const topNcm = scored[0]?.ncm
    supplierNcmCrossCheck = {
      supplierNcm: supplierDigits,
      matchesKnowledgeBase: Boolean(known),
      agreesWithSuggestion: Boolean(topNcm && topNcm === supplierDigits),
    }
    if (topNcm && topNcm !== supplierDigits) {
      warnings.push(
        `Divergência detectada: NCM da nota do fornecedor (${supplierDigits}) difere da sugestão (${topNcm}). Conferir com a contabilidade.`
      )
    }
  }

  if (scored.length === 0) {
    return {
      status: 'unclassified_blocked',
      canAutoUseInProduction: false,
      requiresAccountantReview: true,
      alternatives: [],
      warnings: [
        'Nenhum NCM oficial da base corresponde com segurança a este produto. A IA não inventa códigos — encaminhar à contabilidade.',
      ],
      supplierNcmCrossCheck,
    }
  }

  const recommended = scored[0]
  const alternatives = scored.slice(1, 4)
  const highConfidence = recommended.confidencePct >= 85 && warnings.length === 0

  if (!highConfidence) {
    warnings.push(
      `Confiança de ${recommended.confidencePct}% (abaixo do limiar de 85%) ou divergência detectada. Revisão contábil obrigatória antes de faturar.`
    )
  }

  return {
    status: highConfidence ? 'suggested_high_confidence' : 'needs_accountant_review',
    canAutoUseInProduction: false,
    requiresAccountantReview: true,
    recommended,
    alternatives,
    warnings,
    supplierNcmCrossCheck,
  }
}
