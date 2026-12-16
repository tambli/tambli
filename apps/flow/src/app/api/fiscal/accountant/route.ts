import { NextRequest, NextResponse } from 'next/server'
import { requireStaff } from '@/lib/require-staff'
import { getServiceSupabase } from '@/lib/fiscal/fiscalPipeline'
import { OFFICIAL_NCM_KNOWLEDGE, checkKnowledgeFreshness } from '@/lib/fiscal/fiscalKnowledgeEngine'
import { classifyProductFiscally } from '@/lib/fiscal/productClassificationEngine'

export const dynamic = 'force-dynamic'

const DEFAULT_GOVERNANCE_TOPICS = [
  {
    rule_code: 'GOV_REGIME_TRIBUTARIO',
    description: 'Regime Tributário (CRT 3: confirmar Lucro Presumido vs Lucro Real)',
    emitter_crt: '3',
    uf_origin: 'SP',
    cfop: '5102',
    cst_or_csosn: '00',
    icms_rate: 18,
    pis_rate: 0.65,
    cofins_rate: 3.0,
    legal_basis: 'Confirmar PIS/COFINS cumulativo (0,65%/3,00%) vs não-cumulativo (1,65%/7,60%).',
  },
  {
    rule_code: 'GOV_ICMS_SP_DIFAL',
    description: 'Alíquota interna ICMS-SP (18%) e DIFAL EC 87/2015',
    emitter_crt: '3',
    uf_origin: 'SP',
    cfop: '6102',
    cst_or_csosn: '00',
    icms_rate: 12,
    pis_rate: 0.65,
    cofins_rate: 3.0,
    legal_basis: 'RICMS-SP + EC 87/2015 (consumidor final não contribuinte).',
  },
  {
    rule_code: 'GOV_IBS_CBS_2026',
    description: 'Reforma Tributária 2026 (IBS 0,10% + CBS 0,90% — NT 2025.002)',
    emitter_crt: '3',
    uf_origin: 'SP',
    cfop: '5102',
    cst_or_csosn: '000',
    icms_rate: 0.1,
    pis_rate: 0,
    cofins_rate: 0.9,
    legal_basis: 'EC 132/2023 · NT 2025.002 (Homologado na SEFAZ-SP; aguarda visto contábil).',
  },
]

export async function GET() {
  const access = await requireStaff()
  if ('response' in access) return access.response

  const supabase = getServiceSupabase()

  // Garante seed inicial das regras de governança e NCMs na tabela relacional fiscal_tax_rules
  const { data: existingRules } = await supabase.from('fiscal_tax_rules').select('*').order('rule_code')
  let rules = existingRules || []
  if (rules.length === 0) {
    const seedRows = [
      ...DEFAULT_GOVERNANCE_TOPICS,
      ...OFFICIAL_NCM_KNOWLEDGE.map((e) => ({
        rule_code: `NCM_${e.ncm}`,
        description: `NCM ${e.ncm} — ${e.description}`,
        emitter_crt: '3',
        uf_origin: 'SP',
        ncm_prefix: e.ncm,
        cfop: '5102',
        cst_or_csosn: '00',
        icms_rate: 18,
        pis_rate: e.monofasicoPisCofins ? 0 : 0.65,
        cofins_rate: e.monofasicoPisCofins ? 0 : 3.0,
        legal_basis: e.legalBasis,
        approved_by_accountant: false,
      })),
    ]
    const { data: inserted } = await supabase
      .from('fiscal_tax_rules')
      .upsert(seedRows, { onConflict: 'rule_code' })
      .select('*')
    rules = inserted || []
  }

  const [{ data: products }, { data: ads }, { data: profiles }, { data: reviewsTable }, { data: invoices }] = await Promise.all([
    supabase.from('products').select('*').limit(200),
    supabase.from('ads').select('id, ml_id, title, sku, status').limit(200),
    supabase.from('fiscal_product_profiles').select('*').limit(200),
    supabase.from('fiscal_accountant_reviews').select('*').order('id'),
    supabase.from('fiscal_invoices').select('id, status, environment, source_system, total_invoice, total_tax_estimated'),
  ])

  const accountantReviews = [
    ...(reviewsTable || []).map((rev) => ({
      id: `REV_${rev.id}`,
      topic: rev.topic,
      current_value: rev.current_value,
      status: rev.status,
      notes: rev.notes,
      reviewed_at: rev.reviewed_at,
    })),
    ...rules.map((r) => ({
      id: r.rule_code,
      topic: r.description,
      current_value: `CFOP ${r.cfop} · CST ${r.cst_or_csosn} · ICMS ${r.icms_rate}% · PIS ${r.pis_rate}% · COFINS ${r.cofins_rate}%`,
      status: r.approved_by_accountant ? 'approved' : 'pending',
      notes: r.legal_basis,
      reviewed_at: r.approved_at,
    })),
  ]

  const profMap = new Map((profiles || []).map((pr: Record<string, unknown>) => [String(pr.sku), pr]))
  const combinedCatalog = [
    ...(products || []).map((p: Record<string, unknown>) => ({
      sku: String(p.sku || p.id),
      name: String(p.name || p.title || 'Produto sem nome'),
      ncm: p.ncm ? String(p.ncm).replace(/\D/g, '') : null,
      source: 'products',
    })),
    ...(ads || []).map((a: Record<string, unknown>) => ({
      sku: String(a.sku || a.ml_id || a.id),
      name: String(a.title || 'Anúncio Mercado Livre'),
      ncm: null as string | null,
      source: 'ads',
    })),
  ]

  const catalogAudit = combinedCatalog.map((p) => {
    const sku = p.sku
    const name = p.name
    const savedProf = profMap.get(sku)
    const currentNcm = savedProf?.ncm ? String(savedProf.ncm) : p.ncm
    const cls = classifyProductFiscally({ sku, name })
    const matchingRule = rules.find((r) => r.ncm_prefix && r.ncm_prefix === (currentNcm || cls.recommended?.ncm))
    const issues: string[] = []
    if (!currentNcm) issues.push('Produto sem NCM definido no catálogo')
    if (!matchingRule?.approved_by_accountant) issues.push('Regra NCM aguardando aprovação contábil')

    return {
      sku,
      name,
      source: p.source,
      hasProfile: Boolean(currentNcm || savedProf),
      ncm: currentNcm,
      suggestedNcm: cls.recommended?.ncm || null,
      confidencePct: cls.recommended?.confidencePct || 0,
      approvalStatus: matchingRule?.approved_by_accountant ? 'approved' : 'pending',
      issues,
    }
  })

  return NextResponse.json({
    ok: true,
    knowledgeStats: {
      ...checkKnowledgeFreshness(),
      totalNcms: OFFICIAL_NCM_KNOWLEDGE.length,
      totalCests: OFFICIAL_NCM_KNOWLEDGE.filter((e) => Boolean(e.cest)).length,
      approvedRules: rules.filter((r) => r.approved_by_accountant).length,
      pendingRules: rules.filter((r) => !r.approved_by_accountant).length,
    },
    accountantReviews,
    catalogAudit,
    invoiceSummary: {
      total: (invoices || []).length,
      authorized: (invoices || []).filter((i) => i.status === 'authorized').length,
      cancelled: (invoices || []).filter((i) => i.status === 'cancelled').length,
      rejected: (invoices || []).filter((i) => i.status === 'rejected').length,
      blingImported: (invoices || []).filter((i) => i.source_system === 'bling_import').length,
    },
  })
}

export async function POST(request: NextRequest) {
  const access = await requireStaff()
  if ('response' in access) return access.response

  const body = await request.json().catch(() => ({}))
  const supabase = getServiceSupabase()
  const actor = access.user.id

  if (body.action === 'review_topic') {
    return NextResponse.json(
      { ok: false, error: 'O visto contábil exige identidade e autorização verificadas do contador. Esta ação está bloqueada.' },
      { status: 403 }
    )
  }

  if (body.action === 'upsert_sku_profile' && body.sku && body.ncm) {
    const ncm = String(body.ncm).replace(/\D/g, '')
    if (ncm.length !== 8) {
      return NextResponse.json({ ok: false, error: 'NCM deve ter 8 dígitos.' }, { status: 400 })
    }
    const { data, error } = await supabase
      .from('fiscal_tax_rules')
      .upsert(
        {
          rule_code: `SKU_${String(body.sku)}`,
          description: `SKU ${String(body.sku)} — ${String(body.productName || body.sku)}`,
          emitter_crt: '3',
          uf_origin: 'SP',
          ncm_prefix: ncm,
          cfop: '5102',
          cst_or_csosn: '00',
          icms_rate: 18,
          pis_rate: 0.65,
          cofins_rate: 3.0,
          legal_basis: body.legalBasis ? String(body.legalBasis) : 'Ficha fiscal por SKU vinculada ao catálogo',
          approved_by_accountant: false,
        },
        { onConflict: 'rule_code' }
      )
      .select('*')
      .single()

    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })

    await supabase.from('fiscal_audit_logs').insert({
      actor,
      action: 'upsert_sku_fiscal_rule',
      details: { sku: body.sku, ncm },
    })

    return NextResponse.json({ ok: true, profile: data })
  }

  return NextResponse.json({ ok: false, error: 'Ação inválida.' }, { status: 400 })
}
