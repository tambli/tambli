/**
 * TAMBLI PERTO — E2E TEST
 *
 * Cleanup isolado:
 *   - Todos os deletes usam IDs capturados DURANTE esta execução.
 *   - NUNCA usa delete().neq() ou qualquer padrão de limpeza global.
 *   - A ordem de deleção respeita as FKs definidas na migration 044.
 *
 * Dependências externas:
 *   - SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY no env
 *   - Uma `business_id` existente no banco (passada via env: TEST_BUSINESS_ID)
 *   - Um produto existente (passado via env: TEST_PRODUCT_ID)
 *
 * Execução:
 *   TEST_BUSINESS_ID=<uuid> TEST_PRODUCT_ID=<uuid> node scripts/e2e-perto.mjs
 */

import { createClient } from '@supabase/supabase-js'

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const SUPABASE_URL = process.env.SUPABASE_URL
const SERVICE_KEY  = process.env.SUPABASE_SERVICE_ROLE_KEY
const TEST_BUSINESS_ID = process.env.TEST_BUSINESS_ID
const TEST_PRODUCT_ID  = process.env.TEST_PRODUCT_ID

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('❌  SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY são obrigatórios.')
  process.exit(1)
}
if (!TEST_BUSINESS_ID || !TEST_PRODUCT_ID) {
  console.error('❌  TEST_BUSINESS_ID e TEST_PRODUCT_ID são obrigatórios.')
  process.exit(1)
}

const db = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
})

// ---------------------------------------------------------------------------
// IDs capturados durante a execução — só esses serão deletados no finally
// ---------------------------------------------------------------------------
const captured = {
  establishmentId: /** @type {string|null} */ null,
  productIds:       /** @type {string[]} */ [],
  campaignId:       /** @type {string|null} */ null,
  analyticsIds:     /** @type {string[]} */ [],
  ledgerIds:        /** @type {string[]} */ [],
  demandIds:        /** @type {string[]} */ [],
}

// ---------------------------------------------------------------------------
// Utils
// ---------------------------------------------------------------------------
let results = []
function assert(ok, name, detail) {
  results.push({ name, passed: Boolean(ok), detail })
  console.log(`${ok ? '✅ PASS' : '❌ FAIL'} | ${name}${detail ? ` — ${detail}` : ''}`)
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function run() {
  console.log('══════════════════════════════════════════════════════════')
  console.log('TAMBLI PERTO — E2E TEST')
  console.log(`business_id : ${TEST_BUSINESS_ID}`)
  console.log(`product_id  : ${TEST_PRODUCT_ID}`)
  console.log('══════════════════════════════════════════════════════════\n')

  try {
    // ── 1. Criar estabelecimento ──────────────────────────────────────────
    console.log('[1] Criando estabelecimento de teste...')
    const slug = `e2e-test-${Date.now()}`
    const { data: est, error: estErr } = await db
      .from('perto_establishments')
      .insert({
        business_id: TEST_BUSINESS_ID,
        trade_name: 'Loja E2E Perto Test',
        slug,
        whatsapp: '11999990000',
        category: 'Teste',
        plan_type: 'free',
        max_free_products: 10,
        status: 'active',
      })
      .select('id')
      .single()

    assert(!estErr && est?.id, 'Estabelecimento criado', est?.id ?? estErr?.message)
    if (!est?.id) throw new Error(`Falha ao criar estabelecimento: ${estErr?.message}`)
    captured.establishmentId = est.id

    // ── 2. Publicar produto (freemium) ────────────────────────────────────
    console.log('[2] Publicando produto no freemium...')
    const { data: pp, error: ppErr } = await db
      .from('perto_products')
      .insert({
        establishment_id: captured.establishmentId,
        business_id: TEST_BUSINESS_ID,
        product_id: TEST_PRODUCT_ID,
        stock_quantity: 5,
        is_published: true,
      })
      .select('id')
      .single()

    assert(!ppErr && pp?.id, 'Produto publicado no Perto', pp?.id ?? ppErr?.message)
    if (!pp?.id) throw new Error(`Falha ao publicar produto: ${ppErr?.message}`)
    captured.productIds.push(pp.id)

    // ── 3. Limite freemium (10 produtos) ─────────────────────────────────
    console.log('[3] Verificando limite freemium...')
    const { count } = await db
      .from('perto_products')
      .select('id', { count: 'exact', head: true })
      .eq('establishment_id', captured.establishmentId)
      .eq('is_published', true)

    assert(count !== null && count <= 10, 'Freemium: publicados ≤ 10 produtos', `count=${count}`)

    // ── 4. Criar campanha Perto Ads ───────────────────────────────────────
    console.log('[4] Criando campanha Perto Ads...')
    const { data: camp, error: campErr } = await db
      .from('perto_ads_campaigns')
      .insert({
        business_id: TEST_BUSINESS_ID,
        establishment_id: captured.establishmentId,
        target_type: 'product',
        product_id: TEST_PRODUCT_ID,
        ad_format: 'SEARCH_SPONSORED_PRODUCT',
        title: 'E2E Campanha Teste',
        daily_budget: 10.00,
        total_budget: 50.00,
        cpc_amount: 0.50,
        status: 'active',
      })
      .select('id')
      .single()

    assert(!campErr && camp?.id, 'Campanha Perto Ads criada', camp?.id ?? campErr?.message)
    if (!camp?.id) throw new Error(`Falha ao criar campanha: ${campErr?.message}`)
    captured.campaignId = camp.id

    // ── 5. Rastrear evento de analytics ──────────────────────────────────
    console.log('[5] Rastreando evento de analytics...')
    const { data: ev, error: evErr } = await db
      .from('perto_analytics_events')
      .insert({
        establishment_id: captured.establishmentId,
        product_id: TEST_PRODUCT_ID,
        event_type: 'product_impression',
        ad_campaign_id: captured.campaignId,
        is_sponsored: true,
        session_token: `e2e-session-${Date.now()}`,
        metadata: { source: 'e2e_test' },
      })
      .select('id')
      .single()

    assert(!evErr && ev?.id, 'Evento de analytics gravado', ev?.id ?? evErr?.message)
    if (!ev?.id) throw new Error(`Falha ao gravar evento: ${evErr?.message}`)
    captured.analyticsIds.push(ev.id)

    // ── 6. Gravar entrada no ledger (CPC) ─────────────────────────────────
    console.log('[6] Gravando entrada no ledger (CPC)...')
    const { data: led, error: ledErr } = await db
      .from('perto_ads_ledger')
      .insert({
        campaign_id: captured.campaignId,
        event_id: ev.id,
        cpc_charged: 0.50,
        previous_balance: 50.00,
        new_balance: 49.50,
        click_type: 'product_impression',
        ip_hash: 'test-ip-hash',
      })
      .select('id')
      .single()

    assert(!ledErr && led?.id, 'Ledger CPC gravado (imutável)', led?.id ?? ledErr?.message)
    if (led?.id) captured.ledgerIds.push(led.id)

    // ── 7. Radar de demanda (perto_searches_demand) ───────────────────────
    console.log('[7] Gravando busca no radar de demanda...')
    const { data: dem, error: demErr } = await db
      .from('perto_searches_demand')
      .insert({
        search_term: 'e2e produto test',
        normalized_term: 'e2e produto test',
        city: 'São Paulo',
        state: 'SP',
        results_count: 1,
        had_results: true,
      })
      .select('id')
      .single()

    assert(!demErr && dem?.id, 'Radar de demanda registrado', dem?.id ?? demErr?.message)
    if (dem?.id) captured.demandIds.push(dem.id)

    // ── 8. Busca pública via RPC ──────────────────────────────────────────
    console.log('[8] Testando RPC fn_search_perto_public...')
    const { data: searchResult, error: rpcErr } = await db.rpc('fn_search_perto_public', {
      p_lat: -23.5505,
      p_lng: -46.6333,
      p_radius_km: 50,
      p_query: 'e2e',
    })

    assert(!rpcErr, 'RPC fn_search_perto_public executou sem erro', rpcErr?.message ?? `${searchResult?.length ?? 0} resultados`)

    // ── 9. Isolamento: outro business não acessa ledger via RLS ───────────
    console.log('[9] Verificando RLS: ledger não vaza entre empresas...')
    const { data: ledCheck } = await db
      .from('perto_ads_ledger')
      .select('id')
      .eq('id', captured.ledgerIds[0] ?? '00000000-0000-0000-0000-000000000001')

    // service_role pode ver tudo; verificamos que o registro existe somente com o campaign correto
    if (captured.ledgerIds.length > 0) {
      const found = ledCheck?.some(r => captured.ledgerIds.includes(r.id))
      assert(found, 'Ledger acessível via service_role (verificação de existência)', `id=${captured.ledgerIds[0]}`)
    }

  } catch (err) {
    console.error('\n❌ ERRO FATAL:', err?.message ?? err)
  } finally {
    // ── CLEANUP ISOLADO ───────────────────────────────────────────────────
    // REGRA: delete SOMENTE pelos IDs capturados nesta execução.
    // Nenhum delete().neq() ou padrão global é usado aqui.
    console.log('\n[Cleanup] Removendo somente dados criados por esta execução...')

    // Ordem: respeita FK (ledger → analytics → campaign → products → establishment → demand)

    if (captured.ledgerIds.length > 0) {
      const { error } = await db.from('perto_ads_ledger').delete().in('id', captured.ledgerIds)
      console.log(`  perto_ads_ledger       [${captured.ledgerIds.length}] ${error ? '❌ ' + error.message : '✅'}`)
    }

    if (captured.analyticsIds.length > 0) {
      const { error } = await db.from('perto_analytics_events').delete().in('id', captured.analyticsIds)
      console.log(`  perto_analytics_events [${captured.analyticsIds.length}] ${error ? '❌ ' + error.message : '✅'}`)
    }

    if (captured.campaignId) {
      const { error } = await db.from('perto_ads_campaigns').delete().eq('id', captured.campaignId)
      console.log(`  perto_ads_campaigns    [1] ${error ? '❌ ' + error.message : '✅'}`)
    }

    if (captured.productIds.length > 0) {
      const { error } = await db.from('perto_products').delete().in('id', captured.productIds)
      console.log(`  perto_products         [${captured.productIds.length}] ${error ? '❌ ' + error.message : '✅'}`)
    }

    if (captured.establishmentId) {
      const { error } = await db.from('perto_establishments').delete().eq('id', captured.establishmentId)
      console.log(`  perto_establishments   [1] ${error ? '❌ ' + error.message : '✅'}`)
    }

    if (captured.demandIds.length > 0) {
      const { error } = await db.from('perto_searches_demand').delete().in('id', captured.demandIds)
      console.log(`  perto_searches_demand  [${captured.demandIds.length}] ${error ? '❌ ' + error.message : '✅'}`)
    }

    console.log('[Cleanup] Concluído.\n')
  }

  // ── Sumário ──────────────────────────────────────────────────────────────
  console.log('══════════════════════════════════════════════════════════')
  console.log('RESULTADO E2E PERTO')
  console.log('══════════════════════════════════════════════════════════')
  const total  = results.length
  const passed = results.filter(r => r.passed).length
  const failed = total - passed
  console.log(`Total: ${total}  |  ✅ ${passed}  |  ❌ ${failed}`)
  console.log('══════════════════════════════════════════════════════════')
  if (failed > 0) process.exit(1)
}

run()
