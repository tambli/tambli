'use client'

import { FormEvent, useState } from 'react'
import Link from 'next/link'
import TeknixLogo from '@/components/TeknixLogo'
import { createClient } from '@/utils/supabase/client'

export default function ForgotPasswordForm() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setLoading(true)
    const supabase = createClient()
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/callback?next=/redefinir-senha`
    })
    setLoading(false)
    if (resetError) {
      setError('Não foi possível enviar o link. Confira o e-mail e tente novamente.')
      return
    }
    setSent(true)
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
            <h1 className="flow-login-title">Recupere sua senha</h1>
            <p className="flow-login-subtitle">Informe seu e-mail para receber o link de redefinição.</p>
          </div>

          {sent ? (
            <div className="flow-login-success">Se houver uma conta com este e-mail, enviaremos um link para redefinir sua senha.</div>
          ) : (
            <form onSubmit={handleSubmit} className="flow-login-form">
              {error && <div className="flow-login-error">{error}</div>}
              <div className="flow-form-group">
                <label className="flow-form-label" htmlFor="recovery-email">E-mail</label>
                <input id="recovery-email" className="flow-input-field" type="email" autoComplete="email" placeholder="exemplo@dominio.com" value={email} onChange={event => setEmail(event.target.value)} required />
              </div>
              <button className="flow-login-submit-btn" type="submit" disabled={loading}>{loading ? 'Enviando...' : 'Enviar link de redefinição'}</button>
            </form>
          )}

          <Link href="/login" className="flow-back-to-login">Voltar para o login</Link>
        </div>
      </section>
    </main>
  )
}
