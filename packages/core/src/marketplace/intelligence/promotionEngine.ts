/* ==========================================================================
   TAMBLI INTELLIGENCE ENGINE — PROMOTION ENGINE
   Validação de elegibilidade para Ofertas Relâmpago e campanhas comerciais.
   
   Regra: O vendedor submete a ação comercial (preço, estoque, horário),
   mas a Tambli valida os critérios estritos de elegibilidade antes de ativar
   o selo "⚡ OFERTA RELÂMPAGO".
   ========================================================================== */

import { FlashOfferEligibility, FlashOfferActiveState, SellerScoreDetails, ProductScoreDetails } from './types'

export class TambliPromotionEngine {
  /**
   * Valida se um anúncio e seu vendedor são elegíveis para Oferta Relâmpago.
   */
  public static validateFlashOfferEligibility(params: {
    sellerScore: SellerScoreDetails
    productScore: ProductScoreDetails
    allocated_stock: number
    available_physical_stock: number
    promotional_price: number
    median_30d_price: number
    duration_hours: number
  }): FlashOfferEligibility {
    const reasons: string[] = []

    // 1. Conta saudável (Seller Score)
    if (params.sellerScore.overall_score < 75) {
      reasons.push('Seller Score insuficiente (< 75). Melhore pontualidade e pós-venda para participar.')
    }

    // 2. Anúncio saudável (Product Score)
    if (params.productScore.overall_score < 70) {
      reasons.push('Product Score insuficiente (< 70). Anúncio com alto índice de contestação ou baixa avaliação.')
    }

    // 3. Estoque real disponível
    if (params.available_physical_stock < params.allocated_stock || params.allocated_stock < 3) {
      reasons.push('Estoque físico insuficiente para a cota promocional (mínimo de 3 unidades alocadas).')
    }

    // 4. Desconto real comprovado sobre o histórico (mínimo 10% OFF real)
    const minRequiredDiscount = params.median_30d_price * 0.90
    if (params.promotional_price > minRequiredDiscount) {
      reasons.push('Desconto inferior a 10% sobre a mediana dos últimos 30 dias.')
    }

    // 5. Duração máxima de 24 horas
    if (params.duration_hours > 24 || params.duration_hours < 1) {
      reasons.push('A duração da Oferta Relâmpago deve ser entre 1 e 24 horas.')
    }

    return {
      eligible: reasons.length === 0,
      reasons_disqualified: reasons.length > 0 ? reasons : undefined,
    }
  }

  /**
   * Formata e calcula o estado dinâmico da Oferta Relâmpago para o Card de produto.
   */
  public static computeFlashOfferState(params: {
    promotional_price: number
    original_price: number
    allocated_stock: number
    sold_units: number
    starts_at_iso: string
    ends_at_iso: string
    current_time_iso?: string
  }): FlashOfferActiveState | null {
    const now = params.current_time_iso ? new Date(params.current_time_iso) : new Date()
    const startsAt = new Date(params.starts_at_iso)
    const endsAt = new Date(params.ends_at_iso)

    if (now < startsAt || now > endsAt || params.sold_units >= params.allocated_stock) {
      return null // Oferta expirada ou esgotada
    }

    const diffMs = endsAt.getTime() - now.getTime()
    const hours = Math.floor(diffMs / (1000 * 60 * 60))
    const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60))
    const seconds = Math.floor((diffMs % (1000 * 60)) / 1000)

    const pad = (n: number) => n.toString().padStart(2, '0')
    const timeFormatted = `${pad(hours)}:${pad(minutes)}:${pad(seconds)} restantes`

    const percentSold = Math.min(
      Math.round((params.sold_units / Math.max(params.allocated_stock, 1)) * 100),
      100
    )

    const discountPercentage = Math.round(
      ((params.original_price - params.promotional_price) / params.original_price) * 100
    )

    return {
      is_active: true,
      promotional_price: params.promotional_price,
      original_price: params.original_price,
      discount_percentage: discountPercentage,
      allocated_stock: params.allocated_stock,
      sold_units: params.sold_units,
      percent_sold: percentSold,
      starts_at: params.starts_at_iso,
      ends_at: params.ends_at_iso,
      time_remaining_formatted: timeFormatted,
    }
  }
}
