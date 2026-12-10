import { login } from './actions'
import Link from 'next/link'
import PasswordField from './PasswordField'
import { TambliLogo } from '@/components/TambliLogo'
import './Login.css'

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const params = await searchParams

  return (
    <div className="flow-login-page">
      {/* Left Column - Form */}
      <div className="flow-login-left">
        {/* Form Container */}
        <div className="flow-login-form-box">
          {/* Logo Header integrado */}
          <div className="flow-login-header-logo">
            <TambliLogo className="flow-login-logo" />
            <span className="flow-login-system-badge flow">FLOW</span>
          </div>

          <div className="flow-login-titles">
            <h1 className="flow-login-title">Acesse sua conta</h1>
          </div>

          {params?.error && (
            <div className="flow-login-error">
              Erro: {params.error}
            </div>
          )}

          <form action={login} className="flow-login-form">
            <div className="flow-form-fields">
              <div className="flow-form-group">
                <label htmlFor="email" className="flow-form-label">Email</label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="exemplo@dominio.com"
                  required
                  className="flow-input-field"
                  autoComplete="off"
                />
              </div>

              <div className="flow-form-group">
                <div className="flow-label-row">
                  <label htmlFor="password" className="flow-form-label">Senha</label>
                  <Link href="/esqueci-senha" className="flow-forgot-link">Esqueceu a senha?</Link>
                </div>
                <PasswordField />
              </div>
            </div>

            <div className="flow-terms-row">
              <input type="checkbox" id="terms" defaultChecked className="flow-checkbox" />
              <label htmlFor="terms" className="flow-terms-label">
                Eu concordo com os <a href="#" className="flow-terms-link">Termos e Condições</a> e a <a href="#" className="flow-terms-link">Política de Privacidade</a>.
              </label>
            </div>

            <button type="submit" className="flow-login-submit-btn">
              Entrar
            </button>

            <p className="flow-restricted-notice">
              Ambiente interno restrito. Novos acessos são concedidos exclusivamente pelo administrador.
            </p>
          </form>
        </div>

        {/* Footer */}
        <div className="flow-login-footer">
          © {new Date().getFullYear()} Tambli. Todos os direitos reservados.
        </div>
      </div>
    </div>
  )
}
