import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { Eye, EyeOff } from 'lucide-react'
import TambliLogo from '../components/TambliLogo'
import './Login.css'

const TeknixLogo = () => (
  <svg id="Camada_2" data-name="Camada 2" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 113.98 26.81" className="flow-login-logo">
    <g id="Camada_1-2" data-name="Camada 1">
      <g fill="currentColor">
        <polygon points="56.95 26.15 52.21 26.19 49.52 22.34 46.09 17.51 43.48 20.03 43.46 26.2 39.44 26.2 39.44 .97 43.47 .96 43.46 8.58 43.48 15.21 51.4 7.36 56.59 7.39 48.85 14.95 56.95 26.15"/>
        <path d="M108.37,23.32v2.92c-1.43.03-2.67.06-3.99-.35-1.52-.47-2.96-1.36-3.93-2.62l-2.33-3.01-1.92,2.5c-2.19,2.85-4.83,3.73-8.34,3.46v-4.11s1.05-.05,1.05-.05c1.62.13,3.09-.56,4.07-1.81l2.65-3.39-6.67-8.75c-.13-.17-.09-.58-.02-.78h4.17s5,6.3,5,6.3l2.55-3.22,2.47-3.08h4c.29.46.05.9-.23,1.27l-1.28,1.63-5.04,6.64,2.87,3.61c.77.97,1.9,1.47,3.1,1.59h1.8s.02,1.25.02,1.25Z"/>
        <path d="M73.33,16.07c0-2.87-2.11-5.18-4.91-5.42s-5.53,1.78-5.67,4.7l-.08,10.84h-4.03s0-10.25,0-10.25c-.05-3.9,2.25-7.33,5.86-8.8,5.04-2.05,10.8.7,12.44,5.9.25.8.32,1.59.4,2.44v10.71s-4,.01-4,.01v-10.14Z"/>
        <path d="M30.76,22.09c.85-.54,1.36-1.25,1.75-2.1l4.25-.02c-1.16,3.7-4.45,6.33-8.32,6.78-3.61.42-7.13-.96-9.32-3.89s-2.66-6.84-1.08-10.29c1.38-3.01,4.26-5.3,7.79-5.81,4.59-.66,8.98,1.97,10.63,6.32.61,1.61.78,3.31.63,4.98h-15.86c.15,1.19.6,2.15,1.38,3.02,2.04,2.26,5.53,2.68,8.14,1.01ZM33,14.94c-.33-1.55-1.15-2.63-2.23-3.48-2.31-1.51-5.23-1.46-7.44.24-1.02.78-1.71,1.92-2.06,3.25h11.73Z"/>
        <path d="M15.99,26.22l-4.32-.04c-3.82-.04-6.97-3.46-6.99-6.94l-.05-8.69c0-.45-.36-.84-.81-.85l-3.82-.02v-4.29s2.76.01,2.76.01c3.36.19,6.11,2.9,6.14,6.26l.07,7.03c.02,2.11,2.06,3.26,3.97,3.25l3.06-.02-.02,4.3Z"/>
        <path d="M15.76,4.67l.02,4.17-3.43-.03c-3.15-.21-5.64-2.77-5.88-5.9L6.42,0h4.35s0,3.8,0,3.8c.06.49.37.86.86.87h4.13Z"/>
        <rect x="81.41" y="7.34" width="4.08" height="18.87"/>
        <polygon points="85.48 5.19 81.42 5.17 81.42 .98 85.48 .96 85.48 5.19"/>
        <g>
          <path d="M111.95,4.58l.05.03c1.07.16,1.87,1.01,1.98,2.06v.46c-.13,1.16-1.09,2.06-2.25,2.09-1.42.04-2.55-1.21-2.35-2.65.17-1.03.95-1.81,1.98-1.96l.03-.02h.57ZM113.51,6.89c0-1.02-.83-1.84-1.84-1.84s-1.84.83-1.84,1.84.83,1.84,1.84,1.84,1.84-.83,1.84-1.84Z"/>
          <path d="M112.83,8.05h-.67s-.34-.7-.34-.7c-.06-.13-.19-.21-.33-.21h-.22s0,.91,0,.91h-.63s0-2.42,0-2.42h1.11c.19,0,.38.07.54.16.17.13.22.31.22.51,0,.29-.15.52-.45.61.16.08.25.16.34.29l.42.85ZM111.91,6.39c0-.18-.1-.3-.27-.3h-.36s0,.62,0,.62h.37c.17-.02.26-.15.26-.32Z"/>
        </g>
      </g>
    </g>
  </svg>
)

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [welcomeStage, setWelcomeStage] = useState<number | null>(null)
  const { signIn } = useAuth()
  const navigate = useNavigate()

  const firstName = email.split('@')[0]
    .split(/[._-]/)
    .filter(Boolean)[0]
  const displayName = firstName
    ? firstName.charAt(0).toUpperCase() + firstName.slice(1)
    : 'bem-vindo'

  useEffect(() => {
    if (welcomeStage === null) return

    const timer = window.setTimeout(() => {
      if (welcomeStage < 4) {
        setWelcomeStage(stage => (stage === null ? null : stage + 1))
      } else {
        navigate('/hub', { replace: true })
      }
    }, welcomeStage === 4 ? 1100 : 3000)

    return () => window.clearTimeout(timer)
  }, [navigate, welcomeStage])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)

    const result = await signIn(email, password)

    if (result.error) {
      setError('Acesso não autorizado ou credenciais incorretas. O acesso é restrito a colaboradores cadastrados pelo administrador.')
      setLoading(false)
    } else {
      setWelcomeStage(0)
    }
  }

  if (welcomeStage !== null) {
    const messages = [
      `Olá, ${displayName}.`,
      'Aguarde...',
      'Estamos conectando você',
      'com sua conta.',
    ]
    const isFinishing = welcomeStage === 4

    return (
      <main className={`flow-login-welcome${isFinishing ? ' flow-login-welcome--finishing' : ''}`} aria-live="polite">
        <span className="flow-login-welcome-orb" aria-hidden="true" />
        <div className="flow-login-welcome-content">
          {isFinishing ? (
            <>
              <p>Carregando seu Hub...</p>
              <span className="flow-login-welcome-spinner" aria-hidden="true" />
            </>
          ) : (
            <p>{messages[welcomeStage]}</p>
          )}
        </div>
      </main>
    )
  }

  return (
    <div className="flow-login-page">
      {/* Left Column - Form */}
      <div className="flow-login-left">
        {/* Form Container */}
        <div className="flow-login-form-box">
          {/* Logo Header integrado */}
          <div className="flow-login-header-logo">
            <TambliLogo className="flow-login-logo" height={34} style={{ color: '#000000' }} />
            <span className="flow-login-system-badge hub">HUB</span>
          </div>

          <div className="flow-login-titles">
            <h1 className="flow-login-title">Acesse sua conta</h1>
          </div>

          {error && (
            <div className="flow-login-error">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flow-login-form">
            <div className="flow-form-fields">
              <div className="flow-form-group">
                <label htmlFor="email" className="flow-form-label">Email</label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="exemplo@dominio.com"
                  required
                  className="flow-input-field"
                  autoComplete="off"
                />
              </div>

              <div className="flow-form-group">
                <div className="flow-label-row">
                  <label htmlFor="password" className="flow-form-label">Senha</label>
                  <Link to="/esqueci-senha" className="flow-forgot-link">Esqueceu a senha?</Link>
                </div>
                <div className="flow-password-input-wrap">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    className="flow-input-field flow-password-input"
                    autoComplete="current-password"
                  />
                  <button className="flow-password-toggle" type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}>
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flow-terms-row">
              <input type="checkbox" id="terms" defaultChecked className="flow-checkbox" />
              <label htmlFor="terms" className="flow-terms-label">
                Eu concordo com os <a href="#" className="flow-terms-link">Termos e Condições</a> e a <a href="#" className="flow-terms-link">Política de Privacidade</a>.
              </label>
            </div>

            <button type="submit" className="flow-login-submit-btn" disabled={loading}>
              {loading ? 'Entrando...' : 'Entrar'}
            </button>

            <p className="flow-restricted-notice">
              Ambiente interno restrito. Novos acessos são concedidos exclusivamente pelo administrador.
            </p>
          </form>
        </div>

        {/* Footer */}
        <div className="flow-login-footer">
          © {new Date().getFullYear()} TEKNIX. Todos os direitos reservados.
        </div>
      </div>


    </div>
  )
}
