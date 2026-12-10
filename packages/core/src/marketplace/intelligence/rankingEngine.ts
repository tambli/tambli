/* ==========================================================================
   TAMBLI INTELLIGENCE ENGINE — RANKING ENGINE
   Cálculo algorítmico de posicionamento na busca, categorias e atribuição de
   selos de "Mais Vendido" relativos por categoria/subcategoria.
   
   Fórmula Oficial:
   Ranking Score = 
     25% relevância da busca + 
     20% conversão + 
     15% velocidade de vendas + 
     10% Seller Score + 
     10% Product Score + 
     8% preço competitivo + 
     5% entrega rápida + 
     4% disponibilidade de estoque + 
     3% avaliação de clientes
   ========================================================================== */

import { RankingScoreComponents, CategoryRankingResult } from './types'

export class TambliRankingEngine {
  /**
   * Calcula o Ranking Score ponderado para ordenação na busca e catálogo.
   */
  public static computeRankingScore(inputs: {
    search_relevance: number      // 0 a 100
    conversion_rate: number       // 0 a 1 (normalizado para 0-100)
    sales_velocity_ratio: number  // ratio (1.0 = normal, 2.0 = dobro)
    seller_score: number          // 0 a 100
    product_score: number         // 0 a 100
    price_competitiveness: number // 0 a 100
    delivery_sla_rate: number     // 0 a 100
    stock_available: number       // unidades
    avg_rating: number            // 1.0 a 5.0
    exposure_multiplier: number   // 0.0 a 1.25
  }): RankingScoreComponents {
    // Normalizações para a escala 0 a 100:
    const searchRelevance = Math.min(Math.max(inputs.search_relevance, 0), 100)
    const conversionScore = Math.min(Math.max((inputs.conversion_rate / 0.06) * 100, 0), 100)
    const velocityScore = Math.min(Math.max((inputs.sales_velocity_ratio / 3.0) * 100, 0), 100)
    const sellerScore = Math.min(Math.max(inputs.seller_score, 0), 100)
    const productScore = Math.min(Math.max(inputs.product_score, 0), 100)
    const priceScore = Math.min(Math.max(inputs.price_competitiveness, 0), 100)
    const deliveryScore = Math.min(Math.max(inputs.delivery_sla_rate, 0), 100)
    const stockScore = inputs.stock_available > 20 ? 100 : inputs.stock_available > 5 ? 75 : inputs.stock_available > 0 ? 40 : 0
    const ratingScore = Math.min(Math.max((inputs.avg_rating / 5.0) * 100, 0), 100)

    const rawScore = 
      (searchRelevance * 0.25) +
      (conversionScore * 0.20) +
      (velocityScore * 0.15) +
      (sellerScore * 0.10) +
      (productScore * 0.10) +
      (priceScore * 0.08) +
      (deliveryScore * 0.05) +
      (stockScore * 0.04) +
      (ratingScore * 0.03)

    // Aplica o multiplicador de reputação do lojista (sellers críticos caem para 0)
    const finalScore = Number((rawScore * inputs.exposure_multiplier).toFixed(2))

    return {
      search_relevance: Number(searchRelevance.toFixed(1)),
      conversion_weight: Number(conversionScore.toFixed(1)),
      sales_velocity: Number(velocityScore.toFixed(1)),
      seller_score: Number(sellerScore.toFixed(1)),
      product_score: Number(productScore.toFixed(1)),
      price_competitiveness: Number(priceScore.toFixed(1)),
      delivery_sla: Number(deliveryScore.toFixed(1)),
      stock_health: Number(stockScore.toFixed(1)),
      customer_rating: Number(ratingScore.toFixed(1)),
      total_score: Math.min(finalScore, 100),
    }
  }

  /**
   * Atribui posições de "Mais Vendido" relativo ao ranking da categoria.
   * Não fixa em números absolutos (como "15 vendas"), mas analisa a concorrência direta.
   */
  public static computeCategoryRankings(categoryItems: {
    product_id: string
    category_id: string
    category_name: string
    subcategory_name?: string
    sales_units_30d: number
  }[]): Map<string, CategoryRankingResult> {
    const results = new Map<string, CategoryRankingResult>()

    // Ordenar decrescente por vendas na categoria
    const sorted = [...categoryItems].sort((a, b) => b.sales_units_30d - a.sales_units_30d)
    const totalItems = sorted.length

    sorted.forEach((item, index) => {
      const position = index + 1
      const isTopSeller = item.sales_units_30d >= 10 && position <= 3
      const isTop5Percent = totalItems >= 10 && position <= Math.ceil(totalItems * 0.05)

      let badgeLabel: string | undefined
      if (position === 1 && item.sales_units_30d >= 15) {
        badgeLabel = `🥇 1º Mais vendido em ${item.subcategory_name || item.category_name}`
      } else if (position === 2 && item.sales_units_30d >= 12) {
        badgeLabel = `🥈 2º Mais vendido em ${item.subcategory_name || item.category_name}`
      } else if (position === 3 && item.sales_units_30d >= 10) {
        badgeLabel = `🥉 3º Mais vendido em ${item.subcategory_name || item.category_name}`
      } else if (isTop5Percent && item.sales_units_30d >= 8) {
        badgeLabel = `🔥 Entre os mais vendidos`
      }

      results.set(item.product_id, {
        category_id: item.category_id,
        category_name: item.category_name,
        subcategory_name: item.subcategory_name,
        position: isTopSeller ? position : undefined,
        is_category_best_seller: isTopSeller || isTop5Percent,
        badge_label: badgeLabel,
      })
    })

    return results
  }
}
