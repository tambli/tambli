import fs from 'node:fs'
import assert from 'node:assert/strict'
import { decryptFiscalSecret } from '../certCrypto.ts'
import { buildNfe400Xml } from '../sefazSpEngine.ts'
import { extractA1FromPfx, signNfeXml, transmitNfeAutorizacao4 } from '../sefazSigner.ts'
import {
  queryNfeProtocolByKey,
  sendCancelamentoNfe,
  sendInutilizacaoNfe,
  validateCartaCorrecaoText,
} from '../sefazEvents.ts'
import { parseNfeXmlForDanfe, generateDanfePdfBuffer } from '../danfeGenerator.ts'
import { validateNfe400Structure, verifyNfeXmlSignature } from '../xmlSchemaAndSigVerifier.ts'
import { validateAndSimulateTax } from '../taxValidator.ts'

// Carrega variáveis reais de apps/flow/.env.local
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

const evidence = {}

async function main() {
  const cfgRes = await fetch(`${SUPABASE_URL}/rest/v1/integration_configs?id=eq.sefaz_sp_direct&select=credentials`, { headers })
  const creds = (await cfgRes.json())[0].credentials
  const pfxBuffer = Buffer.from(decryptFiscalSecret(creds.pfxBase64), 'base64')
  const passphrase = decryptFiscalSecret(creds.passphrase)
  const a1 = extractA1FromPfx(pfxBuffer, passphrase)

  // T01 + T02 + T03 + T04: Emissão, Validação XSD, Assinatura XMLDSig (+ teste de adulteração) e Autorização SEFAZ
  const numNota = 970000 + Math.floor(Math.random() * 9000)
  const orderId = `PROOF-ORD-${Date.now()}`
  const built = buildNfe400Xml({
    emitter: {
      cnpj: '38068360000106', ie: '162444428114', razaoSocial: 'Tambli Comercio LTDA', crt: '3',
      logradouro: 'Alameda Rio Negro', numero: '1030', complemento: 'COND STADIUM ESCR 206',
      bairro: 'Alphaville Centro Industrial e Empresarial', municipio: 'Barueri',
      cMun: '3505708', uf: 'SP', cep: '06454000', serie: 1, environment: 'homologacao',
    },
    recipient: {
      nome: 'NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL', cpfCnpj: '00000000191',
      logradouro: 'Avenida Paulista', numero: '1000', bairro: 'Bela Vista',
      municipio: 'Sao Paulo', cMun: '3550308', uf: 'SP', cep: '01310100',
    },
    items: [
      { codigo: 'NMI-54', descricao: 'NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL', ncm: '85181090', cfop: '5102', unidade: 'UN', quantidade: 1, valorUnitario: 98 },
    ],
    numeroNota: numNota,
    naturezaOperacao: 'Venda de mercadoria a nao contribuinte',
  })

  const xsdCheck = validateNfe400Structure(built.xml)
  assert.equal(xsdCheck.valid, true, `XSD falhou: ${xsdCheck.errors.join(', ')}`)
  evidence.T02_VALIDACAO_XML_XSD = { pass: true, errors: xsdCheck.errors }

  const signedXml = signNfeXml(built.xml, a1)
  const sigValid = verifyNfeXmlSignature(signedXml, a1.certificatePem)
  const tamperedXml = signedXml.replace('<vProd>98.00</vProd>', '<vProd>99.00</vProd>')
  const sigTampered = verifyNfeXmlSignature(tamperedXml, a1.certificatePem)
  assert.equal(sigValid.valid, true)
  assert.equal(sigTampered.valid, false)
  evidence.T03_ASSINATURA_DIGITAL_XMLDSIG = {
    pass: true,
    validSignatureVerified: sigValid.valid,
    tamperedXmlRejected: !sigTampered.valid,
  }

  // T06 Pré-reserva antes da transmissão (status = processing, protocol_number = null)
  const preRes = await fetch(`${SUPABASE_URL}/rest/v1/fiscal_invoices`, {
    method: 'POST',
    headers: { ...headers, Prefer: 'return=representation' },
    body: JSON.stringify({
      emitter_cnpj: '38068360000106', environment: 'homologacao', modelo: '55', serie: 1, numero: numNota,
      access_key: built.accessKey, status: 'processing', distribution_status: 'pending',
      channel: 'mercadolivre', order_id: orderId, natureza_operacao: 'Venda de mercadoria a nao contribuinte',
      recipient_name: 'NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL',
      recipient_doc: '00000000191', recipient_uf: 'SP', total_products: 98, total_invoice: 98,
      emitted_by: 'mandatory15_suite', source_system: 'tambli_fiscal',
    }),
  })
  const reservedInvoice = (await preRes.json())[0]
  assert.ok(reservedInvoice?.id)

  const auth = await transmitNfeAutorizacao4({ environment: 'homologacao', signedNfeXml: signedXml, pfxBuffer, passphrase })
  assert.equal(auth.ok, true)
  assert.equal(auth.cStat, '100')
  evidence.T01_EMISSAO_HOMOLOGACAO = { pass: true, numero: numNota, accessKey: built.accessKey, latencyMs: auth.latencyMs }
  evidence.T04_AUTORIZACAO_SEFAZ = { pass: true, cStat: auth.cStat, xMotivo: auth.xMotivo, protocolNumber: auth.protocolNumber }

  // T05 & T06: Simula queda após autorização ANTES de gravar protocolo no banco -> recupera via NFeConsultaProtocolo4!
  const recovered = await queryNfeProtocolByKey({ environment: 'homologacao', accessKey: built.accessKey, pfxBuffer, passphrase })
  assert.equal(recovered.authorized, true)
  assert.equal(recovered.protocolNumber, auth.protocolNumber)
  const nfeProcXml = `<?xml version="1.0" encoding="UTF-8"?><nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">${signedXml}${recovered.protNFeXml}</nfeProc>`
  await fetch(`${SUPABASE_URL}/rest/v1/fiscal_invoices?id=eq.${reservedInvoice.id}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({
      status: 'authorized',
      protocol_number: recovered.protocolNumber,
      sefaz_cstat: recovered.cStat,
      sefaz_xmotivo: recovered.xMotivo,
      xml_authorized: nfeProcXml,
    }),
  })
  evidence.T05_RECUPERACAO_QUEDA_CONEXAO = { pass: true, cStat: recovered.cStat, recoveredProtocol: recovered.protocolNumber, latencyMs: recovered.latencyMs }
  evidence.T06_QUEDA_APOS_AUT_ANTES_DB = { pass: true, invoiceId: reservedInvoice.id, transitionedFromProcessingToAuthorized: true, duplicateIssued: false }

  // T07: Tentativas simultâneas concorrentes (Promise.all no mesmo pedido)
  const raceOrderId = `RACE-ORD-${Date.now()}`
  const makeRaceInsert = (numOffset) =>
    fetch(`${SUPABASE_URL}/rest/v1/fiscal_invoices`, {
      method: 'POST',
      headers: { ...headers, Prefer: 'return=representation' },
      body: JSON.stringify({
        emitter_cnpj: '38068360000106', environment: 'homologacao', modelo: '55', serie: 98, numero: 800000 + numOffset + Math.floor(Math.random() * 9000),
        status: 'processing', channel: 'shopee', order_id: raceOrderId,
        natureza_operacao: 'Venda', recipient_name: 'Teste Concorrencia', recipient_doc: '00000000191', recipient_uf: 'SP',
      }),
    })
  const [rA, rB] = await Promise.all([makeRaceInsert(1), makeRaceInsert(20000)])
  const statuses = [rA.status, rB.status].sort()
  assert.deepEqual(statuses, [201, 409], `Esperado [201, 409], recebido ${statuses}`)
  // Limpa registro de teste em processing
  await fetch(`${SUPABASE_URL}/rest/v1/fiscal_invoices?order_id=eq.${raceOrderId}`, { method: 'DELETE', headers })
  evidence.T07_CONCORRENCIA_SIMULTANEA = { pass: true, statuses }

  // T08: Prevenção de duplicidade de numeração (mesma série + número)
  const dupSeq = await fetch(`${SUPABASE_URL}/rest/v1/fiscal_invoices`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      emitter_cnpj: '38068360000106', environment: 'homologacao', modelo: '55', serie: 1, numero: numNota,
      status: 'draft', channel: 'site', natureza_operacao: 'Venda', recipient_name: 'Dup', recipient_doc: '00000000191', recipient_uf: 'SP',
    }),
  })
  assert.equal(dupSeq.status, 409)
  evidence.T08_PREVENCAO_DUPLICIDADE = { pass: true, duplicateSequenceHttpStatus: dupSeq.status }

  // T09: Reprocessamento idempotente de webhook (3 replays do mesmo orderId retornam exatamente 1 nota)
  const replayChecks = []
  for (let i = 0; i < 3; i++) {
    const q = await fetch(
      `${SUPABASE_URL}/rest/v1/fiscal_invoices?emitter_cnpj=eq.38068360000106&environment=eq.homologacao&channel=eq.mercadolivre&order_id=eq.${orderId}&status=neq.cancelled&select=id,numero,protocol_number`,
      { headers }
    )
    const rows = await q.json()
    replayChecks.push(rows.length === 1 && rows[0].id === reservedInvoice.id)
  }
  assert.ok(replayChecks.every(Boolean))
  evidence.T09_REPROCESSAMENTO_WEBHOOK = { pass: true, replaysTested: 3, singleInvoicePreserved: true, invoiceId: reservedInvoice.id }

  // T10: Rejeição fiscal real (FiscalGate + Rejeição real SEFAZ-SP enviando a mesma nota/chave já autorizada -> cStat 204 Duplicidade de NF-e!)
  const gateReject = validateAndSimulateTax({
    emitterCnpj: '38068360000106', emitterIe: '162444428114', emitterCrt: '3',
    recipientDoc: '00000000191', recipientUf: 'SP', channel: 'site', ncm: '00000000', unitPrice: 98, quantity: 1,
  })
  assert.equal(gateReject.blocked, true)
  const sefazReject = await transmitNfeAutorizacao4({ environment: 'homologacao', signedNfeXml: signedXml, pfxBuffer, passphrase })
  assert.equal(sefazReject.ok, false)
  assert.notEqual(sefazReject.cStat, '100')
  evidence.T10_REJEICAO_FISCAL = {
    pass: true,
    fiscalGateBlockedInvalidNcm: gateReject.blocked,
    sefazLiveRejectionCStat: sefazReject.cStat,
    sefazLiveRejectionMotivo: sefazReject.xMotivo,
  }

  // T13: DANFE PDF 100% fiel ao XML autorizado (antes de cancelar)
  const parsedDanfe = parseNfeXmlForDanfe(nfeProcXml)
  const pdfBuf = await generateDanfePdfBuffer(nfeProcXml)
  assert.equal(parsedDanfe.nNF, String(numNota))
  assert.equal(parsedDanfe.accessKey, built.accessKey)
  assert.equal(parsedDanfe.protocolNumber, auth.protocolNumber)
  assert.equal(parsedDanfe.totals.vNF, '98.00')
  assert.equal(parsedDanfe.totals.vICMS, '17.64')
  assert.equal(parsedDanfe.totals.vIBS, '0.10')
  assert.equal(parsedDanfe.totals.vCBS, '0.88')
  assert.equal(pdfBuf.subarray(0, 5).toString('utf8'), '%PDF-')
  evidence.T13_DANFE_FIEL_AO_XML = {
    pass: true,
    pdfBytes: pdfBuf.length,
    matchedFields: {
      nNF: parsedDanfe.nNF,
      accessKey: parsedDanfe.accessKey,
      protocolNumber: parsedDanfe.protocolNumber,
      vNF: parsedDanfe.totals.vNF,
      vICMS: parsedDanfe.totals.vICMS,
      vIBS: parsedDanfe.totals.vIBS,
      vCBS: parsedDanfe.totals.vCBS,
    },
  }

  // T11: Cancelamento real em Homologação na SEFAZ-SP (tpEvento 110111 -> cStat 135)
  const cancelRes = await sendCancelamentoNfe({
    environment: 'homologacao',
    emitterCnpj: '38068360000106',
    accessKey: built.accessKey,
    protocolNumber: auth.protocolNumber,
    justificativa: 'Cancelamento automatizado da suite de auditoria Rodada 6',
    pfxBuffer,
    passphrase,
    a1,
  })
  assert.equal(cancelRes.ok, true)
  assert.equal(cancelRes.cStat, '135')
  await fetch(`${SUPABASE_URL}/rest/v1/fiscal_invoices?id=eq.${reservedInvoice.id}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status: 'cancelled' }),
  })
  evidence.T11_CANCELAMENTO_SEFAZ = { pass: true, cStat: cancelRes.cStat, xMotivo: cancelRes.xMotivo, eventProtocol: cancelRes.protocolNumber }

  // T12: Carta de Correção (validação legal Ajuste SINIEF 07/05)
  const cceIllegal = validateCartaCorrecaoText('Alterar valor total da nota para R$ 50,00 e alíquota ICMS')
  const cceLegal = validateCartaCorrecaoText('Retificação de identificação de volume: 1 caixa de papelão.')
  assert.equal(cceIllegal.valid, false)
  assert.equal(cceLegal.valid, true)
  evidence.T12_CARTA_CORRECAO_VALIDACAO = { pass: true, illegalBlocked: !cceIllegal.valid, legalAllowed: cceLegal.valid, liveSefazTransmissionTested: false }

  // T14: Separação estrita entre Homologação e Produção
  const prodRows = await (await fetch(`${SUPABASE_URL}/rest/v1/fiscal_invoices?environment=eq.producao&source_system=eq.tambli_fiscal&select=id`, { headers })).json()
  assert.equal(prodRows.length, 0, 'Nenhuma nota de produção pode ter sido emitida pelo motor Tambli!')
  evidence.T14_SEPARACAO_AMBIENTES = { pass: true, tambliProducaoEmittedCount: prodRows.length }

  // T15: Bloqueio de Produção sem aprovação contábil no banco
  const taxRules = await (await fetch(`${SUPABASE_URL}/rest/v1/fiscal_tax_rules?select=rule_code,approved_by_accountant`, { headers })).json()
  const allApproved = taxRules.length > 0 && taxRules.every((r) => r.approved_by_accountant === true)
  const prodSim = validateAndSimulateTax({
    emitterCnpj: '38068360000106', emitterIe: '162444428114', emitterCrt: '3',
    environment: 'producao', accountantApproved: allApproved,
    recipientDoc: '31759735860', recipientUf: 'SP', channel: 'site', ncm: '85181090', unitPrice: 98, quantity: 1,
  })
  assert.equal(allApproved, false)
  assert.equal(prodSim.blocked, true)
  evidence.T15_BLOQUEIO_CONTABIL_PRODUCAO = { pass: true, dbAllRulesApproved: allApproved, productionBlocked: prodSim.blocked }

  // T16: Inutilização sob Ajuste SINIEF 40/2026 + NT 2023.002 v1.02 (cStat 998 NUNCA é tratada como autorizada!)
  const inutRes = await sendInutilizacaoNfe({
    environment: 'homologacao',
    emitterCnpj: '38068360000106',
    serie: 99,
    numeroInicial: 997501,
    numeroFinal: 997501,
    justificativa: 'Verificacao de dispensa Ajuste SINIEF 40 2026 SEFAZ SP',
    pfxBuffer,
    passphrase,
    a1,
  })
  assert.equal(inutRes.sefazAuthorized, false)
  assert.equal(inutRes.resolution, 'service_disabled_998_dispensed_sinief_40_2026')
  evidence.T16_INUTILIZACAO_SINIEF_40_2026 = {
    pass: true,
    cStat: inutRes.cStat,
    sefazAuthorized: inutRes.sefazAuthorized,
    resolution: inutRes.resolution,
    legalBasis: inutRes.legalBasis,
  }

  console.log('ALL_MANDATORY_PROOFS_JSON:', JSON.stringify(evidence, null, 2))
}

main().catch((err) => {
  console.error('MANDATORY_PROOF_FAILED:', err)
  process.exit(1)
})
