import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { supabase } from '../lib/supabase'
import TambliLogo from '../components/TambliLogo'
import './Login.css'

export default function SetPassword() {
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [ready, setReady] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (active) setReady(!!data.session)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setReady(!!session)
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    if (password.length < 6) return setError('A senha deve ter pelo menos 6 caracteres.')
    if (password !== confirmation) return setError('As senhas não coincidem.')

    setLoading(true)
    const { error: updateError } = await supabase.auth.updateUser({ password })
    setLoading(false)
    if (updateError) return setError(updateError.message)
    await supabase.auth.signOut()
    navigate('/login', { replace: true })
  }

  return (
    <main className="flow-login-page">
      <section className="flow-login-left">
        <div className="flow-login-form-box">
          <div className="flow-login-titles">
            <div className="flow-login-header-logo flow-reset-header-logo">
              <TambliLogo className="flow-login-logo" height={34} />
              <span className="flow-login-system-badge hub">HUB</span>
            </div>
            <h1 className="flow-login-title">Crie sua senha</h1>
            <p className="flow-login-subtitle">Defina uma senha para acessar o Tambli HUB.</p>
          </div>

          {!ready ? (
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
