import { NextRequest, NextResponse } from 'next/server'
import { requireStaff } from '@/lib/require-staff'
import { getServiceSupabase } from '@/lib/fiscal/fiscalPipeline'
import { decryptFiscalSecret } from '@/lib/fiscal/certCrypto'
import { queryNfeProtocolByKey, validateCartaCorrecaoText } from '@/lib/fiscal/sefazEvents'
import { cancelAuthorizedInvoiceBySefaz } from '@/lib/fiscal/fiscalCancellation'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const access = await requireStaff()
  if ('response' in access) return access.response

  const body = await request.json().catch(() => ({}))
  const supabase = getServiceSupabase()

  if (body.eventType === 'query' && body.accessKey) {
    const { data: cfgRow } = await supabase
      .from('integration_configs')
      .select('credentials')
      .eq('id', 'sefaz_sp_direct')
      .maybeSingle()

    const creds = (cfgRow?.credentials || {}) as Record<string, string | number>
    const pfxBase64 = decryptFiscalSecret(String(creds.pfxBase64 || ''))
    const passphrase = decryptFiscalSecret(String(creds.passphrase || ''))
    if (!pfxBase64 || !passphrase) {
      return NextResponse.json({ ok: false, error: 'Certificado A1 não configurado.' }, { status: 400 })
    }
    const pfxBuffer = Buffer.from(pfxBase64, 'base64')

    const q = await queryNfeProtocolByKey({
      environment: body.environment === 'producao' ? 'producao' : 'homologacao',
      accessKey: String(body.accessKey),
      pfxBuffer,
      passphrase,
    })
    return NextResponse.json({ ok: true, result: q })
  }

  if (body.eventType === 'cancel' && body.invoiceId) {
    const result = await cancelAuthorizedInvoiceBySefaz({
      invoiceId: String(body.invoiceId),
      justificativa: String(body.justificativa || ''),
      createdBy: access.user?.id || 'staff',
      actor: access.user?.id || 'staff',
      enforceDeadline: body.enforceDeadline !== false,
      supabase,
    })

    if (result.ok) {
      return NextResponse.json({ ok: true, cancel: result.cancel }, { status: 200 })
    }
    return NextResponse.json(
      { ok: false, error: result.error, code: result.code, cancel: result.cancel },
      { status: result.status || 422 }
    )
  }

  if (body.eventType === 'validate_cce') {
    const check = validateCartaCorrecaoText(String(body.texto || ''))
    return NextResponse.json({ ok: check.valid, ...check }, { status: check.valid ? 200 : 422 })
  }

  return NextResponse.json({ ok: false, error: 'Evento fiscal inválido.' }, { status: 400 })
}
