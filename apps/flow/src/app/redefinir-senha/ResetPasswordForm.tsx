'use client'

import { FormEvent, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Eye, EyeOff } from 'lucide-react'
import TeknixLogo from '@/components/TeknixLogo'
import { createClient } from '@/utils/supabase/client'

export default function ResetPasswordForm() {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [ready, setReady] = useState<boolean | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const supabase = createClient()
    let active = true

    async function initSession() {
      // Links de convite/recuperação podem chegar direto nesta página com
      // ?code= (PKCE) ou ?token_hash=&type= (OTP). Trocamos antes de checar a sessão.
      const url = new URL(window.location.href)
      const code = url.searchParams.get('code')
      const tokenHash = url.searchParams.get('token_hash')
      const type = url.searchParams.get('type')

      if (code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code)
        if (exchangeError) setError('Link inválido ou expirado. Solicite um novo.')
      } else if (tokenHash && type) {
        const { error: otpError } = await supabase.auth.verifyOtp({
          type: type as 'recovery' | 'invite' | 'magiclink' | 'email',
          token_hash: tokenHash,
        })
        if (otpError) setError('Link inválido ou expirado. Solicite um novo.')
      }

      if (code || tokenHash) {
        window.history.replaceState({}, '', '/redefinir-senha')
      }

      const { data } = await supabase.auth.getSession()
      if (active) setReady(Boolean(data.session))
    }

    initSession()

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setReady(Boolean(session))
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    if (password.length < 6) {
      setError('A senha deve ter pelo menos 6 caracteres.')
      return
    }
    if (password !== confirmation) {
      setError('As senhas não coincidem.')
      return
    }

    setLoading(true)
    const supabase = createClient()
    const { error: updateError } = await supabase.auth.updateUser({ password })
    setLoading(false)
    if (updateError) {
      setError(updateError.message)
      return
    }

    await supabase.auth.signOut()
    router.replace('/login?message=Senha%20criada%20com%20sucesso.')
  }

  return (
    <main className="flow-login-page">
      <section className="flow-login-left">
        <div className="flow-login-form-box">
          <div className="flow-login-titles">
            <div className="flow-login-header-logo flow-reset-header-logo">
              <TeknixLogo className="flow-login-logo" height={34} />
              <span className="flow-login-system-badge flow">FLOW</span>
            </div>
            <h1 className="flow-login-title">Crie sua senha</h1>
            <p className="flow-login-subtitle">Defina uma senha para acessar o TEKNIX Flow.</p>
          </div>

          {ready === null ? (
            <p className="flow-login-subtitle">Verificando seu convite...</p>
          ) : !ready ? (
            <div className="flow-login-error">Abra esta página pelo link que recebemos no seu e-mail.</div>
          ) : (
            <form onSubmit={handleSubmit} className="flow-login-form">
              {error && <div className="flow-login-error">{error}</div>}
              <div className="flow-form-fields">
                <div className="flow-form-group">
                  <label className="flow-form-label" htmlFor="new-password">Nova senha</label>
                  <div className="flow-password-input-wrap">
                    <input id="new-password" className="flow-input-field flow-password-input" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} required />
                    <button className="flow-password-toggle" type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}>
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
                <div className="flow-form-group">
                  <label className="flow-form-label" htmlFor="confirm-password">Confirme a senha</label>
                  <div className="flow-password-input-wrap">
                    <input id="confirm-password" className="flow-input-field flow-password-input" type={showConfirmation ? 'text' : 'password'} autoComplete="new-password" value={confirmation} onChange={event => setConfirmation(event.target.value)} required />
                    <button className="flow-password-toggle" type="button" onClick={() => setShowConfirmation(value => !value)} aria-label={showConfirmation ? 'Ocultar confirmação de senha' : 'Mostrar confirmação de senha'}>
                      {showConfirmation ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>
              </div>
              <button className="flow-login-submit-btn" type="submit" disabled={loading}>{loading ? 'Salvando...' : 'Criar senha e entrar'}</button>
            </form>
          )}
        </div>
      </section>
    </main>
  )
}
