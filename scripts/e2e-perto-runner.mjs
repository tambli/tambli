/**
 * Helper: busca um business_id e product_id reais no banco
 * e executa o e2e-perto.mjs com esses valores.
 *
 * Uso: SUPABASE_SERVICE_ROLE_KEY=<key> node scripts/e2e-perto-runner.mjs
 */

import { createClient } from '../node_modules/.pnpm/@supabase+supabase-js@2.112.4/node_modules/@supabase/supabase-js/dist/index.mjs'
import { execSync } from 'child_process'

const SUPABASE_URL = 'https://ykgprfzfnffooqmfbeox.supabase.co'
const SERVICE_KEY  = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!SERVICE_KEY) {
  console.error('❌  SUPABASE_SERVICE_ROLE_KEY não definida.')
  process.exit(1)
}

const db = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
})

// Busca business ativo
const { data: biz, error: bizErr } = await db
  .from('businesses')
  .select('id, trade_name')
  .eq('status', 'active')
  .limit(1)
  .single()

if (bizErr || !biz?.id) {
  console.error('❌  Nenhum business ativo encontrado:', bizErr?.message)
  process.exit(1)
}

// Busca produto real
const { data: prod, error: prodErr } = await db
  .from('products')
  .select('id, name')
  .limit(1)
  .single()

if (prodErr || !prod?.id) {
  console.error('❌  Nenhum produto encontrado:', prodErr?.message)
  process.exit(1)
}

console.log(`✅  business: ${biz.trade_name} (${biz.id})`)
console.log(`✅  product : ${prod.name} (${prod.id})`)
console.log('\nExecutando E2E Perto...\n')

execSync(
  `node scripts/e2e-perto.mjs`,
  {
    cwd: '/Users/alisonthiago/Documents/TEKNIX',
    env: {
      ...process.env,
      SUPABASE_URL,
      TEST_BUSINESS_ID: biz.id,
      TEST_PRODUCT_ID: prod.id,
    },
    stdio: 'inherit',
  }
)
