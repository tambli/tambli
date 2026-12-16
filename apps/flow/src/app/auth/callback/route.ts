import { NextResponse } from 'next/server'
import { createClient } from '@/utils/supabase/server'

/**
 * Callback de autenticação do FLOW.
 *
 * O Supabase (fluxo PKCE) devolve links de convite e recuperação de senha com
 * `?code=...`. A troca do código por sessão precisa acontecer no servidor para
 * que os cookies de sessão sejam gravados corretamente. Também aceitamos o
 * formato `token_hash` + `type` (OTP) para links disparados por template.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const tokenHash = searchParams.get('token_hash')
  const type = searchParams.get('type')
  const requestedNext = searchParams.get('next')
  const next = requestedNext && requestedNext.startsWith('/') ? requestedNext : '/redefinir-senha'

  const supabase = await createClient()

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(`${origin}${next}`)
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      type: type as 'recovery' | 'invite' | 'magiclink' | 'email',
      token_hash: tokenHash,
    })
    if (!error) return NextResponse.redirect(`${origin}${next}`)
  }

  const message = encodeURIComponent('Link inválido ou expirado. Solicite um novo acesso.')
  return NextResponse.redirect(`${origin}/login?error=${message}`)
}
