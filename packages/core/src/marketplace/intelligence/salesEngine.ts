/* ==========================================================================
   TAMBLI INTELLIGENCE ENGINE — SALES ENGINE
   Cálculo de marcos históricos de vendas e velocidade de tração (momentum).
   
   Regra: Quantidade vendida histórica e velocidade de vendas não são o mesmo.
   Um produto com 700 vendas históricas fazendo 80 vendas/dia ganha "🔥 Em alta",
   enquanto um com 50.000 vendas estagnado em 3/dia não ganha.
   ========================================================================== */

import { SalesVelocityMetrics } from './types'

export class TambliSalesEngine {
  /**
   * Converte o volume total vendido em um marco auditável respeitoso e limpo.
   */
  public static calculateMilestoneLabel(totalUnitsSold: number): string {
    if (totalUnitsSold <= 0) return ''
    if (totalUnitsSold === 1) return '1 venda'
    if (totalUnitsSold < 5) return `${totalUnitsSold} vendas`
    if (totalUnitsSold < 10) return '5+ vendidos'
    if (totalUnitsSold < 50) return '10+ vendidos'
    if (totalUnitsSold < 100) return '50+ vendidos'
    if (totalUnitsSold < 500) return '100+ vendidos'
    if (totalUnitsSold < 1000) return '500+ vendidos'
    if (totalUnitsSold < 5000) return '+1 mil vendidos'
    if (totalUnitsSold < 10000) return '+5 mil vendidos'
    if (totalUnitsSold < 50000) return '+10 mil vendidos'
    if (totalUnitsSold < 100000) return '+50 mil vendidos'
    if (totalUnitsSold < 1000000) return '+100 mil vendidos'
    return '+1 mi de vendidos'
  }

  /**
   * Avalia a velocidade de vendas (momentum) e determina se o item está em alta.
   */
  public static computeSalesVelocity(params: {
    totalUnitsSold: number
    unitsSold24h: number
    unitsSold7d: number
    unitsSold30d: number
  }): SalesVelocityMetrics {
    const { totalUnitsSold, unitsSold24h, unitsSold7d, unitsSold30d } = params
    const dailyAverage30d = Math.max(unitsSold30d / 30, 0.1)
    const velocityRatio = unitsSold24h / dailyAverage30d

    // "🔥 Em alta": Se vendeu ao menos 8 unidades nas últimas 24h E a velocidade for pelo menos 2.2x a média histórica recente
    const isTrending = unitsSold24h >= 8 && velocityRatio >= 2.2

    // "🚀 Vendendo rápido": Se teve pico de vendas imediatas (ex: >= 20 unidades em 24h)
    const isSellingFast = unitsSold24h >= 20

    const milestoneLabel = this.calculateMilestoneLabel(totalUnitsSold)

    return {
      total_units_sold: totalUnitsSold,
      units_sold_24h: unitsSold24h,
      units_sold_7d: unitsSold7d,
      units_sold_30d: unitsSold30d,
      daily_average_30d: Number(dailyAverage30d.toFixed(2)),
      velocity_ratio: Number(velocityRatio.toFixed(2)),
      milestone_label: milestoneLabel,
      is_trending: isTrending,
      is_selling_fast: isSellingFast,
    }
  }
}
