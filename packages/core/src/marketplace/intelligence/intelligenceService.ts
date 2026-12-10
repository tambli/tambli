/* ==========================================================================
   TAMBLI INTELLIGENCE ENGINE — CORE ORCHESTRATOR
   Serviço mestre que combina todos os subsistemas de inteligência e gera
   o payload dinâmico para os cards de produtos e as coleções autônomas da Home.
   ========================================================================== */

import {
  ProductExposureBadgePayload,
  SellerScoreDetails,
  ProductScoreDetails,
  CategoryRankingResult,
} from './types'

export type {
  ProductExposureBadgePayload,
  SellerScoreDetails,
  ProductScoreDetails,
  CategoryRankingResult,
}
import { TambliSalesEngine } from './salesEngine'
import { TambliReputationEngine } from './reputationEngine'
import { TambliPricingEngine } from './pricingEngine'
import { TambliPromotionEngine } from './promotionEngine'
import { TambliRankingEngine } from './rankingEngine'
import { TambliLogisticsEngine } from './logisticsEngine'

export interface ProductIntelligenceInput {
  product_id: string
  offer_id: string
  seller_id: string
  category_id: string
  category_name: string
  subcategory_name?: string

  // Dados Comerciais
  current_price: number
  advertised_original_price?: number
  price_history: { price: number; recorded_at: string; seller_id: string; is_promotional: boolean }[]
  installments_max: number

  // Métricas de Vendas
  total_units_sold: number
  units_sold_24h: number
  units_sold_7d: number
  units_sold_30d: number
  ctr: number
  conversion_rate: number

  // Avaliações
  avg_rating: number
  review_count: number

  // Estoque
  stock_available: number

  // Logística
  declared_lead_time_days: number
  historical_on_time_rate: number
  free_shipping: boolean

  // Reputação do Lojista
  seller_metrics: {
    on_time_delivery_rate: number
    cancellation_rate: number
    complaint_rate: number
    seller_fault_return_rate: number
    avg_response_time_minutes: number
  }

  // Oferta Relâmpago (opcional)
  flash_offer?: {
    promotional_price: number
    allocated_stock: number
    sold_units: number
    starts_at_iso: string
    ends_at_iso: string
  }
}

export class TambliIntelligenceService {
  /**
   * Constrói o payload dinâmico completo de exposição para um produto.
   * Utilizado pelos componentes de Card no SITE, na Busca e no Marketplace.
   */
  public static resolveProductExposure(
    input: ProductIntelligenceInput,
    categoryRankings?: Map<string, CategoryRankingResult>
  ): ProductExposureBadgePayload {
    // 1. Reputação do Lojista (Seller Score)
    const sellerScore: SellerScoreDetails = TambliReputationEngine.computeSellerScore({
      seller_id: input.seller_id,
      ...input.seller_metrics,
    })

    // 2. Saúde do Anúncio (Product Score)
    const productScore: ProductScoreDetails = TambliReputationEngine.computeProductScore({
      product_id: input.product_id,
      ctr: input.ctr,
      conversion_rate: input.conversion_rate,
      avg_rating: input.avg_rating,
      review_count: input.review_count,
      return_rate: 1.2,
      cancellation_rate: 0.5,
      listing_quality_score: 95,
    })

    // 3. Velocidade e Tração de Vendas
    const salesMetrics = TambliSalesEngine.computeSalesVelocity({
      totalUnitsSold: input.total_units_sold,
      unitsSold24h: input.units_sold_24h,
      unitsSold7d: input.units_sold_7d,
      unitsSold30d: input.units_sold_30d,
    })

    // 4. Inteligência de Preços e Antifraude
    const pricing = TambliPricingEngine.evaluatePricing({
      current_price: input.current_price,
      advertised_original_price: input.advertised_original_price,
      price_history: input.price_history,
    })

    // 5. Logística e "Tambli Rápido"
    const logistics = TambliLogisticsEngine.evaluateLogistics({
      declared_lead_time_days: input.declared_lead_time_days,
      historical_on_time_rate: input.historical_on_time_rate,
      free_shipping_threshold_met: input.free_shipping,
      has_same_day_dispatch_cutoff: input.declared_lead_time_days <= 1,
    })

    // 6. Oferta Relâmpago (se existir e estiver ativa)
    let flashOfferActive = null
    if (input.flash_offer) {
      const eligibility = TambliPromotionEngine.validateFlashOfferEligibility({
        sellerScore,
        productScore,
        allocated_stock: input.flash_offer.allocated_stock,
        available_physical_stock: input.stock_available,
        promotional_price: input.flash_offer.promotional_price,
        median_30d_price: pricing.median_price_30d,
        duration_hours: 12,
      })

      if (eligibility.eligible) {
        flashOfferActive = TambliPromotionEngine.computeFlashOfferState({
          promotional_price: input.flash_offer.promotional_price,
          original_price: input.current_price,
          allocated_stock: input.flash_offer.allocated_stock,
          sold_units: input.flash_offer.sold_units,
          starts_at_iso: input.flash_offer.starts_at_iso,
          ends_at_iso: input.flash_offer.ends_at_iso,
        })
      }
    }

    // 7. Ranking Geral Ponderado
    const rankingComponents = TambliRankingEngine.computeRankingScore({
      search_relevance: 90,
      conversion_rate: input.conversion_rate,
      sales_velocity_ratio: salesMetrics.velocity_ratio,
      seller_score: sellerScore.overall_score,
      product_score: productScore.overall_score,
      price_competitiveness: pricing.is_real_discount ? 95 : 75,
      delivery_sla_rate: logistics.carrier_on_time_rate,
      stock_available: input.stock_available,
      avg_rating: input.avg_rating,
      exposure_multiplier: sellerScore.exposure_multiplier,
    })

    // 8. Decisão do Selo Primário por Precedência de Mérito
    const categoryRank = categoryRankings?.get(input.product_id)

    let primaryBadge: ProductExposureBadgePayload['primary_badge'] = undefined

    if (flashOfferActive && flashOfferActive.is_active) {
      primaryBadge = {
        type: 'flash_offer',
        text: '⚡ OFERTA RELÂMPAGO',
        color: '#E11D48',
        icon: 'Zap',
      }
    } else if (categoryRank?.badge_label) {
      primaryBadge = {
        type: 'best_seller',
        text: categoryRank.badge_label.toUpperCase(),
        color: '#EA580C',
        icon: 'Trophy',
      }
    } else if (salesMetrics.is_trending) {
      primaryBadge = {
        type: 'trending',
        text: '🔥 EM ALTA',
        color: '#D97706',
        icon: 'Flame',
      }
    } else if (pricing.badge_price_dropped) {
      primaryBadge = {
        type: 'price_drop',
        text: '📉 PREÇO BAIXOU',
        color: '#059669',
        icon: 'TrendingDown',
      }
    } else if (input.avg_rating >= 4.8 && input.review_count >= 50) {
      primaryBadge = {
        type: 'top_rated',
        text: '⭐ BEM AVALIADO',
        color: '#2563EB',
        icon: 'Star',
      }
    }

    // Formatação de parcelas
    const finalPrice = flashOfferActive ? flashOfferActive.promotional_price : input.current_price
    const installmentValue = (finalPrice / input.installments_max).toFixed(2).replace('.', ',')
    const installmentsText = `${input.installments_max}x R$ ${installmentValue} sem juros`

    return {
      product_id: input.product_id,
      offer_id: input.offer_id,
      seller_id: input.seller_id,
      primary_badge: primaryBadge,
      sales_proof: {
        milestone: salesMetrics.milestone_label,
        rating: input.avg_rating,
        review_count: input.review_count,
      },
      pricing: {
        final_price: finalPrice,
        strikethrough_price: pricing.original_strikethrough_price,
        discount_percentage: flashOfferActive ? flashOfferActive.discount_percentage : pricing.discount_percentage,
        price_dropped_badge: pricing.badge_price_dropped,
        installments_text: installmentsText,
      },
      logistics: {
        badge: logistics.delivery_badge,
        free_shipping: logistics.free_shipping,
        is_tambli_rapido: logistics.is_tambli_rapido_eligible,
      },
      flash_offer: flashOfferActive
        ? {
            time_remaining: flashOfferActive.time_remaining_formatted,
            percent_sold: flashOfferActive.percent_sold,
          }
        : undefined,
      ranking_score: rankingComponents.total_score,
      exposure_multiplier: sellerScore.exposure_multiplier,
      is_suppressed: sellerScore.overall_score < 40,
    }
  }

  /**
   * Monta as coleções autônomas da Home com base nas decisões automáticas do motor.
   */
  public static buildAutonomousHomeCollections(items: ProductExposureBadgePayload[]): {
    trending_now: ProductExposureBadgePayload[]
    best_sellers: ProductExposureBadgePayload[]
    price_drops: ProductExposureBadgePayload[]
    flash_offers: ProductExposureBadgePayload[]
    fast_delivery: ProductExposureBadgePayload[]
    top_rated: ProductExposureBadgePayload[]
  } {
    return {
      trending_now: items.filter(i => i.primary_badge?.type === 'trending'),
      best_sellers: items.filter(i => i.primary_badge?.type === 'best_seller'),
      price_drops: items.filter(i => i.pricing.price_dropped_badge),
      flash_offers: items.filter(i => i.flash_offer !== undefined),
      fast_delivery: items.filter(i => i.logistics.is_tambli_rapido),
      top_rated: items.filter(i => i.sales_proof.rating >= 4.7 && i.sales_proof.review_count >= 10),
    }
  }
}
