/* ==========================================================================
   TAMBLI INTELLIGENCE ENGINE — AUDIT & UNIT TEST SUITE
   ========================================================================== */

import { TambliSalesEngine } from './salesEngine'
import { TambliReputationEngine } from './reputationEngine'
import { TambliPricingEngine } from './pricingEngine'
import { TambliPromotionEngine } from './promotionEngine'
import { TambliRankingEngine } from './rankingEngine'
import { TambliLogisticsEngine } from './logisticsEngine'
import { TambliRiskEngine } from './riskEngine'
import { TambliIntelligenceService } from './intelligenceService'
import { TambliCustomerIntelligenceEngine } from './customerIntelligence'

function runTests() {
  console.log('--- INICIANDO AUDITORIA DO TAMBLI INTELLIGENCE ENGINE ---')
  let passed = 0
  let failed = 0

  function assert(condition: boolean, testName: string) {
    if (condition) {
      console.log(`[PASS] ${testName}`)
      passed++
    } else {
      console.error(`[FAIL] ${testName}`)
      failed++
    }
  }

  // 1. Sales Engine Tests
  console.log('\n[1] Testando Sales Engine...')
  assert(TambliSalesEngine.calculateMilestoneLabel(0) === '', '0 vendas retorna vazio')
  assert(TambliSalesEngine.calculateMilestoneLabel(1) === '1 venda', '1 venda marco correto')
  assert(TambliSalesEngine.calculateMilestoneLabel(142) === '100+ vendidos', '142 vendas -> 100+ vendidos')
  assert(TambliSalesEngine.calculateMilestoneLabel(1284) === '+1 mil vendidos', '1284 vendas -> +1 mil vendidos')
  assert(TambliSalesEngine.calculateMilestoneLabel(14200) === '+10 mil vendidos', '14200 vendas -> +10 mil vendidos')

  // Momentum vs Histórico
  const productA = TambliSalesEngine.computeSalesVelocity({
    totalUnitsSold: 50000,
    unitsSold24h: 3,
    unitsSold7d: 25,
    unitsSold30d: 90,
  })
  assert(!productA.is_trending, 'Produto com 50k vendas mas 3 vendas/dia NÃO ganha "Em alta"')

  const productB = TambliSalesEngine.computeSalesVelocity({
    totalUnitsSold: 700,
    unitsSold24h: 80,
    unitsSold7d: 210,
    unitsSold30d: 300,
  })
  assert(productB.is_trending, 'Produto com 700 vendas fazendo 80 vendas/dia GANHA "🔥 Em alta"')

  // 2. Pricing Engine Tests
  console.log('\n[2] Testando Pricing Engine...')
  const priceHistory = [
    { price: 299, recorded_at: '2026-09-10', seller_id: 's1', is_promotional: false },
    { price: 299, recorded_at: '2026-09-15', seller_id: 's1', is_promotional: false },
    { price: 289, recorded_at: '2026-09-20', seller_id: 's1', is_promotional: false },
    { price: 299, recorded_at: '2026-09-25', seller_id: 's1', is_promotional: false },
  ]
  const evalRealDrop = TambliPricingEngine.evaluatePricing({
    current_price: 249,
    advertised_original_price: 299,
    price_history: priceHistory,
  })
  assert(evalRealDrop.badge_price_dropped === true, 'Queda de 299 para 249 ativa "Preço baixou"')
  assert(evalRealDrop.discount_percentage === 17, 'Calcula desconto real de 17% OFF')

  // Tentativa de fraude (aumentou preço artificialmente ontem)
  const evalFakeDiscount = TambliPricingEngine.evaluatePricing({
    current_price: 299,
    advertised_original_price: 389, // Disse que era 389, mas histórico é 299
    price_history: priceHistory,
  })
  assert(evalFakeDiscount.badge_price_dropped === false, 'Desconto maquiado é desmascarado contra mediana de 30 dias')

  // 3. Reputation Engine Tests
  console.log('\n[3] Testando Reputation Engine...')
  const topSeller = TambliReputationEngine.computeSellerScore({
    seller_id: 's-top',
    on_time_delivery_rate: 98.5,
    cancellation_rate: 0.5,
    complaint_rate: 0.2,
    seller_fault_return_rate: 0.3,
    avg_response_time_minutes: 25,
  })
  assert(topSeller.tier === 'excellent', 'Vendedor de alto padrão recebe tier "excellent"')
  assert(topSeller.exposure_multiplier === 1.25, 'Vendedor excelente recebe bônus de exposição x1.25')

  const criticalSeller = TambliReputationEngine.computeSellerScore({
    seller_id: 's-bad',
    on_time_delivery_rate: 65,
    cancellation_rate: 14.0,
    complaint_rate: 12.0,
    seller_fault_return_rate: 8.0,
    avg_response_time_minutes: 1800,
  })
  assert(criticalSeller.tier === 'critical', 'Vendedor com alto cancelamento e atrasos cai em "critical"')
  assert(criticalSeller.exposure_multiplier === 0.0, 'Vendedor crítico tem exposição zerada')

  // 4. Logistics Engine Tests
  console.log('\n[4] Testando Logistics Engine...')
  const logGood = TambliLogisticsEngine.evaluateLogistics({
    declared_lead_time_days: 1,
    historical_on_time_rate: 97.2,
    free_shipping_threshold_met: true,
    has_same_day_dispatch_cutoff: true,
  })
  assert(logGood.is_tambli_rapido_eligible === true, 'SLA > 95% e lead 1 dia ganha "Tambli Rápido"')
  assert(logGood.delivery_badge === 'Entrega rápida amanhã', 'Ganha selo "Entrega rápida amanhã"')

  const logBad = TambliLogisticsEngine.evaluateLogistics({
    declared_lead_time_days: 1, // Prometeu entrega em 1 dia
    historical_on_time_rate: 89.0, // Mas frequentemente atrasa
    free_shipping_threshold_met: false,
    has_same_day_dispatch_cutoff: true,
  })
  assert(logBad.is_tambli_rapido_eligible === false, 'Histórico < 95% perde selo Tambli Rápido mesmo que prometa 1 dia')

  // 5. Risk Engine Tests
  console.log('\n[5] Testando Risk Engine...')
  const riskRemorse = TambliRiskEngine.assessReturnRisk('Comprei o tamanho errado, quero devolver')
  assert(riskRemorse.affects_seller_score === false, 'Arrependimento de tamanho não afeta o Seller Score')

  const riskDefect = TambliRiskEngine.assessReturnRisk('O motor veio queimado e não funciona')
  assert(riskDefect.affects_seller_score === true && riskDefect.penalty_weight === 60, 'Defeito gera penalidade de 60 e afeta Seller Score')

  const riskFake = TambliRiskEngine.assessReturnRisk('Recebi uma cópia pirata falsificada')
  assert(riskFake.requires_immediate_freeze === true, 'Pirataria aciona congelamento preventivo imediato')

  // 6. Ranking Engine Tests
  console.log('\n[6] Testando Ranking Engine & Categoria...')
  const categoryMock = [
    { product_id: 'p1', category_id: 'furadeiras', category_name: 'Ferramentas', subcategory_name: 'Furadeiras', sales_units_30d: 142 },
    { product_id: 'p2', category_id: 'furadeiras', category_name: 'Ferramentas', subcategory_name: 'Furadeiras', sales_units_30d: 85 },
    { product_id: 'p3', category_id: 'furadeiras', category_name: 'Ferramentas', subcategory_name: 'Furadeiras', sales_units_30d: 34 },
    { product_id: 'p4', category_id: 'furadeiras', category_name: 'Ferramentas', subcategory_name: 'Furadeiras', sales_units_30d: 2 },
  ]
  const catRankings = TambliRankingEngine.computeCategoryRankings(categoryMock)
  assert(catRankings.get('p1')?.badge_label?.includes('1º Mais vendido em Furadeiras') === true, 'P1 ganha selo 1º Mais vendido em Furadeiras')
  assert(catRankings.get('p2')?.badge_label?.includes('2º Mais vendido em Furadeiras') === true, 'P2 ganha selo 2º Mais vendido em Furadeiras')
  assert(catRankings.get('p4')?.badge_label === undefined, 'P4 com 2 vendas não ganha selo arbitrário')

  // 7. Customer Intelligence & Personalization Tests ("Mostrar Melhor")
  console.log('\n[7] Testando Customer Intelligence (Personalização e Intenção)...')
  
  // Rastreamento de jornada e transição para "comparing"
  const j1 = TambliCustomerIntelligenceEngine.trackProductView({
    user_id: 'u-alison',
    product_id: 'prod-furadeira-1',
    category_id: 'cat-ferramentas',
    category_name: 'Ferramentas',
  })
  assert(j1.stage === 'browsing', 'Primeiro produto inicia em "browsing"')

  const j2 = TambliCustomerIntelligenceEngine.trackProductView({
    existing_journey: j1,
    user_id: 'u-alison',
    product_id: 'prod-furadeira-2',
    category_id: 'cat-ferramentas',
    category_name: 'Ferramentas',
  })
  assert(j2.stage === 'comparing', 'Segundo produto da mesma categoria transita para "comparing"')

  // Compra encerra a intenção imediatamente (Saber quando parar)
  const jPurchased = TambliCustomerIntelligenceEngine.handlePurchaseCompleted({
    journey: j2,
    purchased_product_id: 'prod-furadeira-2',
  })
  assert(jPurchased.stage === 'intent_completed', 'Compra encerra a jornada ("intent_completed")')
  assert(jPurchased.mute_reason === 'bought_here', 'Motivo de silenciamento registrado como comprado')

  // Feedback do usuário ("O algoritmo que você consegue ensinar")
  const feedbackRes = TambliCustomerIntelligenceEngine.handleUserFeedback({
    signal: 'already_bought',
    product_id: 'prod-furadeira-1',
    category_id: 'cat-ferramentas',
    current_affinity: { category_id: 'cat-ferramentas', category_name: 'Ferramentas', affinity_score: 80, is_muted_by_user: false },
  })
  assert(feedbackRes.suppress_product === true, 'Sinal "Já comprei" suprime o produto de recomendações')

  // Watchlist: Notifica MUDANÇA REAL, não empurrão comercial
  const notif = TambliCustomerIntelligenceEngine.evaluateWatchlistNotification({
    user_id: 'u-alison',
    item: {
      product_id: 'prod-tv-65',
      saved_at_price: 3200,
      watch_price_drop: true,
      watch_flash_deal: false,
      watch_back_in_stock: false,
      watch_faster_shipping: false,
      created_at: '2026-09-20',
    },
    product_title: 'Smart TV 65" 4K',
    current_price: 2899, // Baixou mais de 5%
    is_in_stock: true,
    has_flash_deal: false,
  })
  assert(notif !== null && notif.level === 'intent_change', 'Gera notificação objetiva de queda de preço para produto salvo')
  assert(notif?.title.includes('Preço baixou') === true, 'Título focado na mudança real de preço')

  console.log(`\n======================================================`)
  console.log(`RESULTADO DA AUDITORIA: ${passed} PASSOU | ${failed} FALHOU`)
  console.log(`======================================================\n`)

  if (failed > 0) process.exit(1)
}

runTests()
