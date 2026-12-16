import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { requireStaff } from '@/lib/require-staff'
import { decryptFiscalSecret, encryptFiscalSecret } from '@/lib/fiscal/certCrypto'
import { extractA1FromPfx } from '@/lib/fiscal/sefazSigner'
import { resolveFiscalEmitterAddress } from '@/lib/fiscal/emitterAddress'

export const dynamic = 'force-dynamic'

function getAdminSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export async function GET() {
  const access = await requireStaff()
  if ('response' in access) return access.response

  const supabase = getAdminSupabase()
  const [{ data }, { data: channels, error: channelsError }, { data: reviews }, { data: rules }] = await Promise.all([
    supabase
      .from('integration_configs')
      .select('id, status, environment, enabled, credentials, updated_at')
      .eq('id', 'sefaz_sp_direct')
      .maybeSingle(),
    supabase.from('fiscal_channel_settings').select('*').order('channel'),
    supabase.from('fiscal_accountant_reviews').select('id, status'),
    supabase.from('fiscal_tax_rules').select('rule_code, approved_by_accountant'),
  ])

  const creds = (data?.credentials || {}) as Record<string, string | number | boolean>
  const emitterAddress = resolveFiscalEmitterAddress(creds)
  const hasPfx = Boolean(creds.pfxBase64 && creds.passphrase)

  let certValidTo: string | null = null
  let certDaysRemaining: number | null = null
  let certSubjectCn: string | null = null

  if (hasPfx) {
    try {
      const pfxBuf = Buffer.from(decryptFiscalSecret(String(creds.pfxBase64)), 'base64')
      const pass = decryptFiscalSecret(String(creds.passphrase))
      const extracted = extractA1FromPfx(pfxBuf, pass)
      certSubjectCn = extracted.subjectCn || null
      if (extracted.validTo) {
        certValidTo = extracted.validTo
        certDaysRemaining = Math.floor((new Date(extracted.validTo).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
      }
    } catch {
      // Mantém campos nulos se o certificado estiver ilegível
    }
  }

  const allReviewsApproved = Boolean(reviews && reviews.length > 0 && reviews.every((r) => r.status === 'approved'))
  const allRulesApproved = Boolean(rules && rules.length > 0 && rules.every((r) => r.approved_by_accountant === true))
  const accountantLocked = !(allReviewsApproved && allRulesApproved)

  return NextResponse.json({
    configured: hasPfx,
    environment: data?.environment || 'homologacao',
    accountantLocked,
    certValidTo,
    certDaysRemaining,
    certSubjectCn,
    cnpj: String(creds.cnpj || '38.068.360/0001-06'),
    ie: String(creds.ie || '162444428114'),
    razaoSocial: String(creds.razaoSocial || 'Tambli Comercio LTDA'),
    ...emitterAddress,
    serie: Number(creds.serie || 1),
    nextNumber: Number(creds.nextNumber || 9),
    autoEmitChannels: Array.isArray(creds.autoEmitChannels)
      ? creds.autoEmitChannels
      : ['site', 'mercadolivre', 'shopee', 'magalu', 'shein'],
    channelSettings: channels || [],
    channelSettingsError: channelsError?.message || null,
    updatedAt: data?.updated_at || null,
  })
}

export async function POST(request: NextRequest) {
  const access = await requireStaff()
  if ('response' in access) return access.response

  try {
    const body = await request.json()
    const supabase = getAdminSupabase()

    // Atualiza canal individual na tabela relacional fiscal_channel_settings se solicitado
    if (body.channelUpdate && body.channelUpdate.channel) {
      const cu = body.channelUpdate
      if (!['manual', 'automatic', 'disabled'].includes(cu.emissionMode) || !['bling', 'tambli_flow'].includes(cu.responsibleEmitter)) {
        return NextResponse.json({ ok: false, error: 'Configuração de canal inválida.' }, { status: 400 })
      }
      const { data: updatedCh, error: chErr } = await supabase
        .from('fiscal_channel_settings')
        .update({
          emission_mode: cu.emissionMode,
          responsible_emitter: cu.responsibleEmitter,
          auto_distribute: Boolean(cu.autoDistribute),
          updated_at: new Date().toISOString(),
        })
        .eq('channel', String(cu.channel))
        .select('*')
        .single()
      if (chErr) return NextResponse.json({ ok: false, error: chErr.message }, { status: 500 })
      return NextResponse.json({ ok: true, channel: updatedCh })
    }

    // Trava server-side: impede ativar ambiente Produção sem aprovação contábil completa no banco
    if (body.environment === 'producao') {
      const { data: ownerProfile } = await supabase
        .from('profiles')
        .select('is_master')
        .eq('id', access.user.id)
        .maybeSingle()
      if (ownerProfile?.is_master !== true) {
        return NextResponse.json({ ok: false, error: 'Somente o proprietário pode habilitar produção.' }, { status: 403 })
      }
      const [{ data: reviews }, { data: rules }] = await Promise.all([
        supabase.from('fiscal_accountant_reviews').select('id, status'),
        supabase.from('fiscal_tax_rules').select('rule_code, approved_by_accountant'),
      ])
      const allReviewsApproved = Boolean(reviews && reviews.length > 0 && reviews.every((r) => r.status === 'approved'))
      const allRulesApproved = Boolean(rules && rules.length > 0 && rules.every((r) => r.approved_by_accountant === true))
      if (!allReviewsApproved || !allRulesApproved) {
        return NextResponse.json(
          {
            ok: false,
            error: 'Ambiente de Produção bloqueado no servidor: conclua todas as aprovações na Central de Pendências Contábeis antes de mudar o ambiente.',
          },
          { status: 422 }
        )
      }
    }

    const { data: existing } = await supabase
      .from('integration_configs')
      .select('credentials, environment')
      .eq('id', 'sefaz_sp_direct')
      .maybeSingle()

    const prev = (existing?.credentials || {}) as Record<string, unknown>
    const nextCreds: Record<string, unknown> = {
      ...prev,
      cnpj: String(body.cnpj || prev.cnpj || '38.068.360/0001-06'),
      ie: String(body.ie || prev.ie || '162444428114'),
      razaoSocial: String(body.razaoSocial || prev.razaoSocial || 'Tambli Comercio LTDA'),
      serie: Math.max(1, Number(body.serie || prev.serie || 1)),
      nextNumber: Math.max(1, Number(body.nextNumber || prev.nextNumber || 9)),
      autoEmitChannels: Array.isArray(body.autoEmitChannels)
        ? body.autoEmitChannels
        : prev.autoEmitChannels || ['site', 'mercadolivre', 'shopee', 'magalu', 'shein'],
    }

    if (typeof body.pfxBase64 === 'string' && body.pfxBase64.trim().length > 20) {
      nextCreds.pfxBase64 = encryptFiscalSecret(body.pfxBase64.trim())
    }
    if (typeof body.passphrase === 'string' && body.passphrase.trim().length > 0) {
      nextCreds.passphrase = encryptFiscalSecret(body.passphrase.trim())
    }

    const hasCert = Boolean(nextCreds.pfxBase64 && nextCreds.passphrase)
    const environment = body.environment === 'producao' || body.environment === 'homologacao'
      ? body.environment
      : (existing?.environment || 'homologacao')

    const { error } = await supabase.from('integration_configs').upsert(
      {
        id: 'sefaz_sp_direct',
        name: 'Emissor Próprio Tambli (SEFAZ-SP)',
        category: 'fiscal',
        status: hasCert ? 'connected' : 'pending_credentials',
        environment,
        enabled: hasCert,
        credentials: nextCreds,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    )

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
    }

    return NextResponse.json({ ok: true, configured: hasCert, environment })
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Erro ao salvar configuração fiscal' },
      { status: 400 }
    )
  }
}
