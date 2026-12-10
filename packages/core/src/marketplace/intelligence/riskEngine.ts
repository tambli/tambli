/* ==========================================================================
   TAMBLI INTELLIGENCE ENGINE — RISK ENGINE
   Classificação semântica e ponderada de devoluções e contestações.
   
   Regra: Não punir devoluções igualmente.
   Arrependimento de 7 dias do comprador tem peso nulo no lojista.
   Produto diferente do anúncio ou com defeito tem peso alto.
   Suspeita de produto falsificado causa congelamento preventivo imediato.
   ========================================================================== */

import { ReturnReasonCategory, ReturnRiskAssessment } from './types'

export class TambliRiskEngine {
  /**
   * Avalia o motivo e contexto de uma devolução, atribuindo a penalidade correspondente.
   */
  public static assessReturnRisk(reasonText: string): ReturnRiskAssessment {
    const lower = reasonText.toLowerCase()

    let category: ReturnReasonCategory = 'buyer_remorse'
    let penaltyWeight = 0
    let affectsSellerScore = false
    let requiresFreeze = false

    if (lower.includes('falso') || lower.includes('falsificado') || lower.includes('pirata') || lower.includes('réplica') || lower.includes('fraude')) {
      category = 'counterfeit_or_fraud'
      penaltyWeight = 100
      affectsSellerScore = true
      requiresFreeze = true
    } else if (lower.includes('diferente do anúncio') || lower.includes('não confere') || lower.includes('veio errado') || lower.includes('modelo errado pelo vendedor')) {
      category = 'different_from_listing'
      penaltyWeight = 75
      affectsSellerScore = true
    } else if (lower.includes('defeito') || lower.includes('não funciona') || lower.includes('queimado') || lower.includes('estragado')) {
      category = 'defective_product'
      penaltyWeight = 60
      affectsSellerScore = true
    } else if (lower.includes('quebrado no transporte') || lower.includes('embalagem amassada') || lower.includes('avariado no trânsito')) {
      category = 'damaged_in_transit'
      penaltyWeight = 25
      affectsSellerScore = false // Dano de transporte/logística
    } else {
      // Arrependimento legal (CDC 7 dias), desistência, comprou sem querer
      category = 'buyer_remorse'
      penaltyWeight = 0
      affectsSellerScore = false
    }

    return {
      reason_category: category,
      penalty_weight: penaltyWeight,
      affects_seller_score: affectsSellerScore,
      requires_immediate_freeze: requiresFreeze,
    }
  }
}
