import { Editable } from '../components/page-widgets/PageWidgets'
import React, { useState, useEffect } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import './Login.css'
import './Register.css'

export default function Register() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { signUp, signInWithGoogle, user, loading: authLoading } = useAuth()
  const redirectTarget = params.get('redirect') || '/conta'
  const documentNumber = params.get('document') || ''
  const initialEmail = params.get('email') || ''

  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [birthDate, setBirthDate] = useState('')
  const [email, setEmail] = useState(initialEmail)
  const [confirmEmail, setConfirmEmail] = useState(initialEmail)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)

  useEffect(() => {
    if (user) {
      navigate(redirectTarget, { replace: true })
    }
  }, [user, navigate, redirectTarget])

  async function handleGoogleSignUp() {
    setError('')
    setGoogleLoading(true)
    try {
      const result = await signInWithGoogle(redirectTarget)
      if (result.error) {
        setError('O cadastro com Google não está disponível no momento.')
        setGoogleLoading(false)
      }
    } catch {
      setError('O cadastro com Google não está disponível no momento.')
      setGoogleLoading(false)
    }
  }

  function handleNextStep() {
    setError('')
    if (step === 1) {
      if (!name.trim() || !phone.trim() || !birthDate) {
        return setError('Preencha nome, celular e data de nascimento para continuar.')
      }
      setStep(2)
      return
    }
    if (step === 2) {
      if (!email.trim() || !email.includes('@')) {
        return setError('Informe um e-mail válido.')
      }
      if (email.trim().toLowerCase() !== confirmEmail.trim().toLowerCase()) {
        return setError('Os e-mails não conferem.')
      }
      setStep(3)
    }
  }

  function handlePrevStep() {
    setError('')
    if (step === 1) {
      navigate('/login')
    } else {
      setStep((step - 1) as 1 | 2)
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (step < 3) {
      handleNextStep()
      return
    }
    setError('')
    if (password.length < 8) return setError('A senha deve ter pelo menos 8 caracteres.')
    if (password !== confirmPassword) return setError('As senhas não conferem.')
    if (!acceptedTerms) return setError('Você precisa aceitar os termos para criar sua conta.')

    setLoading(true)
    const result = await signUp(email.trim(), password, name.trim())
    if (result.error) {
      setError(result.error)
      setLoading(false)
      return
    }
    navigate(redirectTarget)
  }

  return (
    <main className="register-page">
      <header className="register-topbar">
        <Link to="/" aria-label="Ir para a página inicial">
          <Editable as="img" widgetId="register-1" src="/tambli-logo-azul.svg" alt="Tambli" />
        </Link>
        {authLoading ? null : user ? (
          <Link className="register-account-link" to="/conta">Minha conta</Link>
        ) : (
          <Link className="register-account-link" to="/login">Entrar</Link>
        )}
      </header>

      <div className="register-layout">
        <Editable content={{}} as="section" widgetId="register-4" className="register-form-area">
          <div className="register-form-inner">
            <Editable
              as="h1"
              widgetId="register-5"
              style={{
                fontFamily: "'Poppins', Arial, sans-serif",
                fontSize: '38px',
                fontWeight: 500,
                color: '#000000',
                letterSpacing: '-0.04em',
                lineHeight: 1.15,
                margin: '0 0 28px',
                textAlign: 'center',
              }}
            >
              {step === 1 ? (
                <>
                  Crie sua conta{' '}
                  <span
                    style={{
                      color: '#2454E8',
                      backgroundImage: 'linear-gradient(90deg, #2454e8 0%, #3479ff 22%, #f0f1f3 50%, #b8f66a 77%, #cefb33 100%)',
                      WebkitBackgroundClip: 'text',
                      backgroundClip: 'text',
                      WebkitTextFillColor: 'transparent',
                      display: 'inline-block',
                    }}
                  >
                    Tambli
                  </span>
                </>
              ) : step === 2 ? 'Qual é o seu e-mail?' : 'Crie sua senha de acesso'}
            </Editable>
            {documentNumber && <Editable content={{}} as="p" widgetId="register-6" className="register-document">CPF: {documentNumber}</Editable>}

            {/* Indicador limpo de progresso (3 pontos discretos) */}
            <div className="register-step-bars" aria-label={`Etapa ${step} de 3`}>
              <span className={step >= 1 ? 'is-active' : ''} />
              <span className={step >= 2 ? 'is-active' : ''} />
              <span className={step >= 3 ? 'is-active' : ''} />
            </div>

            {step === 1 && (
              <>
                <button
                  type="button"
                  className="identification-google"
                  onClick={handleGoogleSignUp}
                  disabled={googleLoading || loading}
                  style={{ width: '100%', marginBottom: 16 }}
                >
                  <svg className="identification-google-logo" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.5a4.7 4.7 0 0 1-2 3.1v2.5h3.3c1.9-1.8 3-4.3 3-7.4Z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.7-2.4l-3.3-2.5c-.9.6-2.1 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1H3v2.6A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3A10 10 0 0 0 3 16.6L6.4 14Z"/><path fill="#EA4335" d="M12 5.9c1.5 0 2.9.5 4 1.6l3-3A10 10 0 0 0 3 7.4L6.4 10C7.2 7.6 9.4 5.9 12 5.9Z"/></svg>
                  {googleLoading ? 'Conectando com o Google…' : 'Cadastrar com o Google'}
                </button>
                <div className="identification-divider" style={{ marginBottom: 20 }}><span>ou preencha seus dados</span></div>
              </>
            )}

            <form id="tambli-register-form" className="register-form" onSubmit={handleSubmit}>
              {error && <div className="register-error" role="alert">{error}</div>}

              {step === 1 && (
                <>
                  <label>
                    Nome completo
                    <input value={name} onChange={event => setName(event.target.value)} placeholder="Insira seu nome completo" autoComplete="name" />
                  </label>
                  <label>
                    Celular com DDD
                    <div className="register-phone-row">
                      <span className="register-phone-prefix">+55</span>
                      <input value={phone} onChange={event => setPhone(event.target.value)} placeholder="(00) 00000-0000" inputMode="tel" autoComplete="tel-national" />
                    </div>
                  </label>
                  <label>
                    Data de nascimento
                    <input value={birthDate} onChange={event => setBirthDate(event.target.value)} type="date" autoComplete="bday" />
                  </label>
                </>
              )}

              {step === 2 && (
                <>
                  <label>
                    E-mail
                    <input value={email} onChange={event => setEmail(event.target.value)} type="email" placeholder="seuemail@dominio.com.br" autoComplete="email" />
                  </label>
                  <label>
                    Confirme o e-mail
                    <input value={confirmEmail} onChange={event => setConfirmEmail(event.target.value)} type="email" placeholder="Digite novamente seu e-mail" autoComplete="email" />
                  </label>
                </>
              )}

              {step === 3 && (
                <>
                  <label>
                    Senha
                    <input value={password} onChange={event => setPassword(event.target.value)} type="password" placeholder="Mínimo de 8 caracteres" autoComplete="new-password" />
                  </label>
                  <label>
                    Confirme a senha
                    <input value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} type="password" placeholder="Digite novamente sua senha" autoComplete="new-password" />
                  </label>
                  <label className="register-terms">
                    <input type="checkbox" checked={acceptedTerms} onChange={event => setAcceptedTerms(event.target.checked)} />
                    <span>
                      Li e aceito os <Link to="/ajuda/termo-compra-venda">Termos de Uso</Link> e a <Link to="/ajuda/politica-privacidade">Política de Privacidade</Link>.
                    </span>
                  </label>
                </>
              )}
            </form>

            <p className="register-login-link">
              Já possui uma conta? <Link to="/login">Entrar</Link>
            </p>
          </div>

          {/* Barra fixa inferior: Voltar + Próximo / Finalizar */}
          <div className="register-fixed-footer">
            <button type="button" className="register-btn-back" onClick={handlePrevStep} disabled={loading}>
              <ArrowLeft size={16} /> Voltar
            </button>
            {step < 3 ? (
              <button type="button" className="register-btn-next" onClick={handleNextStep}>
                Próximo <ArrowRight size={16} />
              </button>
            ) : (
              <button type="submit" form="tambli-register-form" className="register-btn-next" disabled={loading}>
                {loading ? 'Criando conta…' : 'Finalizar cadastro'}
              </button>
            )}
          </div>
        </Editable>
      </div>
    </main>
  )
}
