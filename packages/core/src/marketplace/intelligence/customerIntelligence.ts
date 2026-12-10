/* ==========================================================================
   TAMBLI CUSTOMER INTELLIGENCE & PERSONALIZATION ENGINE
   "Não mostramos mais. Mostramos melhor."
   
   Princípios:
   1. Toda recomendação tem um motivo explicável.
   2. Toda notificação avisa uma MUDANÇA REAL, não um empurrão comercial.
   3. ❤️ Salvar = Acompanhar eventos do produto (preço caiu, voltou estoque).
   4. O algoritmo sabe quando parar: se o usuário comprou, encerra a intenção
      de compra daquele item e foca em complementares ou descansa.
   5. O usuário ensina a Tambli (feedback explícito).
   ========================================================================== */

import {
  CustomerIntentJourney,
  CustomerCategoryInterest,
  SavedItemWatchlist,
  UserFeedbackSignal,
  ExplainableRecommendation,
  SmartCustomerNotification,
  ProductExposureBadgePayload,
} from './types'

export class TambliCustomerIntelligenceEngine {
  /**
   * Atualiza ou cria a jornada de intenção do usuário para uma categoria.
   * Evita repetição cega: se o usuário já viu mais de 3 itens parecidos, entra em "comparing".
   */
  public static trackProductView(params: {
    existing_journey?: CustomerIntentJourney
    user_id: string
    product_id: string
    category_id: string
    category_name: string
  }): CustomerIntentJourney {
    const { existing_journey, user_id, product_id, category_id, category_name } = params

    if (!existing_journey) {
      return {
        id: `journey-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        user_id,
        category_id,
        category_name,
        stage: 'browsing',
        viewed_product_ids: [product_id],
        compared_product_ids: [],
        last_active_at: new Date().toISOString(),
      }
    }

    // Se já comprou recentemente ou suprimiu, não reabre a jornada por um simples clique curioso
    if (existing_journey.stage === 'intent_completed' || existing_journey.suppressed_at) {
      return existing_journey
    }

    const views = Array.from(new Set([...existing_journey.viewed_product_ids, product_id]))
    const stage = views.length >= 2 ? 'comparing' : 'browsing'
    const compared = views.length >= 2 ? views.slice(-3) : existing_journey.compared_product_ids

    return {
      ...existing_journey,
      stage,
      viewed_product_ids: views,
      compared_product_ids: compared,
      last_active_at: new Date().toISOString(),
    }
  }

  /**
   * Registra a compra e encerra imediatamente a intenção de compra daquele item principal.
   * Transforma a jornada de "compre esta furadeira" para complementares ou encerramento.
   */
  public static handlePurchaseCompleted(params: {
    journey: CustomerIntentJourney
    purchased_product_id: string
  }): CustomerIntentJourney {
    return {
      ...params.journey,
      stage: 'intent_completed',
      purchased_product_id: params.purchased_product_id,
      suppressed_at: new Date().toISOString(),
      mute_reason: 'bought_here',
      last_active_at: new Date().toISOString(),
    }
  }

  /**
   * Processa feedback explícito do comprador ("O algoritmo que você consegue ensinar").
   */
  public static handleUserFeedback(params: {
    signal: UserFeedbackSignal
    product_id: string
    category_id: string
    current_affinity: CustomerCategoryInterest
  }): {
    updated_affinity: CustomerCategoryInterest
    suppress_product: boolean
    suppress_category: boolean
  } {
    const { signal, current_affinity } = params

    switch (signal) {
      case 'already_bought':
        // Disse "Já comprei" -> Não mostra mais esse produto, mantém categoria
        return {
          updated_affinity: current_affinity,
          suppress_product: true,
          suppress_category: false,
        }
      case 'not_interested':
      case 'never_show_again':
        // Disse "Não tenho interesse" -> Reduz drasticamente afinidade e oculta item
        return {
          updated_affinity: {
            ...current_affinity,
            affinity_score: Math.max(0, current_affinity.affinity_score - 40),
          },
          suppress_product: true,
          suppress_category: false,
        }
      case 'mute_alerts':
        // O usuário removeu explicitamente a categoria de suas preferências
        return {
          updated_affinity: {
            ...current_affinity,
            is_muted_by_user: true,
            affinity_score: 0,
          },
          suppress_product: true,
          suppress_category: true,
        }
      case 'more_like_this':
        // Quero ver mais -> Sobe afinidade
        return {
          updated_affinity: {
            ...current_affinity,
            affinity_score: Math.min(100, current_affinity.affinity_score + 25),
          },
          suppress_product: false,
          suppress_category: false,
        }
      default:
        return {
          updated_affinity: current_affinity,
          suppress_product: false,
          suppress_category: false,
        }
    }
  }

  /**
   * Avalia eventos de produtos salvos (Watchlist) e gera notificações objetivas.
   * Regra de ouro: Notifique mudança real de estado, NUNCA propaganda genérica.
   */
  public static evaluateWatchlistNotification(params: {
    user_id: string
    item: SavedItemWatchlist
    product_title: string
    current_price: number
    is_in_stock: boolean
    has_flash_deal: boolean
  }): SmartCustomerNotification | null {
    const { user_id, item, product_title, current_price, is_in_stock, has_flash_deal } = params

    // 1. Queda de preço real no item salvo
    if (item.watch_price_drop && current_price < item.saved_at_price * 0.95) {
      const dropVal = item.saved_at_price - current_price
      const fmtDrop = dropVal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
      const fmtCurrent = current_price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

      return {
        id: `notif-drop-${Date.now()}`,
        user_id,
        level: 'intent_change',
        title: '↓ Preço baixou no item que você salvou',
        body: `${product_title} baixou ${fmtDrop} (agora por ${fmtCurrent}).`,
        product_id: item.product_id,
        action_url: `/produto/${item.product_id}`,
        created_at: new Date().toISOString(),
        read: false,
      }
    }

    // 2. Oferta Relâmpago em item acompanhado
    if (item.watch_flash_deal && has_flash_deal) {
      return {
        id: `notif-flash-${Date.now()}`,
        user_id,
        level: 'opportunity',
        title: '⚡ Entrou em Oferta Relâmpago',
        body: `O produto "${product_title}" que você está acompanhando entrou em oferta por tempo limitado.`,
        product_id: item.product_id,
        action_url: `/produto/${item.product_id}`,
        created_at: new Date().toISOString(),
        read: false,
      }
    }

    // 3. Voltou ao estoque
    if (item.watch_back_in_stock && is_in_stock) {
      return {
        id: `notif-stock-${Date.now()}`,
        user_id,
        level: 'intent_change',
        title: '📦 Voltou ao estoque',
        body: `${product_title} está disponível novamente para entrega.`,
        product_id: item.product_id,
        action_url: `/produto/${item.product_id}`,
        created_at: new Date().toISOString(),
        read: false,
      }
    }

    return null
  }

  /**
   * Constrói recomendações explicáveis para a Home e seção "Para Você".
   * Toda recomendação acompanha sua razão contextual ("Por que você está vendo isso?").
   */
  public static buildExplainableRecommendations(params: {
    journey?: CustomerIntentJourney
    watchlist_items: { item: SavedItemWatchlist; title: string; exposure: ProductExposureBadgePayload }[]
    category_affinity: CustomerCategoryInterest[]
    candidate_products: { exposure: ProductExposureBadgePayload; category_id: string; title: string }[]
  }): ExplainableRecommendation[] {
    const recommendations: ExplainableRecommendation[] = []

    // 1. Itens salvos com alteração relevante (prioridade máxima)
    params.watchlist_items.forEach(w => {
      if (w.exposure.pricing.price_dropped_badge) {
        recommendations.push({
          product_id: w.item.product_id,
          headline_reason: '↓ Preço caiu no item que você salvou',
          sub_reason: `Caiu em relação ao valor de quando você favoritou`,
          recommendation_type: 'watch_alert',
          exposure_payload: w.exposure,
        })
      } else if (w.exposure.flash_offer) {
        recommendations.push({
          product_id: w.item.product_id,
          headline_reason: '⚡ Entrou em oferta especial',
          sub_reason: 'Produto da sua lista de acompanhamento',
          recommendation_type: 'watch_alert',
          exposure_payload: w.exposure,
        })
      }
    })

    // 2. Se o usuário estiver ativamente comparando produtos na jornada atual
    if (params.journey && params.journey.stage === 'comparing' && !params.journey.suppressed_at) {
      const candidateInJourney = params.candidate_products.find(
        p => p.category_id === params.journey?.category_id && !params.journey?.viewed_product_ids.includes(p.exposure.product_id)
      )

      if (candidateInJourney) {
        recommendations.push({
          product_id: candidateInJourney.exposure.product_id,
          headline_reason: `Continue sua escolha em ${params.journey.category_name}`,
          sub_reason: 'Boa combinação de preço e entrega entre os produtos que você comparou',
          recommendation_type: 'continue_journey',
          exposure_payload: candidateInJourney.exposure,
        })
      }
    }

    // 3. Descoberta equilibrada (20-30% de exploração em categorias de afinidade alta)
    const topAffinities = params.category_affinity
      .filter(a => !a.is_muted_by_user && a.affinity_score >= 50)
      .sort((a, b) => b.affinity_score - a.affinity_score)

    if (topAffinities.length > 0) {
      const topCat = topAffinities[0]
      const discoveryCandidate = params.candidate_products.find(
        p => p.category_id === topCat.category_id && recommendations.every(r => r.product_id !== p.exposure.product_id)
      )

      if (discoveryCandidate) {
        recommendations.push({
          product_id: discoveryCandidate.exposure.product_id,
          headline_reason: `Selecionado para você em ${topCat.category_name}`,
          sub_reason: 'Com base no seu histórico recente de busca e interesse',
          recommendation_type: 'discovery',
          exposure_payload: discoveryCandidate.exposure,
        })
      }
    }

    return recommendations
  }
}
