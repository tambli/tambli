import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { requireStaff } from '@/lib/require-staff'
import { checkSefazSpStatus, SEFAZ_SP_CONFIG, type SefazEnvironment } from '@/lib/fiscal/sefazSpEngine'
import { decryptFiscalSecret } from '@/lib/fiscal/certCrypto'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const access = await requireStaff()
  if ('response' in access) return access.response

  const envParam = request.nextUrl.searchParams.get('env')
  const environment: SefazEnvironment = envParam === 'producao' ? 'producao' : 'homologacao'

  let pfxBase64 = process.env.SEFAZ_A1_PFX_BASE64 || ''
  let passphrase = process.env.SEFAZ_A1_PASSWORD || ''

  // Fallback seguro: busca credencial write-only no Supabase (integration_configs id = 'sefaz_sp_direct')
  if (!pfxBase64 && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    )
    const { data } = await supabase
      .from('integration_configs')
      .select('credentials, environment')
      .eq('id', 'sefaz_sp_direct')
      .maybeSingle()

    const creds = (data?.credentials || {}) as Record<string, string>
    pfxBase64 = decryptFiscalSecret(creds.pfxBase64 || '')
    passphrase = decryptFiscalSecret(creds.passphrase || '')
  }

  if (!pfxBase64 || !passphrase) {
    return NextResponse.json({
      ok: false,
      configured: false,
      uf: SEFAZ_SP_CONFIG.uf,
      city: SEFAZ_SP_CONFIG.defaultCity,
      ibge: SEFAZ_SP_CONFIG.defaultCityIbge,
      environment,
      message: 'Certificado Digital A1 (.pfx) ainda não enviado. Configure SEFAZ_A1_PFX_BASE64 / SEFAZ_A1_PASSWORD ou envie pelo HUB.',
    })
  }

  try {
    const pfxBuffer = Buffer.from(pfxBase64, 'base64')
    const result = await checkSefazSpStatus({
      environment,
      pfxBuffer,
      passphrase,
    })

    return NextResponse.json({
      configured: true,
      uf: SEFAZ_SP_CONFIG.uf,
      city: SEFAZ_SP_CONFIG.defaultCity,
      ibge: SEFAZ_SP_CONFIG.defaultCityIbge,
      environment,
      ...result,
    })
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        configured: true,
        environment,
        error: err instanceof Error ? err.message : 'Erro ao conectar na SEFAZ-SP',
      },
      { status: 502 }
    )
  }
}
