import fs from 'node:fs'
import assert from 'node:assert/strict'

const envPath = new URL('../../../../.env.local', import.meta.url)
const envText = fs.readFileSync(envPath, 'utf8')
for (const l of envText.split(/\r?\n/)) {
  const m = l.match(/^([A-Z0-9_]+)=(.*)$/)
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, '')
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const headers = {
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  'Content-Type': 'application/json',
}

const {
  processOrderFiscalAutomation,
  cancelOrderFiscalAutomation,
} = await import('../orderFiscalAutomation.ts')
const { isWithinCancellationDeadline } = await import('../fiscalCancellation.ts')
const { distributeAuthorizedNfe } = await import('../fiscalDistribution.ts')
const { parseDeliveryAddressString } = await import('../fiscalRecipient.ts')
const {
  buildMlFiscalItems,
  extractMlBuyerDoc,
  resolveMlRecipientFromOrder,
  processMercadoLivreOrderFiscal,
  cancelMercadoLivreOrderFiscal,
} = await import('../mlOrderFiscal.ts')
const { buildSiteFiscalItems, resolveSiteRecipientFromOrder } = await import('../siteOrderFiscal.ts')
const { extractWebhookOrderId, handleMarketplaceWebhookFiscal } = await import('../marketplaceWebhookFiscal.ts')

const viaCepFetch = async (url) => {
  assert.ok(String(url).startsWith('https://viacep.com.br/ws/'))
  return {
    ok: true,
    status: 200,
    json: async () => ({
      cep: '01310-100',
      logradouro: 'Avenida Paulista',
      bairro: 'Bela Vista',
      localidade: 'São Paulo',
      uf: 'SP',
      ibge: '3550308',
    }),
  }
}

async function getInvoice(id) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/fiscal_invoices?id=eq.${id}&select=*`, { headers })
  const j = await r.json()
  return j[0]
}

const report = {}

// ---------------------------------------------------------------- PURE TESTS
const parsedAddr = parseDeliveryAddressString(
  'Avenida Paulista, 1000 - Sala 5, Bela Vista, São Paulo - SP, CEP 01310-100'
)
assert.equal(parsedAddr.street, 'Avenida Paulista')
assert.equal(parsedAddr.number, '1000')
assert.equal(parsedAddr.neighborhood, 'Bela Vista')
assert.equal(parsedAddr.city, 'São Paulo')
assert.equal(parsedAddr.uf, 'SP')
assert.equal(parsedAddr.cep, '01310100')
report.parseDeliveryAddress = { pass: true }

const now = Date.now()
assert.equal(isWithinCancellationDeadline(new Date(now - 23 * 3600 * 1000).toISOString(), now), true)
assert.equal(isWithinCancellationDeadline(new Date(now - 25 * 3600 * 1000).toISOString(), now), false)
assert.equal(isWithinCancellationDeadline(null, now), false)
report.deadline24h = { pass: true }

const siteRecipient = await resolveSiteRecipientFromOrder({
  orderData: {
    customer_name: 'Cliente Teste',
    customer_email: 'cliente@example.com',
    customer_document: '00000000191',
    delivery_address: 'Avenida Paulista, 1000 - Sala 5, Bela Vista, São Paulo - SP, CEP 01310-100',
  },
  fetchImpl: viaCepFetch,
})
assert.equal(siteRecipient.ok, true)
assert.equal(siteRecipient.recipient.cMun, '3550308')
assert.equal(siteRecipient.recipient.uf, 'SP')
assert.equal(siteRecipient.recipient.cpfCnpj, '00000000191')
report.siteRecipient = { pass: true }

const mlOrder = {
  id: '987654321',
  site_id: 'MLB',
  status: 'paid',
  buyer: { first_name: 'Cliente', last_name: 'ML', email: 'ml@example.com' },
  order_items: [
    {
      item: { seller_custom_field: 'NMI-54', title: 'NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL' },
      quantity: 1,
      unit_price: 98,
    },
  ],
}
const mlBilling = {
  buyer: {
    billing_info: {
      name: 'NF-E TESTE',
      last_name: 'HOMOLOGACAO',
      identification: { type: 'CPF', number: '00000000191' },
      address: {
        zip_code: '01310100',
        street_name: 'Avenida Paulista',
        street_number: '1000',
        neighborhood: 'Bela Vista',
        city_name: 'Sao Paulo',
        state: { code: 'SP' },
      },
    },
  },
}
assert.equal(buildMlFiscalItems(mlOrder).length, 1)
assert.equal(extractMlBuyerDoc(mlOrder, mlBilling), '00000000191')
assert.equal(
  buildSiteFiscalItems([{ sku: 'NMI-54', product_name: 'Produto', quantity: 2, price: 49 }]).length,
  1
)
const mlRecipient = await resolveMlRecipientFromOrder({
  orderData: mlOrder,
  shipmentData: {
    receiver_address: {
      zip_code: '01310100',
      street_name: 'Avenida Paulista',
      street_number: '1000',
      neighborhood: 'Bela Vista',
      city: { name: 'Sao Paulo' },
      state: { id: 'SP' },
    },
  },
  billingInfo: mlBilling,
  fetchImpl: viaCepFetch,
})
assert.equal(mlRecipient.ok, true)
assert.equal(mlRecipient.recipient.cMun, '3550308')
report.mlRecipient = { pass: true }

assert.equal(extractWebhookOrderId({ data: { ordersn: '24010001', status: 'PAID' } }, 'order_status'), '24010001')
report.webhookOrderId = { pass: true }

// ------------------------------------------------- DISTRIBUTION (MOCK FETCH)
let fetched = false
const homologDist = await distributeAuthorizedNfe({
  environment: 'homologacao',
  channel: 'mercadolivre',
  invoiceId: 'inv-test',
  accessKey: '1'.repeat(44),
  nfeProcXml: '<nfeProc/>',
  mlAccessToken: 'token',
  mlShipmentId: '123',
  fetchImpl: async () => {
    fetched = true
    throw new Error('não deveria chamar')
  },
})
assert.equal(homologDist.status, 'not_applicable')
assert.equal(fetched, false)

let mlCall = null
const mlDist = await distributeAuthorizedNfe({
  environment: 'producao',
  channel: 'mercadolivre',
  invoiceId: 'inv-test',
  accessKey: '1'.repeat(44),
  nfeProcXml: '<nfeProc/>',
  mlAccessToken: 'token-abc',
  mlShipmentId: '555',
  fetchImpl: async (url, init) => {
    mlCall = { url: String(url), init }
    return { ok: true, status: 200, text: async () => '' }
  },
})
assert.equal(mlDist.status, 'sent')
assert.ok(mlCall.url.includes('/shipments/555/invoice_data?siteId=MLB'))
assert.equal(mlCall.init.headers.Authorization, 'Bearer token-abc')

const mlDistFail = await distributeAuthorizedNfe({
  environment: 'producao',
  channel: 'mercadolivre',
  invoiceId: 'inv-test',
  accessKey: '1'.repeat(44),
  nfeProcXml: '<nfeProc/>',
  mlAccessToken: 'token-abc',
  mlShipmentId: '555',
  fetchImpl: async () => ({ ok: false, status: 400, text: async () => 'invalid invoice xml' }),
})
assert.equal(mlDistFail.status, 'failed')

let brevoBody = null
const siteDist = await distributeAuthorizedNfe({
  environment: 'producao',
  channel: 'site',
  invoiceId: 'inv-test',
  accessKey: '2'.repeat(44),
  nfeProcXml: '<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"/>',
  invoiceNumber: 123,
  protocolNumber: '135123',
  customerEmail: 'cliente@example.com',
  customerName: 'Cliente Teste',
  brevo: { apiKey: 'fake-key', senderEmail: 'nfe@tambli.com.br', senderName: 'Tambli' },
  fetchImpl: async (url, init) => {
    brevoBody = { url: String(url), body: JSON.parse(init.body) }
    return { ok: true, status: 201, text: async () => '{}' }
  },
})
assert.equal(siteDist.status, 'sent')
assert.ok(brevoBody.url.includes('api.brevo.com/v3/smtp/email'))
assert.equal(brevoBody.body.to[0].email, 'cliente@example.com')
assert.ok(brevoBody.body.attachment.some((a) => a.name.startsWith('NFe-')))

const siteDistNoEmail = await distributeAuthorizedNfe({
  environment: 'producao',
  channel: 'site',
  invoiceId: 'inv-test',
  accessKey: '2'.repeat(44),
  nfeProcXml: '<nfeProc/>',
  brevo: { apiKey: 'fake-key', senderEmail: 'nfe@tambli.com.br', senderName: 'Tambli' },
})
assert.equal(siteDistNoEmail.status, 'failed')
report.distribution = { pass: true, mlSent: mlDist.status, siteSent: siteDist.status, homologProtected: homologDist.status }

// --------------------------------------------- E2E HOMOLOGACAO: SITE (CORE)
const tag = Date.now()
const siteOrderId = `E2E-SITE-${tag}`
const sitePayload = {
  channel: 'site',
  orderId: siteOrderId,
  orderStatus: 'paid',
  recipient: {
    name: 'NF-E TESTE HOMOLOGACAO SEM VALOR FISCAL',
    cpfCnpj: '00000000191',
    email: 'teste@example.com',
    uf: 'SP',
    city: 'Sao Paulo',
    cMun: '3550308',
    neighborhood: 'Bela Vista',
    street: 'Avenida Paulista',
    number: '1000',
    cep: '01310100',
  },
  items: [
    {
      sku: 'NMI-54',
      description: 'NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL',
      ncm: '85181090',
      quantity: 1,
      unitPrice: 98,
    },
  ],
  actor: 'test_auto',
}
const siteEmit = await processOrderFiscalAutomation(sitePayload)
assert.equal(siteEmit.ok, true, `Falha emissão site: ${siteEmit.error}`)
assert.equal(siteEmit.status, 'emitted')
assert.equal(siteEmit.environment, 'homologacao')
assert.equal(siteEmit.distribution?.status, 'not_applicable')
assert.ok(siteEmit.invoiceId)
const siteInvAfterEmit = await getInvoice(siteEmit.invoiceId)
assert.equal(siteInvAfterEmit.status, 'authorized')
assert.equal(siteInvAfterEmit.distribution_status, 'not_applicable')

const siteRepeat = await processOrderFiscalAutomation(sitePayload)
assert.equal(siteRepeat.ok, true)
assert.equal(siteRepeat.status, 'already_authorized')
assert.equal(siteRepeat.invoiceId, siteEmit.invoiceId)

// Bloqueio local fora do prazo legal (24h) — não chama SEFAZ
const pastDeadline = await cancelOrderFiscalAutomation({
  channel: 'site',
  orderId: siteOrderId,
  reason: 'Cancelamento do pedido de teste fora do prazo legal',
  now: Date.now() + 25 * 60 * 60 * 1000,
})
assert.equal(pastDeadline.ok, false)
assert.equal(pastDeadline.status, 'past_deadline')
const siteInvStillAuth = await getInvoice(siteEmit.invoiceId)
assert.equal(siteInvStillAuth.status, 'authorized')

// Cancelamento automático dentro do prazo
const siteCancel = await processOrderFiscalAutomation({
  channel: 'site',
  orderId: siteOrderId,
  orderStatus: 'cancelled',
  actor: 'test_auto',
})
assert.equal(siteCancel.ok, true, `Falha cancelamento site: ${siteCancel.error}`)
assert.equal(siteCancel.status, 'cancelled')
const siteInvAfterCancel = await getInvoice(siteEmit.invoiceId)
assert.equal(siteInvAfterCancel.status, 'cancelled')

const evRes = await fetch(
  `${SUPABASE_URL}/rest/v1/fiscal_events?invoice_id=eq.${siteEmit.invoiceId}&select=event_type,justification,sefaz_cstat,sefaz_xmotivo,protocol_number`,
  { headers }
)
const events = await evRes.json()
assert.ok(events.some((e) => e.event_type === 'cancelamento' && e.justification && e.justification.length >= 15))

const blockedAudit = await fetch(
  `${SUPABASE_URL}/rest/v1/fiscal_audit_logs?invoice_id=eq.${siteEmit.invoiceId}&action=eq.nfe_cancel_blocked_deadline&select=action`,
  { headers }
)
assert.ok((await blockedAudit.json()).length >= 1)
report.siteE2E = {
  pass: true,
  invoiceId: siteEmit.invoiceId,
  emittedStatus: siteEmit.status,
  repeatedStatus: siteRepeat.status,
  pastDeadlineStatus: pastDeadline.status,
  cancelledStatus: siteCancel.status,
}

// ------------------------------------------- E2E HOMOLOGACAO: ML ADAPTER
const mlFakeId = `999${String(tag).slice(-9)}`
const mlOrderData = { ...mlOrder, id: mlFakeId }
const mlEmit = await processMercadoLivreOrderFiscal({
  orderData: mlOrderData,
  shipmentData: {
    id: `ship-${tag}`,
    receiver_address: {
      zip_code: '01310100',
      street_name: 'Avenida Paulista',
      street_number: '1000',
      neighborhood: 'Bela Vista',
      city: { name: 'Sao Paulo' },
      state: { id: 'SP' },
    },
  },
  sellerId: 'test_seller',
  accessToken: 'fake-token',
  billingInfo: mlBilling,
  fetchImpl: viaCepFetch,
})
assert.equal(mlEmit.ok, true, `Falha emissão ML: ${mlEmit.error}`)
assert.equal(mlEmit.status, 'emitted')
assert.equal(mlEmit.environment, 'homologacao')
assert.equal(mlEmit.distribution?.status, 'not_applicable')

const mlCancel = await cancelMercadoLivreOrderFiscal({
  orderId: mlFakeId,
  reason: `Cancelamento do pedido MLB-${mlFakeId} no Mercado Livre`,
})
assert.equal(mlCancel.ok, true, `Falha cancelamento ML: ${mlCancel.error}`)
assert.equal(mlCancel.status, 'cancelled')
report.mlE2E = {
  pass: true,
  invoiceId: mlEmit.invoiceId,
  emittedStatus: mlEmit.status,
  cancelledStatus: mlCancel.status,
}

// --------------------------------- WEBHOOK INCOMPLETO (SEM DADOS FISCAIS)
const wp = await handleMarketplaceWebhookFiscal('shopee', {
  data: { ordersn: `T${tag}`, status: 'PAID' },
})
assert.equal(wp.relevant, true)
assert.equal(wp.result, null)
assert.ok(/CPF\/CNPJ|Itens/.test(wp.reason || ''))
report.webhookIncompleteGuard = { pass: true, reason: wp.reason }

console.log(JSON.stringify({ ok: true, report }, null, 2))
