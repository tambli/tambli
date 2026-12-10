/* ==========================================================================
   TAMBLI INTELLIGENCE ENGINE — LOGISTICS ENGINE ("Tambli Rápido")
   Auditoria de capacidade logística real baseada no cumprimento de SLA.
   
   Regra: O vendedor não pode apenas escrever "FULL" ou prometer "entrega hoje".
   A Tambli audita o histórico real de entregas no prazo (meta >= 95%).
   Vendedores que frequentemente atrasam perdem a elegibilidade ao selo de velocidade.
   ========================================================================== */

import { LogisticsSlaDetails } from './types'

export class TambliLogisticsEngine {
  /**
   * Avalia a elegibilidade ao selo de "Tambli Rápido" e entrega prioritária.
   */
  public static evaluateLogistics(params: {
    declared_lead_time_days: number
    historical_on_time_rate: number // % (ex: 96.8)
    free_shipping_threshold_met: boolean
    has_same_day_dispatch_cutoff: boolean
  }): LogisticsSlaDetails {
    const {
      declared_lead_time_days,
      historical_on_time_rate,
      free_shipping_threshold_met,
      has_same_day_dispatch_cutoff,
    } = params

    // Requisito rigoroso da Tambli: pelo menos 95% de entregas rigorosamente no prazo
    const isTambliRapidoEligible = historical_on_time_rate >= 95.0 && declared_lead_time_days <= 2

    let deliveryBadge = 'Envio para todo o Brasil'
    if (isTambliRapidoEligible) {
      if (declared_lead_time_days <= 1 && has_same_day_dispatch_cutoff) {
        deliveryBadge = 'Entrega rápida amanhã'
      } else {
        deliveryBadge = 'Chegará em até 2 dias úteis'
      }
    } else if (declared_lead_time_days <= 3) {
      deliveryBadge = 'Envio padrão rápido'
    }

    return {
      shipping_method: isTambliRapidoEligible ? 'Tambli Rápido' : 'Envio Padrão',
      carrier_on_time_rate: historical_on_time_rate,
      is_tambli_rapido_eligible: isTambliRapidoEligible,
      delivery_badge: deliveryBadge,
      free_shipping: free_shipping_threshold_met,
    }
  }
}
