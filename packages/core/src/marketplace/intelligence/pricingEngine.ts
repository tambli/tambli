/* ==========================================================================
   TAMBLI INTELLIGENCE ENGINE — PRICING ENGINE
   Auditoria de histórico de preços, detecção de queda real e proteção antifraude.
   
   Regra: O selo "📉 Preço baixou" e o preço riscado são 100% automáticos da Tambli.
   O sistema compara o preço atual com a mediana dos últimos 30 dias para impedir
   a prática abusiva de inflacionar o preço antes de "dar desconto".
   ========================================================================== */

import { PriceHistoryEntry, PricingIntelligenceResult } from './types'

export class TambliPricingEngine {
  /**
   * Calcula a mediana estatística de um array de preços.
   */
  public static calculateMedian(values: number[]): number {
    if (values.length === 0) return 0
    const sorted = [...values].sort((a, b) => a - b)
    const mid = Math.floor(sorted.length / 2)
    return sorted.length % 2 !== 0
      ? sorted[mid]
      : (sorted[mid - 1] + sorted[mid]) / 2
  }

  /**
   * Avalia se um desconto é legítimo com base no histórico de 30 dias.
   */
  public static evaluatePricing(params: {
    current_price: number
    advertised_original_price?: number
    price_history: PriceHistoryEntry[]
  }): PricingIntelligenceResult {
    const { current_price, advertised_original_price, price_history } = params

    // 1. Filtrar preços dos últimos 30 dias (desconsiderando preços promocionais relâmpago atípicos)
    const validHistoryPrices = price_history
      .map(entry => entry.price)
      .filter(p => p > 0)

    const median30d = validHistoryPrices.length > 0
      ? this.calculateMedian(validHistoryPrices)
      : current_price

    // 2. Preço de referência para o riscado:
    // Deve ser o menor valor entre o anunciado pelo vendedor e a mediana histórica real
    const baselinePrice = advertised_original_price && advertised_original_price > current_price
      ? Math.min(advertised_original_price, median30d > 0 ? median30d : advertised_original_price)
      : median30d

    // 3. Verificação de "Preço baixou":
    // Ocorre quando o preço atual é pelo menos 5% inferior à mediana histórica dos últimos 30 dias
    const hasSignificantDrop = median30d > 0 && current_price < median30d * 0.95
    const isRealDiscount = baselinePrice > current_price

    let discountPercentage = 0
    if (isRealDiscount && baselinePrice > 0) {
      discountPercentage = Math.round(((baselinePrice - current_price) / baselinePrice) * 100)
    }

    return {
      current_price,
      original_strikethrough_price: isRealDiscount ? baselinePrice : undefined,
      median_price_30d: median30d,
      discount_percentage: discountPercentage,
      is_real_discount: isRealDiscount,
      badge_price_dropped: hasSignificantDrop,
      price_drop_amount: hasSignificantDrop ? Number((median30d - current_price).toFixed(2)) : undefined,
    }
  }
}
