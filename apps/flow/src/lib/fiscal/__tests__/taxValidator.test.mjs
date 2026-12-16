import test from 'node:test'
import assert from 'node:assert/strict'
import {
  validateAndSimulateTax,
  auditTaxMemoryIndependently,
  getInterstateIcmsRateFromSp,
  round2,
} from '../taxValidator.ts'
import { calculateIbsCbs, computeMonthlyTaxApuration } from '../taxApuration.ts'
import { validateCartaCorrecaoText } from '../sefazEvents.ts'
import { lookupNcmKnowledge, checkKnowledgeFreshness } from '../fiscalKnowledgeEngine.ts'

test('1. Venda interna SP (CRT 3, sem ST): CFOP 5102, ICMS 18%, DIFAL 0%, FCP 0%', () => {
  const res = validateAndSimulateTax({
    emitterCnpj: '38068360000106', emitterIe: '162444428114', emitterCrt: '3',
    environment: 'homologacao', recipientDoc: '31759735860', recipientUf: 'SP',
    channel: 'site', ncm: '85181090', unitPrice: 98, quantity: 1,
  })
  assert.equal(res.blocked, false)
  assert.equal(res.cfop, '5102')
  assert.equal(res.icmsRatePct, 18)
  assert.equal(res.icmsAmount, 17.64)
  assert.equal(res.difalAmount, 0)
  assert.equal(res.fcpAmount, 0)
})

test('2. Venda interestadual SP -> RJ (nacional): ICMS 12%, DIFAL 8%, FCP 2%', () => {
  assert.equal(getInterstateIcmsRateFromSp('RJ', '0'), 12)
  const res = validateAndSimulateTax({
    emitterCnpj: '38068360000106', emitterIe: '162444428114', emitterCrt: '3',
    environment: 'homologacao', recipientDoc: '31759735860', recipientUf: 'RJ',
    channel: 'mercadolivre', ncm: '85181090', origin: '0',
    unitPrice: 100, quantity: 2, freight: 20, discount: 10,
  })
  assert.equal(res.blocked, false)
  assert.equal(res.baseCalculo, 210)
  assert.equal(res.icmsRatePct, 12)
  assert.equal(res.difalRatePct, 8)
  assert.equal(res.fcpRatePct, 2)
  assert.equal(res.fcpAmount, 4.2)
  assert.equal(res.intermediaryCnpj, '03007331000141')
})

test('3. Mercadoria importada (Resolução SF 13/2012, origem 1) SP -> RJ: ICMS 4% + DIFAL 16%', () => {
  assert.equal(getInterstateIcmsRateFromSp('RJ', '1'), 4)
  const res = validateAndSimulateTax({
    emitterCnpj: '38068360000106', emitterIe: '162444428114', emitterCrt: '3',
    environment: 'homologacao', recipientDoc: '31759735860', recipientUf: 'RJ',
    channel: 'mercadolivre', ncm: '85181090', origin: '1', unitPrice: 100, quantity: 1,
  })
  assert.equal(res.blocked, false)
  assert.equal(res.icmsRatePct, 4)
  assert.equal(res.icmsAmount, 4)
  assert.equal(res.difalRatePct, 16)
  assert.equal(res.difalAmount, 16)
})

test('4. Venda interestadual SP -> BA (N/NE/CO): ICMS 7% + DIFAL 13.5% + FCP 2%', () => {
  assert.equal(getInterstateIcmsRateFromSp('BA', '0'), 7)
  const res = validateAndSimulateTax({
    emitterCnpj: '38068360000106', emitterIe: '162444428114', emitterCrt: '3',
    environment: 'homologacao', recipientDoc: '31759735860', recipientUf: 'BA',
    channel: 'shopee', ncm: '85181090', unitPrice: 200, quantity: 1,
  })
  assert.equal(res.blocked, false)
  assert.equal(res.icmsRatePct, 7)
  assert.equal(res.difalRatePct, 13.5)
  assert.equal(res.fcpRatePct, 2)
})

test('5. Produto monofásico (PIS/COFINS zerados na revenda, evita bitributação)', () => {
  const res = validateAndSimulateTax({
    emitterCnpj: '38068360000106', emitterIe: '162444428114', emitterCrt: '3',
    environment: 'homologacao', recipientDoc: '31759735860', recipientUf: 'SP',
    channel: 'site', ncm: '85181090', monofasico: true, unitPrice: 100, quantity: 1,
  })
  assert.equal(res.blocked, false)
  assert.equal(res.pisAmount, 0)
  assert.equal(res.cofinsAmount, 0)
})

test('6. ICMS-ST com MVA (40%) + IPI (5%) calculado deterministicamente', () => {
  const res = validateAndSimulateTax({
    emitterCnpj: '38068360000106', emitterIe: '162444428114', emitterCrt: '3',
    environment: 'homologacao', recipientDoc: '31759735860', recipientUf: 'SP',
    channel: 'site', ncm: '85181090', ipiRatePct: 5, mvaPct: 40, unitPrice: 100, quantity: 1,
  })
  assert.equal(res.blocked, false)
  assert.equal(res.ipiAmount, 5)
  // BC ST = (100 + 5) * 1.40 = 147; ICMS ST = 147 * 18% - 18 = 26.46 - 18 = 8.46
  assert.equal(res.icmsStAmount, round2(147 * 0.18 - 18))
})

test('7. Bloqueio preventivo: NCM genérico 00000000 bloqueia emissão', () => {
  const res = validateAndSimulateTax({
    emitterCnpj: '38068360000106', emitterIe: '162444428114', emitterCrt: '3',
    recipientDoc: '31759735860', recipientUf: 'SP', channel: 'site',
    ncm: '00000000', unitPrice: 100, quantity: 1,
  })
  assert.equal(res.blocked, true)
  assert.ok(res.issues.some((i) => i.code === 'PROD_NCM'))
})

test('8. Bloqueio preventivo: Produto com ST sem CEST bloqueia emissão', () => {
  const res = validateAndSimulateTax({
    emitterCnpj: '38068360000106', emitterIe: '162444428114', emitterCrt: '3',
    recipientDoc: '31759735860', recipientUf: 'SP', channel: 'site',
    ncm: '85181090', hasSt: true, cest: '', unitPrice: 100, quantity: 1,
  })
  assert.equal(res.blocked, true)
  assert.ok(res.issues.some((i) => i.code === 'PROD_CEST'))
})

test('9. Bloqueio preventivo: Desconto >= valor total bloqueia emissão', () => {
  const res = validateAndSimulateTax({
    emitterCnpj: '38068360000106', emitterIe: '162444428114', emitterCrt: '3',
    recipientDoc: '31759735860', recipientUf: 'SP', channel: 'site',
    ncm: '85181090', unitPrice: 100, quantity: 1, discount: 100,
  })
  assert.equal(res.blocked, true)
  assert.ok(res.issues.some((i) => i.code === 'DISC_EXCESS'))
})

test('10. Bloqueio preventivo em Produção sem aprovação contábil formal', () => {
  const res = validateAndSimulateTax({
    emitterCnpj: '38068360000106', emitterIe: '162444428114', emitterCrt: '3',
    environment: 'producao', accountantApproved: false,
    recipientDoc: '31759735860', recipientUf: 'SP', channel: 'site',
    ncm: '85181090', unitPrice: 100, quantity: 1,
  })
  assert.equal(res.blocked, true)
  assert.ok(res.issues.some((i) => i.code === 'CONTABIL_APPROVAL_REQUIRED'))
})

test('11. Auditor independente detecta divergência de soma adulterada na memória de cálculo', () => {
  const input = {
    emitterCnpj: '38068360000106', emitterIe: '162444428114', emitterCrt: '3',
    environment: 'homologacao', recipientDoc: '31759735860', recipientUf: 'SP',
    channel: 'site', ncm: '85181090', unitPrice: 100, quantity: 1,
  }
  const memory = validateAndSimulateTax(input)
  const corrupted = { ...memory, totalEstimatedTax: memory.totalEstimatedTax + 50 }
  const auditIssues = auditTaxMemoryIndependently(input, corrupted)
  assert.ok(auditIssues.some((i) => i.code === 'AUDIT_SUM_MISMATCH'))
})

test('12. Auditor independente detecta bitributação de ICMS em produto com ST retido', () => {
  const input = {
    emitterCnpj: '38068360000106', emitterIe: '162444428114', emitterCrt: '3',
    environment: 'homologacao', recipientDoc: '31759735860', recipientUf: 'SP',
    channel: 'site', ncm: '85181090', hasSt: true, cest: '2105300', unitPrice: 100, quantity: 1,
  }
  const memory = validateAndSimulateTax(input)
  const corrupted = { ...memory, icmsAmount: 18 }
  const auditIssues = auditTaxMemoryIndependently(input, corrupted)
  assert.ok(auditIssues.some((i) => i.code === 'AUDIT_ST_DOUBLE_TAX'))
})

test('13. Auditor independente detecta bitributação de PIS/COFINS em produto monofásico', () => {
  const input = {
    emitterCnpj: '38068360000106', emitterIe: '162444428114', emitterCrt: '3',
    environment: 'homologacao', recipientDoc: '31759735860', recipientUf: 'SP',
    channel: 'site', ncm: '85181090', monofasico: true, unitPrice: 100, quantity: 1,
  }
  const memory = validateAndSimulateTax(input)
  const corrupted = { ...memory, pisAmount: 0.65, cofinsAmount: 3.0 }
  const auditIssues = auditTaxMemoryIndependently(input, corrupted)
  assert.ok(auditIssues.some((i) => i.code === 'AUDIT_MONOFASIA_DOUBLE'))
})

test('14. Auditor independente detecta alíquota 4% ausente em mercadoria importada interestadual', () => {
  const input = {
    emitterCnpj: '38068360000106', emitterIe: '162444428114', emitterCrt: '3',
    environment: 'homologacao', recipientDoc: '31759735860', recipientUf: 'RJ',
    channel: 'mercadolivre', ncm: '85181090', origin: '1', unitPrice: 100, quantity: 1,
  }
  const memory = validateAndSimulateTax(input)
  const corrupted = { ...memory, icmsRatePct: 12 }
  const auditIssues = auditTaxMemoryIndependently(input, corrupted)
  assert.ok(auditIssues.some((i) => i.code === 'AUDIT_SF13_4PCT'))
})

test('15. Reforma Tributária 2026 (NT 2025.002): IBS 0,10% + CBS 0,90% sobre base de cálculo', () => {
  const res = calculateIbsCbs({ year: 2026, baseCalculo: 1000 })
  assert.equal(res.cst, '000')
  assert.equal(res.cClassTrib, '000001')
  assert.equal(res.vIbs, 1.0)
  assert.equal(res.vCbs, 9.0)
  assert.equal(res.totalIbsCbs, 10.0)
})

test('16. Apuração tributária mensal separa impostos destacados de créditos e bloqueia guia automática', () => {
  const ap = computeMonthlyTaxApuration({
    invoices: [
      { icms: 180, difal: 20, fcp: 4, icmsSt: 0, ipi: 0, pis: 6.5, cofins: 30, ibsCbs: 10 },
    ],
    icmsCredits: 80,
    pisCofinsCredits: 10,
  })
  assert.equal(ap.highlightedOnInvoices.icms, 180)
  assert.equal(ap.estimatedNetPayable.icmsNet, 100)
  assert.equal(ap.estimatedNetPayable.pisCofinsNet, 26.5)
  assert.equal(ap.autoGuideGenerationBlocked, true)
})

test('17. Carta de Correção Eletrônica (CC-e) bloqueia tentativa ilegal de alterar valor ou alíquota', () => {
  const illegal = validateCartaCorrecaoText('Solicito alterar o valor da nota e a alíquota de ICMS para 12%')
  assert.equal(illegal.valid, false)
  const legal = validateCartaCorrecaoText('Correção do endereço de entrega: complemento bloco B sala 12.')
  assert.equal(legal.valid, true)
})

test('18. FiscalKnowledgeEngine retorna base legal, vigência e frescor versionado para NCM 85181090', () => {
  const entry = lookupNcmKnowledge('8518.10.90')
  assert.ok(entry)
  assert.equal(entry.ncm, '85181090')
  assert.ok(entry.legalBasis.includes('TIPI'))
  assert.equal(entry.accountantApproved, false)
  const fresh = checkKnowledgeFreshness()
  assert.equal(fresh.needsReview, false)
})
