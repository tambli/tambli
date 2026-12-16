/**
 * ============================================================================
 * TAMBLI UNIFIED FISCAL PIPELINE — FONTE ÚNICA DE VERDADE E EXECUÇÃO
 * ============================================================================
 * Conecta todos os motores sem caminhos paralelos:
 *   1. Catálogo Mestre (fiscal_product_profiles) + FiscalKnowledgeEngine + ProductClassificationEngine
 *   2. Aprovação Contábil persistida no banco (fiscal_accountant_reviews — imune a bypass de frontend)
 *   3. Cálculo Tributário + Auditor Independente + IBS/CBS 2026 + FiscalGate
 *   4. Reserva pré-transmissão (status='processing' + access_key salva antes da rede)
 *   5. Assinatura XMLDSig + NFeAutorizacao4 + Recuperação automática por NFeConsultaProtocolo4 em timeout
 *   6. Persistência relacional (invoices, items, memories, audit_logs) + DANFE PDF fiel ao XML
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { buildNfe400Xml, resolveCfopForSp, type SefazEnvironment } from './sefazSpEngine'
import { extractA1FromPfx, signNfeXml, transmitNfeAutorizacao4 } from './sefazSigner'
import { queryNfeProtocolByKey } from './sefazEvents'
import { runFiscalGate } from './fiscalGate'
import { lookupNcmKnowledge } from './fiscalKnowledgeEngine'
import { classifyProductFiscally } from './productClassificationEngine'
import { calculateIbsCbs } from './taxApuration'
import { decryptFiscalSecret } from './certCrypto'
import { resolveFiscalEmitterAddress } from './emitterAddress'

export interface UnifiedFiscalItemInput {
  sku: string
  description: string
  ncm?: string
  cest?: string
  origin?: string
  unit?: string
  quantity: number
  unitPrice: number
}

export interface UnifiedFiscalEmissionRequest {
  environment?: SefazEnvironment
  channel: 'presencial' | 'site' | 'mercadolivre' | 'shopee' | 'magalu' | 'shein' | 'amazon'
  orderId?: string
  naturezaOperacao?: string
  finNFe?: '1' | '4'
  refNFe?: string
  indPres?: '0' | '1' | '2' | '9'
  emittedBy: string
  recipient: {
    name: string
    cpfCnpj: string
    email?: string
    uf: string
    city: string
    cMun?: string
    neighborhood: string
    street: string
    number: string
    cep: string
  }
  items: UnifiedFiscalItemInput[]
  freight?: number
  discount?: number
  simulateNetworkDropAfterAuth?: boolean
}

export function getServiceSupabase(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

async function isProductionApprovedByAccountantInDb(supabase: SupabaseClient): Promise<boolean> {
  const [{ data: rules }, { data: reviews }] = await Promise.all([
    supabase.from('fiscal_tax_rules').select('rule_code, approved_by_accountant'),
    supabase.from('fiscal_accountant_reviews').select('id, status'),
  ])
  if (!rules || rules.length === 0) return false
  const rulesOk = rules.every((row) => row.approved_by_accountant === true)
  const reviewsOk = !reviews || reviews.length === 0 ? false : reviews.every((r) => r.status === 'approved')
  return rulesOk && reviewsOk
}

export async function executeUnifiedFiscalEmission(req: UnifiedFiscalEmissionRequest) {
  const supabase = getServiceSupabase()
  const environment: SefazEnvironment = req.environment || 'homologacao'
  const isReturn = req.finNFe === '4'
  const refKeyClean = String(req.refNFe || '').replace(/\D/g, '')

  if (isReturn && refKeyClean.length !== 44) {
    return {
      ok: false,
      blocked: true,
      status: 422,
      error: '[DEVOLUCAO_REFNFE_REQUIRED] NF-e de Devolução (finNFe=4) exige a Chave de Acesso de 44 dígitos da NF-e original (refNFe).',
    }
  }

  // A configuração do canal é uma trava do servidor, não apenas um seletor na interface.
  // Emissão presencial é sempre manual e passa pelas demais travas fiscais abaixo.
  if (req.channel !== 'presencial') {
    const { data: channelSetting, error: channelError } = await supabase
      .from('fiscal_channel_settings')
      .select('responsible_emitter, emission_mode')
      .eq('channel', req.channel)
      .maybeSingle()
    if (channelError || !channelSetting) {
      return { ok: false, blocked: true, status: 503, error: 'Configuração fiscal do canal indisponível.' }
    }
    if (channelSetting.responsible_emitter !== 'tambli_flow' || channelSetting.emission_mode === 'disabled') {
      return { ok: false, blocked: true, status: 409, error: 'Emissão pelo Tambli FLOW desativada neste canal.' }
    }
  }

  // 0. Carrega credenciais e emissor do servidor
  const { data: cfgRow } = await supabase
    .from('integration_configs')
    .select('credentials, environment')
    .eq('id', 'sefaz_sp_direct')
    .maybeSingle()

  if (environment === 'producao' && cfgRow?.environment !== 'producao') {
    return { ok: false, blocked: true, status: 409, error: 'Emissão em produção não habilitada na configuração fiscal.' }
  }

  const creds = (cfgRow?.credentials || {}) as Record<string, string | number>
  const emitterAddress = resolveFiscalEmitterAddress(creds)
  const emitterCnpj = String(creds.cnpj || '38068360000106').replace(/\D/g, '')
  const emitterIe = String(creds.ie || '162444428114').replace(/\D/g, '')
  const pfxBase64 = decryptFiscalSecret(String(creds.pfxBase64 || ''))
  const passphrase = decryptFiscalSecret(String(creds.passphrase || ''))

  if (!pfxBase64 || !passphrase) {
    return { ok: false, status: 400, error: 'Certificado Digital A1 não configurado no servidor.' }
  }
  const pfxBuffer = Buffer.from(pfxBase64, 'base64')

  // 1. Idempotência e Recuperação Prévia: verifica se este pedido já possui nota autorizada ou em processamento
  if (req.orderId) {
    const { data: existing } = await supabase
      .from('fiscal_invoices')
      .select('id, numero, serie, access_key, protocol_number, status, sefaz_cstat, sefaz_xmotivo, xml_authorized')
      .eq('emitter_cnpj', emitterCnpj)
      .eq('environment', environment)
      .eq('channel', req.channel)
      .eq('order_id', req.orderId)
      .neq('status', 'cancelled')
      .maybeSingle()

    if (existing) {
      if (existing.status === 'authorized') {
        return {
          ok: true,
          recovered: true,
          reason: 'idempotent_already_authorized',
          invoiceId: existing.id,
          numero: existing.numero,
          serie: existing.serie,
          accessKey: existing.access_key,
          protocolNumber: existing.protocol_number,
          danfeUrl: `/api/fiscal/sefaz/danfe/${existing.id}`,
        }
      }
      if (existing.status === 'processing' && existing.access_key) {
        // Consulta oficial NFeConsultaProtocolo4 antes de qualquer tentativa de nova emissão!
        const check = await queryNfeProtocolByKey({
          environment,
          accessKey: existing.access_key,
          pfxBuffer,
          passphrase,
        })
        if (check.authorized && check.protocolNumber) {
          await supabase
            .from('fiscal_invoices')
            .update({
              status: 'authorized',
              protocol_number: check.protocolNumber,
              sefaz_cstat: check.cStat,
              sefaz_xmotivo: check.xMotivo,
              authorized_at: new Date().toISOString(),
            })
            .eq('id', existing.id)

          await supabase.from('fiscal_audit_logs').insert({
            invoice_id: existing.id,
            actor: 'recovery_engine',
            action: 'protocol_recovered_from_sefaz',
            details: { accessKey: existing.access_key, protocolNumber: check.protocolNumber, cStat: check.cStat },
          })

          return {
            ok: true,
            recovered: true,
            reason: 'recovered_after_interruption',
            invoiceId: existing.id,
            numero: existing.numero,
            serie: existing.serie,
            accessKey: existing.access_key,
            protocolNumber: check.protocolNumber,
            danfeUrl: `/api/fiscal/sefaz/danfe/${existing.id}`,
          }
        }
      }
    }
  }

  // 2. Verifica aprovação contábil persistida no banco (impossível burlar via frontend)
  const accountantApproved =
    environment === 'producao' ? await isProductionApprovedByAccountantInDb(supabase) : false

  // 3. Enriquecimento por SKU (Ficha Fiscal do Catálogo Mestre + FiscalKnowledgeEngine + ProductClassificationEngine)
  const skus = req.items.map((i) => i.sku).filter(Boolean)
  const profileMap = new Map<string, Record<string, unknown>>()
  if (skus.length > 0) {
    const { data: profiles } = await supabase.from('fiscal_product_profiles').select('*').in('sku', skus)
    if (profiles && profiles.length > 0) {
      for (const p of profiles) profileMap.set(String(p.sku), p)
    } else {
      const { data: skuRules } = await supabase
        .from('fiscal_tax_rules')
        .select('*')
        .in('rule_code', skus.map((s) => `SKU_${s}`))
      for (const r of skuRules || []) {
        const skuKey = String(r.rule_code).replace(/^SKU_/, '')
        profileMap.set(skuKey, { sku: skuKey, ncm: r.ncm_prefix })
      }
    }
  }

  const recipientUf = (req.recipient.uf || 'SP').toUpperCase()
  const resolvedItems: Array<{
    input: UnifiedFiscalItemInput
    ncm: string
    cest?: string
    origin: string
    hasSt: boolean
    monofasico: boolean
    mvaPct: number
    ipiRatePct: number
    cfop: string
    gate: ReturnType<typeof runFiscalGate>
    ibsCbs: ReturnType<typeof calculateIbsCbs>
  }> = []

  const totalProductsGross = req.items.reduce(
    (acc, it) => acc + Math.max(0, Number(it.quantity) || 0) * Math.max(0, Number(it.unitPrice) || 0),
    0
  )

  for (const item of req.items) {
    const profile = profileMap.get(item.sku)
    let resolvedNcm = String(profile?.ncm || item.ncm || '').replace(/\D/g, '')

    // Se SKU não possui NCM informado, aciona ProductClassificationEngine
    if (!resolvedNcm) {
      const suggestion = classifyProductFiscally({ name: item.description, sku: item.sku })
      if (suggestion.recommended && suggestion.recommended.confidencePct >= 85) {
        resolvedNcm = suggestion.recommended.ncm
      }
    }

    const knowledge = lookupNcmKnowledge(resolvedNcm)
    const hasSt = Boolean(profile?.has_icms_st ?? knowledge?.hasStSp ?? false)
    const cest = String(profile?.cest || item.cest || knowledge?.cest || '').replace(/\D/g, '')
    const origin = String(profile?.origin || item.origin || '0')
    const monofasico = Boolean(profile?.monofasico_pis_cofins ?? knowledge?.monofasicoPisCofins ?? false)
    const mvaPct = Number(profile?.mva_pct ?? 0)
    const ipiRatePct = Number(profile?.ipi_rate_pct ?? knowledge?.ipiRatePct ?? 0)

    const itemGross = Math.max(0, Number(item.quantity) || 0) * Math.max(0, Number(item.unitPrice) || 0)
    const share = totalProductsGross > 0 ? itemGross / totalProductsGross : 1 / Math.max(1, req.items.length)
    const freightShare = Number(((req.freight || 0) * share).toFixed(2))
    const discountShare = Number(((req.discount || 0) * share).toFixed(2))

    const gate = runFiscalGate({
      emitterCnpj,
      emitterIe,
      emitterCrt: '3',
      environment,
      accountantApproved,
      recipientDoc: req.recipient.cpfCnpj,
      recipientUf,
      channel: req.channel,
      ncm: resolvedNcm,
      cest,
      origin,
      hasSt,
      mvaPct,
      ipiRatePct,
      monofasico,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      freight: freightShare,
      discount: discountShare,
    })

    if (!gate.approved) {
      await supabase.from('fiscal_audit_logs').insert({
        actor: req.emittedBy,
        action: 'fiscal_gate_blocked',
        details: { sku: item.sku, reasons: gate.blockingReasons, memory: gate.memory },
      })
      return {
        ok: false,
        blocked: true,
        status: 422,
        error: gate.blockingReasons.join(' | '),
        memory: gate.memory,
      }
    }

    const ibsCbs = calculateIbsCbs({ year: 2026, baseCalculo: gate.memory.baseCalculo })
    const cfop = resolveCfopForSp(recipientUf, hasSt, isReturn)
    resolvedItems.push({ input: item, ncm: resolvedNcm, cest, origin, hasSt, monofasico, mvaPct, ipiRatePct, cfop, gate, ibsCbs })
  }

  // 4. Reserva transacional de numeração + persistência da chave ANTES da transmissão
  const minNum = environment === 'homologacao' ? 900000 : 9
  const { data: lastRow } = await supabase
    .from('fiscal_invoices')
    .select('numero')
    .eq('emitter_cnpj', emitterCnpj)
    .eq('environment', environment)
    .eq('serie', 1)
    .gte('numero', minNum)
    .order('numero', { ascending: false })
    .limit(1)
    .maybeSingle()

  const nextNumero = lastRow?.numero ? Number(lastRow.numero) + 1 : minNum + 1
  const natureza = req.naturezaOperacao || String(creds.naturezaOperacao || 'Venda de mercadoria a nao contribuinte')

  const { accessKey, xml, totalNota } = buildNfe400Xml({
    emitter: {
      cnpj: emitterCnpj,
      ie: emitterIe,
      razaoSocial: String(creds.razaoSocial || 'Tambli Comercio LTDA'),
      crt: '3',
      ...emitterAddress,
      uf: 'SP',
      serie: 1,
      environment,
    },
    recipient: {
      nome: req.recipient.name,
      cpfCnpj: req.recipient.cpfCnpj,
      email: req.recipient.email,
      logradouro: req.recipient.street,
      numero: req.recipient.number,
      bairro: req.recipient.neighborhood,
      municipio: req.recipient.city,
      cMun: req.recipient.cMun || '3550308',
      uf: recipientUf,
      cep: req.recipient.cep,
    },
    items: resolvedItems.map((r) => ({
      codigo: r.input.sku,
      descricao: r.input.description,
      ncm: r.ncm,
      cest: r.cest || undefined,
      cfop: r.cfop,
      unidade: r.input.unit || 'UN',
      quantidade: r.input.quantity,
      valorUnitario: r.input.unitPrice,
      origin: r.origin,
      cstIcms: r.gate.memory.cstOrCsosn,
      baseCalculoIcms: r.gate.memory.baseCalculo,
      icmsRatePct: r.gate.memory.icmsRatePct,
      icmsAmount: r.gate.memory.icmsAmount,
      destInternalRatePct: r.gate.memory.icmsRatePct + r.gate.memory.difalRatePct,
      difalAmount: r.gate.memory.difalAmount,
      fcpRatePct: r.gate.memory.fcpRatePct,
      fcpAmount: r.gate.memory.fcpAmount,
      monofasico: r.monofasico,
      pisRatePct: r.gate.memory.pisRatePct,
      pisAmount: r.gate.memory.pisAmount,
      cofinsRatePct: r.gate.memory.cofinsRatePct,
      cofinsAmount: r.gate.memory.cofinsAmount,
    })),
    numeroNota: nextNumero,
    naturezaOperacao: isReturn ? req.naturezaOperacao || 'Devolucao de mercadoria' : natureza,
    valorFrete: req.freight || 0,
    valorDesconto: req.discount || 0,
    finNFe: isReturn ? '4' : '1',
    refNFe: isReturn ? refKeyClean : undefined,
    indPres: req.indPres || (req.channel === 'presencial' ? '1' : req.channel === 'site' ? '2' : '9'),
    channel: req.channel,
  })

  const totalTaxEstimated = Number(
    resolvedItems.reduce((acc, r) => acc + r.gate.memory.totalEstimatedTax, 0).toFixed(2)
  )

  const { data: reserved, error: reserveErr } = await supabase
    .from('fiscal_invoices')
    .insert({
      emitter_cnpj: emitterCnpj,
      environment,
      modelo: '55',
      serie: 1,
      numero: nextNumero,
      access_key: accessKey,
      status: 'processing',
      distribution_status: 'pending',
      channel: req.channel,
      order_id: req.orderId || null,
      natureza_operacao: natureza,
      recipient_name: req.recipient.name,
      recipient_doc: req.recipient.cpfCnpj.replace(/\D/g, ''),
      recipient_uf: recipientUf,
      total_products: Number(totalProductsGross.toFixed(2)),
      total_freight: Number((req.freight || 0).toFixed(2)),
      total_discount: Number((req.discount || 0).toFixed(2)),
      total_tax_estimated: totalTaxEstimated,
      total_invoice: totalNota,
      emitted_by: req.emittedBy,
      source_system: 'tambli_fiscal',
    })
    .select('id, created_at')
    .single()

  if (reserveErr || !reserved) {
    return { ok: false, status: 409, error: reserveErr?.message || 'Falha ao reservar numeração fiscal.' }
  }

  // 5. Assinatura XMLDSig + Transmissão com Recuperação Automática de Timeout
  const a1 = extractA1FromPfx(pfxBuffer, passphrase)
  const signedXml = signNfeXml(xml, a1)

  let authResult: Awaited<ReturnType<typeof transmitNfeAutorizacao4>>
  try {
    authResult = await transmitNfeAutorizacao4({
      environment,
      signedNfeXml: signedXml,
      pfxBuffer,
      passphrase,
    })
    if (req.simulateNetworkDropAfterAuth) {
      throw new Error('SIMULATED_NETWORK_DROP_AFTER_SEFAZ_AUTH')
    }
  } catch (networkErr) {
    // RECUPERAÇÃO AUTOMÁTICA: antes de marcar erro ou gerar nova nota, consulta a chave na SEFAZ!
    const recovered = await queryNfeProtocolByKey({
      environment,
      accessKey,
      pfxBuffer,
      passphrase,
    })
    if (recovered.authorized && recovered.protocolNumber) {
      const nfeProc = recovered.protNFeXml
        ? `<?xml version="1.0" encoding="UTF-8"?><nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">${signedXml}${recovered.protNFeXml}</nfeProc>`
        : signedXml
      authResult = {
        ok: true,
        httpStatus: 200,
        cStat: recovered.cStat,
        xMotivo: `${recovered.xMotivo} [Recuperado via NFeConsultaProtocolo4]`,
        protocolNumber: recovered.protocolNumber,
        dhRecbto: recovered.dhRecbto,
        protNFeXml: recovered.protNFeXml,
        nfeProcXml: nfeProc,
        latencyMs: recovered.latencyMs,
      }
    } else {
      return {
        ok: false,
        status: 504,
        invoiceId: reserved.id,
        accessKey,
        error: `Falha de rede na transmissão (${(networkErr as Error).message}). A chave ${accessKey} permanece reservada em processamento para reconciliação sem duplicar.`,
      }
    }
  }

  const danfeUrl = `/api/fiscal/sefaz/danfe/${reserved.id}`

  // 6. Atualiza a nota reservada com o protocolo oficial + itens + memória + auditoria
  await supabase
    .from('fiscal_invoices')
    .update({
      status: authResult.ok ? 'authorized' : 'rejected',
      protocol_number: authResult.protocolNumber || null,
      sefaz_cstat: authResult.cStat || null,
      sefaz_xmotivo: authResult.xMotivo || null,
      xml_authorized: authResult.nfeProcXml || signedXml,
      danfe_url: authResult.ok ? danfeUrl : null,
      distribution_status: environment === 'homologacao' ? 'not_applicable' : 'pending',
      authorized_at: authResult.ok ? new Date().toISOString() : null,
    })
    .eq('id', reserved.id)

  await supabase.from('fiscal_invoice_items').insert(
    resolvedItems.map((r, idx) => ({
      invoice_id: reserved.id,
      item_index: idx + 1,
      sku: r.input.sku,
      description: r.input.description,
      ncm: r.ncm,
      cest: r.cest || null,
      cfop: r.cfop,
      cst_or_csosn: r.gate.memory.cstOrCsosn,
      origin: r.origin,
      quantity: r.input.quantity,
      unit_price: r.input.unitPrice,
      total_item: Number((r.input.quantity * r.input.unitPrice).toFixed(2)),
      icms_rate_pct: r.gate.memory.icmsRatePct,
      icms_amount: r.gate.memory.icmsAmount,
      difal_amount: r.gate.memory.difalAmount,
      fcp_amount: r.gate.memory.fcpAmount,
      icms_st_amount: r.gate.memory.icmsStAmount,
      ipi_amount: r.gate.memory.ipiAmount,
      pis_amount: r.gate.memory.pisAmount,
      cofins_amount: r.gate.memory.cofinsAmount,
    }))
  )

  await supabase.from('fiscal_calculation_memories').insert({
    invoice_id: reserved.id,
    engine_version: 'v6-unified-nt2025.002',
    crt: '3',
    rules_snapshot: resolvedItems.map((r) => ({ sku: r.input.sku, memory: r.gate.memory, ibsCbs: r.ibsCbs })),
    audit_passed: true,
    audit_notes: resolvedItems.flatMap((r) => r.gate.memory.issues.map((i) => i.message)),
  })

  await supabase.from('fiscal_audit_logs').insert({
    invoice_id: reserved.id,
    actor: req.emittedBy,
    action: authResult.ok ? 'nfe_authorized' : 'nfe_rejected',
    details: {
      numero: nextNumero,
      accessKey,
      cStat: authResult.cStat,
      protocolNumber: authResult.protocolNumber,
      environment,
      channel: req.channel,
    },
  })

  return {
    ok: authResult.ok,
    status: authResult.ok ? 200 : 422,
    invoiceId: reserved.id,
    numero: nextNumero,
    serie: 1,
    accessKey,
    protocolNumber: authResult.protocolNumber || null,
    cStat: authResult.cStat,
    xMotivo: authResult.xMotivo,
    latencyMs: authResult.latencyMs,
    totalNota,
    totalTaxEstimated,
    danfeUrl,
  }
}
