/* ==========================================================================
   TAMBLI INTELLIGENCE ENGINE — TYPES & DOMAIN CONTRACTS
   Núcleo autônomo de inteligência comercial, ranking, reputação e exposição.
   
   Princípio Soberano:
   - O vendedor configura ações comerciais (preço, desconto, estoque, campanhas).
   - A Tambli concede mérito, ranking e selos automaticamente via dados auditáveis.
   ========================================================================== */

export type ReputationTier = 'excellent' | 'good' | 'warning' | 'poor' | 'critical'

export interface SellerScoreDetails {
  seller_id: string
  on_time_delivery_rate: number    // 0 to 100 (%)
  cancellation_rate: number        // 0 to 100 (%) iniciados pelo vendedor
  complaint_rate: number           // 0 to 100 (%) mediações abertas
  seller_fault_return_rate: number // 0 to 100 (%) devoluções por culpa do lojista
  avg_response_time_minutes: number
  overall_score: number            // 0 to 100
  tier: ReputationTier
  exposure_multiplier: number      // 1.25 (excelente), 1.0 (boa), 0.75 (atenção), 0.35 (ruim), 0.0 (crítica)
  can_receive_highlights: boolean
  action_needed?: string
}

export interface ProductScoreDetails {
  product_id: string
  ctr: number                      // 0 to 1 (Click-Through Rate)
  conversion_rate: number          // 0 to 1 (Vendas / Visitas)
  avg_rating: number               // 1.0 to 5.0
  review_count: number
  return_rate: number              // 0 to 100 (%)
  cancellation_rate: number        // 0 to 100 (%)
  listing_quality_score: number    // 0 to 100 (fotos em alta, ficha técnica completa)
  overall_score: number            // 0 to 100
}

export interface SalesVelocityMetrics {
  total_units_sold: number
  units_sold_24h: number
  units_sold_7d: number
  units_sold_30d: number
  daily_average_30d: number
  velocity_ratio: number           // ratio: (vendas 24h) / (média diária 30d)
  milestone_label: string          // "+10 mil vendidos", "100+ vendidos", etc.
  is_trending: boolean             // 🔥 Em alta (aceleração repentina de vendas)
  is_selling_fast: boolean         // 🚀 Vendendo rápido (alto volume recente)
}

export interface PriceHistoryEntry {
  price: number
  recorded_at: string              // ISO timestamp
  seller_id: string
  is_promotional: boolean
}

export interface PricingIntelligenceResult {
  current_price: number
  original_strikethrough_price?: number
  median_price_30d: number
  discount_percentage: number
  is_real_discount: boolean        // true se desconto for sobre preço histórico real
  badge_price_dropped: boolean     // 📉 Preço baixou
  price_drop_amount?: number
}

export interface FlashOfferEligibility {
  eligible: boolean
  reasons_disqualified?: string[]
}

export interface FlashOfferActiveState {
  is_active: boolean
  promotional_price: number
  original_price: number
  discount_percentage: number
  allocated_stock: number
  sold_units: number
  percent_sold: number             // ex: 73% vendidos
  starts_at: string
  ends_at: string
  time_remaining_formatted: string // ex: "02:31:42 restantes"
}

export interface CategoryRankingResult {
  category_id: string
  category_name: string
  subcategory_name?: string
  position?: number               // 1 = 🥇 1º Mais vendido
  is_category_best_seller: boolean
  badge_label?: string             // "🥇 1º Mais vendido em Furadeiras" ou "🔥 Entre os mais vendidos"
}

export interface LogisticsSlaDetails {
  shipping_method: string          // "Tambli Rápido"
  carrier_on_time_rate: number     // histórico real auditado (%)
  is_tambli_rapido_eligible: boolean // >= 95% de pontualidade real
  delivery_badge: string           // "Entrega rápida amanhã", "Chegará em 2 dias"
  free_shipping: boolean
}

export type ReturnReasonCategory =
  | 'buyer_remorse'               // "Comprei tamanho/modelo errado" -> peso neutro (0)
  | 'damaged_in_transit'          // "Chegou quebrado / embalagem danificada" -> peso moderado (logística)
  | 'defective_product'           // "Não funciona / com defeito" -> peso alto (vendedor/produto)
  | 'different_from_listing'      // "Diferente do anúncio" -> peso alto (vendedor)
  | 'counterfeit_or_fraud'        // "Falsificado / suspeita de fraude" -> peso crítico (bloqueio imediato)

export interface ReturnRiskAssessment {
  reason_category: ReturnReasonCategory
  penalty_weight: number          // 0 a 100
  affects_seller_score: boolean
  requires_immediate_freeze: boolean
}

export interface RankingScoreComponents {
  search_relevance: number         // 25% (0-100)
  conversion_weight: number        // 20% (0-100)
  sales_velocity: number           // 15% (0-100)
  seller_score: number             // 10% (0-100)
  product_score: number            // 10% (0-100)
  price_competitiveness: number    // 8%  (0-100)
  delivery_sla: number             // 5%  (0-100)
  stock_health: number             // 4%  (0-100)
  customer_rating: number          // 3%  (0-100)
  total_score: number              // 0-100 pontuação final consolidada
}

/* ── PAYLOAD FINAL DE EXPOSIÇÃO DO PRODUTO (DYNAMIC CARD) ─────────────────── */
export interface ProductExposureBadgePayload {
  product_id: string
  offer_id: string
  seller_id: string
  
  // Selos de Mérito Automáticos (Exclusivos da Tambli)
  primary_badge?: {
    type: 'best_seller' | 'trending' | 'flash_offer' | 'price_drop' | 'top_rated'
    text: string
    color: string
    icon: string
  }
  
  // Prova Social de Vendas
  sales_proof: {
    milestone: string             // "+10 mil vendidos", "840 vendidos"
    rating: number                // 4.8
    review_count: number          // 1284
  }

  // Preço e Condição Comercial
  pricing: {
    final_price: number
    strikethrough_price?: number
    discount_percentage?: number
    price_dropped_badge?: boolean
    installments_text: string     // "10x R$ 27,90 sem juros"
  }

  // Entrega e Logística
  logistics: {
    badge: string                 // "Entrega rápida amanhã"
    free_shipping: boolean
    is_tambli_rapido: boolean
  }

  // Oferta Relâmpago (quando ativa)
  flash_offer?: {
    time_remaining: string
    percent_sold: number
  }

  // Status de Visibilidade e Ranking
  ranking_score: number
  exposure_multiplier: number
  is_suppressed: boolean          // true se Seller Score estiver crítico
}

/* ==========================================================================
   CUSTOMER INTELLIGENCE & PERSONALIZATION ("MOSTRAR MELHOR, NÃO MOSTRAR MAIS")
   ========================================================================== */

export type CustomerIntentStage = 'browsing' | 'comparing' | 'intent_completed' | 'abandoned'

export interface CustomerIntentJourney {
  id: string
  user_id: string
  category_id: string
  category_name: string
  stage: CustomerIntentStage
  viewed_product_ids: string[]
  compared_product_ids: string[]
  purchased_product_id?: string
  last_active_at: string
  suppressed_at?: string
  mute_reason?: 'bought_here' | 'bought_elsewhere' | 'not_interested'
}

export interface SavedItemWatchlist {
  product_id: string
  saved_at_price: number
  watch_price_drop: boolean
  watch_flash_deal: boolean
  watch_back_in_stock: boolean
  watch_faster_shipping: boolean
  created_at: string
}

export interface CustomerCategoryInterest {
  category_id: string
  category_name: string
  affinity_score: number        // 0 a 100
  is_muted_by_user: boolean      // O usuário pode desativar uma categoria explicitamente
}

export type UserFeedbackSignal =
  | 'more_like_this'             // 👍 Quero ver mais
  | 'not_interested'             // 👎 Não tenho interesse
  | 'already_bought'             // ✓ Já comprei (encerra intenção imediatamente)
  | 'never_show_again'           // ✕ Não mostrar novamente
  | 'mute_alerts'                // 🔕 Não me avise sobre isso

export interface ExplainableRecommendation {
  product_id: string
  headline_reason: string        // "Porque você pesquisou ferramentas recentemente"
  sub_reason?: string            // "Boa combinação de preço e entrega entre os produtos que você comparou"
  recommendation_type: 'watch_alert' | 'continue_journey' | 'complementary' | 'discovery'
  exposure_payload: ProductExposureBadgePayload
}

export type NotificationReasonLevel =
  | 'transactional'              // Essencial: pedido pago, despachado, entregue
  | 'intent_change'              // Baseada em evento do item: "A TV que você salvou baixou R$ 300"
  | 'discovery'                  // Contextual: "Achamos algo para você com base nas suas ferramentas"
  | 'opportunity'                // Mudança real: "Um item que você acompanhava entrou em Oferta Relâmpago"

export interface SmartCustomerNotification {
  id: string
  user_id: string
  level: NotificationReasonLevel
  title: string
  body: string
  product_id?: string
  action_url: string
  created_at: string
  read: boolean
}

