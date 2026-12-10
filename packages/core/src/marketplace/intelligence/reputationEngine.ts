/* ==========================================================================
   TAMBLI INTELLIGENCE ENGINE — REPUTATION ENGINE
   Auditoria de saúde da conta (Seller Score) e saúde do anúncio (Product Score).
   
   Regra: Reputação baixa reduz exposição automaticamente:
   - 90-100: Excelente (exposição normal + prioridade de destaques)
   - 75-89:  Boa (exposição normal)
   - 60-74:  Atenção (redução moderada)
   - 40-59:  Ruim (grande redução de exposição)
   - 0-39:   Crítica (pausa automática de anúncios e envio para compliance)
   ========================================================================== */

import { SellerScoreDetails, ProductScoreDetails, ReputationTier } from './types'

export class TambliReputationEngine {
  /**
   * Calcula o Seller Score (0 a 100) com base em métricas operacionais auditáveis.
   */
  public static computeSellerScore(metrics: {
    seller_id: string
    on_time_delivery_rate: number    // % (ex: 98.5)
    cancellation_rate: number        // % cancelados pelo vendedor (ex: 1.2)
    complaint_rate: number           // % de pedidos com mediação aberta (ex: 0.8)
    seller_fault_return_rate: number // % de devoluções com laudo contra o lojista (ex: 0.5)
    avg_response_time_minutes: number
  }): SellerScoreDetails {
    const {
      seller_id,
      on_time_delivery_rate,
      cancellation_rate,
      complaint_rate,
      seller_fault_return_rate,
      avg_response_time_minutes,
    } = metrics

    // 1. Pontualidade (Peso 35%)
    const pontualidadeScore = Math.min(Math.max(on_time_delivery_rate, 0), 100) * 0.35

    // 2. Cancelamentos do vendedor (Peso 25%) — tolerância zero para cancelamento unilateral
    const cancellationPenalty = Math.max(0, 100 - cancellation_rate * 8) * 0.25

    // 3. Mediações e reclamações (Peso 20%)
    const complaintPenalty = Math.max(0, 100 - complaint_rate * 6) * 0.20

    // 4. Devoluções por defeito/divergência (Peso 15%)
    const returnPenalty = Math.max(0, 100 - seller_fault_return_rate * 5) * 0.15

    // 5. Tempo de resposta a perguntas e mensagens (Peso 5%)
    let responseScore = 100
    if (avg_response_time_minutes > 720) responseScore = 30 // > 12h
    else if (avg_response_time_minutes > 180) responseScore = 60 // 3h a 12h
    else if (avg_response_time_minutes > 60) responseScore = 85 // 1h a 3h
    const responsePart = responseScore * 0.05

    const overallScore = Math.round(
      pontualidadeScore + cancellationPenalty + complaintPenalty + returnPenalty + responsePart
    )

    let tier: ReputationTier = 'good'
    let exposureMultiplier = 1.0
    let canReceiveHighlights = false
    let actionNeeded: string | undefined

    if (overallScore >= 90) {
      tier = 'excellent'
      exposureMultiplier = 1.25
      canReceiveHighlights = true
    } else if (overallScore >= 75) {
      tier = 'good'
      exposureMultiplier = 1.0
      canReceiveHighlights = true
    } else if (overallScore >= 60) {
      tier = 'warning'
      exposureMultiplier = 0.75
      actionNeeded = 'Atenção aos atrasos de envio e tempo de resposta'
    } else if (overallScore >= 40) {
      tier = 'poor'
      exposureMultiplier = 0.35
      actionNeeded = 'Alto índice de reclamações ou cancelamentos; exposição reduzida'
    } else {
      tier = 'critical'
      exposureMultiplier = 0.0
      actionNeeded = 'Conta em nível crítico. Anúncios pausados para revisão de segurança'
    }

    return {
      seller_id,
      on_time_delivery_rate,
      cancellation_rate,
      complaint_rate,
      seller_fault_return_rate,
      avg_response_time_minutes,
      overall_score: overallScore,
      tier,
      exposure_multiplier: exposureMultiplier,
      can_receive_highlights: canReceiveHighlights,
      action_needed: actionNeeded,
    }
  }

  /**
   * Calcula o Product Score (0 a 100) específico daquele anúncio.
   */
  public static computeProductScore(metrics: {
    product_id: string
    ctr: number                  // Ex: 0.035 (3.5%)
    conversion_rate: number      // Ex: 0.042 (4.2%)
    avg_rating: number           // 1.0 a 5.0
    review_count: number
    return_rate: number          // % (ex: 1.5%)
    cancellation_rate: number    // % (ex: 0.8%)
    listing_quality_score: number // 0 a 100 (qualidade de fotos, especificações)
  }): ProductScoreDetails {
    const {
      product_id,
      ctr,
      conversion_rate,
      avg_rating,
      review_count,
      return_rate,
      cancellation_rate,
      listing_quality_score,
    } = metrics

    // 1. Conversão (Peso 30%)
    const convScore = Math.min(Math.max((conversion_rate / 0.05) * 100, 0), 100) * 0.30

    // 2. Avaliação de clientes (Peso 25%) — ponderada pelo volume de reviews
    const ratingConfidence = Math.min(review_count / 30, 1.0)
    const ratingScore = ((avg_rating / 5.0) * 100 * ratingConfidence + (1 - ratingConfidence) * 80) * 0.25

    // 3. Taxa de devolução inversa (Peso 20%)
    const returnScore = Math.max(0, 100 - return_rate * 5) * 0.20

    // 4. Qualidade cadastral do anúncio (Peso 15%)
    const qualityScore = Math.min(Math.max(listing_quality_score, 0), 100) * 0.15

    // 5. CTR / Interesse inicial (Peso 10%)
    const ctrScore = Math.min(Math.max((ctr / 0.04) * 100, 0), 100) * 0.10

    const overall = Math.round(convScore + ratingScore + returnScore + qualityScore + ctrScore)

    return {
      product_id,
      ctr,
      conversion_rate,
      avg_rating,
      review_count,
      return_rate,
      cancellation_rate,
      listing_quality_score,
      overall_score: overall,
    }
  }
}
